"""Checks that indexing a repository again, or with another binary, gives the same answers.

usage: python3 bench/determinism.py <repo> <bloodmap binary> [other binary ...]

A binary may be a command, such as "qemu-aarch64-static path/to/bloodmap".
Rebuilds <repo>/.bloodmap repeatedly.
"""
import subprocess, sys

if len(sys.argv) < 3: sys.exit(__doc__)
repo, binaries = sys.argv[1], [b.split() for b in sys.argv[2:]]
def run(binary, *args): return subprocess.run([*binary, *args, "--root", repo], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout.decode()

run(binaries[0], "index", "--force")
queries = [("map", "--budget", b) for b in ("500", "4000", "30000")]
queries += [("sym", q, "--limit", "50") for q in ("get", "set", "new", "handle", "Error", "ctx", "init", "a")]
queries += [("refs", q, "--limit", "200") for q in ("get", "Context", "Error", "new", "handle", "init", "run")]
first, failed = None, False
for i in range(6):
    for binary in binaries:
        run(binary, "index", "--force")
        got = [run(binary, *q) for q in queries]
        first = first or got
        for q, a, b in zip(queries, first, got):
            if a != b: print("differs:", binary[-1], *q); failed = True
print(f"{sum(map(len, first))} bytes of answers compared over {6 * len(binaries)} builds:", "FAILED" if failed else "identical")
sys.exit(failed)
