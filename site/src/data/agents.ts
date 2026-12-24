// What `bloodmap init --agent` writes, as recorded by scripts/extract.mjs.
import guide from "./guide.json";
const { lines } = guide.find((g) => g.cmd[0] === "init")!.out[0];
export const agents = lines.slice(lines.indexOf("$ cat AGENTS.md") + 1).join("\n");
