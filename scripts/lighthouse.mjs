import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const url = process.argv[2] ?? "http://localhost:3000/";
const output = resolve(process.argv[3] ?? "lighthouse-results");
mkdirSync(output, { recursive: true });
const results = [];
for (let run = 1; run <= 3; run++) {
  const path = resolve(output, `run-${run}.json`);
  execFileSync(process.execPath, [
    "node_modules/lighthouse/cli/index.js", url, "--quiet", "--output=json",
    `--output-path=${path}`, "--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage",
  ], { stdio: "inherit" });
  const report = JSON.parse(readFileSync(path, "utf8"));
  if (report.runtimeError) throw new Error(report.runtimeError.message);
  const score = (name) => Math.round(report.categories[name].score * 100);
  const metric = (name) => report.audits[name].numericValue;
  results.push({
    run,
    performance: score("performance"), accessibility: score("accessibility"),
    bestPractices: score("best-practices"), seo: score("seo"),
    lcpMs: Math.round(metric("largest-contentful-paint")),
    cls: Number(metric("cumulative-layout-shift").toFixed(4)),
    tbtMs: Math.round(metric("total-blocking-time")),
  });
  console.log(results.at(-1));
}

const median = Object.fromEntries(Object.keys(results[0]).filter((key) => key !== "run").map((key) =>
  [key, results.map((entry) => entry[key]).sort((a, b) => a - b)[1]]));
writeFileSync(resolve(output, "summary.json"), JSON.stringify({ url, mode: "local simulated mobile", results, median }, null, 2) + "\n");
console.log("Median", median);
