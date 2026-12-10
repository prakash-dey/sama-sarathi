// Fails if shipped source uses network APIs (PRD: "An automated test blocks any release that adds a network call").
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["packages", "apps"];
const SKIP = new Set(["node_modules", "dist", "target", "coverage"]);
const BANNED = [/\bfetch\s*\(/, /XMLHttpRequest/, /\bnew\s+WebSocket\b/, /\bEventSource\b/, /sendBeacon/, /from\s+["']node:(http|https|net|dgram)["']/];
const isSource = (file) => /\.(ts|tsx|js|jsx|mjs)$/.test(file) && !/\.test\.(ts|tsx)$/.test(file);

const hits = [];
function walk(directory) {
  for (const name of readdirSync(directory)) {
    if (SKIP.has(name)) continue;
    const entryPath = join(directory, name);
    if (statSync(entryPath).isDirectory()) walk(entryPath);
    else if (isSource(name)) {
      readFileSync(entryPath, "utf8").split("\n").forEach((line, index) => {
        if (line.includes("no-network-ok")) return;
        for (const pattern of BANNED) if (pattern.test(line)) hits.push(`${entryPath}:${index + 1}: ${line.trim()}`);
      });
    }
  }
}
for (const rootDir of ROOTS) if (existsSync(rootDir)) walk(rootDir);
if (hits.length) { console.error("Network API use found (offline-first rule):\n" + hits.join("\n")); process.exit(1); }
console.log("check-no-network: OK");
