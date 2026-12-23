"""Checks that syncing after edits gives the same index as building it from nothing.

usage: python3 bench/consistency.py <bloodmap binary> <generated repo>   (edits the repo in place)
"""
import os, random, shutil, sqlite3, subprocess, sys, time

binary, root = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
db = os.path.join(root, ".bloodmap", "index.db")
random.seed(7)

def sync(*extra):
    r = subprocess.run([binary, "index", "--root", root, *extra], capture_output=True, text=True)
    if r.returncode: sys.exit(f"sync failed: {r.stderr}")
    return r.stdout.strip()

def content():
    """Everything but ids and ranks, which an update may assign differently."""
    c = sqlite3.connect(f"file:{db}", uri=True)
    ok = c.execute("PRAGMA integrity_check").fetchall()
    assert ok == [("ok",)], ok[:5]
    q = lambda s: sorted(c.execute(s).fetchall(), key=repr)
    out = (
        q("SELECT path, size, lang, token_count, pkg_root, line_count FROM files"),
        q("SELECT path, name, kind, signature, start_line, end_line, exported FROM symbols JOIN files f ON f.id = file_id"),
        q("SELECT path, src_sym, dst_name, edge_kind, line FROM edges JOIN files f ON f.id = src_file_id"),
    )
    c.close()
    return out

files = [os.path.join(d, f) for d, ds, fs in os.walk(root) if ".bloodmap" not in d for f in fs if f.endswith((".ts", ".py", ".go", ".rs"))]
def edit(p):
    with open(p, "a") as f: f.write("\n")
def add(p):
    with open(p, "w") as f: f.write("export function addedByTest(a: number) { return helperCall(a) }\n")
def step(name, fn):
    fn(); time.sleep(0.05)
    said = sync(); got = content(); sync("--force"); want = content()
    for what, a, b in zip(("files", "symbols", "edges"), got, want):
        if a != b:
            print(f"FAIL {name}: {what} differ", [x for x in a if x not in set(b)][:3], [x for x in b if x not in set(a)][:3]); sys.exit(1)
    print(f"ok   {name:28} {said}")

sync("--force"); time.sleep(0.05); sync()
pick = random.sample(files, 60)
new = os.path.join(os.path.dirname(next(f for f in files if f.endswith(".ts"))), "added_by_test.ts")
step("edit 3 files", lambda: [edit(p) for p in pick[:3]])
step("empty one file", lambda: open(pick[3], "w").close())
step("add a file", lambda: add(new))
step("rename a file", lambda: os.rename(new, new.replace("added_", "renamed_")))
step("delete files", lambda: [os.remove(p) for p in (new.replace("added_", "renamed_"), pick[4], pick[5])])
step("remove a directory", lambda: shutil.rmtree(os.path.join(root, "config", os.listdir(os.path.join(root, "config"))[0])))
step("ignore a directory", lambda: open(os.path.join(root, ".bloodmapignore"), "w").write("docs/\n"))
step("edit 50 files", lambda: [edit(p) for p in pick[6:56]])
print("all consistent")
