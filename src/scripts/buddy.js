  function retreatToEdge() {
    clearTimeout(hideTimer);
    hasInteractedRecently = false;
    stashScarePhase = 0;
    flight = null;
    mode = 'edge_peek';
    wrap.classList.remove('is-wall-burst');
    wrap.classList.add('is-edge-peek');
    const edgeX = stashedEdgeSide === 'left' ? -2 : vw() + 2;
    const fromX = x;
    const fromY = y;
    x = edgeX;
    y = Math.min(vh() - 90, Math.max(120, y));
    wrap.getAnimations().forEach((a) => a.cancel());
    // 视觉飞回边缘动画（WAAPI 跑完即自动失效，不锁状态）
    wrap.animate([
      { transform: `translate3d(${(fromX - DOG_W / 2).toFixed(1)}px, ${(fromY - DOG_H / 2).toFixed(1)}px, 0)` },
      { transform: `translate3d(${(edgeX - DOG_W / 2).toFixed(1)}px, ${(y - DOG_H / 2).toFixed(1)}px, 0)` },
    ], { duration: 480, easing: 'cubic-bezier(0.3, 0.8, 0.3, 1)' });
    say('我又躲回这儿啦…', 1500);
    render(performance.now());
    wake();
  }

/* ==========================================================================
   像素小狗「阿柴」v2 · 有自主意识的互动小玩具（仅挂载在带 [data-buddy-root] 的 Lab 页面）

   核心规则：
   1. 自主性：不一直黏着鼠标。它有「闲逛闻地 / 坐下摇尾 / 趴下打盹 / 好奇追过来 / 跳进方框正中央玩」自己的行为节律；
      鼠标动了会有 0.6~1.1s 反应延迟才来看，悬停按钮/卡片时会跳进方框正中间蹦跳。
   2. 叼光标：小狗会自己悄悄过来把系统光标（连同指尖小方框）叼在嘴里跑开一小圈。
      安全铁律：你鼠标一动（>26px）或一按鼠标键，它立刻松口归还光标，绝不挡你操作。
      频率：约每 16~23 秒一次（首次约 12 秒），只在鼠标停稳 1.6s 以上时才来偷，绝不打断操作。
   3. 点得到、不闪开：鼠标靠近时它不逃跑，反而凑近或坐下等你摸。单击 = 摸头开心冒爱心。
      只有 0.65s 内狂点第 4 下才调皮地跳开一点点。
   4. 右键菜单与关闭确认：跟它交互过后，右键它弹出菜单「不再显示这个小狗」，点它再问「你真的忍心把它关闭吗？」。
   5. 文字漩涡吸入与呼唤：
      - 拖小狗靠近「漩涡文字框」时，框放大、亮绿边框、文字开始抖动并提示「松手卷进漩涡」；
      - 松手：文字快速旋转成漩涡把小狗吸进去（约 300ms），随后旋开恢复正常（约 350ms），全程约 650ms；
      - 封锁后小狗呆在文字里，你去点别的按钮、跳转别的页面都完全正常；
      - 想叫出来 = 点击那个文本框：小狗从文字里蹦出来；如果文本框本身带链接，你也会正常跳转、小狗跟你一起去。
   6. 埋伏破墙与交互后缩回：埋伏在目标页面时小狗缩在屏幕边缘偷看。你来找它/靠近它时，
      它先从边缘稍微变大（1.5x 蓄力探头）→ 再突然放大（2.5x）像突破一堵墙一样冲出来吓你一跳！
      跟你交互（点它/摸它）之后，心满意足地缩回屏幕边缘变小回去继续守着。
   7. 文字击溃/打乱自动复原：任何被撞散、被打乱的字都会在 3.5 秒后自动复原（带进度细条），也可点「立即复原」提前恢复。
   性能：位移全走 transform 合成属性；rAF 只在运动/动画时跑，静止时靠低频定时器唤醒。
   ========================================================================== */

