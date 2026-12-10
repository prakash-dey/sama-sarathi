// Fails if shipped source uses network APIs (PRD: "An automated test blocks any release that adds a network call").
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["packages", "apps"];
const SKIP = new Set(["node_modules", "dist", "target", "coverage"]);
const BANNED = [/\bfetch\s*\(/, /XMLHttpRequest/, /\bnew\s+WebSocket\b/, /\bEventSource\b/, /sendBeacon/, /from\s+["']node:(http|https|net|dgram)["']/];
const isSource = (f) => /\.(ts|tsx|js|jsx|mjs)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f);

const hits = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (isSource(name)) {
      readFileSync(p, "utf8").split("\n").forEach((line, i) => {
        if (line.includes("no-network-ok")) return;
        for (const re of BANNED) if (re.test(line)) hits.push(`${p}:${i + 1}: ${line.trim()}`);
      });
    }
  }
}
ROOTS.forEach((r) => { try { walk(r); } catch {} });
if (hits.length) { console.error("Network API use found (offline-first rule):\n" + hits.join("\n")); process.exit(1); }
console.log("check-no-network: OK");
