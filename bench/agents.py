#!/usr/bin/env python3
"""Asks coding agents questions about real repositories, with bloodmap, with other code-search tools, and with none.

    python3 bench/agents.py setup  <dir> <repositories,>             clone each one once per tool
    python3 bench/agents.py index  <dir> <repositories,>             build every index, and time it
    python3 bench/agents.py run    <dir> <agents,> <arms,> <tasks,> <attempts> [at once]
    python3 bench/agents.py report <dir> [results.json]              the table, and the results as JSON

Agents: claude, codex. Arms: none, bloodmap, codegraph, cbm (codebase-memory-mcp), serena.
Put the tools, or links to them, in <dir>/tools: `bloodmap`, `codegraph`, `codebase-memory-mcp`, `serena`,
`serena-hooks`. Go repositories also need `go` and `gopls` there, for Serena.

`run` uses your Claude and Codex accounts, and starts Codex WITHOUT its sandbox, so give it only
clones you can throw away. Every transcript is kept in <dir>/runs; attempts already there are skipped.

Each arm gets the same agent, model, built-in tools and question, and each tool everything that its own
installer sets up by default, or that its documentation recommends:

    bloodmap              the command, and what `bloodmap init` writes into AGENTS.md
    CodeGraph             the MCP server, what `codegraph install` writes into AGENTS.md, and its prompt hook
    codebase-memory-mcp   the MCP server, its hooks for the start of a session and for searches, and its skill
    Serena                the MCP server, and for Codex the hook its documentation recommends

Two of these are copied by hand from what the installers write: <dir>/codegraph-instructions.md and
<dir>/cbm-skill.md. Indexes are built before any attempt. codebase-memory-mcp's hooks need its background
process: start it first with `HOME=<dir>/home <dir>/tools/codebase-memory-mcp daemon start`.
"""
import collections, json, os, pathlib, re, shutil, statistics as st, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from agent_tasks import NEW, REPOS, TUNED

TASKS = {**NEW, **TUNED}
ARMS = ("none", "bloodmap", "codegraph", "cbm", "serena")
CLAUDE, CODEX, EFFORT = "sonnet", "gpt-6.3-astra", "low"
# Dollars per million input, cached and output tokens. Codex reports tokens only.
CODEX_PRICE = (8.0, 0.4, 40.0)
# Agent instructions a repository brings along would differ from the tools' own.
DROP = (".claude", ".codex", ".agents")


def tool_env(d, arm):
    home = d / "home"
    home.mkdir(exist_ok=True)
    env = {"HOME": str(home), "DO_NOT_TRACK": "1", "CODEGRAPH_TELEMETRY": "0", "PATH": f"{d / 'tools'}:{os.environ['PATH']}"}
    if arm == "serena":
        env.update({k: os.environ.get(k, str(pathlib.Path.home() / v)) for k, v in (("RUSTUP_HOME", ".rustup"), ("CARGO_HOME", ".cargo"))})
    return env


def setup(d, repos):
    for repo in repos:
        url, commit, _ = REPOS[repo]
        first = d / "repos" / "none" / repo
        if not first.exists():
            subprocess.run(["git", "clone", "-q", url, first], check=True)
            subprocess.run(["git", "-C", first, "checkout", "-q", commit], check=True)
            for x in DROP: shutil.rmtree(first / x, ignore_errors=True)
            for name in ("AGENTS.md", "CLAUDE.md"):
                for f in first.rglob(name):
                    if "node_modules" not in f.parts: f.unlink()
        for arm in ARMS[1:]:
            to = d / "repos" / arm / repo
            if not to.exists(): shutil.copytree(first, to, symlinks=True)