(function () {
  const root = document.querySelector('[data-buddy-root]');
  if (!root) return;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!fine.matches) return;

  const STORAGE_KEY = 'lab-buddy-state-v2';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function readState() {
    try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; }
  }
  function writeState(obj) {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch { /* ignore */ }
  }

  /* ---------------- 1. 造型：精修圆润柴犬（圆头圆脸、短腿小爪、蓬松卷尾、红棕渐变与绿领巾） ---------------- */
  const DOG_W = 68;
  const DOG_H = 56;
  const wrap = document.createElement('div');
  wrap.className = 'buddy-dog';
  wrap.setAttribute('data-cur-skip', '');
  wrap.setAttribute('role', 'button');
  wrap.setAttribute('tabindex', '0');
  wrap.setAttribute('aria-label', '小狗阿柴：左键摸它或拎起来甩，右键打开菜单');
  wrap.dataset.mood = 'normal';
  wrap.dataset.pose = 'sit';

  const inner = document.createElement('div');
  inner.className = 'b-inner';
  inner.innerHTML = `
  <svg class="b-sprite" viewBox="0 0 68 60" width="68" height="60" fill="none" shape-rendering="geometricPrecision" aria-hidden="true">
    <defs>
      <linearGradient id="bfFur" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f2a55c"/><stop offset="100%" stop-color="#d9843c"/>
      </linearGradient>
      <linearGradient id="bfCream" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff6e8"/><stop offset="100%" stop-color="#f3e2c9"/>
      </linearGradient>
    </defs>
    <!-- 蓬松卷尾（独立摇摆） -->
    <g class="b-tail">
      <path d="M49 38 C58 37 62 28 56 25 C52 23 49 26 52 29 C54 31 52 33 48 33 Z" fill="url(#bfFur)"/>
      <path d="M55 24.5 C58 24.5 60 27 58.5 29.5 C57 27.5 55.5 26.5 54.5 26 Z" fill="#fff3df"/>
    </g>
    <!-- 远侧腿 -->
    <g class="b-leg-b1"><rect x="42" y="40" width="8" height="13" rx="4" fill="#b76b31"/><ellipse cx="46" cy="51" rx="4.5" ry="2.5" fill="#f2e3cd"/></g>
    <g class="b-leg-f1"><rect x="19" y="40" width="8" height="13" rx="4" fill="#b76b31"/><ellipse cx="23" cy="51" rx="4.5" ry="2.5" fill="#f2e3cd"/></g>
    <!-- 圆滚滚身体 -->
    <g class="b-body">
      <ellipse cx="35" cy="35" rx="19" ry="12.5" fill="url(#bfFur)"/>
      <ellipse cx="33" cy="39" rx="15" ry="8.5" fill="url(#bfCream)"/>
    </g>
    <!-- 近侧腿 -->
    <g class="b-leg-b2"><rect x="45" y="40" width="8" height="13" rx="4" fill="#e39249"/><ellipse cx="49" cy="51" rx="4.6" ry="2.6" fill="#fff3df"/></g>
    <g class="b-leg-f2"><rect x="15" y="40" width="8" height="13" rx="4" fill="#e39249"/><ellipse cx="19" cy="51" rx="4.6" ry="2.6" fill="#fff3df"/></g>
    <!-- 绿领巾（蝴蝶结飘带） -->
    <g class="b-scarf">
      <path d="M13 26 Q28 33 45 26 L43 33 Q28 38 15 33 Z" fill="#b6df3e"/>
      <path d="M26 31 L20 39 L28 37 L33 41 L33 32 Z" fill="#c8ee58"/>
      <circle cx="29" cy="32" r="3.2" fill="#d8fa7a"/>
    </g>
    <!-- 圆头组 -->
    <g class="b-head">
      <g class="b-ear-l"><path d="M9 16 C5 5 9 1 16 6 L21 12 Z" fill="#c97333"/><path d="M10 13 C8 6 10 4 15 8 L18 11 Z" fill="#f6c39c"/></g>
      <g class="b-ear-r"><path d="M31 12 L36 6 C43 1 47 5 43 16 Z" fill="#c97333"/><path d="M34 11 L37 8 C42 4 44 6 42 13 Z" fill="#f6c39c"/></g>
      <ellipse cx="26" cy="20" rx="20" ry="16" fill="url(#bfFur)"/>
      <!-- 白脸 U 形面罩 -->
      <path d="M8 23 C8 17 14 16 17 20 C19 17 23 16 26 16 C29 16 33 17 35 20 C38 16 44 17 44 23 C44 31 36 36 26 36 C16 36 8 31 8 23 Z" fill="url(#bfCream)"/>
      <ellipse class="b-blush" cx="13" cy="25" rx="3.6" ry="2.1" fill="#f4a59b"/>
      <ellipse class="b-blush" cx="39" cy="25" rx="3.6" ry="2.1" fill="#f4a59b"/>
      <g class="b-eye-l"><ellipse cx="17" cy="19.5" rx="2.9" ry="3.4" fill="#231d18"/><circle cx="16.2" cy="18.2" r="1.05" fill="#fff"/></g>
      <g class="b-eye-r"><ellipse cx="35" cy="19.5" rx="2.9" ry="3.4" fill="#231d18"/><circle cx="34.2" cy="18.2" r="1.05" fill="#fff"/></g>
      <g class="b-eye-happy" style="display:none" stroke="#231d18" stroke-width="2.4" stroke-linecap="round" fill="none">
        <path d="M13.5 20.5 Q17 16.5 20.5 20.5"/><path d="M31.5 20.5 Q35 16.5 38.5 20.5"/>
      </g>
      <g class="b-eye-dizzy" style="display:none" stroke="#231d18" stroke-width="1.8" stroke-linecap="round">
        <path d="M14 17 l5 5 M19 17 l-5 5 M33 17 l5 5 M38 17 l-5 5"/>
      </g>
      <ellipse cx="26" cy="23.5" rx="3.2" ry="2.3" fill="#2a221c"/>
      <ellipse cx="25" cy="22.7" rx="1" ry="0.7" fill="#6b5c52"/>
      <path d="M26 25.8 v2.2 M22 28.2 Q26 31.5 30 28.2" stroke="#2a221c" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      <path class="b-tongue" d="M23.5 29.5 Q26 35 28.5 29.5 Z" fill="#f07d7d" style="display:none"/>
      <g class="b-carried-dot" style="display:none">
        <circle cx="42" cy="30" r="4.5" fill="#fff" stroke="#c8ee58" stroke-width="2"/>
      </g>
    </g>
  </svg>`;
  wrap.appendChild(inner);
  // 气泡挂在 wrap 下（不参与内层水平翻转），任何朝向文字都正立
  const bubbleHolder = document.createElement('div');
  bubbleHolder.className = 'b-bubble-layer';
  bubbleHolder.innerHTML = '<div class="b-bubble" data-buddy-bubble hidden></div>';
  wrap.appendChild(bubbleHolder);

  const shadow = document.createElement('div');
  shadow.className = 'buddy-shadow';
  document.body.append(shadow, wrap);

  // 右键菜单与「你真的忍心把它关闭吗？」确认弹层
  const menuEl = document.createElement('div');
  menuEl.className = 'buddy-context-menu';
  menuEl.hidden = true;
  menuEl.innerHTML = `
    <div class="bcm-title">阿柴菜单</div>
    <button type="button" class="bcm-item" data-bcm="pat">摸摸头</button>
    <button type="button" class="bcm-item" data-bcm="fetch">去追光标</button>
    <button type="button" class="bcm-item is-danger" data-bcm="hide">不再显示这个小狗</button>
    <div class="bcm-confirm" data-bcm-confirm hidden>
      <p>你真的忍心把它关闭吗？</p>
      <div class="bcm-confirm-btns">
        <button type="button" class="bcm-yes" data-bcm="confirm-hide">忍心，关掉</button>
        <button type="button" class="bcm-no" data-bcm="cancel-hide">舍不得</button>
      </div>
    </div>`;
  document.body.appendChild(menuEl);

  // 关闭后的召回胶囊
  const recallPill = document.createElement('button');
  recallPill.type = 'button';
  recallPill.className = 'buddy-recall-pill';
  recallPill.textContent = '把阿柴叫回来';
  recallPill.hidden = true;
  document.body.appendChild(recallPill);

  // 当小狗跟随你来到非 Lab 的正式页面时，提供一枚极小的「送回实验室」按钮，随时把它送回它的小窝
  let sendHomeBtn = null;
  if (!location.pathname.includes('/preview/')) {
    sendHomeBtn = document.createElement('button');
    sendHomeBtn.type = 'button';
    sendHomeBtn.className = 'buddy-send-home';
    sendHomeBtn.textContent = '把阿柴送回实验室';
    document.body.appendChild(sendHomeBtn);
    sendHomeBtn.addEventListener('click', () => {
      followAcross = true;
      writeState({
        path: location.pathname,
        xRatio: x / vw(),
        yRatio: y / vh(),
        ts: Date.now(),
        stashedPath: null,
        modeTag: 'follow',
        followAcross: true,
        hasInteracted: true,
      });
      location.href = '/personal-homepage/preview/?tab=buddy';
    });
  }

  // 隔壁小屋等跨页埋伏时的悬浮小提示
  const stashChip = document.createElement('div');
  stashChip.className = 'buddy-stash-chip';
  stashChip.hidden = true;
  document.body.appendChild(stashChip);

  const $ = (s) => inner.querySelector(s);
  const elHead = $('.b-head');
  const elTail = $('.b-tail');
  const elBody = $('.b-body');
  const elEyeL = $('.b-eye-l');
  const elEyeR = $('.b-eye-r');
  const elHappy = $('.b-eye-happy');
  const elDizzy = $('.b-eye-dizzy');
  const elTongue = $('.b-tongue');
  const elCarryDot = $('.b-carried-dot');
  const elLegB1 = $('.b-leg-b1');
  const elLegB2 = $('.b-leg-b2');
  const elLegF1 = $('.b-leg-f1');
  const elLegF2 = $('.b-leg-f2');
  const elEarL = $('.b-ear-l');
  const elEarR = $('.b-ear-r');
  const bubbleEl = wrap.querySelector('[data-buddy-bubble]');

  elTail.style.transformOrigin = '50px 36px';
  elHead.style.transformOrigin = '26px 34px';
  elBody.style.transformOrigin = '35px 44px';
  [elLegB1, elLegB2, elLegF1, elLegF2].forEach((el, i) => {
    el.style.transformOrigin = (i === 0 || i === 2 ? (i === 0 ? '46px' : '23px') : (i === 1 ? '49px' : '19px')) + ' 42px';
  });
  elEarL.style.transformOrigin = '15px 14px';
  elEarR.style.transformOrigin = '37px 14px';

  /* ---------------- 2. 状态 ---------------- */
  let x = window.innerWidth * 0.7;
  let y = window.innerHeight * 0.62;
  let hopOffset = 0;
  let vx = 0;
  let vy = 0;
  let mx = window.innerWidth * 0.5;
  let my = window.innerHeight * 0.5;
  let lastMouseMoveAt = performance.now();
  let mouseInterestAt = performance.now() + 650; // 鼠标动了以后小狗有反应延迟
  let rot = 0;
  let spinDeg = 0;
  let leanDeg = 0;
  let squashX = 1;
  let squashY = 1;
  let facing = 1; // 1 朝左（默认朝向），-1 水平镜像朝右

  // mode: autonomous | drag | fly | return_arc | sniff_box | stealing_cursor | in_vortex | hiding_stash | edge_peek | stashed_remote | disabled
  let mode = 'autonomous';
  let mood = 'normal';
  let pose = 'sit'; // sit | stand | walk | sleep | sniff | jump
  let hasInteracted = false;
  let followAcross = false;
  let isLeavingPage = false;
  let draggingPointerId = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let dragTargetX = 0;
  let dragTargetY = 0;
  let dragLeanVel = 0;
  const velHistory = [];
  let downPos = null;
  let downTime = 0;
  const recentPats = [];
  let flight = null;
  let brainTimer = 0; // 下一次自主决策时间
  let wanderTarget = null; // { x, y }
  let boxTargetRect = null;
  let stealState = null; // { phase: 'approach'|'carry'|'return', cursorDX, cursorDY, until, originX, originY }
  let nextStealAt = performance.now() + 12000; // 首次约 12 秒后
  let stealCooldownUntil = 0;
  let activeVortexBox = null; // 当前被吸进的文字漩涡框元素
  let stashEdgeSide = 'right'; // 埋伏破墙边缘位置
  let stashScarePhase = 0; // 0 潜伏 1 蓄力变大 2 破墙冲出
  let hideTimer = 0; // 交互后缩回边缘
  let hoverBoxForSteal = null;
  let rafId = 0;
  let lastT = 0;
  let nextBlinkAt = performance.now() + 2000;
  let blinkUntil = 0;
  let bubbleTimer = 0;
  let persistTick = 0;
  const vw = () => window.innerWidth;
  const vh = () => window.innerHeight;

  // 复刻 Claude 桌宠：不弹长文本气泡，全部用表情、眼神、姿势表达情绪；仅保留 1~2 字符的情绪符号（如 ! ? ♪）在极罕见场景闪现
  function say(text, ms = 1000, force = false) {
    if (!bubbleEl) return;
    const shortGlyph = typeof text === 'string' && text.length <= 2 ? text : '';
    if (!force && !shortGlyph) return;
    bubbleEl.textContent = force ? text : shortGlyph;
    bubbleEl.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubbleEl.hidden = true; }, ms);
  }

  function setPose(p) {
    pose = p;
    wrap.dataset.pose = p;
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
    elTongue.style.display = (isHappy || m === 'steal') ? '' : 'none';
    if (duration > 0) {
      setTimeout(() => { if (mood === m) setMood('normal'); }, duration);
    }
  }

  function setLegsReset() {
    [elLegB1, elLegB2, elLegF1, elLegF2].forEach((l) => { l.style.transform = 'rotate(0deg)'; });
  }

  function persistNow() {
    if (isLeavingPage || mode === 'drag' || mode === 'disabled') return;
    const isStashHere = mode === 'edge_peek' || mode === 'stashed_remote';
    writeState({
      path: location.pathname,
      xRatio: Math.max(0.05, Math.min(0.95, x / vw())),
      yRatio: Math.max(0.08, Math.min(0.92, y / vh())),
      ts: Date.now(),
      stashedPath: mode === 'stashed_remote' ? (wrap.dataset.stashTargetPath || null) : null,
      edgeOnly: false,
      modeTag: isStashHere ? 'edge_peek' : 'follow',
      followAcross: isStashHere ? false : followAcross,
      hasInteracted: true,
    });
    if (hasInteracted) {
      const st = readState() || {};
      st.hasInteracted = true;
      writeState(st);
    }
  }

  function schedulePersist() {
    const now = performance.now();
    if (now - persistTick < 450) return;
    persistTick = now;
    persistNow();
  }

  function markInteracted() {
    hasInteracted = true;
    const st = readState() || {};
    st.hasInteracted = true;
    writeState(st);
  }

  /* ---------------- 3. 启动（跨页跟随 / 埋伏潜伏在屏幕边缘） ---------------- */
  function initFromStorage() {
    const st = readState();
    const now = Date.now();
    const fresh = st && now - st.ts < 20 * 60 * 1000;
    const force = new URL(location.href).searchParams.get('buddySurprise') === '1';

    if (force || (fresh && st.stashedPath && st.stashedPath === location.pathname) || (fresh && st.modeTag === 'edge_peek' && st.path === location.pathname)) {
      // 埋伏模式：缩在屏幕边缘偷看，不主动扑出来
      startEdgePeek(st && st.xRatio > 0.5 ? 'right' : 'left', false);
      return;
    }

    if (fresh && st.path && st.path !== location.pathname) {
      // 跨页跟随：从上一页相对位置出现，沿弧线跑到当前页鼠标附近（或中央偏右），落地开心摇尾
      hasInteracted = Boolean(st.hasInteracted);
      followAcross = Boolean(st.followAcross);
      const fromX = Math.min(vw() - 60, Math.max(60, (st.xRatio || 0.7) * vw()));
      const fromY = Math.min(vh() - 70, Math.max(90, (st.yRatio || 0.6) * vh()));
      x = fromX; y = fromY;
      const tx = Math.min(vw() - 100, Math.max(100, fromX < vw() / 2 ? fromX + 170 : fromX - 170));
      const ty = Math.min(vh() - 90, Math.max(110, fromY + 24));
      mode = 'return_arc';
      flight = {
        fromX, fromY, toX: tx, toY: ty,
        t0: performance.now(), dur: reduceMotion ? 160 : 680, arc: -90, spin: 0,
        onDone: () => {
          mode = 'autonomous';
          setMood('happy', 1500);
          spawnSparkBurst(x, y - 20, '#c8ee58');
          say('♪', 1200, true);
          scheduleNextBrain(1400);
        },
      };
      render(performance.now());
      wake();
      return;
    }

    x = vw() * 0.68;
    y = vh() * 0.58;
    setPose('sit');
    mode = 'autonomous';
    scheduleNextBrain(1200);
  }

  function startEdgePeek(side, autoTriggerSoon = true) {
    stashedEdgeSide = side;
    mode = 'edge_peek';
    stashScarePhase = 0;
    stashChip.hidden = true;
    wrap.classList.remove('is-away');
    wrap.style.opacity = '1';
    wrap.classList.add('is-edge-peek');
    x = side === 'left' ? 26 : vw() - 26;
    y = vh() * 0.62;
    say('', 10);
    if (autoTriggerSoon) {
      setTimeout(() => {
        if (mode === 'edge_peek' && stashScarePhase === 0) triggerWallBreak();
      }, 1900);
    }
  }
  let stashedEdgeSide = 'right';

  // 埋伏破墙：1) 先在边缘稍微变大（1.5x）蓄力探头  2) 再突然放大（2.5x）像破墙一样冲出来
  function triggerWallBreak() {
    if (mode !== 'edge_peek') return;
    stashScarePhase = 1;
    wrap.classList.add('is-wall-charge');
    say('喂——我在这儿！', 900);
    const startX = x;
    const startY = y;
    const wallScale = 1.55;
    animateTempScale(wallScale, 400, null);
    setTimeout(() => {
      // 第二阶段：猛冲出来 + 冲击环 + 粒子
      stashScarePhase = 2;
      mode = 'return_arc';
      const tx = Math.min(vw() - 150, Math.max(150, startX < vw() / 2 ? startX + 230 : startX - 230));
      const ty = Math.min(vh() - 130, Math.max(150, startY - 40));
      spawnWallDebris(startX, startY);
      wrap.classList.remove('is-wall-charge', 'is-edge-peek');
      wrap.classList.add('is-wall-burst');
      flight = {
        fromX: startX, fromY: startY, toX: tx, toY: ty,
        t0: performance.now(), dur: reduceMotion ? 150 : 360, arc: -120, spin: 0, wallScale: true,
        onDone: () => {
          setMood('happy', 2000);
          say(['汪！！哈哈吓到了吧！', '砰！我撞破墙出来啦！'][Math.floor(Math.random() * 2)], 2200);
          // 跟你交互（点它/摸它）之后就缩回边缘继续守着
          hideTimer = setTimeout(() => {
            if (!hasInteractedRecently) retreatToEdge();
          }, 9000);
        },
      };
      wake();
    }, 430);
  }

  let hasInteractedRecently = false;
  function spawnWallDebris(cx, cy) {
    // 一圈破墙冲击波环 + 碎片
    const ring = document.createElement('div');
    ring.className = 'b-wall-ring';
    ring.style.left = cx + 'px';
    ring.style.top = cy + 'px';
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 620);
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('i');
      s.className = 'b-debris';
      s.style.left = cx + 'px';
      s.style.top = cy + 'px';
      document.body.appendChild(s);
      const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
      const d = 70 + Math.random() * 90;
      s.animate([
        { transform: 'translate(0px,0px) rotate(0deg)', opacity: 1 },
        { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) rotate(${Math.random() * 260}deg)`, opacity: 0 },
      ], { duration: 620, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }).onfinish = () => s.remove();
    }
  }

  function animateTempScale(targetScale, dur, cb) {
    const anim = inner.animate(
      [{ transform: 'scale(1)' }, { transform: `scale(${targetScale})`, offset: 1 }],
      { duration: dur, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1.2)', fill: 'forwards' },
    );
    anim.onfinish = () => { anim.cancel(); if (cb) cb(); };
  }

  function retreatToEdge() {
    clearTimeout(hideTimer);
    hasInteractedRecently = false;
    stashScarePhase = 0;
    wrap.classList.remove('is-wall-burst');
    wrap.classList.add('is-edge-peek');
    say('我又躲回这儿啦…', 1500);
    const edgeX = stashedEdgeSide === 'left' ? -24 : vw() + 24;
    const edgeY = Math.min(vh() - 90, Math.max(120, y));
    startArcTo(edgeX, edgeY, 620, -90, null);
    mode = 'return_arc';
    // 在飞行完成后进入边缘潜伏而不是回到普通模式
    const f = flight;
    const origDone = f.onDone;
    f.onDone = () => {
      if (origDone) origDone();
      startEdgePeek(stashedEdgeSide, false);
    };
  }

  function tabLabel(key) {
    return ({ analysis: '拆解案', cursor: '特效演示', home: '开始部分', buddy: '小游戏' })[key] || key;
  }

  function refreshStashChip() {
    if (mode !== 'stashed_remote') {
      stashChip.hidden = true;
      return;
    }
    stashChip.hidden = false;
    const p = wrap.dataset.stashTargetPath || '';
    const label = p.includes('ambush-room') ? '页面「隔壁小屋」' : `页面「${p.replace('/personal-homepage', '') || '/'}」`;
    stashChip.innerHTML = `<span class="bsc-dot"></span><span>阿柴埋伏在${label}里，去找它会破墙而出</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bsc-go';
    btn.textContent = '去找它 →';
    btn.addEventListener('click', () => { if (p) location.href = p; });
    stashChip.appendChild(btn);
  }

  /* ---------------- 4. 自主大脑：不黏鼠标，有自己的生活 ---------------- */
  function scheduleNextBrain(ms) {
    brainTimer = performance.now() + (ms || (1800 + Math.random() * 2400));
  }

  function think(now) {
    if (mode !== 'autonomous' || now < brainTimer) return;
    scheduleNextBrain(2200 + Math.random() * 2600);

    // 有漩涡吸走的小狗不做普通行为
    if (activeVortexBox) return;

    const mouseIdleMs = now - lastMouseMoveAt;
    const distMouse = Math.hypot(mx - x, my - y);
    const r = Math.random();

    // 鼠标刚动过不久（0.6s~2.6s）且小狗离得不算太远 → 有延迟地跑过来看看
    if (now >= mouseInterestAt && mouseIdleMs < 2600 && distMouse > 90 && distMouse < 520 && r < 0.55) {
      const tx = Math.min(vw() - 60, Math.max(60, mx + (mx < vw() / 2 ? 85 : -85)));
      const ty = Math.min(vh() - 70, Math.max(90, my + 12));
      startHopMove(tx, ty);
      setMood('normal');
      return;
    }

    // 鼠标刚停在按钮/卡片上框住目标 → 小狗自己跳进方框正中间玩
    if (boxTargetRect && mouseIdleMs < 3500 && r < 0.5) {
      const cx = boxTargetRect.left + boxTargetRect.width / 2;
      const cy = boxTargetRect.top + boxTargetRect.height / 2;
      startHopMove(cx, cy - 10, 'jump');
      say(['这里面有什么？', '让我看看！', '蹦——！'][Math.floor(Math.random() * 3)], 1300);
      return;
    }

    // 纯自主生活：闲逛 / 闻地 / 坐下摇尾 / 打盹
    if (r < 0.36) {
      // 在画面下方空地散步闻地
      const wx = 120 + Math.random() * Math.max(160, vw() - 260);
      const wy = Math.min(vh() - 90, Math.max(vh() * 0.45, y + (Math.random() - 0.5) * 220));
      startHopMove(wx, wy, 'walk');
    } else if (r < 0.66) {
      // 原地坐下摇尾巴
      setPose('sit');
      wanderTarget = null;
      setMood('happy', 1600);
    } else if (r < 0.84) {
      // 趴下打盹 3~5 秒（完全静止，最省电）
      setPose('sleep');
      wanderTarget = null;
      scheduleNextBrain(3400 + Math.random() * 1800);
    } else {
      // 去远处转转看看
      setPose('walk');
      wanderTarget = {
        x: 100 + Math.random() * Math.max(160, vw() - 200),
        y: 120 + Math.random() * Math.max(120, vh() - 230),
      };
    }
  }

  function startHopMove(tx, ty, p = 'walk') {
    tx = Math.min(vw() - 48, Math.max(48, tx));
    ty = Math.min(vh() - 58, Math.max(86, ty));
    wanderTarget = { x: tx, y: ty };
    setPose(p);
    wake();
  }

  function startArcTo(tx, ty, dur = 480, arc = -80, onDone = null) {
    flight = {
      fromX: x, fromY: y, toX: tx, toY: ty,
      t0: performance.now(), dur: reduceMotion ? Math.min(dur, 160) : dur,
      arc: reduceMotion ? 0 : arc, spin: 0, onDone,
    };
    mode = 'return_arc';
    setPose('jump');
    wake();
  }

  function bounceBackHome() {
    const tx = Math.min(vw() - 90, Math.max(90, mx + (mx > vw() * 0.7 ? -110 : 90)));
    const ty = Math.min(vh() - 80, Math.max(100, my + 16));
    startArcTo(tx, ty, 560, -Math.min(170, Math.hypot(tx - x, ty - y) * 0.28), () => {
      mode = 'autonomous';
      scheduleNextBrain(1600);
      say('回来啦~', 1000);
      persistNow();
    });
  }

  /* ---------------- 5. 叼光标（频率适中、鼠标一动立即归还） ---------------- */
  function tryStartCursorSteal(now) {
    if (now < nextStealAt || mode !== 'autonomous' || activeVortexBox || stealState) return;
    if (boxTargetRect && now - lastMouseMoveAt < 4500) { nextStealAt = Math.max(nextStealAt, now + 3500); return; }
    if (isDialogOpen() || document.querySelector('dialog[open]')) return;
    // 鼠标必须已经停稳 1.6 秒以上（绝不打断用户点击）
    if (now - lastMouseMoveAt < 1600) {
      nextStealAt = now + 2500;
      return;
    }
    // 小狗先悄悄挪到鼠标附近再一口叼住
    nextStealAt = now + 17000 + Math.random() * 6000; // 下一次约 17~23 秒后（稍频繁一丢丢但不烦人）
    stealState = {
      phase: 'approach',
      originX: mx,
      originY: my,
      cursorDX: 0,
      cursorDY: 0,
      until: now + 1500,
    };
    startHopMove(mx - 20, my + 22, 'walk');
    say('嘿嘿……（盯——）', 1200);
  }

  function releaseCursorSteal(immediate = true) {
    if (!stealState) return;
    stealState = null;
    elCarryDot.style.display = 'none';
    document.documentElement.classList.remove('buddy-carrying-cursor');
    window.dispatchEvent(new CustomEvent('buddy-cursor-release'));
    stealCooldownUntil = performance.now() + 6000;
    mode = 'autonomous';
    scheduleNextBrain(1400);
    if (!immediate) say('给你给你~', 1100);
    render(performance.now());
    wake();
  }

  /* ---------------- 6. 文字漩涡吸入与点击呼唤 ---------------- */
  function findVortexAtPoint(px, py) {
    const els = document.elementsFromPoint(px, py);
    for (const el of els) {
      if (el.closest('.buddy-dog, .buddy-context-menu')) continue;
      const box = el.closest('[data-buddy-vortex]');
      if (box) return box;
    }
    return null;
  }

  function suckIntoVortex(box) {
    const chars = Array.from(prepareBreakable(box));
    const rect = box.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    box.classList.remove('is-vortex-armed');
    box.classList.add('is-vortex-spinning');
    box.dataset.vortexBusy = '1';
    mode = 'in_vortex';
    activeVortexBox = box;
    wanderTarget = null;
    setPose('sit');
    say('哇——被卷进去啦！', 900);

    // 1) 字符先剧烈抖动 + 快速旋转成漩涡向中心收拢（300ms）
    chars.forEach((c) => {
      if (c._buddyAnim && typeof c._buddyAnim.cancel === 'function') c._buddyAnim.cancel();
      const r = c.getBoundingClientRect();
      const vx0 = cx - (r.left + r.width / 2);
      const vy0 = cy - (r.top + r.height / 2);
      c._buddyAnim = c.animate([
        { transform: 'translate(0px,0px) rotate(0deg) scale(1)', offset: 0 },
        { transform: 'translate(-4px, 3px) rotate(-8deg) scale(1.04)', offset: 0.2 },
        { transform: `translate(${(vx0 * 0.35 + 26).toFixed(1)}px, ${(vy0 * 0.35 - 20).toFixed(1)}px) rotate(200deg) scale(0.65)`, offset: 0.62 },
        { transform: `translate(${vx0.toFixed(1)}px, ${vy0.toFixed(1)}px) rotate(420deg) scale(0.08)`, offset: 1 },
      ], { duration: 310, easing: 'cubic-bezier(0.4, 0, 0.7, 1)', fill: 'forwards' });
    });

    // 小狗缩小旋转钻进漩涡中心
    wrap.animate([
      { transform: wrap.style.transform + ' scale(1) rotate(0deg)', opacity: 1 },
      { transform: `translate3d(${(cx - DOG_W / 2).toFixed(1)}px, ${(cy - DOG_H / 2).toFixed(1)}px, 0) scale(0.1) rotate(720deg)`, opacity: 0 },
    ], { duration: 330, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'forwards' });

    // 2) 330ms 后小狗藏起来，文字从漩涡里旋开恢复正常（330ms），全程约 660ms 干脆利落
    setTimeout(() => {
      wrap.style.opacity = '0';
      wrap.classList.add('is-away');
      shadow.style.opacity = '0';
      if (chars.length) {
        chars.forEach((c) => {
          if (c._buddyAnim) { if (typeof c._buddyAnim.cancel === 'function') c._buddyAnim.cancel(); c._buddyAnim = null; }
          c._buddyAnim = c.animate([
            { transform: 'rotate(-300deg) scale(0.12)', opacity: 0.2 },
            { transform: 'rotate(0deg) scale(1.06)', opacity: 1, offset: 0.8 },
            { transform: 'rotate(0deg) scale(1)', opacity: 1 },
          ], { duration: 330, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
          c._buddyAnim.onfinish = () => {
            if (c._buddyAnim && typeof c._buddyAnim.cancel === 'function') c._buddyAnim.cancel();
            c.style.transform = '';
            c.style.opacity = '';
          };
        });
      }
      setTimeout(() => {
        box.classList.remove('is-vortex-spinning');
        box.classList.add('is-vortex-filled');
        box.dataset.vortexBusy = '0';
        box.setAttribute('data-vortex-has-buddy', '1');
        box.dispatchEvent(new CustomEvent('buddy-vortex-absorbed', { bubbles: true }));
      }, 360);
    }, 330);
  }

  // 点击被吸入的文字框：小狗蹦出来，并遵循文本框自身行为（跳转链接则一起跳转）
  function releaseFromVortex(box, navigateUrl) {
    if (!box) return false;
    activeVortexBox = null;
    box.removeAttribute('data-vortex-has-buddy');
    box.classList.remove('is-vortex-filled');
    prepareBreakable(box).forEach((c) => {
      c.style.transform = '';
      c.style.opacity = '';
      c.animate([
        { transform: 'scale(0.6) rotate(8deg)', opacity: 0.4 },
        { transform: 'scale(1) rotate(0deg)', opacity: 1 },
      ], { duration: 260, easing: 'ease-out' });
    });
    const r = box.getBoundingClientRect();
    const cx = r.left + Math.min(r.width * 0.5, 160);
    const cy = r.top + r.height / 2;
    wrap.getAnimations().forEach((a) => a.cancel());
    inner.getAnimations().forEach((a) => a.cancel());
    shadow.style.opacity = '0.3';
    wrap.classList.remove('is-away');
    wrap.style.opacity = '1';
    wrap.style.transform = `translate3d(${(cx - DOG_W / 2).toFixed(1)}px, ${(cy - DOG_H / 2).toFixed(1)}px, 0)`;
    x = cx; y = cy;
    spawnSparkBurst(cx, cy - 20, '#c8ee58');
    setMood('happy', 1800);
    say('呼——我出来啦！跟你走~', 1700);
    bounceBackHome();
    markInteracted();

    if (navigateUrl) {
      // 跳转前锁定旧页不再写任何位置状态，避免旧页飞行回调覆盖目标页路径
      isLeavingPage = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      flight = null;
      writeState({
        path: location.pathname,
        xRatio: Math.max(0.05, Math.min(0.95, x / vw())),
        yRatio: Math.max(0.08, Math.min(0.92, y / vh())),
        ts: Date.now(),
        stashedPath: null,
        modeTag: 'follow',
        followAcross: true,
        hasInteracted: true,
      });
      if (!navigateUrl.startsWith('#')) {
        location.href = new URL(navigateUrl, location.href).href;
      }
    }
    return true;
  }

  // 全局点击委托：点击带 [data-buddy-vortex][data-vortex-has-buddy="1"] 的文本框
  document.addEventListener('click', (e) => {
    const box = e.target instanceof Element ? e.target.closest('[data-buddy-vortex]') : null;
    if (!box || box.getAttribute('data-vortex-has-buddy') !== '1') return;
    // 找出文本框关联的跳转链接（优先 [data-vortex-href]，否则框内 <a href>，再否则框自身）
    const hrefStr = box.getAttribute('data-vortex-href')
      || (box.matches('a[href]') ? box.getAttribute('href') : (box.querySelector('a[href]')?.getAttribute('href') || ''));
    e.preventDefault();
    e.stopPropagation();
    releaseFromVortex(box, hrefStr);
  }, true);

  /* ---------------- 7. 文字击溃/打乱 + 3.5 秒自动复原 ---------------- */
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

  function ensureRecoveryBar(el) {
    let bar = el.querySelector(':scope > .b-recover-bar');
    if (!bar) {
      bar = document.createElement('span');
      bar.className = 'b-recover-bar';
      bar.innerHTML = '<i></i><em>即将自动恢复…</em>';
      el.appendChild(bar);
    }
    return bar;
  }

  function scheduleAutoRestore(el, delayMs = 3500) {
    clearTimeout(el._restoreTimer);
    const bar = ensureRecoveryBar(el);
    bar.classList.remove('is-running');
    void bar.offsetWidth;
    const innerBar = bar.querySelector('i');
    if (innerBar) innerBar.style.transitionDuration = `${delayMs}ms`;
    bar.classList.add('is-running');
    el._restoreTimer = setTimeout(() => restoreElement(el, true), delayMs);
  }

  function restoreElement(el, announce) {
    clearTimeout(el._restoreTimer);
    if (el._origHTML === undefined) return;
    const chars = el._charSpans || [];
    let hadBroken = false;
    chars.forEach((c) => {
      if (c._buddyAnim) { if (typeof c._buddyAnim.cancel === 'function') c._buddyAnim.cancel(); c._buddyAnim = null; }
      c.style.position = '';
      c.style.zIndex = '';
      delete c.dataset.broken;
      if (c._buddyEndTf && !reduceMotion && c.isConnected) {
        hadBroken = true;
        c.style.transform = c._buddyEndTf;
        c.animate(
          [{ transform: c._buddyEndTf, opacity: 0.55 }, { transform: 'translate3d(0px, 0px, 0px) rotate(0deg)', opacity: 1 }],
          { duration: 440, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }
    });
    const finish = () => {
      el.innerHTML = el._origHTML;
      delete el.dataset.buddyPrepared;
      el._charSpans = null;
    };
    if (hadBroken && !reduceMotion) setTimeout(finish, 450);
    else finish();
    if (announce) say('字自己恢复啦~', 1100);
  }

  function getVisibleBreakables() {
    return Array.from(root.querySelectorAll('[data-buddy-breakable]')).filter((el) => {
      if (el.closest('[hidden]')) return false;
      if (el.getAttribute('data-vortex-has-buddy') === '1') return false;
      const r = el.getBoundingClientRect();
      return r.bottom > 40 && r.top < vh() - 20 && r.width > 10;
    });
  }

  function smashLine(el, impactX, impactY) {
    if (el.getAttribute('data-vortex-has-buddy') === '1') return;
    const chars = Array.from(prepareBreakable(el));
    if (!chars.length) return;
    const candidates = chars
      .map((c) => {
        const r = c.getBoundingClientRect();
        return { c, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      })
      .filter((it) => Math.hypot(it.cx - impactX, it.cy - impactY) < 250);
    candidates.sort((a, b) => Math.hypot(a.cx - impactX, a.cy - impactY) - Math.hypot(b.cx - impactX, b.cy - impactY));
    const chosen = candidates.slice(0, 64);
    chosen.forEach(({ c, cx, cy }, idx) => {
      if (c._buddyAnim && typeof c._buddyAnim.cancel === 'function') c._buddyAnim.cancel();
      const dist = Math.max(20, Math.hypot(cx - impactX, cy - impactY));
      const nx = (cx - impactX) / dist;
      const fan = (idx - (chosen.length - 1) / 2) * 10.5;
      const dx = fan * 2 + nx * 55 + (Math.random() - 0.5) * 20;
      const peakUp = -(65 + Math.random() * 100);
      const fallY = 16 + (idx % 3) * 14;
      const rotEnd = (dx >= 0 ? 1 : -1) * (40 + Math.random() * 130);
      const endTf = `translate3d(${dx.toFixed(1)}px, ${fallY.toFixed(1)}px, 0px) rotate(${rotEnd.toFixed(0)}deg)`;
      c._buddyEndTf = endTf;
      c.style.position = 'relative';
      c.style.zIndex = '6';
      c._buddyAnim = c.animate([
        { transform: 'translate3d(0px,0px,0px) rotate(0deg)', opacity: 1, offset: 0 },
        { transform: `translate3d(${(dx * 0.5).toFixed(1)}px, ${peakUp}px, 0px) rotate(${(rotEnd * 0.45).toFixed(0)}deg)`, opacity: 1, offset: 0.34 },
        { transform: endTf, opacity: 0.6, offset: 1 },
      ], { duration: reduceMotion ? 220 : 820 + Math.random() * 120, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)', fill: 'forwards' });
      c.dataset.broken = '1';
    });
    say('看招！一会就复原~', 1300);
    scheduleAutoRestore(el, 3500);
  }

  function smashRandomVisibleLine() {
    const lines = getVisibleBreakables();
    if (!lines.length) return false;
    const line = lines[Math.floor(Math.random() * lines.length)];
    line.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const r = line.getBoundingClientRect();
    const ix = r.left + Math.min(r.width * 0.5, 150);
    const iy = r.top + r.height / 2;
    startArcTo(ix, iy - 6, 280, -65, () => {
      smashLine(line, ix, iy);
      mode = 'autonomous';
      scheduleNextBrain(1600);
    });
    return true;
  }

  function scrambleRandomVisibleLine() {
    const lines = getVisibleBreakables();
    if (!lines.length) return false;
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
      if (c._buddyAnim) { if (typeof c._buddyAnim.cancel === 'function') c._buddyAnim.cancel(); c._buddyAnim = null; }
      c.style.transform = '';
      delete c.dataset.broken;
      c.textContent = pool[i];
      c.animate([{ transform: 'scale(0.75)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    });
    say('汪？乱啦！3.5 秒自动复原', 1700);
    scheduleAutoRestore(line, 3500);
    return true;
  }

  function restoreAllText(silent = false) {
    root.querySelectorAll('[data-buddy-breakable]').forEach((el) => {
      if (el.dataset.buddyPrepared === '1') restoreElement(el, false);
    });
    if (!silent) say('全部复原啦！', 1200);
  }

  function spawnSparkBurst(cx, cy, color) {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      const s = document.createElement('i');
      s.className = 'b-spark';
      s.style.left = cx.toFixed(0) + 'px';
      s.style.top = cy.toFixed(0) + 'px';
      s.style.background = color;
      document.body.appendChild(s);
      s.animate([
        { transform: 'translate(-50%, -50%) translate(0px, 0px) scale(1)', opacity: 1 },
        { transform: `translate(-50%, -50%) translate(${(Math.cos(a) * 48).toFixed(0)}px, ${(Math.sin(a) * 48).toFixed(0)}px) scale(0.2)`, opacity: 0 },
      ], { duration: 440, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }).onfinish = () => s.remove();
    }
  }

  function isDialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function computeBoxTarget() {
    boxTargetRect = null;
    if (mx < 2 || my < 2 || mx > vw() - 2 || my > vh() - 2) return;
    const under = document.elementFromPoint(mx, my);
    if (!(under instanceof Element) || under.closest('.buddy-dog, .buddy-context-menu')) return;
    const box = under.closest('a.btn, button.btn, .hp-vcard, .hp-pcard, [data-buddy-perch]');
    if (!box || box.closest('[hidden]')) return;
    const r = box.getBoundingClientRect();
    if (r.width >= 12 && r.height >= 12 && r.bottom > 0 && r.top < vh()) boxTargetRect = r;
  }

  /* ---------------- 8. 主循环 ---------------- */
  function tick(now) {
    rafId = 0;
    if (document.hidden) return;
    const dt = lastT ? Math.min((now - lastT) / 1000, 0.04) : 0.016;
    lastT = now;

    squashX += (1 - squashX) * Math.min(1, dt * 13);
    squashY += (1 - squashY) * Math.min(1, dt * 13);
    leanDeg *= Math.pow(0.001, dt);
    hopOffset = 0;

    if (stealState) {
      // 叼光标阶段：逼近 → 叼住跑一小段 → 归还
      const s = stealState;
      if (s.phase === 'approach') {
        const dx = (mx - 16) - x;
        const dy = (my + 20) - y;
        x += dx * Math.min(1, dt * 8);
        y += dy * Math.min(1, dt * 8);
        hopOffset = -Math.abs(Math.sin(now * 0.022)) * 10;
        if (Math.hypot(mx - 16 - x, my + 20 - y) < 22) {
          s.phase = 'carry';
          s.lastMx = mx; s.lastMy = my;
          s.userTravel = 0;
          s.until = now + 2600;
          setPose('walk');
          setMood('steal');
          say('叼走啦！快来追我~', 1500);
          elCarryDot.style.display = '';
          document.documentElement.classList.add('buddy-carrying-cursor');
          window.dispatchEvent(new CustomEvent('buddy-cursor-steal'));
        }
      } else if (s.phase === 'carry') {
        // 叼着光标往旁边小跑约 90px
        const targetX = s.originX + (s.originX < vw() / 2 ? 110 : -110);
        const targetY = s.originY - 45;
        x += (targetX - x) * Math.min(1, dt * 2.4);
        y += (targetY - y) * Math.min(1, dt * 2.4);
        hopOffset = -Math.abs(Math.sin(now * 0.025)) * 12;
        window.dispatchEvent(new CustomEvent('buddy-cursor-move', { detail: { x: x + 8, y: y - 2 } }));
        if (now > s.until || Math.hypot(x - targetX, y - targetY) < 10) {
          releaseCursorSteal(false);
          return;
        }
      }
    }

    if (mode === 'autonomous') {
      if (stealState) {
        // 叼光标时不跑普通大脑
      } else if (!stealState) {
        tryStartCursorSteal(now);
      }
      if (mode === 'autonomous' && !stealState) {
        const distMouseNow = Math.hypot(mx - x, my - y);
        if (distMouseNow < 82) {
          // 你伸手要摸它时，它原地坐下乖乖等，绝不闪开让你点不到
          wanderTarget = null;
          if (pose === 'walk' || pose === 'sniff') setPose('sit');
        } else {
          think(now);
        }
        const boxActive = boxTargetRect && now - lastMouseMoveAt > 700 && now - lastMouseMoveAt < 6000;
        if (boxActive) {
          // 鼠标停在按钮/卡片上：小狗有延迟地跑过来跳进方框里（不受随机闲逛打断）
          brainTimer = Math.max(brainTimer, now + 1200);
          const cx = boxTargetRect.left + boxTargetRect.width / 2;
          const cy = boxTargetRect.top + Math.min(24, boxTargetRect.height * 0.35);
          const dBox = Math.hypot(cx - x, cy - y);
          if (dBox > 18) {
            wanderTarget = { x: cx, y: cy };
            setPose('jump');
          } else {
            wanderTarget = null;
            setLegsReset();
            if (pose === 'jump') setPose('sit');
          }
        }

        if (wanderTarget) {
          const dx = wanderTarget.x - x;
          const dy = wanderTarget.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist > 18) {
            const step = Math.min(1, dt * 4.2);
            x += dx * step;
            y += dy * step;
            facing = dx > 0 ? -1 : 1;
            hopOffset = -Math.abs(Math.sin(now * 0.017)) * 13;
            leanDeg = Math.max(-10, Math.min(10, dx * 0.03));
            const swing = Math.sin(now * 0.028) * 30;
            elLegB1.style.transform = `rotate(${swing}deg)`;
            elLegB2.style.transform = `rotate(${-swing}deg)`;
            elLegF1.style.transform = `rotate(${-swing}deg)`;
            elLegF2.style.transform = `rotate(${swing}deg)`;
            schedulePersist();
          } else {
            wanderTarget = null;
            setLegsReset();
            setPose('sit');
          }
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
      if (p >= 1) {
        spinDeg = 0;
        squashX = flight.wallScale ? 1.45 : 1.26;
        squashY = flight.wallScale ? 0.62 : 0.76;
        setLegsReset();
        const done = flight.onDone;
        flight = null;
        if (done) done();
        if (mode === 'return_arc') {
          mode = 'autonomous';
          scheduleNextBrain(1600);
        }
        persistNow();
      }
    } else if (mode === 'drag') {
      // 拖拽惯性弹簧：小狗像果冻一样有质量地跟随你的手，不会硬邦邦贴死也不会慢半拍
      const springK = 140;
      const damp = 16;
      vx += ((dragTargetX - x) * springK - vx * damp) * dt;
      vy += ((dragTargetY - y) * springK - vy * damp) * dt;
      x += vx * dt;
      y += vy * dt;
      // 速度拉伸果冻形变
      const spd = Math.hypot(vx, vy);
      const stretch = Math.min(0.24, spd * 0.00018);
      squashX = 1 - stretch * 0.55;
      squashY = 1 + stretch;
      leanDeg = Math.max(-32, Math.min(32, vx * 0.024));
      if (spd > 40) facing = vx > 0 ? -1 : 1;
      const pedal = Math.sin(now * 0.042) * 32;
      elLegB1.style.transform = `rotate(${pedal.toFixed(1)}deg)`;
      elLegB2.style.transform = `rotate(${(-pedal).toFixed(1)}deg)`;
      elLegF1.style.transform = `rotate(${(-pedal).toFixed(1)}deg)`;
      elLegF2.style.transform = `rotate(${pedal.toFixed(1)}deg)`;
      render(now);
      rafId = requestAnimationFrame(tick);
      return;
    } else if (mode === 'fly') {
      // 真实抛掷飞行：初速度大、有重力、四壁弹性碰撞（小狗版适度 2~4 次轻弹后自己跑回来，不让小狗晕头撞十几圈）
      vy += 1680 * dt;
      x += vx * dt;
      y += vy * dt;
      rot += (vx * 0.22) * dt;
      rot = ((rot % 360) + 540) % 360 - 180;
      const wallHits = (flight && flight.wallHits) || 0;
      let bounced = false;
      if (y > vh() - 44) {
        y = vh() - 44;
        if (Math.abs(vy) > 140) {
          squashX = 1.32; squashY = 0.68;
          vy = -Math.abs(vy) * 0.56;
          vx *= 0.82;
          bounced = true;
        } else { vy = 0; vx *= 0.88; }
      }
      if (x < 36) { x = 36; vx = Math.abs(vx) * 0.68; bounced = true; }
      if (x > vw() - 36) { x = vw() - 36; vx = -Math.abs(vx) * 0.68; bounced = true; }
      if (bounced && flight) {
        flight.wallHits = wallHits + 1;
        spawnSparkBurst(x, y + 10, '#c8ee58');
        setMood('dizzy', 900);
      }
      const tFlight = flight ? now - flight.t0 : 0;
      const spdNow = Math.hypot(vx, vy);
      if ((wallHits >= 3 && spdNow < 260 && y >= vh() - 50) || tFlight > 3200 || (y > vh() - 50 && spdNow < 110)) {
        rot = 0; vx = 0; vy = 0;
        bounceBackHome();
      }
    } else if (mode === 'edge_peek') {
      // 埋伏潜伏在屏幕边缘：露出一小截身子探头偷看（scale 0.85），只有部分探出屏幕
      const peekX = stashedEdgeSide === 'left' ? -2 : vw() + 2;
      const targetY = Math.min(vh() - 90, Math.max(120, my || y));
      x += (peekX - x) * Math.min(1, dt * 6);
      y += (targetY - y) * Math.min(1, dt * 6);
      // 用户鼠标靠近它（150px 内）也会触发它破墙出来
      const distToMouse = Math.hypot(mx - x, my - y);
      if (stashScarePhase === 0 && distToMouse < 135) triggerWallBreak();
    }

    render(now);

    const active = ['drag', 'return_arc', 'fly'].includes(mode) || Boolean(stealState);
    const peekMoving = mode === 'edge_peek' && stashScarePhase === 0;
    const settling = Math.abs(squashX - 1) > 0.012 || Math.abs(squashY - 1) > 0.012 || Math.abs(leanDeg) > 0.3;
    const boxApproaching = mode === 'autonomous' && boxTargetRect && now - lastMouseMoveAt > 700 && now - lastMouseMoveAt < 6000 && Math.hypot(boxTargetRect.left + boxTargetRect.width / 2 - x, boxTargetRect.top - y) > 20;
    const autonomousMoving = mode === 'autonomous' && (Boolean(wanderTarget) || boxApproaching);
    if (active || peekMoving || settling || autonomousMoving) {
      rafId = requestAnimationFrame(tick);
    } else {
      // 静止时停止 rAF，仅挂一次定时确认下次大脑决策
      const waitMs = Math.max(60, brainTimer - performance.now());
      setTimeout(() => {
        if (!rafId && mode === 'autonomous' && !document.hidden) {
          // 如果叼光标倒计时到了（鼠标一直不动 12s 后最多等 2.5s），唤醒检查
          wake();
        }
      }, Math.min(waitMs, 800));
    }
  }

  function render(now) {
    let baseScale = 1;
    if (mode === 'edge_peek') baseScale = 0.92;
    if (flight && flight.wallScale) {
      const p = Math.min(1, (now - flight.t0) / flight.dur);
      baseScale = 1.35 + Math.sin(p * Math.PI) * 1.15;
    }
    wrap.style.transform = `translate3d(${(x - DOG_W / 2).toFixed(1)}px, ${(y - DOG_H / 2 + hopOffset).toFixed(1)}px, 0)`;
    // SVG 默认脸朝左；facing=1 朝左、-1 朝右（水平镜像），缩放比例不会反转位移方向
    const flipX = facing * baseScale * squashX;
    inner.style.transform = `rotate(${((rot + spinDeg + leanDeg) * facing).toFixed(1)}deg) scale(${flipX.toFixed(3)}, ${(baseScale * squashY).toFixed(3)})`;

    const groundY = Math.min(vh() - 16, Math.max(y + DOG_H * 0.44, vh() - 26));
    shadow.style.transform = `translate3d(${(x - 24).toFixed(1)}px, ${groundY.toFixed(1)}px, 0)`;
    const hiddenMode = ['in_vortex', 'stashed_remote'].includes(mode) || (mode === 'edge_peek' && baseScale < 0.6);
    shadow.style.opacity = hiddenMode ? '0' : (mode === 'edge_peek' ? '0.12' : '0.3');

    // 眼睛追鼠标 + 眨眼
    if (mood === 'normal') {
      if (now > nextBlinkAt) { blinkUntil = now + 130; nextBlinkAt = now + 2400 + Math.random() * 3000; }
      const blinking = now < blinkUntil;
      const dx = mx - x;
      const dy = my - y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const ex = blinking ? 0 : Math.max(-1.3, Math.min(1.3, (dx / d) * 1.3));
      const ey = Math.max(-1, Math.min(1, (dy / d) * 1));
      elEyeL.style.transform = blinking ? 'translate(0px, 3px) scaleY(0.25)' : `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px)`;
      elEyeR.style.transform = blinking ? 'translate(0px, 3px) scaleY(0.25)' : `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px)`;
    }

    // 姿势动画（SVG 部件 transform，GPU 合成）
    if (pose === 'sleep') {
      elHead.style.transform = `rotate(${(-12).toFixed(1)}deg) translate(0px, 8px)`;
      elBody.style.transform = 'scale(1.04, 0.9) translate(0px, 4px)';
    } else if (pose === 'sit') {
      elHead.style.transform = `rotate(${Math.max(-8, Math.min(8, (mx - x) * 0.012)).toFixed(1)}deg) translate(0px, -1px)`;
      elBody.style.transform = 'scale(0.94, 1.08)';
    } else {
      const headTilt = Math.max(-9, Math.min(9, (mx - x) * 0.012));
      elHead.style.transform = `rotate(${headTilt.toFixed(1)}deg)`;
      elBody.style.transform = pose === 'sniff' ? 'scale(1.04, 0.94)' : 'scale(1, 1)';
    }
    const earWiggle = mode === 'drag' ? Math.sin(now * 0.03) * 12 : (pose === 'sleep' ? 1 : Math.sin(now * 0.006) * 3);
    elEarL.style.transform = `rotate(${(-earWiggle).toFixed(1)}deg)`;
    elEarR.style.transform = `rotate(${earWiggle.toFixed(1)}deg)`;
    const tailSpeed = mood === 'happy' || mood === 'heart' ? 0.03 : 0.009;
    const tailAmp = mood === 'happy' || mood === 'heart' ? 24 : 12;
    elTail.style.transform = `rotate(${(Math.sin(now * tailSpeed) * tailAmp).toFixed(1)}deg)`;
  }

  function wake() {
    if (!rafId && !document.hidden) {
      lastT = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  /* ---------------- 9. 交互：左键摸头/拖拽漩涡、右键菜单、点击诱饵 ---------------- */
  wrap.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openContextMenu(e.clientX, e.clientY);
  });

  function openContextMenu(cx, cy) {
    menuEl.hidden = false;
    menuEl.querySelector('[data-bcm-confirm]').hidden = true;
    // 如果没有交互过，也可以提示先摸一下，但允许打开菜单看（用户说交互一次之后右键选择）
    const hideBtn = menuEl.querySelector('[data-bcm="hide"]');
    if (hideBtn) hideBtn.disabled = !hasInteracted;
    if (hideBtn) hideBtn.title = hasInteracted ? '' : '先跟小狗互动一次（摸摸它）就能关闭它哦';
    const mx0 = Math.min(window.innerWidth - 236, Math.max(8, cx));
    const my0 = Math.min(window.innerHeight - 260, Math.max(8, cy));
    menuEl.style.left = mx0 + 'px';
    menuEl.style.top = my0 + 'px';
  }

  function closeContextMenu() {
    menuEl.hidden = true;
    menuEl.querySelector('[data-bcm-confirm]').hidden = true;
  }

  document.addEventListener('pointerdown', (e) => {
    if (!menuEl.hidden && !menuEl.contains(e.target)) closeContextMenu();
  }, true);
  window.addEventListener('blur', closeContextMenu);

  menuEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-bcm]');
    if (!btn) return;
    const act = btn.dataset.bcm;
    if (act === 'pat') {
      closeContextMenu();
      doPat();
    } else if (act === 'fetch') {
      closeContextMenu();
      chaseCursorNow();
    } else if (act === 'hide') {
      if (!hasInteracted) { say('先摸摸我再决定嘛~', 1400); closeContextMenu(); return; }
      menuEl.querySelector('[data-bcm-confirm]').hidden = false;
    } else if (act === 'confirm-hide') {
      closeContextMenu();
      disableBuddy();
    } else if (act === 'cancel-hide') {
      closeContextMenu();
      say('嘿嘿，我就知道你不舍得！', 1900);
      setMood('heart', 1800);
      doPat();
    }
  });

  function disableBuddy() {
    mode = 'disabled';
    followAcross = false;
    if (sendHomeBtn) sendHomeBtn.hidden = true;
    wrap.classList.add('is-away');
    wrap.style.opacity = '0';
    shadow.style.opacity = '0';
    recallPill.hidden = false;
    followAcross = false;
    const st = readState() || {};
    st.disabled = true;
    st.followAcross = false;
    writeState(st);
  }

  recallPill.addEventListener('click', () => {
    recallPill.hidden = true;
    wrap.classList.remove('is-away');
    wrap.style.opacity = '1';
    mode = 'autonomous';
    const st = readState() || {};
    delete st.disabled;
    writeState(st);
    bounceBackHome();
    say('太好啦，我又回来啦！', 1800);
  });

  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    closeContextMenu();
    mx = e.clientX; my = e.clientY;
    lastMouseMoveAt = performance.now();

    if (mode === 'edge_peek') {
      // 点边缘埋伏的小狗 → 立即触发破墙跳出
      if (stashScarePhase === 0) triggerWallBreak();
      else {
        hasInteractedRecently = true;
        markInteracted();
        doPat();
      }
      return;
    }

    if (stashScarePhase === 2 && (mode === 'return_arc' || mode === 'autonomous')) {
      clearTimeout(hideTimer);
      // 破墙冲出来后跟它互动（点它）→ 回应一下你，随后心满意足缩回屏幕边缘继续守着
      hasInteractedRecently = true;
      markInteracted();
      setMood('heart', 700);
      spawnSparkBurst(x, y - 20, '#f0a294');
      say('嘻嘻，看到你啦！我回去守着~', 1200);
      setTimeout(() => retreatToEdge(), 650);
      wake();
      return;
    }

    if (stealState) releaseCursorSteal(false);

    downPos = { x: e.clientX, y: e.clientY };
    downTime = performance.now();
    velHistory.length = 0;
    velHistory.push({ x: e.clientX, y: e.clientY, t: downTime });

    draggingPointerId = e.pointerId;
    dragOffsetX = x - e.clientX;
    dragOffsetY = y - e.clientY;
    dragTargetX = x;
    dragTargetY = y;
    try { wrap.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    mode = 'drag';
    flight = null;
    wrap.classList.add('is-dragging');
    say('干嘛呀~', 1000);
    setMood('scared');
    setPose('jump');
    wake();
  });

  wrap.addEventListener('pointermove', (e) => {
    if (mode !== 'drag' || e.pointerId !== draggingPointerId) return;
    mx = e.clientX; my = e.clientY;
    lastMouseMoveAt = performance.now();
    const now = performance.now();
    velHistory.push({ x: e.clientX, y: e.clientY, t: now });
    while (velHistory.length && now - velHistory[0].t > 90) velHistory.shift();

    dragTargetX = e.clientX + dragOffsetX;
    dragTargetY = e.clientY + dragOffsetY;
    const vb = findVortexAtPoint(e.clientX, e.clientY);
    root.querySelectorAll('.is-vortex-armed').forEach((el) => {
      if (el !== vb) el.classList.remove('is-vortex-armed');
    });
    if (vb && vb.dataset.vortexBusy !== '1' && vb.getAttribute('data-vortex-has-buddy') !== '1') {
      vb.classList.add('is-vortex-armed');
      prepareBreakable(vb);
      hoverBoxForSteal = vb;
    } else {
      hoverBoxForSteal = null;
    }
    wake();
  }, { passive: true });

  function finishDrag(e) {
    if (mode !== 'drag') return;
    try { wrap.releasePointerCapture(draggingPointerId); } catch { /* ignore */ }
    wrap.classList.remove('is-dragging');
    setLegsReset();

    // 优先处理漩涡投放
    const vb = findVortexAtPoint(e.clientX, e.clientY) || hoverBoxForSteal;
    hoverBoxForSteal = null;
    root.querySelectorAll('.is-vortex-armed').forEach((el) => el.classList.remove('is-vortex-armed'));
    if (vb && vb.dataset.vortexBusy !== '1' && vb.getAttribute('data-vortex-has-buddy') !== '1') {
      suckIntoVortex(vb);
      markInteracted();
      return;
    }

    const heldMs = performance.now() - downTime;
    const movedDist = downPos ? Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) : 0;

    // 左键点击小狗 = 摸头（只有 0.65 秒内连续狂点第 4 次才调皮小跳，绝不普通闪开点不到）
    if (heldMs < 260 && movedDist < 9) {
      const now = performance.now();
      recentPats.push(now);
      while (recentPats.length && now - recentPats[0] > 650) recentPats.shift();
      if (recentPats.length >= 4) {
        recentPats.length = 0;
        say('哈哈好痒，跳一下！', 1200);
        startArcTo(x + (mx < vw() / 2 ? 90 : -90), Math.max(110, y - 20), 380, -60, () => {
          mode = 'autonomous';
          scheduleNextBrain(1500);
        });
        markInteracted();
        return;
      }
      doPat();
      return;
    }

    // 拖拽松手 → 弹跳出去再回来
    // 若在拖拽中，小狗惯性还没追上手，先把当前弹簧速度混入手部速度得到真实甩出初速
    let vxT = vx * 0.55, vyT = vy * 0.55;
    if (velHistory.length >= 2) {
      const f = velHistory[0], l = velHistory[velHistory.length - 1];
      const dtS = Math.max(0.016, (l.t - f.t) / 1000);
      vxT += ((l.x - f.x) / dtS) * 0.62;
      vyT += ((l.y - f.y) / dtS) * 0.58;
    }
    mode = 'fly';
    rot = 0;
    vx = Math.max(-1350, Math.min(1350, vxT));
    vy = Math.max(-1150, Math.min(350, vyT - 260));
    flight = { t0: performance.now() };
    setMood('dizzy', 1200);
    say('飞起来啦——', 1100);
    wake();
  }

  function doPat() {
    markInteracted();
    mode = 'autonomous';
    setMood('heart', 1700);
    setPose('sit');
    wanderTarget = null;
    say('♥', 1100, true);
    squashX = 1.15; squashY = 0.86;
    spawnSparkBurst(x, y - 24, '#f0a294');
    scheduleNextBrain(2200);
    persistNow();
    wake();
  }

  function chaseCursorNow() {
    markInteracted();
    stealCooldownUntil = 0;
    mode = 'autonomous';
    startHopMove(mx - 10, my + 18, 'walk');
    say('我来啦！', 1100);
    wake();
  }

  wrap.addEventListener('pointerup', finishDrag);
  wrap.addEventListener('pointercancel', () => {
    if (mode !== 'drag') return;
    wrap.classList.remove('is-dragging');
    bounceBackHome();
  });

  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doPat(); }
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); openContextMenu(x, y); }
  });

  /* ---------------- 10. 全局事件 ---------------- */
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const moved = Math.hypot(e.clientX - mx, e.clientY - my);
        mx = e.clientX;
    my = e.clientY;
    if (mode !== 'drag') {
      lastMouseMoveAt = performance.now();
      // 鼠标停稳 → 小狗 0.6~1.1 秒后才「反应过来」产生兴趣（有延迟，不跟屁虫）
      if (moved > 8) mouseInterestAt = performance.now() + 650 + Math.random() * 450;
    }
    computeBoxTarget();

    // 叼着光标时：用户的真实鼠标一旦偏离被叼走前的位置 > 36px，立刻松口归还（由 buddy.js 单一真源广播 cursor.js 恢复）
    if (stealState && stealState.phase === 'carry') {
      const refX = stealState.lastMx ?? mx;
      const refY = stealState.lastMy ?? my;
      if (Math.hypot(mx - refX, my - refY) > 36) {
        releaseCursorSteal(false);
        return;
      }
    }

    if (mode === 'edge_peek') wake();
    if (mode === 'autonomous' && (wanderTarget || boxTargetRect)) wake();
  }, { passive: true });

  // 鼠标按下：如果小狗叼着光标立刻松口（绝不拦截点击）
  window.addEventListener('pointerdown', () => {
    if (stealState) releaseCursorSteal(true);
    mouseInterestAt = performance.now() + 900;
  }, true);

  window.addEventListener('lab-tab-change', (e) => {
    const tab = e.detail && e.detail.tab;
    computeBoxTarget();
    // 如果被吸在文字漩涡里，切到其它页签时文字框隐藏，小狗跟着在后台休眠，切回来依然在你点击它时出现
    if (mode === 'in_vortex') return;
    if (mode === 'edge_peek') {
      // 埋伏的小狗只守在你指定的目标页面，不会乱窜去其它 Lab 页签
      return;
    }
    if (mode === 'autonomous') {
      // 切页签时小狗跟过来看看（有延迟的跑过来）
      scheduleNextBrain(900);
      startArcTo(Math.min(vw() - 100, Math.max(100, x + (Math.random() - 0.5) * 80)), Math.min(vh() - 120, Math.max(140, y)), 520, -60, () => {
        mode = 'autonomous';
        scheduleNextBrain(1200);
      });
      wake();
    }
  });

  // 漩涡文字框若在其它页签被隐藏：保持休眠；外部按钮也可以直接把小狗吸进指定文字框
  // 小狗处于活跃跟随状态时，点击站内页面链接 → 小狗跟随你去那个新页面（在新页面里真的会出现）
  document.addEventListener('click', (e) => {
    if (mode === 'disabled' || mode === 'stashed_remote' || mode === 'edge_peek' || mode === 'in_vortex') return;
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-pdf-open') || a.hasAttribute('data-video-open')) return;
    const hrefStr = a.getAttribute('href') || '';
    if (!hrefStr || hrefStr.startsWith('#') || hrefStr.startsWith('mailto:') || hrefStr.startsWith('tel:')) return;
    try {
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin) return;
      followAcross = true;
      isLeavingPage = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      flight = null;
      writeState({
        path: location.pathname,
        xRatio: Math.max(0.05, Math.min(0.95, x / vw())),
        yRatio: Math.max(0.08, Math.min(0.92, y / vh())),
        ts: Date.now(),
        stashedPath: null,
        modeTag: 'follow',
        followAcross: true,
        hasInteracted: true,
      });
    } catch { /* ignore */ }
  }, true);

  window.addEventListener('pagehide', () => {
    if (mode !== 'in_vortex') persistNow();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (stealState) releaseCursorSteal(true); }
    else wake();
  });

  window.addEventListener('buddy-cursor-release-done', () => {
    document.documentElement.classList.remove('buddy-carrying-cursor');
  });

  // 供外部页面（隔壁小屋）绑定「小狗破墙」事件
  window.__buddyWallBreak = {
    trigger() { if (mode === 'edge_peek') triggerWallBreak(); },
    retreat() { retreatToEdge(); },
  };

  window.__buddyApi = {
    callHome() {
      inner.getAnimations().forEach((a) => a.cancel());
      if (activeVortexBox) {
        activeVortexBox.removeAttribute('data-vortex-has-buddy');
        activeVortexBox.classList.remove('is-vortex-filled');
        releaseFromVortex(activeVortexBox, null);
        return;
      }
      recallPill.hidden = true;
      wrap.classList.remove('is-away', 'is-wall-burst', 'is-edge-peek', 'is-wall-charge');
      wrap.style.opacity = '1';
      stashScarePhase = 0;
      mode = 'autonomous';
      bounceBackHome();
    },
    dropPath(path) {
      // 丢进某个页面埋伏：小狗先去屏幕边缘守着，等你打开那个 URL 时破墙出来
      wrap.dataset.stashTargetPath = path;
      mode = 'stashed_remote';
      wrap.classList.add('is-away');
      wrap.style.opacity = '0';
      writeState({
        path: location.pathname,
        stashedPath: path,
        xRatio: 0.85,
        yRatio: 0.7,
        ts: Date.now(),
        hasInteracted,
      });
      refreshStashChip();
    },
    stashHereEdge(side = 'right') {
      stashedEdgeSide = side;
      startEdgePeek(side, true);
    },
    releaseFromVortex() {
      if (activeVortexBox) releaseFromVortex(activeVortexBox, null);
    },
    putInVortex(selector) {
      const box = root.querySelector(selector);
      if (box) suckIntoVortex(box);
    },
    smashOnce() { return smashRandomVisibleLine(); },
    scrambleOnce() { return scrambleRandomVisibleLine(); },
    restoreText() { restoreAllText(false); },
    setSmashMode(on) {
      if (window.__buddySmashAutoTimer) {
        clearInterval(window.__buddySmashAutoTimer);
        window.__buddySmashAutoTimer = null;
      }
      if (on) {
        const tickSmash = () => {
          if (mode === 'in_vortex' || mode === 'edge_peek' || mode === 'stashed_remote') return;
          const lines = getVisibleBreakables();
          if (lines.length) smashLine(lines[0], lines[0].getBoundingClientRect().left + 80, lines[0].getBoundingClientRect().top + 12);
        };
        setTimeout(tickSmash, 350);
        window.__buddySmashAutoTimer = setInterval(tickSmash, 3600);
        say('自动撞字开啦！每 3.5 秒自动复原', 1800);
      } else {
        restoreAllText(true);
        say('自动撞字关啦，字都复原了', 1500);
      }
    },
    throwTest() {
      wrap.getAnimations().forEach((a) => a.cancel());
      recallPill.hidden = true;
      wrap.classList.remove('is-away');
      wrap.style.opacity = '1';
      rot = 0;
      vx = (Math.random() > 0.5 ? 1 : -1) * 520;
      vy = -380;
      mode = 'fly';
      flight = { t0: performance.now() };
      setMood('dizzy', 1200);
      wake();
    },
    triggerSteal() {
      nextStealAt = performance.now();
      mode = 'autonomous';
      wake();
    },
    openMenu() { openContextMenu(x + 30, y - 10); },
    doPat() { doPat(); },
    getState() {
      return {
        mode, x, y, hopOffset, mood, pose, hasInteracted,
        vortexActive: Boolean(activeVortexBox || document.querySelector('[data-vortex-has-buddy="1"]')),
        inVortex: Boolean(activeVortexBox),
        stealing: Boolean(stealState),
        stealPhase: stealState ? stealState.phase : null,
        stashScarePhase,
        brokenCharCount: root.querySelectorAll('.bc-char[data-broken="1"]').length,
        menuOpen: !menuEl.hidden,
        confirmOpen: !menuEl.hidden && !menuEl.querySelector('[data-bcm-confirm]').hidden,
        disabled: mode === 'disabled',
      };
    },
  };

  // 启动：若之前被手动关闭过，本标签页会话内保持关闭并给出召回胶囊
  const st0 = readState();
  if (st0 && st0.disabled) {
    mode = 'disabled';
    followAcross = false;
    if (sendHomeBtn) sendHomeBtn.hidden = true;
    wrap.classList.add('is-away');
    wrap.style.opacity = '0';
    shadow.style.opacity = '0';
    recallPill.hidden = false;
  } else {
    initFromStorage();
  }
  render(performance.now());
  setTimeout(() => {
    if (mode === 'autonomous') say('嘿嘿，我有自己的想法哦~ 右键我有惊喜', 3200);
  }, 900);
})();
