// Records everything the site shows about a real repository: its files as a vessel tree, what
// `refs` answers for its best-known symbols, and one agent session.
//
//   node scripts/extract.mjs <bloodmap binary> <hono checkout>
//
// Edits src/context.ts in the checkout for the `diff-ctx` step, and puts it back.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3-force";

const [bin, repo] = process.argv.slice(2);
if (!repo) { console.error("usage: extract.mjs <bloodmap binary> <hono checkout>"); process.exit(2); }
const run = (...args) => execFileSync(bin, [...args, "--root", repo], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 });
const out = (name, data) => writeFileSync(new URL(`../src/data/${name}.json`, import.meta.url), JSON.stringify(data));
const tokens = (text) => Math.round(Buffer.byteLength(text) / 4);

run("index", "--force");
const db = new DatabaseSync(`${repo}/.bloodmap/index.db`);
const all = (sql) => db.prepare(sql).all();

// ---- the vessel tree ----
// Two files are joined by the names one uses and the other defines. A name defined in many files
// says little, so its weight is split. The tree keeps each file's strongest link towards the root.
const files = all("SELECT id, path, line_count AS lines FROM files WHERE lang IN ('typescript', 'javascript')");
const at = new Map(files.map((f, i) => [f.id, i]));
const defs = new Map();
for (const { name, file_id } of all("SELECT DISTINCT name, file_id FROM symbols WHERE exported = 1 AND kind != 'method'"))
  if (at.has(file_id)) defs.set(name, [...(defs.get(name) ?? []), at.get(file_id)]);
const weight = files.map(() => new Map());
for (const { src_file_id, dst_name } of all("SELECT DISTINCT src_file_id, dst_name FROM edges WHERE edge_kind = 'import'")) {
  const from = at.get(src_file_id), to = defs.get(dst_name) ?? [];
  if (from === undefined || to.length > 6) continue;
  for (const t of to) if (t !== from) for (const [a, b] of [[from, t], [t, from]]) weight[a].set(b, (weight[a].get(b) ?? 0) + 1 / to.length);
}
const degree = weight.map((w) => w.size);
const root = files.findIndex((f) => f.path === "src/context.ts");
const parent = files.map(() => -1), depth = files.map(() => 0), branches = files.map(() => 0), order = [root], seen = new Set([root]);
for (;;) {
  let best = null;
  for (const a of order) for (const [b, w] of weight[a]) {
    if (seen.has(b)) continue;
    const score = w / (1 + depth[a] * 0.15) / Math.sqrt(1 + branches[a] * 0.12);
    if (!best || score > best[0]) best = [score, a, b];
  }
  if (!best) break;
  const [, a, b] = best;
  parent[b] = a; depth[b] = depth[a] + 1; branches[a]++; seen.add(b); order.push(b);
}
// Murray's law: a vessel's width, to a power, is the sum of those it feeds.
const r = files.map(() => 0);
for (const i of [...order].reverse()) { r[i] += 1; if (parent[i] >= 0) r[parent[i]] += r[i]; }
const nodes = order.map((i, k) => ({ i, x: Math.cos(k * 2.4) * Math.sqrt(k) * 20, y: Math.sin(k * 2.4) * Math.sqrt(k) * 12 }));
const slot = new Map(order.map((i, k) => [i, k]));
forceSimulation(nodes)
  .force("link", forceLink(order.slice(1).map((i) => ({ source: slot.get(parent[i]), target: slot.get(i) }))).distance((l) => 12 + 9 * Math.sqrt(r[l.target.i])).strength(0.9))
  .force("charge", forceManyBody().strength(-46).distanceMax(420))
  .force("collide", forceCollide(5))
  .force("x", forceX().strength(0.006)).force("y", forceY().strength(0.022))
  .stop().tick(900);
const tree = order.map((i, k) => ({
  p: files[i].path, l: files[i].lines, d: degree[i], u: parent[i] < 0 ? -1 : slot.get(parent[i]),
  x: Math.round(nodes[k].x), y: Math.round(nodes[k].y), w: +(r[i] ** (1 / 2.3)).toFixed(2),
}));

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
  refs[name] = { n: rows.length, f: hit, d: slot.get(files.findIndex((f) => f.path === def.path)) ?? -1, s: `${def.path}:${def.a}-${def.b}`, o: run("refs", name, "--limit", "7").trimEnd().split("\n").map((l) => l.slice(0, 120)) };
}

// ---- one session ----
const file = `${repo}/src/context.ts`, before = readFileSync(file, "utf8");
const session = [];
const step = (args, cut = 100) => { const text = run(...args); session.push({ cmd: args, tokens: tokens(text), lines: text.trimEnd().split("\n").slice(0, cut), more: Math.max(0, text.trimEnd().split("\n").length - cut) }); };
step(["map", "--budget", "800"], 14);
step(["sym", "redirect", "--limit", "4"]);
step(["read", "Context.redirect"]);
step(["refs", "redirect", "--limit", "8"]);
const edited = before.replace("const locationString = String(location)\n", "const locationString = String(location)\n    if (!locationString) throw new TypeError('redirect() needs a location')\n");
if (edited === before) throw new Error("the edit did not apply");
try { writeFileSync(file, edited); step(["diff-ctx"], 12); } finally { writeFileSync(file, before); }
const def = JSON.parse(run("sym", "Context.redirect", "--limit", "1", "--json"));

out("tree", tree);
writeFileSync(new URL("../public/refs.json", import.meta.url), JSON.stringify(refs));
out("session", session);
out("strip", { path: "src/context.ts", tokens: tokens(before), from: def[0].start, to: def[0].end, lines: before.trimEnd().split("\n").map((l) => l.length) });
out("repo", { files: all("SELECT count(*) AS n FROM files")[0].n, symbols: all("SELECT count(*) AS n FROM symbols")[0].n, edges: all("SELECT count(*) AS n FROM edges")[0].n, commit: execFileSync("git", ["-C", repo, "log", "-1", "--format=%h"], { encoding: "utf8" }).trim() });
console.log(`${tree.length} of ${files.length} files in the tree, ${Object.keys(refs).length} symbols`);
