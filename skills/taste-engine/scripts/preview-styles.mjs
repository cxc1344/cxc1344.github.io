#!/usr/bin/env node
/**
 * Taste Engine v4.8 — 25-Style × 19-Architecture Live Preview Board (`preview-styles.mjs`)
 * Usage:
 *   node scripts/preview-styles.mjs --title "My App" [--all | --styles id1,id2,id3,id4] [--out style-preview.html]
 *   node scripts/preview-styles.mjs --list
 *   node scripts/preview-styles.mjs --check
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const stylesData = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/styles.json'), 'utf-8')).styles;

const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const i = args.indexOf(flag);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};

if (args.includes('--list')) {
  for (const s of stylesData) {
    console.log(`${s.id.padEnd(26)} | ${s.archetype.padEnd(18)} | ${s.category} | ${s.name}`);
  }
  process.exit(0);
}

if (args.includes('--check')) {
  const archCount = new Set(stylesData.map((s) => s.archetype)).size;
  if (stylesData.length < 24 || archCount < 16) process.exit(1);
  console.log(`Taste Engine Structural Previewer: OK (${stylesData.length} styles across ${archCount} distinct layout architectures).`);
  process.exit(0);
}

const title = getArg('--title', '我的产品');
const stylesArg = getArg('--styles');
const showAll = args.includes('--all');
const outPath = path.resolve(getArg('--out', './style-preview.html'));

let picked = [];
if (showAll) {
  picked = stylesData;
} else if (stylesArg) {
  picked = stylesArg.split(',').map((id) => stylesData.find((s) => s.id === id.trim())).filter(Boolean);
}
if (picked.length === 0) {
  const defaults = ['swiss-international-grid', 'linear-stealth-carbon', 'kyoto-washi-ink', 'tactile-skeuo-hardware', 'neo-brutalist-pop', 'cyber-tactical-hud'];
  picked = defaults.map((id) => stylesData.find((s) => s.id === id)).filter(Boolean);
}

function renderArchitectureStage(s, idx) {
  const n = String(idx + 1).padStart(2, '0');
  switch (s.archetype) {
    case 'swiss-grid':
      return `<div class="arch-swiss"><div class="sw-bar"><span>${n} / ${title}</span><span>GRID 12·COL</span><span class="sw-mark">INDEX</span></div><div class="sw-body"><div class="sw-left"><div class="sw-title">${title}</div><div class="sw-cta">EXPLORE →</div></div><div class="sw-right"><div><span>ARCH</span><b>Swiss</b></div><div><span>TYPE</span><b>0.98</b></div><div><span>RADIUS</span><b>0px</b></div><div><span>ACCENT</span><b style="color:${s.accent}">RED</b></div></div></div></div>`;
    case 'bento-tech':
      return `<div class="arch-bento"><div class="bt-nav"><i class="bt-dot"></i><span>${title}</span><span class="bt-k">⌘K</span></div><div class="bt-grid"><div class="bt-tile bt-main"><div class="bt-lbl">SYSTEM</div><div class="bt-big">${title}</div><svg viewBox="0 0 120 26" class="bt-spark"><polyline fill="none" stroke="${s.accent}" stroke-width="2" points="2,22 24,18 46,20 68,9 92,12 118,3"/></svg></div><div class="bt-tile"><div class="bt-lbl">LATENCY</div><div class="bt-num">12ms</div></div><div class="bt-tile bt-acc"><div class="bt-lbl">UPTIME</div><div class="bt-num">99.9%</div></div></div></div>`;
    case 'eastern-broadsheet':
      return `<div class="arch-eastern"><div class="ea-main"><div class="ea-kicker">卷之${n} · ${s.category}</div><div class="ea-cols"><div class="ea-lead">${title}</div><div class="ea-note">留白为骨，秩序为脉，以一印点题。</div></div><div class="ea-seal">启阅</div></div><div class="ea-vert" aria-hidden="true">${s.name}</div></div>`;
    case 'hardware-chassis':
      return `<div class="arch-hw"><div class="hw-top"><span>UNIT-${n}</span><span class="hw-led"></span><span>48KHZ</span></div><div class="hw-deck"><div class="hw-dial"><div class="hw-knob"></div></div><div class="hw-screen"><div class="hw-sc-t">${title}</div><div class="hw-bars"><i></i><i></i><i></i><i></i><i></i></div></div></div><div class="hw-keys"><span class="hw-key">PLAY</span><span class="hw-key hw-key-acc">REC</span><span class="hw-key">SYNC</span></div></div>`;
    case 'spatial-glass':
      return `<div class="arch-glass"><div class="gl-orb1"></div><div class="gl-orb2"></div><div class="gl-dock"><span>${title}</span><span class="gl-pill">Live</span></div><div class="gl-stack"><div class="gl-card gl-c3"></div><div class="gl-card gl-c2"></div><div class="gl-card gl-c1"><strong>${s.name}</strong><span>Elastic Liquid Glass Deck</span></div></div></div>`;
    case 'retro-terminal':
      return `<div class="arch-term"><div class="tm-bar"><span>~/taste/${s.id}</span><span class="tm-live">● LIVE</span></div><div class="tm-title">&gt; ${title}_</div><div class="tm-grid"><span>MODE: DOT-MATRIX</span><span>COLOR: EVENT ONLY</span></div></div>`;
    case 'bauhaus-blocks':
      return `<div class="arch-bauhaus"><div class="bh-top"><span>${n}</span><span>${title}</span></div><div class="bh-split"><div class="bh-left"><strong>${s.name}</strong><span class="bh-btn">GO</span></div><div class="bh-right"><div class="bh-circle"></div></div></div></div>`;
    case 'horizon-stage':
      return `<div class="arch-horizon"><div class="hz-arc"></div><div class="hz-copy"><span>OPTICAL FIELD</span><strong>${title}</strong></div></div>`;
    case 'flagship-showcase':
      return `<div class="arch-flagship"><div class="fl-cove"></div><div class="fl-nav"><span>${title}</span><span class="fl-btn">Buy</span></div><div class="fl-object"><strong>${s.name}</strong><span>CNC Machined · Specular Edge</span></div></div>`;
    case 'neo-brutalist':
      return `<div class="arch-brutal"><div class="br-top"><span>${title}</span><span class="br-sticker">NEW!</span></div><div class="br-cards"><div class="br-c1"><strong>${s.name}</strong><span>2.5px Border + Hard Shadow</span></div><div class="br-btn">PUSH →</div></div></div>`;
    case 'clay-3d':
      return `<div class="arch-clay"><div class="cl-pill">${title} · 3D Clay</div><div class="cl-row"><div class="cl-box"><strong>Soft</strong><span>Inner Highlight</span></div><div class="cl-btn">Go</div></div></div>`;
    case 'newspaper':
      return `<div class="arch-news"><div class="nw-head"><span>VOL.${n}</span><span>THE ${title.toUpperCase()}</span><span>2026</span></div><div class="nw-h1">${s.name}</div><div class="nw-cols"><span><b>首</b>字下沉双栏报刊排版，极强出版权威感。</span><span>以竖向分栏细线与双眉线构建秩序。</span></div></div>`;
    case 'fixed-sidebar':
      return `<div class="arch-sidebar"><aside class="sb-nav"><strong>${title}</strong><span>01 Overview</span><span class="sb-act">02 Specs</span><span>03 API</span></aside><main class="sb-main"><strong>${s.name}</strong><p>左侧固定导航树 + 右侧独立滚动内容视口。</p></main></div>`;
    case 'filmstrip':
      return `<div class="arch-film"><div class="fm-top"><span>GALLERY ${n}</span><span>SCROLL →</span></div><div class="fm-strip"><div class="fm-frame fm-lg">${title}</div><div class="fm-frame fm-sm">02</div><div class="fm-frame fm-sm">03</div></div><div class="fm-holes"></div></div>`;
    case 'cyber-hud':
      return `<div class="arch-hud"><div class="hd-bar"><span>SYS.HUD // ${n}</span><span>HDG 248°</span></div><div class="hd-box"><span class="hd-c tl"></span><span class="hd-c tr"></span><span class="hd-c bl"></span><span class="hd-c br"></span><strong>${title}</strong><small>TARGET LOCKED · 12MS</small></div></div>`;
    case 'frutiger-aero':
      return `<div class="arch-aero"><div class="ae-bubble"></div><div class="ae-bar"><span>${title}</span><span class="ae-pill">Aero</span></div><div class="ae-card"><strong>${s.name}</strong><span>Glossy Sky Bubble UI</span></div></div>`;
    case 'scrollytelling':
      return `<div class="arch-scroll"><div class="sc-left"><strong>${title}</strong><span>Chapter 01 / 04</span></div><div class="sc-right"><div class="sc-card sc-act">Sticky Stage</div><div class="sc-card">Next Beat</div></div><div class="sc-dots"><i class="on"></i><i></i><i></i></div></div>`;
    case 'ice-cube-pool':
      return `<div class="arch-ice"><div class="ic-caustic"></div><div class="ic-bar"><span>${title}</span><span class="ic-tag">14-4812</span></div><div class="ic-row"><div class="ic-cube ic-lg"><div class="ic-top">Aqua Splash</div><div class="ic-spec"><strong>${s.name}</strong><span>Crystal Ice Card</span></div></div><div class="ic-cube ic-sm"><b>2027</b><span>ICE</span></div></div></div>`;
    default:
      return `<div class="arch-split"><div class="sp-left"><span>${s.category}</span><strong>${title}</strong><span class="sp-btn">立即体验</span></div><div class="sp-right"><div class="sp-card">${s.name}</div></div></div>`;
  }
}

const categories = ['全部', ...new Set(picked.map((s) => s.category))];
const cardsHtml = picked.map((s, idx) => `
  <article class="preview-card" data-id="${s.id}" data-cat="${s.category}" style="--c-bg:${s.bg};--c-sf:${s.surface};--c-ink:${s.ink};--c-muted:${s.muted};--c-acc:${s.accent};--c-bd:${s.border};--c-rad:${s.radius};--f-disp:${s.displayFont};--f-body:${s.bodyFont};">
    <div class="mini-stage">${renderArchitectureStage(s, idx)}</div>
    <div class="meta-bar">
      <div class="meta-text">
        <div class="meta-head"><strong>${idx + 1}. ${s.name}</strong><span class="meta-cat">${s.category} · ${s.archetype}</span></div>
        <div class="meta-arch">骨架：${s.heroAnatomy}</div>
        <div class="meta-arch">动效：${s.motion}</div>
      </div>
      <div class="swatches"><i style="background:${s.bg}"></i><i style="background:${s.ink}"></i><i style="background:${s.accent}"></i></div>
    </div>
  </article>`).join('\n');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title} · ${picked.length} 套架构级风格实时预览</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0E0E10; color: #F4F3EE; font-family: -apple-system, "PingFang SC", sans-serif; padding: clamp(18px, 4vw, 44px); min-height: 100vh; }
  .wrap { max-width: 1240px; margin: 0 auto; }
  header { margin-bottom: 22px; }
  h1 { font-size: clamp(24px, 3.6vw, 36px); letter-spacing: -0.02em; }
  .lead { color: rgba(244,243,238,0.66); font-size: 14px; margin-top: 6px; }
  .cats { display: flex; gap: 8px; flex-wrap: wrap; margin: 16px 0 22px; }
  .cat-btn { border: 1px solid rgba(255,255,255,0.14); background: #18181B; color: rgba(244,243,238,0.78); padding: 6px 13px; border-radius: 999px; font-size: 12.5px; cursor: pointer; transition: background-color 160ms ease, color 160ms ease; }
  .cat-btn.active { background: #F4F3EE; color: #0E0E10; font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 22px; }
  .preview-card { border-radius: 20px; overflow: hidden; border: 1px solid rgba(255,255,255,0.13); background: #161619; cursor: pointer; transition: transform 320ms cubic-bezier(0.34, 1.38, 0.64, 1), border-color 180ms ease; display: flex; flex-direction: column; }
  .preview-card:hover { transform: translateY(-4px); border-color: rgba(255,255,255,0.34); }
  .preview-card.selected { border-color: #C96442; box-shadow: 0 0 0 2px #C96442; }
  .mini-stage { background: var(--c-bg); color: var(--c-ink); font-family: var(--f-body); height: 230px; position: relative; overflow: hidden; }

  /* Core Architectures */
  .arch-swiss { height: 100%; display: flex; flex-direction: column; font-size: 11px; }
  .sw-bar { display: flex; justify-content: space-between; padding: 9px 14px; border-bottom: 1px solid var(--c-bd); font-weight: 600; }
  .sw-mark { color: var(--c-acc); }
  .sw-body { flex: 1; display: grid; grid-template-columns: 1.2fr 1fr; }
  .sw-left { padding: 16px 14px; border-right: 1px solid var(--c-bd); display: flex; flex-direction: column; justify-content: space-between; }
  .sw-title { font-size: 26px; font-weight: 700; letter-spacing: -0.04em; line-height: 1.02; }
  .sw-cta { width: fit-content; border: 1px solid var(--c-ink); padding: 5px 10px; font-weight: 600; }
  .sw-right { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; }
  .sw-right > div { padding: 10px; border-bottom: 1px solid var(--c-bd); border-right: 1px solid var(--c-bd); display: flex; flex-direction: column; justify-content: space-between; }
  .sw-right span { font-size: 9px; color: var(--c-muted); }

  .arch-bento { height: 100%; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .bt-nav { display: flex; align-items: center; gap: 8px; padding: 7px 11px; border-radius: 10px; background: var(--c-sf); border: 1px solid var(--c-bd); font-size: 11px; }
  .bt-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--c-acc); }
  .bt-k { margin-left: auto; opacity: 0.6; font-family: monospace; }
  .bt-grid { flex: 1; display: grid; grid-template-columns: 1.45fr 1fr; grid-template-rows: 1fr 1fr; gap: 8px; }
  .bt-tile { background: var(--c-sf); border: 1px solid var(--c-bd); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; justify-content: space-between; }
  .bt-main { grid-row: 1 / 3; } .bt-lbl { font-size: 9px; letter-spacing: 0.08em; color: var(--c-muted); }
  .bt-big { font-size: 20px; font-weight: 600; } .bt-num { font-size: 19px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .bt-acc { border-color: color-mix(in srgb, var(--c-acc) 45%, transparent); } .bt-spark { width: 100%; height: 24px; }

  .arch-eastern { height: 100%; padding: 18px; display: grid; grid-template-columns: 1fr 44px; gap: 14px; }
  .ea-main { display: flex; flex-direction: column; justify-content: space-between; border-right: 1px solid var(--c-bd); padding-right: 14px; }
  .ea-kicker { font-size: 11px; color: var(--c-muted); border-bottom: 1px solid var(--c-bd); padding-bottom: 6px; }
  .ea-cols { display: grid; grid-template-columns: 1.2fr 1fr; gap: 10px; align-items: end; }
  .ea-lead { font-family: var(--f-disp); font-size: 25px; line-height: 1.15; }
  .ea-note { font-size: 11px; color: var(--c-muted); line-height: 1.6; }
  .ea-seal { width: fit-content; padding: 4px 10px; border: 1.5px solid var(--c-acc); color: var(--c-acc); font-family: var(--f-disp); font-weight: 700; font-size: 12px; }
  .ea-vert { writing-mode: vertical-rl; font-family: var(--f-disp); font-size: 19px; letter-spacing: 0.16em; display: flex; align-items: center; justify-content: center; }

  .arch-hw { height: 100%; padding: 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; font-family: monospace; }
  .hw-top { display: flex; align-items: center; justify-content: space-between; font-size: 10px; color: var(--c-muted); }
  .hw-led { width: 8px; height: 8px; border-radius: 50%; background: var(--c-acc); box-shadow: 0 0 8px var(--c-acc); }
  .hw-deck { flex: 1; display: grid; grid-template-columns: 74px 1fr; gap: 10px; align-items: center; }
  .hw-dial { width: 66px; height: 66px; border-radius: 50%; background: var(--c-sf); border: 1px solid var(--c-bd); display: grid; place-items: center; }
  .hw-knob { width: 32px; height: 32px; border-radius: 50%; background: var(--c-ink); position: relative; }
  .hw-knob::after { content: ""; position: absolute; top: 5px; left: 50%; width: 2px; height: 8px; background: var(--c-acc); transform: translateX(-50%); }
  .hw-screen { height: 100%; background: #181916; color: #E8ECE0; border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; justify-content: space-between; }
  .hw-sc-t { font-size: 15px; font-weight: 700; }
  .hw-bars { display: flex; gap: 4px; align-items: flex-end; height: 22px; }
  .hw-bars i { flex: 1; background: var(--c-acc); border-radius: 2px; }
  .hw-bars i:nth-child(1){height:45%}.hw-bars i:nth-child(2){height:85%}.hw-bars i:nth-child(3){height:60%}.hw-bars i:nth-child(4){height:100%}.hw-bars i:nth-child(5){height:40%}
  .hw-keys { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .hw-key { background: var(--c-sf); border: 1px solid var(--c-bd); border-radius: 6px; padding: 6px 0; text-align: center; font-size: 10px; font-weight: 700; box-shadow: 0 2px 0 rgba(0,0,0,0.14); }
  .hw-key-acc { background: var(--c-acc); color: #fff; border-color: transparent; }

  .arch-glass { height: 100%; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; position: relative; }
  .gl-orb1, .gl-orb2 { position: absolute; border-radius: 50%; filter: blur(24px); pointer-events: none; }
  .gl-orb1 { width: 140px; height: 140px; background: rgba(0,122,255,0.28); top: -20px; right: -10px; }
  .gl-orb2 { width: 120px; height: 120px; background: rgba(201,100,66,0.22); bottom: -20px; left: 10px; }
  .gl-dock { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; padding: 8px 14px; border-radius: 999px; background: var(--c-sf); backdrop-filter: blur(16px); border: 1px solid var(--c-bd); font-size: 12px; font-weight: 600; }
  .gl-pill { background: var(--c-acc); color: #fff; padding: 2px 9px; border-radius: 999px; font-size: 10px; }
  .gl-stack { position: relative; z-index: 2; height: 124px; }
  .gl-card { position: absolute; left: 0; right: 0; height: 74px; border-radius: 20px; background: var(--c-sf); backdrop-filter: blur(18px); border: 1px solid var(--c-bd); }
  .gl-c3 { top: 0; transform: scale(0.88); opacity: 0.55; } .gl-c2 { top: 18px; transform: scale(0.94); opacity: 0.78; }
  .gl-c1 { top: 38px; padding: 14px 16px; display: flex; flex-direction: column; justify-content: center; gap: 3px; }
  .gl-c1 strong { font-size: 16px; } .gl-c1 span { font-size: 11px; color: var(--c-muted); }

  .arch-term { height: 100%; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; font-family: monospace; background-image: radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px); background-size: 12px 12px; }
  .tm-bar, .tm-grid { display: flex; justify-content: space-between; font-size: 10.5px; }
  .tm-bar { border-bottom: 1px dashed var(--c-bd); padding-bottom: 8px; } .tm-live { color: var(--c-acc); }
  .tm-title { font-size: 25px; font-weight: 700; } .tm-grid { color: var(--c-muted); border-top: 1px dashed var(--c-bd); padding-top: 8px; }

  .arch-bauhaus { height: 100%; display: flex; flex-direction: column; border: 2px solid var(--c-ink); }
  .bh-top { display: flex; justify-content: space-between; padding: 8px 12px; border-bottom: 2px solid var(--c-ink); font-weight: 700; font-size: 12px; }
  .bh-split { flex: 1; display: grid; grid-template-columns: 1.3fr 1fr; }
  .bh-left { padding: 14px; border-right: 2px solid var(--c-ink); display: flex; flex-direction: column; justify-content: space-between; }
  .bh-left strong { font-size: 21px; } .bh-btn { width: fit-content; background: var(--c-acc); color: #fff; padding: 5px 14px; font-weight: 700; box-shadow: 3px 3px 0 var(--c-ink); }
  .bh-right { background: #F4C430; display: grid; place-items: center; } .bh-circle { width: 62px; height: 62px; border-radius: 50%; background: var(--c-acc); border: 2px solid var(--c-ink); }

  .arch-horizon { height: 100%; display: grid; place-items: center; position: relative; text-align: center; }
  .hz-arc { position: absolute; width: 150%; height: 220px; bottom: -115px; border-radius: 50%; background: radial-gradient(circle at 50% 0%, rgba(255,250,244,0.95) 0%, var(--c-acc) 26%, transparent 66%); filter: blur(10px); }
  .hz-copy { position: relative; z-index: 2; } .hz-copy span { display: block; font-size: 10px; letter-spacing: 0.16em; color: var(--c-muted); margin-bottom: 6px; } .hz-copy strong { font-size: 27px; }

  .arch-flagship { height: 100%; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; position: relative; }
  .fl-cove { position: absolute; inset: 0; background: radial-gradient(circle at 50% 0%, rgba(255,255,255,0.14), transparent 62%); pointer-events: none; }
  .fl-nav { display: flex; justify-content: space-between; align-items: center; font-size: 12px; position: relative; z-index: 2; }
  .fl-btn { background: var(--c-ink); color: var(--c-bg); padding: 4px 12px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  .fl-object { position: relative; z-index: 2; border: 1px solid var(--c-bd); border-radius: 16px; padding: 18px; background: linear-gradient(135deg, rgba(255,255,255,0.06), rgba(0,0,0,0.35)); }
  .fl-object strong { display: block; font-size: 19px; } .fl-object span { font-size: 11px; color: var(--c-muted); }

  .arch-brutal { height: 100%; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; }
  .br-top { display: flex; justify-content: space-between; align-items: center; font-weight: 800; font-size: 14px; }
  .br-sticker { background: #FFE600; border: 2px solid #111; padding: 2px 8px; font-size: 10px; transform: rotate(-4deg); }
  .br-cards { display: flex; flex-direction: column; gap: 10px; }
  .br-c1 { background: #fff; border: 2.5px solid #111; border-radius: 10px; padding: 12px; box-shadow: 4px 4px 0 #111; }
  .br-c1 strong { display: block; font-size: 16px; } .br-c1 span { font-size: 11px; color: #444; }
  .br-btn { width: fit-content; background: var(--c-acc); color: #fff; border: 2.5px solid #111; padding: 6px 14px; font-weight: 800; font-size: 12px; box-shadow: 3px 3px 0 #111; border-radius: 8px; }

  .arch-clay { height: 100%; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; }
  .cl-pill { width: fit-content; padding: 7px 14px; border-radius: 999px; background: #fff; font-size: 12px; font-weight: 700; box-shadow: inset 0 -3px 6px rgba(15,23,42,0.08), inset 0 3px 6px #fff, 0 8px 18px rgba(15,23,42,0.08); }
  .cl-row { display: grid; grid-template-columns: 1.5fr 1fr; gap: 12px; align-items: end; }
  .cl-box { background: #fff; border-radius: 24px; padding: 16px; box-shadow: inset 0 -6px 12px rgba(15,23,42,0.08), inset 0 4px 8px #fff, 0 12px 24px rgba(15,23,42,0.09); }
  .cl-box strong { display: block; font-size: 18px; } .cl-box span { font-size: 11px; color: var(--c-muted); }
  .cl-btn { background: var(--c-acc); color: #fff; border-radius: 22px; padding: 18px 0; text-align: center; font-weight: 800; box-shadow: inset 0 -5px 10px rgba(0,0,0,0.2), inset 0 4px 8px rgba(255,255,255,0.45), 0 10px 20px rgba(249,115,22,0.28); }

  .arch-news { height: 100%; padding: 14px 16px; display: flex; flex-direction: column; justify-content: space-between; font-family: var(--f-disp); }
  .nw-head { display: flex; justify-content: space-between; font-size: 9.5px; border-top: 2px solid var(--c-ink); border-bottom: 1px solid var(--c-ink); padding: 4px 0; }
  .nw-h1 { font-size: 26px; font-weight: 800; line-height: 1.08; border-bottom: 1px solid var(--c-bd); padding-bottom: 8px; }
  .nw-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 11px; line-height: 1.5; color: var(--c-muted); }
  .nw-cols span:first-child { border-right: 1px solid var(--c-bd); padding-right: 8px; }
  .nw-cols b { font-size: 20px; float: left; line-height: 0.9; margin-right: 4px; color: var(--c-acc); }

  .arch-sidebar { height: 100%; display: grid; grid-template-columns: 108px 1fr; }
  .sb-nav { background: #0F172A; color: #CBD5E1; padding: 14px 10px; display: flex; flex-direction: column; gap: 8px; font-size: 10.5px; }
  .sb-nav strong { color: #fff; font-size: 12px; margin-bottom: 4px; }
  .sb-act { background: rgba(255,255,255,0.12); color: #fff; padding: 4px 7px; border-radius: 6px; }
  .sb-main { padding: 18px 16px; display: flex; flex-direction: column; justify-content: center; gap: 8px; }
  .sb-main strong { font-size: 19px; } .sb-main p { font-size: 11.5px; color: var(--c-muted); line-height: 1.55; }

  .arch-film { height: 100%; padding: 14px; display: flex; flex-direction: column; justify-content: space-between; }
  .fm-top { display: flex; justify-content: space-between; font-size: 10px; font-family: monospace; color: var(--c-acc); }
  .fm-strip { display: flex; gap: 10px; align-items: stretch; height: 132px; }
  .fm-frame { background: var(--c-sf); border: 1px solid var(--c-bd); border-radius: 8px; padding: 12px; display: flex; align-items: flex-end; font-weight: 600; }
  .fm-lg { flex: 1.6; font-size: 17px; } .fm-sm { flex: 0.65; font-size: 11px; color: var(--c-muted); }
  .fm-holes { height: 8px; background-image: repeating-linear-gradient(90deg, rgba(255,255,255,0.24) 0 8px, transparent 8px 18px); }

  .arch-hud { height: 100%; padding: 14px; display: flex; flex-direction: column; justify-content: space-between; font-family: monospace; }
  .hd-bar { display: flex; justify-content: space-between; font-size: 10px; color: var(--c-acc); }
  .hd-box { flex: 1; margin-top: 10px; border: 1px solid var(--c-bd); position: relative; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 6px; background: rgba(56,189,248,0.04); }
  .hd-box strong { font-size: 20px; } .hd-box small { font-size: 10px; color: var(--c-muted); }
  .hd-c { position: absolute; width: 10px; height: 10px; border-color: var(--c-acc); border-style: solid; border-width: 0; }
  .hd-c.tl{top:-1px;left:-1px;border-top-width:2px;border-left-width:2px} .hd-c.tr{top:-1px;right:-1px;border-top-width:2px;border-right-width:2px}
  .hd-c.bl{bottom:-1px;left:-1px;border-bottom-width:2px;border-left-width:2px} .hd-c.br{bottom:-1px;right:-1px;border-bottom-width:2px;border-right-width:2px}

  .arch-aero { height: 100%; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; position: relative; background: linear-gradient(160deg, #D5EEFF 0%, #F4FAFF 100%); }
  .ae-bubble { position: absolute; width: 110px; height: 110px; border-radius: 50%; right: -16px; bottom: -16px; background: radial-gradient(circle at 30% 30%, rgba(255,255,255,0.9), rgba(14,165,233,0.28)); }
  .ae-bar { display: flex; justify-content: space-between; align-items: center; padding: 7px 12px; border-radius: 999px; background: linear-gradient(180deg, rgba(255,255,255,0.92), rgba(224,242,254,0.72)); border: 1px solid #fff; font-size: 12px; font-weight: 600; box-shadow: 0 4px 12px rgba(2,132,199,0.12); }
  .ae-pill { background: linear-gradient(180deg, #38BDF8, #0284C7); color: #fff; padding: 2px 9px; border-radius: 999px; font-size: 10px; }
  .ae-card { position: relative; z-index: 2; padding: 16px; border-radius: 18px; background: rgba(255,255,255,0.78); border: 1px solid #fff; box-shadow: 0 10px 24px rgba(2,132,199,0.12); }
  .ae-card strong { display: block; font-size: 18px; } .ae-card span { font-size: 11px; color: var(--c-muted); }

  .arch-scroll { height: 100%; padding: 16px; display: grid; grid-template-columns: 1fr 1.1fr 16px; gap: 10px; align-items: center; }
  .sc-left strong { display: block; font-family: var(--f-disp); font-size: 20px; } .sc-left span { font-size: 10px; color: var(--c-acc); }
  .sc-right { display: flex; flex-direction: column; gap: 8px; }
  .sc-card { padding: 12px; border-radius: 12px; background: var(--c-sf); border: 1px solid var(--c-bd); font-size: 11px; opacity: 0.5; }
  .sc-act { opacity: 1; border-color: var(--c-acc); font-weight: 600; }
  .sc-dots { display: flex; flex-direction: column; gap: 6px; align-items: center; }
  .sc-dots i { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,0.22); } .sc-dots i.on { background: var(--c-acc); height: 14px; border-radius: 999px; }

  .arch-split { height: 100%; padding: 18px; display: grid; grid-template-columns: 1.15fr 1fr; gap: 14px; align-items: center; }
  .sp-left { display: flex; flex-direction: column; gap: 10px; }
  .sp-left > span:first-child { font-size: 10px; color: var(--c-acc); font-weight: 600; }
  .sp-left strong { font-family: var(--f-disp); font-size: 23px; line-height: 1.1; }
  .sp-btn { width: fit-content; background: var(--c-ink); color: var(--c-bg); padding: 5px 12px; border-radius: 999px; font-size: 11px; }
  .sp-card { height: 144px; border-radius: 16px; background: var(--c-sf); border: 1px solid var(--c-bd); display: grid; place-items: center; font-size: 13px; font-weight: 600; }


  .arch-ice { height: 100%; padding: 14px; display: flex; flex-direction: column; justify-content: space-between; position: relative; background: linear-gradient(150deg, #E5F8F8 0%, #8FD2D4 55%, #5BB2B7 100%); }
  .ic-caustic { position: absolute; inset: 0; background: radial-gradient(circle at 22% 18%, rgba(255,255,255,0.65), transparent 46%), radial-gradient(circle at 80% 75%, rgba(255,255,255,0.35), transparent 45%); pointer-events: none; }
  .ic-bar { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; padding: 6px 12px; border-radius: 14px; background: rgba(255,255,255,0.52); backdrop-filter: blur(12px); border: 1.5px solid rgba(255,255,255,0.82); box-shadow: inset 1px 2px 4px rgba(255,255,255,0.9), inset -2px -2px 6px rgba(45,138,146,0.22); font-size: 11px; font-weight: 700; color: #0B393E; }
  .ic-tag { font-family: monospace; font-size: 10px; opacity: 0.8; }
  .ic-row { position: relative; z-index: 2; display: grid; grid-template-columns: 1.5fr 0.8fr; gap: 10px; align-items: stretch; }
  .ic-cube { border-radius: 18px; background: linear-gradient(145deg, rgba(255,255,255,0.72), rgba(210,245,246,0.36)); backdrop-filter: blur(12px) saturate(160%); border: 1.5px solid rgba(255,255,255,0.86); box-shadow: inset 2px 3px 6px rgba(255,255,255,0.95), inset -3px -4px 9px rgba(38,130,138,0.28), 0 12px 24px -6px rgba(11,76,84,0.24); overflow: hidden; }
  .ic-lg { display: flex; flex-direction: column; }
  .ic-top { padding: 12px; background: rgba(133,199,201,0.45); font-size: 11px; font-weight: 700; color: #0B393E; }
  .ic-spec { padding: 10px 12px; background: rgba(255,255,255,0.84); flex: 1; }
  .ic-spec strong { display: block; font-size: 14px; color: #0B393E; } .ic-spec span { font-size: 10px; color: #2F6B72; }
  .ic-sm { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 2px; color: #0B393E; }
  .ic-sm b { font-size: 18px; } .ic-sm span { font-size: 9.5px; letter-spacing: 0.12em; opacity: 0.72; }

  .meta-bar { padding: 14px 18px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex: 1; }
  .meta-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .meta-head strong { font-size: 14px; }
  .meta-cat { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.08); color: rgba(244,243,238,0.78); }
  .meta-arch { font-size: 11.5px; color: rgba(244,243,238,0.62); margin-top: 5px; line-height: 1.45; }
  .swatches { display: flex; gap: 5px; flex-shrink: 0; padding-top: 2px; }
  .swatches i { width: 14px; height: 14px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.22); display: inline-block; }
  @media (prefers-reduced-motion: reduce) { .preview-card { transition: none; } }
  @media (prefers-reduced-transparency: reduce) { .gl-dock, .gl-card, .ic-bar, .ic-cube { backdrop-filter: none; background: #F0FAFA; } }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>${title} · ${picked.length} 套架构级风格实时预览</h1>
    <p class="lead">每张卡拥有完全不同的页面骨架（网格/Bento/报刊/固定侧栏/横向胶片/HUD/软陶3D/粗野波普/硬件机箱/液态玻璃），点击选中偏爱方向。</p>
    <div class="cats">${categories.map((c, i) => `<button class="cat-btn ${i===0?'active':''}" data-c="${c}">${c}</button>`).join('')}</div>
  </header>
  <section class="grid">${cardsHtml}</section>
</div>
<script>
  document.querySelectorAll('.preview-card').forEach((c) => {
    c.addEventListener('click', () => {
      document.querySelectorAll('.preview-card').forEach((x) => x.classList.remove('selected'));
      c.classList.add('selected');
    });
  });
  document.querySelectorAll('.cat-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.cat-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      const cat = b.dataset.c;
      document.querySelectorAll('.preview-card').forEach((c) => {
        c.style.display = (cat === '全部' || c.dataset.cat === cat) ? 'flex' : 'none';
      });
    });
  });
</script>
</body>
</html>`;

fs.writeFileSync(outPath, html, 'utf-8');
console.log(`✓ Generated ${picked.length}-style structural preview -> ${outPath}`);