def index(d, repos):
    out = d / "index.json"
    done = json.loads(out.read_text()) if out.exists() else {}
    for repo in repos:
        for arm in ARMS[1:]:
            if f"{arm} {repo}" in done: continue
            at, tool, env = d / "repos" / arm / repo, d / "tools", {**os.environ, **tool_env(d, arm)}
            if arm == "serena": subprocess.run([tool / "serena", "project", "create", "--language", REPOS[repo][2], "."], cwd=at, env=env, capture_output=True)
            cmd = {"bloodmap": [tool / "bloodmap", "index", "--force"], "codegraph": [tool / "codegraph", "init"],
                   "cbm": [tool / "codebase-memory-mcp", "cli", "index_repository", "--repo-path", at], "serena": [tool / "serena", "project", "index", "."]}[arm]
            a = time.time()
            p = subprocess.run(cmd, cwd=at, env=env, capture_output=True, text=True)
            done[f"{arm} {repo}"] = {"seconds": round(time.time() - a, 2), "code": p.returncode}
            print(arm, repo, done[f"{arm} {repo}"], (p.stdout + p.stderr)[-200:] if p.returncode else "", flush=True)
            out.write_text(json.dumps(done, indent=1))


def server(d, arm, agent, repo):
    """The MCP server of an arm: its name, command and arguments."""
    tool = d / "tools"
    if arm == "codegraph": return "codegraph", tool / "codegraph", ["serve", "--mcp", "--no-telemetry"]
    if arm == "cbm": return "codebase-memory-mcp", tool / "codebase-memory-mcp", []
    if arm == "serena": return "serena", tool / "serena", ["start-mcp-server", "--context", "claude-code" if agent == "claude" else "codex", "--project", str(repo), "--enable-web-dashboard", "false"]
    return None


def instructions(d, arm):
    if arm == "bloodmap": return subprocess.run([d / "tools/bloodmap", "init", "--print"], capture_output=True, text=True, check=True).stdout
    # What `codegraph install` writes into AGENTS.md, saved there by hand.
    if arm == "codegraph": return (d / "codegraph-instructions.md").read_text()
    return ""


def hooks(d, arm, agent):
    """The hooks an arm's installer sets up: by event, what they match and the command they run."""
    def script(name, command):
        # The agent runs hooks with its own home, but the index is in the tool's.
        at, env = d / "tools" / name, tool_env(d, arm)
        text = "#!/bin/sh\n" + "".join(f"export {k}='{v}'\n" for k, v in env.items() if k != "PATH") + f"exec {command}\n"
        if not at.exists():
            at.write_text(text)
            at.chmod(0o755)
        return str(at)
    if arm == "codegraph": return {"UserPromptSubmit": [("", script("codegraph-hook", f"'{d}/tools/codegraph' prompt-hook"))]}
    if arm == "cbm":
        run = script("cbm-hook", f"'{d}/tools/codebase-memory-mcp' hook-augment")
        if agent == "codex": return {"SessionStart": [("startup", run)], "PreToolUse": [("Bash", run)]}
        return {"SessionStart": [("startup", run)], "PreToolUse": [("Grep|Glob|Bash", run)], "PostToolUse": [("Read|mcp__.*codebase-memory-mcp__.*", run)]}
    if arm == "serena" and agent == "codex": return {"SessionStart": [("startup", script("serena-hook", f"'{d}/tools/serena-hooks' activate --client=codex"))]}
    return {}


