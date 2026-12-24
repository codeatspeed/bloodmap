// Records everything the site shows about a real repository: its files as a vessel tree, what
// `refs` answers for its best-known symbols, and one agent session.
//
//   node scripts/extract.mjs <bloodmap binary> <hono checkout>
//
// Edits src/context.ts in the checkout for the `diff-ctx` step, and puts it back.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { encode } from "gpt-tokenizer/encoding/o200k_base";
import { vessels } from "./tree.mjs";

const [bin, repo] = process.argv.slice(2);
if (!repo) { console.error("usage: extract.mjs <bloodmap binary> <hono checkout>"); process.exit(2); }
const run = (...args) => execFileSync(bin, [...args, "--root", repo], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 });
const out = (name, data) => writeFileSync(new URL(`../src/data/${name}.json`, import.meta.url), JSON.stringify(data));
const tokens = (text) => encode(text, { disallowedSpecial: new Set() }).length;

run("index", "--force");
const db = new DatabaseSync(`${repo}/.bloodmap/index.db`);
const all = (sql) => db.prepare(sql).all();

const { tree, slot, files } = vessels(db, { langs: ["typescript", "javascript"], root: "src/context.ts" });

// ---- recorded refs ----
const top = all(`SELECT s.name, max(s.rank_score) AS k FROM symbols s JOIN files f ON f.id = s.file_id
  WHERE s.exported = 1 AND f.path LIKE 'src/%' AND f.path NOT LIKE '%.test.%' AND s.kind NOT IN ('heading') AND length(s.name) > 3
  GROUP BY s.name ORDER BY k DESC LIMIT 420`).map((s) => s.name);
const refs = {};
for (const name of top) {
  let rows;
  try { rows = JSON.parse(run("refs", name, "--limit", "0", "--json")); } catch { continue; }
  if (!Array.isArray(rows)) rows = rows.refs ?? rows.references;
  const hit = [...new Set(rows.map((x) => slot.get(files.findIndex((f) => f.path === x.path))))].filter((x) => x !== undefined);
  if (hit.length < 2) continue;
  const def = all(`SELECT f.path, s.start_line AS a, s.end_line AS b FROM symbols s JOIN files f ON f.id = s.file_id WHERE s.name = '${name}' AND s.exported = 1 ORDER BY s.rank_score DESC LIMIT 1`)[0];
  refs[name] = { n: rows.length, c: new Set(rows.map((x) => x.path)).size, f: hit, d: slot.get(files.findIndex((f) => f.path === def.path)) ?? -1, s: `${def.path}:${def.a}-${def.b}`, o: run("refs", name, "--limit", "7").trimEnd().split("\n").map((l) => l.slice(0, 120)) };
}

// ---- one session ----
const file = `${repo}/src/context.ts`, before = readFileSync(file, "utf8");
const session = [];
const step = (args, cut = 100) => { const text = run(...args); session.push({ cmd: args, tokens: tokens(text), lines: text.trimEnd().split("\n").slice(0, cut), more: Math.max(0, text.trimEnd().split("\n").length - cut) }); };
step(["sym", "redirect", "--limit", "4"]);
step(["trace", "Context.redirect", "--budget", "600"], 24);
step(["read", "Context.redirect"]);
step(["refs", "redirect", "--limit", "8"]);
const edited = before.replace("const locationString = String(location)\n", "const locationString = String(location)\n    if (!locationString) throw new TypeError('redirect() needs a location')\n");
if (edited === before) throw new Error("the edit did not apply");
try { writeFileSync(file, edited); step(["diff-ctx"], 12); } finally { writeFileSync(file, before); }

// ---- the guide's commands, with every combination of their flags ----
const guide = [
  { cmd: ["trace", "Context.redirect"], base: ["--budget", "3500"], flags: [["--budget 600", "Fit the answer in about 600 tokens instead of 3,500."], ["--json", "Structured output, for scripts."]] },
  { cmd: ["find", "cors preflight"], flags: [["--pkg src/middleware", "Only this directory."], ["--json", "Structured output, for scripts."]] },
  { cmd: ["map"], base: ["--budget", "4000"], flags: [["--budget 300", "Fit the answer in about 300 tokens instead of 4,000, at four bytes each."], ["--pkg src/jsx", "Only this directory."], ["--json", "Structured output, for scripts."]] },
  { cmd: ["sym", "redirect"], flags: [["--limit 3", "At most three answers instead of 20."], ["--pkg src/helper", "Only this directory."], ["--json", "Structured output, for scripts."]] },
  { cmd: ["read", "Context.redirect"], flags: [["--json", "Structured output, for scripts."]] },
  { cmd: ["refs", "HTTPException"], flags: [["--limit 5", "The first five lines instead of 100, and how many more there are."], ["--pkg src/middleware", "Only this directory."], ["--json", "Structured output, for scripts."]] },
  { cmd: ["diff-ctx"], flags: [["--json", "Structured output, for scripts."]] },
];
const variants = ({ cmd, flags }) => Array.from({ length: 1 << flags.length }, (_, bits) => {
  const on = flags.filter((_, k) => bits >> k & 1).map(([f]) => f);
  let text = "";
  try { text = run(...cmd, ...on.flatMap((f) => f.split(" "))); } catch {}
  const lines = text.trimEnd().split("\n"), keep = 60;
  return { lines: lines.slice(0, keep).map((l) => l.length > 6000 ? l.slice(0, 6000) + "…" : l), more: Math.max(0, lines.length - keep), tokens: tokens(text) };
});
const commands = [];
try { writeFileSync(file, edited); commands.push(...guide.map((g) => ({ cmd: g.cmd, flags: g.flags, out: variants(g) }))); } finally { writeFileSync(file, before); }
// `init` says one line, so what it wrote goes below it.
const lines = `${repo}/AGENTS.md`;
execFileSync("git", ["-C", repo, "diff", "--quiet", "HEAD"]);
const said = run("init", "--agent").trimEnd(), agents = readFileSync(lines, "utf8").trimEnd();
rmSync(lines);
commands.push({ cmd: ["init", "--agent"], flags: [], out: [{ lines: [said, "", "$ cat AGENTS.md", ...agents.split("\n")], more: 0, tokens: tokens(agents) }] });
out("guide", commands);

const def = JSON.parse(run("sym", "Context.redirect", "--limit", "1", "--json"));

out("tree", tree);
writeFileSync(new URL("../public/refs.json", import.meta.url), JSON.stringify(refs));
out("session", session);
out("strip", { path: "src/context.ts", tokens: tokens(before), from: def[0].start, to: def[0].end, lines: before.trimEnd().split("\n").map((l) => l.length) });
out("repo", { files: all("SELECT count(*) AS n FROM files")[0].n, symbols: all("SELECT count(*) AS n FROM symbols")[0].n, edges: all("SELECT count(*) AS n FROM edges")[0].n, commit: execFileSync("git", ["-C", repo, "log", "-1", "--format=%h"], { encoding: "utf8" }).trim() });
console.log(`${tree.length} of ${files.length} files in the tree, ${Object.keys(refs).length} symbols`);
