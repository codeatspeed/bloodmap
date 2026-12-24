// Draws a repository's files as a tree of vessels, from its bloodmap index.
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3-force";

/** `under`: keep files below this directory. `most`: keep the best connected ones. `root`: a path; else the best connected. */
export function vessels(db, { langs, under = "", most = Infinity, root: start }) {
  const all = (sql) => db.prepare(sql).all();
  // Two files are joined by the names one uses and the other defines. A name defined in many files
  // says little, so its weight is split. The tree keeps each file's strongest link towards the root.
  const files = all(`SELECT id, path, line_count AS lines FROM files WHERE lang IN (${langs.map((l) => `'${l}'`)}) AND path LIKE '${under}%'`);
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
  const kept = new Set(files.map((_, i) => i).sort((a, b) => degree[b] - degree[a] || a - b).slice(0, most));
  const root = start ? files.findIndex((f) => f.path === start) : [...kept][0];
  const parent = files.map(() => -1), depth = files.map(() => 0), branches = files.map(() => 0), order = [root], seen = new Set([root]);
  for (;;) {
    let best = null;
    for (const a of order) for (const [b, w] of weight[a]) {
      if (seen.has(b) || !kept.has(b)) continue;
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
  return { tree, slot, files };
}
