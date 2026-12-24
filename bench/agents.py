#!/usr/bin/env python3
"""Gives Claude Code the same tasks with and without bloodmap, and compares what they cost.

    python3 bench/agents.py run <bloodmap> <directory> <hono clone> <django clone> <cargo clone>
    python3 bench/agents.py report <directory>

`run` clones the three repositories into <directory> for every attempt and keeps each transcript there.
It uses your Claude account: the 30 attempts cost about $3.75 at API prices. `report` reads the
transcripts, prints the table, and writes bench/agents.json.

Both sides get the same model, tools and question. The one with bloodmap also has it on PATH, and has
the text that `bloodmap init --agent` writes added to its system prompt. It starts without an index.
The tasks were chosen before any of their results were seen.
"""
import collections, json, os, pathlib, shutil, statistics, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

EXPLORE = "Name the functions involved, in the order they run, each with its file and line. Do not change any files."
TASKS = {
    "cargo-explore": ("cargo", "How does cargo decide whether a unit is fresh or has to be rebuilt? " + EXPLORE),
    "django-explore": ("django", "How does Django decide which migrations to run, and in what order, when someone runs `manage.py migrate`? " + EXPLORE),
    "hono-explore": ("hono", "How does hono find the handlers for a request and run them, middleware included? " + EXPLORE),
    "django-impact": ("django", "I plan to add a required `user` parameter to `get_deleted_objects` in the admin. List every place in this repository that imports, calls or overrides it, with file and line, and say in a few words what each one would need. Do not change any files."),
    "hono-edit": ("hono", "Make `c.redirect()` throw a TypeError when it is given an empty location, and add a test for it. Then tell me which non-test code in this repository calls `redirect` and could pass an empty location. Dependencies are not installed, so do not run the tests."),
}
SIDES = ("without", "with")
RUNS = 3
TOOLS = "Bash,Read,Edit,Write,Grep,Glob"


def attempt(job):
    out, binary, sources, task, side, k = job
    repo, question = TASKS[task]
    work = out / "work" / f"{side}{k}" / task
    shutil.rmtree(work, ignore_errors=True)
    subprocess.run(["git", "clone", "-q", sources[repo], work], check=True)
    env, extra = dict(os.environ, CLAUDE_CODE_DISABLE_AUTO_MEMORY="1"), []
    if side == "with":
        env["PATH"] = f"{binary.parent}:{env['PATH']}"
        subprocess.run([binary, "init", "--agent"], cwd=work, check=True, stdout=subprocess.DEVNULL)
        extra = ["--append-system-prompt", (work / "AGENTS.md").read_text()]
    command = ["claude", "-p", question, *extra, "--model", "sonnet", "--setting-sources", "project", "--strict-mcp-config",
               "--no-session-persistence", "--tools", TOOLS, "--allowedTools", TOOLS, "--output-format", "stream-json", "--verbose"]
    with open(out / f"{task}.{side}.{k}.jsonl", "w") as f:
        subprocess.run(command, cwd=work, env=env, stdin=subprocess.DEVNULL, stdout=f, check=True)
    print(task, side, k, flush=True)


def report(out):
    rows = collections.defaultdict(list)
    for path in out.glob("*.jsonl"):
        task, side, _ = path.name.split(".", 2)
        calls = own = 0
        for line in path.read_text().splitlines():
            try: event = json.loads(line)
            except ValueError: continue
            if event.get("type") == "assistant":
                for part in event["message"]["content"]:
                    if part["type"] == "tool_use":
                        calls += 1
                        own += "bloodmap " in part["input"].get("command", "")
            if event.get("type") == "result":
                u = event["usage"]
                rows[task, side].append({"usd": event["total_cost_usd"], "calls": calls, "bloodmap_calls": own, "seconds": event["duration_ms"] / 1000,
                    "input_tokens": u["input_tokens"] + u["cache_creation_input_tokens"] + u["cache_read_input_tokens"],
                    "models": sorted(event["modelUsage"])})
    data = {}
    for task in TASKS:
        data[task] = {side: {"runs": len(r := rows[task, side]), **{key: round(statistics.median(x[key] for x in r), 3) for key in ("usd", "calls", "bloodmap_calls", "seconds", "input_tokens")},
                             "usd_each": sorted(round(x["usd"], 3) for x in r)} for side in SIDES}
    models = sorted({m for r in rows.values() for x in r for m in x["models"]})
    (pathlib.Path(__file__).parent / "agents.json").write_text(json.dumps({"models": models, "tasks": data}, indent=1) + "\n")
    print("| Task | Cost without | Cost with | | Tool calls | Input tokens | Time |\n|---|--:|--:|--:|--:|--:|--:|")
    for task, d in data.items():
        a, b = d["without"], d["with"]
        k = lambda x: f"{x / 1000:.0f}k"
        print(f"| {task} | ${a['usd']:.3f} | ${b['usd']:.3f} | {(b['usd'] / a['usd'] - 1) * 100:+.0f}% | {a['calls']:.0f} → {b['calls']:.0f} | {k(a['input_tokens'])} → {k(b['input_tokens'])} | {a['seconds']:.0f} → {b['seconds']:.0f} s |")
    print("models:", ", ".join(models))


if len(sys.argv) == 7 and sys.argv[1] == "run":
    out = pathlib.Path(sys.argv[3]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    sources = dict(zip(("hono", "django", "cargo"), (os.path.realpath(p) for p in sys.argv[4:7])))
    jobs = [(out, pathlib.Path(sys.argv[2]).resolve(), sources, t, s, k) for k in range(1, RUNS + 1) for t in TASKS for s in SIDES]
    with ThreadPoolExecutor(5) as pool: list(pool.map(attempt, jobs))
elif len(sys.argv) == 3 and sys.argv[1] == "report":
    report(pathlib.Path(sys.argv[2]))
else:
    sys.exit(__doc__)
