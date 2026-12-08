// PENALTY KINGS 3D (Node 22, standard library only): a retro-3D penalty
// shootout tournament. Aim the reticle on the 3D goal, lock the power, beat
// three keepers, then guard your own goal against the CPU's kicks. The game
// is this directory's game/ folder — plain static files a desktop browser
// loads offline (game/index.html and its ES modules: a from-scratch software
// 3D renderer, no library, no network).
// This program hands it in: it copies game/ and screenshots/ from beside
// this file to the output directory and writes dossier.json there, the
// summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or
// one over 256 KiB; more than 993 entries in game/ or 48 MiB of game files;
// a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shotCount = existsSync(join(out, 'screenshots')) ? readdirSync(join(out, 'screenshots')).length : 0;
  console.log(`PENALTY KINGS 3D hand-in ready: dossier.json ${Buffer.byteLength(dossier)} bytes, ${shotCount} screenshots, game/ copied to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with
  // the cap it is over, and exit 1. The grader keeps a run's output from
  // you, so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: every cap the hand-in is over, in one report ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line
 * each: a cap (`dossier cap:`) with the path over it and what was measured,
 * or another rule a file breaks (`dossier:`). It reads only directory
 * listings and each screenshot's first 8 bytes.
 */
function refusalReport(dir: string, caps: DossierCaps, first: DossierError): string {
  const found: string[] = [`dossier refused: ${first.message}`];
  const n = (v: number): string => v.toLocaleString('en-US');
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // game/: every file, directory and link is an entry; file sizes are summed.
  const treeDir = join(dir, 'game');
  const maxEntries = caps.game_max_files ?? Infinity;
  const maxTreeBytes = caps.game_max_bytes ?? Infinity;
  const maxPathBytes = caps.game_path_max_bytes ?? 1000;
  if (!isDirectory(treeDir)) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    if (!existsSync(join(treeDir, 'index.html'))) found.push('dossier: game/index.html is missing');
    let entries = 0;
    let bytes = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? 'game/' : `game/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) found.push(`dossier cap: game/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) bytes += st.size;
        else found.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
    if (entries > maxEntries) found.push(`dossier cap: game/ holds ${n(entries)} entries (max ${n(maxEntries)})`);
    if (bytes > maxTreeBytes) found.push(`dossier cap: game/ holds ${n(bytes)} bytes (max ${n(maxTreeBytes)})`);
  }

  // screenshots/: count, per-image bytes, and PNG/JPEG magic.
  const shotDir = join(dir, 'screenshots');
  const shotCaps = caps.screenshots ?? { max: 4, max_bytes: 262144 };
  if (!isDirectory(shotDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const images = listing(shotDir, 'screenshots/').filter((e) => e.isFile());
    if (images.length === 0) found.push('dossier: screenshots/ holds no image');
    if (images.length > shotCaps.max) found.push(`dossier cap: screenshots/ holds ${n(images.length)} images (max ${n(shotCaps.max)})`);
    for (const e of images) {
      const path = join(shotDir, e.name);
      const size = lstatSync(path).size;
      if (size > shotCaps.max_bytes) found.push(`dossier cap: screenshots/${e.name} is ${n(size)} bytes (max ${n(shotCaps.max_bytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const isJpeg = head[0] === 0xff && head[1] === 0xd8;
      if (!isPng && !isJpeg) found.push(`dossier: screenshots/${e.name} is neither PNG nor JPEG`);
    }
  }
  return found.join('\n');
}
