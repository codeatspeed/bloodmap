import report from "../../../BENCHMARKS.md?raw";

// What bench/run.sh measured, smallest repository first.
export interface Result {
  name: string; origin: string; files: number; lines: number; symbols: number; edges: number; symbol: string;
  cold_ms: number; touch_ms: number; edit_ms: number; rss_mb: number; db_mb: number;
  sym_ms: number; refs_ms: number; read_ms: number; map_ms: number;
  sym_answer_ms: number; refs_answer_ms: number; read_answer_ms: number; map_answer_ms: number;
}
export const results = Object.values(import.meta.glob<Result>("../../../bench/results/*.json", { eager: true, import: "default" })).sort((a, b) => a.lines - b.lines);
/** The size of the published linux-x64 binary, from BENCHMARKS.md. */
export const size = `${(Number(report.match(/stripped: \*\*([\d,]+) bytes/)![1].replaceAll(",", "")) / 1e6).toFixed(1)} MB`;
/** The fastest and the slowest whole command on any of the repositories. */
const waits = results.flatMap((r) => [r.sym_ms, r.refs_ms, r.read_ms, r.map_ms]).sort((a, b) => a - b);
export const waited = { least: Math.round(waits[0]), most: Math.round(waits.at(-1)!), middle: Math.round(waits[waits.length / 2]) };
// Halves go to the even number, as in the tables that bench/run.sh prints.
const whole = (x: number) => (x % 1 === 0.5 ? 2 * Math.round(x / 2) : Math.round(x));
export const ms = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(x >= 9950 ? 0 : 1)} s` : `${x < 9.95 ? x.toFixed(1) : whole(x)} ms`);
export const mb = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(1)} GB` : `${x < 9.95 ? x.toFixed(1) : whole(x)} MB`);
export const count = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e5 ? `${Math.round(x / 1e3)}k` : x.toLocaleString("en-US"));
