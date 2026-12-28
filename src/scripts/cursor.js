/* ==========================================================================
   取景框光标 · 双层快门架构（正式页与 Lab 完全同一份，全站统一）
   设计目标：干净、跟手、远程桌面低帧率下依然清晰、绝不乱飞、绝不重复按钮文案。

   层 1「随身小框 cur-follow」（跟着鼠标走）：
     - 固定 24×24 的四个 2px L 角，中心永远精确等于系统鼠标坐标（零插值、零滞后、从不飞到别的元素上）。
     - 常态：鲜绿色四角。
     - 悬停在真可执行目标上：四角向外轻张到 28px 并提亮。
     - 按住真可执行目标：四角向内清脆收缩到 16px（快门锁紧感）并保持鲜绿；松手在鼠标原地扩散一圈细绿环。
     - 按住目录/不可点击/空白：向内收缩到 16px 并变纯白色（普通/无效点击），松手无环立即执行原生行为。

   层 2「目标预览外框 cur-target」（框在目标上，纯预览）：
     - 只在悬停「真可执行行动（按钮 / 跳转链接 / 可点卡片 / 可放大图）」时出现，平滑贴合目标外轮廓（1px 细绿框 + 四角短 L 线）。
     - 目录悬停只给轻虚线外框（按住小框变白、松手无环、立即原生滚动）。
     - 绝不弹任何文字标签、绝不出现勾、绝不画背景底板或涂抹光晕。

   点击脉冲环（只在鼠标指尖位置原地扩散）：
     - 每次有效点击只生成 1 个直径从 26px 扩到 68px 的细线圆环（260ms 消散），最多同时存在 2 个，旧的自动提前移除。
     - 无论多快连点，都只在鼠标指尖原地小小一圈散开，绝不会在屏幕上飞来飞去。
   系统鼠标始终显示、从不隐藏、不用 Pointer Lock；所有跳转一律 0ms 立即原生执行。
   ========================================================================== */

const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const oldTc = document.querySelector('[data-cur-tc]');
if (oldTc) oldTc.remove();

