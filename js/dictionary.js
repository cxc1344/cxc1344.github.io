/* Local phrase matching. The catalog loads only on a visit to the decoder. */
(() => {
  'use strict';
  const { $, $$, t, icon, SFX, reduce } = Studio;
  const input = $('#dIn'),
    output = $('#dOut'),
    count = $('#match-count');
  const toggle = $('#rulesToggle'),
    book = $('#allRules'),
    clear = $('#dClear'),
    chips = $('#dChips');
  const examples = [
    [
      '果冻、玻璃与拟音',
      'Jelly, glass and sound',
      '想要果冻感连点不卡顿，还要 2D 玻璃折射和拟音',
      'Jelly spring, rapid taps, 2D SDF glass and foley',
    ],
    ['换卡别闪字', 'Card shuffle', '堆叠换卡不想要渐变偷换', 'Opaque card swap without a crossfade'],
    ['去掉模板感', 'Less generic', '太丑了，一股 AI 味，像模板', 'Too generic, looks like an AI template'],
    ['手机文字重叠', 'Mobile overlap', '手机上文字重叠了', 'Text overlaps on mobile'],
    ['像苹果官网', 'Apple-inspired', '想要苹果官网那种感觉，让模型能拖动旋转', 'Apple website with a 3D model'],
  ];
  let example = 0,
    chosen = -1,
    ready = false,
    loading = false,
    expanded = false,
    rules = [],
    index = [];
  const normalize = (s) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s\-_/，。！？、；："'“”‘’.!?,;:]+/gu, '');
  const label = (rule) => t(rule.name, rule.en);
  function element(tag, cls, content) {
    const el = document.createElement(tag);
    el.className = cls;
    if (content) el.textContent = content;
    return el;
  }
  function buildIndex() {
    rules = window.StudioRules;
    index = rules.map((rule, i) => ({
      i,
      keys: [rule.name, rule.en, rule.id, ...rule.triggers].map(normalize).filter(Boolean),
      title: [normalize(rule.name), normalize(rule.en), normalize(rule.id)],
    }));
  }
  function find(sentence) {
    const q = normalize(sentence);
    if (!q) return [];
    const hits = [];
    for (const rule of index) {
      let score = 0;
      if (rule.title.includes(q)) score = 500;
      else
        for (const key of rule.keys) {
          // A longer, specific phrase wins over a short alias contained within it.
          if (q === key) score = Math.max(score, 300 + key.length);
          else if (key.length >= 2 && q.includes(key)) score = Math.max(score, 90 + key.length);
          else if (q.length >= (/[a-z]/i.test(q) ? 3 : 2) && key.includes(q))
            score = Math.max(score, 50 + q.length / key.length);
        }
      if (score) hits.push({ i: rule.i, score });
    }
    return hits.sort((a, b) => b.score - a.score || a.i - b.i).map((h) => h.i);
  }

  function actionFor(rule) {
    const samples = {
      'abyssal-bloom': 24,
      'chrome-knot': 25,
      'contour-trail': 26,
      'celadon-kiln': 27,
      'eastern-washi-celadon': 4,
    };
    const places = {
      'interruptible-spring': 'motion',
      'jelly-squash-stretch': 'motion',
      'canvas-sdf-refraction': 'motion',
      'switch-personality': 'motion',
      'asymmetric-dock-pill': 'motion',
      'card-swap-carousel': 'motion',
      'procedural-web-audio-foley': 'sounds',
      '3d-webgl-slop': 'top',
      'ios27-liquid-glass': 'caps',
    };
    const labels = {
      motion: t('试玩物理动效', 'Try the motion lab'),
      sounds: t('试听拟音', 'Hear the samples'),
      top: t('旋转 Bix', 'Rotate Bix'),
      caps: t('体验 BotHive', 'Try BotHive'),
    };
    if (Object.hasOwn(samples, rule.id)) {
      const b = element('button', 'text-link', t('打开风格样本', 'Open sample'));
      b.type = 'button';
      b.insertAdjacentHTML('beforeend', icon('expand'));
      b.addEventListener('click', () => Studio.openWorld(samples[rule.id]));
      return b;
    }
    const link = places[rule.id];
    if (!link) return null;
    const a = element('a', 'text-link', labels[link]);
    a.href = '#' + link;
    a.insertAdjacentHTML('beforeend', icon('right'));
    return a;
  }
  const more = $('#dMore');
  const previewCount = 3;
  function showAll(open) {
    const rest = output.querySelectorAll('.rule').length - previewCount;
    more.hidden = rest <= 0;
    output.classList.toggle('compact', !open && rest > 0);
    more.setAttribute('aria-expanded', String(open));
    if (more.hidden) return;
    more.textContent = open
      ? t('收起建议', 'Show fewer notes')
      : t('再看 ' + rest + ' 条建议', 'Show ' + rest + ' more');
    more.insertAdjacentHTML('beforeend', icon(open ? 'up' : 'down'));
  }
  more.addEventListener('click', () => {
    const open = more.getAttribute('aria-expanded') !== 'true';
    const fromKeys = more.matches(':focus-visible');
    showAll(open);
    SFX.play('tick');
    if (open && fromKeys) Studio.moveFocus(output.children[previewCount]);
    if (!open && more.getBoundingClientRect().top < 100) {
      $('.decode-output').scrollIntoView({ block: 'start', behavior: reduce.matches ? 'instant' : 'smooth' });
    }
  });
  function outputRules() {
    clear.hidden = !input.value;
    if (!ready) return;
    const hits = chosen < 0 ? find(input.value) : [chosen];
    count.textContent = t(hits.length + ' 条', hits.length + (hits.length === 1 ? ' match' : ' matches'));
    output.replaceChildren();
    more.hidden = true;
    if (!hits.length) {
      const blank = element('div', 'rule-empty');
      blank.innerHTML = icon(input.value.trim() ? 'search' : 'terminal');
      const empty = t('输入想要的效果，或选一个例子。', 'Describe an effect or choose an example.');
      const unmatched = t(
        '没有匹配项。试试「弹簧」「开片」或「手机重叠」。',
        'No matches. Try “spring”, “celadon” or “mobile overlap”.'
      );
      blank.append(element('p', '', input.value.trim() ? unmatched : empty));
      const button = element('button', 'text-link', t('看一个例子', 'Show an example'));
      button.type = 'button';
      button.addEventListener('click', () => setExample(0));
      blank.append(button);
      output.append(blank);
      return;
    }
    const list = document.createDocumentFragment();
    for (const i of hits) {
      const rule = rules[i],
        entry = element('article', 'rule');
      entry.dataset.rule = rule.id;
      const line = element('div', 'rule-head');
      line.append(element('span', 'rule-number', String(i + 1).padStart(2, '0')), element('h5', '', label(rule)));
      entry.append(line, element('p', '', t(rule.zh, rule.eng)));
      const demo = actionFor(rule);
      if (demo) entry.append(demo);
      list.append(entry);
    }
    output.append(list);
    showAll(false);
  }
  function markExamples() {
    $$('#dChips button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === example)));
  }
  function setExample(i) {
    example = i;
    chosen = -1;
    input.value = t(examples[i][2], examples[i][3]);
    SFX.play('tick');
    markExamples();
    outputRules();
  }
  function loadBook() {
    book.replaceChildren();
    rules.forEach((rule, i) => {
      const b = element('button', '');
      b.type = 'button';
      b.append(element('span', '', String(i + 1).padStart(2, '0')), element('b', '', label(rule)));
      b.addEventListener('click', () => {
        input.value = label(rule);
        chosen = i;
        example = -1;
        markExamples();
        outputRules();
        showBook(false);
        toggle.focus({ preventScroll: true });
        if (innerWidth < 821)
          $('.decode-output').scrollIntoView({ block: 'start', behavior: reduce.matches ? 'instant' : 'smooth' });
        SFX.play('tick');
      });
      book.append(b);
    });
  }
  function showBook(on) {
    expanded = on;
    book.hidden = !on;
    toggle.setAttribute('aria-expanded', String(on));
    $('span', toggle).textContent = on ? t('收起目录', 'Close index') : t('查看全部 84 条', 'All 84 rules');
    if (on && ready) loadBook();
  }
  function localize() {
    input.placeholder = t('例如，手机上字叠在一起了…', 'Try “Text overlaps on mobile”…');
    if (example >= 0) input.value = t(examples[example][2], examples[example][3]);
    else if (chosen >= 0 && rules[chosen]) input.value = label(rules[chosen]);
    chips.replaceChildren();
    examples.forEach(([zh, en], i) => {
      const b = element('button', '', t(zh, en));
      b.type = 'button';
      b.addEventListener('click', () => setExample(i));
      chips.append(b);
    });
    markExamples();
    showBook(expanded);
    outputRules();
  }
  function load() {
    if (loading || ready) return;
    loading = true;
    const script = document.createElement('script');
    script.src = 'js/rules.js';
    script.onload = () => {
      buildIndex();
      loading = false;
      ready = true;
      localize();
    };
    script.onerror = () => {
      loading = false;
      output.textContent = t('规则文件加载失败。', 'The rules could not load.');
      const retry = element('button', 'text-link', t('重新加载', 'Retry'));
      retry.type = 'button';
      retry.addEventListener('click', load);
      output.append(retry);
    };
    document.head.append(script);
  }
  toggle.addEventListener('click', () => {
    showBook(!expanded);
    SFX.play('tick');
  });
  function onInput() {
    example = chosen = -1;
    markExamples();
    outputRules();
  }
  input.addEventListener('input', (e) => {
    if (!e.isComposing) onInput();
  });
  input.addEventListener('compositionend', onInput);
  clear.addEventListener('click', () => {
    input.value = '';
    onInput();
    input.focus({ preventScroll: true });
  });
  document.addEventListener('studio:language', localize);
  document.addEventListener('studio:lab', (e) => {
    if (e.detail === 'decoder') load();
  });
  localize();
})();
