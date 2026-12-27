/* ==========================================================================
   像素小狗「阿柴」· 互动小玩具引擎
   挂载范围：仅挂载在带 data-buddy-root 的 Lab 页面（/preview/ 与 /preview/ambush-room/）。
   正式主页与普通作品集页面完全不加载、不出现。

   1. 跟随与框联动：小狗蹦跳追随鼠标；鼠标悬停在按钮/卡片上时小狗跳到目标框角上蹲坐。
   2. 拖拽与回弹：Pointer Capture 拎起果冻拉伸，甩出去撞墙反弹，随后随机用「空翻飞回 / 高抛落回 / 连跳奔回」三种形式回来。
   3. 跨页跟随：sessionStorage 记录上一页相对位置 (xRatio, yRatio)。切真实 URL 时从上一页位置跑过来；切 Lab 页签时直接跟着你去新页签。
   4. 页面投放与埋伏惊吓：
      - 丢进本页房间 → 藏进该房间，鼠标移进房间（或点「进房间看看」）时突然蹦出来吓你一跳。
      - 丢进某个 Lab 页签 / 隔壁真实页面 → 小狗在那边埋伏；你切到那个页签或打开那个页面时，它突然蹦出来吓你一跳再跟你走。
      - 往屏幕边缘用力甩 → 小狗飞出屏幕，过一会儿在屏幕边缘探头偷看，鼠标一靠近就蹦出来。
   5. 文本击溃试验（只作用于 [data-buddy-breakable]，可一键完整复原）：
      - 击溃：文字被小狗撞散，按字符向外抛飞、落地散落。
      - 打乱：字序随机洗牌。
      - 复原：字符弹回原位并恢复原始干净 HTML。
   性能：rAF 只在运动/拖拽/飞行/探头时运行，静止自动停帧；全部位移走 transform 合成属性。
   ========================================================================== */

