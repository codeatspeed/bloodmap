// Writes a deterministic 10,000-file polyglot monorepo: node bench/generate.mjs <dir> [files]
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";

const [dir, count = "10000"] = process.argv.slice(2);
if (!dir) { console.error("usage: generate.mjs <dir> [files]"); process.exit(2); }
if (existsSync(dir)) { console.error(`${dir} already exists`); process.exit(2); }

let seed = 0x2545f491;
const rand = (n) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };
const pick = (xs) => xs[rand(xs.length)];
const VERBS = "load parse render commit resolve merge encode decode fetch build check route cache index score flush attach".split(" ");
const NOUNS = "User Order Token Session Invoice Packet Buffer Config Schema Widget Account Report Cursor Batch Shard Ledger Policy".split(" ");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const snake = (s) => s.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase()).replace(/^_/, "");
const written = { ts: [], py: [], go: [], rs: [], blood: [] };

function put(path, text) {
  const full = join(dir, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text);
}
/** Names a file defines, unique to it. */
const names = (i) => ({ cls: pick(NOUNS) + pick(NOUNS) + i, fns: Array.from({ length: 3 + rand(4) }, (_, k) => pick(VERBS) + pick(NOUNS) + i + "x" + k) });
/** A few earlier files of the same language, earlier ones being likelier, as in real code. */
const deps = (lang) => { const xs = written[lang]; return xs.length ? Array.from({ length: 1 + rand(4) }, () => xs[Math.min(rand(xs.length), rand(xs.length))]) : []; };
const filler = (c, n) => Array.from({ length: n }, () => `    ${c} Keeps ${pick(NOUNS)} and ${pick(NOUNS)} consistent while we ${pick(VERBS)} them.`).join("\n");

