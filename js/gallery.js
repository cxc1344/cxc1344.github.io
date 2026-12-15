/* Taste Engine · perspective carousel, searchable library and playable specimens. */
(() => {
  'use strict';
  const { $, $$, t, icon, SFX, reduce, clamp } = Studio;
  const worlds = window.Worlds,
    count = worlds.length;
  const mod = (x) => ((x % count) + count) % count;
  const number = (i) => String(i + 1).padStart(2, '0');
  const shortest = (x) => mod(x + count / 2) - count / 2;
  const title = (w) => t(w.name, w.en);
  const src = (i, small = false) => 'assets/shots/' + (small ? 'sm/' : '') + worlds[mod(i)].id + '.webp';
  const html = (i) => 'assets/styles/' + worlds[mod(i)].id + '.html';
  // The 56 × 35 previews travel with the titles. Fast keyboard navigation and
  // cold starts never have to wait on the network for the card's first paint.
  function preview(element, world) {
    element.style.backgroundColor = world.bg;
    if (world.preview) {
      element.style.backgroundImage = 'url("data:image/webp;base64,' + world.preview + '")';
      element.style.backgroundSize = 'cover';
      element.style.backgroundPosition = 'center';
    }
  }
  const library = $('#styles'),
    orbit = $('#orbit'),
    drum = $('#drum'),
    ring = $('#ring');
  const seek = $('#oSeek'),
    tickMarks = $$('#oTicks i'),
    jumps = $$('[data-world-jump]');
  const filters = $$('[data-filter]'),
    search = $('#filter-name'),
    shelf = $('#shelf');
  let index = worlds.findIndex((w) => w.id === 'chrome-knot');
  let view = 'orbit',
    panels = [],
    tiles = [],
    filter = 'all';

  function caption() {
    const w = worlds[index];
    $('#oNum').textContent = number(index);
    $('#oName').textContent = title(w);
    $('#oEn').textContent = t(w.en, w.name);
    $('#oWorld').textContent = t(w.world, w.worldEn);
    for (const b of jumps) b.setAttribute('aria-pressed', String(b.dataset.worldJump === w.id));
    tickMarks.forEach((el, i) => el.classList.toggle('picked', i === index));
    seek.value = index + 1;
    seek.setAttribute('aria-valuetext', number(index) + ' · ' + title(w));
    drum.setAttribute('aria-label', t('风格转盘', 'Style carousel') + ', ' + title(w));
  }

  let position = index,
    destination = index,
    speed = 0,
    frame = 0,
    last = 0,
    drag = null,
    mutedClick = false;
  let compact = matchMedia('(max-width:650px)').matches;
  function makePanels() {
    if (panels.length) return;
    panels = worlds.map((w, i) => {
      const b = document.createElement('button');
      b.className = 'panel';
      b.type = 'button';
      b.tabIndex = -1;
      b.hidden = true;
      b.dataset.i = i;
      b.setAttribute('aria-label', number(i) + ' ' + w.name + ' · ' + w.en);
      const img = new Image();
      img.alt = '';
      img.width = 1280;
      img.height = 800;
      img.decoding = 'sync';
      img.draggable = false;
      b.append(img);
      ring.append(b);
      return { b, img };
    });
  }
  function draw() {
    if (!panels.length) return;
    for (let i = 0; i < count; i++) {
      const panel = panels[i],
        b = panel.b;
      const d = shortest(i - position),
        n = Math.abs(d),
        side = Math.sign(d);
      const cutoff = compact ? 2.58 : 3.82;
      if (n >= cutoff) {
        if (!b.hidden) b.hidden = true;
        continue;
      }
      if (b.hidden) b.hidden = false;
      const active = n < 0.5;
      if (!panel.asset) {
        preview(b, worlds[i]);
        if (active) panel.img.fetchPriority = 'high';
        panel.img.src = src(i, true);
        panel.asset = 'small';
      }
      if (n < 0.86 && panel.asset === 'small') {
        // Decoding is asynchronous, and it can finish a frame before compositing.
        // Leave the preview underneath the full-size image for the life of this card.
        const sharp = panel.img.cloneNode(false);
        panel.asset = 'loading';
        sharp.className = 'full-res';
        sharp.decoding = 'sync';
        sharp.src = src(i);
        sharp
          .decode()
          .then(() => {
            b.append(sharp);
            panel.asset = 'full';
          })
          .catch(() => {
            // Leave the thumbnail in place. Retry if this card comes round again.
            panel.asset = 'preview';
          });
      } else if (n > 1 && panel.asset === 'preview') {
        panel.asset = 'small';
      }
      const closeness = Math.min(1, n);
      const x = side * (closeness * (compact ? 72 : 77) + Math.max(0, n - 1) * (compact ? 31 : 39));
      const depth = 1 - 0.175 * closeness - 0.08 * Math.max(0, n - 1);
      const yaw = -side * (closeness * (compact ? 29 : 32) + 8 * Math.max(0, n - 1));
      const y = n * 1.6;
      b.style.transform =
        'translate3d(' +
        (x - 50) +
        '%,' +
        (y - 50) +
        '%,0) perspective(1050px) rotateY(' +
        yaw +
        'deg) scale(' +
        depth +
        ')';
      b.classList.toggle('resting', n < 0.0001);
      b.style.zIndex = String(500 - Math.round(n * 100));
      b.style.opacity = String(Math.min(1, (cutoff - n) * 1.7));
      b.style.setProperty('--shade', Math.min(0.35, n * 0.123));
      b.setAttribute('aria-current', String(active));
    }
  }
  function stopSlide() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    speed = 0;
  }
  function slide(now) {
    frame = 0;
    const dt = clamp((now - (last || now - 16)) * 0.001, 0.002, 0.05);
    last = now;
    const delta = position - destination;
    // Closed-form critical damping. Direction may change at any point in the move.
    const rate = 13.3;
    const decay = Math.exp(-dt * rate),
      c = speed + rate * delta;
    position = destination + (delta + c * dt) * decay;
    speed = (speed - rate * c * dt) * decay;
    if (
      reduce.matches ||
      document.hidden ||
      orbit.hidden ||
      Math.abs(position - destination) + Math.abs(speed) < 0.003
    ) {
      position = destination = index;
      stopSlide();
    } else frame = requestAnimationFrame(slide);
    draw();
  }
  function select(i, instant = false, sound = true) {
    const next = mod(i);
    if (next !== index && sound) SFX.play('tick');
    index = next;
    caption();
    destination = position + shortest(index - position);
    if (instant || reduce.matches || Math.abs(destination - position) > 5 || !panels.length || view !== 'orbit') {
      stopSlide();
      position = destination = index;
      draw();
    } else if (!frame) frame = requestAnimationFrame(slide);
  }
  $('#oPrev').addEventListener('click', () => select(index - 1));
  $('#oNext').addEventListener('click', () => select(index + 1));
  $('#oDetail').addEventListener('click', () => openWorld(index));
  $('#oLaunch').addEventListener('click', () => openWorld(index, true));
  seek.addEventListener('input', () => select(+seek.value - 1, true));
  jumps.forEach((b) =>
    b.addEventListener('click', () => select(worlds.findIndex((w) => w.id === b.dataset.worldJump)))
  );
  drum.addEventListener('keydown', (e) => {
    if (e.target !== drum || !['Home', 'End', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Enter' || e.key === ' ') openWorld(index);
    else select(e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : index + (e.key === 'ArrowLeft' ? -1 : 1));
  });
  drum.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    stopSlide();
    mutedClick = false;
    drag = {
      id: e.pointerId,
      start: e.clientX,
      last: e.clientX,
      origin: position,
      at: e.timeStamp,
      moved: false,
      scale: Math.max(117, panels[index].b.offsetWidth * 0.62),
    };
  });
  drum.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.start;
    if (!drag.moved && Math.abs(dx) < 5) return;
    if (!drag.moved) {
      drag.moved = mutedClick = true;
      drum.classList.add('dragging');
      drum.setPointerCapture(e.pointerId);
    }
    speed = clamp(
      0.55 * speed + (0.45 * (drag.last - e.clientX) * 1000) / Math.max(10, e.timeStamp - drag.at) / drag.scale,
      -12,
      12
    );
    drag.last = e.clientX;
    drag.at = e.timeStamp;
    position = drag.origin - dx / drag.scale;
    const closest = mod(Math.round(position));
    if (index !== closest) {
      index = closest;
      SFX.play('tick');
      caption();
    }
    draw();
  });
  function drop(e) {
    // Touch capture moves from the pressed child to the drag surface.
    if (e.type === 'lostpointercapture' && e.target !== drum) return;
    if (!drag || e.pointerId !== drag.id) return;
    const coast = e.type === 'pointerup' && drag.moved && e.timeStamp - drag.at < 95 && !reduce.matches;
    const next = drag.moved ? Math.round(position + (coast ? speed * 0.158 : 0)) : index;
    if (!coast) speed = 0;
    drag = null;
    drum.classList.remove('dragging');
    select(next);
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(name, drop);
  drum.addEventListener('click', (e) => {
    const card = e.target.closest('[data-i]');
    if (!card || (mutedClick && e.detail)) return;
    const n = +card.dataset.i;
    if (n === index) openWorld(n);
    else select(n);
  });
  let wheelX = 0,
    wheelAt = 0;
  drum.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) return;
      e.preventDefault();
      if (e.timeStamp - wheelAt > 180) wheelX = 0;
      wheelAt = e.timeStamp;
      wheelX += e.deltaX;
      if (Math.abs(wheelX) > 120) {
        select(index + Math.sign(wheelX));
        wheelX = 0;
      }
    },
    { passive: false }
  );
  matchMedia('(max-width:650px)').addEventListener('change', (e) => {
    compact = e.matches;
    draw();
  });

  function makeLibrary() {
    if (tiles.length) return;
    tiles = worlds.map((w, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sample-card';
      button.innerHTML =
        '<span class="sample-img"></span><span class="sample-line"><i>' +
        number(i) +
        '</i><b></b>' +
        icon('expand') +
        '</span>';
      const img = new Image();
      img.alt = '';
      img.width = 640;
      img.height = 400;
      img.loading = 'lazy';
      img.src = src(i, true);
      const thumb = $('.sample-img', button);
      preview(thumb, w);
      thumb.appendChild(img);
      button.addEventListener('click', () => openWorld(i));
      shelf.appendChild(button);
      return button;
    });
  }
  function filterShelf() {
    if (!tiles.length) return;
    let visible = 0;
    const query = search.value.toLowerCase().trim().split(/\s+/);
    tiles.forEach((tile, i) => {
      const w = worlds[i];
      const keywords = [number(i), w.id, w.name, w.en, w.world, w.worldEn, w.detail, w.detailEn, ...w.tags]
        .join(' ')
        .toLowerCase();
      const match = query.every((word) => keywords.includes(word));
      const ok =
        filter === 'all' ||
        (filter === 'dark' && w.dark) ||
        (filter === 'light' && !w.dark) ||
        (filter === 'sound' && w.sound) ||
        (filter === 'new' && i >= count - 5);
      tile.hidden = !(match && ok);
      $('b', tile).textContent = title(w);
      if (!tile.hidden) visible++;
    });
    filters.forEach((b) => b.setAttribute('aria-pressed', String(filter === b.dataset.filter)));
    $('#library-title small').textContent = visible === count ? count : visible + ' / ' + count;
    $('#cat-empty').hidden = !!visible;
    $('#cat-status').setAttribute(
      'aria-label',
      t('找到 ' + visible + ' 个样本', visible + (visible === 1 ? ' result' : ' results'))
    );
  }
  search.addEventListener('input', filterShelf);
  filters.forEach((b) =>
    b.addEventListener('click', () => {
      filter = b.dataset.filter;
      SFX.play('tick');
      filterShelf();
    })
  );
  $('#cat-reset').addEventListener('click', () => {
    search.value = '';
    filter = 'all';
    filterShelf();
    search.focus({ preventScroll: true });
  });
  function setView(next) {
    view = next;
    library.hidden = next !== 'styles';
    orbit.hidden = next !== 'orbit';
    const show = $('#catalog-show');
    show.href = next === 'styles' ? '#orbit' : '#styles';
    $('span', show).textContent = next === 'styles' ? t('风格转盘', 'Carousel') : t('浏览全部', 'Browse all');
    $('use', show).setAttribute('href', next === 'styles' ? '#i-layers' : '#i-grid');
    if (view === 'styles') {
      makeLibrary();
      filterShelf();
    } else {
      makePanels();
      select(index, true, false);
    }
  }
  document.addEventListener('studio:route', ({ detail: { id, page } }) => {
    if (page !== 'taste') {
      stopSlide();
      return;
    }
    if (id === 'styles') setView('styles');
    else if (id === 'taste' || id === 'orbit' || (!panels.length && !tiles.length)) setView('orbit');
  });

  /* A specimen is created only on demand and removed, including its audio, on exit. */
  const lb = $('#lb'),
    art = $('#lbImg'),
    stage = $('.sample-stage'),
    overview = $('.lb-overview');
  let selected = 0,
    live = false,
    specimen = null;
  function unload() {
    if (specimen) specimen.remove();
    specimen = null;
    stage.replaceChildren();
  }
  function fillDetails() {
    const w = worlds[selected];
    $('#lbNum').textContent = number(selected) + ' / ' + count;
    $('#lbName').textContent = title(w);
    $('#lbEn').textContent = t(w.en, w.id.replace(/-/g, ' '));
    $('#lbWorld').textContent = t(w.world, w.worldEn);
    $('#lbSet').textContent = t(w.detail, w.detailEn);
    $('#lbSrc').href = lb.dataset.source + w.id + '.html';
    $('#lbWindow').href = html(selected);
    art.alt = title(w);
    preview($('#lb-art'), w);
    art.src = src(selected);
    const tags = $('#lbSig');
    tags.replaceChildren();
    for (const color of [w.bg, w.ink, w.accent]) {
      const chip = document.createElement('i');
      chip.style.backgroundColor = color;
      chip.title = color;
      chip.setAttribute('aria-hidden', 'true');
      tags.append(chip);
    }
    const features = document.createElement('span');
    features.textContent = t(w.tags.slice(1, 4).join(' · '), w.dark ? 'Dark palette' : 'Light palette');
    tags.append(features);
  }
  function playSpecimen(on) {
    unload();
    live = on;
    lb.classList.toggle('playing', on);
    stage.hidden = !on;
    overview.hidden = on;
    $('#lb-info').hidden = !on;
    lb.scrollTop = 0;
    if (!on) return;
    const iframe = document.createElement('iframe');
    specimen = iframe;
    iframe.title = title(worlds[selected]);
    iframe.src = html(selected);
    iframe.addEventListener(
      'load',
      () => {
        if (specimen !== iframe) return;
        try {
          iframe.contentWindow.addEventListener('keydown', (e) => {
            if (
              e.key === 'Escape' &&
              !e.defaultPrevented &&
              !iframe.contentDocument.querySelector('dialog[open]')
            ) {
              e.preventDefault();
              lb.close();
            }
          });
        } catch {
          /* file URLs may have a unique origin. The close button stays available. */
        }
      },
      { once: true }
    );
    stage.appendChild(iframe);
  }
  function openWorld(i, autoplay = false) {
    if (!Number.isInteger(i)) return;
    selected = mod(i);
    SFX.play('tick');
    fillDetails();
    if (!lb.open) lb.showModal();
    playSpecimen(autoplay);
    if (Studio.pageName() === 'taste') select(selected, true, false);
    $('#lbX').focus({ preventScroll: true });
  }
  Studio.openWorld = openWorld;
  $('#lb-art').addEventListener('click', () => {
    playSpecimen(true);
    $('#lb-info').focus({ preventScroll: true });
  });
  $('#lbLive').addEventListener('click', () => {
    playSpecimen(true);
    $('#lb-info').focus({ preventScroll: true });
  });
  $('#lb-info').addEventListener('click', () => {
    playSpecimen(false);
    $('#lbLive').focus({ preventScroll: true });
  });
  function cycle(direction) {
    selected = mod(selected + direction);
    SFX.play('tick');
    fillDetails();
    playSpecimen(live);
    if (Studio.pageName() === 'taste') select(selected, true, false);
  }
  $('#lbPrev').addEventListener('click', () => cycle(-1));
  $('#lbNext').addEventListener('click', () => cycle(1));
  lb.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      cycle(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  lb.addEventListener('close', () => {
    unload();
    live = false;
    lb.classList.remove('playing');
  });

  /* A compact, self-paced reel. The full-size local stills are the same as the gallery's. */
  const reel = $('#boot'),
    film = $('#film'),
    scrub = $('#filmSeek'),
    toggle = $('#filmToggle');
  const delay = 1540;
  const duration = delay * count;
  let time = 0,
    rate = 1,
    cursor = -1,
    reelFrame = 0,
    stamp = 0,
    running = false;
  const fmt = (ms) => String(Math.floor(ms / 60000)) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  const portrait = matchMedia('(max-width:800px) and (orientation:portrait)');
  const filmSrc = (i) => (portrait.matches ? 'assets/shots/portrait/' + worlds[mod(i)].id + '.webp' : src(i));
  portrait.addEventListener('change', () => {
    if (reel.open) {
      const i = cursor;
      cursor = -1;
      showFrame(i);
    }
  });
  function showFrame(i) {
    const jump = cursor === -1 || Math.abs(cursor - i) > 1;
    const direction = i < cursor ? -1 : 1;
    cursor = i;
    const w = worlds[i];
    $('#filmName').textContent = title(w);
    $('#filmNo').textContent = number(i) + ' / ' + count;
    reel.style.setProperty('--wash', w.accent);
    const el = document.createElement('img');
    el.src = filmSrc(i);
    el.width = 1280;
    el.height = portrait.matches ? 2169 : 800;
    el.alt = '';
    el.draggable = false;
    const last = film.lastElementChild;
    if (reduce.matches || jump) film.replaceChildren(el);
    else {
      film.append(el);
      const opt = { duration: Math.round(420 / rate), easing: 'cubic-bezier(.17,.72,.19,1)', fill: 'forwards' };
      el.animate(
        [
          {
            transform: 'translate3d(' + direction * 23 + '%,6%,0) rotate(' + direction * 4 + 'deg) scale(.9)',
            opacity: 0,
          },
          { transform: 'none', opacity: 1 },
        ],
        opt
      );
      if (last) {
        const exit = last.animate(
          [
            { transform: 'none', opacity: 1 },
            {
              transform: 'translate3d(' + -direction * 19 + '%,1%,0) rotate(' + -direction * 3 + 'deg) scale(.82)',
              opacity: 0,
            },
          ],
          opt
        );
        exit.onfinish = () => last.remove();
      }
    }
    const next = new Image();
    if (i < count - 1) next.src = filmSrc(i + 1);
  }
  function renderReel(force = false) {
    const i = clamp(Math.floor(time / delay), 0, count - 1);
    if (force || cursor !== i) showFrame(i);
    scrub.value = Math.min(+scrub.max, Math.floor((time / delay) * 100));
    scrub.style.setProperty('--played', (time / duration) * 100 + '%');
    const label = fmt(time) + ' / ' + fmt(duration);
    if ($('#filmTime').textContent !== label) $('#filmTime').textContent = label;
    scrub.setAttribute('aria-valuetext', label);
  }
  function labelReel() {
    toggle.setAttribute(
      'aria-label',
      running ? t('暂停', 'Pause') : time >= duration ? t('重播', 'Replay') : t('播放', 'Play')
    );
    toggle.title = toggle.getAttribute('aria-label');
    toggle.classList.toggle('running', running);
  }
  function advance(now) {
    reelFrame = 0;
    if (!reel.open || !running || document.hidden) return;
    if (stamp) time = Math.min(duration, time + (now - stamp) * rate);
    stamp = now;
    renderReel();
    if (time >= duration) {
      setPlaying(false);
      return;
    }
    reelFrame = requestAnimationFrame(advance);
  }
  function setPlaying(value) {
    cancelAnimationFrame(reelFrame);
    reelFrame = 0;
    running = value;
    stamp = 0;
    if (value) {
      if (time >= duration) time = 0;
      reelFrame = requestAnimationFrame(advance);
    }
    labelReel();
  }
  function shiftFilm(offset) {
    setPlaying(false);
    time = mod(cursor + offset) * delay;
    renderReel();
    labelReel();
  }
  $('#openReel').addEventListener('click', () => {
    cursor = -1;
    time = 0;
    reel.showModal();
    renderReel();
    setPlaying(!reduce.matches);
    $('#bSkip').focus({ preventScroll: true });
  });
  $('#filmNext').addEventListener('click', () => shiftFilm(1));
  $('#filmBack').addEventListener('click', () => shiftFilm(-1));
  toggle.addEventListener('click', () => setPlaying(!running));
  function labelSpeed() {
    const b = $('#filmSpeed');
    b.textContent = rate + '×';
    b.title = t('切换播放速度', 'Change playback speed');
    b.setAttribute('aria-label', b.textContent + ' · ' + b.title);
  }
  $('#filmSpeed').addEventListener('click', function () {
    rate = rate === 1 ? 2 : rate === 2 ? 0.5 : 1;
    labelSpeed();
  });
  scrub.addEventListener('input', () => {
    time = +scrub.value * 0.01 * delay;
    setPlaying(false);
    renderReel();
  });
  function inspect() {
    const i = cursor;
    setPlaying(false);
    reel.close();
    openWorld(i);
  }
  $('.reel-scene').addEventListener('click', inspect);
  $('#filmOpen').addEventListener('click', inspect);
  reel.addEventListener('close', () => {
    setPlaying(false);
    film.replaceChildren();
  });
  reel.addEventListener('keydown', (e) => {
    if (e.key === ' ' && e.target !== toggle) {
      e.preventDefault();
      setPlaying(!running);
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      shiftFilm(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!reel.open || !running) return;
    stamp = 0;
    cancelAnimationFrame(reelFrame);
    if (!document.hidden) reelFrame = requestAnimationFrame(advance);
  });

  const numbers = $$('[data-count]');
  const meter = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      meter.disconnect();
      if (reduce.matches) return;
      const start = performance.now();
      function update(now) {
        const u = clamp((now - start) / 850, 0, 1);
        const end = reduce.matches || document.hidden || Studio.pageName() !== 'taste';
        for (const el of numbers)
          el.textContent = Math.round(+el.dataset.count * (end ? 1 : 1 - Math.pow(1 - u, 3)));
        if (u < 1 && !end) requestAnimationFrame(update);
      }
      requestAnimationFrame(update);
    },
    { threshold: 0.2 }
  );
  meter.observe($('#metrics'));
  function translate() {
    labelSpeed();
    search.placeholder = t('搜名称、材质、玩法…', 'Search names, materials or effects…');
    if (Studio.pageName() === 'taste' && (panels.length || tiles.length)) setView(view);
    if (lb.open) fillDetails();
    caption();
  }
  document.addEventListener('studio:language', translate);
  translate();
})();
