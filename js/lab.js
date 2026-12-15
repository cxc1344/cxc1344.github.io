/* Active experiments share one routed tab bar. */
(() => {
  'use strict';
  const { $, $$, t, SFX, reduce, clamp, copy } = Studio;
  const { evalSpringPos, lerp, sdRoundedBox, sampleBilinear } = Studio.physics;
  const tabs = $$('.lab-tabs [role=tab]'),
    panels = $$('.lab-panel');
  let active = 'motion';
  function selectLab(id) {
    const next = id === 'lab' ? 'motion' : id;
    if (!panels.some((p) => p.id === next)) return;
    const animate = active !== next && !reduce.matches;
    active = next;
    panels.forEach((panel) => {
      panel.hidden = panel.id !== active;
      if (!panel.hidden && animate)
        panel.animate(
          [
            { opacity: 0.4, translate: '0 6px' },
            { opacity: 1, translate: '0 0' },
          ],
          { duration: 330, easing: 'cubic-bezier(.19,.83,.29,1)' }
        );
    });
    tabs.forEach((b) => {
      const current = b.getAttribute('aria-controls') === active;
      b.setAttribute('aria-selected', String(current));
      b.tabIndex = current ? 0 : -1;
    });
    if (active === 'motion') {
      paintSwap();
      kickSwitch();
    }
    document.dispatchEvent(new CustomEvent('studio:lab', { detail: active }));
  }
  tabs.forEach((el, i) =>
    el.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', ' '].includes(e.key)) return;
      e.preventDefault();
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? tabs.length - 1
            : e.key === ' '
              ? i
              : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus({ preventScroll: true });
      tabs[next].click();
    })
  );
  document.addEventListener('studio:route', (e) => selectLab(e.detail.id));
  const labSfx = $('#labSfx');
  function soundLabel() {
    labSfx.setAttribute('aria-pressed', String(SFX.enabled));
    $('span', labSfx).textContent = SFX.enabled
      ? t('关闭界面音效', 'Mute interface sounds')
      : t('开启界面音效', 'Enable interface sounds');
  }
  labSfx.addEventListener('click', () => SFX.toggle());
  document.addEventListener('studio:sound', soundLabel);
  document.addEventListener('studio:language', () => {
    soundLabel();
    updateSwapInfo();
    chargeLabel();
  });
  soundLabel();
  let RM = reduce.matches,
    stiffMult = SFX.stiffness;

  /* The interrupted switch keeps the original linear superposition model. */

  const swCv = $('#swCanvas'),
    swCtx = swCv.getContext('2d');
  const swW = 560,
    swH = 315;
  swCv.width = swW;
  swCv.height = swH;
  const swBg = document.createElement('canvas');
  swBg.width = swW;
  swBg.height = swH;
  const swBgCtx = swBg.getContext('2d', { willReadFrequently: true });
  const swOut = document.createElement('canvas');
  swOut.width = swW;
  swOut.height = swH;
  const swOutCtx = swOut.getContext('2d');
  const pxCv = document.createElement('canvas');
  pxCv.width = 140;
  pxCv.height = 78;
  const pxCtx = pxCv.getContext('2d');

  let swMat = 'glass',
    swState = 1,
    swBase = 1,
    swEvents = [],
    swPressing = false,
    swPressP = 0,
    swVis = false,
    swRaf = 0,
    swStart = performance.now();

  function drawSwBackdrop(t, amount) {
    const c = swBgCtx;
    const sky = c.createLinearGradient(0, 0, 100, swH);
    sky.addColorStop(0, '#1b1945');
    sky.addColorStop(0.38, '#7146a5');
    sky.addColorStop(0.67, amount > 0.5 ? '#ff8c62' : '#7794dc');
    sky.addColorStop(1, '#edd5be');
    c.fillStyle = sky;
    c.fillRect(0, 0, swW, swH);
    const sunX = 295 + 65 * amount;
    const sun = c.createRadialGradient(sunX, 163, 5, sunX, 163, 98);
    sun.addColorStop(0, '#fff9e8');
    sun.addColorStop(0.4, '#ffca6c');
    sun.addColorStop(1, '#ff755000');
    c.fillStyle = sun;
    c.fillRect(0, 0, swW, swH);
    c.fillStyle = '#fff3d1';
    c.beginPath();
    c.arc(sunX, 166, 49, 0, Math.PI * 2);
    c.fill();
    for (let j = 0; j < 7; ++j) {
      c.beginPath();
      c.moveTo(0, 315);
      for (let x = -10; x <= swW + 10; x += 2) {
        const v = x + amount * (j - 4) * 17;
        const y =
          137 +
          j * 23 +
          Math.sin(v * 0.012 + j * 1.4) * 27 +
          Math.sin(v * 0.026 - j * 0.77) * 8 +
          Math.sin(v * 0.007 + j * 1.73) * 33;
        c.lineTo(x, y);
      }
      c.lineTo(swW, swH);
      c.closePath();
      c.fillStyle = (
        amount > 0.5
          ? ['#ffaf81', '#f2766c', '#ca5271', '#924584', '#663d80', '#4a3371', '#292254']
          : ['#adbae7', '#8c90d2', '#676fb2', '#574c9f', '#4b3c81', '#3b3569', '#211c43']
      )[j];
      c.fill();
      c.strokeStyle = '#ffffff24';
      c.lineWidth = 1.2;
      c.stroke();
    }
    c.fillStyle = '#fffaf2bc';
    for (let i = 0; i < 52; ++i) {
      const x = (1 + Math.sin(i * 149)) * swW * 0.5;
      const y = (1 + Math.sin(i * 37)) * 56;
      c.fillRect(x, y, i % 3 === 0 ? 1.6 : 1, i % 3 === 0 ? 1.6 : 1);
    }
  }
  function drawRoundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
  }
  function evalSwitchSpring(t, st, dp) {
    return swBase + evalSpringPos(swEvents, t, st, dp);
  }
  function frameSwitch(now) {
    swRaf = 0;
    if (!swVis || document.hidden || active !== 'motion' || Studio.pageName() !== 'home') return;
    const t = (now - swStart) / 1000;
    // Safely fold settled events (>2.4s old) into swBase so rapid tapping never jumps or drifts
    while (swEvents.length > 12 && t - swEvents[0].snap > 2.4) {
      const old = swEvents.shift();
      swBase += old.to === 1 ? 1 : -1;
    }
    swPressP = RM ? 0 : swPressing ? Math.min(1, swPressP + 0.14) : Math.max(0, swPressP - 0.18);
    const presets = { glass: [320, 23], jelly: [310, 15.5], metal: [520, 19], pixel: [420, 28] };
    const [st, dp] = presets[swMat];
    const pos = RM ? swState : evalSwitchSpring(t, st * stiffMult, dp);
    const posN = RM ? swState : evalSwitchSpring(t + 0.014, st * stiffMult, dp);
    const vel = (posN - pos) / 0.014;
    const onAmt = clamp(pos, 0, 1);
    const cx = swW / 2,
      cy = swH / 2,
      tw = 264,
      th = 116,
      tr = th / 2;
    const travel = tw - th;
    const knobX = cx - travel / 2 + clamp(pos, -0.18, 1.18) * travel;

    swCtx.clearRect(0, 0, swW, swH);

    if (swMat === 'glass') {
      drawSwBackdrop(t, onAmt);
      swCtx.drawImage(swBg, 0, 0);
      const src = swBgCtx.getImageData(0, 0, swW, swH).data;
      const outImg = swOutCtx.createImageData(swW, swH),
        dst = outImg.data;
      const dBx = 50 + swPressP * 6,
        dBy = 46 - swPressP * 3,
        dR = dBy;
      const tBx = tw / 2,
        tBy = th / 2;
      const minX = Math.max(2, Math.floor(cx - tBx - 8)),
        maxX = Math.min(swW - 3, Math.ceil(cx + tBx + 8));
      const minY = Math.max(2, Math.floor(cy - tBy - 8)),
        maxY = Math.min(swH - 3, Math.ceil(cy + tBy + 8));
      for (let y = minY; y <= maxY; y++) {
        const ly = y - cy;
        for (let x = minX; x <= maxX; x++) {
          const lx = x - cx,
            dtT = sdRoundedBox(lx, ly, tBx, tBy, tr);
          if (dtT > 1.5) continue;
          const dlx = x - knobX,
            dtD = sdRoundedBox(dlx, ly, dBx, dBy, dR);
          const idx = (y * swW + x) * 4;
          if (dtD < 1.5) {
            const aa = clamp((1.5 - dtD) / 2.2, 0, 1),
              edge = clamp(1 + dtD / 32, 0, 1),
              e2 = edge * edge,
              eps = 1.5;
            const gx = sdRoundedBox(dlx + eps, ly, dBx, dBy, dR) - sdRoundedBox(dlx - eps, ly, dBx, dBy, dR);
            const gy = sdRoundedBox(dlx, ly + eps, dBx, dBy, dR) - sdRoundedBox(dlx, ly - eps, dBx, dBy, dR);
            const gl = Math.hypot(gx, gy) + 1e-6,
              nx = gx / gl,
              ny = gy / gl;
            // Proportionally scaled optical refraction & refined prism dispersion (crystal clear, zero ghost tearing)
            const bend = 3.5 + 15 * e2 * edge,
              mx = -dlx * 0.12 * (1 - e2),
              my = -ly * 0.12 * (1 - e2);
            const r = sampleBilinear(src, swW, swH, x - nx * bend * 1.15 + mx, y - ny * bend * 1.15 + my, 0);
            const g = sampleBilinear(src, swW, swH, x - nx * bend * 1.0 + mx, y - ny * bend * 1.0 + my, 1);
            const b = sampleBilinear(src, swW, swH, x - nx * bend * 0.85 + mx, y - ny * bend * 0.85 + my, 2);
            const fr = Math.pow(edge, 2.8);
            const spec =
              Math.pow(Math.max(0, -nx * 0.45 - ny * 0.89), 3.4) * fr * 185 +
              Math.pow(Math.max(0, nx * 0.35 + ny * 0.92), 2.8) * fr * 75;
            const tint = 10 + 22 * fr;
            dst[idx] = clamp(r * 1.06 + tint + spec + onAmt * 4, 0, 255);
            dst[idx + 1] = clamp(g * 1.08 + tint + spec + onAmt * 10, 0, 255);
            dst[idx + 2] = clamp(b * 1.12 + tint + spec + onAmt * 14, 0, 255);
            dst[idx + 3] = Math.round(aa * 255);
          } else {
            const aa = clamp((1.5 - dtT) / 2.2, 0, 1),
              edge = clamp(1 + dtT / 26, 0, 1),
              eps = 1.5;
            const gx = sdRoundedBox(lx + eps, ly, tBx, tBy, tr) - sdRoundedBox(lx - eps, ly, tBx, tBy, tr);
            const gy = sdRoundedBox(lx, ly + eps, tBx, tBy, tr) - sdRoundedBox(lx, ly - eps, tBx, tBy, tr);
            const gl = Math.hypot(gx, gy) + 1e-6,
              nx = gx / gl,
              ny = gy / gl,
              bend = 7 * edge * edge;
            const r = sampleBilinear(src, swW, swH, x - nx * bend * 1.08, y - ny * bend * 1.08, 0);
            const g = sampleBilinear(src, swW, swH, x - nx * bend, y - ny * bend, 1);
            const b = sampleBilinear(src, swW, swH, x - nx * bend * 0.92, y - ny * bend * 0.92, 2);
            const rim = Math.pow(edge, 3.0) * (Math.max(0, -ny * 0.8 - nx * 0.3) * 110 + 30);
            dst[idx] = clamp(r * 0.72 + 12 + rim + onAmt * 10, 0, 255);
            dst[idx + 1] = clamp(g * 0.76 + 16 + rim + onAmt * 22, 0, 255);
            dst[idx + 2] = clamp(b * 0.82 + 22 + rim + onAmt * 26, 0, 255);
            dst[idx + 3] = Math.round(aa * 255);
          }
        }
      }
      swOutCtx.putImageData(outImg, 0, 0);

      // Subtle caustic glow underneath droplet
      const caus = swCtx.createRadialGradient(knobX, cy + 44, 6, knobX, cy + 48, 96);
      caus.addColorStop(0, `rgba(190,232,234,${(0.26 + 0.18 * onAmt).toFixed(2)})`);
      caus.addColorStop(1, 'rgba(190,232,234,0)');
      swCtx.fillStyle = caus;
      swCtx.fillRect(cx - 170, cy - 10, 340, 140);

      swCtx.drawImage(swOut, 0, 0);

      // Post-refraction crystal glass layers (1. outer track specular rim, 2. inner crescent glint, 3. crisp droplet rim)
      drawRoundRect(swCtx, cx - tBx, cy - tBy, tw, th, tr);
      const rimGrad = swCtx.createLinearGradient(cx - tBx, cy - tBy, cx + tBx, cy + tBy);
      rimGrad.addColorStop(0, 'rgba(255,255,255,0.78)');
      rimGrad.addColorStop(0.32, 'rgba(190,232,234,0.34)');
      rimGrad.addColorStop(0.68, 'rgba(247,185,40,0.28)');
      rimGrad.addColorStop(1, 'rgba(255,255,255,0.62)');
      swCtx.strokeStyle = rimGrad;
      swCtx.lineWidth = 2;
      swCtx.stroke();

      swCtx.save();
      const gw = dBx * 2 - 18,
        gh = dBy * 0.78;
      drawRoundRect(swCtx, knobX - gw / 2, cy - dBy + 7, gw, gh, gh / 2);
      const topGlint = swCtx.createLinearGradient(0, cy - dBy + 7, 0, cy - dBy + 7 + gh);
      topGlint.addColorStop(0, 'rgba(255,255,255,0.48)');
      topGlint.addColorStop(1, 'rgba(255,255,255,0)');
      swCtx.fillStyle = topGlint;
      swCtx.fill();
      swCtx.restore();

      drawRoundRect(swCtx, knobX - dBx, cy - dBy, dBx * 2, dBy * 2, dR);
      swCtx.strokeStyle = 'rgba(255,255,255,0.82)';
      swCtx.lineWidth = 1.8;
      swCtx.stroke();
    } else if (swMat === 'jelly') {
      swCtx.fillStyle = '#16231f';
      swCtx.fillRect(0, 0, swW, swH);
      const speedStretch = Math.min(0.34, Math.abs(vel) * 0.065);
      const sx = 1 + speedStretch + swPressP * 0.22,
        sy = (1 / (1 + speedStretch * 0.78)) * (1 - swPressP * 0.12);
      const bubbleLag = -clamp(vel * 4.2, -22, 22);
      drawRoundRect(swCtx, cx - tw / 2, cy - th / 2, tw, th, tr);
      swCtx.fillStyle = '#101a18';
      swCtx.fill();
      swCtx.strokeStyle = 'rgba(246,239,220,0.22)';
      swCtx.lineWidth = 2;
      swCtx.stroke();
      swCtx.save();
      swCtx.translate(knobX, cy);
      swCtx.scale(sx, sy);
      const jg = swCtx.createRadialGradient(-14, -16, 6, 0, 0, 50);
      jg.addColorStop(0, onAmt > 0.5 ? '#bbf7d0' : '#fecdd3');
      jg.addColorStop(0.6, onAmt > 0.5 ? '#34d399' : '#fb7185');
      jg.addColorStop(1, onAmt > 0.5 ? '#059669' : '#e11d48');
      swCtx.beginPath();
      swCtx.arc(0, 0, 46, 0, Math.PI * 2);
      swCtx.fillStyle = jg;
      swCtx.fill();
      swCtx.beginPath();
      swCtx.arc(bubbleLag * 0.45 - 12, -14, 11, 0, Math.PI * 2);
      swCtx.fillStyle = 'rgba(255,255,255,0.58)';
      swCtx.fill();
      swCtx.beginPath();
      swCtx.arc(bubbleLag * 0.7 + 14, 12, 6, 0, Math.PI * 2);
      swCtx.fillStyle = 'rgba(255,255,255,0.34)';
      swCtx.fill();
      swCtx.restore();
    } else if (swMat === 'metal') {
      swCtx.fillStyle = '#202127';
      swCtx.fillRect(0, 0, swW, swH);
      drawRoundRect(swCtx, cx - 148, cy - 66, 296, 132, 18);
      const mg = swCtx.createLinearGradient(cx - 148, cy - 66, cx + 148, cy + 66);
      mg.addColorStop(0, '#55585e');
      mg.addColorStop(0.5, '#292c32');
      mg.addColorStop(1, '#464950');
      swCtx.fillStyle = mg;
      swCtx.fill();
      swCtx.strokeStyle = 'rgba(246,239,220,0.25)';
      swCtx.lineWidth = 2;
      swCtx.stroke();
      drawRoundRect(swCtx, cx - 86, cy - 18, 172, 36, 18);
      swCtx.fillStyle = '#050403';
      swCtx.fill();
      const ang = lerp(-0.62, 0.62, clamp(pos, -0.15, 1.15)) + swPressP * (swState ? -1 : 1) * 0.08;
      swCtx.save();
      swCtx.translate(cx, cy);
      swCtx.rotate(ang);
      const lg = swCtx.createLinearGradient(-16, -60, 16, 0);
      lg.addColorStop(0, '#f6efdc');
      lg.addColorStop(0.5, '#9ca3af');
      lg.addColorStop(1, '#374151');
      drawRoundRect(swCtx, -14, -68, 28, 74, 14);
      swCtx.fillStyle = lg;
      swCtx.fill();
      swCtx.restore();
      swCtx.beginPath();
      swCtx.arc(cx + 112, cy, 8, 0, Math.PI * 2);
      swCtx.fillStyle = onAmt > 0.5 ? '#ff6a4d' : '#3a2520';
      swCtx.fill();
      if (onAmt > 0.5) {
        swCtx.shadowColor = '#ff6a4d';
        swCtx.shadowBlur = 16;
        swCtx.fill();
        swCtx.shadowBlur = 0;
      }
    } else {
      pxCtx.fillStyle = '#11122a';
      pxCtx.fillRect(0, 0, 140, 78);
      const qPos = Math.round(clamp(pos, 0, 1) * 8) / 8;
      pxCtx.fillStyle = '#24184f';
      pxCtx.fillRect(28, 22, 84, 34);
      pxCtx.strokeStyle = '#f6efdc';
      pxCtx.lineWidth = 2;
      pxCtx.strokeRect(28, 22, 84, 34);
      const px = Math.round(33 + qPos * 46);
      pxCtx.fillStyle = onAmt > 0.5 ? '#aeff57' : '#a79d86';
      pxCtx.fillRect(px, 27, 28, 24);
      pxCtx.fillStyle = '#11122a';
      pxCtx.fillRect(px + 10, 35, 8, 8);
      swCtx.imageSmoothingEnabled = false;
      swCtx.drawImage(pxCv, 0, 0, swW, swH);
      swCtx.imageSmoothingEnabled = true;
      swCtx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < swH; y += 4) swCtx.fillRect(0, y, swW, 1);
    }

    swCtx.fillStyle = 'rgba(255,255,255,0.87)';
    swCtx.font = '500 14px "Geist Mono",monospace';
    swCtx.textAlign = 'left';
    swCtx.fillText(` ${swState ? 'ON' : 'OFF'}   /   k ${(st * stiffMult).toFixed(0)}`, 19, 31);

    const recent = swEvents.length && t - swEvents[swEvents.length - 1].snap < 1.36;
    if (!RM && (recent || swPressP !== (swPressing ? 1 : 0))) swRaf = requestAnimationFrame(frameSwitch);
  }
  function toggleSwitch() {
    const t = (performance.now() - swStart) / 1000;
    swState = swState ? 0 : 1;
    swEvents.push({ snap: t, to: swState });
    swCv.setAttribute('aria-checked', String(!!swState));
    SFX.play(swMat);
    kickSwitch();
  }

  function kickSwitch() {
    if (!swRaf && swVis) swRaf = requestAnimationFrame(frameSwitch);
  }
  new IntersectionObserver(([entry]) => {
    swVis = entry.isIntersecting;
    if (swVis) kickSwitch();
  }).observe(swCv);
  swCv.addEventListener('pointerdown', (e) => {
    if (e.isPrimary && e.button === 0) {
      swPressing = true;
      kickSwitch();
    }
  });
  function cancelPress() {
    swPressing = false;
    kickSwitch();
  }
  for (const ev of ['pointercancel', 'pointerleave', 'blur']) swCv.addEventListener(ev, cancelPress);
  swCv.addEventListener('click', () => {
    swPressing = false;
    toggleSwitch();
  });
  swCv.addEventListener('keydown', (e) => {
    if (['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      if (!e.repeat) {
        swPressing = true;
        kickSwitch();
      }
    }
  });
  swCv.addEventListener('keyup', (e) => {
    if (['Enter', ' '].includes(e.key) && swPressing) {
      swPressing = false;
      toggleSwitch();
    }
  });
  $$('#matBar button').forEach((b) =>
    b.addEventListener('click', () => {
      swMat = b.dataset.mat;
      $$('#matBar button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      SFX.play(swMat);
      kickSwitch();
    })
  );
  document.fonts.ready.then(kickSwitch);

  // A five-card deck. Move the unoccluded card to the back halfway through the arc.
  const swapStage = $('#swapStage');
  const deck = ['darkroom-filmstrip', 'liquid-glass-ios27', 'maison-noir', 'riso-overprint', 'klein-monolith'].map(
    (id) => Worlds.find((item) => item.id === id)
  );
  const cards = deck.map((item) => {
    const el = document.createElement('div');
    el.className = 'swap-card';
    const img = new Image();
    img.width = 640;
    img.height = 400;
    img.loading = 'lazy';
    img.draggable = false;
    img.alt = '';
    img.src = 'assets/shots/sm/' + item.id + '.webp';
    el.append(img);
    swapStage.append(el);
    return el;
  });
  const order = [0, 1, 2, 3, 4];
  let progress = 0,
    queued = 0,
    inFlight = false,
    prev = 0,
    swapFrame = 0,
    unit = 1;
  function paintSwap() {
    const height = cards[0].offsetHeight;
    if (!height) return;
    const width = cards[0].offsetWidth;
    unit = width / 310;
    const ease = (u) => u * u * u * (10 + u * (-15 + 6 * u));
    const xAt = (depth) => (depth * 20 - 34) * unit;
    const yAt = (depth) => (26 - depth * 16) * unit;
    order.forEach((idx, rank) => {
      const el = cards[idx];
      let depth = inFlight && rank > 0 ? rank - ease(progress) : rank;
      let x = xAt(depth),
        y = yAt(depth),
        z = 600 - rank * 70;
      let turn = 0,
        angle = 0;
      if (inFlight && rank === 0) {
        const u = progress,
          phase = ease(u),
          lift = 4 * phase * (1 - phase);
        depth = lerp(0, 4, phase);
        x = xAt(depth) - width * 0.96 * lift;
        y = yAt(depth) + height * 0.18 * lift;
        turn = -11 * lift;
        angle = 27 * lift;
        z = u < 0.47 ? 710 : 80;
      }
      const scale = 1 - depth * 0.047;
      el.style.zIndex = String(z);
      el.style.transform =
        'translate3d(calc(-50% + ' +
        x +
        'px),calc(-50% + ' +
        y +
        'px),0) rotateZ(' +
        turn +
        'deg) rotateY(' +
        angle +
        'deg) scale(' +
        scale +
        ')';
    });
  }
  function updateSwapInfo() {
    const item = deck[order[0]];
    $('#swapInfo').textContent = '0' + (order[0] + 1) + ' / 05 · ' + t(item.name, item.en);
  }
  function stepSwap(now) {
    swapFrame = 0;
    progress += clamp((now - prev) * 0.001, 0, 0.055) * (queued ? 2.4 : 1.68);
    prev = now;
    if (progress >= 1 || RM || document.hidden || active !== 'motion') {
      order.push(order.shift());
      progress = 0;
      updateSwapInfo();
      if (queued) queued--;
      else inFlight = false;
    }
    paintSwap();
    if (inFlight) swapFrame = requestAnimationFrame(stepSwap);
  }
  function triggerSwap() {
    SFX.play('swap');
    if (RM) {
      order.push(order.shift());
      paintSwap();
      updateSwapInfo();
      return;
    }
    if (inFlight) {
      queued = Math.min(4, queued + 1);
      return;
    }
    inFlight = true;
    progress = 0;
    prev = performance.now();
    swapFrame = requestAnimationFrame(stepSwap);
  }
  swapStage.addEventListener('click', triggerSwap);
  $('#swapNext').addEventListener('click', triggerSwap);
  swapStage.addEventListener('keydown', (e) => {
    if (['Enter', ' ', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      triggerSwap();
    }
  });
  new ResizeObserver(paintSwap).observe(swapStage);
  updateSwapInfo();
  paintSwap();

  // No copy on a short tap. The interaction can also be completed with Enter or Space.
  const charge = $('#chargeBtn'),
    fill = $('#chargeFill'),
    label = $('#chargeLbl'),
    chargeFeedback = $('.charge-status');
  let holding = false,
    done = false,
    level = 0,
    chargeFrame = 0,
    chargeStart = 0,
    resetTimer = 0;
  function chargeLabel() {
    label.textContent = done
      ? t('已复制', 'Copied')
      : holding
        ? Math.floor(level * 100) + '%'
        : t('按住 0.8 秒', 'Hold for 0.8s');
    charge.classList.toggle('done', done);
    charge.classList.toggle('holding', holding);
  }
  function resetCharge() {
    clearTimeout(resetTimer);
    cancelAnimationFrame(chargeFrame);
    done = holding = false;
    level = 0;
    fill.style.transform = 'scaleX(0)';
    chargeLabel();
  }
  function releaseCharge() {
    if (!holding) return;
    holding = false;
    cancelAnimationFrame(chargeFrame);
    level = 0;
    chargeLabel();
    fill.style.transform = 'scaleX(0)';
    chargeFeedback.textContent = t('已取消', 'Cancelled');
  }
  function chargeStep(now) {
    if (!holding) return;
    level = clamp((now - chargeStart) / 800, 0, 1);
    fill.style.transform = 'scaleX(' + level + ')';
    chargeLabel();
    if (level < 1) {
      chargeFrame = requestAnimationFrame(chargeStep);
      return;
    }
    holding = false;
    done = true;
    chargeLabel();
    copy().then((ok) => {
      if (!ok) {
        resetCharge();
        return;
      }
      chargeFeedback.textContent = t('安装命令已复制', 'Install command copied');
      resetTimer = setTimeout(resetCharge, 1620);
    });
  }
  function startCharge() {
    if (holding || done) return;
    holding = true;
    chargeFeedback.textContent = '';
    chargeStart = performance.now();
    chargeLabel();
    SFX.play('tick');
    chargeFrame = requestAnimationFrame(chargeStep);
  }
  charge.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    charge.setPointerCapture(e.pointerId);
    startCharge();
  });
  charge.addEventListener('pointermove', (e) => {
    if (!holding || !charge.hasPointerCapture(e.pointerId)) return;
    const r = charge.getBoundingClientRect();
    if (e.clientX < r.left - 12 || e.clientX > r.right + 12 || e.clientY < r.top - 12 || e.clientY > r.bottom + 12)
      releaseCharge();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'])
    charge.addEventListener(name, releaseCharge);
  charge.addEventListener('contextmenu', (e) => e.preventDefault());
  charge.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) startCharge();
    }
  });
  charge.addEventListener('keyup', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      releaseCharge();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseCharge();
    else kickSwitch();
  });
  document.addEventListener('studio:route', releaseCharge);
  chargeLabel();

  /* A machined 42-division dial. Numeric feedback controls the spring and the audio engine. */
  const dial = $('#dialCanvas'),
    dctx = dial.getContext('2d');
  let normalized = 0.4,
    shown = 0.4,
    velocity = 0,
    grab = null,
    dialFrame = 0,
    lastTick = 17;
  function paintDial() {
    const tau = Math.PI * 2,
      range = tau * 0.76,
      start = tau * 0.37,
      divisions = 42;
    const c = dctx;
    c.clearRect(0, 0, dial.width, dial.height);
    c.save();
    c.translate(148, 148);
    c.lineCap = 'round';
    for (let i = 0; i <= divisions; i++) {
      const a = start + (range * i) / divisions,
        ca = Math.cos(a),
        sa = Math.sin(a);
      const r = i % 7 === 0 ? 128 : 121;
      c.strokeStyle = i <= Math.round(shown * divisions) ? '#ff6119' : '#c5c4c9';
      c.lineWidth = i % 7 === 0 ? 4.7 : 3.3;
      c.beginPath();
      c.moveTo(ca * 107, sa * 107);
      c.lineTo(r * ca, r * sa);
      c.stroke();
    }
    function circle(r, color) {
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.fillStyle = color;
      c.fill();
    }
    c.shadowColor = '#27273245';
    c.shadowBlur = 17;
    c.shadowOffsetY = 11;
    circle(89, '#aeacb0');
    c.shadowColor = 'transparent';
    const rim = c.createLinearGradient(-53, -90, 64, 88);
    ['#48484e', '#fefefe', '#e6e6e7', '#9c9da3', '#4a4a50', '#b8b7b8'].forEach((col, i) =>
      rim.addColorStop(i / 5, col)
    );
    circle(89, rim);
    const brush = c.createConicGradient
      ? c.createConicGradient(0.3, 0, 0)
      : c.createLinearGradient(-70, -70, 70, 70);
    [
      '#c7c7c9',
      '#aaa9ad',
      '#fefefe',
      '#e9e9ec',
      '#b9b9bc',
      '#e1e1e4',
      '#ffffff',
      '#b4b4b7',
      '#d2d2d5',
      '#c7c7c9',
    ].forEach((color, i) => brush.addColorStop(i / 9, color));
    circle(82, brush);
    c.lineWidth = 0.7;
    for (let j = 1; j <= 48; j++) {
      c.beginPath();
      c.arc(0, 0, j * 1.7, 0, tau);
      c.strokeStyle = j % 2 === 0 ? '#f7f7ff50' : '#88888c2c';
      c.stroke();
    }
    c.rotate(start + range * shown);
    c.lineWidth = 7;
    c.strokeStyle = '#343439';
    c.beginPath();
    c.moveTo(56, 0);
    c.lineTo(75, 0);
    c.stroke();
    c.restore();
  }
  function tune() {
    dialFrame = 0;
    velocity = (velocity + 0.175 * (normalized - shown)) * 0.72;
    shown += velocity;
    if (RM || Math.abs(normalized - shown) + Math.abs(velocity) < 0.00065) {
      velocity = 0;
      shown = normalized;
    } else dialFrame = requestAnimationFrame(tune);
    paintDial();
    stiffMult = +(clamp(shown, 0, 1) + 0.6).toFixed(2);
    SFX.stiffness = stiffMult;
    $('#dialVal').textContent = stiffMult.toFixed(2) + '×';
    dial.setAttribute('aria-valuenow', String(stiffMult));
    dial.setAttribute('aria-valuetext', stiffMult.toFixed(2) + '×');
    kickSwitch();
  }
  function dialTo(n) {
    normalized = clamp(n, 0, 1);
    const tick = Math.round(normalized * 42);
    if (lastTick !== tick) {
      SFX.play('tick');
      lastTick = tick;
    }
    if (!dialFrame) dialFrame = requestAnimationFrame(tune);
  }
  dial.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    dial.setPointerCapture(e.pointerId);
    grab = { x: e.clientX, value: normalized, id: e.pointerId };
  });
  dial.addEventListener('pointermove', (e) => {
    if (grab && grab.id === e.pointerId) dialTo(grab.value + (e.clientX - grab.x) / 155);
  });
  dial.addEventListener('lostpointercapture', () => {
    grab = null;
  });
  dial.addEventListener('keydown', (e) => {
    const changes = {
      ArrowUp: 0.025,
      ArrowRight: 0.025,
      ArrowLeft: -0.025,
      ArrowDown: -0.025,
      Home: -1,
      End: 1,
      PageUp: 0.1,
      PageDown: -0.1,
    };
    if (Object.hasOwn(changes, e.key)) {
      e.preventDefault();
      dialTo(normalized + changes[e.key]);
    }
  });
  $('#dialReset').addEventListener('click', () => dialTo(0.4));
  reduce.addEventListener('change', () => {
    RM = reduce.matches;
    swEvents = [];
    swBase = swState;
    kickSwitch();
    dialTo(normalized);
  });
  paintDial();
})();

