// Faster stand-ins for the parts of musl that bloodmap leans on, linked into the static Linux builds.
//
// musl's malloc calls mmap for blocks of a few kilobytes, and its x86 memcpy and memcmp are simple
// loops. Together they made queries 1.5 times slower than with glibc. musl supports replacing malloc
// in a static program as long as the whole family is replaced, which this does.
//
// The allocator suits a process that lives for milliseconds: each thread carves blocks off its own
// 1 MB chunks and keeps what it frees, by size, for reuse. Small blocks never go back to the system.
#define _GNU_SOURCE
#include <errno.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>
#include <sys/mman.h>

#define CHUNK (1u << 20)
#define LARGE (256u << 10) // the largest size class; bigger blocks are mapped on their own
#define CLASSES 64

// Sits just before every block. `size` counts the bytes after the head. `lead` is the distance from
// the start of the real block for an over-aligned one, else 0.
typedef struct { size_t size, lead; } Head;
typedef struct Free { struct Free *next; } Free;

static _Thread_local Free *freed[CLASSES];
static _Thread_local char *at, *end;

static Head *head(void *p) { return (Head *)p - 1; }

// Four sizes for each power of two, starting at 16, so at most a quarter of a block is wasted.
static unsigned class_of(size_t n) {
  if (n <= 64) return n ? (n - 1) / 16 : 0;
  unsigned top = 63 - __builtin_clzll(n - 1);
  return (top - 5) * 4 + (((n - 1) >> (top - 2)) & 3);
}
static size_t size_of(unsigned c) { return c < 4 ? (c + 1) * 16 : (size_t)(5 + c % 4) << (c / 4 + 3); }

