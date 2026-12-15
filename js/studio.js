/* Site shell: navigation, translations, command palette and local UI sounds. */
(() => {
  'use strict';
  const $ = (q, at = document) => at.querySelector(q);
  const $$ = (q, at = document) => Array.from(at.querySelectorAll(q));
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const t = (zh, en) => (root.lang === 'en' ? en : zh);
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  function save(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {}
  }
  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  const params = new URLSearchParams(location.search);
  const stored = params.get('lang') || read('lang') || 'zh';
  const initialLanguage = stored === 'auto' ? (/^zh/i.test(navigator.language) ? 'zh' : 'en') : stored;
  const pageName = () => root.dataset.page;
  const menu = $('#openMenu');
  const command = $('#copy-fallback textarea').value;
  let toastTimer = 0;
  function toast(text) {
    const notice = $('#notice');
    notice.textContent = text;
    notice.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      notice.classList.remove('show');
    }, 2050);
  }
  async function copy(button) {
    let copied = false;
    try {
      await navigator.clipboard.writeText(command);
      copied = true;
    } catch {
      const field = document.createElement('textarea');
      field.value = command;
      field.setAttribute('readonly', '');
      field.className = 'clipboard';
      const oldFocus = document.activeElement;
      document.body.appendChild(field);
      field.select();
      try {
        copied = document.execCommand('copy');
      } catch {}
      field.remove();
      oldFocus?.focus({ preventScroll: true });
    }
    if (!copied) {
      const dlg = $('#copy-fallback');
      dlg.showModal();
      $('textarea', dlg).select();
      return false;
    }
    SFX.play('ok');
    toast(t('已复制安装命令，粘贴到终端即可。', 'Install command copied. Paste it into your terminal.'));
    if (button) {
      const use = $('use', button);
      if (use) use.setAttribute('href', '#i-check');
      button.classList.add('copied');
      clearTimeout(button.copyTimer);
      button.copyTimer = setTimeout(() => {
        if (use) use.setAttribute('href', '#i-copy');
        button.classList.remove('copied');
      }, 1550);
    }
    return true;
  }
  $$('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(b)));

  // Procedural interface sounds are created only after the visitor opts in.
  const SFX = (() => {
    let ctx = null,
      nb = null,
      on = false;
    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
        } catch {
          return null;
        }
        const len = Math.floor(ctx.sampleRate * 0.2);
        nb = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = nb.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    function tone(c, t0, dur, type, f0, f1, peak) {
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f0 * SFX.stiffness), t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * SFX.stiffness), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.006, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(c.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.01);
    }
    function noise(c, t0, dur, freq, q, peak) {
      if (!nb) return;
      const s = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = c.createGain();
      s.buffer = nb;
      f.type = 'bandpass';
      f.frequency.setValueAtTime(freq, t0);
      f.Q.value = q;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f);
      f.connect(g);
      g.connect(c.destination);
      s.start(t0);
      s.stop(t0 + dur + 0.01);
    }
    return {
      stiffness: 1,
      get enabled() {
        return on;
      },
      toggle() {
        on = !on;
        const b = $('#sfxBtn');
        b.setAttribute('aria-pressed', String(on));
        if (on) {
          ensure();
          this.play('glass');
        }
        toast(on ? t('已开启界面音效', 'Interface sounds on') : t('已关闭界面音效', 'Interface sounds off'));
        document.dispatchEvent(new Event('studio:sound'));
        return on;
      },
      play(kind) {
        if (!on) return;
        const c = ensure();
        if (!c) return;
        const t = c.currentTime;
        if (kind === 'tick') {
          tone(c, t, 0.024, 'sine', 520, 210, 0.09);
          noise(c, t, 0.01, 2600, 2.2, 0.04);
        } else if (kind === 'glass') {
          tone(c, t, 0.038, 'sine', 820, 460, 0.055);
          tone(c, t + 0.006, 0.075, 'sine', 1480, 1420, 0.028);
          noise(c, t, 0.008, 3200, 2.4, 0.025);
        } else if (kind === 'jelly') {
          tone(c, t, 0.058, 'sine', 210, 640, 0.14);
          tone(c, t + 0.038, 0.048, 'sine', 390, 780, 0.07);
        } else if (kind === 'metal') {
          tone(c, t, 0.018, 'triangle', 1650, 920, 0.12);
          tone(c, t, 0.009, 'square', 3200, 1900, 0.05);
          noise(c, t, 0.012, 4200, 1.6, 0.07);
        } else if (kind === 'pixel') {
          tone(c, t, 0.032, 'square', 440, 880, 0.07);
          tone(c, t + 0.032, 0.032, 'square', 660, 1320, 0.05);
        } else if (kind === 'swap') {
          noise(c, t, 0.055, 1400, 1.2, 0.06);
          tone(c, t, 0.045, 'triangle', 260, 140, 0.08);
        } else if (kind === 'pulse') {
          tone(c, t, 0.16, 'sine', 180, 65, 0.13);
          noise(c, t, 0.04, 1900, 1.5, 0.05);
        } else if (kind === 'ok') {
          tone(c, t, 0.08, 'sine', 659, 659, 0.09);
          tone(c, t + 0.06, 0.14, 'sine', 988, 988, 0.1);
        }
      },
    };
  })();
  $('#sfxBtn').addEventListener('click', () => SFX.toggle());

  function refreshTitle() {
    const page = pageName();
    const id = page === 'bothive' ? 'BotHive' : page === 'taste' ? 'Taste Engine' : '';
    document.title = id ? id + ' · 橙C诚' : t('橙C诚 · 独立开源工作室', '橙C诚 · Independent open-source studio');
  }
  const translations = $$('[data-en]').map((el) => ({ el, zh: el.innerHTML, en: el.dataset.en }));
  const ariaLabels = $$('[data-aria-en]').map((el) => ({
    el,
    zh: el.getAttribute('aria-label'),
    en: el.dataset.ariaEn,
  }));
  function language(next, persist = true) {
    const key = next === 'en' ? 'en' : 'zh';
    document.documentElement.lang = key === 'en' ? 'en' : 'zh-CN';
    if (persist) {
      save('lang', key);
      if (params.has('lang')) {
        const url = new URL(location.href);
        url.searchParams.set('lang', key);
        history.replaceState(history.state, '', url.href);
      }
    }
    for (const item of translations) if (item.el.innerHTML !== item[key]) item.el.innerHTML = item[key];
    for (const item of ariaLabels) item.el.setAttribute('aria-label', item[key]);
    for (const b of $$('.lang button')) b.setAttribute('aria-pressed', String(b.dataset.lang === key));
    $$('button[aria-label],.bare[aria-label]').forEach((b) => {
      b.title = b.getAttribute('aria-label');
    });
    $('#pIn').placeholder = t('搜索项目、命令和风格…', 'Search projects, commands and styles…');
    $('#openPal').title += '  ⌘ / Ctrl + K';
    refreshTitle();
    document.dispatchEvent(new Event('studio:language'));
  }
  language(initialLanguage, false);
  $$('.lang button').forEach((b) =>
    b.addEventListener('click', () => {
      SFX.play('tick');
      language(b.dataset.lang);
      if (!b.offsetWidth) $('.lang button[aria-pressed="false"]').focus({ preventScroll: true });
    })
  );

  // Native dialogs keep keyboard focus inside a single interaction.
  for (const dlg of $$('dialog')) {
    $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
    let pressedOutside = false;
    const outside = (e) => {
      const { left, right, top, bottom } = dlg.getBoundingClientRect();
      return e.target === dlg && (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom);
    };
    dlg.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    dlg.addEventListener('click', (e) => {
      if (pressedOutside && outside(e)) dlg.close();
      pressedOutside = false;
    });
  }
  function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    root.classList.toggle('menu-open', open);
  }
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.masthead')) setMenu(false);
  });
  document.addEventListener('focusin', (e) => {
    if (!e.target.closest('.masthead')) setMenu(false);
  });
  matchMedia('(max-width:860px)').addEventListener('change', () => setMenu(false));
  const ids = {
    home: ['top', 'projects', 'lab', 'motion', 'loom', 'decoder', 'sounds', 'get', 'main'],
    bothive: ['bothive', 'caps', 'sandbox', 'phone'],
    taste: ['taste', 'metrics', 'orbit', 'styles', 'flow'],
  };
  const alias = {
    try: 'sandbox',
    dec: 'decoder',
    download: 'get',
    studio: 'top',
    work: 'projects',
    home: 'top',
    'studio-main': 'top',
    gallery: 'orbit',
  };
  const labSections = ['lab', 'motion', 'loom', 'decoder', 'sounds'];
  function normalizeId(id) {
    if (Object.hasOwn(alias, id)) return alias[id];
    return Object.values(ids).some((list) => list.includes(id)) ? id : 'top';
  }
  function routePage(id, previous) {
    if (id === 'get' || id === 'main') return previous || 'home';
    return ids.bothive.includes(id) ? 'bothive' : ids.taste.includes(id) ? 'taste' : 'home';
  }
  function moveFocus(el) {
    if (!el) return;
    if (!el.hasAttribute('tabindex') && !el.matches('input,button,a')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }
  function selectLayout(mode, animate) {
    const grid = $('.work-cards');
    const next = mode === 'list' ? 'list' : 'grid';
    if (animate && grid.dataset.mode === next) return;
    grid.dataset.mode = next;
    $$('[data-layout]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layout === next)));
    if (animate && !reduce.matches)
      $$('.project-tile', grid).forEach((el, i) => {
        el.animate(
          [
            { opacity: 0.15, translate: '0 11px' },
            { opacity: 1, translate: '0 0' },
          ],
          { duration: 320, delay: i * 38, easing: 'ease-out' }
        );
      });
  }
  selectLayout(read('layout'), false);
  $$('[data-layout]').forEach((b) =>
    b.addEventListener('click', () => {
      SFX.play('tick');
      selectLayout(b.dataset.layout, true);
      save('layout', b.dataset.layout);
    })
  );

  const navs = $$('.nav-item');
  const lab = $('#lab'),
    get = $('#get');
  let last = '',
    scrollFrame = 0;
  function scrollUpdate() {
    scrollFrame = 0;
    const distance = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    root.style.setProperty('--read', distance ? clamp(scrollY / distance, 0, 1).toFixed(4) : 0);
    const page = pageName();
    const visible =
      get?.getBoundingClientRect().top < innerHeight * 0.49 || (distance > 10 && distance - scrollY < 3)
        ? 'get'
        : page === 'home'
          ? lab?.getBoundingClientRect().top < innerHeight * 0.39
            ? 'lab'
            : 'top'
          : page;
    if (visible === last) return;
    last = visible;
    for (const a of navs) {
      if (a.dataset.sec === visible) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
  }
  function syncScroll() {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(scrollUpdate);
  }
  addEventListener('scroll', syncScroll, { passive: true });
  addEventListener('resize', syncScroll, { passive: true });
  new ResizeObserver(syncScroll).observe(document.body);

  let motion = null;
  function targetFor(id) {
    if (labSections.includes(id)) return 'lab';
    if (id === 'caps' && matchMedia('(max-width:700px)').matches) return 'phone';
    return id;
  }
  function alignSection(block, instant) {
    if (!block) return;
    const y = block.getBoundingClientRect().top + scrollY - $('.masthead').offsetHeight - 22;
    if (Math.abs(y - scrollY) > 2)
      window.scrollTo({ top: Math.max(0, y), behavior: instant ? 'instant' : 'smooth' });
  }
  function navigate(raw, options = {}) {
    const { fromHistory = false, initial = false, restore = null, focus = true } = options;
    const id = normalizeId(raw);
    const oldPage = pageName();
    const page = routePage(id, restore?.page || oldPage);
    const changed = page !== oldPage;
    const isLab = labSections.includes(id);
    const dest = targetFor(id);
    const staticJump = reduce.matches || changed || fromHistory || initial;
    setMenu(false);
    if (!fromHistory && !initial) {
      const current = location.hash.slice(1);
      if (current !== id) {
        history.replaceState({ ...history.state, page: oldPage, y: scrollY }, '');
        history.pushState({ page, id }, '', '#' + id);
      }
    }
    const apply = () => {
      root.dataset.page = page;
      $('meta[name="theme-color"]').content = page === 'bothive' ? '#0d0d0f' : '#fafafa';
      refreshTitle();
      document.dispatchEvent(new CustomEvent('studio:route', { detail: { id, page, oldPage, initial } }));
      const block = document.getElementById(dest);
      const pageStart = ['top', 'bothive', 'taste', 'main'].includes(dest);
      if (focus && !initial && (changed || !isLab || !lab?.contains(document.activeElement))) moveFocus(block);
      if (fromHistory && Number.isFinite(restore?.y)) {
        window.scrollTo({ top: restore.y, behavior: 'instant' });
      } else if (pageStart) {
        window.scrollTo({ top: 0, behavior: staticJump ? 'instant' : 'smooth' });
      } else alignSection(block, staticJump);
      if ($('#toTop')) $('#toTop').href = '#' + (page === 'home' ? 'top' : page);
      syncScroll();
    };
    if (motion) {
      motion.skipTransition();
      motion = null;
    }
    if (
      changed &&
      !reduce.matches &&
      document.startViewTransition &&
      !initial &&
      document.visibilityState === 'visible'
    ) {
      const v = document.startViewTransition(apply);
      motion = v;
      v.finished.finally(() => {
        if (motion === v) motion = null;
      });
    } else apply();
  }
  history.scrollRestoration = 'manual';
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (e.defaultPrevented || !link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const id = link.hash.slice(1);
    if (!id) return;
    e.preventDefault();
    const dlg = link.closest('dialog');
    if (dlg?.open) dlg.close();
    SFX.play('tick');
    navigate(id);
  });
  addEventListener('popstate', (e) => {
    $$('dialog[open]')
      .reverse()
      .forEach((d) => d.close());
    navigate(location.hash.slice(1), { fromHistory: true, restore: e.state });
  });
  addEventListener('DOMContentLoaded', () => {
    const id = normalizeId(location.hash.slice(1));
    let engaged = false;
    const stop = () => {
      engaged = true;
    };
    for (const name of ['pointerdown', 'wheel', 'keydown'])
      addEventListener(name, stop, { passive: true, once: true });
    const check = () => {
      if (
        engaged ||
        normalizeId(location.hash.slice(1)) !== id ||
        ['top', 'main', 'taste', 'bothive'].includes(id)
      )
        return;
      alignSection(document.getElementById(targetFor(id)), true);
    };
    navigate(id, { initial: true, focus: false });
    history.replaceState({ id, page: pageName() }, '');
    document.fonts.ready.then(check);
    addEventListener('load', () => requestAnimationFrame(check), { once: true });
    setTimeout(() => root.classList.add('entered'), 1200);
  });
  window.Studio = {
    $,
    $$,
    t,
    icon,
    SFX,
    read,
    save,
    copy,
    reduce,
    clamp,
    toast,
    navigate,
    moveFocus,
    pageName,
    language,
  };

  /* Bilingual commands. All strings inserted into the list are from the local catalog. */
  const pal = $('#pal'),
    input = $('#pIn'),
    list = $('#pList');
  const keyName = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
  $('.footer-keys kbd').textContent = keyName;
  let selection = 0,
    results = [];
  function drawPalette() {
    const jump = (address) => () => navigate(address);
    const open = (address) => () => window.open(address, '_blank', 'noopener,noreferrer');
    const uiSound = SFX.enabled
      ? ['关闭界面音效', 'Mute interface sounds']
      : ['开启界面音效', 'Enable interface sounds'];
    const entries = [
      ['hive', 'BotHive · 体验安卓版', 'BotHive · Explore the app', jump('bothive'), 'android 安卓 协作 agent'],
      [
        'asterisk',
        'Taste Engine · 29 个风格',
        'Taste Engine · 29 styles',
        jump('taste'),
        '设计 design 样本 themes 风格世界',
      ],
      ['cube', '像素蜂 Bix', 'Bix, the pixel bee', jump('top'), '工作室 首页 studio home'],
      ['layers', '开源项目', 'Projects', jump('projects'), '作品 开源'],
      ['sliders', '物理动效实验室', 'Motion lab', jump('lab'), '材质 弹簧 换卡 spring glass 旋钮 dial'],
      ['grid', '经纬织场 · 对照布样', 'Loom · Compare weaves', jump('loom'), '织物 loom 平纹 斜纹 缎纹'],
      ['sound', '试听四个声音样本', 'Sound studio', jump('sounds'), '拟音 sound foliage voice audio'],
      ['terminal', '设计解码器', 'Plain-talk decoder', jump('decoder'), '规则 design rules 大白话'],
      ['terminal', 'Ubuntu 沙箱演示', 'Ubuntu sandbox demo', jump('sandbox'), 'linux 命令 ubuntu'],
      ['play', '播放风格短片', 'Play the style reel', () => $('#openReel').click(), 'video 影片'],
      ['download', '下载与安装', 'Downloads', jump('get'), '获取 get install'],
      [
        'copy',
        '复制 Taste Engine 安装命令',
        'Copy Taste Engine install command',
        () => copy($('#copyBtn')),
        '安装 npx',
      ],
      [
        'android',
        '下载 BotHive APK',
        'Download BotHive APK',
        open($('.download-card .button').href),
        'android 安装 包 download',
      ],
      ['sound', ...uiSound, () => SFX.toggle(), '声音 拟音 音效 foley audio'],
      [
        'globe',
        '切换语言 · English',
        'Switch language · 中文',
        () => language(t('en', 'zh')),
        '简体中文 语言 language',
      ],
      ['github', 'GitHub · cxc1344', 'GitHub · cxc1344', open($('.github-link').href), '源码'],
    ];
    if (window.Worlds)
      for (const [index, world] of window.Worlds.entries()) {
        entries.push([
          'monitor',
          world.name,
          world.en,
          () => Studio.openWorld(index),
          world.id + ' 风格 样本 ' + world.tags?.join(' '),
        ]);
      }
    const q = input.value.trim().toLowerCase().split(/\s+/);
    results = entries.filter(([, zh, en, , keywords]) =>
      q.every((k) => [zh, en, keywords].join(' ').toLowerCase().includes(k))
    );
    list.replaceChildren();
    if (!results.length) {
      const empty = document.createElement('li');
      empty.className = 'pal-empty';
      empty.setAttribute('role', 'presentation');
      empty.textContent = t(
        '没有匹配项，试试「蜂」「设计」或「下载」。',
        'No matches. Try “Bix”, “design” or “download”.'
      );
      list.appendChild(empty);
      input.removeAttribute('aria-activedescendant');
      return;
    }
    results.forEach(([symbol, zh, en], i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.id = 'result-' + i;
      li.dataset.index = i;
      li.innerHTML = icon(symbol) + '<span></span>' + icon('return');
      $('span', li).textContent = t(zh, en);
      list.appendChild(li);
    });
    list.scrollTop = 0;
    select(0);
  }
  function select(i, scroll = true) {
    if (!results.length) return;
    selection = (i + results.length) % results.length;
    for (const [idx, el] of Array.from(list.children).entries())
      el.setAttribute('aria-selected', String(idx === selection));
    const current = list.children[selection];
    if (current) {
      input.setAttribute('aria-activedescendant', current.id);
      if (scroll) current.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }
  function execute(i) {
    const item = results[i];
    if (!item) return;
    pal.close();
    SFX.play('tick');
    item[3]();
  }
  function openPalette() {
    setMenu(false);
    input.value = '';
    pal.showModal();
    drawPalette();
    input.focus();
  }
  input.addEventListener('input', drawPalette);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      execute(selection);
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      select(selection + (e.key === 'ArrowDown' ? 1 : -1));
    }
  });
  list.addEventListener('pointermove', (e) => {
    const row = e.target.closest('[data-index]');
    if (row && e.pointerType === 'mouse' && (e.movementX || e.movementY)) select(Number(row.dataset.index), false);
  });
  list.addEventListener('click', (e) => {
    const row = e.target.closest('[data-index]');
    if (row) execute(Number(row.dataset.index));
  });
  $('#openPal').addEventListener('click', openPalette);
  $('#footPal').addEventListener('click', openPalette);
  document.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && root.classList.contains('menu-open')) {
      setMenu(false);
      menu.focus();
    }
    if (
      ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') ||
      (e.key === '/' && !e.target.closest('input,textarea,[contenteditable]'))
    ) {
      e.preventDefault();
      if (pal.open) pal.close();
      else if (!$('dialog[open]')) openPalette();
    }
  });

  // Chromium can swallow the next tap after a horizontal flick. Only cancel a
  // confirmed horizontal swipe. Native vertical scrolling and pinch zoom remain.
  for (const surface of $$('#drum, .app-dock, .loom-bed, #bee, #dialCanvas')) {
    let start = null,
      horizontal = false;
    surface.addEventListener(
      'touchstart',
      (e) => {
        const first = e.touches[0];
        start = e.touches.length === 1 ? [first.clientX, first.clientY] : null;
        horizontal = false;
      },
      { passive: true }
    );
    surface.addEventListener(
      'touchmove',
      (e) => {
        if (!start || !e.cancelable || e.touches.length !== 1) return;
        const point = e.touches[0];
        if (!horizontal) {
          const dx = Math.abs(point.clientX - start[0]),
            dy = Math.abs(point.clientY - start[1]);
          if (Math.max(dx, dy) < 5) return;
          if (dy >= dx) {
            start = null;
            return;
          }
          horizontal = true;
        }
        e.preventDefault();
      },
      { passive: false }
    );
  }

  // Animate only the section entering the viewport. No hidden content if JS is disabled.
  if (!reduce.matches && 'IntersectionObserver' in window) {
    const observed = new IntersectionObserver(
      (items) => {
        for (const { target, isIntersecting } of items)
          if (isIntersecting) {
            observed.unobserve(target);
            if (reduce.matches || target.getBoundingClientRect().top < innerHeight * 0.1) continue;
            target.animate(
              [
                { opacity: 0.32, translate: '0 22px' },
                { opacity: 1, translate: '0 0' },
              ],
              { duration: 620, easing: 'cubic-bezier(.16,.78,.22,1)' }
            );
          }
      },
      { rootMargin: '0px 0px 30px' }
    );
    $$('[data-reveal]').forEach((el) => observed.observe(el));
  }
})();
