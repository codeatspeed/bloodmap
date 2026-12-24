// Records what the playground shows about one repository: its files as vessels, and what `map`, `sym`,
// `read` and `refs` really print for the names it depends on most.
//
//   node scripts/playground.mjs <bloodmap binary> <checkout> <slug> <languages, by commas> <directory> [root file]
//
// Writes public/playground/<name>.json.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { vessels } from "./tree.mjs";

const [bin, repo, slug, langs, under, root] = process.argv.slice(2);
if (!under) { console.error("usage: playground.mjs <bloodmap binary> <checkout> <slug> <languages> <directory> [root file]"); process.exit(2); }
const NAMES = 260, LINES = 70, WIDE = 220;
const ask = (...args) => { const r = spawnSync(bin, [...args, "--root", repo], { encoding: "utf8", maxBuffer: 1 << 28 }); return { ok: r.status === 0, text: (r.stdout || r.stderr).trimEnd() }; };
const cut = (text) => { const l = text.split("\n"); return [...l.slice(0, LINES).map((x) => x.length > WIDE ? x.slice(0, WIDE) + "…" : x), ...(l.length > LINES ? [`(${l.length - LINES} more lines, cut for this page)`] : [])]; };

ask("index", "--force");
const db = new DatabaseSync(`${repo}/.bloodmap/index.db`);
const one = (sql) => Object.values(db.prepare(sql).get())[0];
const { tree, slot, files } = vessels(db, { langs: langs.split(","), under: under === "." ? "" : under + "/", most: 420, root });
const at = new Map(files.map((f, i) => [f.path, slot.get(i)]));
const names = db.prepare(`SELECT s.name, max(s.rank_score) AS k FROM symbols s JOIN files f ON f.id = s.file_id
  WHERE s.exported = 1 AND s.kind NOT IN ('heading', 'method') AND f.path LIKE '${under === "." ? "src" : under}/%' AND f.path NOT LIKE '%.test.%' AND length(s.name) > 3
  GROUP BY s.name ORDER BY k DESC LIMIT ${NAMES}`).all().map((r) => r.name);
const answers = {};
for (const name of names) {
  const uses = ask("refs", name, "--limit", "0", "--json");
  if (!uses.ok) continue;
  const rows = JSON.parse(uses.text), paths = new Set(rows.map((r) => r.path));
  const [def] = JSON.parse(ask("sym", name, "--limit", "1", "--json").text);
  answers[name] = {
    k: def.kind, s: `${def.path}:${def.start}-${def.end}`, d: at.get(def.path) ?? -1,
    n: rows.length, c: paths.size, f: [...paths].map((p) => at.get(p)).filter((x) => x !== undefined),
    refs: cut(ask("refs", name, "--limit", "40").text), sym: cut(ask("sym", name, "--limit", "12").text), read: cut(ask("read", name).text),
  };
}
const data = {
  slug, commit: execFileSync("git", ["-C", repo, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(), version: ask("--version").text,
  files: one("SELECT count(*) FROM files"), symbols: one("SELECT count(*) FROM symbols"), edges: one("SELECT count(*) FROM edges"),
  tree, map: cut(ask("map", "--budget", "1500").text), names: answers,
};
const to = new URL(`../public/playground/${slug.split("/")[1]}.json`, import.meta.url);
mkdirSync(new URL(".", to), { recursive: true });
writeFileSync(to, JSON.stringify(data));
console.log(`${slug}: ${tree.length} files drawn, ${Object.keys(answers).length} names`);
