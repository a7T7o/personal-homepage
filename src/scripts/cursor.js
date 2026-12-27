/* =========================================================
   全站统一取景框光标（系统鼠标始终存在，不隐藏、不锁定）
   - 进入网页即显示：一个绿色四角小方框围绕系统鼠标跟随，这就是取景框本身。
   - 悬停到可点击按钮/链接/整卡：小方框平滑贴合展开包住目标，上方给出清晰可点提示标签。
   - 悬停到普通正文/只读信息块：也以小方框贴合，不弹误导性预览标签。
   - 按住（按下鼠标）语义：
     · 按在可点击元素上 → 保持绿色（本次点击有效），框轻收。
     · 按在不可点击文字/空白上 → 角标变白（本次点击无效）。
   - 绝不产生背景涂抹渐变、绝不画加号、绝不画色块底板、绝不给元素注入发光底色。
   - 鼠标移出浏览器窗口 / 切后台 / 失焦立即隐藏小方框；系统鼠标始终可自由离开窗口。
   ========================================================= */

const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const tc = document.querySelector('[data-cur-tc]');
const legacyTrace = document.querySelector('[data-cur-trace]');
if (legacyTrace) legacyTrace.remove();

if (tc) {
  const corners = [
    tc.querySelector('.cur-0'),
    tc.querySelector('.cur-1'),
    tc.querySelector('.cur-2'),
    tc.querySelector('.cur-3'),
  ];
  const labelEl = tc.querySelector('[data-cur-label]');

  // 细虚线边（纯线框、无底色）
  const edgeEl = document.createElement('div');
  edgeEl.className = 'cur-box-edge';
  edgeEl.setAttribute('aria-hidden', 'true');
  tc.insertBefore(edgeEl, tc.firstChild);

  const ACTION_SELECTOR = [
    'a[href]',
    'button',
    '[role="button"]',
    'summary',
    'input[type="button"]',
    'input[type="submit"]',
    'input[type="checkbox"]',
    'label[for]',
    '.btn',
    '.card-action',
  ].join(', ');

  const TEXT_SELECTOR = 'p, li, h1, h2, h3, h4, .meta-card, .contact-card, .gp-reading, .rl-duty, [data-cur-text]';

  let px = -200;
  let py = -200;
  let pointerInside = false;
  let target = null; // { el, kind: 'action'|'text', label, pad }
  let down = false;
  let downTarget = null;
  let geom = null;
  let rafId = 0;
  let lastFrame = 0;
  let activeDialog = null;

  function isDisabled(el) {
    return el.matches(':disabled, [aria-disabled="true"], [hidden]');
  }

  function visibleRect(r) {
    return r.width >= 8 && r.height >= 8 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  }

  function clean(s, max = 20) {
    const t = (s || '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length > max ? `${t.slice(0, max)}…` : t;
  }

  function findTarget(under) {
    if (!(under instanceof Element)) return null;
    if (under.closest('input:not([type="button"]):not([type="submit"]):not([type="checkbox"]), textarea, select, [contenteditable="true"]')) {
      return null;
    }

    // 顶栏纯文字导航：也给小框贴合，但标签只显示简洁动作（不藏系统鼠标）
    const action = under.closest(ACTION_SELECTOR);
    if (action instanceof HTMLElement && !isDisabled(action)) {
      const r = action.getBoundingClientRect();
      if (visibleRect(r)) {
        const isNavText = Boolean(action.closest('.primary-nav, .side-nav, .page-toc, .gp-genre-nav, .fcol-links, .mobile-panel')) && !action.classList.contains('btn') && !action.classList.contains('card-action');
        // 卡片整体链接优先：若链接是作品卡片整块容器则框整卡
        let label = clean(action.getAttribute('data-cur-label') || action.textContent || action.getAttribute('aria-label'), 18);
        if (label.length > 24) label = `${label.slice(0, 24)}…`;
        if (action.hasAttribute('download')) label = '下载';
        return {
          el: action,
          kind: 'action',
          label: isNavText ? '' : label,
          pad: isNavText ? 4 : 5,
        };
      }
    }

    // 不可点击文本块：也贴合
    const textEl = under.closest(TEXT_SELECTOR);
    if (textEl instanceof HTMLElement && !isDisabled(textEl)) {
      const r = textEl.getBoundingClientRect();
      if (r.width >= 32 && r.height <= 220 && visibleRect(r)) {
        return { el: textEl, kind: 'text', label: '', pad: 5 };
      }
    }
    return null;
  }

  function syncDialogMount() {
    const dlg = document.querySelector('dialog[open]');
    const nextParent = dlg || document.body;
    if (tc.parentElement !== nextParent) nextParent.appendChild(tc);
    activeDialog = dlg;
  }

  function applyStateClasses() {
    const t = down ? downTarget : target;
    const kind = t ? t.kind : 'none';
    tc.classList.toggle('is-targeting', kind !== 'none');
    tc.classList.toggle('is-text', kind === 'text');
    tc.classList.toggle('is-down', down);
    // 按在不可点击/空白上才变白（无效）；按在可点击上保持绿色（有效）
    tc.classList.toggle('is-down-inert', down && kind !== 'action');
    tc.classList.toggle('is-down-active', down && kind === 'action');
  }

  function paint(now) {
    rafId = 0;
    if (!pointerInside || !finePointer.matches || document.hidden) {
      hideTc();
      return;
    }
    // 鼠标移出视口边缘即隐藏取景框（系统鼠标本身还在）
    if (px <= 0.5 || py <= 0.5 || px >= window.innerWidth - 0.5 || py >= window.innerHeight - 0.5) {
      hideTc();
      return;
    }
    if (activeDialog && !activeDialog.open) syncDialogMount();

    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0.016;
    lastFrame = now;

    const t = down ? downTarget : target;
    if (t && (!t.el.isConnected || isDisabled(t.el))) {
      target = findTarget(document.elementFromPoint(px, py));
      applyStateClasses();
    }

    const curT = down ? downTarget : target;
    let goal;
    if (curT && curT.el.isConnected) {
      const r = curT.el.getBoundingClientRect();
      if (visibleRect(r)) {
        const pad = down ? Math.max(2, curT.pad - 3) : curT.pad;
        goal = { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
      }
    }
    if (!goal) {
      const size = down ? 20 : 24;
      goal = { x: px - size / 2, y: py - size / 2, w: size, h: size };
    }

    if (!geom) geom = { ...goal };
    const k = reducedMotion.matches ? 1 : 1 - Math.exp(-30 * dt);
    for (const p of ['x', 'y', 'w', 'h']) {
      geom[p] += (goal[p] - geom[p]) * k;
      if (Math.abs(goal[p] - geom[p]) < 0.08) geom[p] = goal[p];
    }

    const cw = corners[0] ? corners[0].offsetWidth || 10 : 10;
    const ch = corners[0] ? corners[0].offsetHeight || 10 : 10;
    const x0 = geom.x;
    const y0 = geom.y;
    const x1 = geom.x + geom.w;
    const y1 = geom.y + geom.h;
    const pts = [
      [x0, y0],
      [x1 - cw, y0],
      [x1 - cw, y1 - ch],
      [x0, y1 - ch],
    ];
    corners.forEach((c, i) => {
      if (c) c.style.transform = `translate3d(${pts[i][0].toFixed(2)}px, ${pts[i][1].toFixed(2)}px, 0)`;
    });

    edgeEl.style.transform = `translate3d(${geom.x.toFixed(2)}px, ${geom.y.toFixed(2)}px, 0)`;
    edgeEl.style.width = `${geom.w.toFixed(2)}px`;
    edgeEl.style.height = `${geom.h.toFixed(2)}px`;

    tc.classList.add('is-visible');

    // 标签：仅在吸附到可点击且非按住时显示（避开鼠标本体）
    if (curT && curT.kind === 'action' && curT.label && labelEl && !down) {
      const text = curT.label;
      if (labelEl.textContent !== text) labelEl.textContent = text;
      labelEl.hidden = false;
      const lw = labelEl.offsetWidth || 130;
      const lh = labelEl.offsetHeight || 30;
      let lx = Math.max(10, Math.min(window.innerWidth - lw - 10, geom.x));
      let ly = geom.y - lh - 12;
      if (ly < 66) ly = geom.y + geom.h + 12;
      labelEl.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
    } else if (labelEl) {
      labelEl.hidden = true;
    }

    if (activeDialog) {
      rafId = window.requestAnimationFrame(paint);
    } else {
      lastFrame = 0;
      // 保持常驻轻量循环，以便滚动/鼠标静止时取景框也能跟随视口变化
      rafId = window.requestAnimationFrame(paint);
    }
  }

  function wakeTc() {
    if (!rafId && pointerInside && finePointer.matches) {
      rafId = window.requestAnimationFrame(paint);
    }
  }

  function hideTc() {
    pointerInside = false;
    down = false;
    downTarget = null;
    target = null;
    geom = null;
    tc.classList.remove('is-visible', 'is-targeting', 'is-text', 'is-down', 'is-down-inert', 'is-down-active');
    if (labelEl) labelEl.hidden = true;
    if (tc.parentElement !== document.body) document.body.appendChild(tc);
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    lastFrame = 0;
  }

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !finePointer.matches) return;
    if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
      hideTc();
      return;
    }
    px = e.clientX;
    py = e.clientY;
    if (!pointerInside) {
      pointerInside = true;
      geom = null; // 重进窗口时从当前位置直接起算，不飞框
    }
    target = findTarget(document.elementFromPoint(px, py));
    applyStateClasses();
    syncDialogMount();
    wakeTc();
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch' || !finePointer.matches) return;
    px = e.clientX;
    py = e.clientY;
    if (!pointerInside) {
      pointerInside = true;
      geom = null;
    }
    down = true;
    target = findTarget(document.elementFromPoint(px, py));
    downTarget = target;
    applyStateClasses();
    syncDialogMount();
    wakeTc();
  }, { passive: true });

  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') return;
    down = false;
    downTarget = null;
    if (pointerInside) target = findTarget(document.elementFromPoint(px, py));
    applyStateClasses();
    wakeTc();
  }, { passive: true });

  // 键盘操作触发 click（如回车）不会触发 pointerdown，这里无需额外处理
  document.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget) hideTc();
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', hideTc, { passive: true });
  window.addEventListener('mouseleave', hideTc, { passive: true });
  window.addEventListener('blur', hideTc);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hideTc();
  });
  document.addEventListener('fullscreenchange', hideTc);

  window.addEventListener('scroll', () => {
    if (!pointerInside) return;
    target = findTarget(document.elementFromPoint(px, py));
    applyStateClasses();
    wakeTc();
  }, { passive: true });

  window.addEventListener('resize', () => {
    if (pointerInside && (px >= window.innerWidth || py >= window.innerHeight)) hideTc();
  }, { passive: true });

  // 弹窗打开/关闭时把取景框挂进顶层 dialog 并立即刷新
  const mo = new MutationObserver(() => {
    if (pointerInside) {
      syncDialogMount();
      wakeTc();
    }
  });
  mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });

  finePointer.addEventListener('change', (e) => {
    if (!e.matches) hideTc();
  });
}
