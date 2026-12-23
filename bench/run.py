"""Measures bloodmap against its targets.

usage: python3 bench/run.py <bloodmap binary> [repo ...]

Generates a 10,000-file monorepo under bench/work/ on first use. Any repos given are also indexed
cold, into their own .bloodmap/. Files are in the page cache throughout: dropping it needs root.
Takes about half a minute.
"""
import os, platform, random, re, shutil, statistics, subprocess, sys, time

here = os.path.dirname(os.path.abspath(__file__))
if len(sys.argv) < 2: sys.exit(__doc__)
binary = os.path.abspath(sys.argv[1])
mono = os.path.join(here, "work", "mono-10k")
if not os.path.exists(mono): subprocess.run(["node", os.path.join(here, "generate.mjs"), mono, "10000"], check=True)

def run(root, *args):
    """Runs one command. Returns wall ms, sync ms, answer ms, peak RSS in MB, and its output."""
    t = time.perf_counter()
    p = subprocess.Popen([binary, *args, "--time", "--root", root], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    out, err = p.stdout.read(), p.stderr.read()
    _, status, usage = os.wait4(p.pid, 0)
    wall = (time.perf_counter() - t) * 1e3
    p.returncode = os.waitstatus_to_exitcode(status)
    m = re.search(rb"sync (\d+) us, answer (\d+) us", err)
    if p.returncode or not m: sys.exit(f"{args} failed: {err.decode()}")
    rss = usage.ru_maxrss / (1 << 20 if sys.platform == "darwin" else 1000)
    return wall, int(m[1]) / 1e3, int(m[2]) / 1e3, rss, out

def row(what, xs, target, unit="ms"):
    xs = sorted(xs)
    med = statistics.median(xs)
    verdict = "" if target is None else ("met" if med < target else "MISSED")
    goal = "" if target is None else f"< {target} {unit}"
    print(f"| {what} | {xs[0]:.1f} | {med:.1f} | {xs[int(len(xs) * .9)]:.1f} | {goal} | {verdict} |")
    return med

cpu = next((l.split(":")[1].strip() for l in open("/proc/cpuinfo") if l.startswith("model name")), "") if os.path.exists("/proc/cpuinfo") else platform.processor()
print(f"{platform.system()} {platform.machine()}, {os.cpu_count()} x {cpu}\nload before: {os.getloadavg()[0]:.1f}\n")
print("| measurement (ms unless noted) | best | median | p90 | target | median vs target |\n|---|---|---|---|---|---|")

shutil.rmtree(os.path.join(mono, ".bloodmap"), ignore_errors=True)
cold = [run(mono, "index", "--force") for _ in range(15)]
row("cold index, 10k files", [c[0] for c in cold], 500)
time.sleep(0.05); run(mono, "index"); run(mono, "index")

sources = sorted(os.path.join(d, f) for d, _, fs in os.walk(os.path.join(mono, "packages")) for f in fs if f.endswith(".ts"))
random.seed(1)
def warm(change):
    out = []
    for _ in range(30):
        for f in random.sample(sources, 3): change(f)
        time.sleep(0.03)  # past the file system's clock tick, or the next sync rechecks these files
        out.append(run(mono, "index"))
        assert b", 3 parsed" in out[-1][4], out[-1][4]
    return out
row("sync after touching 3 files", [w[1] for w in warm(os.utime)], 10)
originals = {}
def edit(f):
    if f not in originals: originals[f] = open(f).read()
    with open(f, "a") as h: h.write(f"export function added{random.randrange(10**9)}() {{ return process(1) }}\n")
edits = warm(edit)
row("sync after adding a function to 3 files", [w[1] for w in edits], 10)
for f, text in originals.items(): open(f, "w").write(text)
time.sleep(0.05); run(mono, "index", "--force"); run(mono, "index")
clean = [run(mono, "index") for _ in range(30)]
row("sync with nothing changed", [c[1] for c in clean], None)

name = re.search(rb"function (\w+)", run(mono, "map", "--budget", "400")[4])[1].decode()
queries = [("sym", name), ("sym", "usrtok"), ("refs", name), ("read", name), ("map",)]
peak = max(c[3] for c in cold)
for q in queries:
    rs = [run(mono, *q) for _ in range(30)]
    peak = max(peak, *(r[3] for r in rs))
    label = "map (budget 4000)" if q == ("map",) else "sym, fuzzy" if q[1] == "usrtok" else f"{q[0]}, exact name"
    row(f"query: {label}", [r[2] for r in rs], 5)
    if q[0] == "refs": whole = [r[0] for r in rs]
row("whole `refs` process: start, sync, answer, exit", whole, None)
size = os.path.getsize(binary) / 1e6
print(f"\npeak RSS {peak:.1f} MB (target < 50: {'met' if peak < 50 else 'MISSED'})")
print(f"binary   {size:.2f} MB (target < 5: {'met' if size < 5 else 'MISSED'})")

for repo in sys.argv[2:]:
    rs = [run(os.path.abspath(repo), "index", "--force") for _ in range(5)]
    files = int(re.match(rb"(\d+) files", rs[0][4])[1])
    db = os.path.getsize(os.path.join(repo, ".bloodmap", "index.db")) / 1e6
    print(f"{os.path.basename(os.path.abspath(repo))}: {files} files, cold median {statistics.median(r[0] for r in rs):.0f} ms, peak RSS {max(r[3] for r in rs):.0f} MB, index {db:.0f} MB")