static void *map(size_t n) {
  void *p = mmap(0, n, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
  return p == MAP_FAILED ? 0 : p;
}
static size_t mapped(size_t n) { return (n + sizeof(Head) + 4095) & ~(size_t)4095; }

// `*zero` says whether the block is known to be zeroed.
static void *get(size_t n, int *zero) {
  *zero = 1;
  if (n > PTRDIFF_MAX - CHUNK) { errno = ENOMEM; return 0; }
  if (n > LARGE) {
    Head *h = map(mapped(n));
    if (!h) return 0;
    h->size = mapped(n) - sizeof(Head);
    return h + 1;
  }
  unsigned c = class_of(n);
  Free *f = freed[c];
  if (f) { freed[c] = f->next; *zero = 0; return f; }
  size_t size = size_of(c), need = size + sizeof(Head);
  if ((size_t)(end - at) < need) {
    char *chunk = map(CHUNK);
    if (!chunk) return 0;
    at = chunk;
    end = chunk + CHUNK;
  }
  Head *h = (Head *)at;
  at += need;
  h->size = size;
  return h + 1;
}

void *malloc(size_t n) { int zero; return get(n, &zero); }

void free(void *p) {
  if (!p) return;
  Head *h = head(p);
  if (h->lead) { p = (char *)p - h->lead; h = head(p); }
  if (h->size > LARGE) {
    int e = errno;
    munmap(h, h->size + sizeof(Head));
    errno = e;
    return;
  }
  unsigned c = class_of(h->size);
  ((Free *)p)->next = freed[c];
  freed[c] = p;
}

void *calloc(size_t n, size_t each) {
  size_t all;
  int zero;
  if (__builtin_mul_overflow(n, each, &all)) { errno = ENOMEM; return 0; }
  void *p = get(all, &zero);
  if (p && !zero) memset(p, 0, all);
  return p;
}

void *realloc(void *p, size_t n) {
  if (!p) return malloc(n);
  Head *h = head(p);
  if (n <= h->size && (h->size <= LARGE || n >= h->size / 2)) return p;
  if (!h->lead && h->size > LARGE && n > LARGE && n <= PTRDIFF_MAX - CHUNK) {
    h = mremap(h, h->size + sizeof(Head), mapped(n), MREMAP_MAYMOVE);
    if (h == MAP_FAILED) return 0;
    h->size = mapped(n) - sizeof(Head);
    return h + 1;
  }
  void *q = malloc(n);
  if (!q) return 0;
  memcpy(q, p, n < h->size ? n : h->size);
  free(p);
  return q;
}

void *aligned_alloc(size_t align, size_t n) {
  if (!align || (align & (align - 1))) { errno = EINVAL; return 0; }
  if (align <= 16) return malloc(n);
  if (n > PTRDIFF_MAX - CHUNK - align || align > PTRDIFF_MAX / 2) { errno = ENOMEM; return 0; }
  char *p = malloc(n + align);
  if (!p) return 0;
  size_t lead = -(uintptr_t)p & (align - 1);
  if (!lead) return p;
  size_t size = head(p)->size;
  Head *h = head(p + lead); // both are multiples of 16, so there is room for a head
  h->size = size - lead;
  h->lead = lead;
  return p + lead;
}
void *memalign(size_t align, size_t n) { return aligned_alloc(align, n); }
int posix_memalign(void **out, size_t align, size_t n) {
  if (align < sizeof(void *)) return EINVAL;
  int e = errno;
  void *p = aligned_alloc(align, n);
  int failed = p ? 0 : errno;
  errno = e;
  if (p) *out = p;
  return failed;
}
size_t malloc_usable_size(void *p) { return p ? head(p)->size : 0; }

#ifdef __x86_64__
#include <emmintrin.h>
#define LOAD(p) _mm_loadu_si128((const __m128i *)(p))
#define STORE(p, x) _mm_storeu_si128((__m128i *)(p), x)
#define WORD(T, p) (*(T *)(p))
typedef uint64_t __attribute__((aligned(1), may_alias)) U64;
typedef uint32_t __attribute__((aligned(1), may_alias)) U32;
typedef uint16_t __attribute__((aligned(1), may_alias)) U16;

// Every load of a step happens before its stores, which makes overlap safe.
#define ENDS(T) { T a = WORD(T, s), b = WORD(T, s + n - sizeof(T)); WORD(T, d) = a; WORD(T, d + n - sizeof(T)) = b; return to; }
void *memmove(void *to, const void *from, size_t n) {
  char *d = to;
  const char *s = from;
  if (n <= 16) {
    if (n >= 8) ENDS(U64)
    if (n >= 4) ENDS(U32)
    if (n >= 2) ENDS(U16)
    if (n) *d = *s;
    return to;
  }
  if (n <= 32) {
    __m128i a = LOAD(s), b = LOAD(s + n - 16);
    STORE(d, a), STORE(d + n - 16, b);
    return to;
  }
  if ((size_t)(d - s) >= n) { // forwards
    if (n >= 2048 && (size_t)(s - d) >= n) {
      __asm__ volatile("rep movsb" : "+D"(d), "+S"(s), "+c"(n)::"memory");
      return to;
    }
    __m128i y = LOAD(s + n - 32), z = LOAD(s + n - 16);
    char *stop = d + n;
    for (; n > 32; d += 32, s += 32, n -= 32) {
      __m128i a = LOAD(s), b = LOAD(s + 16);
      STORE(d, a), STORE(d + 16, b);
    }
    STORE(stop - 32, y), STORE(stop - 16, z);
    return to;
  }
  __m128i y = LOAD(s), z = LOAD(s + 16);
  for (; n > 32; n -= 32) {
    __m128i a = LOAD(s + n - 16), b = LOAD(s + n - 32);
    STORE(d + n - 16, a), STORE(d + n - 32, b);
  }
  STORE(d, y), STORE(d + 16, z);
  return to;
}
void *memcpy(void *restrict to, const void *restrict from, size_t n) { return memmove(to, from, n); }

int memcmp(const void *x, const void *y, size_t n) {
  const unsigned char *a = x, *b = y;
  for (; n >= 16; a += 16, b += 16, n -= 16) {
    unsigned differ = _mm_movemask_epi8(_mm_cmpeq_epi8(LOAD(a), LOAD(b))) ^ 0xFFFF;
    if (differ) { unsigned i = __builtin_ctz(differ); return a[i] - b[i]; }
  }
  if (n >= 8) {
    uint64_t p = WORD(const U64, a), q = WORD(const U64, b);
    if (p != q) return __builtin_bswap64(p) < __builtin_bswap64(q) ? -1 : 1;
    a += 8, b += 8, n -= 8;
  }
  for (; n; a++, b++, n--) if (*a != *b) return *a - *b;
  return 0;
}
int bcmp(const void *x, const void *y, size_t n) { return memcmp(x, y, n); }
#endif
