/* =========================================================
   鼠标系统 · 调优版（基于 agentworld 取景框与临界阻尼插值原理）
   原则：调优而非全删——恢复“一直跟随鼠标的四角取景框 + 遇目标吸附变形”；
   只去掉绿加号与整块绿面板覆盖，保留干净角标、轻取景边线与悬浮提示。
   红线：原生系统指针永不隐藏（绝不写 cursor: none）、绝不调用 pointer lock；
   鼠标移出窗口立即收起自绘层且不残留，可自由离开。
   1) 背景余晖层 .cur-trace：鼠标划过处点亮柔和青柠余晖，停留后渐隐恢复原色；
      不画加号、不画方格、不画荧光棒拖尾；痕迹钉在页面上随滚动自然移动；
      静止不生成新光。手机触屏轻触点亮柔光，无假光标。
   2) 取景框层 .cur-tc：平时围绕鼠标的小四角取景框；悬停链接、按钮、卡片、
      目录、标签时，框平滑变形吸附包住目标并显示 15px 提示标签。
   ========================================================= */

const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const traceCanvas = document.querySelector('[data-cur-trace]');
const tc = document.querySelector('[data-cur-tc]');

if (traceCanvas instanceof HTMLCanvasElement && tc) {
  const ctx = traceCanvas.getContext('2d');
  const html = document.documentElement;
  const body = document.body;
  const corners = [
    tc.querySelector('.cur-0'),
    tc.querySelector('.cur-1'),
    tc.querySelector('.cur-2'),
    tc.querySelector('.cur-3'),
  ].filter(Boolean);
  const labelEl = tc.querySelector('[data-cur-label]');
  const edgeEl = tc.querySelector('[data-cur-edge]');

  /* ---------- 背景余晖：网格热量 + 延迟保持 + 指数渐隐（不画格子、不加号） ---------- */
  const CELL = 34;
  const RADIUS = 128;
  const HOLD_MS = 680;
  const DECAY = 1.75;
  const PEAK_ALPHA = 56; // 柔和青柠底光，低于正文对比度，不喧宾夺主

  const off = document.createElement('canvas');
  const offCtx = off.getContext('2d');
  const field = new Map();

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let rafId = 0;
  let lastFrame = 0;
  let traceActive = false;

  function resizeTrace() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    traceCanvas.width = Math.round(vw * dpr);
    traceCanvas.height = Math.round(vh * dpr);
    traceCanvas.style.width = `${vw}px`;
    traceCanvas.style.height = `${vh}px`;
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    off.width = Math.ceil(vw / CELL) + 2;
    off.height = Math.ceil(vh / CELL) + 2;
  }

  function modalOpen() {
    return Boolean(document.querySelector('dialog[open]')) || Boolean(document.fullscreenElement);
  }

  function injectHeat(clientX, clientY, strength = 1) {
    const px = clientX;
    const py = clientY + window.scrollY;
    const now = performance.now();
    const r2 = RADIUS * RADIUS;
    const c0 = Math.floor((clientX - RADIUS) / CELL);
    const c1 = Math.ceil((clientX + RADIUS) / CELL);
    const r0 = Math.floor((clientY - RADIUS) / CELL);
    const r1 = Math.ceil((clientY + RADIUS) / CELL);
    for (let row = r0; row <= r1; row += 1) {
      const gy = row * CELL + CELL / 2 + window.scrollY;
      for (let col = c0; col <= c1; col += 1) {
        const gx = col * CELL + CELL / 2;
        const d2 = (gx - px) * (gx - px) + (gy - py) * (gy - py);
        if (d2 > r2) continue;
        const falloff = Math.pow(1 - Math.sqrt(d2) / RADIUS, 1.65) * strength;
        const key = `${col}:${row}`;
        const item = field.get(key) || { col, row, heat: 0, hitAt: now };
        item.heat = Math.min(1, Math.max(item.heat * 0.7, falloff));
        item.hitAt = now;
        field.set(key, item);
      }
    }
    wakeTrace();
  }

  function drawTrace(now) {
    rafId = 0;
    if (!ctx || !offCtx || !traceActive || document.hidden || modalOpen()) {
      if (modalOpen() || document.hidden) {
        field.clear();
        ctx?.clearRect(0, 0, vw, vh);
        traceActive = false;
      }
      return;
    }
    ctx.clearRect(0, 0, vw, vh);
    if (field.size > 0) {
      const ow = off.width;
      const oh = off.height;
      const img = offCtx.createImageData(ow, oh);
      const data = img.data;
      const scrollY = window.scrollY;
      let any = false;
      for (const [key, it] of field) {
        const age = now - it.hitAt;
        const level =
          age < HOLD_MS ? it.heat : it.heat * Math.exp(-DECAY * ((age - HOLD_MS) / 1000));
        if (level < 0.012) {
          field.delete(key);
          continue;
        }
        any = true;
        const visRow = Math.round((it.row * CELL + CELL / 2 - scrollY) / CELL - 0.5);
        if (visRow < -1 || visRow > oh || it.col < -1 || it.col > ow) continue;
        const idx = (visRow * ow + it.col) * 4;
        const a = Math.min(1, level) * PEAK_ALPHA;
        if (a > data[idx + 3]) {
          data[idx] = 200;
          data[idx + 1] = 238;
          data[idx + 2] = 88;
          data[idx + 3] = Math.round(a);
        }
      }
      if (any) {
        offCtx.putImageData(img, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(off, -CELL / 2, -((window.scrollY / CELL) % 1) * CELL - CELL / 2, ow * CELL, oh * CELL);
        ctx.restore();
      }
    }
    rafId = window.requestAnimationFrame(drawTrace);
  }

  function wakeTrace() {
    if (reducedMotion.matches || document.hidden || modalOpen()) return;
    traceActive = true;
    if (!rafId) rafId = window.requestAnimationFrame(drawTrace);
  }

  function sleepTrace(clearField = true) {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    traceActive = false;
    if (clearField) field.clear();
    ctx?.clearRect(0, 0, vw, vh);
  }

  /* ---------- 取景框目标识别：覆盖所有链接、按钮、卡片、目录与可交互元素 ---------- */
  const EXCLUDE_SELECTOR =
    'input, textarea, select, [contenteditable="true"], [data-cur-skip], video, canvas:not(.cur-trace)';

  // 大卡片 / 面板容器：框住整块更大气，但不叠大面积绿底
  const BIG_CARD_SELECTOR = [
    '[data-hero-card] .hero-card',
    '.work-entry',
    '.topic-card',
    '.contact-card',
    '.work-gallery',
    '.work-video-poster',
    '.next-project',
    '.archive-preview .exit-card',
    '.exit-card',
    '.home-games-line',
    '.cap-row',
    '.meta-card',
    '.gp-game',
  ].join(', ');

  // 轻量行内元素：顶部/左侧/页脚导航文字链接、按钮、标签、胶囊
  const LIGHT_SELECTOR = [
    'a',
    'button',
    'summary',
    '[role="button"]',
    '.tag',
    '.gp-pill',
    '.gp-sort-btn',
  ].join(', ');

  let pointer = { x: -200, y: -200 };
  let pointerInside = false;
  let targetInfo = null; // { el, label, pad, mode }
  let geom = null;
  let down = false;
  let tcRaf = 0;
  let tcLast = 0;
  let activeDialog = null;

  function isDisabled(el) {
    return el.matches(':disabled, [aria-disabled="true"], [hidden]');
  }

  function visibleRect(r) {
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw;
  }

  function cleanText(s) {
    return (s || '').replace(/\s+/g, ' ').trim();
  }

  function findTarget(under) {
    if (!(under instanceof Element)) return null;
    if (under.closest(EXCLUDE_SELECTOR)) return null;

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // 0) 显式指定了 data-cursor-label 的元素优先精确吸附
    const explicit = under.closest('[data-cursor-label]');
    if (explicit instanceof HTMLElement && !isDisabled(explicit) && !explicit.classList.contains('hero-card')) {
      const r = explicit.getBoundingClientRect();
      if (visibleRect(r)) {
        return {
          el: explicit,
          label: cleanText(explicit.getAttribute('data-cursor-label')),
          pad: 4,
          mode: 'box',
        };
      }
    }

    // 1) 作品主卡（首页 hero-card）：鼠标在卡内任何位置（除具体功能按钮外）都框住整张卡
    const heroCard = under.closest('.hero-card');
    if (heroCard instanceof HTMLElement) {
        const localBtn = under.closest('button, .card-action, .gallery-arrow, .hero-dot');
        const r = heroCard.getBoundingClientRect();
      if (!localBtn && visibleRect(r) && r.width < vw * 0.98) {
        const idx = cleanText(heroCard.querySelector('.hero-card-index')?.textContent || '');
        const title = cleanText(heroCard.querySelector('.hero-card-title')?.textContent || '').replace(/\s+/g, ' ');
        const lbl = idx && title ? `${idx} / ${title}` : title;
        return { el: heroCard, label: lbl.slice(0, 28), pad: 7, mode: 'card' };
      }
    }

    // 2) 其他大卡片（作品列表项、专题卡、联系卡、游戏行等）
    const card = under.closest(BIG_CARD_SELECTOR);
    if (card instanceof HTMLElement && !isDisabled(card)) {
      const actionBtn = under.closest('button, .card-action, .btn, .gp-pill, .gp-sort-btn');
      const r = card.getBoundingClientRect();
      if (!actionBtn && visibleRect(r) && r.width < vw * 0.98 && r.height < vh * 1.15) {
        const name = card.querySelector('h1, h2, h3, .hero-card-title, .work-entry-title, .gp-game-name')?.textContent;
        const lbl = cleanText(card.getAttribute('data-cursor-label') || name || '');
        return { el: card, label: lbl.slice(0, 26), pad: 6, mode: 'card' };
      }
    }

    // 3) 普通链接、按钮、可点击项
    const light = under.closest(LIGHT_SELECTOR);
    if (light instanceof HTMLElement && !isDisabled(light)) {
      const r = light.getBoundingClientRect();
      if (!visibleRect(r) || r.width < 6 || r.height < 6) return null;
      const cls = String(light.className || '');
      const isNav = Boolean(light.closest('.primary-nav, .page-toc, .side-nav, .gp-genre-nav, .fcol-links, .mobile-panel'));
      let text = cleanText(light.getAttribute('data-cursor-label') || light.getAttribute('aria-label') || light.textContent || '');
      if (light instanceof HTMLAnchorElement && light.target === '_blank' && !text.includes('↗')) {
        text += ' ↗';
      }
      if (text.length > 24) text = `${text.slice(0, 24)}…`;
      const wide = r.width > 260 || r.height > 96 || light.classList.contains('btn') || light.classList.contains('card-action') || light.classList.contains('gp-sort-btn');
      return {
        el: light,
        label: isNav ? cleanText(light.textContent).slice(0, 20) : text,
        pad: isNav ? 4 : wide ? 6 : 4,
        mode: wide ? 'box' : 'box',
        nav: isNav || cls.includes('toc-link'),
      };
    }

    return null;
  }

  function syncDialogMount() {
    const dlg = document.querySelector('dialog[open]');
    const nextParent = dlg || body;
    if (tc.parentElement !== nextParent) nextParent.appendChild(tc);
    activeDialog = dlg;
  }

  function paintTc(now) {
    tcRaf = 0;
    if (!pointerInside || !finePointer.matches || reducedMotion.matches || document.hidden) {
      hideTc();
      return;
    }
    if (activeDialog && !activeDialog.open) syncDialogMount();

    const dt = tcLast ? Math.min((now - tcLast) / 1000, 0.05) : 0.016;
    tcLast = now;
    // agentworld 临界阻尼插值；命中目标时稍稳，跟手移动时更灵敏
    const rate = targetInfo ? 22 : 34;
    const k = 1 - Math.exp(-rate * dt);

    let goal = null;
    let pad = 4;

    if (targetInfo && targetInfo.el.isConnected && !isDisabled(targetInfo.el)) {
      const r = targetInfo.el.getBoundingClientRect();
      if (visibleRect(r)) {
        pad = down ? Math.max(2, targetInfo.pad - 3) : targetInfo.pad;
        goal = {
          x: r.left - pad,
          y: r.top - pad,
          w: r.width + pad * 2,
          h: r.height + pad * 2,
        };
      } else {
        targetInfo = null;
      }
    }

    if (!goal) {
      // 未命中目标：回到围绕鼠标的跟随取景小框（边长 26px，按下收紧到 19px）
      const size = down ? 19 : 26;
      goal = { x: pointer.x - size / 2, y: pointer.y - size / 2, w: size, h: size };
      tc.classList.remove('is-targeting');
      if (edgeEl) {
        edgeEl.style.opacity = '0';
      }
      if (labelEl) labelEl.hidden = true;
    } else {
      tc.classList.add('is-targeting');
      const isCard = targetInfo.mode === 'card';
      if (edgeEl) {
        edgeEl.style.opacity = isCard ? '0.55' : '0.18';
        edgeEl.style.transform = `translate3d(${goal.x.toFixed(2)}px, ${goal.y.toFixed(2)}px, 0)`;
        edgeEl.style.width = `${goal.w.toFixed(2)}px`;
        edgeEl.style.height = `${goal.h.toFixed(2)}px`;
      }
      if (labelEl) {
        const text = targetInfo.label;
        if (text && !targetInfo.nav && (isCard || targetInfo.el.tagName === 'A' || targetInfo.el.getAttribute('data-cursor-label') || targetInfo.el.matches('button, .card-action, .gp-sort-btn, summary, [role="button"]'))) {
          labelEl.textContent = text;
          labelEl.hidden = false;
          const lw = labelEl.offsetWidth || 140;
          const lh = labelEl.offsetHeight || 34;
          let lx = goal.x;
          lx = Math.max(10, Math.min(vw - lw - 10, lx));
          let ly = goal.y - lh - 10;
          // 上方空间不足放到框内左下或下方，绝不挡系统光标所在位置
          if (ly < 68) {
            ly = goal.y + goal.h + 10;
            if (ly + lh > vh - 10) ly = goal.y + 8;
          }
          labelEl.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
        } else {
          labelEl.hidden = true;
        }
      }
    }

    // 不命中卡片时也隐藏取景细线（跟随态只有四个干净角标）
    if (!goal && edgeEl) edgeEl.style.opacity = '0';

    if (!geom) geom = { ...goal };
    for (const p of ['x', 'y', 'w', 'h']) {
      geom[p] += (goal[p] - geom[p]) * k;
    }

    // 角度钳制：按角标实际尺寸对齐四个顶点，无 margin 跳变
    const gw = Math.max(10, geom.w);
    const gh = Math.max(10, geom.h);
    const cw = corners[0]?.offsetWidth || 8;
    const ch = corners[0]?.offsetHeight || 8;
    const pts = [
      [geom.x, geom.y],
      [geom.x + gw - cw, geom.y],
      [geom.x + gw - cw, geom.y + gh - ch],
      [geom.x, geom.y + gh - ch],
    ];
    corners.forEach((c, i) => {
      c.style.transform = `translate3d(${pts[i][0].toFixed(2)}px, ${pts[i][1].toFixed(2)}px, 0)`;
    });
    if (edgeEl) {
      edgeEl.style.transform = `translate3d(${geom.x.toFixed(2)}px, ${geom.y.toFixed(2)}px, 0)`;
      edgeEl.style.width = `${gw.toFixed(2)}px`;
      edgeEl.style.height = `${gh.toFixed(2)}px`;
    }

    tc.classList.add('is-visible');

    // 持续刷新：跟随态要跟随 pointer，目标态在滚动/布局变化后持续贴合；仅在完全静止且未命中时停帧
    const settled =
      Boolean(targetInfo) &&
      Math.abs(goal.x - geom.x) < 0.2 &&
      Math.abs(goal.y - geom.y) < 0.2 &&
      Math.abs(goal.w - geom.w) < 0.2 &&
      Math.abs(goal.h - geom.h) < 0.2;
    if (!settled) {
      tcRaf = window.requestAnimationFrame(paintTc);
    } else {
      tcLast = 0;
    }
  }

  function wakeTc() {
    if (!tcRaf && !reducedMotion.matches && finePointer.matches) {
      tcLast = 0;
      tcRaf = window.requestAnimationFrame(paintTc);
    }
  }

  function hideTc() {
    tc.classList.remove('is-visible', 'is-targeting', 'is-down');
    if (labelEl) labelEl.hidden = true;
    if (edgeEl) edgeEl.style.opacity = '0';
    targetInfo = null;
    geom = null;
    if (tcRaf) window.cancelAnimationFrame(tcRaf);
    tcRaf = 0;
    tcLast = 0;
    if (tc.parentElement !== body) body.appendChild(tc);
  }

  /* ---------- 事件绑定 ---------- */
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') {
      if (reducedMotion.matches) return;
      if (e.buttons || e.pressure > 0) injectHeat(e.clientX, e.clientY, 0.55);
      return;
    }
    if (!finePointer.matches) return;
    vw = window.innerWidth;
    vh = window.innerHeight;
    if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= vw - 1 || e.clientY >= vh - 1) {
      pointerInside = false;
      hideTc();
      return;
    }
    pointerInside = true;
    pointer = { x: e.clientX, y: e.clientY };
    targetInfo = findTarget(document.elementFromPoint(e.clientX, e.clientY));
    syncDialogMount();
    wakeTc();
    if (!modalOpen()) injectHeat(e.clientX, e.clientY, 1);
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      if (!reducedMotion.matches) injectHeat(e.clientX, e.clientY, 1.0);
      return;
    }
    down = true;
    tc.classList.add('is-down');
    pointerInside = true;
    pointer = { x: e.clientX, y: e.clientY };
    targetInfo = findTarget(document.elementFromPoint(e.clientX, e.clientY));
    syncDialogMount();
    wakeTc();
  }, { passive: true });

  window.addEventListener('pointerup', (e) => {
    down = false;
    tc.classList.remove('is-down');
    if (e.pointerType !== 'touch' && pointerInside) {
      targetInfo = findTarget(document.elementFromPoint(e.clientX, e.clientY));
    }
    wakeTc();
  }, { passive: true });

  // 鼠标移出窗口：立即收起取景框，原生指针从未被隐藏，可自由离开窗口
  const isMouseEvent = (e) => !e || !e.pointerType || e.pointerType === 'mouse';
  document.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget && isMouseEvent(e)) {
      pointerInside = false;
      hideTc();
      wakeTrace();
    }
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', (e) => {
    if (isMouseEvent(e)) {
      pointerInside = false;
      hideTc();
      wakeTrace();
    }
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', (e) => {
    if (isMouseEvent(e)) {
      pointerInside = false;
      hideTc();
      wakeTrace();
    }
  }, { passive: true });
  window.addEventListener('blur', () => {
    down = false;
    pointerInside = false;
    hideTc();
    sleepTrace(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pointerInside = false;
      hideTc();
      sleepTrace(true);
    }
  });

  window.addEventListener('scroll', () => {
    if (pointerInside) {
      targetInfo = findTarget(document.elementFromPoint(pointer.x, pointer.y));
      wakeTc();
    }
    if (traceActive) wakeTrace();
  }, { passive: true });

  window.addEventListener('resize', () => {
    resizeTrace();
    if (pointerInside) {
      targetInfo = findTarget(document.elementFromPoint(pointer.x, pointer.y));
      wakeTc();
    }
  }, { passive: true });

  document.addEventListener('fullscreenchange', () => {
    hideTc();
    if (document.fullscreenElement) sleepTrace(true);
  });

  const classObs = new MutationObserver(() => {
    if (modalOpen()) sleepTrace(true);
    if (pointerInside) {
      syncDialogMount();
      targetInfo = findTarget(document.elementFromPoint(pointer.x, pointer.y));
      wakeTc();
    }
  });
  classObs.observe(html, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('close', () => {
    syncDialogMount();
    if (pointerInside) {
      targetInfo = findTarget(document.elementFromPoint(pointer.x, pointer.y));
      wakeTc();
    }
  }, true);

  finePointer.addEventListener('change', (e) => {
    if (!e.matches) {
      hideTc();
      sleepTrace(true);
    }
  });
  reducedMotion.addEventListener('change', (e) => {
    if (e.matches) {
      hideTc();
      sleepTrace(true);
    }
  });

  resizeTrace();
}
