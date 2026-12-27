/* ==========================================================================
   全站统一取景框光标（正式页与 Lab 完全同一套实现）
   三档铁律（判定与真实 click 结果严格一致）：
     A 类 action（真可执行行动：按钮、详情链接、外链、下载、可点卡片、非链接大图）
       - 悬停：轻虚线细框 + 四角角标张开
       - 按住：轻虚线闭合成细实线绿框，左上角角标沿框线弯出同线宽(2px)细线勾
       - 松开（原地未拖动）：框崩解为 4 段 2px 绿线头向外飞散 + 1 圈极淡细实线环（~290ms），
         随后跟随小绿框快速归位（~110ms）；普通站内跳转链接等崩解后跳转，其余动作原生立即执行
       - 拖动 >8px 或原地外移：取消锁定，松手不瓦解、不跳转、拦截误触 click
       - 新标签外链 / 下载 / 弹窗按钮：动作不拦截，崩解在当前页视觉叠加
     B 类 nav（左侧目录、顶栏导航、页内锚点目录）
       - 只有细虚线轻收，按住框轻收半格、绝不出勾、绝不播瓦解粒子、绝不延迟跳转
     C 类 text / none（纯文本、01–04 线索卡、能力条、数据卡等不可点内容、空白）
       - 不弹行动标签；文本贴合细框，空白 26px 小绿框
       - 按住直接变白（角标与细框线变白），绝无勾、绝无释放特效
   系统鼠标始终保留、从不隐藏；无背景涂抹光斑、不注入按钮底板。
   ========================================================================== */

const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const tc = document.querySelector('[data-cur-tc]');
const legacyTrace = document.querySelector('[data-cur-trace]');
if (legacyTrace) legacyTrace.remove();

