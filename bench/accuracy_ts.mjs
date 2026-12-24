// Compares the index with the TypeScript compiler's own syntax tree.
// usage: node bench/accuracy_ts.mjs <bloodmap> <repo> <path to node_modules/typescript/lib/typescript.js>
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const [bin, repo, tsPath] = process.argv.slice(2);
const ts = createRequire(import.meta.url)(resolve(tsPath));
execFileSync(bin, ["index", "--force", "--root", repo]);
const db = new DatabaseSync(join(repo, ".bloodmap/index.db"), { readOnly: true });
const files = db.prepare("SELECT id, path FROM files WHERE lang IN ('typescript', 'javascript')").all();
const symsOf = db.prepare("SELECT name, start_line s, end_line e, exported x FROM symbols WHERE file_id = ?");
const importsOf = db.prepare("SELECT dst_name n FROM edges WHERE src_file_id = ? AND edge_kind = 'import'");
const callsOf = db.prepare("SELECT dst_name n, line l FROM edges WHERE src_file_id = ? AND edge_kind = 'call'");

const tally = () => ({ hit: 0, miss: 0, extra: 0, missed: [], extras: [] });
const nested = [], unexplained = []; // extra symbols that are functions inside other code, and the rest
const T = { symbols: tally(), "symbol line ranges": tally(), exports: tally(), imports: tally(), calls: tally() };
function compare(t, want, got, path) {
  for (const w of want) if (got.has(w)) t.hit++; else { t.miss++; t.missed.push(`${path}: ${w}`); }
  for (const g of got) if (!want.has(g)) { t.extra++; t.extras.push(`${path}: ${g}`); }
}

for (const f of files) {
  const text = readFileSync(join(repo, f.path), "utf8");
  const sf = ts.createSourceFile(f.path, text, ts.ScriptTarget.Latest, true);
  const line = (pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
  const want = { symbols: new Set(), ranges: new Set(), exports: new Set(), imports: new Set(), calls: new Set() };
  const exported = new Set();
  const add = (rawName, node, isExported) => {
    const name = rawName?.replace(/^#/, ""); // the index stores private names bare
    if (!name || !/^[\w$]+$/.test(name)) return;
    const start = line((ts.canHaveDecorators(node) && ts.getDecorators(node)?.length ? node.name ?? node : node).getStart(sf));
    want.symbols.add(name); want.ranges.add(`${name}:${start}-${line(node.end)}`);
    if (isExported) want.exports.add(name);
  };
  const mods = (n) => (ts.canHaveModifiers(n) ? ts.getModifiers(n) ?? [] : []);
  const isExport = (n) => mods(n).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  const overloads = new Set();
  const top = (n) => {
    if (ts.isExportDeclaration(n) && n.exportClause && ts.isNamedExports(n.exportClause) && !n.moduleSpecifier) n.exportClause.elements.forEach((e) => exported.add((e.propertyName ?? e.name).text));
    if (ts.isExportAssignment(n) && ts.isIdentifier(n.expression)) exported.add(n.expression.text);
    if (ts.isFunctionDeclaration(n)) { if (n.body) add(n.name?.text, n, isExport(n)); else overloads.add(n.name?.text); }
    else if (ts.isClassDeclaration(n)) {
      add(n.name?.text, n, isExport(n));
      for (const m of n.members) if ((ts.isMethodDeclaration(m) || ts.isAccessor(m) || ts.isConstructorDeclaration(m)) && m.body) add(m.name?.text ?? "constructor", m, false);
    } else if (ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isEnumDeclaration(n)) add(n.name.text, n, isExport(n));
    else if (ts.isVariableStatement(n)) for (const d of n.declarationList.declarations) if (ts.isIdentifier(d.name)) add(d.name.text, n, isExport(n));
  };
  sf.statements.forEach(top);
  for (const name of exported) if (want.symbols.has(name)) want.exports.add(name);
  const inner = new Set(), isFunction = (n) => n && (ts.isArrowFunction(n) || ts.isFunctionExpression(n));
  const visit = (n) => {
    if (((ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n) || ts.isAccessor(n) || ts.isFunctionExpression(n)) && n.body) || isFunction(n.initializer)) inner.add(n.name?.getText(sf).replace(/^#/, ""));
    // The index also records which module a file imports, by its base name.
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier) want.imports.add(n.moduleSpecifier.text.replace(/\/+$/, "").replace(/^.*\//, "").replace(/(.)\.[^.]*$/, "$1"));
    if (ts.isImportDeclaration(n) && n.importClause) {
      const c = n.importClause;
      if (c.name) want.imports.add(c.name.text);
      if (c.namedBindings && ts.isNamedImports(c.namedBindings)) c.namedBindings.elements.forEach((e) => want.imports.add((e.propertyName ?? e.name).text));
      else if (c.namedBindings) want.imports.add(c.namedBindings.name.text);
    }
    if (ts.isExportDeclaration(n) && n.moduleSpecifier && n.exportClause && ts.isNamedExports(n.exportClause)) n.exportClause.elements.forEach((e) => want.imports.add((e.propertyName ?? e.name).text));
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const callee = n.expression, id = ts.isIdentifier(callee) ? callee : ts.isPropertyAccessExpression(callee) ? callee.name : null;
      if (id && id.text !== "require") want.calls.add(`${id.text.replace(/^#/, "")}:${line(id.getStart(sf))}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  const syms = symsOf.all(f.id);
  compare(T.symbols, want.symbols, new Set(syms.map((s) => s.name).filter((n) => !overloads.has(n) || want.symbols.has(n))), f.path);
  for (const { name } of syms) if (!want.symbols.has(name) && !overloads.has(name)) (inner.has(name) ? nested : unexplained).push(`${f.path}: ${name}`);
  // A range is only wrong if the name was found but its lines were not.
  const got = new Set(syms.map((s) => `${s.name}:${s.s}-${s.e}`)), names = new Set(syms.map((s) => s.name));
  compare(T["symbol line ranges"], new Set([...want.ranges].filter((r) => names.has(r.slice(0, r.lastIndexOf(":"))) && !overloads.has(r.slice(0, r.lastIndexOf(":"))))), got, f.path);
  T["symbol line ranges"].extra = 0;
  compare(T.exports, want.exports, new Set(syms.filter((s) => s.x && want.symbols.has(s.name)).map((s) => s.name)), f.path);
  compare(T.imports, want.imports, new Set(importsOf.all(f.id).map((r) => r.n)), f.path);
  compare(T.calls, want.calls, new Set(callsOf.all(f.id).map((r) => `${r.n}:${r.l}`)), f.path);
}
console.log(`${files.length} files`);
for (const [k, t] of Object.entries(T)) {
  console.log(`${k.padEnd(20)} found ${t.hit}/${t.hit + t.miss} (${((100 * t.hit) / (t.hit + t.miss)).toFixed(1)}%)${k.endsWith("ranges") ? "" : `, extra ${t.extra} (precision ${((100 * t.hit) / (t.hit + t.extra)).toFixed(1)}%)`}`);
  if (process.env.SHOW) console.log("  missed:", t.missed.slice(0, +process.env.SHOW).join(" | "), "\n  extra:", t.extras.slice(0, +process.env.SHOW).join(" | "));
}
console.log(`extra symbols: ${new Set(nested).size} are functions nested in other code, ${new Set(unexplained).size} are not`);
if (process.env.SHOW) console.log("  not:", unexplained.slice(0, +process.env.SHOW).join(" | "));