(function () {
  const root = document.querySelector('[data-buddy-root]');
  if (!root) return;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!fine.matches) return;

  const STORAGE_KEY = 'lab-buddy-state-v1';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function readState() {
    try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; }
  }
  function writeState(obj) {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch { /* ignore */ }
  }

  /* ---------------- 1. 造型 ---------------- */
  const DOG_W = 64;
  const DOG_H = 54;
  const wrap = document.createElement('div');
  wrap.className = 'buddy-dog';
  wrap.setAttribute('data-cur-skip', '');
  wrap.setAttribute('role', 'button');
  wrap.setAttribute('tabindex', '0');
  wrap.setAttribute('aria-label', '像素小狗阿柴：按住拖动甩它、丢进房间埋伏，单击摸头');
  wrap.dataset.mood = 'normal';

  const inner = document.createElement('div');
  inner.className = 'b-inner';
  inner.innerHTML = `
  <svg class="b-sprite" viewBox="0 0 64 58" width="64" height="58" fill="none" shape-rendering="geometricPrecision" aria-hidden="true">
    <g class="b-tail"><path d="M47 33 h7 v-5 h5 v9 h-5 v5 h-7 z" fill="#d98945"/><rect x="54" y="25" width="4" height="4" fill="#f4e4ce"/></g>
    <g class="b-leg-b1"><rect x="41" y="39" width="7" height="12" rx="1.5" fill="#b96c30"/></g>
    <g class="b-leg-f1"><rect x="19" y="39" width="6" height="12" rx="1.5" fill="#b96c30"/></g>
    <g class="b-body"><rect x="16" y="26" width="33" height="20" rx="7" fill="#df924b"/><rect x="18" y="36" width="28" height="10" rx="4" fill="#f6ead7"/></g>
    <g class="b-leg-b2"><rect x="45" y="40" width="7" height="12" rx="2" fill="#df924b"/><rect x="45" y="49" width="7" height="3" fill="#f6ead7"/></g>
    <g class="b-leg-f2"><rect x="15" y="40" width="7" height="12" rx="2" fill="#df924b"/><rect x="15" y="49" width="7" height="3" fill="#f6ead7"/></g>
    <g class="b-scarf"><rect x="13" y="24" width="30" height="6" rx="2" fill="#c8ee58"/><path d="M24 29 h10 l-5 8 z" fill="#c8ee58"/><rect x="24" y="29" width="4" height="3" fill="#9cc235"/></g>
    <g class="b-head">
      <g class="b-ear-l"><path d="M7 12 L11 0 L22 9 Z" fill="#c97936"/><path d="M10 11 L12 4 L19 10 Z" fill="#f3c6a0"/></g>
      <g class="b-ear-r"><path d="M29 9 L40 0 L44 12 Z" fill="#c97936"/><path d="M32 10 L39 4 L41 11 Z" fill="#f3c6a0"/></g>
      <rect x="6" y="7" width="40" height="24" rx="11" fill="#e5944c"/>
      <ellipse cx="18" cy="23" rx="9" ry="7" fill="#f8efe0"/><ellipse cx="34" cy="23" rx="9" ry="7" fill="#f8efe0"/>
      <rect class="b-blush" x="10" y="20" width="6" height="3" rx="1.5" fill="#f0a294"/>
      <rect class="b-blush" x="36" y="20" width="6" height="3" rx="1.5" fill="#f0a294"/>
      <g class="b-eye-l"><rect x="13" y="13" width="5" height="6" rx="2" fill="#24201c"/><rect x="14" y="14" width="2" height="2" fill="#fff"/></g>
      <g class="b-eye-r"><rect x="34" y="13" width="5" height="6" rx="2" fill="#24201c"/><rect x="35" y="14" width="2" height="2" fill="#fff"/></g>
      <g class="b-eye-happy" style="display:none" stroke="#24201c" stroke-width="2.2" stroke-linecap="round" fill="none"><path d="M12 17 l3 -3 l3 3"/><path d="M33 17 l3 -3 l3 3"/></g>
      <g class="b-eye-dizzy" style="display:none" stroke="#24201c" stroke-width="1.8" stroke-linecap="round"><path d="M13 13 l5 6 M18 13 l-5 6 M34 13 l5 6 M39 13 l-5 6"/></g>
      <rect x="23" y="20" width="6" height="4" rx="2" fill="#2c2621"/>
      <path d="M26 24 v3 M22 27 q4 3 8 0" stroke="#2c2621" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    </g>
  </svg>
  <div class="b-bubble" data-buddy-bubble hidden></div>`;
  wrap.appendChild(inner);

  const shadow = document.createElement('div');
  shadow.className = 'buddy-shadow';
  document.body.append(shadow, wrap);

  const stashChip = document.createElement('div');
  stashChip.className = 'buddy-stash-chip';
  stashChip.hidden = true;
  document.body.appendChild(stashChip);

  const $ = (s) => inner.querySelector(s);
  const elHead = $('.b-head');
  const elTail = $('.b-tail');
  const elEyeL = $('.b-eye-l');
  const elEyeR = $('.b-eye-r');
  const elHappy = $('.b-eye-happy');
  const elDizzy = $('.b-eye-dizzy');
  const elLegB1 = $('.b-leg-b1');
  const elLegB2 = $('.b-leg-b2');
  const elLegF1 = $('.b-leg-f1');
  const elLegF2 = $('.b-leg-f2');
  const elEarL = $('.b-ear-l');
  const elEarR = $('.b-ear-r');
  const bubbleEl = $('[data-buddy-bubble]');

  elTail.style.transformOrigin = '48px 36px';
  elHead.style.transformOrigin = '26px 28px';
  elLegB1.style.transformOrigin = '44px 40px';
  elLegB2.style.transformOrigin = '48px 40px';
  elLegF1.style.transformOrigin = '22px 40px';
  elLegF2.style.transformOrigin = '18px 40px';
  elEarL.style.transformOrigin = '14px 11px';
  elEarR.style.transformOrigin = '36px 11px';

  /* ---------------- 2. 状态 ---------------- */
  let x = window.innerWidth * 0.72;
  let y = window.innerHeight * 0.64;
  let hopOffset = 0;
  let vx = 0;
  let vy = 0;
  let mx = x + 60;
  let my = y;
  let rot = 0;
  let spinDeg = 0;
  let leanDeg = 0;
  let squashX = 1;
  let squashY = 1;
  // follow | drag | fly | return_arc | hide_zone | offscreen_wait | peek | hiding_stash | stashed_remote
  let mode = 'follow';
  let mood = 'normal';
  let draggingPointerId = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  const velHistory = [];
  let downPos = null;
  let downTime = 0;
  let flight = null; // { fromX, fromY, toX, toY, t0, dur, arc, spin, onDone }
  let hideTargetId = null;
  let stashedTab = null;
  let stashedPath = null;
  let offscreenSide = 'right';
  let offscreenUntil = 0;
  let peekStart = 0;
  let stashMoveAcc = 0;
  let lastSmX = null;
  let lastSmY = null;
  let lastSmashAt = 0;
  let breakMode = false;
  let boxTargetRect = null; // 鼠标当前悬停的可框目标 rect（在 pointermove 中计算）
  let rafId = 0;
  let lastT = 0;
  let nextBlinkAt = performance.now() + 1800;
  let blinkUntil = 0;
  let bubbleTimer = 0;
  let persistTick = 0;
  const vw = () => window.innerWidth;
  const vh = () => window.innerHeight;

  function say(text, ms = 1600) {
    if (!bubbleEl) return;
    bubbleEl.textContent = text;
    bubbleEl.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubbleEl.hidden = true; }, ms);
  }

  function setMood(m, duration = 0) {
    mood = m;
    wrap.dataset.mood = m;
    const isHappy = m === 'happy' || m === 'heart';
    const isDizzy = m === 'dizzy';
    elEyeL.style.display = isHappy || isDizzy ? 'none' : '';
    elEyeR.style.display = isHappy || isDizzy ? 'none' : '';
    elHappy.style.display = isHappy ? '' : 'none';
    elDizzy.style.display = isDizzy ? '' : 'none';
    if (duration > 0) {
      setTimeout(() => { if (mood === m) setMood('normal'); }, duration);
    }
  }

  function setLegsReset() {
    elLegB1.style.transform = 'rotate(0deg)';
    elLegB2.style.transform = 'rotate(0deg)';
    elLegF1.style.transform = 'rotate(0deg)';
    elLegF2.style.transform = 'rotate(0deg)';
  }

  function tabLabel(key) {
    return ({ analysis: '拆解案', cursor: '特效演示', home: '开始部分', buddy: '小游戏' })[key] || key;
  }
  function pathLabel(p) {
    if (!p) return '';
    if (p.includes('ambush-room')) return '隔壁小屋';
    return '开始部分主页';
  }

  function persistNow() {
    if (mode === 'drag') return;
    writeState({
      path: location.pathname,
      xRatio: Math.max(0.04, Math.min(0.96, x / vw())),
      yRatio: Math.max(0.08, Math.min(0.92, y / vh())),
      ts: Date.now(),
      stashedTab: mode === 'stashed_remote' ? stashedTab : null,
      stashedPath: mode === 'stashed_remote' ? stashedPath : null,
    });
  }

  function schedulePersist() {
    const now = performance.now();
    if (now - persistTick < 350) return;
    persistTick = now;
    persistNow();
  }

  function refreshStashChip() {
    if (mode !== 'stashed_remote') {
      stashChip.hidden = true;
      return;
    }
    stashChip.hidden = false;
    const label = stashedTab ? `页签「${tabLabel(stashedTab)}」` : `页面「${pathLabel(stashedPath)}」`;
    stashChip.innerHTML = `<span class="bsc-dot"></span><span>阿柴埋伏在${label}里，等你去找它</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bsc-go';
    btn.textContent = '去找它 →';
    btn.addEventListener('click', () => {
      if (stashedTab) {
        if (typeof window.__labSwitch === 'function') window.__labSwitch(stashedTab);
      } else if (stashedPath) {
        location.href = stashedPath;
      }
    });
    stashChip.appendChild(btn);
  }

  /* ---------------- 3. 启动与埋伏 ---------------- */
  function beginLocalAmbush() {
    stashedTab = null;
    stashedPath = null;
    x = vw() * 0.84;
    y = vh() * 0.76;
    mx = x; my = y;
    hopOffset = 0;
    mode = 'hiding_stash';
    stashMoveAcc = 0;
    lastSmX = null;
    lastSmY = null;
    wrap.style.opacity = '0';
    wrap.classList.add('is-away');
    stashChip.hidden = true;
    persistNow();
    render(performance.now());
    setTimeout(() => {
      if (mode === 'hiding_stash') scareJumpOut();
    }, 1500);
  }

  function initFromStorage() {
    const st = readState();
    const now = Date.now();
    const fresh = st && now - st.ts < 20 * 60 * 1000;
    const force = new URL(location.href).searchParams.get('buddySurprise') === '1';
    if (force || (fresh && st.stashedPath === location.pathname)) {
      beginLocalAmbush();
      return;
    }
    if (fresh && st.stashedTab) {
      if (location.pathname.includes('/preview/') && activeTab() === st.stashedTab) {
        beginLocalAmbush();
        return;
      }
      stashedTab = st.stashedTab;
      mode = 'stashed_remote';
      x = vw() * 0.85; y = vh() * 0.76;
      wrap.style.opacity = '0';
      wrap.classList.add('is-away');
      render(performance.now());
      refreshStashChip();
      return;
    }

    if (fresh && st.path && st.path !== location.pathname) {
      // 跨 URL 跟随：从上一页的相对位置出现，沿弧线奔向你
      x = Math.min(vw() - 50, Math.max(50, st.xRatio * vw()));
      y = Math.min(vh() - 70, Math.max(90, st.yRatio * vh()));
      mx = Math.min(vw() - 80, x + 120);
      my = Math.max(100, y - 10);
      mode = 'return_arc';
      flight = {
        fromX: x, fromY: y, toX: mx + 36, toY: my,
        t0: performance.now(), dur: reduceMotion ? 180 : 700,
        arc: reduceMotion ? 0 : -95, spin: 360,
        onDone: () => { setMood('happy', 1300); say('我跟你过来啦！', 1800); },
      };
      persistNow();
      wake();
      return;
    }

    if (fresh && st.path === location.pathname) {
      x = st.xRatio * vw();
      y = st.yRatio * vh();
    } else {
      x = vw() * 0.72;
      y = vh() * 0.64;
    }
    mx = x + 50; my = y;
    mode = 'follow';
  }

  function activeTab() {
    return document.body.dataset.labActiveTab || '';
  }

  /* ---------------- 4. 动作原语 ---------------- */
  function startArcTo(tx, ty, dur = 480, arc = -90, spin = 0, onDone = null) {
    flight = {
      fromX: x, fromY: y, toX: tx, toY: ty,
      t0: performance.now(),
      dur: reduceMotion ? Math.min(dur, 180) : dur,
      arc: reduceMotion ? 0 : arc,
      spin: reduceMotion ? 0 : spin,
      onDone,
    };
    mode = 'return_arc';
    squashX = 1.14;
    squashY = 0.86;
    wake();
  }

  function bounceBackHome() {
    const tx = Math.min(vw() - 80, Math.max(80, mx));
    const ty = Math.min(vh() - 80, Math.max(100, my - 6));
    startArcTo(tx + 38, ty - 10, 600, -Math.min(200, Math.hypot(tx - x, ty - y) * 0.28), 360, () => {
      setMood('happy', 1400);
    });
    persistNow();
  }

  function scareJumpOut() {
    const fromX = x;
    const fromY = y;
    wrap.classList.remove('is-away', 'is-peek-edge');
    wrap.style.opacity = '1';
    const tx = Math.min(vw() - 110, Math.max(110, mx + (mx > vw() * 0.75 ? -150 : 40)));
    const ty = Math.min(vh() - 110, Math.max(130, my - 30));
    mode = 'return_arc';
    flight = {
      fromX, fromY, toX: tx, toY: ty,
      t0: performance.now(), dur: reduceMotion ? 180 : 400,
      arc: -135, spin: -360,
      onDone: () => {
        setMood('happy', 1800);
        spawnSparkBurst(x, y - 20, '#c8ee58');
        say(['汪！！吓到了吧！', '嘿嘿，找到我了吗？', '嗷呜！我在这儿呢！'][Math.floor(Math.random() * 3)], 1900);
        stashedTab = null;
        stashedPath = null;
        stashChip.hidden = true;
        persistNow();
      },
    };
    wake();
  }

  function spawnSparkBurst(cx, cy, color) {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      const s = document.createElement('i');
      s.className = 'b-spark';
      s.style.left = `${cx.toFixed(0)}px`;
      s.style.top = `${cy.toFixed(0)}px`;
      s.style.background = color;
      document.body.appendChild(s);
      const anim = s.animate(
        [
          { transform: 'translate(-50%, -50%) translate(0px, 0px) scale(1)', opacity: 1 },
          { transform: `translate(-50%, -50%) translate(${(Math.cos(a) * 50).toFixed(0)}px, ${(Math.sin(a) * 50).toFixed(0)}px) scale(0.2)`, opacity: 0 },
        ],
        { duration: 440, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
      );
      anim.onfinish = () => s.remove();
    }
  }

  function enterOffscreen(side) {
    offscreenSide = side;
    mode = 'offscreen_wait';
    rot = 0; spinDeg = 0; leanDeg = 0; hopOffset = 0;
    setMood('scared', 800);
    wrap.style.opacity = '0';
    wrap.classList.remove('is-peek-edge');
    offscreenUntil = performance.now() + 1300 + Math.random() * 900;
    persistNow();
    wake();
  }

  /* ---------------- 5. 文本击溃 / 打乱 / 复原 ---------------- */
  root.querySelectorAll('[data-buddy-breakable]').forEach((el) => {
    el._origHTML = el.innerHTML;
  });

  function prepareBreakable(el) {
    if (el._origHTML === undefined) el._origHTML = el.innerHTML;
    if (el.dataset.buddyPrepared === '1') return el._charSpans || [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (n.parentElement && n.parentElement.closest('script, style')) continue;
      textNodes.push(n);
    }
    const tokens = [];
    for (const tn of textNodes) {
      const txt = tn.nodeValue || '';
      if (!txt.trim()) continue;
      const frag = document.createDocumentFragment();
      const re = /[A-Za-z0-9]+(?:[._+/-][A-Za-z0-9]+)*|\s+|[^\sA-Za-z0-9]/g;
      let m;
      while ((m = re.exec(txt)) !== null) {
        const tok = m[0];
        if (/^\s+$/.test(tok)) frag.appendChild(document.createTextNode(tok));
        else {
          const s = document.createElement('span');
          s.className = 'bc-char';
          s.textContent = tok;
          s.style.display = 'inline-block';
          frag.appendChild(s);
          tokens.push(s);
        }
      }
      tn.parentNode.replaceChild(frag, tn);
    }
    el.dataset.buddyPrepared = '1';
    el._charSpans = tokens;
    return tokens;
  }

  function getVisibleBreakables() {
    return Array.from(root.querySelectorAll('[data-buddy-breakable]')).filter((el) => {
      if (el.closest('[hidden]')) return false;
      const r = el.getBoundingClientRect();
      return r.bottom > 40 && r.top < vh() - 20 && r.width > 10;
    });
  }

  function smashLine(el, impactX, impactY) {
    const chars = Array.from(prepareBreakable(el));
    if (!chars.length) return;
    const candidates = chars
      .map((c) => {
        const r = c.getBoundingClientRect();
        return { c, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      })
      .filter((it) => Math.hypot(it.cx - impactX, it.cy - impactY) < 240);
    candidates.sort((a, b) => Math.hypot(a.cx - impactX, a.cy - impactY) - Math.hypot(b.cx - impactX, b.cy - impactY));
    const chosen = candidates.slice(0, 72);
    chosen.forEach(({ c, cx, cy }, idx) => {
      if (c._buddyAnim) c._buddyAnim.cancel();
      const dist = Math.max(20, Math.hypot(cx - impactX, cy - impactY));
      const nx = (cx - impactX) / dist;
      const ny = (cy - impactY) / dist;
      // 按原文字顺序扇形展开，保证相邻字符最终落点彼此分开不重叠成一团乱麻
      const fanCenter = (idx - (chosen.length - 1) / 2) * 11;
      const dx = fanCenter * 2.1 + nx * 65 + (Math.random() - 0.5) * 22;
      const peakUp = -(70 + Math.random() * 115) + ny * 20;
      const lane = (idx % 3) * 16;
      const fallY = 18 + lane + Math.random() * 10;
      const rotEnd = (dx >= 0 ? 1 : -1) * (45 + Math.random() * 150);
      const endTf = `translate3d(${dx.toFixed(1)}px, ${fallY.toFixed(1)}px, 0px) rotate(${rotEnd.toFixed(0)}deg)`;
      c._buddyEndTf = endTf;
      const anim = c.animate(
        [
          { transform: 'translate3d(0px, 0px, 0px) rotate(0deg)', opacity: 1, offset: 0 },
          { transform: `translate3d(${(dx * 0.55).toFixed(1)}px, ${peakUp.toFixed(1)}px, 0px) rotate(${(rotEnd * 0.5).toFixed(0)}deg)`, opacity: 1, offset: 0.34 },
          { transform: `translate3d(${(dx * 0.92).toFixed(1)}px, ${(fallY + 8).toFixed(1)}px, 0px) rotate(${(rotEnd * 0.9).toFixed(0)}deg)`, opacity: 0.85, offset: 0.75 },
          { transform: endTf, opacity: 0.55, offset: 1 },
        ],
        { duration: reduceMotion ? 240 : 820 + Math.random() * 140, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)', fill: 'forwards' },
      );
      c._buddyAnim = anim;
      c.dataset.broken = '1';
    });
    say('击溃！', 1100);
  }

  function smashRandomVisibleLine() {
    const lines = getVisibleBreakables();
    if (!lines.length) {
      say('去小狗页签的文字沙盒试试~', 1500);
      return false;
    }
    const scored = lines.map((el) => {
      const chars = prepareBreakable(el);
      const broken = chars.filter((c) => c.dataset.broken === '1').length;
      return { el, ratio: chars.length ? broken / chars.length : 0 };
    });
    scored.sort((a, b) => a.ratio - b.ratio);
    const pool = scored.slice(0, Math.min(3, scored.length));
    const targetLine = pool[Math.floor(Math.random() * pool.length)].el;
    const r = targetLine.getBoundingClientRect();
    const ix = r.left + Math.min(r.width * 0.5, 160);
    const iy = r.top + r.height / 2;
    startArcTo(ix, iy - 8, 280, -72, 360, () => {
      smashLine(targetLine, ix, iy);
      mode = 'follow';
    });
    return true;
  }

  function scrambleRandomVisibleLine() {
    const lines = getVisibleBreakables();
    if (!lines.length) {
      say('去小狗页签的文字沙盒试试~', 1500);
      return false;
    }
    const line = lines[Math.floor(Math.random() * lines.length)];
    line.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const chars = Array.from(prepareBreakable(line));
    if (chars.length < 4) return false;
    const pool = chars.map((c) => c.textContent || '');
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    chars.forEach((c, i) => {
      if (c._buddyAnim) { c._buddyAnim.cancel(); c._buddyAnim = null; }
      c.style.transform = '';
      c.style.position = '';
      c.style.zIndex = '';
      delete c.dataset.broken;
      c.textContent = pool[i];
      c.animate([{ transform: 'scale(0.72)', opacity: 0.35 }, { transform: 'scale(1)', opacity: 1 }], { duration: 230, easing: 'ease-out' });
    });
    say('汪？顺序乱啦！', 1400);
    return true;
  }

  function restoreAllText() {
    let count = 0;
    root.querySelectorAll('[data-buddy-breakable]').forEach((el) => {
      if (el._origHTML === undefined || el.dataset.buddyPrepared !== '1') return;
      count++;
      const chars = el._charSpans || [];
      let anyBroken = false;
      chars.forEach((c) => {
        if (c._buddyAnim) { c._buddyAnim.cancel(); c._buddyAnim = null; }
        c.style.position = '';
        c.style.zIndex = '';
        delete c.dataset.broken;
        if (c._buddyEndTf && !reduceMotion) {
          anyBroken = true;
          c.style.transform = c._buddyEndTf;
          const anim = c.animate(
            [{ transform: c._buddyEndTf }, { transform: 'translate3d(0px, 0px, 0px) rotate(0deg)' }],
            { duration: 450, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          );
          anim.onfinish = () => { c.style.transform = ''; };
        }
      });
      const restoreHtml = () => {
        el.innerHTML = el._origHTML;
        delete el.dataset.buddyPrepared;
        el._charSpans = null;
      };
      if (anyBroken) setTimeout(restoreHtml, 460);
      else restoreHtml();
    });
    if (count) say('全部复原啦！', 1400);
  }

  /* ---------------- 6. 主循环 ---------------- */
  function computeBoxTarget() {
    boxTargetRect = null;
    if (mx < 2 || my < 2 || mx > vw() - 2 || my > vh() - 2) return;
    const under = document.elementFromPoint(mx, my);
    if (!(under instanceof Element) || under.closest('.buddy-dog')) return;
    const box = under.closest('a.btn, button.btn, .hp3-card, .wsp-btn, [data-buddy-perch]');
    if (!box || box.closest('[hidden]')) return;
    const r = box.getBoundingClientRect();
    if (r.width >= 12 && r.height >= 12 && r.bottom > 0 && r.top < vh()) boxTargetRect = r;
  }

  function isDialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function tick(now) {
    rafId = 0;
    if (document.hidden) return;
    const dt = lastT ? Math.min((now - lastT) / 1000, 0.04) : 0.016;
    lastT = now;

    squashX += (1 - squashX) * Math.min(1, dt * 14);
    squashY += (1 - squashY) * Math.min(1, dt * 14);
    leanDeg *= Math.pow(0.001, dt);
    hopOffset = 0;

    if (mode === 'follow') {
      if (!isDialogOpen()) {
        let gx;
        let gy;
        if (boxTargetRect) {
          const standRight = boxTargetRect.left + boxTargetRect.width * 0.5 < vw() * 0.55;
          gx = standRight ? boxTargetRect.right - 22 : boxTargetRect.left - 42;
          gy = boxTargetRect.top - 8;
        } else {
          gx = mx > vw() - 110 ? mx - 64 : mx + 58;
          gy = my + 8;
          gx = Math.min(vw() - 50, Math.max(50, gx));
          gy = Math.min(vh() - 70, Math.max(84, gy));
        }

        const dx = gx - x;
        const dy = gy - y;
        const dist = Math.hypot(dx, dy);

        if (breakMode && now - lastSmashAt > 2800) {
          lastSmashAt = now;
          smashRandomVisibleLine();
          return;
        }

        if (dist > 24) {
          const step = Math.min(1, dt * (dist > 180 ? 10 : 7.5));
          x += dx * step;
          y += dy * step;
          hopOffset = -Math.abs(Math.sin(now * 0.02)) * Math.min(1, dist / 260) * 17;
          leanDeg = Math.max(-14, Math.min(14, dx * 0.05));
          const swing = Math.sin(now * 0.032) * 28 * Math.min(1, dist / 200);
          elLegB1.style.transform = `rotate(${swing.toFixed(1)}deg)`;
          elLegB2.style.transform = `rotate(${(-swing).toFixed(1)}deg)`;
          elLegF1.style.transform = `rotate(${(-swing).toFixed(1)}deg)`;
          elLegF2.style.transform = `rotate(${swing.toFixed(1)}deg)`;
          schedulePersist();
        } else {
          setLegsReset();
        }
      }
    } else if (mode === 'return_arc' && flight) {
      const p = Math.min(1, (now - flight.t0) / flight.dur);
      const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      x = flight.fromX + (flight.toX - flight.fromX) * ease;
      y = flight.fromY + (flight.toY - flight.fromY) * ease + Math.sin(p * Math.PI) * flight.arc;
      spinDeg = flight.spin * ease;
      elLegB1.style.transform = 'rotate(26deg)';
      elLegB2.style.transform = 'rotate(-20deg)';
      elLegF1.style.transform = 'rotate(-28deg)';
      elLegF2.style.transform = 'rotate(20deg)';
      if (p >= 1) {
        spinDeg = 0;
        squashX = 1.32;
        squashY = 0.68;
        setLegsReset();
        const done = flight.onDone;
        flight = null;
        mode = 'follow';
        if (done) done();
        persistNow();
      }
    } else if (mode === 'fly') {
      vy += 1550 * dt;
      x += vx * dt;
      y += vy * dt;
      rot += vx * 0.35 * dt;

      if (x < -120 || x > vw() + 120 || y > vh() + 110 || y < -180) {
        enterOffscreen(x < vw() / 2 ? 'left' : 'right');
        render(now);
        return;
      }
      if (y > vh() - 42) {
        y = vh() - 42;
        if (Math.abs(vy) > 170) {
          squashX = 1.34;
          squashY = 0.66;
          vy = -Math.abs(vy) * 0.5;
          vx *= 0.76;
        } else {
          vy = 0;
          vx *= 0.84;
        }
      }
      if (x < 34) { x = 34; vx = Math.abs(vx) * 0.62; rot = -rot * 0.5; }
      if (x > vw() - 34) { x = vw() - 34; vx = -Math.abs(vx) * 0.62; rot = -rot * 0.5; }

      const speed = Math.hypot(vx, vy);
      if ((speed < 95 && y >= vh() - 46) || (flight && now - flight.t0 > 2200)) {
        rot = 0;
        vx = 0; vy = 0;
        say('飞回来找你~', 1300);
        bounceBackHome();
      }
    } else if (mode === 'offscreen_wait') {
      if (now > offscreenUntil) {
        mode = 'peek';
        peekStart = now;
        wrap.classList.add('is-peek-edge');
        say('……', 900);
      }
    } else if (mode === 'peek') {
      const targetX = offscreenSide === 'left' ? -18 : vw() + 18;
      const targetY = Math.min(vh() - 90, Math.max(120, my));
      x += (targetX - x) * Math.min(1, dt * 7);
      y += (targetY - y) * Math.min(1, dt * 7);
      if (Math.hypot(mx - x, my - y) < 125 || now - peekStart > 4200) {
        scareJumpOut();
        return;
      }
    } else if (mode === 'hiding_stash') {
      if (lastSmX !== null) stashMoveAcc += Math.hypot(mx - lastSmX, my - lastSmY);
      lastSmX = mx; lastSmY = my;
      if (stashMoveAcc > 260) {
        stashMoveAcc = 0;
        scareJumpOut();
        return;
      }
    }

    render(now);

    const active = ['drag', 'return_arc', 'fly', 'offscreen_wait', 'peek'].includes(mode);
    const settling = Math.abs(squashX - 1) > 0.012 || Math.abs(squashY - 1) > 0.012 || Math.abs(leanDeg) > 0.3;
    const followMoving = mode === 'follow' && !isDialogOpen() && (Math.hypot(mx - x, my - y) > 28 || breakMode);
    if (active || settling || followMoving || mode === 'hiding_stash') {
      rafId = requestAnimationFrame(tick);
    }
  }

  function render(now) {
    wrap.style.transform = `translate3d(${(x - DOG_W / 2).toFixed(1)}px, ${(y - DOG_H / 2 + hopOffset).toFixed(1)}px, 0)`;
    inner.style.transform = `rotate(${(rot + spinDeg + leanDeg).toFixed(1)}deg) scale(${squashX.toFixed(3)}, ${squashY.toFixed(3)})`;

    const groundY = Math.min(vh() - 18, Math.max(y + DOG_H * 0.44, vh() - 26));
    shadow.style.transform = `translate3d(${(x - 24).toFixed(1)}px, ${groundY.toFixed(1)}px, 0)`;
    const hiddenMode = mode === 'hide_zone' || mode === 'offscreen_wait' || mode === 'stashed_remote' || mode === 'hiding_stash' || mode === 'peek';
    shadow.style.opacity = hiddenMode ? '0' : '0.32';

    if (mood === 'normal') {
      if (now > nextBlinkAt) {
        blinkUntil = now + 120;
        nextBlinkAt = now + 2200 + Math.random() * 3200;
      }
      const blinking = now < blinkUntil;
      const dx = mx - x;
      const dy = my - y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const ex = Math.max(-1.4, Math.min(1.4, (dx / d) * 1.4));
      const ey = Math.max(-1.1, Math.min(1.1, (dy / d) * 1.1));
      elEyeL.style.transform = blinking ? 'translate(0px, 4px) scaleY(0.2)' : `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px)`;
      elEyeR.style.transform = blinking ? 'translate(0px, 4px) scaleY(0.2)' : `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px)`;
    }

    const headTilt = Math.max(-10, Math.min(10, (mx - x) * 0.015));
    elHead.style.transform = `rotate(${headTilt.toFixed(1)}deg)`;
    const earWiggle = mode === 'drag' ? Math.sin(now * 0.03) * 10 : Math.sin(now * 0.006) * 2.5;
    elEarL.style.transform = `rotate(${(-earWiggle).toFixed(1)}deg)`;
    elEarR.style.transform = `rotate(${earWiggle.toFixed(1)}deg)`;
    elTail.style.transform = `rotate(${(Math.sin(now * 0.009) * 12).toFixed(1)}deg)`;
  }

  function wake() {
    if (!rafId && !document.hidden) {
      lastT = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  /* ---------------- 7. 拖拽与投放 ---------------- */
  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    mx = e.clientX; my = e.clientY;

    if (mode === 'hide_zone' || mode === 'offscreen_wait' || mode === 'peek') {
      scareJumpOut();
      return;
    }

    downPos = { x: e.clientX, y: e.clientY };
    downTime = performance.now();
    velHistory.length = 0;
    velHistory.push({ x: e.clientX, y: e.clientY, t: downTime });

    draggingPointerId = e.pointerId;
    dragOffsetX = x - e.clientX;
    dragOffsetY = y - e.clientY;
    try { wrap.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    mode = 'drag';
    hideTargetId = null;
    stashedTab = null;
    stashedPath = null;
    flight = null;
    wrap.classList.add('is-dragging');
    wrap.classList.remove('is-peek-edge', 'is-away');
    wrap.style.opacity = '1';
    stashChip.hidden = true;
    say('抓我干嘛~', 1100);
    setMood('scared');
    wake();
  });

  wrap.addEventListener('pointermove', (e) => {
    if (mode !== 'drag' || e.pointerId !== draggingPointerId) return;
    mx = e.clientX; my = e.clientY;
    const now = performance.now();
    velHistory.push({ x: e.clientX, y: e.clientY, t: now });
    while (velHistory.length && now - velHistory[0].t > 110) velHistory.shift();

    const tx = e.clientX + dragOffsetX;
    const ty = e.clientY + dragOffsetY;
    const dx = tx - x;
    x += dx * 0.65;
    y += (ty - y) * 0.65;
    leanDeg = Math.max(-30, Math.min(30, dx * 0.8));
    const stretch = Math.min(0.22, Math.abs(dx) * 0.005);
    squashX = 1 - stretch * 0.6;
    squashY = 1 + stretch;
    const pedal = Math.sin(now * 0.04) * 28;
    elLegB1.style.transform = `rotate(${pedal.toFixed(1)}deg)`;
    elLegB2.style.transform = `rotate(${(-pedal).toFixed(1)}deg)`;
    elLegF1.style.transform = `rotate(${(-pedal).toFixed(1)}deg)`;
    elLegF2.style.transform = `rotate(${pedal.toFixed(1)}deg)`;
    render(now);
  }, { passive: true });

  function dropIntoTab(tabKey) {
    stashedTab = tabKey;
    stashedPath = null;
    hideTargetId = null;
    mode = 'stashed_remote';
    wrap.style.opacity = '0';
    wrap.classList.add('is-away');
    persistNow();
    refreshStashChip();
  }

  function dropIntoPath(targetPath) {
    stashedPath = targetPath;
    stashedTab = null;
    hideTargetId = null;
    mode = 'stashed_remote';
    wrap.style.opacity = '0';
    wrap.classList.add('is-away');
    persistNow();
    refreshStashChip();
  }

  function dropIntoZone(zoneId, zoneEl) {
    mode = 'hide_zone';
    hideTargetId = zoneId;
    stashedTab = null;
    stashedPath = null;
    const dr = zoneEl.getBoundingClientRect();
    x = dr.left + dr.width / 2;
    y = dr.top + dr.height / 2;
    wrap.style.opacity = '0';
    wrap.classList.add('is-away');
    zoneEl.classList.add('is-buddy-inside');
    const badge = zoneEl.querySelector('[data-buddy-inside-badge]');
    if (badge) badge.hidden = false;
    persistNow();
    render(performance.now());
  }

  function finishDrag(e) {
    if (mode !== 'drag') return;
    try { wrap.releasePointerCapture(draggingPointerId); } catch { /* ignore */ }
    wrap.classList.remove('is-dragging');
    setLegsReset();
    const heldMs = performance.now() - downTime;

    if (downPos && heldMs < 250 && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 7) {
      mode = 'follow';
      setMood('heart', 1500);
      say(['好舒服~', '汪！再摸一下', '今天也要做游戏！', '贴贴！'][Math.floor(Math.random() * 4)], 1700);
      squashX = 1.18; squashY = 0.82;
      spawnSparkBurst(x, y - 24, '#f0a294');
      persistNow();
      wake();
      return;
    }

    const underEls = document.elementsFromPoint(e.clientX, e.clientY);
    let dropEl = null;
    for (const el of underEls) {
      if (el.closest && (el.closest('.buddy-dog') || el.closest('.buddy-stash-chip'))) continue;
      const dz = el.closest('[data-buddy-dropzone], [data-buddy-drop-tab], [data-buddy-drop-path]');
      if (dz) { dropEl = dz; break; }
    }
    if (dropEl) {
      const tTab = dropEl.getAttribute('data-buddy-drop-tab');
      const tPath = dropEl.getAttribute('data-buddy-drop-path');
      if (tTab) dropIntoTab(tTab);
      else if (tPath) dropIntoPath(tPath);
      else dropIntoZone(dropEl.getAttribute('data-buddy-dropzone') || 'zone', dropEl);
      return;
    }

    let vxT = 0;
    let vyT = 0;
    if (velHistory.length >= 2) {
      const first = velHistory[0];
      const last = velHistory[velHistory.length - 1];
      const dtS = Math.max(0.016, (last.t - first.t) / 1000);
      vxT = (last.x - first.x) / dtS;
      vyT = (last.y - first.y) / dtS;
    }
    const speed = Math.hypot(vxT, vyT);
    const nearEdge = e.clientX < 52 || e.clientX > vw() - 52 || e.clientY < 52 || e.clientY > vh() - 42;
    if (nearEdge || speed > 2500) {
      enterOffscreen(e.clientX < vw() / 2 ? 'left' : 'right');
      return;
    }

    mode = 'fly';
    rot = (Math.random() - 0.5) * 30;
    vx = vxT * 0.6 + (Math.random() - 0.5) * 160;
    vy = vyT * 0.45 - (260 + Math.random() * 200);
    flight = { t0: performance.now() };
    setMood('dizzy', 1250);
    say(['哎哟，飞起来啦！', '我还会回来的！', '哇——'][Math.floor(Math.random() * 3)], 1200);
    persistNow();
    wake();
  }

  wrap.addEventListener('pointerup', finishDrag);
  wrap.addEventListener('pointercancel', () => {
    if (mode !== 'drag') return;
    wrap.classList.remove('is-dragging');
    bounceBackHome();
  });

  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setMood('heart', 1500);
      say('汪！一起玩吧', 1500);
      startArcTo(x + (Math.random() - 0.5) * 120, Math.max(120, y - 30), 460, -90, 360);
    }
  });

  /* ---------------- 8. 全局事件 ---------------- */
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    mx = e.clientX;
    my = e.clientY;
    computeBoxTarget();
    if (mode === 'follow' || mode === 'hiding_stash' || mode === 'peek') wake();

    if (mode === 'hide_zone' && hideTargetId) {
      const zoneEl = root.querySelector(`[data-buddy-dropzone="${CSS.escape(hideTargetId)}"]`);
      if (zoneEl && !zoneEl.closest('[hidden]')) {
        const r = zoneEl.getBoundingClientRect();
        if (mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom) {
          zoneEl.classList.remove('is-buddy-inside');
          const badge = zoneEl.querySelector('[data-buddy-inside-badge]');
          if (badge) badge.hidden = true;
          hideTargetId = null;
          scareJumpOut();
        }
      }
    }
  }, { passive: true });

  window.addEventListener('scroll', () => {
    if (mode === 'follow') {
      computeBoxTarget();
      wake();
    }
  }, { passive: true });

  window.addEventListener('lab-tab-change', (e) => {
    const tab = e.detail && e.detail.tab;
    computeBoxTarget();
    if (stashedTab && mode === 'stashed_remote' && tab === stashedTab) {
      beginLocalAmbush();
      return;
    }
    if (mode === 'follow') wake();
  });

  // Lab 内「进入房间」事件（点「进房间看看」按钮）
  window.addEventListener('buddy-enter-zone', (e) => {
    const id = e.detail && e.detail.zoneId;
    if (mode === 'hide_zone' && id && id === hideTargetId) {
      const zoneEl = root.querySelector(`[data-buddy-dropzone="${CSS.escape(hideTargetId)}"]`);
      if (zoneEl) {
        zoneEl.classList.remove('is-buddy-inside');
        const badge = zoneEl.querySelector('[data-buddy-inside-badge]');
        if (badge) badge.hidden = true;
      }
      hideTargetId = null;
      scareJumpOut();
    }
  });

  window.addEventListener('pagehide', persistNow);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) persistNow();
    else wake();
  });
  window.addEventListener('resize', () => {
    x = Math.min(vw() - 40, Math.max(40, x));
    y = Math.min(vh() - 50, Math.max(80, y));
    render(performance.now());
  }, { passive: true });

  // 试验沙盒内：单击任意标记句即可让小狗把它撞散（无需先开自动模式）
  root.addEventListener('click', (e) => {
    const line = e.target.closest && e.target.closest('[data-buddy-breakable]');
    if (!line) return;
    const r = line.getBoundingClientRect();
    smashLine(line, e.clientX || r.left + 40, e.clientY || r.top + r.height / 2);
  });

  window.__buddyApi = {
    callHome() {
      hideTargetId = null;
      stashedTab = null;
      stashedPath = null;
      document.querySelectorAll('.is-buddy-inside').forEach((el) => el.classList.remove('is-buddy-inside'));
      document.querySelectorAll('[data-buddy-inside-badge]').forEach((el) => { el.hidden = true; });
      wrap.classList.remove('is-peek-edge', 'is-away');
      wrap.style.opacity = '1';
      hopOffset = 0;
      stashChip.hidden = true;
      setMood('happy', 1400);
      say('我来啦！', 1300);
      bounceBackHome();
    },
    dropTab(tabKey) { dropIntoTab(tabKey); },
    dropPath(path) { dropIntoPath(path); },
    dropZone(zoneId) {
      const zoneEl = root.querySelector(`[data-buddy-dropzone="${CSS.escape(zoneId)}"]`);
      if (zoneEl) {
        zoneEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        dropIntoZone(zoneId, zoneEl);
      }
    },
    enterZone(zoneId) {
      const zoneEl = root.querySelector(`[data-buddy-dropzone="${CSS.escape(zoneId)}"]`);
      if (zoneEl) zoneEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('buddy-enter-zone', { detail: { zoneId } }));
      }, 260);
    },
    smashOnce() { return smashRandomVisibleLine(); },
    scrambleOnce() { return scrambleRandomVisibleLine(); },
    restoreText() { restoreAllText(); },
    setSmashMode(on) {
      breakMode = Boolean(on);
      if (breakMode) {
        say('文字冲撞已开启！自动撞字，也可点任意试验句', 2000);
        setTimeout(() => { if (breakMode) smashRandomVisibleLine(); }, 550);
      } else {
        say('文字冲撞已关闭', 1200);
      }
      wake();
    },
    throwTest(kind) {
      callResetBeforeThrow();
      if (kind === 'edge') enterOffscreen('right');
      else {
        rot = 0;
        vx = (Math.random() > 0.5 ? 1 : -1) * (700 + Math.random() * 400);
        vy = -460;
        mode = 'fly';
        flight = { t0: performance.now() };
        setMood('dizzy', 1200);
        say('谁把我扔出去了！', 1300);
        wake();
      }
    },
    getState() {
      return {
        mode, x, y, hopOffset, stashedTab, stashedPath, hideTargetId, mood, breakMode,
        breakableCount: getVisibleBreakables().length,
        brokenCharCount: root.querySelectorAll('.bc-char[data-broken="1"]').length,
      };
    },
  };

  function callResetBeforeThrow() {
    hideTargetId = null;
    stashedTab = null;
    stashedPath = null;
    wrap.classList.remove('is-away', 'is-peek-edge');
    wrap.style.opacity = '1';
    hopOffset = 0;
    stashChip.hidden = true;
  }

  initFromStorage();
  render(performance.now());
  if (mode === 'follow') {
    setTimeout(() => {
      if (mode === 'follow') say('你好！我是阿柴，拎起我甩甩看~', 2600);
    }, 600);
  }
})();
