#!/usr/bin/env python3
"""How many tokens it takes to read one symbol, against the whole file it is in.

    python3 bench/tokens.py <bloodmap> <repository> ...

Takes the 200 functions, classes and types that `bloodmap map` would rank first in each repository, not
ones picked by hand. Needs `pip install tiktoken`. The counts are of OpenAI's o200k_base; other models
split text a little differently.
"""
import os, sqlite3, statistics, subprocess, sys
import tiktoken

if len(sys.argv) < 3: sys.exit(__doc__)
binary, count = os.path.realpath(sys.argv[1]), lambda text: len(tiktoken.get_encoding("o200k_base").encode(text, disallowed_special=()))
print("| Repository | Symbols | The whole file, median | `bloodmap read`, median | Smaller than the file | Median saving |\n|---|--:|--:|--:|--:|--:|")
for repo in sys.argv[2:]:
    subprocess.run([binary, "index"], cwd=repo, check=True, stdout=subprocess.DEVNULL)
    db = sqlite3.connect(os.path.join(repo, ".bloodmap/index.db"))
    names = db.execute("""SELECT f.path, s.name FROM symbols s JOIN files f ON f.id = s.file_id
        WHERE s.exported = 1 AND s.kind NOT IN ('heading', 'table', 'module') ORDER BY s.rank_score DESC, s.id LIMIT 200""").fetchall()
    whole, part = [], []
    for path, name in names:
        answer = subprocess.run([binary, "read", f"{path}:{name}"], cwd=repo, capture_output=True, text=True)
        if answer.returncode: sys.exit(f"{repo}: read {path}:{name}: {answer.stderr}")
        whole.append(count(open(os.path.join(repo, path), encoding="utf8", errors="replace").read()))
        part.append(count(answer.stdout))
    origin = subprocess.run(["git", "remote", "get-url", "origin"], cwd=repo, capture_output=True, text=True).stdout.strip().split("github.com/")[-1].removesuffix(".git")
    saved = statistics.median(1 - p / w for p, w in zip(part, whole))
    print(f"| {origin} | {len(names)} | {statistics.median(whole):,.0f} | {statistics.median(part):,.0f} | {sum(p < w for p, w in zip(part, whole))} of {len(names)} | {saved:.0%} |", flush=True)
