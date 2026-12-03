#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const args = process.argv.slice(2);
const isHook = args.includes('--hook');
const targetArg = args.find((a) => !a.startsWith('-'));

const RULES = [
  {
    id: 'no-purple-cyan-ai-gradient',
    severity: 'ERROR',
    scope: 'all',
    regex: /(?:from-purple-|from-indigo-|from-violet-|#8b5cf6|#a855f7)[\s\S]{0,80}(?:to-cyan-|to-pink-|to-fuchsia-|#06b6d4|#ec4899)/gi,
    message: 'Detected classic AI-slop purple/violet-to-cyan/pink gradient. Switch to warm neutral surfaces + 1 restrained accent.',
  },
  {
    id: 'no-gradient-text-slop',
    severity: 'WARN',
    scope: 'css',
    regex: /background-clip:\s*text|bg-clip-text/gi,
    message: 'Gradient-clipped heading text detected. Prefer high-contrast ink typography with tight display tracking.',
  },
  {
    id: 'no-transition-all',
    severity: 'ERROR',
    scope: 'css',
    regex: /transition\s*:\s*all\b|transition-all\b/gi,
    message: 'Detected `transition: all`. Animate only GPU-composited properties (`transform`, `opacity`, `clip-path`).',
  },
  {
    id: 'no-linear-ui-easing',
    severity: 'WARN',
    scope: 'css',
    regex: /transition[^;{}]*\blinear\b/gi,
    message: 'Detected `linear` UI transition easing. Use ease-out cubic-bezier or interruptible spring physics.',
  },
  {
    id: 'no-layout-property-animation',
    severity: 'ERROR',
    scope: 'css',
    regex: /transition[^;{}]*\b(?:width|height|top|left|margin|padding)\b/gi,
    message: 'Animating layout-triggering CSS properties causes jank. Replace with `transform` or `clip-path`.',
  },
  {
    id: 'no-sparkle-ai-badge',
    severity: 'WARN',
    scope: 'all',
    regex: /(?:✨|🚀)\s*(?:New|AI|Powered|Launch|Pro)/gi,
    message: 'Detected cliché emoji badge ("✨ New / AI-Powered"). Use plain, concrete typographic labels.',
  },
  {
    id: 'no-infinite-bounce-pulse',
    severity: 'WARN',
    scope: 'all',
    regex: /animate-(?:bounce|pulse)\b/gi,
    message: 'Infinite bounce/pulse animation on UI chrome creates visual noise. Remove unless indicating active loading.',
  },
  {
    id: 'glass-requires-reduced-transparency',
    severity: 'WARN',
    checkFile: (txt) => /backdrop-filter\s*:/i.test(txt) && !/prefers-reduced-transparency/i.test(txt),
    message: 'Uses `backdrop-filter` glass material without `@media (prefers-reduced-transparency: reduce)` accessibility fallback.',
  },
  {
    id: 'motion-requires-reduced-motion',
    severity: 'WARN',
    checkFile: (txt) => /(@keyframes|startViewTransition|animation\s*:)/i.test(txt) && !/prefers-reduced-motion/i.test(txt),
    message: 'Uses motion/view transitions without `@media (prefers-reduced-motion: reduce)` handling.',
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
  console.error('Usage: node scripts/slop-check.mjs <file-or-directory> | --hook');
  process.exit(1);
}

function extractCssRegions(file, txt) {
  if (/\.(css|scss)$/i.test(file)) return [{ text: txt, offset: 0 }];
  const regions = [];
  const styleRe = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = styleRe.exec(txt)) !== null) {
    regions.push({ text: m[1], offset: m.index + m[0].indexOf(m[1]) });
  }
  const classRe = /(?:class|className)=["']([^"']+)["']/gi;
  while ((m = classRe.exec(txt)) !== null) {
    regions.push({ text: m[1], offset: m.index });
  }
  return regions;
}

let errors = 0;
let warnings = 0;
const findings = [];

for (const file of files) {
  const txt = fs.readFileSync(file, 'utf-8');
  const lines = txt.split('\n');
  const cssRegions = extractCssRegions(file, txt);

  for (const rule of RULES) {
    if (rule.checkFile) {
      if (rule.checkFile(txt)) {
        findings.push({ file, line: 1, severity: rule.severity, id: rule.id, message: rule.message });
        if (rule.severity === 'ERROR') errors++; else warnings++;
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
        findings.push({ file, line, severity: rule.severity, id: rule.id, message: rule.message });
        if (rule.severity === 'ERROR') errors++; else warnings++;
      }
    }
  }
}

const score = Math.max(0, 100 - errors * 15 - warnings * 5);
console.log(`\nTaste Engine Anti-Slop Audit — Score: ${score}/100 (${errors} errors, ${warnings} warnings across ${files.length} file(s))\n`);
for (const f of findings) {
  console.log(`  [${f.severity}] ${f.file}:${f.line} (${f.id})`);
  console.log(`    -> ${f.message}`);
}
if (findings.length === 0) {
  console.log('  Clean pass: zero AI-slop tells or motion/accessibility redlines triggered.');
}
process.exit(errors > 0 ? 1 : 0);
