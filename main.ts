// main.ts — Token Radar entry point.
//
// Reads the frozen DefiLlama snapshot, fits the value + odds models from it
// (lib/model.ts), writes the ranked board and the dashboard data, copies the
// dashboard and screenshots, and writes dossier.json with buildDossier.
//
// Deterministic: no timestamps, no randomness except a seeded bootstrap, so
// two runs write byte-identical output. Node 22, standard library only
// (plus the untouched vendor/makefun-board.ts).
//
// Usage:
//   node main.ts [--input /input/snapshot.json] [--output /output]
// Defaults: input from $MAKEFUN_INPUT or /input/snapshot.json,
// output from $MAKEFUN_OUTPUT_DIR or ./out.

import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-board.ts';
import { buildBoard, boardIssues, dataScript } from './lib/model.ts';
import type { Snapshot } from './lib/model.ts';

function flagValue(name: string): string | null {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null;
}

const inputPath =
  flagValue('--input') ?? process.env.MAKEFUN_INPUT ?? '/input/snapshot.json';
const outputDir = resolve(
  flagValue('--output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? 'out',
);
const repoRoot = resolve(import.meta.dirname);

// --- read the snapshot -----------------------------------------------------
if (!existsSync(inputPath)) {
  console.error(`main.ts: snapshot not found at ${inputPath}`);
  console.error('Pass --input <path> (the kit snapshot is at kits/token-radar-01-kit/input/snapshot.json).');
  process.exit(1);
}
const snap: Snapshot = JSON.parse(readFileSync(inputPath, 'utf8'));
console.log(`snapshot: ${snap.protocols.length} protocols, watchlist ${snap.watchlist.length}, as of ${snap.as_of}`);

// --- fit + build the board -------------------------------------------------
const board = buildBoard(snap);
const issues = boardIssues(board, snap);
if (issues.length > 0) {
  for (const i of issues) console.error(`board issue [${i.code}]: ${i.detail}`);
  process.exit(1);
}
console.log(
  `board: ${board.rows.length} rows, watchlist ${board.watchlistCovered}/${board.watchlistTotal}, ` +
  `total implied $${(board.totalImpliedUsd / 1e9).toFixed(2)}B, ` +
  `verdicts FARM ${board.verdictCounts.FARM} / MARGINAL ${board.verdictCounts.MARGINAL} / SKIP ${board.verdictCounts.SKIP}`,
);
const groups = board.groups;
const groupTotal = Object.values(groups).reduce((a, b) => a + b, 0);
console.log(
  `accounting: watch ${groups.rankedWatch} + early ${groups.rankedEarly} + off-list ${groups.rankedOffList} + token trades ${groups.tokenTrades} + ` +
  `token no-cap ${groups.tokenNoCap} + bridge ${groups.outBridge} + staking ${groups.outStaking} + ` +
  `exchange ${groups.outExchange} + versioned ${groups.outVersioned} + other ${groups.outOther} = ${groupTotal} (must be ${snap.protocols.length})`,
);

// --- write the output ------------------------------------------------------
mkdirSync(outputDir, { recursive: true });
mkdirSync(join(outputDir, 'dashboard'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });

// board.json: the ranked board the gate reads.
const boardJson = {
  as_of: snap.as_of,
  rows: board.rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    rank: r.rank,
    implied_value_usd: r.impliedUsd,
    farm_steps: r.farmSteps.map((s) => s.text),
  })),
};
writeFileSync(join(outputDir, 'board.json'), JSON.stringify(boardJson, null, 1) + '\n');

// data.js: the board + evidence + refit data for the dashboard.
writeFileSync(join(outputDir, 'data.js'), dataScript(board, snap));

// dashboard/ + screenshots/: copied verbatim (the judge reads these).
const dashboardDir = join(repoRoot, 'dashboard');
for (const f of readdirSync(dashboardDir).sort()) {
  cpSync(join(dashboardDir, f), join(outputDir, 'dashboard', f));
}
const shotsDir = join(repoRoot, 'screenshots');
const shots = existsSync(shotsDir) ? readdirSync(shotsDir).sort().filter((f) => /\.(png|jpe?g)$/i.test(f)) : [];
if (shots.length === 0) {
  console.error('main.ts: no screenshots in screenshots/ — the dossier needs at least one.');
  process.exit(1);
}
for (const f of shots) {
  cpSync(join(shotsDir, f), join(outputDir, 'screenshots', f));
}
console.log(`copied dashboard (${readdirSync(dashboardDir).length} files) + ${shots.length} screenshots: ${shots.join(', ')}`);

// dossier.json: the judge's view — dashboard source + screenshots, capped text.
const dossier = buildDossier(outputDir, { text_max_bytes: 65536 });
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`dossier.json: ${dossier.length} bytes (cap 1.5 MiB)`);
console.log(`done. output in ${outputDir}`);
