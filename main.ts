// Aurelia Drift — the submission entrypoint.
//
// Run with `node main.ts` (Node 22, no build step, no install). It assembles the
// entry in one output directory: a verbatim copy of game/ and screenshots/, plus
// the dossier the scorer checks, written by the kit's buildDossier.
//
// The output directory defaults to /output, where the scorer reads it. For a local
// check, point it somewhere else with the first argument or MAKEFUN_OUTPUT_DIR.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

// The gate's caps for this bounty, from its gate.json. They bound the text the
// dossier may carry and the size of the game and its screenshots. Passing them
// makes this program refuse exactly where the scorer would refuse.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
} as const;

// The two directories that make up the entry. game/ is the playable game as
// static files; screenshots/ holds its renders, the first by name the cover.
const SOURCE_DIRS = ["game", "screenshots"] as const;

function repoRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

function outputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  const fromArg = process.argv[2];
  return resolve(fromEnv ?? fromArg ?? "/output");
}

function fail(message: string): never {
  throw new Error(`aurelia-drift entrypoint: ${message}`);
}

function assemble(root: string, out: string): number {
  for (const dir of SOURCE_DIRS) {
    if (!existsSync(join(root, dir))) {
      fail(`missing ${dir}/ next to main.ts, nothing to hand in`);
    }
  }
  // The output directory itself belongs to the runner (a mount it owns): never
  // remove, rename or chmod it. It starts empty, so clearing means removing
  // only the entries inside it, then making sure it exists.
  mkdirSync(out, { recursive: true });
  for (const entry of readdirSync(out)) {
    rmSync(join(out, entry), { recursive: true, force: true });
  }
  for (const dir of SOURCE_DIRS) {
    cpSync(join(root, dir), join(out, dir), { recursive: true });
  }
  const dossier = buildDossier(out, DOSSIER_CAPS);
  writeFileSync(join(out, "dossier.json"), dossier);
  return dossier.length;
}

const root = repoRoot();
const out = outputDir();
try {
  const dossierBytes = assemble(root, out);
  console.log(
    `entry assembled in ${out}: ${SOURCE_DIRS.join(" + ")} copied, ` +
      `dossier.json ${dossierBytes} bytes`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
