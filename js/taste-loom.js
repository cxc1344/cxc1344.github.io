/* Taste Engine v5.5 Loom Selvedge in-page proof. Both swatch and repeat use warpOver(). */
(() => {
  const lab = document.querySelector('#loom');
  if (!lab) return;

  const bed = lab.querySelector('.loom-bed');
  const cloth = bed.querySelector('[data-weft-cloth]');
  const cover = bed.querySelector('[data-loom-cover]');
  const splitCanvas = bed.querySelector('[data-loom-compare]');
  const splitCtx = splitCanvas.getContext('2d',{alpha:false});
  const split = bed.querySelector('.loom-split');
  const scrub = lab.querySelector('#loom-scrubber');
  const scrubRow = lab.querySelector('.loom-scrub');
  if (!splitCtx) return;
  const compareMode = () => mode === 'plain' ? 'twill' : 'plain';
  function slide() {
    bed.style.setProperty('--split',scrub.value+'%');
    bed.style.setProperty('--rest',(100-Number(scrub.value))+'%');
  }
  scrub.addEventListener('input',slide);
  let comparePointer=null;
  function placeDivider(event){
    const box=bed.getBoundingClientRect();
    scrub.value=String(Math.round(Math.max(0,Math.min(1,(event.clientX-box.left)/box.width))*100));
    slide();
  }
  bed.addEventListener('pointerdown',event=>{
    if (split.hidden || event.button!==0 || !event.isPrimary) return;
    comparePointer=event.pointerId;
    bed.setPointerCapture(event.pointerId);
    placeDivider(event);
  });
  bed.addEventListener('pointermove',event=>{if(comparePointer===event.pointerId)placeDivider(event)});
  bed.addEventListener('lostpointercapture',()=>{comparePointer=null});
  slide();
  const draft = lab.querySelector('[data-weave-draft]');
  const ctx = cloth.getContext('2d', { alpha: false });
  const previous = cover.getContext('2d', { alpha: false });
  const buttons = [...lab.querySelectorAll('button[data-loom-weave]')];
  if (!ctx || !previous) return;

  const labels = {
    plain: { n: '01', size: 2, span: '1 / 1', zh: '平纹', en: 'Plain',
      noteZh: '一上一下，下一行交换。红蓝交错像棋盘。', noteEn: 'One over, one under. Alternate each row for a checkerboard.' },
    twill: { n: '02', size: 4, span: '2 / 2', zh: '斜纹', en: 'Twill',
      noteZh: '两上两下，逐行错一格。浮线连出一道斜纹。', noteEn: 'Two over, two under. Offset each row to form a diagonal.' },
    satin: { n: '03', size: 5, span: '4 / 1', zh: '缎纹', en: 'Satin',
      noteZh: '四上一下，交点分散。大段经纱露在表面。', noteEn: 'Four over, one under. Spread out the crossings for long warp floats.' },
  };
  const svgNS = 'http://www.w3.org/2000/svg';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const cache = new Map();
  let mode = 'twill', rendered = '', onscreen = false, frame = 0, endTimer = 0;
  const mod = (n, m) => ((n % m) + m) % m;
  function warpOver(col, row, pattern) {
    if (pattern === 'plain') return mod(col + row, 2) === 0;
    if (pattern === 'twill') return mod(col - row, 4) < 2;
    return mod(col + 2 * row, 5) !== 0;
  }
  const limit = (n, min, max) => Math.max(min, Math.min(max, n));
  const rust = [182, 73, 52], indigo = [81, 95, 132];
  const background = [36, 29, 40];
  function drawThreadCrossing(pixels, index, col, row, x, y, pattern, light, fiber) {
    const ax = Math.abs(x), ay = Math.abs(y);
    const alongW = .442 + .025 * Math.sin(col * 4.75 + row * .69);
    const alongF = .448 + .023 * Math.cos(row * 1.35 - col * .21);
    const isWarp = ax < alongW, isWeft = ay < alongF, topWarp = warpOver(col, row, pattern);
    const color = isWarp && (topWarp || !isWeft) ? rust : isWeft ? indigo : background;
    const vertical = color === rust;
    const across = vertical ? x : y, along = vertical ? y : x;
    const seen = vertical ? topWarp : !topWarp;
    const bend = 1 - .14 * Math.cos((along + .05) * Math.PI * 2);
    const contact = seen ? 1 : .85 - .2 * Math.cos(along * Math.PI * 2);
    const sheen = Math.pow(limit(1 - ((across + .12) * 2.16) ** 2, 0, 1), 1.4);
    const ply = .055 * Math.sin(across * 58 + along * 4.5 + row * .759)
      + .047 * Math.sin(across * 149 - along * 3 + col * .669);
    const value = color === background ? .76 + fiber * .13
      : (.47 + .67 * sheen + ply + fiber * .048) * contact * bend * light;
    pixels[index] = color[0] * value;
    pixels[index + 1] = color[1] * value;
    pixels[index + 2] = color[2] * value;
    pixels[index + 3] = 255;
  }
  function makeCloth(w, h, pattern) {
    const image = ctx.createImageData(w, h);
    const pitch = h / 12.2;
    const sx = w * .5, sy = h * .5;
    for (let y = 0; y < h; y++) {
      const dy = y - sy;
      for (let x = 0; x < w; x++) {
        const dx = x - sx;
        // Small skew and a soft fold reproduce the material rather than a checkerboard fill.
        const fold = Math.sin(x / w * Math.PI * 1.65 + .35);
        const u = (dx + .069 * dy + 1.4 * Math.sin(y * .034 + .8)) / pitch + 14;
        const v = (dy - .069 * dx - pitch * (.48 * fold + .16 * Math.sin(x / w * 9))) / pitch + 8;
        const col = Math.floor(u), row = Math.floor(v);
        const loomLight = 1.01 + .23 * fold - .16 * (x / w) - .095 * (y / h)
          - .26 * ((x - w * .37) / w) ** 2 + .185 * Math.exp(-(((x - w * .34) / (w * .22)) ** 2));
        const noise = (Math.imul((x ^ (y * 2173)) + 1, 0x9e3779b1) >>> 27) / 31 - .5;
        drawThreadCrossing(image.data, (y * w + x) * 4, col, row, u - col - .5, v - row - .5, pattern, loomLight, noise);
      }
    }
    return image;
  }
  function stopCover() {
    window.clearTimeout(endTimer);
    cover.classList.remove('shuttle-reveal');
    cover.hidden = true;
  }
  function paintCloth(animate) {
    const w0 = bed.clientWidth, h0 = bed.clientHeight;
    if (!w0 || !h0) return;
    const ratio = Math.min(1.33, devicePixelRatio || 1, 960 / w0);
    const w = Math.max(1, Math.round(w0 * ratio)), h = Math.max(1, Math.round(h0 * ratio));
    const key = `${w}/${h}/${mode}`;
    if (rendered === key) return;
    stopCover();
    if (animate && !motion.matches && rendered && cloth.width === w && cloth.height === h) {
      cover.width = w;
      cover.height = h;
      previous.drawImage(cloth, 0, 0);
      cover.hidden = false;
      void cover.offsetWidth;
      cover.classList.add('shuttle-reveal');
      endTimer = window.setTimeout(stopCover, 575);
    }
    if (cloth.width !== w || cloth.height !== h) {
      cloth.width = w; cloth.height = h; cache.clear();
    }
    if (!cache.has(key)) cache.set(key, makeCloth(w,h,mode));
    ctx.putImageData(cache.get(key), 0, 0);
    const baseKey = `${w}/${h}/${compareMode()}`;
    if (!cache.has(baseKey)) cache.set(baseKey, makeCloth(w,h,compareMode()));
    if(splitCanvas.width!==w || splitCanvas.height!==h){
      splitCanvas.width=w;splitCanvas.height=h;
    }
    splitCtx.putImageData(cache.get(baseKey),0,0);
    splitCanvas.hidden = split.hidden = scrubRow.hidden = false;
    rendered = key;
    cloth.setAttribute('data-loom-painted', '');
  }
  function paintDraft() {
    const n = labels[mode].size;
    const fragment = document.createDocumentFragment();
    draft.setAttribute('viewBox', `0 0 ${n} ${n}`);
    for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
      const cell = document.createElementNS(svgNS,'rect');
      cell.setAttribute('class', warpOver(col,row,mode) ? 'warp' : 'weft');
      cell.setAttribute('x',col + .035); cell.setAttribute('y',row + .035);
      cell.setAttribute('width',.93); cell.setAttribute('height',.93);
      fragment.append(cell);
    }
    draft.replaceChildren(fragment);
    draft.dataset.pattern = mode;
  }
  function copyLabels() {
    const l = labels[mode];
    const en = document.documentElement.lang === 'en';
    const other = labels[compareMode()];
    split.querySelector('[data-compare-a]').textContent=other.n+' / '+(en?other.en:other.zh);
    split.querySelector('[data-compare-b]').textContent=l.n+' / '+(en?l.en:l.zh);
    scrub.setAttribute('aria-label',en?`Compare ${other.en} and ${l.en}`:`对照${other.zh}和${l.zh}`);
    lab.querySelector('[data-loom-state]').textContent = `${l.n} / ${en ? l.en : l.zh}`;
    lab.querySelector('[data-loom-spec]').textContent = `${l.size} × ${l.size} · ${l.span}`;
    lab.querySelector('[data-loom-note]').textContent = en ? l.noteEn : l.noteZh;
    draft.setAttribute('aria-label',en ? `${l.en} weave draft` : `${l.zh}经纬组织图`);
    cloth.setAttribute('aria-label',en ? `Macro view of ${l.en.toLowerCase()} weave` : `${l.zh}织物微距画面`);
    lab.querySelector('.loom-patterns').setAttribute('aria-label',en ? 'Choose weave' : '选择织法');
  }
  buttons.forEach(button => button.addEventListener('click', () => {
    const next = button.dataset.loomWeave;
    if (!labels[next] || next === mode) return;
    mode = next;
    lab.dataset.weave = mode;
    buttons.forEach(b => b.setAttribute('aria-pressed',String(b === button)));
    paintDraft();
    copyLabels();
    paintCloth(true);
  }));
  function requestPaint() {
    if (!onscreen || frame) return;
    frame = requestAnimationFrame(() => {frame = 0; paintCloth(false)});
  }
  paintDraft(); copyLabels();
  lab.dataset.weave = mode;
  new ResizeObserver(requestPaint).observe(bed);
  new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    if (onscreen) requestPaint();
  }, { rootMargin: '260px 0px' }).observe(bed);
  new MutationObserver(copyLabels).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  lab.querySelector('[data-loom-install]').addEventListener('click',async()=>{
    const en=document.documentElement.lang==='en';
    const status=lab.querySelector('.loom-copy-status');
    try {
      await navigator.clipboard.writeText(document.querySelector('#cmdTxt').textContent);
      status.textContent=en?'Copied. Paste into your terminal.':'已复制 粘贴到终端运行';
    } catch {
      document.querySelector('#copyBtn').focus();
      status.textContent=en?'Use the copy button above.':'请点上方的复制命令按钮';
    }
  });
  motion.addEventListener('change',() => {if (motion.matches) stopCover()});
})();
