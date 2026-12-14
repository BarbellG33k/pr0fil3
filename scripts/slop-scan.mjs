// Word-list prompt for human editorial review of public copy.
//
// This scanner surfaces words that are sometimes used vaguely. A hit is not a
// defect and a clean scan is not evidence of good writing. Never weaken a
// precise sentence just to make a word disappear; review the word in context
// and keep the wording that best serves the reader.
//
// Report-only by default. --strict exits 1 on hits for a deliberately scoped
// editorial pass, but is not a substitute for that review.
//
// Usage:
//   node scripts/slop-scan.mjs [--strict] [file ...]

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const SLOP_WORDS = [
  "leverage", "leveraging",
  "synergy", "synergize", "synergistic",
  "arena",
  "tapestry",
  "delve", "delving",
  "unlock", "unlocking",
  "unleash",
  "elevate", "elevating",
  "seamless", "seamlessly",
  "game-changer", "gamechanger",
  "cutting-edge",
  "best-in-class",
  "world-class",
  "paradigm shift",
  "holistic",
  "transformative",
  "revolutionize", "revolutionizing",
  "supercharge", "supercharging",
  "empower", "empowering",
  "reimagine", "reimagining",
  "in today's fast-paced",
];

const args = process.argv.slice(2);
const strict = args.includes("--strict");
const fileArgs = args.filter((a) => !a.startsWith("--"));

const targets = fileArgs.length
  ? fileArgs.map((f) => path.resolve(f))
  : fs
      .readdirSync(root)
      .filter((f) => /\.(html|json)$/.test(f) && !f.startsWith("."))
      .map((f) => path.join(root, f));

let hits = 0;
for (const file of targets) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    const lower = line.toLowerCase();
    for (const w of SLOP_WORDS) {
      if (lower.includes(w)) {
        hits++;
        console.log(
          `${path.relative(root, file)}:${i + 1}: "${w}"`
        );
      }
    }
  });
}

console.log(
  hits === 0
    ? "SLOP SCAN: CLEAN"
    : `SLOP SCAN: ${hits} hit${hits === 1 ? "" : "s"}${strict ? " (strict mode)" : " (report-only; pre-existing owner-voice hits are accepted)"}`
);
if (strict && hits > 0) process.exitCode = 1;
