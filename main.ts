// main.ts — the token launch radar's entry point.
//
// What it does, start to finish: it reads one sealed market snapshot (a
// JSON file listing every protocol the radar may look at), hands it to the
// scoring model in lib/model.ts, and writes everything the bounty needs
// into an output folder: the ranked board (board.json), the same data as a
// script the dashboard can load (data.js), a copy of the dashboard and its
// screenshots, and finally dossier.json — the sealed record of the
// dashboard that the judge reads. Nothing here invents numbers: every
// value on the board comes from the model, and the program refuses to
// write anything if the board fails its own checks.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

// A screenshot's file name: a letter, digit or underscore first, then
// letters, digits and . _ -, 1 to 128 characters in all.
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function fail(message: string, code: number): never {
  console.error(`main.ts: ${message}`);
  process.exit(code);
}

// Read --input/--output from the command line, in --name value and
// --name=value form. Defaults: the snapshot lives in /input, the results
// go to MAKEFUN_OUTPUT_DIR when set, else /output.
function readArgs(argv: string[]): { input: string; output: string } {
  let input = '/input';
  let output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    let name: string;
    let value: string | undefined;
    const eq = arg.indexOf('=');
    if (eq >= 0) {
      name = arg.slice(0, eq);
      value = arg.slice(eq + 1);
    } else {
      name = arg;
    }
    if (name !== '--input' && name !== '--output') continue;
    if (value === undefined) {
      value = argv[i + 1];
      i++;
    }
    if (value === undefined) fail(`${name} needs a value`, 2);
    if (name === '--input') input = value;
    else output = value;
  }
  return { input, output };
}

// Copy every regular file under `from` into `to`, keeping subfolders,
// skipping anything whose name starts with a dot. Returns the paths
// written, relative to `to`, in walk order.
function copyTree(from: string, to: string, written: string[]): void {
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      mkdirSync(dst, { recursive: true });
      copyTree(src, dst, written);
    } else if (entry.isFile()) {
      mkdirSync(to, { recursive: true });
      copyFileSync(src, dst);
      written.push(dst);
    }
  }
}

function main(): void {
  const { input, output } = readArgs(process.argv.slice(2));

  // A .json path is the snapshot itself; anything else is the folder that
  // holds snapshot.json.
  const snapshotFile = input.endsWith('.json') ? input : join(input, 'snapshot.json');
  if (!existsSync(snapshotFile)) fail(`snapshot not found: ${snapshotFile}`, 2);

  const snapshot = parseSnapshot(readFileSync(snapshotFile, 'utf8'));
  const { board, radar } = buildRadar(snapshot);

  const problem = boardIssue(board, snapshot);
  if (problem !== null) fail(`board failed its checks: ${problem}`, 1);

  mkdirSync(output, { recursive: true });
  const written: string[] = [];

  writeFileSync(join(output, 'board.json'), `${JSON.stringify({ rows: board }, null, 2)}\n`);
  written.push('board.json');

  writeFileSync(join(output, 'data.js'), dataScript(radar));
  written.push('data.js');

  // The dashboard and the screenshots live next to this file; they are
  // copied into the output folder so the dossier can be built from them.
  const here = dirname(fileURLToPath(import.meta.url));
  const dashWritten: string[] = [];
  copyTree(join(here, 'dashboard'), join(output, 'dashboard'), dashWritten);
  written.push(...dashWritten.map((p) => p.slice(output.length + 1)));

  const shotWritten: string[] = [];
  copyTree(join(here, 'screenshots'), join(output, 'screenshots'), shotWritten);
  const shotNames = shotWritten.map((p) => p.slice(join(output, 'screenshots').length + 1));
  if (shotNames.length < 3) fail(`only ${shotNames.length} screenshot(s) found, need at least 3`, 1);
  for (const name of shotNames) {
    if (!SHOT_NAME.test(name)) fail(`screenshot name not allowed: ${name}`, 1);
  }
  written.push(...shotWritten.map((p) => p.slice(output.length + 1)));

  // The dossier is built last, from the dashboard and screenshots that
  // are already in the output folder, so it describes exactly what ships.
  const dossier = buildDossier(output, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 524288 },
    dashboard: { max_files: 400, max_bytes: 4194304 },
  });
  writeFileSync(join(output, 'dossier.json'), dossier);
  written.push('dossier.json');

  console.log(
    `protocols: ${snapshot.protocols.length}, watchlist: ${snapshot.watchlist.length}, ` +
    `board: ${board.length} rows (early ${radar.early_size}, live ${radar.live_size})`,
  );
  console.log(`wrote: ${written.join(', ')}`);
}

main();