def attempt(job):
    d, agent, arm, task, k = job
    path = d / "runs" / f"{task}.{agent}.{arm}.{k}.jsonl"
    if path.exists() or agent in stopped: return
    repo, question = (d / "repos" / arm / TASKS[task][0]).resolve(), TASKS[task][1]
    env = dict(os.environ, CLAUDE_CODE_DISABLE_AUTO_MEMORY="1", MCP_TIMEOUT="120000")
    if arm in ("bloodmap", "codegraph"):
        own = d / "path" / arm
        own.mkdir(parents=True, exist_ok=True)
        if not (own / arm).exists(): (own / arm).symlink_to(d / "tools" / arm)
        env["PATH"] = f"{own}:{env['PATH']}"
    mcp, extra, hook = server(d, arm, agent, repo), instructions(d, arm), hooks(d, arm, agent)
    if arm == "cbm":
        for skills in (".claude", ".agents"):
            skill = repo / skills / "skills/codebase-memory/SKILL.md"
            skill.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(d / "cbm-skill.md", skill)
    if agent == "claude":
        tools = "Bash,Read,Edit,Write,Grep,Glob"
        c = ["claude", "-p", question, "--model", CLAUDE, "--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence", "--output-format", "stream-json", "--verbose", "--max-budget-usd", "2"]
        if extra: c += ["--append-system-prompt", extra]
        if mcp:
            c += ["--mcp-config", json.dumps({"mcpServers": {mcp[0]: {"command": str(mcp[1]), "args": mcp[2], "env": tool_env(d, arm)}}})]
            tools += ",ToolSearch" + (",Skill" if arm == "cbm" else "")
        if hook: c += ["--settings", json.dumps({"hooks": {on: [{"matcher": m, "hooks": [{"type": "command", "command": run, "timeout": 60}]} for m, run in v] for on, v in hook.items()}})]
        c += ["--tools", tools, "--allowedTools", tools + (f",mcp__{mcp[0]}" if mcp else "")]
    else:
        c = ["codex", "exec", "--json", "--ephemeral", "--ignore-user-config", "-m", CODEX, "-c", f'model_reasoning_effort="{EFFORT}"', "-c", 'approval_policy="never"', "-s", "danger-full-access"]
        if extra: c += ["-c", "developer_instructions=" + json.dumps(extra)]
        if mcp:
            n = "mcp_servers." + mcp[0].replace("-", "_")
            c += ["-c", f"{n}.command={json.dumps(str(mcp[1]))}", "-c", f"{n}.args={json.dumps(mcp[2])}", "-c", f"{n}.startup_timeout_sec=120"]
            for a, b in tool_env(d, arm).items(): c += ["-c", f"{n}.env.{a}={json.dumps(b)}"]
        if hook: c.append("--dangerously-bypass-hook-trust")
        for on, v in hook.items():
            # Codex reads these as TOML. A JSON string is also a TOML string.
            c += ["-c", f"hooks.{on}=[" + ", ".join(f"{{matcher={json.dumps(m)}, hooks=[{{type=\"command\", command={json.dumps(run)}, timeout=60}}]}}" for m, run in v) + "]"]
        c.append(question)
    a = time.time()
    try:
        p = subprocess.run(c, cwd=repo, env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=900)
        said, code, err = p.stdout, p.returncode, p.stderr[-600:]
    except subprocess.TimeoutExpired as e:
        said, code, err = (e.stdout or b"").decode(errors="replace"), -1, "timed out"
    if code and LIMIT.search(said):
        stopped.add(agent)
        return print(path.name, "not counted: the account's usage limit", flush=True)
    path.write_text(said + json.dumps({"type": "bench", "seconds": round(time.time() - a, 1), "code": code, "err": err}) + "\n")
    print(path.name, code, round(time.time() - a), flush=True)


LIMIT = re.compile(r"hit your (usage )?limit|usage limit reached|rate_limit_error")
stopped = set()  # agents whose account has run out: their other attempts are left for a later `run`


def is_own(command): return "bloodmap " in command or "codegraph " in command