if (tc && finePointer.matches) {
  // 准备实线闭合层（叠在虚线层上方，按住时 opacity 过渡实现“虚线闭合成实线”）
  let edgeSolid = tc.querySelector('.cur-edge-solid');
  if (!edgeSolid) {
    edgeSolid = document.createElement('div');
    edgeSolid.className = 'cur-edge-solid';
    edgeSolid.setAttribute('aria-hidden', 'true');
    tc.insertBefore(edgeSolid, tc.children[1] || null);
  }

  // 左上角弯出的细线勾（与 2px 角标同线宽，SVG 描边动画）
  let checkEl = tc.querySelector('.cur-line-check');
  if (!checkEl) {
    checkEl = document.createElement('span');
    checkEl.className = 'cur-line-check';
    checkEl.setAttribute('aria-hidden', 'true');
    checkEl.innerHTML = '<svg viewBox="-3 -6 20 20" width="18" height="18" fill="none"><polyline class="ck-under" points="0.5,0.5 4.8,4.8 12.5,-3" stroke="rgba(10,11,13,0.85)" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/><polyline class="ck-main" points="0.5,0.5 4.8,4.8 12.5,-3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    tc.appendChild(checkEl);
  }

  const corners = [
    tc.querySelector('.cur-0'),
    tc.querySelector('.cur-1'),
    tc.querySelector('.cur-2'),
    tc.querySelector('.cur-3'),
  ].filter(Boolean);
  const labelEl = tc.querySelector('[data-cur-label]');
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

  const EXCLUDE_SELECTOR = 'input:not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"], [data-cur-skip]';

  // B 类目录：全站统一的侧边栏/顶部导航/页内目录容器
  const NAV_SELECTOR = [
    '.side-nav',
    '.work-side-nav',
    '.page-toc',
    '.rl-sidenav',
    '.gp-side-nav',
    '.archive-side-nav',
    '.primary-nav',
    '.fcol-links',
    '.mobile-panel',
    '.breadcrumb',
    '.home-quick-links',
    '[data-cur-nav]',
  ].join(', ');

  // 非链接展示卡：即使里面有标题也不当行动按钮（除非整张卡显式可点）
  const INERT_CARD_SELECTOR = [
    '.home-games-line',
    '.focus-item',
    '.cap-row',
    '.hp-fact',
    '.hp-pcard-body',
    '.gp-game',
    '.hs-game-card',
    '.home-games-stat-num',
    '[data-cur-text]',
  ].join(', ');

  // 整卡即跳转的卡片容器（点击非内部按钮区域 = 跳主详情链接）
  const ACTION_CARD_SELECTOR = [
    '.work-entry',
    '.hp-pcard',
    '.hp-vcard',
    '.next-project',
    '.cl-card-link',
  ].join(', ');

  const DRAG_THRESHOLD = 8;
  const BURST_TOTAL = 290; // 线头崩解总时长 ms
  const NAV_DELAY = 275;   // 站内普通跳转在崩解末段触发导航

  let px = -200;
  let py = -200;
  let inside = false;
  let target = null; // { el, mode: 'action'|'nav'|'text', label, icon, pad, href?, cardClick?, newTab?, download?, inertPopup? }
  let down = false;
  let downTarget = null;
  let downStart = null;
  let movedAway = false;
  let geom = null;
  let rafId = 0;
  let lastFrame = 0;
  let activeDialog = null;
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let suppressClickUntil = 0;
  let pendingNavTimer = 0;

  function cleanText(s, max = 15) {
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
    if (/播放|预览|试玩|观看|立即去玩/.test(label)) return '▶';
    if (/仓库|源码/.test(label)) return '⌘';
    return '→';
  }

  function isHiddenOrDisabled(el) {
    if (!(el instanceof HTMLElement)) return true;
    if (el.matches(':disabled, [aria-disabled="true"], [hidden]')) return true;
    if (el.closest('[hidden]')) return true;
    const r = el.getBoundingClientRect();
    return r.width < 6 || r.height < 6 || r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth;
  }

  function makeLinkInfo(a, overrideEl, pad) {
    const raw = a.getAttribute('data-cur-action') || a.getAttribute('aria-label') || a.textContent || '';
    const text = cleanText(stripLeadingIcon(raw), 15);
    const url = a.getAttribute('href') || '';
    const isAnchorOnly = url.startsWith('#') || (() => {
      try {
        const u = new URL(a.href, location.href);
        return u.origin === location.origin && u.pathname === location.pathname && Boolean(u.hash);
      } catch { return false; }
    })();
    const newTab = a.target === '_blank' || a.hasAttribute('download');
    const isPdfVideo = a.hasAttribute('data-pdf-open') || a.hasAttribute('data-video-open');
    return {
      el: overrideEl || a,
      linkEl: a,
      mode: isAnchorOnly ? 'nav' : 'action',
      label: isAnchorOnly ? '' : (text || '打开'),
      icon: inferIcon(a, text),
      pad: pad ?? (a.classList.contains('btn') ? 5 : 4),
      href: a.href,
      newTab,
      download: a.hasAttribute('download'),
      inertPopup: isPdfVideo || a.hasAttribute('data-no-cursor-nav'),
      deferNav: !isAnchorOnly && !newTab && !isPdfVideo && a.origin === location.origin,
    };
  }

  function findTarget(under) {
    if (!(under instanceof Element)) return null;
    if (under.closest(EXCLUDE_SELECTOR)) return null;
    vw = window.innerWidth;
    vh = window.innerHeight;

    // 1) 点在具体按钮 / 链接上：最高优先级
    const interactive = under.closest('a[href], button, summary, [role="button"], [data-cursor-label]');
    if (interactive instanceof HTMLElement && !isHiddenOrDisabled(interactive)) {
      // 若点在非链接展示卡内且点到的只是假 role 或非交互包装，继续向下判
      if (interactive.matches('a[href]')) {
        return makeLinkInfo(interactive);
      }
      if (interactive.matches('button, summary, [role="button"]')) {
        const r = interactive.getBoundingClientRect();
        const raw = interactive.getAttribute('data-cursor-label') || interactive.getAttribute('data-cur-action') || interactive.getAttribute('aria-label') || interactive.textContent || '';
        const isWideNavLike = interactive.closest(NAV_SELECTOR) && !interactive.classList.contains('btn') && !interactive.classList.contains('gp-sort-btn') && !interactive.classList.contains('ar-side-btn');
        if (isWideNavLike) {
          return { el: interactive, mode: 'nav', label: '', icon: '', pad: 4, inertPopup: true, deferNav: false };
        }
        const inFastGame = Boolean(interactive.closest('[data-fast-click]'));
        return {
          el: interactive,
          mode: 'action',
          label: inFastGame ? '' : (cleanText(stripLeadingIcon(raw), 15) || '点击'),
          icon: inferIcon(interactive, raw),
          pad: interactive.classList.contains('btn') ? 5 : 4,
          inertPopup: true, // 按钮动作不延迟，由按钮自己执行；崩解叠加播放
          deferNav: false,
          w: r.width,
        };
      }
      if (interactive.hasAttribute('data-cursor-label')) {
        return {
          el: interactive,
          mode: 'action',
          label: cleanText(interactive.getAttribute('data-cursor-label'), 18),
          icon: '→',
          pad: 6,
          inertPopup: true,
          deferNav: false,
        };
      }
    }

    // 2) 整卡可点容器：点在卡片非按钮区，行为与卡片主链接一致（跳转详情或主行动）
    const card = under.closest(ACTION_CARD_SELECTOR);
    if (card instanceof HTMLElement && !isHiddenOrDisabled(card)) {
      const mainLink = card.matches('a[href]')
        ? card
        : (card.querySelector('.card-action-detail') || card.querySelector('a.btn-primary') || card.querySelector('h2 a[href], h3 a[href], .work-entry-title a[href], a[href]'));
      const r = card.getBoundingClientRect();
      if (mainLink instanceof HTMLAnchorElement && r.width < vw * 0.98) {
        const info = makeLinkInfo(mainLink, card, 6);
        const titleEl = card.querySelector('.work-entry-title, .hp-pcard-name, .hp-vcard-title, h2, h3');
        if (titleEl) info.label = cleanText(titleEl.textContent || '', 14);
        return info;
      }
    }

    // 3) 画廊与视频海报图（自身有大图查看或播放行为）
    const gallery = under.closest('.work-gallery, .work-video-poster, [data-cur-action], .wg-slide-img');
    if (gallery instanceof HTMLElement && !isHiddenOrDisabled(gallery) && !gallery.matches('p, li, h2')) {
      if (gallery.hasAttribute('data-cur-action')) {
        return { el: gallery, mode: 'action', label: cleanText(gallery.getAttribute('data-cur-action'), 14), icon: '↗', pad: 5, inertPopup: true, deferNav: false };
      }
      if (gallery.classList.contains('work-video-poster')) {
        return { el: gallery, mode: 'action', label: '播放演示视频', icon: '▶', pad: 6, inertPopup: true, deferNav: false };
      }
      if (gallery.classList.contains('work-gallery')) {
        return { el: gallery, mode: 'action', label: '放大画面', icon: '↗', pad: 5, inertPopup: true, deferNav: false };
      }
    }

    // 4) 普通非链接大图：点击放大
    const img = under instanceof HTMLImageElement ? under : under.closest('img');
    if (img instanceof HTMLImageElement && !isHiddenOrDisabled(img)) {
      const r = img.getBoundingClientRect();
      if (r.width >= 90 && r.height >= 56 && !img.closest('a, button, .pdf-page, .rl-pdf-view, [data-pdf-open]')) {
        return { el: img, mode: 'action', label: '查看大图', icon: '↗', pad: 5, inertPopup: true, deferNav: false, zoomImg: true };
      }
    }

    // 5) 不可点击正文、标题、展示卡文字：贴合但绝不给勾（C 类）
    const inertCard = under.closest(INERT_CARD_SELECTOR);
    if (inertCard instanceof HTMLElement) {
      const r = inertCard.getBoundingClientRect();
      if (r.width < vw * 0.92 && r.height < 360) {
        return { el: inertCard, mode: 'text', label: '', icon: '', pad: 5 };
      }
      return { el: inertCard, mode: 'text', label: '', icon: '', pad: 5 };
    }

    const para = under.closest('p, li, h1, h2, h3, h4, dd, dt, blockquote, .meta-card, .meta-row');
    if (para instanceof HTMLElement && !isHiddenOrDisabled(para) && !para.closest('a, button')) {
      const r = para.getBoundingClientRect();
      if (r.width >= 36 && r.width < vw * 0.92 && r.height <= 220) {
        return { el: para, mode: 'text', label: '', icon: '', pad: 5 };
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

  let releaseUntil = 0;
  let releaseOrigin = null;

  function applyStateClasses() {
    const t = down ? downTarget : target;
    const mode = t ? t.mode : 'none';
    const isDownAction = down && !movedAway && downTarget && downTarget.mode === 'action';
    const isDownInert = down && !movedAway && (!downTarget || downTarget.mode !== 'action');
    tc.classList.toggle('is-targeting', mode !== 'none');
    tc.classList.toggle('is-text', mode === 'text');
    tc.classList.toggle('is-nav-target', mode === 'nav');
    tc.classList.toggle('is-down', down && !movedAway);
    tc.classList.toggle('is-down-active', Boolean(isDownAction));
    tc.classList.toggle('is-down-inert', Boolean(isDownInert));
  }

  function computeGoal(now) {
    if (now < releaseUntil && releaseOrigin) {
      // 崩解期间：前 180ms 小框贴着原地隐去，后 110ms 快速收回到鼠标周围 26px
      const sinceStart = BURST_TOTAL - (releaseUntil - now);
      const p = Math.min(1, Math.max(0, sinceStart / BURST_TOTAL));
      if (p < 0.58) {
        return { ...releaseOrigin, _hideFrame: true };
      }
      return { x: px - 13, y: py - 13, w: 26, h: 26, _fastReturn: true };
    }
    const t = down && !movedAway ? downTarget : target;
    if (t && t.el && t.el.isConnected && !isHiddenOrDisabled(t.el)) {
      const r = t.el.getBoundingClientRect();
      let pad = t.pad;
      if (down && !movedAway) {
        // A 类收紧锁定；B 类目录只轻收半格
        pad = t.mode === 'action' ? Math.max(1, t.pad - 4) : Math.max(2, t.pad - 1.5);
      }
      return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
    }
    const s = down && !movedAway ? 20 : 26;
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

    if (target && (!target.el || !target.el.isConnected || isHiddenOrDisabled(target.el))) {
      target = findTarget(document.elementFromPoint(px, py));
      applyStateClasses();
    }

    const goal = computeGoal(now);
    const hideFrameNow = Boolean(goal._hideFrame && !reducedMotion.matches);
    if (!geom || goal._fastReturn) {
      // 快速归位阶段从崩解原点平滑拉回鼠标
      if (!geom) geom = { x: goal.x, y: goal.y, w: goal.w, h: goal.h };
    }
    const rate = goal._fastReturn ? 46 : 30;
    const k = reducedMotion.matches ? 1 : 1 - Math.exp(-rate * dt);
    for (const p of ['x', 'y', 'w', 'h']) {
      geom[p] += (goal[p] - geom[p]) * k;
      if (Math.abs(goal[p] - geom[p]) < 0.08) geom[p] = goal[p];
    }

    const cw = corners[0]?.offsetWidth || 11;
    const ch = corners[0]?.offsetHeight || 11;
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

    tc.querySelectorAll('.cur-edge, .cur-edge-solid').forEach((edge) => {
      edge.style.transform = `translate3d(${geom.x.toFixed(2)}px, ${geom.y.toFixed(2)}px, 0)`;
      edge.style.width = `${geom.w.toFixed(2)}px`;
      edge.style.height = `${geom.h.toFixed(2)}px`;
    });

    // 细线勾：定位在左上角角标沿框线往内偏一点处（从角标折线长出）
    checkEl.style.transform = `translate3d(${x0.toFixed(2)}px, ${y0.toFixed(2)}px, 0)`;

    // 标签：只在 A 类可执行目标上显示；B 类目录与 C 类文本一律不弹行动标签
    const activeT = down && !movedAway ? downTarget : target;
    const showLabel = Boolean(activeT && activeT.mode === 'action' && activeT.label && now >= releaseUntil && !hideFrameNow);
    if (showLabel && labelEl && labelText && labelIcon) {
      if (labelText.textContent !== activeT.label) labelText.textContent = activeT.label;
      if (labelIcon.textContent !== activeT.icon) labelIcon.textContent = activeT.icon;
      labelEl.hidden = false;
      const lw = labelEl.offsetWidth || 130;
      const lh = labelEl.offsetHeight || 32;
      const lx = Math.max(10, Math.min(vw - lw - 10, geom.x));
      let ly = y1 + 10;
      if (ly + lh > vh - 12) ly = Math.max(68, y0 - lh - 10);
      labelEl.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
    } else if (labelEl) {
      labelEl.hidden = true;
    }

    tc.classList.toggle('is-frame-hidden', hideFrameNow);
    tc.classList.add('is-visible');
    rafId = window.requestAnimationFrame(paint);
  }

  function wake() {
    if (!rafId && inside && finePointer.matches) rafId = window.requestAnimationFrame(paint);
  }

  function hideTc() {
    inside = false;
    down = false;
    downTarget = null;
    downStart = null;
    movedAway = false;
    target = null;
    geom = null;
    releaseUntil = 0;
    releaseOrigin = null;
    if (pendingNavTimer) {
      clearTimeout(pendingNavTimer);
      pendingNavTimer = 0;
    }
    tc.classList.remove('is-visible', 'is-targeting', 'is-text', 'is-nav-target', 'is-down', 'is-down-inert', 'is-down-active', 'is-frame-hidden');
    if (labelEl) labelEl.hidden = true;
    if (tc.parentElement !== document.body) document.body.appendChild(tc);
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    lastFrame = 0;
  }

  /* ---------- 崩解：4 段 2px 细线头向外飞散 + 1 圈极淡细实线环（无彩色纸屑） ---------- */
  let lastBurstAt = 0;
  function spawnLineBurst(el) {
    if (reducedMotion.matches) return;
    const now = performance.now();
    if (now - lastBurstAt < 180) return;
    lastBurstAt = now;

    const host = (activeDialog && activeDialog.open) ? activeDialog : document.body;
    const r = el && el.isConnected ? el.getBoundingClientRect() : { left: px - 13, top: py - 13, width: 26, height: 26 };
    // 框最大不超过屏幕时按实际框，过大卡片限制线头长度在 84px 内更精致
    const pad = 4;
    const bx = r.left - pad;
    const by = r.top - pad;
    const bw = Math.min(r.width + pad * 2, 900);
    const bh = Math.min(r.height + pad * 2, 900);

    releaseOrigin = { x: bx, y: by, w: bw, h: bh };
    releaseUntil = now + BURST_TOTAL;
    wake();

    const segW = Math.min(Math.max(bw * 0.32, 26), 84);
    const segH = Math.min(Math.max(bh * 0.32, 26), 84);
    // 上、右、下、左 4 段细实线头（2px 粗）
    const segs = [
      { x: bx + (bw - segW) / 2, y: by, w: segW, h: 2, dx: 0, dy: -32, rot: -6 },
      { x: bx + bw - 2, y: by + (bh - segH) / 2, w: 2, h: segH, dx: 32, dy: 0, rot: 5 },
      { x: bx + (bw - segW) / 2, y: by + bh - 2, w: segW, h: 2, dx: 0, dy: 32, rot: 6 },
      { x: bx, y: by + (bh - segH) / 2, w: 2, h: segH, dx: -32, dy: 0, rot: -5 },
    ];
    segs.forEach((s) => {
      const line = document.createElement('i');
      line.className = 'cur-line-shard';
      line.style.left = `${s.x.toFixed(1)}px`;
      line.style.top = `${s.y.toFixed(1)}px`;
      line.style.width = `${s.w}px`;
      line.style.height = `${s.h}px`;
      host.appendChild(line);
      line.animate(
        [
          { transform: 'translate(0px, 0px) rotate(0deg) scale(1)', opacity: 0.95 },
          { transform: `translate(${s.dx}px, ${s.dy}px) rotate(${s.rot}deg) scale(0.72)`, opacity: 0 },
        ],
        { duration: BURST_TOTAL - 35, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
      ).onfinish = () => line.remove();
    });

    // 极淡细实线环（1px，非虚线、不厚重）
    const ring = document.createElement('div');
    ring.className = 'cur-thin-ring';
    ring.style.left = `${bx}px`;
    ring.style.top = `${by}px`;
    ring.style.width = `${bw}px`;
    ring.style.height = `${bh}px`;
    host.appendChild(ring);
    ring.animate(
      [
        { transform: 'scale(1)', opacity: 0.5 },
        { transform: 'scale(1.07)', opacity: 0 },
      ],
      { duration: BURST_TOTAL - 50, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    ).onfinish = () => ring.remove();

    window.setTimeout(() => {
      releaseOrigin = null;
      releaseUntil = 0;
      tc.classList.remove('is-frame-hidden');
      wake();
    }, BURST_TOTAL);

    window.dispatchEvent(new CustomEvent('cur-release-burst', { detail: { label: target?.label || '' } }));
  }

  /* ---------- 图片大图预览（非链接图片单击放大） ---------- */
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
      syncDialogMount();
    });
    document.body.appendChild(dlg);
    dlg.showModal();
    document.documentElement.classList.add('pdf-open');
    syncDialogMount();
  }

  function executeAction(t, e) {
    // 非链接的大图放大
    if (t.zoomImg && t.el instanceof HTMLImageElement) {
      showImageViewer(t.el);
      return;
    }
    // 整卡跳转（点在卡片非链接区）：跳主链接
    if (t.cardHref) {
      window.location.assign(t.cardHref);
      return;
    }
  }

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
    if (down && downStart) {
      const dist = Math.hypot(px - downStart.x, py - downStart.y);
      if (dist > DRAG_THRESHOLD && !movedAway) {
        movedAway = true;
        applyStateClasses();
      }
    }
    if (!down) {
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
    if (e.pointerType === 'touch' || e.button !== 0) return;
    const wasAction = down && !movedAway && downTarget && downTarget.mode === 'action';
    const releasedTarget = downTarget;
    down = false;
    downTarget = null;
    if (movedAway) suppressClickUntil = performance.now() + 350;
    movedAway = false;
    downStart = null;
    if (inside) {
      px = e.clientX;
      py = e.clientY;
      target = findTarget(document.elementFromPoint(px, py));
    }
    applyStateClasses();

    if (wasAction && releasedTarget && !(releasedTarget.el && releasedTarget.el.closest('[data-fast-click]'))) {
      // 检查松手位置仍有效（未跑出原目标太远，或整卡内仍属同一目标）
      const stillValid = target && target.mode === 'action' && (
        target.el === releasedTarget.el ||
        (releasedTarget.linkEl && target.linkEl === releasedTarget.linkEl) ||
        (releasedTarget.linkEl && target.el === releasedTarget.linkEl)
      );
      // 对链接：只要松手指针还在该链接可视矩形内即有效
      let insideRect = true;
      const boxEl = releasedTarget.linkEl || releasedTarget.el;
      if (boxEl && boxEl.isConnected) {
        const r = boxEl.getBoundingClientRect();
        insideRect = px >= r.left - 4 && px <= r.right + 4 && py >= r.top - 4 && py <= r.bottom + 4;
      }
      if (stillValid || insideRect) {
        spawnLineBurst(boxEl || releasedTarget.el);
      }
    }
    wake();
  }, { passive: true });

  // 1) 拖动后的松手：capture 拦截误触 click，防止长按选文字拖动后误跳转
  document.addEventListener('click', (e) => {
    if (performance.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
      suppressClickUntil = 0;
    }
  }, true);

  // 2) 站内普通跳转链接：等崩解末段（约 275ms）再跳转；外部新标签/下载/弹窗/锚点绝不拦截
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || e.detail === 0) return;
    const targetEl = e.target;
    if (!(targetEl instanceof Element)) return;

    // 非链接图片单击放大（如封面大图本身）
    if (targetEl instanceof HTMLImageElement && !targetEl.closest('a, button, dialog, [data-pdf-open], .work-gallery, .pdf-page')) {
      if (!targetEl.closest('.rl-pdf-view') && targetEl.getBoundingClientRect().width >= 90) {
        e.preventDefault();
        showImageViewer(targetEl);
        return;
      }
    }

    const a = targetEl.closest('a[href]');
    if (!(a instanceof HTMLAnchorElement)) return;
    if (a.closest(NAV_SELECTOR)) return; // 目录/导航链接一律原生即时滚动，绝不延迟
    if (a.hasAttribute('download') || a.hasAttribute('data-video-open') || a.hasAttribute('data-pdf-open') || a.hasAttribute('data-no-cursor-nav')) return;
    if (a.target === '_blank') return; // 外链新标签立即打开
    if (a.origin !== location.origin) return;
    const rawHref = a.getAttribute('href') || '';
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) return;
    const targetUrl = new URL(a.href, location.href);
    if (targetUrl.pathname === location.pathname && targetUrl.hash) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    if (pendingNavTimer) clearTimeout(pendingNavTimer);
    const hrefTo = a.href;
    pendingNavTimer = window.setTimeout(() => {
      pendingNavTimer = 0;
      window.location.assign(hrefTo);
    }, NAV_DELAY);
  }, true);

  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) hideTc(); }, { passive: true });
  document.documentElement.addEventListener('mouseleave', hideTc, { passive: true });
  window.addEventListener('mouseleave', hideTc, { passive: true });
  window.addEventListener('blur', hideTc);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hideTc(); });
  document.addEventListener('fullscreenchange', hideTc);
  window.addEventListener('scroll', () => {
    if (!inside) return;
    if (!down) target = findTarget(document.elementFromPoint(px, py));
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
  finePointer.addEventListener('change', (e) => { if (!e.matches) hideTc(); });
}
