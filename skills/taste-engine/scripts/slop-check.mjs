#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const args = process.argv.slice(2);
const isHook = args.includes('--hook');
const showDna = args.includes('--dna');
const targetArg = args.find((a) => !a.startsWith('-'));

// 3-Tier Gate (inspired by Hallmark + Taste Engine v3.0):
//   FLOOR  (ERROR)  -> Never ship. Blocks CI / Stop-hook.
//   REFLEX (WARN)   -> Common AI reflex habit; overrule only with `taste-ignore: <reason>`.
//   FINISH (INFO)   -> Craft polish advisory; never blocks ship.
const RULES = [
  // ── TIER 1: FLOOR (Hard Errors) ──
  {
    id: 'no-purple-cyan-ai-gradient',
    tier: 'FLOOR',
    severity: 'ERROR',
    scope: 'all',
    regex: /(?:from-purple-|from-indigo-|from-violet-|#8b5cf6|#a855f7)[\s\S]{0,80}(?:to-cyan-|to-pink-|to-fuchsia-|#06b6d4|#ec4899)/gi,
    message: 'Detected classic AI-slop purple/violet-to-cyan/pink gradient. Switch to neutral surfaces + 1 restrained accent.',
  },
  {
    id: 'no-transition-all',
    tier: 'FLOOR',
    severity: 'ERROR',
    scope: 'css',
    regex: /transition\s*:\s*all\b|transition-all\b/gi,
    message: 'Detected `transition: all`. Animate only GPU-composited properties (`transform`, `opacity`, `clip-path`).',
  },
  {
    id: 'no-layout-property-animation',
    tier: 'FLOOR',
    severity: 'ERROR',
    scope: 'css',
    regex: /transition[^;{}]*\b(?:width|height|top|left|margin|padding)\b/gi,
    message: 'Animating layout-triggering CSS properties causes jank. Replace with `transform` or `clip-path`.',
  },
  {
    id: 'no-dead-fake-form',
    tier: 'FLOOR',
    severity: 'ERROR',
    scope: 'all',
    regex: /<form\b[^>]*action\s*=\s*["']\s*#?\s*["'][^>]*>/gi,
    message: 'Detected dead `<form action="#">` shell that pretends to submit without doing anything. Wire a real handler or remove it.',
  },

  // ── TIER 2: REFLEX (AI Reflex Tells — Warnings) ──
  {
    id: 'no-gradient-text-slop',
    tier: 'REFLEX',
    severity: 'WARN',
    scope: 'css',
    regex: /background-clip:\s*text|bg-clip-text/gi,
    message: 'Gradient-clipped heading text detected. Prefer high-contrast ink typography with tight display tracking.',
  },
  {
    id: 'no-linear-ui-easing',
    tier: 'REFLEX',
    severity: 'WARN',
    scope: 'css',
    regex: /transition[^;{}]*\blinear\b/gi,
    message: 'Detected `linear` UI transition easing. Use ease-out cubic-bezier or interruptible spring physics.',
  },
  {
    id: 'no-sparkle-ai-badge',
    tier: 'REFLEX',
    severity: 'WARN',
    scope: 'all',
    regex: /(?:✨|🚀)\s*(?:New|AI|Powered|Launch|Pro)/gi,
    message: 'Detected cliché emoji badge ("✨ New / AI-Powered"). Use plain, concrete typographic labels.',
  },
  {
    id: 'no-infinite-bounce-pulse',
    tier: 'REFLEX',
    severity: 'WARN',
    scope: 'all',
    regex: /animate-(?:bounce|pulse)\b/gi,
    message: 'Infinite bounce/pulse animation on UI chrome creates visual noise. Remove unless indicating active loading.',
  },
  {
    id: 'no-forced-colored-headline-span',
    tier: 'REFLEX',
    severity: 'WARN',
    scope: 'all',
    regex: /<h[12]\b[^>]*>[^<]*<span[^>]*class=["'][^"']*(?:gradient|text-purple|text-cyan|text-indigo|highlight-word)[^"']*["'][^>]*>[^<]+<\/span>/gi,
    message: 'AI reflex tell: forcing one colored/gradient span word inside H1/H2. Rely on typography scale & contrast instead.',
  },
  {
    id: 'no-excessive-eyebrow-labels',
    tier: 'REFLEX',
    severity: 'WARN',
    checkFile: (txt) => {
      const m = txt.match(/class=["'][^"']*\b(?:eyebrow|kicker)\b[^"']*["']/gi) || [];
      return m.length > 6;
    },
    message: 'AI reflex tell: >6 eyebrow/kicker labels above headings on one page. Keep hierarchy clean; let headings speak.',
  },
  {
    id: 'glass-requires-reduced-transparency',
    tier: 'REFLEX',
    severity: 'WARN',
    checkFile: (txt) => /backdrop-filter\s*:/i.test(txt) && !/prefers-reduced-transparency/i.test(txt),
    message: 'Uses `backdrop-filter` glass material without `@media (prefers-reduced-transparency: reduce)` accessibility fallback.',
  },
  {
    id: 'motion-requires-reduced-motion',
    tier: 'REFLEX',
    severity: 'WARN',
    checkFile: (txt) => /(@keyframes|startViewTransition|animation\s*:)/i.test(txt) && !/prefers-reduced-motion/i.test(txt),
    message: 'Uses motion/view transitions without `@media (prefers-reduced-motion: reduce)` handling.',
  },

  // ── TIER 3: FINISH (Craft Advisories — Never Blocks) ──
  {
    id: 'svg-icon-half-pixel-transform',
    tier: 'FINISH',
    severity: 'INFO',
    scope: 'css',
    regex: /svg[^{]*\{[^}]*translate\s*\(\s*-50%/gi,
    message: 'Finish craft: `translate(-50%)` on an SVG icon can land on half-pixels on 1x displays. Center icons via flex/grid.',
  },
];

function collectFiles(p) {
  if (!fs.existsSync(p)) return [];
  const stat = fs.statSync(p);
  if (stat.isFile()) return [p];
  const out = [];
  for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
    if (['node_modules', '.git', 'dist', '.next', 'build'].includes(entry.name)) continue;
    const full = path.join(p, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full));
    else if (/\.(html|css|scss|jsx|tsx|vue|svelte)$/i.test(entry.name)) out.push(full);
  }
  return out;
}

function getHookFiles() {
  try {
    const out = execSync('git status --porcelain', { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
    const files = out.split('\n').map((l) => l.slice(3).trim()).filter((f) => f && fs.existsSync(f) && /\.(html|css|scss|jsx|tsx|vue|svelte)$/i.test(f));
    if (files.length > 0) return files;
  } catch {}
  return [];
}

let files = [];
if (isHook && !targetArg) {
  files = getHookFiles();
  if (files.length === 0) process.exit(0);
} else if (targetArg) {
  files = collectFiles(targetArg);
} else {
  console.error('Usage: node scripts/slop-check.mjs <file-or-directory> [--dna] | --hook');
  process.exit(1);
}

function extractCssRegions(file, txt) {
  if (/\.(css|scss)$/i.test(file)) return [{ text: txt, offset: 0 }];
  const regions = [];
  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = styleRe.exec(txt)) !== null) {
    regions.push({ text: m[1], offset: m.index + m[0].indexOf(m[1]) });
  }
  const attrRe = /(?:style|class|className)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  while ((m = attrRe.exec(txt)) !== null) {
    const val = m[1] ?? m[2] ?? '';
    regions.push({ text: val, offset: m.index });
  }
  return regions;
}

function extractDesignDna(allCss) {
  const hexes = [...new Set((allCss.match(/#[0-9a-fA-F]{3,8}\b/g) || []).map((h) => h.toUpperCase()))];
  const vars = [...new Set((allCss.match(/--[a-zA-Z0-9-]+(?=\s*:)/g) || []))];
  const radii = [...new Set((allCss.match(/border-radius\s*:\s*([^;}\n]+)/gi) || []).map((r) => r.replace(/border-radius\s*:\s*/i, '').trim()))];
  const fonts = [...new Set((allCss.match(/font-family\s*:\s*([^;}\n]+)/gi) || []).map((f) => f.replace(/font-family\s*:\s*/i, '').trim()))];
  return { hexCount: hexes.length, sampleHexes: hexes.slice(0, 12), cssVarCount: vars.length, radiiCount: radii.length, sampleRadii: radii.slice(0, 8), fonts: fonts.slice(0, 4) };
}

let errors = 0;
let warnings = 0;
let infos = 0;
const findings = [];
let combinedCss = '';

for (const file of files) {
  const txt = fs.readFileSync(file, 'utf-8');
  const lines = txt.split('\n');
  const cssRegions = extractCssRegions(file, txt);
  combinedCss += cssRegions.map((r) => r.text).join('\n') + '\n';

  for (const rule of RULES) {
    if (rule.checkFile) {
      if (rule.checkFile(txt) && !txt.includes(`taste-ignore: ${rule.id}`)) {
        findings.push({ file, line: 1, tier: rule.tier, severity: rule.severity, id: rule.id, message: rule.message });
        if (rule.severity === 'ERROR') errors++;
        else if (rule.severity === 'WARN') warnings++;
        else infos++;
      }
      continue;
    }
    const regions = rule.scope === 'css' ? cssRegions : [{ text: txt, offset: 0 }];
    for (const region of regions) {
      let m;
      rule.regex.lastIndex = 0;
      while ((m = rule.regex.exec(region.text)) !== null) {
        const absIdx = region.offset + m.index;
        const line = txt.slice(0, absIdx).split('\n').length;
        const lineText = lines[line - 1] || '';
        const prevLine = lines[line - 2] || '';
        if (lineText.includes('taste-ignore') || prevLine.includes('taste-ignore')) continue;
        findings.push({ file, line, tier: rule.tier, severity: rule.severity, id: rule.id, message: rule.message });
        if (rule.severity === 'ERROR') errors++;
        else if (rule.severity === 'WARN') warnings++;
        else infos++;
      }
    }
  }
}

const score = Math.max(0, 100 - errors * 15 - warnings * 5);
console.log(`\nTaste Engine v3.0 3-Tier Audit — Score: ${score}/100 (FLOOR: ${errors} | REFLEX: ${warnings} | FINISH: ${infos} across ${files.length} file(s))\n`);
for (const f of findings) {
  console.log(`  [${f.tier}/${f.severity}] ${f.file}:${f.line} (${f.id})`);
  console.log(`    -> ${f.message}`);
}
if (findings.length === 0) {
  console.log('  Clean pass: zero FLOOR errors, zero AI REFLEX tells, zero FINISH defects.');
}

if (showDna) {
  const dna = extractDesignDna(combinedCss);
  console.log('\nDesign DNA Snapshot:');
  console.log(`  CSS Custom Properties : ${dna.cssVarCount}`);
  console.log(`  Unique Hex Colors     : ${dna.hexCount} (${dna.sampleHexes.join(', ')})`);
  console.log(`  Border Radii Scale    : ${dna.radiiCount} (${dna.sampleRadii.join(' | ')})`);
  console.log(`  Typography Stacks     : ${dna.fonts.length}`);
}

process.exit(errors > 0 ? 1 : 0);
