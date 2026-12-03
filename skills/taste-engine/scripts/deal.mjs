#!/usr/bin/env node
/**
 * Taste Engine v4.5 — 16-Style Art-Direction Dealer & Look Ledger (`deal.mjs`)
 * Reads all 16 styles from `data/styles.json` + `~/.taste-engine-ledger.json` so consecutive projects
 * never repeat the same look. Supports `--power` / `--bold` for ANY agent (strongly recommended for GPT/Codex).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STYLES = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/styles.json'), 'utf-8')).styles;
const ledgerPath = path.join(os.homedir(), '.taste-engine-ledger.json');

const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};

const isPower = args.includes('--power') || args.includes('--bold');
const shouldRecord = args.includes('--record');
const brief = getArg('--brief', 'modern product interface');

const HERO_LAYOUTS = [
  { id: 'editorial-asymmetric', bold: true, desc: 'Asymmetric 7/5 editorial split with oversized display art-type & live interactive stage' },
  { id: 'triptych-showcase', bold: true, desc: '3-panel architectural triptych hero with crisp hairlines and one focal stage' },
  { id: 'product-stage-bleed', bold: true, desc: 'Full-bleed interactive product stage anchored low with bold left-aligned statement' },
  { id: 'industrial-grid-ledger', bold: true, desc: 'Exposed structural hairline grid: monochrome canvas + color strictly as event' },
  { id: 'collage-depth-stack', bold: true, desc: 'Layered dual-axis Liquid Glass card stack with depth recede and cursor pressure' },
];

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
function loadLedger() {
  try { if (fs.existsSync(ledgerPath)) return JSON.parse(fs.readFileSync(ledgerPath, 'utf-8')); } catch {}
  return { recent: [] };
}

const ledger = loadLedger();
const recentStyles = ledger.recent.slice(-5).map((r) => r.style);
const seed = hashStr(brief + (isPower ? ':POWER' : '') + ':' + ledger.recent.length);

const freshStyles = STYLES.filter((s) => !recentStyles.includes(s.id));
const pool = freshStyles.length >= 4 ? freshStyles : STYLES;
const primary = pool[seed % pool.length];
// Pick 3 additional contrasting candidates for the Live Style Preview Board
const candidates = [primary];
for (let i = 1; i < STYLES.length && candidates.length < 4; i++) {
  const cand = STYLES[(seed + i * 5) % STYLES.length];
  if (!candidates.some((c) => c.id === cand.id) && (candidates.length !== 1 || cand.polarity !== primary.polarity)) {
    candidates.push(cand);
  }
}
const layout = HERO_LAYOUTS[seed % HERO_LAYOUTS.length];

const contract = {
  mode: isPower ? 'POWER / BOLD OVERRIDE (All Agents · Strongly Recommended for GPT/Codex)' : 'Standard Taste Engine v4.5',
  brief,
  dials: isPower
    ? { DESIGN_VARIANCE: 8, MOTION_INTENSITY: 8, VISUAL_DENSITY: 5 }
    : { DESIGN_VARIANCE: 6, MOTION_INTENSITY: 7, VISUAL_DENSITY: 5 },
  hero_layout: layout,
  recommended_style: primary,
  preview_candidates: candidates.map((c) => ({ id: c.id, name: c.name, en: c.en, polarity: c.polarity, artType: c.artType, motion: c.motion })),
  preview_command: `node skills/taste-engine/scripts/preview-styles.mjs --title "${brief.slice(0, 28)}" --styles ${candidates.map((c) => c.id).join(',')} --out style-preview.html`,
};

if (args.includes('--check')) {
  console.log(`Taste Engine Art-Direction Dealer: OK (16 styles loaded, dealt=${primary.id}, layout=${layout.id}).`);
  process.exit(0);
}
if (shouldRecord) {
  ledger.recent.push({ at: new Date().toISOString(), style: primary.id, layout: layout.id });
  ledger.recent = ledger.recent.slice(-12);
  try { fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2), 'utf-8'); } catch {}
}
console.log(JSON.stringify(contract, null, 2));