if (finePointer.matches) {
  const follow = document.createElement('div');
  follow.className = 'cur-follow';
  follow.setAttribute('aria-hidden', 'true');
  follow.innerHTML = '<i class="cf-c cf-0"></i><i class="cf-c cf-1"></i><i class="cf-c cf-2"></i><i class="cf-c cf-3"></i>';

  const targetBox = document.createElement('div');
  targetBox.className = 'cur-target';
  targetBox.setAttribute('aria-hidden', 'true');
  targetBox.innerHTML = '<i class="ct-c ct-0"></i><i class="ct-c ct-1"></i><i class="ct-c ct-2"></i><i class="ct-c ct-3"></i>';

  document.body.append(follow, targetBox);

  const EXCLUDE_SELECTOR = 'input:not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"], [data-cur-skip]';
  const NAV_SELECTOR = [
    '.side-nav', '.work-side-nav', '.page-toc', '.rl-sidenav', '.gp-side-nav',
    '.archive-side-nav', '.primary-nav', '.fcol-links', '.mobile-panel',
    '.breadcrumb', '.home-quick-links', '.lab-tabs', '[data-cur-nav]',
  ].join(', ');

  const ACTION_CARD_SELECTOR = [
    '.work-entry', '.hp-vcard', '.hp-pcard', '.next-project', '.cl-card-link',
  ].join(', ');

  const DRAG_THRESHOLD = 8;
  let px = -200;
  let py = -200;
  let inside = false;
  let target = null;
  let down = false;
  let downMode = 'inert';
  let downStart = null;
  let movedAway = false;
  let suppressClickUntil = 0;
  let whiteHoldUntil = 0;
  let whiteHoldTimer = 0;
  let whiteHoldRect = null;

  let tGeom = null;
  let rafId = 0;
  let lastFrame = 0;
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let activeDialog = null;
  const activeRings = [];
  let cursorStolenByBuddy = false;
  let buddyCursorPos = null;

  function isHiddenOrDisabled(el) {
    if (!(el instanceof HTMLElement)) return true;
    if (el.matches(':disabled, [aria-disabled="true"], [hidden]')) return true;
    if (el.closest('[hidden]')) return true;
    const r = el.getBoundingClientRect();
    return r.width < 6 || r.height < 6 || r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth;
  }

  function findTarget(under) {
    if (!(under instanceof Element)) return null;
    if (under.closest(EXCLUDE_SELECTOR)) return null;
    vw = window.innerWidth;
    vh = window.innerHeight;

    const interactive = under.closest('a[href], button, summary, [role="button"], [data-cur-action]');
    if (interactive instanceof HTMLElement && !isHiddenOrDisabled(interactive)) {
      if (interactive.closest(NAV_SELECTOR) && !interactive.classList.contains('btn') && !interactive.classList.contains('float-nav-btn')) {
        return { el: interactive, kind: 'nav', pad: 3 };
      }
      if (interactive.matches('a[href]')) {
        const hrefAttr = interactive.getAttribute('href') || '';
        if (hrefAttr.startsWith('#')) return { el: interactive, kind: 'nav', pad: 3 };
        return { el: interactive, kind: 'action', pad: 5 };
      }
      return { el: interactive, kind: 'action', pad: 5 };
    }

    const card = under.closest(ACTION_CARD_SELECTOR);
    if (card instanceof HTMLElement && !isHiddenOrDisabled(card)) {
      const mainLink = card.querySelector('.card-action-detail, a.btn-primary, h2 a[href], h3 a[href], a[href]') || (card.matches('a[href]') ? card : null);
      if (mainLink) {
        const r = card.getBoundingClientRect();
        if (r.width < vw * 0.97) return { el: card, kind: 'action', pad: 6 };
      }
    }

    const gallery = under.closest('.work-gallery, .work-video-poster');
    if (gallery instanceof HTMLElement && !isHiddenOrDisabled(gallery)) {
      return { el: gallery, kind: 'action', pad: 5 };
    }

    const img = under instanceof HTMLImageElement ? under : under.closest('img');
    if (img instanceof HTMLImageElement && !isHiddenOrDisabled(img)) {
      const r = img.getBoundingClientRect();
      if (r.width >= 90 && r.height >= 56 && !img.closest('a, button, dialog, .rl-pdf-view, .lb-stage, .pdf-dialog')) {
        return { el: img, kind: 'action', pad: 5 };
      }
    }

    // 非按钮/链接的普通文本块与小标签块：允许悬停框选，点击给白色外框反馈，绝不触发跳转
    const TEXT_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'LI', 'BLOCKQUOTE', 'FIGCAPTION', 'DT', 'DD', 'STRONG', 'SPAN']);
    const textNode = under.closest('p, h1, h2, h3, h4, h5, li, blockquote, figcaption, .tag, .kicker, .hp-kind-tag, .hp-pcard-meta, .hp-vcard-meta, [data-buddy-frame]');
    if (textNode instanceof HTMLElement && !isHiddenOrDisabled(textNode)) {
      if (!textNode.closest('a, button, summary, [role="button"], [data-pdf-open], [data-video-open], .pdf-dialog-actions, .cur-target, .cur-follow')) {
        const r = textNode.getBoundingClientRect();
        if (r.width >= 18 && r.width <= vw * 0.96 && r.height >= 12) {
          return { el: textNode, kind: 'frame', pad: 5 };
        }
      }
    }
    if (TEXT_TAGS.has(under.tagName) && under instanceof HTMLElement && !under.closest('a, button, [role="button"], [data-pdf-open], [data-video-open]')) {
      const r = under.getBoundingClientRect();
      if (r.width >= 18 && r.height >= 12 && r.width <= vw * 0.96) return { el: under, kind: 'frame', pad: 5 };
    }

    return { el: null, kind: 'inert', pad: 0 };
  }

  function ensureInTopLayer() {
    const dlg = document.querySelector('dialog[open]');
    const host = dlg || document.body;
    if (activeDialog !== (dlg || null)) {
      activeDialog = dlg || null;
      if (follow.parentElement !== host) host.append(follow, targetBox);
    }
  }

  function syncClasses() {
    const isHoverAction = !down && target && target.kind === 'action';
    follow.classList.toggle('is-hover-action', Boolean(isHoverAction));
    follow.classList.toggle('is-down-action', Boolean(down && !movedAway && downMode === 'action'));
    follow.classList.toggle('is-down-inert', Boolean(down && !movedAway && downMode !== 'action'));
    follow.classList.toggle('is-visible', inside);
    const whiteActive = Boolean((down && !movedAway && downMode === 'frame') || whiteHoldUntil > performance.now());
    const showTarget = Boolean(target && target.el && (target.kind === 'action' || target.kind === 'nav' || target.kind === 'frame'));
    const downOnFrame = down && !movedAway && downMode === 'frame';
    targetBox.classList.toggle('is-visible', Boolean((inside && (!down || downOnFrame) && (showTarget || whiteActive)) || whiteHoldUntil > performance.now()));
    targetBox.classList.toggle('is-nav', Boolean(target && target.kind === 'nav' && !whiteActive));
    targetBox.classList.toggle('is-frame', Boolean((target && target.kind === 'frame') || whiteActive));
    targetBox.classList.toggle('is-white', whiteActive);
    targetBox.classList.toggle('is-dragging-off', Boolean(down && movedAway));
  }

  function computeTargetGeom() {
    if (whiteHoldUntil > performance.now() && whiteHoldRect) {
      return whiteHoldRect;
    }
    if (!target || !target.el || target.kind === 'inert' || !target.el.isConnected || isHiddenOrDisabled(target.el)) {
      return null;
    }
    const r = target.el.getBoundingClientRect();
    const pad = target.pad || 4;
    return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
  }

  function paint() {
    rafId = 0;
    if (!inside || !finePointer.matches || document.hidden || px <= 0 || py <= 0 || px >= vw || py >= vh) {
      hideAll();
      return;
    }
    ensureInTopLayer();

    // 随身小框永远精确贴在系统鼠标坐标；若正被小狗叼走，则跟小狗嘴的位置走
    const rx = cursorStolenByBuddy && buddyCursorPos ? buddyCursorPos.x : px;
    const ry = cursorStolenByBuddy && buddyCursorPos ? buddyCursorPos.y : py;
    follow.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;

    const goal = computeTargetGeom();
    if (goal) {
      if (!tGeom) tGeom = { ...goal };
      const k = reducedMotion.matches ? 1 : 0.56;
      for (const key of ['x', 'y', 'w', 'h']) {
        tGeom[key] += (goal[key] - tGeom[key]) * k;
        if (Math.abs(goal[key] - tGeom[key]) < 0.1) tGeom[key] = goal[key];
      }
      targetBox.style.transform = `translate3d(${tGeom.x.toFixed(2)}px, ${tGeom.y.toFixed(2)}px, 0)`;
      targetBox.style.width = `${tGeom.w.toFixed(2)}px`;
      targetBox.style.height = `${tGeom.h.toFixed(2)}px`;
    }

    if (down || whiteHoldUntil > performance.now()) rafId = window.requestAnimationFrame(paint);
  }

  function wake() {
    if (!rafId && inside && finePointer.matches) rafId = window.requestAnimationFrame(paint);
  }

  function hideAll() {
    inside = false;
    down = false;
    movedAway = false;
    target = null;
    tGeom = null;
    follow.classList.remove('is-visible', 'is-hover-action', 'is-down-action', 'is-down-inert');
    targetBox.classList.remove('is-visible', 'is-white', 'is-frame');
    whiteHoldUntil = 0;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function spawnButtonAck(el, atX, atY) {
    if (!el || reducedMotion.matches || !el.isConnected) return;
    // 1) 指尖中心小绿芯一闪
    const core = document.createElement('i');
    core.className = 'cur-ack-core';
    core.style.left = (atX - 4).toFixed(1) + 'px';
    core.style.top = (atY - 4).toFixed(1) + 'px';
    document.body.appendChild(core);
    core.animate([
      { transform: 'scale(0.7)', opacity: 1 },
      { transform: 'scale(1.5)', opacity: 0 },
    ], { duration: 190, easing: 'ease-out' }).onfinish = () => core.remove();

    // 2) 目标自身外轮廓四角确认框向内合拢一下
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) return;
    const pad = 9;
    const frame = document.createElement('div');
    frame.className = 'cur-ack-frame';
    frame.style.left = (r.left - pad).toFixed(1) + 'px';
    frame.style.top = (r.top - pad).toFixed(1) + 'px';
    frame.style.width = (r.width + pad * 2).toFixed(1) + 'px';
    frame.style.height = (r.height + pad * 2).toFixed(1) + 'px';
    frame.innerHTML = '<i class="ca-0"></i><i class="ca-1"></i><i class="ca-2"></i><i class="ca-3"></i>';
    document.body.appendChild(frame);
    frame.animate([
      { transform: 'scale(1.07)', opacity: 0.95 },
      { transform: 'scale(1)', opacity: 0.95, offset: 0.55 },
      { transform: 'scale(1)', opacity: 0 },
    ], { duration: 330, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' }).onfinish = () => frame.remove();

    // 3) 目标本体轻弹确认（class 动画，不会与 motion.js 冲突的 transform 覆盖，只用 filter 和短暂 scale 动画）
    if (!el.classList.contains('hp-pcard') && !el.classList.contains('hp-vcard') && !el.classList.contains('work-entry') && !el.classList.contains('hp3-card')) {
      el.classList.remove('cur-btn-ack');
      void el.offsetWidth;
      el.classList.add('cur-btn-ack');
      setTimeout(() => el.classList.remove('cur-btn-ack'), 360);
    }
  }

  function spawnClickRing(kind) {
    if (kind === 'action' && target && target.el) spawnButtonAck(target.el, px, py);
    if (reducedMotion.matches || kind === 'nav') return;
    while (activeRings.length >= 2) {
      const oldest = activeRings.shift();
      if (oldest && oldest.isConnected) oldest.remove();
    }
    const host = activeDialog || document.body;
    const ring = document.createElement('i');
    ring.className = 'cur-click-ring' + (kind === 'action' ? ' is-action' : ' is-inert');
    ring.style.left = `${(px - 13).toFixed(1)}px`;
    ring.style.top = `${(py - 13).toFixed(1)}px`;
    host.appendChild(ring);
    activeRings.push(ring);
    const anim = ring.animate(
      [
        { transform: 'scale(1)', opacity: kind === 'action' ? 0.9 : 0.55 },
        { transform: 'scale(2.6)', opacity: 0 },
      ],
      { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    );
    anim.onfinish = () => {
      ring.remove();
      const idx = activeRings.indexOf(ring);
      if (idx >= 0) activeRings.splice(idx, 1);
    };
    window.dispatchEvent(new CustomEvent('cur-click-pulse', { detail: { kind } }));
  }

  function showImageViewer(srcImg) {
    const existing = document.querySelector('.cur-img-viewer');
    if (existing) existing.close();
    const dlg = document.createElement('dialog');
    dlg.className = 'cur-img-viewer';
    const big = document.createElement('img');
    big.src = srcImg.currentSrc || srcImg.src;
    big.alt = srcImg.alt || '';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn-primary btn-sm';
    closeBtn.textContent = '关闭大图（Esc）';
    closeBtn.addEventListener('click', () => dlg.close());
    dlg.append(big, closeBtn);
    dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => {
      document.documentElement.classList.remove('pdf-open');
      dlg.remove();
      activeDialog = null;
      document.body.append(follow, targetBox);
    });
    document.body.appendChild(dlg);
    dlg.showModal();
    document.documentElement.classList.add('pdf-open');
    activeDialog = dlg;
    dlg.append(follow, targetBox);
  }

  function endBuddySteal() {
    if (!cursorStolenByBuddy) return;
    cursorStolenByBuddy = false;
    buddyCursorPos = null;
    document.documentElement.classList.remove('buddy-carrying-cursor');
    syncClasses();
    wake();
  }

  window.addEventListener('buddy-cursor-steal', () => {
    cursorStolenByBuddy = true;
    target = null;
    syncClasses();
    wake();
  });
  window.addEventListener('buddy-cursor-move', (e) => {
    if (!cursorStolenByBuddy || !e.detail) return;
    buddyCursorPos = { x: e.detail.x, y: e.detail.y };
    wake();
  });
  window.addEventListener('buddy-cursor-release', endBuddySteal);

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !finePointer.matches) return;
    if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
      hideAll();
      return;
    }
    px = e.clientX;
    py = e.clientY;
    const wasInside = inside;
    inside = true;
    if (down && downStart && Math.hypot(px - downStart.x, py - downStart.y) > DRAG_THRESHOLD) {
      movedAway = true;
    }
    if (!down || !wasInside) {
      target = findTarget(document.elementFromPoint(px, py));
    }
    syncClasses();
    ensureInTopLayer();
    wake();
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch' || !finePointer.matches) return;
    px = e.clientX;
    py = e.clientY;
    inside = true;
    down = true;
    movedAway = false;
    downStart = { x: px, y: py };
    target = findTarget(document.elementFromPoint(px, py));
    downMode = target ? target.kind : 'inert';
    syncClasses();
    ensureInTopLayer();
    wake();
  }, { passive: true });

  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    const wasInert = down && !movedAway && downMode === 'inert';
    const wasAction = down && !movedAway && downMode === 'action';
    const wasFrameClick = downMode === 'frame' && !movedAway && Boolean(downStart);
    down = false;
    if (cursorStolenByBuddy) endBuddySteal();
    if (movedAway) suppressClickUntil = performance.now() + 320;
    movedAway = false;
    downStart = null;
    const frameElBefore = target && target.el;
    if (inside) {
      px = e.clientX;
      py = e.clientY;
      target = findTarget(document.elementFromPoint(px, py));
    }
    if (wasFrameClick) {
      // 松手时把刚才框住的文本块几何记录下来，白色边框在原位置停留片刻再消散
      const elUse = (target && target.kind === 'frame' && target.el) ? target.el : frameElBefore;
      let rectObj = null;
      if (elUse && elUse.isConnected) {
        const rr = elUse.getBoundingClientRect();
        if (rr.width > 6 && rr.height > 6) rectObj = { x: rr.left - 5, y: rr.top - 5, w: rr.width + 10, h: rr.height + 10 };
      }
      if (rectObj) {
        whiteHoldRect = rectObj;
        whiteHoldUntil = performance.now() + 480;
        clearTimeout(whiteHoldTimer);
        whiteHoldTimer = setTimeout(() => { whiteHoldUntil = 0; whiteHoldRect = null; syncClasses(); wake(); }, 500);
        tGeom = { ...rectObj };
        if (!rafId) rafId = window.requestAnimationFrame(paint);
      }
    }
    const releaseMatches = target ? (target.kind === downMode) : wasInert;
    if ((wasAction || wasInert) && releaseMatches) {
      if (!target || !target.el || !target.el.closest('[data-fast-click]')) {
        spawnClickRing(downMode);
      }
    }
    syncClasses();
    wake();
  }, { passive: true });

  document.addEventListener('click', (e) => {
    if (performance.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
      suppressClickUntil = 0;
      return;
    }
    const t = e.target;
    if (t instanceof HTMLImageElement && !t.closest('a, button, dialog, .rl-pdf-view, .work-gallery, [data-pdf-open], [data-no-zoom]')) {
      if (t.getBoundingClientRect().width >= 90) {
        e.preventDefault();
        showImageViewer(t);
      }
    }
  }, true);

  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) hideAll(); }, { passive: true });
  document.documentElement.addEventListener('mouseleave', hideAll, { passive: true });
  window.addEventListener('mouseleave', hideAll, { passive: true });
  window.addEventListener('blur', hideAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hideAll(); });
  document.addEventListener('fullscreenchange', hideAll);

  window.addEventListener('scroll', () => {
    if (!inside || down) return;
    target = findTarget(document.elementFromPoint(px, py));
    syncClasses();
    wake();
  }, { passive: true });

  window.addEventListener('resize', () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    if (inside && (px >= vw || py >= vh)) hideAll();
  }, { passive: true });

  const mo = new MutationObserver(() => {
    if (inside) {
      ensureInTopLayer();
      wake();
    }
  });
  mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
  finePointer.addEventListener('change', (e) => { if (!e.matches) hideAll(); });

  window.__curState = () => ({
    px, py, inside, down, downMode, movedAway,
    followTransform: follow.style.transform,
    downActionClass: follow.classList.contains('is-down-action'),
    downInertClass: follow.classList.contains('is-down-inert'),
    targetVisible: targetBox.classList.contains('is-visible'),
    targetWhite: targetBox.classList.contains('is-white'),
    targetKind: target ? target.kind : null,
    stolenByBuddy: cursorStolenByBuddy,
    rings: activeRings.length,
  });
}
