/* =========================================================
   鼠标系统 · 双层（原生系统指针始终可见，不隐藏、不锁鼠标）
   1) 背景余晖层 .cur-trace：鼠标划过处点亮柔和青柠光，停留片刻后渐隐恢复原色；
      不画加号、不画方格、不画拖尾荧光棒；痕迹钉在页面上随滚动自然移动；
      静止不产生新光；鼠标移出窗口 / 弹窗 / 切后台即停。
      手机触屏：手指点按与滑动时轻点亮触点附近余晖，无假光标。
   2) 四角磁吸层 .cur-tc：仅在按钮与行动控件上展开吸附，四个角独立插值平滑移动；
      悬停普通标题/正文/目录/顶栏文字链接不出现选框；提示文字 15px 清晰可读。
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
  ];
  const labelEl = tc.querySelector('[data-cur-label]');

  /* ---------- 背景余晖：网格热量 + 延迟保持 + 指数渐隐，低清缓冲双线性放大成柔光 ---------- */
  const CELL = 34;          // 热力网格边长（仅计算用，不画格子）
  const RADIUS = 125;       // 鼠标影响半径
  const HOLD_MS = 650;      // 划过后保持多久开始恢复原色
  const DECAY = 1.85;       // 恢复速率（约 1.9s 淡尽）
  const PEAK_ALPHA = 68;    // 余晖最大不透明度（0-255，柔和青柠余晖，不挡阅读）

  // 离屏低分辨率画布：宽/高仅为格子数，绘制极快且放大后无颗粒方块感
  const off = document.createElement('canvas');
  const offCtx = off.getContext('2d');
  const field = new Map();   // key -> { col, row, x(page), y(page), heat, hitAt }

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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
        const falloff = Math.pow(1 - Math.sqrt(d2) / RADIUS, 1.7) * strength;
        const key = `${col}:${row}`;
        const item = field.get(key) || { col, row, heat: 0, hitAt: now };
        item.heat = Math.min(1, Math.max(item.heat, falloff));
        item.hitAt = now;
        field.set(key, item);
      }
    }
    wakeTrace();
  }

  function drawTrace(now) {
    rafId = 0;
    if (!traceActive || document.hidden || modalOpen()) {
      if (modalOpen() || document.hidden) {
        field.clear();
        ctx.clearRect(0, 0, vw, vh);
        traceActive = false;
      }
      return;
    }
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.08) : 0.016;
    lastFrame = now;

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
        let level;
        if (age < HOLD_MS) {
          level = it.heat;
        } else {
          level = it.heat * Math.exp(-DECAY * ((age - HOLD_MS) / 1000));
        }
        // 余晖衰减完后顺手清理，避免 Map 无限增长
        if (level < 0.012) {
          field.delete(key);
          continue;
        }
        any = true;
        const cx = it.col;
        // row 对应页面坐标，转回当前视口格子（页面滚动时痕迹跟着页面走）
        const visRow = Math.round(((it.row * CELL + CELL / 2) - scrollY) / CELL - 0.5);
        if (visRow < -1 || visRow > oh || cx < -1 || cx > ow) continue;
        const idx = (visRow * ow + cx) * 4;
        const a = Math.min(1, level) * PEAK_ALPHA;
        // 用最大 alpha 叠加，避免重复命中处过曝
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
    if (reducedMotion.matches || document.hidden) return;
    if (modalOpen()) return;
    traceActive = true;
    if (!rafId) rafId = window.requestAnimationFrame(drawTrace);
  }

  function sleepTrace(clearField = true) {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    traceActive = false;
    if (clearField) field.clear();
    if (ctx) ctx.clearRect(0, 0, vw, vh);
  }

  /* ---------- 目标层：按钮四角磁吸 + 信息提示 ---------- */
  const ACTION_SELECTOR = [
    'button',
    'a.btn',
    '.btn',
    '.card-action',
    '.carousel-toggle',
    '.gallery-arrow',
    '.hero-dot',
    '.archive-open',
    '.archive-dl',
    '.copy-btn',
    '.return-home',
    '.to-top',
    '.pdf-dialog-close',
    '.pdf-dialog-link',
    '.video-dialog-tool',
    '.video-dialog-close',
    '.gp-sort-btn',
    '.exit-card',
    '.footer-mail',
    'summary',
    '[role="button"]',
  ].join(', ');

  let pointer = { x: -200, y: -200 };
  let pointerInside = false;
  let targetEl = null;
  let geom = null;   // 插值后的 {x,y,w,h}
  let down = false;
  let tcRaf = 0;
  let tcLast = 0;
  let activeDialog = null;

  function isDisabled(el) {
    return el.matches(':disabled, [aria-disabled="true"], [hidden]');
  }

  function findAction(under) {
    if (!(under instanceof Element)) return null;
    if (under.closest('input, textarea, select, [contenteditable="true"]')) return null;
    // 明确排除：左侧目录、顶部导航、页脚导航的纯文字链接，正文标题段落
    if (under.closest('.page-toc, .side-nav, .primary-nav, .gp-genre-nav, .fcol-links, .mobile-panel')) {
      return null;
    }
    const el = under.closest(ACTION_SELECTOR);
    if (!(el instanceof HTMLElement) || isDisabled(el)) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= vh) return null;
    return el;
  }

  function labelFor(el) {
    let text = (el.getAttribute('data-cur-label') || el.textContent || el.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ')
      .trim();
    // 对纯图标按钮优先用 aria-label，避免内部嵌套文字重复
    if (!text) return '';
    if (text.length > 22) text = `${text.slice(0, 22)}…`;
    if (el instanceof HTMLAnchorElement && el.target === '_blank' && !text.includes('新标签')) {
      text += ' ↗';
    }
    return text;
  }

  function syncDialogMount() {
    const dlg = document.querySelector('dialog[open]');
    const nextParent = dlg || body;
    if (tc.parentElement !== nextParent) {
      nextParent.appendChild(tc);
    }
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
    // agentworld 同款临界阻尼插值系数 1 - exp(-24*dt)，四个角各自插值，框平滑飞向目标
    const k = 1 - Math.exp(-24 * dt);

    let targetRect = null;
    if (targetEl && targetEl.isConnected && !isDisabled(targetEl)) {
      const r = targetEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) targetRect = r;
    }

    let goal;
    if (targetRect) {
      const pad = down ? 2 : 6;
      goal = {
        x: targetRect.left - pad,
        y: targetRect.top - pad,
        w: targetRect.width + pad * 2,
        h: targetRect.height + pad * 2,
      };
    } else {
      // 不在按钮上：完全不显示选框，只保留背景余晖
      tc.classList.remove('is-visible', 'is-targeting');
      if (labelEl) labelEl.hidden = true;
      document.querySelectorAll('.is-cur-lit').forEach((el) => el.classList.remove('is-cur-lit'));
      targetEl = null;
      if (tcRaf) window.cancelAnimationFrame(tcRaf);
      tcRaf = 0;
      tcLast = 0;
      return;
    }

    if (!geom) geom = { ...goal };
    for (const p of ['x', 'y', 'w', 'h']) {
      geom[p] += (goal[p] - geom[p]) * k;
    }

    // 四个角坐标：左上、右上、右下、左下
    const pts = [
      [geom.x, geom.y],
      [geom.x + geom.w, geom.y],
      [geom.x + geom.w, geom.y + geom.h],
      [geom.x, geom.y + geom.h],
    ];
    corners.forEach((c, i) => {
      if (c) c.style.transform = `translate3d(${pts[i][0].toFixed(2)}px, ${pts[i][1].toFixed(2)}px, 0)`;
    });

    const isTargeting = Boolean(targetRect);
    tc.classList.add('is-visible');
    tc.classList.toggle('is-targeting', isTargeting);

    // 元素自身背景微亮（贴合“应该是背景，而不是外面这个选框”）
    document.querySelectorAll('.is-cur-lit').forEach((el) => {
      if (el !== targetEl) el.classList.remove('is-cur-lit');
    });
    if (targetEl) targetEl.classList.add('is-cur-lit');

    if (isTargeting && labelEl) {
      const text = labelFor(targetEl);
      if (text) {
        labelEl.textContent = text;
        labelEl.hidden = false;
        // 防溢出定位：默认在目标上方偏左，不够空间放目标下方
        const lw = labelEl.offsetWidth || 120;
        const lh = labelEl.offsetHeight || 30;
        let lx = targetRect.left - 2;
        lx = Math.max(10, Math.min(vw - lw - 10, lx));
        let ly = targetRect.top - lh - 12;
        if (ly < 70) ly = targetRect.bottom + 12;
        labelEl.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
      } else {
        labelEl.hidden = true;
      }
    } else if (labelEl) {
      labelEl.hidden = true;
    }

    const settled = Math.abs(goal.x - geom.x) < 0.25 && Math.abs(goal.y - geom.y) < 0.25
      && Math.abs(goal.w - geom.w) < 0.25 && Math.abs(goal.h - geom.h) < 0.25;
    if (!settled) {
      tcRaf = window.requestAnimationFrame(paintTc);
    } else {
      tcLast = 0;
    }
  }

  function wakeTc() {
    if (!tcRaf && !reducedMotion.matches && finePointer.matches) {
      tcRaf = window.requestAnimationFrame(paintTc);
    }
  }

  function hideTc() {
    tc.classList.remove('is-visible', 'is-targeting');
    if (labelEl) labelEl.hidden = true;
    document.querySelectorAll('.is-cur-lit').forEach((el) => el.classList.remove('is-cur-lit'));
    targetEl = null;
    geom = null;
    if (tcRaf) window.cancelAnimationFrame(tcRaf);
    tcRaf = 0;
    tcLast = 0;
    tc.parentElement !== body && body.appendChild(tc);
  }

  /* ---------- 事件绑定 ---------- */
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') {
      // 手机端：手指触摸滑动时轻点背景余晖，不产生自定义光标
      if (reducedMotion.matches) return;
      if (e.buttons || e.pressure > 0) injectHeat(e.clientX, e.clientY, 0.55);
      return;
    }
    if (!finePointer.matches) return;
    // 边界保护：靠近视口最边缘视为已离开
    if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= vw - 1 || e.clientY >= vh - 1) {
      pointerInside = false;
      hideTc();
      return;
    }
    pointerInside = true;
    pointer = { x: e.clientX, y: e.clientY };
    const prevTarget = targetEl;
    targetEl = findAction(document.elementFromPoint(e.clientX, e.clientY));
    if (targetEl !== prevTarget) wakeTc();
    else wakeTc();
    syncDialogMount();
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
    targetEl = findAction(document.elementFromPoint(e.clientX, e.clientY));
    syncDialogMount();
    wakeTc();
  }, { passive: true });

  window.addEventListener('pointerup', () => {
    down = false;
    tc.classList.remove('is-down');
    wakeTc();
  }, { passive: true });

  // 鼠标移出窗口：收起目标层并让背景余晖自然衰减（触屏 tap 结束也会触发 pointerleave，绝不据此清触屏余晖）
  const isMouseEvent = (e) => !e || !e.pointerType || e.pointerType === 'mouse';
  document.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget && isMouseEvent(e)) {
      pointerInside = false;
      hideTc();
      wakeTrace(); // 让已有余晖按自身衰减节奏淡完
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
    tc.classList.remove('is-down');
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

  // 滚动：痕迹坐标已按页面 pageY 存储，随内容移动；目标框跟随按钮重算
  window.addEventListener('scroll', () => {
    if (pointerInside) {
      targetEl = findAction(document.elementFromPoint(pointer.x, pointer.y));
      wakeTc();
    }
    if (traceActive) wakeTrace();
  }, { passive: true });

  window.addEventListener('resize', () => {
    resizeTrace();
    if (pointerInside) {
      targetEl = findAction(document.elementFromPoint(pointer.x, pointer.y));
      wakeTc();
    }
  }, { passive: true });

  document.addEventListener('fullscreenchange', () => {
    hideTc();
    if (document.fullscreenElement) sleepTrace(true);
  });

  // 弹窗打开/关闭：隐藏背景余晖避免透进遮罩或耗电，弹窗内按钮仍有吸附框
  const classObs = new MutationObserver(() => {
    if (modalOpen()) sleepTrace(true);
    if (pointerInside) {
      syncDialogMount();
      targetEl = findAction(document.elementFromPoint(pointer.x, pointer.y));
      wakeTc();
    }
  });
  classObs.observe(html, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('close', () => {
    syncDialogMount();
    if (pointerInside) {
      targetEl = findAction(document.elementFromPoint(pointer.x, pointer.y));
      wakeTc();
    }
  }, true);

  // 媒体查询动态切换（例如外接鼠标插到平板上，或系统开启减少动效）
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
