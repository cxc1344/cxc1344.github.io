/* Bix · gesture control, switchable finishes and adaptive rendering. */
(() => {
  'use strict';
  const { $, $$, t, reduce, clamp, SFX } = Studio;
  const slot = $('.bix-slot'),
    figure = $('#bix'),
    view = $('.bix-view');
  const canvas = $('#bee'),
    placeholder = $('#bix-fallback');
  const percent = $('#bix-percent'),
    slider = $('#bix-travel'),
    status = $('#bix-status');
  const turn = $('#bix-turn'),
    scan = $('#bix-scan'),
    pulse = $('#bix-pulse');
  const viewer = $('#viewer'),
    expand = $('#bix-expand');
  const paint = $('#bix-paint'),
    colors = $('#paints');
  const palettes = {
    orange: [[1, 0.405, 0.009], 0, 'none'],
    silver: [[0.858, 0.904, 0.972], 0.66, 'grayscale(1) brightness(1.17)'],
    iris: [[0.425, 0.371, 1], 0.05, 'hue-rotate(226deg)'],
    mint: [[0.166, 0.861, 0.682], 0.08, 'hue-rotate(119deg)'],
  };
  const tau = Math.PI * 2;
  const state = {
    turn: 0,
    lift: 0,
    open: 0,
    wire: false,
    gaze: [0, 0],
    finish: palettes.orange[0].slice(),
    component: null,
    magnify: 0,
    blink: 0,
    flutter: 0,
    metal: 0,
  };
  const aim = { magnify: 0, turn: 0, lift: 0, open: 0, gaze: [0, 0] };
  let finish = 'orange',
    spin = false,
    velocity = 0,
    drag = null;
  let width = 0,
    height = 0,
    mesh = null,
    draw = null,
    software = false;
  let task = null,
    frame = 0,
    last = 0,
    flutterAt = -1e6,
    blinkAt = -1e6,
    blinkTimer = 0;
  let visible = false,
    active = false,
    hasPlayed = false,
    changed = true,
    settling = 0;

  const inspect = $('#bix-inspect'),
    selector = $('#bix-select'),
    strip = $('#bix-parts');
  const readout = $('#bix-part-label'),
    note = $('#bix-hint');
  const parts = [
    ['头部外壳', 'Head casing'],
    ['像素面罩', 'Pixel visor'],
    ['左侧徽章', 'Left badge'],
    ['左触角', 'Left antenna'],
    ['右侧徽章', 'Right badge'],
    ['右触角', 'Right antenna'],
    ['蜂巢核心', 'Hive core'],
    ['连接环', 'Collar'],
    ['前段环带', 'Front band'],
    ['后段环带', 'Rear band'],
    ['尾部外壳', 'Tail casing'],
    ['尾尖', 'Tail tip'],
    ['左前足', 'Left front leg'],
    ['左中足', 'Left middle leg'],
    ['左后足', 'Left rear leg'],
    ['左光学翼', 'Left wings'],
    ['右前足', 'Right front leg'],
    ['右中足', 'Right middle leg'],
    ['右后足', 'Right rear leg'],
    ['右光学翼', 'Right wings'],
  ];
  const serial = (i) => String(i + 1).padStart(2, '0');
  let currentPart = 0,
    returnPose = null;
  function partLabels() {
    selector.replaceChildren();
    parts.forEach((names, i) => {
      const option = document.createElement('option');
      option.value = String(i);
      option.textContent = serial(i) + '   ' + t(...names);
      selector.append(option);
    });
    selector.value = String(currentPart);
  }
  function showPart(id, fromTap = false) {
    if (!viewer.open || !mesh || !draw) return;
    const list = BixStudio.measure(mesh);
    const n = (id + list.length) % list.length;
    if (returnPose && n === currentPart) return;
    const previous = currentPart;
    const switching = !!returnPose;
    if (!returnPose) returnPose = { turn: state.turn, lift: state.lift };
    spin = false;
    velocity = 0;
    hasPlayed = true;
    currentPart = n;
    state.component = list[n];
    aim.magnify = 1;
    aim.gaze = [0, 0];
    if (!fromTap) {
      const angle = n === 2 ? -1.87 : n === 4 ? 0.39 : n === 19 ? -0.62 : n === 15 ? -0.28 : 0;
      aim.turn = angle + Math.round((state.turn - angle) / tau) * tau;
      aim.lift = 0;
    }
    if (switching && !reduce.matches) {
      const dir = (n - previous + list.length) % list.length > list.length / 2 ? -1 : 1;
      canvas.getAnimations().forEach((a) => a.cancel());
      canvas.animate(
        [
          { transform: 'translateX(' + dir * 5 + '%) scale(.88)', opacity: 0.38 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 360, easing: 'cubic-bezier(.19,.8,.28,1)' }
      );
    }
    selector.value = String(n);
    const faces = list[n].length / 3;
    const name = t(...parts[n]),
      label = faces.toLocaleString('en-US') + t(' 个三角面', ' triangles');
    $('#bix-part-id').textContent = serial(n) + ' / ' + list.length;
    readout.textContent = name;
    $('#bix-part-count').textContent = label;
    status.textContent = name + ' · ' + label;
    view.dataset.part = list[n].name;
    labels();
    SFX.play('tick');
    request();
  }
  function leavePart(instant = false) {
    if (!returnPose) return;
    const hadFocus = strip.contains(document.activeElement);
    const { turn, lift } = returnPose;
    spin = false;
    velocity = 0;
    returnPose = null;
    aim.turn = turn + Math.round((state.turn - turn) / tau) * tau;
    aim.lift = lift;
    aim.magnify = 0;
    if (instant) {
      state.turn = aim.turn;
      state.lift = lift;
      state.magnify = 0;
      state.component = null;
    }
    canvas.getAnimations().forEach((a) => a.cancel());
    delete view.dataset.part;
    status.textContent = t('已返回整机视图', 'Back to the whole model');
    labels();
    if (hadFocus && viewer.open) inspect.focus({ preventScroll: true });
    request();
  }
  function tap(e) {
    if (returnPose) {
      leavePart();
      return;
    }
    if (viewer.open && mesh && draw && state.open > 0.95 && aim.open > 0.95 && !state.component) {
      const r = canvas.getBoundingClientRect();
      const id = BixStudio.pick(mesh, state, r.width, r.height, e.clientX - r.left, e.clientY - r.top);
      if (id >= 0) {
        showPart(id, true);
        return;
      }
    }
    assemble();
  }
  inspect.addEventListener('click', () => (returnPose ? leavePart() : showPart(currentPart)));
  $('#bix-prev').addEventListener('click', () => showPart(currentPart - 1));
  $('#bix-next').addEventListener('click', () => showPart(currentPart + 1));
  selector.addEventListener('change', () => showPart(+selector.value));
  viewer.addEventListener('keydown', (e) => {
    if (e.target === selector || !returnPose || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      showPart(currentPart + (e.key === 'PageUp' ? -1 : 1));
    }
  });
  viewer.addEventListener('cancel', (e) => {
    if (returnPose) {
      e.preventDefault();
      leavePart();
    }
  });
  partLabels();

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = resolve;
      el.onerror = reject;
      document.head.append(el);
    });
  }
  function install() {
    if (!task)
      task = (async () => {
        await loadScript('assets/bix/bix.js');
        mesh = await BixStudio.decode(window.BixMesh);
        if (!mesh) {
          figure.dataset.renderer = 'poster';
          return;
        }
        try {
          draw = BixStudio.renderer(canvas, mesh);
        } catch {}
        if (!draw) {
          // Keep rotation, wire view and disassembly available without WebGL.
          await loadScript('js/raster.js');
          software = true;
          draw = BixStudio.raster(canvas, mesh);
        }
        if (!draw) throw new Error('Canvas not available');
        figure.dataset.renderer = software ? 'cpu' : 'webgl';
        inspect.hidden = false;
        labels();
        request();
        scheduleBlink();
      })().catch(() => {
        figure.dataset.renderer = 'poster';
        request();
      });
  }

  function scheduleBlink() {
    clearTimeout(blinkTimer);
    if (!active || !draw || software || reduce.matches) return;
    blinkTimer = setTimeout(
      () => {
        if (!drag && !spin && !state.wire && aim.open === 0) {
          blinkAt = performance.now();
          request();
        }
        scheduleBlink();
      },
      4300 + Math.random() * 4900
    );
  }
  function request() {
    changed = true;
    if (active && !frame) frame = requestAnimationFrame(animate);
  }
  function updateVisibility() {
    const enabled = (viewer.open || visible) && !document.hidden && !$('dialog[open]:not(#viewer)');
    if (active === enabled) return;
    active = enabled;
    figure.classList.toggle('frozen', !active);
    if (active) {
      install();
      last = 0;
      request();
      scheduleBlink();
    } else {
      clearTimeout(blinkTimer);
      cancelAnimationFrame(frame);
      frame = 0;
      velocity = 0;
    }
  }
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      updateVisibility();
    },
    { rootMargin: '45px' }
  ).observe(view);
  new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    request();
  }).observe(view);
  document.addEventListener('visibilitychange', updateVisibility);
  const dialogs = new MutationObserver(updateVisibility);
  $$('dialog').forEach((d) => dialogs.observe(d, { attributes: true, attributeFilter: ['open'] }));
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    view.classList.remove('is-drawn');
    draw = null;
    leavePart(true);
    inspect.hidden = true;
    request();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      draw = BixStudio.renderer(canvas, mesh);
    } catch {}
    inspect.hidden = !draw;
    request();
  });

  function poster() {
    const key = state.wire ? (state.open > 0.48 ? 'wire-split' : 'wire') : state.open > 0.48 ? 'split' : 'poster';
    const src = 'assets/bix/' + key + '.webp';
    if (placeholder.getAttribute('src') !== src) placeholder.src = src;
    placeholder.style.filter = state.wire ? 'none' : palettes[finish][2];
    placeholder.style.transform = 'scaleX(' + (Math.cos(state.turn) < 0 ? -1 : 1) + ')';
    view.classList.remove('is-drawn');
  }
  function animate(now) {
    frame = 0;
    if (!active || !width || !height) return;
    const dt = clamp((now - last || 16) / 1000, 0.001, 0.075);
    last = now;
    let more = false;
    const rm = reduce.matches;
    function toward(n, to, k, epsilon = 0.0007) {
      if (rm || Math.abs(n - to) < epsilon) return to;
      more = true;
      return n + (to - n) * (1 - Math.exp(-k * dt));
    }
    if (spin && !rm) {
      aim.turn += dt * 0.84;
      more = true;
    } else if (Math.abs(velocity) > 0.004 && !rm && !drag) {
      aim.turn += dt * velocity;
      velocity *= Math.exp(-5.9 * dt);
      more = true;
    } else if (!drag) velocity = 0;
    state.turn = drag || spin ? aim.turn : toward(state.turn, aim.turn, 18);
    state.lift = drag ? aim.lift : toward(state.lift, aim.lift, 15);
    state.open = toward(state.open, aim.open, 8.9, 0.0018);
    state.magnify = toward(state.magnify, aim.magnify, 8.4, 0.002);
    if (state.magnify === 0 && aim.magnify === 0) state.component = null;
    for (let i = 0; i < 2; i++) state.gaze[i] = toward(state.gaze[i], aim.gaze[i], 12, 0.0015);
    const [tone, metal] = palettes[finish];
    for (let i = 0; i < 3; i++) state.finish[i] = toward(state.finish[i], tone[i], 14, 0.002);
    state.metal = toward(state.metal, metal, 14);
    const wb = (now - blinkAt) / 181;
    state.blink = !rm && wb >= 0 && wb < 1 ? Math.sin(wb * Math.PI) : 0;
    const angle = (now - flutterAt) * 0.001;
    state.flutter =
      !state.component && angle >= 0 && angle < 0.68 && !rm
        ? Math.sin(31 * angle) * 0.164 * Math.exp(-4.3 * angle)
        : 0;
    if (wb < 1 || angle < 0.68) more = !rm;
    const turned = Math.abs(Math.sin(state.turn * 0.5)) > 0.12 || Math.abs(state.lift) > 0.13;
    figure.classList.toggle('turned', turned);
    figure.classList.toggle('annotate', !turned && state.open > 0.9 && !spin && !drag);
    const moving = more || !!drag;
    const degrees = ((Math.round((-state.turn / tau) * 360) % 360) + 360) % 360;
    if (canvas.getAttribute('aria-valuenow') !== String(degrees)) canvas.setAttribute('aria-valuenow', degrees);
    if (!draw || (software && !hasPlayed)) poster();
    else if (changed || moving || settling) {
      // Resize the backing store only at the transition between motion and rest.
      const maxPixels = moving ? (software ? 156000 : 890000) : software ? 920000 : 2550000;
      const ratio = Math.min(
        moving ? 1.4 : 2.1,
        Math.max(devicePixelRatio, moving ? 1 : 1.65),
        Math.sqrt(maxPixels / (width * height))
      );
      draw(state, width, height, ratio);
      view.classList.add('is-drawn');
      settling = moving;
      changed = false;
    }
    if (more) frame = requestAnimationFrame(animate);
  }
  function labels() {
    const p = Math.round(aim.open * 100);
    const label =
      p === 0
        ? t('完整', 'Assembled')
        : p === 100
          ? t('已拆解', 'Disassembled')
          : t('拆解中', 'Partly disassembled');
    slider.value = p;
    percent.textContent = p + '%';
    slider.setAttribute('aria-valuetext', p + '% · ' + label);
    view.dataset.teardown = String(p);
    view.dataset.mode = state.wire ? 'wireframe' : 'solid';
    figure.classList.toggle('opened', p > 0);
    figure.classList.toggle('linework', state.wire);
    scan.setAttribute('aria-pressed', String(state.wire));
    const solo = !!returnPose;
    strip.hidden = !solo;
    inspect.setAttribute('aria-pressed', String(solo));
    figure.classList.toggle('inspecting', solo);
    pulse.setAttribute('aria-pressed', String(solo || p > 0));
    note.textContent = solo
      ? t('点按返回整机', 'Tap to return')
      : p >= 96 && !inspect.hidden
        ? t('点按零件放大', 'Tap a part to inspect')
        : p > 0
          ? t('拖动旋转 · 点按组装', 'Drag to rotate · Tap to join')
          : t('拖动旋转 · 点按拆解', 'Drag to rotate · Tap to open');
    $('#bix-action-text').textContent = solo ? t('整机', 'Back') : p > 0 ? t('组装', 'Join') : t('拆解', 'Open');
    turn.setAttribute('aria-pressed', String(spin));
    turn.title = reduce.matches
      ? t('旋转 45°', 'Rotate 45°')
      : spin
        ? t('暂停旋转', 'Stop spin')
        : turn.getAttribute('aria-label');
    expand.title = viewer.open ? t('退出全屏', 'Exit full screen') : t('全屏查看 Bix', 'View Bix full screen');
    expand.setAttribute('aria-label', expand.title);
  }
  function setOpen(value, immediate = false) {
    hasPlayed = true;
    aim.open = clamp(value, 0, 1);
    if (immediate) state.open = aim.open;
    labels();
    request();
  }
  function stopSpin() {
    spin = false;
    velocity = 0;
    labels();
  }
  function assemble() {
    if (returnPose) {
      leavePart();
      return;
    }
    stopSpin();
    SFX.play('pulse');
    if (!aim.open) {
      aim.turn = Math.round(state.turn / tau) * tau;
      aim.lift = 0;
    } else flutterAt = performance.now() + 240;
    setOpen(aim.open > 0 ? 0 : 1);
    status.textContent = aim.open
      ? t('Bix 已拆为 20 组零件', 'Bix separated into 20 parts')
      : t('Bix 已组装', 'Bix assembled');
  }
  function swatches(open) {
    colors.hidden = !open;
    paint.setAttribute('aria-expanded', String(open));
  }
  function selectFinish(name) {
    finish = name;
    hasPlayed = true;
    $$('.paint', paint)[0].className = 'paint ' + finish;
    $$('[data-paint]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.paint === name)));
    request();
  }
  function home() {
    leavePart(true);
    currentPart = 0;
    stopSpin();
    aim.turn = Math.round(state.turn / tau) * tau;
    aim.lift = 0;
    aim.gaze = [0, 0];
    state.wire = false;
    setOpen(0);
    selectFinish('orange');
    SFX.play('glass');
  }
  turn.addEventListener('click', () => {
    hasPlayed = true;
    if (reduce.matches) {
      spin = false;
      aim.turn -= tau / 8;
    } else spin = !spin;
    velocity = 0;
    labels();
    request();
    SFX.play('tick');
  });
  scan.addEventListener('click', () => {
    hasPlayed = true;
    state.wire = !state.wire;
    labels();
    request();
    SFX.play('metal');
  });
  pulse.addEventListener('click', assemble);
  slider.addEventListener('input', () => {
    setOpen(+slider.value / 100, true);
  });
  slider.addEventListener('change', () => {
    SFX.play('tick');
  });
  paint.addEventListener('click', () => {
    swatches(colors.hidden);
    if (!colors.hidden) $('[aria-pressed=true]', colors).focus({ preventScroll: true });
  });
  for (const b of $$('[data-paint]'))
    b.addEventListener('click', () => {
      selectFinish(b.dataset.paint);
      SFX.play('glass');
      status.textContent = b.getAttribute('aria-label');
      swatches(false);
      paint.focus({ preventScroll: true });
    });
  function dismiss(e) {
    if (!colors.hidden && !colors.contains(e.target) && !paint.contains(e.target)) swatches(false);
  }
  document.addEventListener('pointerdown', dismiss);
  document.addEventListener('focusin', dismiss);
  document.addEventListener('keydown', (e) => {
    if (!colors.hidden && e.key === 'Escape') {
      e.preventDefault();
      swatches(false);
      paint.focus({ preventScroll: true });
    }
  });
  expand.addEventListener('click', () => {
    if (viewer.open) return viewer.close();
    slot.style.height = slot.getBoundingClientRect().height + 'px';
    viewer.append(figure);
    figure.classList.add('expanded');
    viewer.showModal();
    $('#bix-close').focus({ preventScroll: true });
    labels();
    SFX.play('glass');
  });
  $('#bix-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => {
    leavePart(true);
    figure.classList.remove('expanded');
    slot.append(figure);
    slot.style.height = '';
    labels();
    if (Studio.pageName() === 'home') expand.focus({ preventScroll: true });
    request();
  });
  $('#bix-reset').addEventListener('click', home);
  canvas.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Home') return home();
    if (e.key === 'Enter' || e.key === ' ') {
      if (!e.repeat) assemble();
      return;
    }
    stopSpin();
    hasPlayed = true;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      aim.turn += ((e.key === 'ArrowRight' ? -1 : 1) * tau) / 24;
    else aim.lift = clamp(aim.lift + (e.key === 'ArrowUp' ? 0.1 : -0.1), -0.48, 0.48);
    request();
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    stopSpin();
    const { clientX: x, clientY: y } = e;
    drag = { x, y, prev: x, turn: state.turn, lift: state.lift, time: e.timeStamp, id: e.pointerId, moved: false };
    aim.gaze = [0, 0];
    canvas.setPointerCapture(e.pointerId);
    view.classList.add('is-scrubbing');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!e.isPrimary || !width || !height) return;
    if (!drag) {
      if (spin || e.pointerType !== 'mouse' || reduce.matches || state.wire || software || aim.open > 0) return;
      const box = canvas.getBoundingClientRect();
      aim.gaze = [
        ((e.clientX - box.left - width * 0.34) / width) * 0.22,
        ((height * 0.62 - (e.clientY - box.top)) / height) * 0.12,
      ];
      request();
      return;
    }
    if (e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = hasPlayed = true;
    const dt = Math.max(8, e.timeStamp - drag.time);
    const speed = ((drag.prev - e.clientX) * 5200) / (width * dt);
    velocity = clamp(0.38 * velocity + 0.62 * speed, -7, 7);
    drag.prev = e.clientX;
    drag.time = e.timeStamp;
    aim.turn = drag.turn - (dx * 5.2) / width;
    aim.lift = clamp(drag.lift + (dy * 1.7) / height, -0.48, 0.48);
    request();
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const clicked = !drag.moved && e.type === 'pointerup';
    if (e.timeStamp - drag.time > 95 || !drag.moved || e.type !== 'pointerup') velocity = 0;
    view.classList.remove('is-scrubbing');
    drag = null;
    if (clicked) tap(e);
    else request();
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, release);
  canvas.addEventListener('pointerleave', () => {
    if (!drag && (aim.gaze[0] || aim.gaze[1])) {
      aim.gaze = [0, 0];
      request();
    }
  });
  reduce.addEventListener('change', () => {
    if (reduce.matches) stopSpin();
    labels();
    scheduleBlink();
    request();
  });
  document.addEventListener('studio:language', () => {
    partLabels();
    labels();
  });
  figure.classList.add('live');
  labels();
})();
