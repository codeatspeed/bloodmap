"""Compares the index with Python's own syntax tree.

usage: python3 bench/accuracy_py.py <bloodmap binary> <directory of Python files>
"""
import ast, os, sqlite3, subprocess, sys, warnings

warnings.simplefilter("ignore")
binary, root = sys.argv[1], os.path.abspath(sys.argv[2])
show = int(os.environ.get("SHOW", 0))
subprocess.run([binary, "index", "--force", "--root", root], check=True, stdout=subprocess.DEVNULL)
db = sqlite3.connect(f"file:{root}/.bloodmap/index.db", uri=True)
tally = {k: [0, [], []] for k in ("definitions", "line ranges", "calls")}

def compare(kind, path, want, got):
    t = tally[kind]
    t[0] += len(want & got)
    t[1] += [(path, x) for x in want - got]
    t[2] += [(path, x) for x in got - want]

files = 0
for fid, path in db.execute("SELECT id, path FROM files WHERE lang = 'python'").fetchall():
    try: tree = ast.parse(open(os.path.join(root, path), "rb").read())
    except (SyntaxError, ValueError): continue
    files += 1
    defs, calls = set(), set()
    def body(nodes):
        # Definitions at the top level and in classes, also under `if` and `try`.
        for n in nodes:
            if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                defs.add((n.name, n.lineno, n.end_lineno))
                if isinstance(n, ast.ClassDef): body(n.body)
            elif isinstance(n, (ast.If, ast.Try, ast.With)):
                for part in ("body", "orelse", "finalbody"): body(getattr(n, part, []))
                for h in getattr(n, "handlers", []): body(h.body)
    body(tree.body)
    for n in ast.walk(tree):
        if isinstance(n, ast.Call):
            if isinstance(n.func, ast.Name): calls.add((n.func.id, n.func.lineno))
            elif isinstance(n.func, ast.Attribute): calls.add((n.func.attr, n.func.end_lineno))
    syms = set(db.execute("SELECT name, start_line, end_line FROM symbols WHERE file_id = ? AND kind IN ('function', 'method', 'class')", (fid,)))
    compare("definitions", path, {(n, s) for n, s, _ in defs}, {(n, s) for n, s, _ in syms})
    compare("line ranges", path, {d for d in defs if (d[0], d[1]) in {(n, s) for n, s, _ in syms}}, {s for s in syms if (s[0], s[1]) in {(n, a) for n, a, _ in defs}})
    compare("calls", path, calls, set(db.execute("SELECT dst_name, line FROM edges WHERE src_file_id = ? AND edge_kind = 'call'", (fid,))))
print(f"{files} files")
for kind, (hit, missed, extra) in tally.items():
    print(f"{kind:12} found {hit}/{hit + len(missed)} ({100 * hit / (hit + len(missed)):.1f}%), extra {len(extra)} (precision {100 * hit / (hit + len(extra)):.1f}%)")
    if show: print("  missed:", missed[:show], "\n  extra:", extra[:show])
