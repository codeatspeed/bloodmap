import data from "../../../bench/agents.json";
// What bench/agents.py measured on the questions bloodmap was not tuned on.
interface Attempt { usd: number; calls: number; seconds: number; right: number }
const runs = data.runs.filter((r) => r.set === "new") as unknown as { agent: string; task: string; arm: string; attempts: Attempt[] }[];
const mid = (v: number[]) => { const s = [...v].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
export const tasks = new Set(runs.map((r) => r.task)).size;
export const tools: [arm: string, name: string][] = [["bloodmap", "bloodmap"], ["none", "No tool"], ["cbm", "codebase-memory-mcp"], ["serena", "Serena"], ["codegraph", "CodeGraph"]];
/** One agent's total over all questions, taking the median attempt of each; and the mean share of the key places it named. */
export const total = (agent: string, arm: string) => {
  const mine = runs.filter((r) => r.agent === agent && r.arm === arm);
  const sum = (k: "usd" | "calls" | "seconds") => mine.reduce((n, r) => n + mid(r.attempts.map((a) => a[k])), 0);
  const share = mine.map((r) => r.attempts.reduce((n, a) => n + a.right, 0) / r.attempts.length);
  return { usd: sum("usd"), calls: sum("calls"), seconds: sum("seconds"), right: share.reduce((n, x) => n + x, 0) / share.length };
};