const EMIT = {
  ts(i, pkg) {
    const n = names(i), d = deps("ts");
    return [`packages/${pkg}/src/${snake(n.cls)}.ts`, n, [
      ...d.map((x) => `import { ${x.cls}, ${x.fns[0]} } from "../${snake(x.cls)}";`),
      `export interface ${n.cls}Options { limit: number; label?: string }`,
      `export class ${n.cls} {`, `  private items: string[] = [];`, `  constructor(readonly options: ${n.cls}Options) {}`,
      `  process(input: string): string[] {`, filler("//", 3), `    const parts = input.split(",").map((s) => s.trim());`,
      ...d.map((x) => `    if (${x.fns[0]}(parts.length) > 3) { this.items.push(\`\${parts[0]}-${x.cls}\`); }`),
      `    return this.items.concat(parts);`, `  }`, `}`,
      ...n.fns.map((f) => `\n/** ${cap(f)} helper. */\nexport function ${f}(count: number, tag = "x"): number {\n${filler("//", 4)}\n  let total = count;\n  for (let k = 0; k < count; k++) {\n    total += k % 2 === 0 ? tag.length : -1;\n    if (total > 1000) { total = Math.floor(total / 2); }\n  }\n  return ${n.fns[0]} === ${f} ? total : ${n.fns[0]}(total);\n}`), "",
    ].join("\n")];
  },
  py(i, pkg) {
    const n = names(i), d = deps("py"), fns = n.fns.map(snake); n.py = fns;
    return [`services/${pkg}/${snake(n.cls)}.py`, n, [
      `"""${n.cls} service."""`, `import os`, ...d.map((x) => `from ${snake(x.cls)} import ${x.cls}, ${x.py[0]}`), "",
      `class ${n.cls}:`, `    def __init__(self, path):`, `        self.path = path`, "",
      `    def process(self, rows):`, filler("#", 3), `        out = []`, `        for row in rows:`,
      ...d.map((x) => `            out.append(${x.py[0]}(row))`), `            out.append(row.strip())`, `        return out`, "",
      ...fns.map((f) => `\ndef ${f}(value, limit=10):\n    """${f} helper."""\n${filler("#", 4)}\n    total = 0\n    for k in range(limit):\n        if k % 2:\n            total += len(str(value))\n        else:\n            total -= 1\n    return total\n`),
    ].join("\n")];
  },
  go(i, pkg) {
    const n = names(i), d = deps("go"); n.fns = n.fns.map(cap);
    return [`go/${pkg}/${snake(n.cls)}.go`, n, [
      `package ${pkg}`, "", `import (`, `\t"fmt"`, `\t"strings"`, `)`, "", `// ${n.cls} holds state.`, `type ${n.cls} struct {`, `\tName string`, `\tSize int`, `}`, "",
      `func (s *${n.cls}) Process(in []string) (string, error) {`, filler("//", 3), `\tif len(in) == 0 {`, `\t\treturn "", fmt.Errorf("empty")`, `\t}`,
      ...d.map((x) => `\ts.Size += ${x.fns[0]}(len(in))`), `\treturn strings.Join(in, ","), nil`, `}`,
      ...n.fns.map((f) => `\n// ${f} computes a value.\nfunc ${f}(n int) int {\n${filler("//", 4)}\n\ttotal := 0\n\tfor k := 0; k < n; k++ {\n\t\tif k%2 == 0 {\n\t\t\ttotal += k\n\t\t}\n\t}\n\treturn total\n}`), "",
    ].join("\n")];
  },
  rs(i, pkg) {
    const n = names(i), d = deps("rs"); n.fns = n.fns.map(snake);
    return [`crates/${pkg}/src/${snake(n.cls)}.rs`, n, [
      `use std::collections::HashMap;`, ...d.map((x) => `use crate::${snake(x.cls)}::{${x.cls}, ${x.fns[0]}};`), "",
      `#[derive(Debug, Clone)]`, `pub struct ${n.cls} {`, `    pub name: String,`, `    items: HashMap<String, u64>,`, `}`, "",
      `impl ${n.cls} {`, `    pub fn process<'a>(&mut self, input: &'a str) -> Option<&'a str> {`, filler("//", 3),
      ...d.map((x) => `        self.items.insert("${x.cls}".to_string(), ${x.fns[0]}(3));`), `        input.split(',').next()`, `    }`, `}`,
      ...n.fns.map((f) => `\n/// Computes ${f}.\npub fn ${f}(n: u64) -> u64 {\n${filler("//", 4)}\n    let mut total = 0;\n    for k in 0..n {\n        if k % 2 == 0 {\n            total += k;\n        }\n    }\n    total\n}`), "",
    ].join("\n")];
  },
  blood(i, pkg) {
    const n = names(i), d = deps("blood"); n.fns = n.fns.map(snake);
    return [`blood/${pkg}/src/${snake(n.cls)}.blood`, n, [
      `/// ${n.cls} state.`, `namespace ${pkg}`, "", `pub struct ${n.cls} { name: str, size: u64 }`, "",
      `pub fn ${n.cls}.process(mut s: ${n.cls}, input: str) -> u64 {`, filler("//", 3), ...d.map((x) => `    s.size += ${x.fns[0]}(3)`), `    s.size + input.len()`, `}`,
      ...n.fns.map((f) => `\n/// Computes ${f}.\npub fn ${f}(n: u64) -> u64 {\n${filler("//", 4)}\n    let total: u64 = 0\n    for k in 0..n {\n        if k % 2 == 0 { total += k }\n    }\n    total\n}`), "",
    ].join("\n")];
  },
};
const MANIFEST = {
  ts: (p) => [`packages/${p}/package.json`, JSON.stringify({ name: `@mono/${p}`, version: "1.0.0" }, null, 2) + "\n"],
  py: (p) => [`services/${p}/pyproject.toml`, `[project]\nname = "${p}"\n`], go: (p) => [`go/${p}/go.mod`, `module mono/${p}\n`],
  rs: (p) => [`crates/${p}/Cargo.toml`, `[package]\nname = "${p}"\nversion = "0.1.0"\n`], blood: (p) => [`blood/${p}/package.blood`, `Package { name: "${p}", version: "0.1.0" }\n`],
};
const LANGS = ["ts", "ts", "ts", "ts", "py", "py", "go", "go", "rs", "rs", "blood"];

put("pnpm-workspace.yaml", "packages:\n  - packages/*\n");
put("Cargo.toml", '[workspace]\nmembers = ["crates/*"]\n');
put(".gitignore", "node_modules/\n*.log\n");
let total = 3;
const seen = new Set();
const file = (path, text) => { put(path, text); total++; };
for (let i = 0; total < Number(count); i++) {
  const lang = pick(LANGS), pkg = `pkg${rand(40)}`;
  const [mp, mt] = MANIFEST[lang](pkg);
  if (!seen.has(mp)) { seen.add(mp); file(mp, mt); if (total >= Number(count)) break; }
  if (i % 12 === 11) { file(`docs/${pkg}/note-${i}.md`, `# Note ${i}\n\n${filler("", 12)}\n\n## Usage\n\n${filler("", 8)}\n`); continue; }
  if (i % 29 === 28) { file(`config/${pkg}/c${i}.json`, JSON.stringify({ id: i, tags: Array.from({ length: 20 }, () => pick(NOUNS)) }, null, 2) + "\n"); continue; }
  const [path, n, text] = EMIT[lang](i, pkg);
  written[lang].push(n);
  file(path, text);
}
console.log(`${total} files in ${dir}`);
