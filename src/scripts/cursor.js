/* ==========================================================================
   全站统一取景框光标（正式页与预览页共用同一份实现）
   - 系统鼠标始终存在、从不隐藏、不用 Pointer Lock；取景框只是叠在系统鼠标周围的预览效果。
   - 常态：围绕系统鼠标的 26px 绿色四角小方框（自由态 8px 角标，跟随灵敏）。
   - 吸附：滑到按钮/链接/卡片上，框平滑张开包住目标，显示细虚线绿框与「图标 + 文字」深色标签。
   - 不可点击文本：也用小方框贴合，不弹“可点击”假标签。
   - 按住（pointerdown）：
     · 可点击 → 保持鲜绿色（点击有效），框轻收，标签带 ✓；
     · 不可点击文字 / 空白 → 角标与虚线框变白（点击无效）。
   - 松开（pointerup）：若按在同一点击目标上，播放约 0.21s 释放反馈：
     框体向外弹性舒展回落 + 外扩虚线环 + 四角旋转飞散 + 12 粒细碎微光外散；
     纯视觉、零阻塞、绝不拦截 click，所有跳转与业务立即原生执行。
   - 不产生任何背景涂抹光斑/余晖画布，不给按钮注入底板或迷彩。
   ========================================================================== */

const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const tc = document.querySelector('[data-cur-tc]');
const legacyTrace = document.querySelector('[data-cur-trace]');
if (legacyTrace) legacyTrace.remove();

