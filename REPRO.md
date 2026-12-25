# Blood compiler issues

## `x86_64-apple-darwin` cannot be built (Blood 0.0.20 and 0.0.22)

`package.blood`

```
Package { name: "repro", version: "0.1.0", entry: "repro.main" }
```

`main.blood`

```
namespace repro
pub fn main() needs { std.sys.Stdio } {
    std.sys.Stdio.eprintln("hi")
}
```

```console
$ blood build --release --target x86_64-apple-darwin -o r-x64
error: <unknown>:0: unsupported relocation with subtraction expression, symbol
'_.fn_b589128f36899952bbbd1077781cc5b7' can not be undefined in a subtraction expression
```

It fails at every `--opt` level. `aarch64-apple-darwin` and the Linux targets are fine.

**Cause.** Trap sites store `trunc(ptrtoint @fn_name - ptrtoint @site)` as an `i32`. Blood compiles
the program as several objects, and when `@fn_name` lives in another one the difference has no
x86-64 Mach-O relocation.

**Workaround.** Make it one object: emit LLVM IR, compile each shard with `-flto=full`, and let lld
merge them before any relocation is needed.

```sh
blood build --release --target x86_64-apple-darwin --emit ir -o irout
for f in irout/*.ll; do
  clang --target=x86_64-apple-macosx15 -Wno-override-module -flto=full -O2 -march=x86-64-v2 -c -x ir "$f" -o "$f.o"
done
clang --target=x86_64-apple-macosx15 -isysroot "$SDK" -fuse-ld=lld -flto=full irout/*.o -o r-x64
```

On a Mac, leave out `-fuse-ld=lld` to use Apple's linker. Either way this links a valid x86-64 Mach-O.

**It needs one more change to work with files.** Blood declares `fstat`, `lstat` and `fstatat` by their plain names. On x86-64
macOS those are the old versions, which fill in a struct with 32-bit inode numbers, so sizes and times are read from
the wrong place. Renaming them in the IR fixes it, and `scripts/build-release.sh` does so:

```sh
sed -E -i.orig 's/@(stat|lstat|fstat|fstatat)\(/@"\\01_\1$INODE64"(/g' irout/*.ll
```
