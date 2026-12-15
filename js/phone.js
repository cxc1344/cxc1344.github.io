/* BotHive — all phone states and terminal output stay in this page. */
(() => {
  'use strict';
  const { $, $$, t, reduce, clamp, icon, SFX, moveFocus } = Studio;
  const { lerp, sdRoundedBox, sampleBilinear } = Studio.physics;
  const phone = $('#phone'),
    column = $('.phone-col'),
    caps = $$('.cap');
  phone.removeAttribute('inert');
  const screens = $$('.scr', phone),
    dock = $('.app-dock'),
    droplet = $('.droplet');
  const tabs = $$('[data-dock]'),
    tour = $('#phone-tour');
  const small = matchMedia('(max-width:700px)');
  let step = 0,
    manual = false,
    visible = false,
    playing = false,
    timer = 0;
  let selected = 0,
    x = 0,
    vx = 0,
    target = 0,
    scale = 1,
    finger = null,
    spring = 0;
  let verdict = null,
    taken = false;

  /* Both the swelled and the released droplet carry momentum across tabs. */
  function animateDock() {
    spring = 0;
    const dx = target - x;
    vx = (vx + dx * (finger ? 0.46 : 0.25)) * (finger ? 0.56 : 0.67);
    x += vx;
    const goal = finger ? 1.13 : 1;
    scale = lerp(scale, goal, 0.26);
    const settle =
      reduce.matches ||
      !visible ||
      (Math.abs(dx) < 0.0015 && Math.abs(vx) < 0.0015 && Math.abs(scale - goal) < 0.002);
    if (settle) {
      x = target;
      vx = 0;
      scale = goal;
    }
    const stretch = reduce.matches ? 0 : Math.min(0.33, Math.abs(vx) * 0.42);
    droplet.style.transform =
      'translateX(' + x * 100 + '%) scale(' + (scale + stretch) + ',' + (scale - 0.48 * stretch) + ')';
    if (!settle) spring = requestAnimationFrame(animateDock);
  }
  function destination(value) {
    target = clamp(value, 0, 3);
    if (!spring) spring = requestAnimationFrame(animateDock);
  }
  function activate(index) {
    selected = index;
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(index === i)));
    destination(index);
  }
  function at(clientX) {
    const box = dock.getBoundingClientRect();
    return clamp(((clientX - box.left - box.width * 0.016) / (box.width * 0.968)) * 4 - 0.5, 0, 3);
  }
  dock.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    stopTour();
    finger = { id: e.pointerId, start: e.clientX, drag: false, sel: selected };
    dock.classList.add('pressed');
    destination(at(e.clientX));
  });
  dock.addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    if (!finger.drag && Math.abs(e.clientX - finger.start) > 5) {
      finger.drag = true;
      dock.setPointerCapture(e.pointerId);
    }
    if (!finger.drag) return;
    const p = at(e.clientX);
    destination(p);
    if (Math.round(p) !== finger.sel) {
      finger.sel = Math.round(p);
      SFX.play('tick');
    }
  });
  function release(e) {
    // Touch capture moves from the pressed child to the drag surface.
    if (e.type === 'lostpointercapture' && e.target !== dock) return;
    if (!finger || e.pointerId !== finger.id) return;
    const active = finger.drag && e.type === 'pointerup';
    finger = null;
    dock.classList.remove('pressed');
    if (active) openTab(Math.round(at(e.clientX)));
    else destination(selected);
  }
  for (const ev of ['pointercancel', 'pointerup', 'lostpointercapture']) document.addEventListener(ev, release);
  function openTab(index) {
    stopTour();
    manual = true;
    SFX.play('glass');
    switchScene([0, 7, 5, 8][index]);
  }
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => openTab(i));
    b.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? 3 : (i + (e.key === 'ArrowRight' ? 1 : 3)) % 4;
      tabs[next].focus({ preventScroll: true });
      openTab(next);
    });
  });

  function switchScene(next) {
    const focusInside = screens[step].contains(document.activeElement);
    if (manual) manualAt = scrollY;
    step = next;
    phone.dataset.step = step;
    caps.forEach((b) => {
      const on = +b.dataset.step === step;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('on', on);
      $('.cap-detail', b.parentElement).setAttribute('aria-hidden', String(!on));
    });
    screens.forEach((screen, i) => {
      screen.hidden = i !== step;
    });
    const screen = screens[step];
    screen.scrollTop = 0;
    if (focusInside) moveFocus($('h3', screen));
    if (!reduce.matches && visible) {
      screen.animate(
        [
          { opacity: 0.45, translate: '0 8px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 314, easing: 'cubic-bezier(.16,.78,.22,1)' }
      );
    }
    activate([0, 0, 3, 1, 1, 2, 3, 1, 3][step]);
    if (step === 6) kickLens();
  }

  function tourLabel() {
    $('span', tour).textContent = playing ? t('暂停', 'Pause') : t('轮播', 'Tour');
    tour.setAttribute('aria-pressed', String(playing));
    tour.title = playing ? t('暂停场景轮播', 'Pause the tour') : t('自动演示六个场景', 'Play the six-scene tour');
  }
  const inView = () => visible && !document.hidden && !$('dialog[open]');
  function queue() {
    clearTimeout(timer);
    if (playing && inView())
      timer = setTimeout(() => {
        if (!inView()) return;
        switchScene((step % 6) + 1);
        queue();
      }, 5100);
  }
  function stopTour() {
    playing = false;
    queue();
    tourLabel();
  }
  tour.addEventListener('click', () => {
    playing = !playing;
    manual = true;
    if (playing) switchScene(step > 5 ? 1 : step + 1);
    tourLabel();
    queue();
    SFX.play('tick');
  });
  for (const b of $$('[data-phone]'))
    b.addEventListener('click', () => {
      manual = true;
      stopTour();
      SFX.play('tick');
      switchScene(+b.dataset.phone);
    });
  // Keyboard focus and controls in a sticky column can cause a browser scroll.
  // Rebase on every interaction, including those that don't navigate to a new screen.
  function takeControl() {
    manual = true;
    manualAt = scrollY;
    stopTour();
  }
  phone.addEventListener('pointerdown', takeControl);
  phone.addEventListener('keydown', takeControl);
  for (const b of caps)
    b.addEventListener('click', () => {
      takeControl();
      switchScene(+b.dataset.step);
      SFX.play('tick');
      const r = phone.getBoundingClientRect();
      if (r.top < $('.masthead').offsetHeight - 12 || r.top > innerHeight * 0.4) {
        // Keep the selected feature visible while returning from below the phone.
        recenter = true;
        phone.scrollIntoView({ block: 'start', behavior: reduce.matches ? 'instant' : 'smooth' });
        finishRecenter();
      }
    });
  function resume() {
    column.classList.toggle('seen', inView());
    queue();
    if (inView() && step === 6) kickLens();
  }
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      resume();
    },
    { threshold: 0.14 }
  ).observe(phone);
  document.addEventListener('visibilitychange', resume);
  const dialogs = new MutationObserver(resume);
  $$('dialog').forEach((d) => dialogs.observe(d, { attributes: true, attributeFilter: ['open'] }));
  // The feature list and demonstration stay together as the visitor scrolls.
  // Compute the step from a stable track, independent of accordion height.
  const track = $('#caps');
  const story = matchMedia('(min-width:701px) and (min-height:660px) and (prefers-reduced-motion:no-preference)');
  let scrollFrame = 0,
    manualAt = 0,
    recenter = false,
    settleTimer = 0;
  function finishRecenter() {
    if (!recenter) return;
    manualAt = scrollY;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      recenter = false;
    }, 160);
  }
  function scrollScene() {
    scrollFrame = 0;
    if (Studio.pageName() !== 'bothive' || !story.matches || playing || finger || moving) return;
    if (manual && Math.abs(scrollY - manualAt) < Math.max(120, innerHeight * 0.18)) return;
    const pinnedTop = parseFloat(getComputedStyle(column).top);
    const bottomGap = Math.max(0, innerHeight - pinnedTop - column.offsetHeight);
    const travel = Math.max(300, track.offsetHeight - column.offsetHeight - bottomGap);
    const passed = pinnedTop - track.getBoundingClientRect().top;
    const progress = passed / travel;
    const next =
      passed < -Math.min(innerHeight * 0.31, 315)
        ? 0
        : progress < 0.06
          ? 1
          : Math.min(6, 2 + Math.floor((progress - 0.06) / 0.19));
    if (manual && next === 0) return;
    manual = false;
    if (step !== next) switchScene(next);
  }
  function scheduleScene() {
    finishRecenter();
    if (!scrollFrame && story.matches && Studio.pageName() === 'bothive')
      scrollFrame = requestAnimationFrame(scrollScene);
  }
  addEventListener('scroll', scheduleScene, { passive: true });
  addEventListener('resize', scheduleScene, { passive: true });
  story.addEventListener('change', scheduleScene);
  document.addEventListener('studio:route', ({ detail: { page, id, oldPage } }) => {
    if (page !== 'bothive') {
      stopTour();
      return;
    }
    if (id === 'bothive' && (oldPage !== page || !manual)) {
      stopTour();
      manual = false;
      switchScene(0);
    }
    if (id === 'caps') {
      manual = !story.matches;
      stopTour();
      switchScene(1);
    }
    scheduleScene();
    syncPill(true);
  });

  const handoff = $('#handoff'),
    note = $('#handoff-note');
  function showBrowser() {
    handoff.innerHTML = (taken ? icon('play') : icon('pause')) + '<span></span>';
    $('span', handoff).textContent = taken ? t('交还 AI', 'Return to AI') : t('接管浏览器', 'Take over');
    handoff.setAttribute('aria-pressed', String(taken));
    note.textContent = taken
      ? t('你已接管，AI 暂停操作。', 'You have control. The bot is paused.')
      : t('研究员正在查看工作室首页。', 'Researcher is viewing the homepage.');
    $('.p-leaf').classList.toggle('mine', taken);
  }
  handoff.addEventListener('click', () => {
    taken = !taken;
    SFX.play('tick');
    showBrowser();
  });
  const approveButtons = $$('[data-verdict]'),
    retry = $('#retryApproval');
  function showApproval() {
    const text =
      verdict === null
        ? t('模拟审批，不会写入文件。', 'Demo only. No files are changed.')
        : verdict === 'yes'
          ? t('已允许这一次操作。', 'Approved for this action only.')
          : t('已拒绝，原文件保持不变。', 'Blocked. The original file is unchanged.');
    $('#approval-note').textContent = text;
    approveButtons.forEach((b) => {
      b.disabled = !!verdict;
    });
    retry.hidden = !verdict;
  }
  approveButtons.forEach((b) =>
    b.addEventListener('click', () => {
      verdict = b.dataset.verdict;
      SFX.play(verdict === 'yes' ? 'ok' : 'tick');
      showApproval();
      retry.focus({ preventScroll: true });
    })
  );
  retry.addEventListener('click', () => {
    verdict = null;
    showApproval();
    approveButtons[0].focus({ preventScroll: true });
  });
  $('#provenance').addEventListener('click', function () {
    const source = $('#p-source');
    source.hidden = !source.hidden;
    this.setAttribute('aria-expanded', String(!source.hidden));
    SFX.play('glass');
  });
  if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
    phone.addEventListener('pointermove', (e) => {
      if (reduce.matches || finger || step === 6 || small.matches) return;
      const box = phone.getBoundingClientRect();
      phone.style.transform =
        'perspective(1250px) rotateX(' +
        ((e.clientY - box.top) / box.height - 0.5) * -4 +
        'deg) rotateY(' +
        ((e.clientX - box.left) / box.width - 0.5) * 5 +
        'deg)';
    });
    phone.addEventListener('pointerleave', () => {
      phone.style.transform = '';
    });
  }

  /* A signed-distance lens with separate RGB samples for edge dispersion. */
  const lens = $('#phoneGlass'),
    ctx = lens.getContext('2d');
  const bg = document.createElement('canvas'),
    w = (bg.width = lens.width),
    h = (bg.height = lens.height);
  const layer = bg.getContext('2d', { willReadFrequently: true });
  let source = null,
    panel = null,
    lx = w * 0.5,
    ly = h * 0.51,
    tx = lx,
    ty = ly,
    moving = null,
    lensFrame = 0;
  const bw = 94,
    bh = 58,
    br = 46;
  function backdrop() {
    const grad = layer.createLinearGradient(65, 0, 251, h);
    grad.addColorStop(0, '#211527');
    grad.addColorStop(0.36, '#632e62');
    grad.addColorStop(0.64, '#e76637');
    grad.addColorStop(1, '#ffca43');
    layer.fillStyle = grad;
    layer.fillRect(0, 0, w, h);
    for (let j = 0; j < 25; ++j) {
      layer.beginPath();
      layer.ellipse(w * 0.82, h * 0.35, 10 + 16 * j, 15 + 20 * j, 0.32, 0, 2 * Math.PI);
      layer.strokeStyle = j % 5 ? '#fff0f23b' : '#ffe4a685';
      layer.lineWidth = j % 5 ? 1.4 : 2.75;
      layer.stroke();
    }
    layer.fillStyle = '#fff9ec';
    layer.textAlign = 'center';
    layer.font = '700 95px Geist,sans-serif';
    layer.fillText('Glass', w / 2, 237);
    layer.font = '500 18px "Geist Mono",monospace';
    layer.fillText('BotHive  /  0.9.1', w / 2, 273);
    source = layer.getImageData(0, 0, w, h).data;
    panel = ctx.createImageData(bw * 2 + 6, bh * 2 + 6);
  }
  function kickLens() {
    if (!lensFrame && step === 6 && inView()) lensFrame = requestAnimationFrame(renderLens);
  }
  function renderLens() {
    lensFrame = 0;
    if (step !== 6 || !inView()) return;
    if (!source) backdrop();
    const k = reduce.matches ? 1 : 0.31;
    lx = lerp(lx, tx, k);
    ly = lerp(ly, ty, k);
    const x0 = Math.round(lx) - bw - 3,
      y0 = Math.round(ly) - bh - 3;
    const pixels = panel.data;
    for (let y = y0; y < y0 + panel.height; y++) {
      const dy = y - ly;
      for (let x = x0; x < x0 + panel.width; x++) {
        const dir = x - lx;
        const d = sdRoundedBox(dir, dy, bw, bh, br);
        const index = ((y - y0) * panel.width + x - x0) * 4;
        if (d > 1.25) {
          const base = (y * w + x) * 4;
          pixels[index] = source[base];
          pixels[index + 1] = source[base + 1];
          pixels[index + 2] = source[base + 2];
          pixels[index + 3] = 255;
          continue;
        }
        const edge = clamp(1 + d / 23, 0, 1),
          e2 = edge * edge;
        const gx = sdRoundedBox(dir + 1, dy, bw, bh, br) - sdRoundedBox(dir - 1, dy, bw, bh, br);
        const gy = sdRoundedBox(dir, dy + 1, bw, bh, br) - sdRoundedBox(dir, dy - 1, bw, bh, br);
        const length = Math.hypot(gx, gy) + 0.00001;
        const nx = gx / length,
          ny = gy / length;
        const bend = 3 + 17 * e2 * edge,
          xx = x - dir * 0.16 * (1 - e2),
          yy = y - dy * 0.16 * (1 - e2);
        const fr = e2 * edge;
        const spec =
          Math.pow(Math.max(0, -nx * 0.45 - ny * 0.89), 3) * fr * 190 +
          Math.pow(Math.max(0, nx * 0.35 + ny * 0.92), 2.6) * fr * 85;
        for (let c = 0; c < 3; c++) {
          const ch = bend * (1.15 - c * 0.15);
          pixels[index + c] =
            sampleBilinear(source, w, h, xx - nx * ch, yy - ny * ch, c) * (1.06 + c * 0.015) + 9 + c * 3 + spec;
        }
        pixels[index + 3] = 255;
      }
    }
    ctx.drawImage(bg, 0, 0);
    ctx.putImageData(panel, x0, y0);
    ctx.beginPath();
    ctx.roundRect(lx - bw, ly - bh, bw * 2, bh * 2, br);
    ctx.strokeStyle = '#ffffffbd';
    ctx.lineWidth = 1.9;
    ctx.stroke();
    if (Math.abs(lx - tx) + Math.abs(ly - ty) > 0.09) kickLens();
  }
  function moveLens(x, y) {
    tx = clamp(x, bw + 3, w - bw - 3);
    ty = clamp(y, bh + 3, h - bh - 3);
    kickLens();
  }
  function toLens(e) {
    const r = lens.getBoundingClientRect();
    moveLens(((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h);
  }
  lens.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    moving = e.pointerId;
    lens.setPointerCapture(moving);
    toLens(e);
    SFX.play('glass');
  });
  lens.addEventListener('pointermove', (e) => {
    if (e.pointerId === moving) toLens(e);
  });
  lens.addEventListener('lostpointercapture', () => {
    moving = null;
  });
  lens.addEventListener('keydown', (e) => {
    if (!['Home', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Home') return moveLens(w / 2, h / 2);
    moveLens(
      tx + (e.key === 'ArrowRight' ? 18 : e.key === 'ArrowLeft' ? -18 : 0),
      ty + (e.key === 'ArrowDown' ? 18 : e.key === 'ArrowUp' ? -18 : 0)
    );
  });

  /* The four buttons only select local text. No executable shell or request. */
  const bar = $('#cmdBar'),
    pill = $('#cmdPill'),
    out = $('#out');
  const commands = $$('button', bar);
  let command = 'whoami',
    denied = false,
    pillFrame = 0;
  const pos = [0, 0, 0, 0],
    goal = [0, 0, 0, 0],
    speed = [0, 0, 0, 0];
  function positionPill() {
    pill.style.width = Math.max(16, pos[1] - pos[0]) + 'px';
    pill.style.height = pos[3] + 'px';
    pill.style.transform = 'translate3d(' + pos[0] + 'px,' + pos[2] + 'px,0)';
  }
  function springPill() {
    pillFrame = 0;
    let error = 0;
    const right = goal[1] >= pos[1];
    for (let i = 0; i < 4; i++) {
      const k = i > 1 ? 0.17 : (i === 1) === right ? 0.27 : 0.125;
      speed[i] = (speed[i] + (goal[i] - pos[i]) * k) * 0.66;
      pos[i] += speed[i];
      error += Math.abs(goal[i] - pos[i]) + Math.abs(speed[i]);
    }
    positionPill();
    if (error > 0.25 && !reduce.matches) pillFrame = requestAnimationFrame(springPill);
    else syncPill(true);
  }
  function syncPill(instant) {
    const b = $('[aria-pressed=true]', bar);
    if (!b || !b.offsetWidth) return;
    goal[0] = b.offsetLeft;
    goal[1] = goal[0] + b.offsetWidth;
    goal[2] = b.offsetTop;
    goal[3] = b.offsetHeight;
    pill.style.backgroundColor = command === 'rm' ? '#ff907c' : '#ffcb48';
    if (instant || reduce.matches) {
      cancelAnimationFrame(pillFrame);
      pillFrame = 0;
      for (let i = 0; i < 4; i++) {
        pos[i] = goal[i];
        speed[i] = 0;
      }
      positionPill();
    } else if (!pillFrame) pillFrame = requestAnimationFrame(springPill);
  }
  function renderOut(instant = false) {
    const demo = {
      whoami: [
        'bot',
        t('每只 Bot 都有单独的工作目录和记忆。', 'Each bot has its own working directory and memory.'),
      ],
      ls: [
        'documents/   downloads/   projects/\nskills/      .memory.db',
        t('打开沙盒文件柜，可以把文件导出到手机。', 'Use the file cabinet to export files to your phone.'),
      ],
      apt: [
        'Reading package lists… Done\npython3 is already the newest version (3.12.3).',
        t('Python 已就绪，可以运行脚本。', 'Python is ready to run your scripts.'),
      ],
      rm: denied
        ? [t('已拒绝执行，文件保持不变。', 'Blocked. No files were changed.'), '']
        : [
            t('检测到删除工作目录的请求。', 'Request to delete the working directory.'),
            t('审批卡已拦截，等待你决定。', 'The approval card has paused this action.'),
          ],
    };
    commands.forEach((b) => b.setAttribute('aria-pressed', String(command === b.dataset.c)));
    const line = $('[aria-pressed=true]', bar).textContent;
    const [answer, comment] = demo[command];
    out.replaceChildren();
    function add(text, cls) {
      const row = document.createElement('div');
      row.className = cls;
      row.textContent = text;
      out.append(row);
    }
    add('$ ' + line, command === 'rm' ? 'prompt warn' : 'prompt');
    add(answer, denied ? 'response success' : 'response');
    if (comment) add(comment, 'description');
    if (command === 'rm' && !denied) {
      const block = document.createElement('button');
      block.type = 'button';
      block.id = 'deny';
      block.textContent = t('拒绝执行', 'Block request');
      block.addEventListener('click', () => {
        SFX.play('ok');
        denied = true;
        renderOut(true);
        $('[aria-pressed=true]', bar).focus({ preventScroll: true });
      });
      out.append(block);
    }
    syncPill(instant);
    if (!instant && !reduce.matches)
      out.animate(
        [
          { opacity: 0.3, translate: '0 6px' },
          { opacity: 1, translate: '0 0' },
        ],
        { duration: 240, easing: 'ease-out' }
      );
  }
  commands.forEach((b) =>
    b.addEventListener('click', () => {
      command = b.dataset.c;
      denied = false;
      SFX.play(command === 'rm' ? 'metal' : 'tick');
      renderOut();
    })
  );
  const sizeWatcher = new ResizeObserver(() => syncPill(true));
  [bar, ...commands].forEach((el) => sizeWatcher.observe(el));
  function translate() {
    showApproval();
    showBrowser();
    tourLabel();
    renderOut(true);
  }
  document.addEventListener('studio:language', translate);
  translate();
  switchScene(0);
})();
