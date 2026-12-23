// Random test of musl-fast.c against plain loops, with six threads allocating and freeing each
// other's blocks. scripts/build-release.sh builds and runs it before the linux-x64 binary.
#include <malloc.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(c) do { if (!(c)) { printf("musl-fast.test.c:%d: %s\n", __LINE__, #c); exit(1); } } while (0)
#define SPAN 9000

static uint64_t rnd(uint64_t *s) { *s ^= *s << 13; *s ^= *s >> 7; *s ^= *s << 17; return *s; }
static int sign(int x) { return (x > 0) - (x < 0); }

typedef struct { unsigned char *p; size_t n; unsigned char fill; } Block;
static unsigned char *shared[256];

static void holds(unsigned char *p, size_t n, unsigned char fill) {
  if (n) CHECK(p[0] == fill && p[n / 2] == fill && p[n - 1] == fill);
}

static void *churn(void *seed) {
  uint64_t s = 88172645463325252u + (uintptr_t)seed * 7919;
  Block *blocks = calloc(512, sizeof(Block));
  for (int i = 0; i < 60000; i++) {
    Block *b = &blocks[rnd(&s) % 512];
    size_t n = 1 + (rnd(&s) % 64 ? rnd(&s) % 3000 : rnd(&s) % 600000);
    int op = rnd(&s) % 8;
    if (b->p) {
      holds(b->p, b->n, b->fill);
      if (op < 3) {
        CHECK(b->p = realloc(b->p, n));
        holds(b->p, n < b->n ? n : b->n, b->fill);
        memset(b->p, b->fill, n);
        b->n = n;
      } else {
        free(op == 3 ? __atomic_exchange_n(&shared[rnd(&s) % 256], b->p, __ATOMIC_ACQ_REL) : b->p);
        b->p = 0;
      }
      continue;
    }
    size_t align = 16;
    if (op == 0) {
      CHECK(b->p = calloc(1, n));
      for (size_t j = 0; j < n; j++) CHECK(!b->p[j]);
    } else if (op < 3) {
      align <<= rnd(&s) % 9;
      if (op == 1) b->p = aligned_alloc(align, n); else CHECK(!posix_memalign((void **)&b->p, align, n));
    } else b->p = malloc(n);
    CHECK(b->p && (uintptr_t)b->p % align == 0 && malloc_usable_size(b->p) >= n);
    b->n = n;
    b->fill = rnd(&s);
    memset(b->p, b->fill, n);
  }
  return 0;
}

int main(void) {
  static unsigned char a[SPAN], b[SPAN], tmp[SPAN];
  static volatile unsigned char want[SPAN]; // volatile keeps the loops from becoming memmove
  uint64_t s = 1234567;
  for (int i = 0; i < 40000; i++) {
    size_t n = i % 5 ? rnd(&s) % 140 : rnd(&s) % 4200, to = rnd(&s) % 200, from = rnd(&s) % 200;
    if (i % 64 == 0) for (int j = 0; j < SPAN; j++) want[j] = a[j] = rnd(&s);
    for (size_t j = 0; j < n; j++) ((volatile unsigned char *)tmp)[j] = want[from + j];
    for (size_t j = 0; j < n; j++) want[to + j] = tmp[j];
    CHECK(memmove(a + to, a + from, n) == a + to);
    for (int j = 0; j < SPAN; j++) CHECK(a[j] == want[j]);
    CHECK(memcpy(b, a + to, n) == b && !memcmp(b, a + to, n));
    if (!n) continue;
    size_t k = rnd(&s) % n;
    b[k] ^= 1 + rnd(&s) % 255;
    if (k + 1 < n) b[n - 1] ^= 77; // a later difference must not matter
    CHECK(sign(memcmp(b, a + to, n)) == (b[k] < a[to + k] ? -1 : 1));
  }
  for (size_t n = 0; n < 270000; n += n < 5000 || n > 255000 ? 1 : 61) {
    void *p = malloc(n);
    CHECK(malloc_usable_size(p) >= n);
    free(p);
  }
  volatile size_t huge = SIZE_MAX;
  CHECK(!malloc(huge) && !calloc(huge / 2, 4) && !aligned_alloc(64, huge));
  pthread_t t[6];
  for (intptr_t i = 0; i < 6; i++) CHECK(!pthread_create(&t[i], 0, churn, (void *)i));
  for (int i = 0; i < 6; i++) pthread_join(t[i], 0);
  return 0;
}