/* Local foley studio. Synthesize each sample once, then display its actual amplitude envelope. */
(() => {
  'use strict';
  const { $, $$, t, clamp, reduce, toast } = Studio;
  const tracks = $$('.sw[data-snd]'),
    AC = window.AudioContext || window.webkitAudioContext;
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const clips = new Map(),
    peaks = new Map();
  let realtime = null,
    current = null,
    previewFrame = 0,
    token = 0;
  function render(c, kind, start) {
    const bus = c.createGain(),
      comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    bus.gain.value = 0.55;
    bus.connect(comp);
    comp.connect(c.destination);
    const noiseBuf = (len) => {
      const b = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate),
        d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return b;
    };
    function osc(type, f, t0, dur, peak, out = bus, att = 0.005) {
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + att);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(out);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
      return o;
    }
    function burst(t0, dur, freq, q, peak, type = 'bandpass') {
      const s = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = c.createGain();
      s.buffer = noiseBuf(dur + 0.02);
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f);
      f.connect(g);
      g.connect(bus);
      s.start(t0);
      s.stop(t0 + dur + 0.02);
    }
    const SND = {
      neon(t) {
        const hum = c.createGain();
        hum.gain.setValueAtTime(0.0001, t);
        hum.gain.linearRampToValueAtTime(0.09, t + 0.25);
        hum.gain.setValueAtTime(0.09, t + 1.6);
        hum.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 520;
        lp.connect(hum);
        hum.connect(bus);
        [100, 200, 300].forEach((f, k) => {
          const o = c.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          const g = c.createGain();
          g.gain.value = [0.6, 0.25, 0.12][k];
          o.connect(g);
          g.connect(lp);
          o.start(t);
          o.stop(t + 2.2);
        });
        [0.18, 0.5, 0.74, 1.02, 1.3].forEach((d, k) => {
          for (let j = 0; j < 3; j++) burst(t + d + j * 0.028, 0.02, 3800 + k * 300, 3, 0.16);
          osc('sine', 1900 + k * 120, t + d + 0.08, 0.18, 0.05);
        });
        return 2200;
      },
      deco(t) {
        const vib = c.createGain();
        vib.connect(bus);
        const lfo = c.createOscillator(),
          lg = c.createGain();
        lfo.frequency.value = 5.6;
        lg.gain.value = 0.35;
        lfo.connect(lg);
        lg.connect(vib.gain);
        vib.gain.value = 0.65;
        lfo.start(t);
        lfo.stop(t + 3);
        [311.13, 392, 466.16, 587.33, 698.46, 932.33].forEach((f, k) => {
          const t0 = t + k * 0.13;
          osc('sine', f, t0, 1.6, 0.16, vib, 0.003);
          osc('sine', f * 4, t0, 0.25, 0.03, vib, 0.002);
          osc('sine', f * 2.76, t0, 0.4, 0.02, vib, 0.002);
        });
        return 2600;
      },
      swiss(t) {
        const click = (t0, p) => {
          burst(t0, 0.012, 5200 * p, 1.4, 0.3, 'highpass');
          osc('triangle', 2400 * p, t0, 0.035, 0.14);
          osc('square', 180 * p, t0 + 0.004, 0.05, 0.05);
        };
        click(t, 1);
        click(t + 0.11, 0.82);
        for (let k = 0; k < 7; k++) {
          const t0 = t + 0.45 + k * 0.085;
          burst(t0, 0.018, 2600, 2.2, 0.17);
          osc('sine', 900 - k * 40, t0, 0.03, 0.05);
        }
        osc('sine', 660, t + 1.1, 0.3, 0.07);
        return 1500;
      },
      silk(t) {
        const s = c.createBufferSource(),
          f = c.createBiquadFilter(),
          g = c.createGain();
        s.buffer = noiseBuf(2.4);
        f.type = 'bandpass';
        f.Q.value = 1.6;
        f.frequency.setValueAtTime(380, t);
        f.frequency.exponentialRampToValueAtTime(1400, t + 1.1);
        f.frequency.exponentialRampToValueAtTime(500, t + 2.2);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.22, t + 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
        s.connect(f);
        f.connect(g);
        g.connect(bus);
        s.start(t);
        s.stop(t + 2.4);
        [523.25, 587.33, 659.25, 783.99, 880].forEach((fq, k) => {
          const t0 = t + 0.3 + k * 0.27;
          osc('sine', fq, t0, 1.4, 0.12, bus, 0.002);
          osc('sine', fq * 2.76, t0, 0.5, 0.035, bus, 0.002);
          osc('sine', fq * 5.4, t0, 0.2, 0.015, bus, 0.001);
        });
        return 2600;
      },
    };

    const ms = SND[kind](start);
    return { ms, bus };
  }

  const lengths = { neon: 2.2, deco: 2.6, swiss: 1.5, silk: 2.8 };
  function waveform(track, position = 0) {
    const canvas = $('canvas', track);
    const g = canvas.getContext('2d');
    const values = peaks.get(track);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.lineWidth = 3.6;
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const h = values ? Math.max(1.5, values[i] * 29) : 1.5;
      g.strokeStyle = i / 46 < position ? '#f36120' : '#9d9da3';
      g.beginPath();
      g.moveTo(i * 7 + 2, 34 - h);
      g.lineTo(i * 7 + 2, 34 + h);
      g.stroke();
    }
  }
  function generate(track) {
    if (clips.has(track)) return clips.get(track);
    const kind = track.dataset.snd;
    const prep = (async () => {
      if (!Offline) return null;
      const sr = 44100,
        context = new Offline(1, Math.round(sr * lengths[kind]), sr);
      render(context, kind, 0);
      const buffer = await context.startRendering();
      const data = buffer.getChannelData(0),
        bands = new Float32Array(46);
      const size = Math.ceil(data.length / bands.length);
      for (let i = 0; i < data.length; i++) {
        const index = Math.floor(i / size);
        bands[index] = Math.max(bands[index], Math.abs(data[i]));
      }
      const max = Math.max(...bands, 0.0001);
      peaks.set(
        track,
        bands.map((x) => Math.sqrt(x / max))
      );
      waveform(track);
      return buffer;
    })().catch(() => null);
    clips.set(track, prep);
    return prep;
  }
  function setLabel(track, on) {
    const button = $('.play', track),
      name = $('h3', track).textContent;
    button.setAttribute('aria-pressed', String(on));
    button.title = (on ? t('停止播放', 'Stop ') : t('试听', 'Play ')) + name;
    button.setAttribute('aria-label', button.title);
    button.classList.toggle('on', on);
  }
  function stop() {
    token++;
    cancelAnimationFrame(previewFrame);
    if (!current) return;
    const { track, src, bus } = current;
    current = null;
    try {
      src?.stop();
    } catch {}
    if (bus) bus.disconnect();
    setLabel(track, false);
    waveform(track);
  }
  function showPlayhead() {
    if (!current) return;
    if (document.hidden || $('#sounds').hidden || Studio.pageName() !== 'home') {
      stop();
      return;
    }
    const { start, length, track } = current;
    const fraction = clamp((realtime.currentTime - start) / length, 0, 1);
    waveform(track, reduce.matches ? 1 : fraction);
    if (fraction >= 1) stop();
    else previewFrame = requestAnimationFrame(showPlayhead);
  }
  async function play(track) {
    const cancel = current?.track === track;
    stop();
    if (cancel) return;
    const id = token;
    try {
      if (!realtime) realtime = new AC();
      if (realtime.state !== 'running') await realtime.resume();
      const buffer = await generate(track);
      if (id !== token || document.hidden || $('#sounds').hidden || Studio.pageName() !== 'home') return;
      const start = realtime.currentTime + 0.012;
      let src = null,
        bus = null;
      if (buffer) {
        src = realtime.createBufferSource();
        src.buffer = buffer;
        src.connect(realtime.destination);
        src.start(start);
      } else {
        bus = render(realtime, track.dataset.snd, start).bus;
      }
      current = { track, src, bus, start, length: lengths[track.dataset.snd] };
      setLabel(track, true);
      showPlayhead();
    } catch {
      toast(t('此浏览器暂时无法播放合成声音。', 'Audio playback is unavailable in this browser.'));
    }
  }
  for (const track of tracks) {
    $('.track-art', track).addEventListener('click', () => {
      stop();
      Studio.openWorld(Worlds.findIndex((w) => w.id === track.dataset.world));
    });
    $('.play', track).addEventListener('click', () => play(track));
    waveform(track);
  }
  document.addEventListener('studio:lab', (e) => {
    if (e.detail === 'sounds') tracks.forEach(generate);
    else stop();
  });
  document.addEventListener('studio:language', () =>
    tracks.forEach((track) => setLabel(track, current?.track === track))
  );
  document.addEventListener('studio:route', (e) => {
    if (e.detail.id !== 'sounds') stop();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
})();