def load(p):
    """What one attempt cost and answered."""
    r = {"usd": 0, "calls": 0, "own": 0, "answer": "", "code": 0, "seconds": 0}
    for line in p.read_text().splitlines():
        try: e = json.loads(line)
        except ValueError: continue
        t = e.get("type")
        if t == "assistant":
            for c in e["message"]["content"]:
                if c["type"] == "tool_use":
                    r["calls"] += 1
                    r["own"] += c["name"].startswith("mcp__") or is_own(str(c["input"].get("command", "")))
        elif t == "result": r["usd"], r["answer"] = e["total_cost_usd"], e.get("result", "")
        elif t == "item.completed":
            i = e["item"]
            if i["type"] in ("command_execution", "mcp_tool_call"):
                r["calls"] += 1
                r["own"] += i["type"] == "mcp_tool_call" or is_own(i.get("command", ""))
            if i["type"] == "agent_message": r["answer"] = i["text"]
        elif t == "turn.completed":
            u = e["usage"]
            cached = u["cached_input_tokens"]
            r["usd"] = ((u["input_tokens"] - cached) * CODEX_PRICE[0] + cached * CODEX_PRICE[1] + u["output_tokens"] * CODEX_PRICE[2]) / 1e6
        elif t == "bench": r["seconds"], r["code"] = e["seconds"], e["code"]
    # A key counts when the answer has the name, and its line give or take two. A name that the question
    # gives need not be repeated.
    _, question, keys = TASKS[p.name.split(".")[0]]
    answer = r.pop("answer")
    lines = {int(x) for x in re.findall(r"(?<![\d.])\d{1,5}(?!\d)", answer)}
    r["right"] = round(sum((name in answer or name in question) and any(n + k in lines for k in range(-2, 3)) for name, n in keys) / len(keys), 3)
    r["usd"] = round(r["usd"], 4)
    return r


def report(d, out):
    runs = collections.defaultdict(list)
    for p in sorted((d / "runs").glob("*.jsonl")):
        task, agent, arm, _ = p.name.split(".", 3)
        runs[agent, task, arm].append(load(p))
    for agent in ("claude", "codex"):
        for name, tasks in (("new", NEW), ("tuned", TUNED)):
            have = [a for a in ARMS if any((agent, t, a) in runs for t in tasks)]
            if not have: continue
            print(f"\n{agent}, {name} questions: median cost, calls and seconds; mean share of the key places named")
            total = {a: [0, 0, 0, []] for a in have}
            for t in tasks:
                for a in have:
                    v = runs.get((agent, t, a))
                    if not v: print(f"  {t:10}{a:10} -"); total[a][3].append(None); continue
                    m = [st.median(x[k] for x in v) for k in ("usd", "calls", "seconds")] + [st.mean(x["right"] for x in v)]
                    bad = sum(x["code"] != 0 for x in v)
                    print(f"  {t:10}{a:10} n={len(v)} ${m[0]:.3f} {m[1]:4.0f} calls ({st.median(x['own'] for x in v):.0f} own) {m[2]:4.0f} s {m[3]:5.0%}{f' {bad} FAILED' if bad else ''}")
                    for k in range(3): total[a][k] += m[k]
                    total[a][3].append(m[3])
            for a, (usd, calls, sec, right) in total.items():
                if None in right: continue
                print(f"  {'all':10}{a:10}     ${usd:.3f} {calls:4.0f} calls {sec:9.0f} s {st.mean(right):5.0%}")
    if out:
        rows = [{"agent": g, "task": t, "arm": a, "set": "new" if t in NEW else "tuned", "attempts": v} for (g, t, a), v in sorted(runs.items())]
        timed = d / "index.json"
        out.write_text(json.dumps({"index": json.loads(timed.read_text()) if timed.exists() else {}, "runs": rows}, indent=1) + "\n")


def main(a):
    if len(a) < 2 or a[0] not in ("setup", "index", "run", "report"): sys.exit(__doc__)
    d = pathlib.Path(a[1]).resolve()
    if a[0] == "setup": setup(d, a[2].split(","))
    elif a[0] == "index": index(d, a[2].split(","))
    elif a[0] == "report": report(d, pathlib.Path(a[2]) if len(a) > 2 else None)
    else:
        (d / "runs").mkdir(exist_ok=True)
        jobs = [(d, g, arm, t, k) for k in range(1, int(a[5]) + 1) for t in a[4].split(",") for g in a[2].split(",") for arm in a[3].split(",")]
        with ThreadPoolExecutor(int(a[6]) if len(a) > 6 else 4) as x: list(x.map(attempt, jobs))


if __name__ == "__main__": main(sys.argv[1:])