if (tc) {
  let edgeEl = tc.querySelector('[data-cur-edge]');
  if (!edgeEl) {
    edgeEl = document.createElement('div');
    edgeEl.className = 'cur-edge';
    edgeEl.setAttribute('data-cur-edge', '');
    tc.insertBefore(edgeEl, tc.firstChild);
  }

  const corners = [
    tc.querySelector('.cur-0'),
    tc.querySelector('.cur-1'),
    tc.querySelector('.cur-2'),
    tc.querySelector('.cur-3'),
  ].filter(Boolean);
  const labelEl = tc.querySelector('[data-cur-label]');
  // 标签内用两个子节点分别放图标与文字，避免整段替换图标丢失
  let labelIcon = labelEl ? labelEl.querySelector('.cur-label-ico') : null;
  let labelText = labelEl ? labelEl.querySelector('.cur-label-txt') : null;
  if (labelEl && !labelText) {
    labelEl.textContent = '';
    labelIcon = document.createElement('i');
    labelIcon.className = 'cur-label-ico';
    labelIcon.setAttribute('aria-hidden', 'true');
    labelText = document.createElement('span');
    labelText.className = 'cur-label-txt';
    labelEl.append(labelIcon, labelText);
  }

  const EXCLUDE_SELECTOR = 'input:not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"], [data-cur-skip], video, canvas';
  const BIG_CARD_SELECTOR = [
    '.hero-card',
    '.work-entry',
    '.topic-card',
    '.contact-card',
    '.work-gallery',
    '.work-video-poster',
    '.next-project',
    '.exit-card',
    '.home-games-line',
    '.cap-row',
    '.gp-game',
    '.hp-pcard',
    '.hp-vcard',
    '.hp-fact',
  ].join(', ');
  const LIGHT_SELECTOR = 'a[href], button, summary, [role="button"], .btn, .card-action, .gp-pill, .gp-sort-btn, label[for]';

  function cleanText(s, max = 16) {
    const t = (s || '').replace(/\s+/g, ' ').trim();
    return t.length > max ? `${t.slice(0, max)}…` : t;
  }

  function stripLeadingIcon(s) {
    return s.replace(/^[▶↓↑↗→←⇅✓✕·–—\s]+/, '').trim();
  }

  function inferIcon(el, label) {
    if (el instanceof HTMLAnchorElement && el.hasAttribute('download')) return '↓';
    if (el instanceof HTMLAnchorElement && el.target === '_blank') return '↗';
    if (/下载|保存/.test(label)) return '↓';
    if (/播放|预览|试玩|观看/.test(label)) return '▶';
    if (/排序|切换|筛选/.test(label)) return '⇅';
    if (/主页|首页/.test(label)) return '⌂';
    return '→';
  }

  let px = -200;
  let py = -200;
  let inside = false;
  let target = null; // { el, mode: 'box'|'card'|'text', label, icon, pad, nav }
  let down = false;
  let downTarget = null;
  let geom = null;
  let rafId = 0;
  let lastFrame = 0;
  let activeDialog = null;
  let vw = window.innerWidth;
  let vh = window.innerHeight;

  // 仅在光标专项实验页开启新时序实验；正式页保持稳态（不延迟跳转、不改变链接行为）
  const LAB = window.location.pathname.includes('/preview/cursor-lab');
  const DRAG_THRESHOLD = 9;
  let downStart = null;
  let movedAway = false;
  let suppressClickUntil = 0;
  let pendingTimers = new Set();

  // 独立前置勾徽章：挂在取景框内部左上角（与文字标签彻底分开，不挤条目内容）
  let inlineCheckEl = null;
  if (LAB) {
    inlineCheckEl = document.createElement('span');
    inlineCheckEl.className = 'cur-inline-check';
    inlineCheckEl.textContent = '✓';
    inlineCheckEl.hidden = true;
    tc.appendChild(inlineCheckEl);
    document.documentElement.classList.add('cur-lab-mode');
  }

  // 释放态状态：框体本身在 210ms 内向外弹性舒展再收回
  let burstOrigin = null;
  let burstUntil = 0;

  function isHiddenOrDisabled(el) {
    if (!(el instanceof HTMLElement)) return true;
    if (el.matches(':disabled, [aria-disabled="true"], [hidden]')) return true;
    const r = el.getBoundingClientRect();
    return r.width < 6 || r.height < 6 || r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth;
  }

  function findTarget(under) {
    if (!(under instanceof Element)) return null;
    if (under.closest(EXCLUDE_SELECTOR)) return null;
    vw = window.innerWidth;
    vh = window.innerHeight;

    // 0) 显式文本贴合声明
    const forceText = under.closest('[data-cur-text]');
    if (forceText instanceof HTMLElement && !isHiddenOrDisabled(forceText)) {
      const r = forceText.getBoundingClientRect();
      if (r.width < vw * 0.94) return { el: forceText, mode: 'text', label: '', icon: '', pad: 5, nav: false };
    }

    // 1) 显式标签声明
    const explicit = under.closest('[data-cursor-label]');
    if (explicit instanceof HTMLElement && !isHiddenOrDisabled(explicit)) {
      return {
        el: explicit,
        mode: 'box',
        label: cleanText(explicit.getAttribute('data-cursor-label'), 20),
        icon: '→',
        pad: 6,
        nav: false,
      };
    }

    // 2) 整张卡片：没点到内部按钮时框住整卡
    const card = under.closest(BIG_CARD_SELECTOR);
    if (card instanceof HTMLElement && !isHiddenOrDisabled(card)) {
      const innerBtn = under.closest('button, a.btn, .card-action, .hp-play-fab');
      const r = card.getBoundingClientRect();
      if (!innerBtn && r.width < vw * 0.97 && r.height < vh * 1.08) {
        const nameEl = card.querySelector('.hero-card-title, .work-entry-title, .hp-pcard-name, .hp-vcard-title, h2, h3, h4');
        const title = cleanText(card.getAttribute('data-cursor-label') || nameEl?.textContent || '', 18);
        return { el: card, mode: 'card', label: title, icon: '→', pad: 7, nav: false };
      }
    }

    // 3) 可点击链接 / 按钮
    const light = under.closest(LIGHT_SELECTOR);
    if (light instanceof HTMLElement && !isHiddenOrDisabled(light)) {
      const r = light.getBoundingClientRect();
      const isNav = Boolean(light.closest('.primary-nav, .page-toc, .side-nav, .work-side-nav, .gp-genre-nav, .fcol-links, .mobile-panel')) && !light.classList.contains('btn') && !light.classList.contains('float-nav-btn');
      let raw = light.getAttribute('data-cur-action') || light.getAttribute('data-cur-label') || light.getAttribute('aria-label') || light.textContent || '';
      if (light instanceof HTMLAnchorElement && light.target === '_blank' && raw && !raw.includes('↗') && !light.getAttribute('data-cur-action')) {
        // 外链用图标 ↗ 表达，不污染文字
      }
      let text = cleanText(stripLeadingIcon(raw), 16);
      if (light instanceof HTMLAnchorElement && light.hasAttribute('download')) text = text || '下载文件';
      const icon = light instanceof HTMLAnchorElement && light.target === '_blank' ? '↗' : inferIcon(light, text);
      const wide = r.width > 240 || r.height > 88 || light.classList.contains('btn') || light.classList.contains('card-action');
      return {
        el: light,
        mode: 'box',
        label: isNav ? '' : text || '点击',
        icon,
        pad: isNav ? 4 : wide ? 6 : 5,
        nav: isNav,
      };
    }

    // 3.5) 图片也可点：非链接按钮内的正文图片 → 框图片并支持放大预览
    const img = under instanceof HTMLImageElement ? under : under.closest('img');
    if (img instanceof HTMLImageElement && !isHiddenOrDisabled(img)) {
      const r = img.getBoundingClientRect();
      if (r.width >= 80 && r.height >= 50 && !img.closest('a, button') && !img.closest('[data-pdf-open]') && !img.classList.contains('pdf-page-lq')) {
        return { el: img, mode: 'box', label: '查看大图', icon: '↗', pad: 6, nav: false };
      }
    }

    // 4) 不可点击正文/标题：也贴合，但不弹“可点击”标签
    const para = under.closest('p, li, h1, h2, h3, h4, dd, dt');
    if (para instanceof HTMLElement && !isHiddenOrDisabled(para) && !para.closest(LIGHT_SELECTOR)) {
      const r = para.getBoundingClientRect();
      if (r.width >= 36 && r.width < vw * 0.9 && r.height <= 210) {
        return { el: para, mode: 'text', label: '', icon: '', pad: 5, nav: false };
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
    const kind = t ? t.mode : 'none';
    const isAction = kind === 'box' || kind === 'card';
    tc.classList.toggle('is-targeting', kind !== 'none');
    tc.classList.toggle('is-text', kind === 'text');
    tc.classList.toggle('is-down', down);
    tc.classList.toggle('is-down-active', down && isAction);
    tc.classList.toggle('is-down-inert', down && !isAction);
  }

  function computeGoal(now) {
    if (now < burstUntil && burstOrigin) {
      const dur = LAB ? 380 : 210;
      const prog = Math.min(1, Math.max(0, 1 - (burstUntil - now) / dur));
      // 前 55% 瓦解外扩，后 45% 快速收回绿框
      const env = prog < 0.55 ? Math.sin((prog / 0.55) * (Math.PI / 2)) : Math.cos(((prog - 0.55) / 0.45) * (Math.PI / 2));
      const grow = (LAB ? 26 : 16) * env;
      const baseW = LAB ? Math.min(burstOrigin.w, 64) : burstOrigin.w;
      const baseH = LAB ? Math.min(burstOrigin.h, 64) : burstOrigin.h;
      return {
        x: burstOrigin.x + (burstOrigin.w - baseW) / 2 - grow,
        y: burstOrigin.y + (burstOrigin.h - baseH) / 2 - grow,
        w: baseW + grow * 2,
        h: baseH + grow * 2,
      };
    }
    const t = down ? downTarget : target;
    if (t && t.el.isConnected && !isHiddenOrDisabled(t.el)) {
      const r = t.el.getBoundingClientRect();
      const pad = down ? Math.max(2, t.pad - 3) : t.pad;
      return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
    }
    const s = down ? 19 : 26;
    return { x: px - s / 2, y: py - s / 2, w: s, h: s };
  }

  function paint(now) {
    rafId = 0;
    if (!inside || !finePointer.matches || document.hidden) {
      hideTc();
      return;
    }
    if (px <= 0.5 || py <= 0.5 || px >= vw - 0.5 || py >= vh - 0.5) {
      hideTc();
      return;
    }
    if (activeDialog && !activeDialog.open) syncDialogMount();

    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0.016;
    lastFrame = now;

    if (target && (!target.el.isConnected || isHiddenOrDisabled(target.el))) {
      target = findTarget(document.elementFromPoint(px, py));
      applyStateClasses();
    }
    if (down && downTarget && !downTarget.el.isConnected) downTarget = null;

    const goal = computeGoal(now);
    if (!geom) geom = { ...goal };
    const rate = LAB && now < burstUntil && burstOrigin ? 40 : 28;
    const k = reducedMotion.matches ? 1 : 1 - Math.exp(-rate * dt);
    for (const p of ['x', 'y', 'w', 'h']) {
      geom[p] += (goal[p] - geom[p]) * k;
      if (Math.abs(goal[p] - geom[p]) < 0.08) geom[p] = goal[p];
    }

    const cw = corners[0]?.offsetWidth || 9;
    const ch = corners[0]?.offsetHeight || 9;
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

    if (edgeEl) {
      edgeEl.style.transform = `translate3d(${geom.x.toFixed(2)}px, ${geom.y.toFixed(2)}px, 0)`;
      edgeEl.style.width = `${geom.w.toFixed(2)}px`;
      edgeEl.style.height = `${geom.h.toFixed(2)}px`;
    }

    // 标签：只在可点击目标上显示，按住时显示「文字 ✓」
    const activeT = down ? downTarget : target;
    const isActionT = activeT && (activeT.mode === 'box' || activeT.mode === 'card');
    if (inlineCheckEl) {
      const showCheck = Boolean(LAB && down && isActionT && !activeT.nav);
      inlineCheckEl.hidden = !showCheck;
      if (showCheck) {
        inlineCheckEl.style.transform = `translate3d(${(x0 + 4).toFixed(1)}px, ${(y0 + 4).toFixed(1)}px, 0)`;
      }
    }
    const showLabel = Boolean(isActionT && activeT.label && !activeT.nav && now >= burstUntil);
    if (showLabel && labelEl && labelText && labelIcon) {
      const text = down && activeT.mode !== 'text'
        ? (LAB ? '松手即将跳转' : `${activeT.label} ✓`)
        : activeT.label;
      if (labelText.textContent !== text) labelText.textContent = text;
      if (labelIcon.textContent !== activeT.icon) labelIcon.textContent = activeT.icon;
      labelEl.classList.remove('is-muted');
      labelEl.hidden = false;
      const lw = labelEl.offsetWidth || 130;
      const lh = labelEl.offsetHeight || 32;
      let lx = Math.max(10, Math.min(vw - lw - 10, geom.x));
      let ly = y0 - lh - 10;
      if (ly < 68) ly = y1 + 12;
      labelEl.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
    } else if (labelEl) {
      labelEl.hidden = true;
    }

    tc.classList.add('is-visible');
    rafId = window.requestAnimationFrame(paint);
  }

  function wake() {
    if (!rafId && inside && finePointer.matches) {
      rafId = window.requestAnimationFrame(paint);
    }
  }

  function hideTc() {
    inside = false;
    down = false;
    downTarget = null;
    target = null;
    geom = null;
    burstUntil = 0;
    burstOrigin = null;
    tc.classList.remove('is-visible', 'is-targeting', 'is-text', 'is-down', 'is-down-inert', 'is-down-active', 'is-releasing');
    if (labelEl) labelEl.hidden = true;
    if (tc.parentElement !== document.body) document.body.appendChild(tc);
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    lastFrame = 0;
  }

  /* ---------- 松手释放特效：纯视觉、绝不阻塞跳转 ---------- */
  let lastBurstAt = 0;
  function spawnBurst(el) {
    const now = performance.now();
    if (now - lastBurstAt < 150) return;
    lastBurstAt = now;

    const host = (activeDialog && activeDialog.open) ? activeDialog : document.body;
    const r = el && el.isConnected ? el.getBoundingClientRect() : { left: px - 22, top: py - 22, width: 44, height: 44 };

    if (!reducedMotion.matches) {
      // 1) 框体本身弹性舒展回落
      burstOrigin = { x: r.left - 5, y: r.top - 5, w: r.width + 10, h: r.height + 10 };
      const burstDur = LAB ? 380 : 210;
      burstUntil = now + burstDur;
      tc.classList.add('is-releasing');
      window.setTimeout(() => {
        tc.classList.remove('is-releasing');
        burstOrigin = null;
        wake();
      }, burstDur + 5);

      // 2) 外扩虚线环
      const ring = document.createElement('div');
      ring.className = 'cur-burst-ring';
      ring.style.left = `${r.left - 4}px`;
      ring.style.top = `${r.top - 4}px`;
      ring.style.width = `${r.width + 8}px`;
      ring.style.height = `${r.height + 8}px`;
      host.appendChild(ring);
      ring.animate(
        [
          { opacity: 0.92, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(1.18)' },
        ],
        { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
      ).onfinish = () => ring.remove();

      // 3) 四个角标向外飞散并轻微旋转
      const spec = [
        { x: r.left - 4, y: r.top - 4, dx: -26, dy: -20, b: 'border-top-width:2px;border-left-width:2px;' },
        { x: r.left + r.width - 8, y: r.top - 4, dx: 26, dy: -20, b: 'border-top-width:2px;border-right-width:2px;' },
        { x: r.left + r.width - 8, y: r.top + r.height - 8, dx: 26, dy: 20, b: 'border-bottom-width:2px;border-right-width:2px;' },
        { x: r.left - 4, y: r.top + r.height - 8, dx: -26, dy: 20, b: 'border-bottom-width:2px;border-left-width:2px;' },
      ];
      spec.forEach((c) => {
        const elc = document.createElement('i');
        elc.className = 'cur-burst-corner';
        elc.style.cssText += c.b;
        host.appendChild(elc);
        elc.animate(
          [
            { transform: `translate(${c.x}px, ${c.y}px) rotate(0deg)`, opacity: 1 },
            { transform: `translate(${c.x + c.dx * (LAB ? 1.35 : 1)}px, ${c.y + c.dy * (LAB ? 1.35 : 1)}px) rotate(${c.dx > 0 ? (LAB ? 44 : 28) : (LAB ? -44 : -28)}deg)`, opacity: 0 },
          ],
          { duration: LAB ? 380 : 230, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
        ).onfinish = () => elc.remove();
      });

      // 4) 12 粒细碎微光向外释放
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      for (let i = 0; i < 12; i += 1) {
        const a = (Math.PI * 2 * i) / 12 + (i % 2) * 0.2;
        const dist = 30 + (i % 3) * 14;
        const bit = document.createElement('i');
        bit.className = 'cur-burst-bit';
        if (i % 3 === 0) bit.style.background = '#f1efe9';
        host.appendChild(bit);
        const sx = cx + Math.cos(a) * r.width * 0.42;
        const sy = cy + Math.sin(a) * r.height * 0.38;
        bit.animate(
          [
            { transform: `translate(${sx}px, ${sy}px) scale(1)`, opacity: 0.95 },
            { transform: `translate(${sx + Math.cos(a) * dist}px, ${sy + Math.sin(a) * dist}px) scale(0.3)`, opacity: 0 },
          ],
          { duration: (LAB ? 360 : 210) + (i % 3) * 20, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
        ).onfinish = () => bit.remove();
      }
    }

    window.dispatchEvent(new CustomEvent('cur-release-burst', { detail: { label: target?.label || '' } }));
    wake();
  }

  /* ---------- 事件绑定 ---------- */
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !finePointer.matches) return;
    if (e.clientX <= 0.5 || e.clientY <= 0.5 || e.clientX >= window.innerWidth - 0.5 || e.clientY >= window.innerHeight - 0.5) {
      hideTc();
      return;
    }
    px = e.clientX;
    py = e.clientY;
    const wasInside = inside;
    inside = true;
    if (!wasInside) geom = null;
    if (down && downStart && LAB) {
      const dist = Math.hypot(px - downStart.x, py - downStart.y);
      if (dist > DRAG_THRESHOLD) {
        movedAway = true;
        down = false;
        downTarget = null;
      }
    }
    if (down && !movedAway) {
      // 按住期间保持按下的目标不跳动（拖动到一半也不会跳到别的目标上）
      target = findTarget(document.elementFromPoint(px, py));
    } else {
      target = findTarget(document.elementFromPoint(px, py));
    }
    applyStateClasses();
    syncDialogMount();
    wake();
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch' || !finePointer.matches) return;
    px = e.clientX;
    py = e.clientY;
    if (!inside) {
      inside = true;
      geom = null;
    }
    down = true;
    movedAway = false;
    downStart = { x: px, y: py };
    target = findTarget(document.elementFromPoint(px, py));
    downTarget = target;
    applyStateClasses();
    syncDialogMount();
    wake();
  }, { passive: true });

  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') return;
    const releasedOn = movedAway ? null : downTarget;
    const wasDown = down && !movedAway;
    const wasDrag = movedAway;
    down = false;
    downTarget = null;
    movedAway = false;
    downStart = null;
    if (wasDrag) {
      suppressClickUntil = performance.now() + 350;
    }
    if (inside) {
      px = e.clientX;
      py = e.clientY;
      target = findTarget(document.elementFromPoint(px, py));
    }
    applyStateClasses();
    wake();
    if (
      wasDown &&
      e.button === 0 &&
      releasedOn &&
      (releasedOn.mode === 'box' || releasedOn.mode === 'card') &&
      target &&
      target.el === releasedOn.el
    ) {
      spawnBurst(releasedOn.el);
    }
  }, { passive: true });

  // LAB 模式：拖动后的松手拦截误触 click；图片点击放大预览；站内链接等瓦解播完再跳
  if (LAB) {
    // capture 阶段拦截拖动导致的误触 click
    document.addEventListener('click', (e) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        suppressClickUntil = 0;
        return;
      }
    }, true);

    // 图片放大预览（非链接图片，任何 pointerup 在 LAB 已触发 spawnBurst；这里打开大图）
    document.addEventListener('click', (e) => {
      const targetEl = e.target;
      if (!(targetEl instanceof HTMLImageElement)) return;
      if (targetEl.closest('a, button') || targetEl.closest('[data-cur-skip], dialog')) return;
      if (targetEl.naturalWidth < 80 || targetEl.getBoundingClientRect().height < 50) return;
      e.preventDefault();
      showImageViewer(targetEl);
    });

    // 站内普通链接：等瓦解特效播完再跳转（仅对非锚点、非同页、非下载、非新标签链接）
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      const targetEl = e.target;
      if (!(targetEl instanceof Element)) return;
      const a = targetEl.closest('a[href]');
      if (!(a instanceof HTMLAnchorElement)) return;
      if (a.hasAttribute('download') || a.hasAttribute('data-video-open') || a.hasAttribute('data-pdf-open')) return;
      if (a.target === '_blank') return; // 外链新标签立即打开，当前页同步播瓦解，绝不卡弹窗拦截
      if (a.origin !== window.location.origin) return;
      const rawHref = a.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) return;
      // 同页 hash 链接（如 #hs-work）也保持即时滚动，不拦
      const targetUrl = new URL(a.href);
      if (targetUrl.pathname === window.location.pathname && targetUrl.hash) return;

      e.preventDefault();
      e.stopImmediatePropagation();
      const hrefTo = a.href;
      const t = window.setTimeout(() => {
        pendingTimers.delete(t);
        window.location.assign(hrefTo);
      }, 355); // 略早于 380ms 尾帧触发，保证跳转平滑衔接
      pendingTimers.add(t);
    }, true);
  }

  function showImageViewer(srcImg) {
    const dlg = document.createElement('dialog');
    dlg.className = 'cur-img-viewer';
    const big = document.createElement('img');
    big.src = srcImg.currentSrc || srcImg.src;
    big.alt = srcImg.alt || '';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn-primary';
    closeBtn.textContent = '关闭大图';
    closeBtn.addEventListener('click', () => dlg.close());
    dlg.append(big, closeBtn);
    dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
    dlg.addEventListener('close', () => dlg.remove());
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  // 正式页绝不拦截 click：跳转、弹窗、下载全部原生立即执行
  document.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget) hideTc();
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', hideTc, { passive: true });
  window.addEventListener('mouseleave', hideTc, { passive: true });
  window.addEventListener('blur', hideTc);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hideTc(); });
  document.addEventListener('fullscreenchange', hideTc);

  window.addEventListener('scroll', () => {
    if (!inside) return;
    target = findTarget(document.elementFromPoint(px, py));
    applyStateClasses();
    wake();
  }, { passive: true });

  window.addEventListener('resize', () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    if (inside && (px >= vw || py >= vh)) hideTc();
  }, { passive: true });

  const mo = new MutationObserver(() => {
    if (inside) {
      syncDialogMount();
      wake();
    }
  });
  mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });

  finePointer.addEventListener('change', (e) => {
    if (!e.matches) hideTc();
  });
}
