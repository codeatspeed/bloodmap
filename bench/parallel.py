"""Checks that several processes can use one index while files change and rebuilds are forced.

usage: python3 bench/parallel.py <bloodmap binary> <repo> [seconds]   (edits the repo in place)
"""
import os, random, sqlite3, subprocess, sys, threading, time

binary, root = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
seconds = float(sys.argv[3]) if len(sys.argv) > 3 else 12
READERS = 4

def run(*args):
    """The answer. A process that hangs counts as an error."""
    try: r = subprocess.run([binary, *args, "--root", root], capture_output=True, encoding="utf-8", timeout=60)
    except subprocess.TimeoutExpired: r = subprocess.CompletedProcess(args, -1, "", "no answer in 60 s")
    if r.returncode: errors.append(f"{' '.join(args)}: exit {r.returncode}: {r.stderr[:200].strip()}")
    return r.stdout

def rows():
    c = sqlite3.connect(os.path.join(root, ".bloodmap", "index.db"))
    assert c.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
    out = sorted(c.execute("SELECT path, name, kind, start_line, end_line FROM symbols JOIN files f ON f.id = file_id").fetchall())
    c.close()
    return out

def ask(k):
    rnd = random.Random(k)
    while time.time() < stop and len(errors) < 5:
        name = rnd.choice(names)
        run(*rnd.choice([("sym", name), ("read", name), ("map",), ("index",)]))
        asked[k] += 1

def edit():
    n = 0
    while time.time() < stop and len(errors) < 5:
        with open(os.path.join(root, files[n % len(files)]), "a", encoding="utf-8") as f: f.write(f"\ndef added_by_test_{n}(): return {n}\n")
        n += 1
        if n % 10 == 0: run("index", "--force")
        time.sleep(0.05)

errors, asked = [], [0] * READERS
run("index", "--force")
if errors: sys.exit(errors[0])
c = sqlite3.connect(os.path.join(root, ".bloodmap", "index.db"))
names = [r[0] for r in c.execute("SELECT name FROM symbols WHERE kind = 'class' ORDER BY rank_score DESC, name LIMIT 20")]
files = [r[0] for r in c.execute("SELECT path FROM files WHERE path LIKE '%.py' ORDER BY path LIMIT 5")]
c.close()
assert names and files, "the repo needs classes and Python files"
stop = time.time() + seconds
threads = [threading.Thread(target=ask, args=(k,)) for k in range(READERS)] + [threading.Thread(target=edit)]
for t in threads: t.start()
for t in threads: t.join()
run("index")
got = rows()
run("index", "--force")
same = got == rows()
print(f"{sum(asked)} queries from {READERS} processes, {len(errors)} errors; the index {'equals' if same else 'DIFFERS FROM'} a fresh one")
if errors: print("\n".join(errors[:5]))
sys.exit(bool(errors) or not same)
