/* ==========================================================================
   像素小狗「阿柴」v5 · 全站桌面小生命（常驻主页与全站页面，可右键关闭、点右下角胶囊召回）

   完整保留玩法：自主生活与眼神跟随、冒爱心与摸头、文字漩涡吸入与点击呼唤（含跨页跳转）、
   房间卡片躲藏与蹦出、跨页签躲藏、隔壁小屋边缘埋伏「蓄力 → 破墙冲出 → 互动后缩回」、
   文本击溃/打乱 3.5s 自动复原、叼光标（鼠标一动/一按立即归还）、右键关闭确认与召回胶囊。

   v4 手感与表现力（自研实现，不搬运第三方受限美术与代码）：
   - 投掷：松手前 120ms 内 ≥30ms 最快时段测速、tanh 软上限、单次一圈旋转、撞墙 ±90° 贴墙后扶正、
     按冲击速度计算脚底支点落地挤压回弹
   - 10 套回来动画：arc / parachute / mole / spring / ball / slingshot / box / portal / climb / dash
   - 12 种猎奇互动彩蛋（支持 Lab 一键点播；自发彩蛋仅在鼠标长时间静止且无目标时出现，鼠标一动立即让位）

   稳定性铁律：
   - 所有非 rAF 定时器、WAAPI 动画、临时道具 DOM、清理钩子统一纳入「分组资源管理器」，
     状态切换（setMode / 召回 / 拖拽 / 关闭 / 漩涡 / 房间 / 页签）按组原子清理，杜绝延迟回调复活旧状态。
   ========================================================================== */

(function () {
  const root = document.querySelector('[data-buddy-root]') || document.body;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!fine.matches) return;
  if (window.__buddyV4Booted) return;
  window.__buddyV4Booted = true;
  document.documentElement.classList.add('has-buddy-v5');

  // 旧版本 key 保留只读兼容（读取 Lab 旧状态迁移），v5 统一写新 key
  const STORAGE_KEY = 'buddy-state-v5';
  const LEGACY_STORAGE_KEY = 'lab-buddy-state-v2';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function readState() {
    try {
      const cur = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      if (cur) return cur;
      const old = JSON.parse(sessionStorage.getItem(LEGACY_STORAGE_KEY) || 'null');
      return old || null;
    } catch { return null; }
  }
  function writeState(obj) {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch { /* ignore */ }
  }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
  const easeInOut = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
  const vw = () => window.innerWidth;
  const vh = () => window.innerHeight;

  /* ---------------- 0. 分组资源管理器（定时器 + 动画 + 临时 DOM + 清理钩子） ---------------- */
  const RES = new Map(); // group -> { timers:Set, anims:Set, doms:Set, hooks:Set }
  function bucket(group) {
    let b = RES.get(group);
    if (!b) { b = { timers: new Set(), anims: new Set(), doms: new Set(), hooks: new Set() }; RES.set(group, b); }
    return b;
  }
  function later(fn, ms, group = 'misc') {
    const b = bucket(group);
    const id = setTimeout(() => {
      b.timers.delete(id);
      try { fn(); } catch (err) { console.warn('[buddy timer]', group, err); }
    }, ms);
    b.timers.add(id);
    return id;
  }
  function trackAnim(anim, group) {
    if (!anim) return anim;
    const b = bucket(group);
    b.anims.add(anim);
    const drop = () => b.anims.delete(anim);
    try { anim.addEventListener('finish', drop, { once: true }); } catch { /* ignore */ }
    anim._buddyDrop = drop;
    return anim;
  }
  function trackDom(el, group) {
    if (!el) return el;
    bucket(group).doms.add(el);
    return el;
  }
  function onClean(group, fn) {
    bucket(group).hooks.add(fn);
  }
  function clearGroup(group) {
    const b = RES.get(group);
    if (!b) return;
    RES.delete(group);
    b.timers.forEach((id) => clearTimeout(id));
    b.timers.clear();
    b.anims.forEach((a) => { try { a.cancel(); } catch { /* ignore */ } });
    b.anims.clear();
    b.doms.forEach((el) => { try { el.remove(); } catch { /* ignore */ } });
    b.doms.clear();
    b.hooks.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
    b.hooks.clear();
  }
  function clearGroups(list) { list.forEach(clearGroup); }
  const TRANSIENT_GROUPS = ['return', 'wall', 'easter', 'squash', 'zone', 'tab', 'stealMove', 'mood', 'smashFx', 'spawn'];
  function clearAllTransient() {
    TRANSIENT_GROUPS.forEach(clearGroup);
    document.querySelectorAll('.b-wall-ring, .b-debris, .b-spark, .b-heart-f, .b-laser-dot, .b-portal-ring, .b-ghost, .b-dust').forEach((el) => el.remove());
  }

  /* ---------------- 1. 造型：圆润柴犬 SVG + 独立符号层 + 独立道具层 ---------------- */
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
  wrap.dataset.mode = 'autonomous';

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
    <g class="b-tail">
      <path d="M49 38 C58 37 62 28 56 25 C52 23 49 26 52 29 C54 31 52 33 48 33 Z" fill="url(#bfFur)"/>
      <path d="M55 24.5 C58 24.5 60 27 58.5 29.5 C57 27.5 55.5 26.5 54.5 26 Z" fill="#fff3df"/>
    </g>
    <g class="b-leg-b1"><rect x="42" y="40" width="8" height="13" rx="4" fill="#b76b31"/><ellipse cx="46" cy="51" rx="4.5" ry="2.5" fill="#f2e3cd"/></g>
    <g class="b-leg-f1"><rect x="19" y="40" width="8" height="13" rx="4" fill="#b76b31"/><ellipse cx="23" cy="51" rx="4.5" ry="2.5" fill="#f2e3cd"/></g>
    <g class="b-body">
      <ellipse cx="35" cy="35" rx="19" ry="12.5" fill="url(#bfFur)"/>
      <ellipse cx="33" cy="39" rx="15" ry="8.5" fill="url(#bfCream)"/>
      <ellipse class="b-belly-patch" cx="33" cy="41" rx="13" ry="6.5" fill="#fff8ee" style="display:none"/>
    </g>
    <g class="b-leg-b2"><rect x="45" y="40" width="8" height="13" rx="4" fill="#e39249"/><ellipse cx="49" cy="51" rx="4.6" ry="2.6" fill="#fff3df"/></g>
    <g class="b-leg-f2"><rect x="15" y="40" width="8" height="13" rx="4" fill="#e39249"/><ellipse cx="19" cy="51" rx="4.6" ry="2.6" fill="#fff3df"/></g>
    <g class="b-scarf">
      <path d="M13 26 Q28 33 45 26 L43 33 Q28 38 15 33 Z" fill="#b6df3e"/>
      <path d="M26 31 L20 39 L28 37 L33 41 L33 32 Z" fill="#c8ee58"/>
      <circle cx="29" cy="32" r="3.2" fill="#d8fa7a"/>
    </g>
    <g class="b-head">
      <g class="b-ear-l"><path d="M9 16 C5 5 9 1 16 6 L21 12 Z" fill="#c97333"/><path d="M10 13 C8 6 10 4 15 8 L18 11 Z" fill="#f6c39c"/></g>
      <g class="b-ear-r"><path d="M31 12 L36 6 C43 1 47 5 43 16 Z" fill="#c97333"/><path d="M34 11 L37 8 C42 4 44 6 42 13 Z" fill="#f6c39c"/></g>
      <ellipse cx="26" cy="20" rx="20" ry="16" fill="url(#bfFur)"/>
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
      <ellipse class="b-yawn-mouth" cx="26" cy="28.5" rx="3.4" ry="4.2" fill="#6b2d2d" style="display:none"/>
      <path class="b-tongue" d="M23.5 29.5 Q26 35 28.5 29.5 Z" fill="#f07d7d" style="display:none"/>
      <g class="b-shades" style="display:none">
        <rect x="7" y="15.5" width="17" height="7" rx="2.4" fill="#14181e"/><rect x="27" y="15.5" width="17" height="7" rx="2.4" fill="#14181e"/>
        <rect x="22" y="17.5" width="7" height="2.2" fill="#14181e"/>
        <rect x="9" y="16.8" width="5" height="1.8" rx="0.9" fill="#9fb4c7" opacity="0.7"/><rect x="29" y="16.8" width="5" height="1.8" rx="0.9" fill="#9fb4c7" opacity="0.7"/>
      </g>
      <g class="b-paws-cover" style="display:none">
        <ellipse cx="16.5" cy="20" rx="6.5" ry="5.5" fill="#e39249" stroke="#c97333" stroke-width="1"/>
        <ellipse cx="35.5" cy="20" rx="6.5" ry="5.5" fill="#e39249" stroke="#c97333" stroke-width="1"/>
        <ellipse cx="16.5" cy="20.5" rx="3" ry="2.2" fill="#fff3df"/><ellipse cx="35.5" cy="20.5" rx="3" ry="2.2" fill="#fff3df"/>
      </g>
      <g class="b-carried-dot" style="display:none">
        <circle cx="42" cy="30" r="4.5" fill="#fff" stroke="#c8ee58" stroke-width="2"/>
      </g>
    </g>
  </svg>`;
  wrap.appendChild(inner);

  // 气泡与道具都放在 wrap 下但独立于 inner（不参与 scaleX 水平镜像，文字/符号永不翻转）
  const bubbleHolder = document.createElement('div');
  bubbleHolder.className = 'b-bubble-layer';
  bubbleHolder.innerHTML = '<div class="b-bubble" data-buddy-bubble hidden></div>';
  wrap.appendChild(bubbleHolder);

  const propLayer = document.createElement('div');
  propLayer.className = 'b-prop-layer';
  wrap.appendChild(propLayer);

  const shadow = document.createElement('div');
  shadow.className = 'buddy-shadow';
  document.body.append(shadow, wrap);

  const menuEl = document.createElement('div');
  menuEl.className = 'buddy-context-menu';
  menuEl.hidden = true;
  menuEl.innerHTML = `
    <div class="bcm-title">阿柴菜单</div>
    <button type="button" class="bcm-item" data-bcm="pat">摸摸头</button>
    <button type="button" class="bcm-item" data-bcm="fetch">去追光标</button>
    <button type="button" class="bcm-item" data-bcm="belly">翻个肚皮</button>
    <button type="button" class="bcm-item" data-bcm="heartburst">撒一波爱心</button>
    <button type="button" class="bcm-item is-danger" data-bcm="hide">不再显示这个小狗</button>
    <div class="bcm-confirm" data-bcm-confirm hidden>
      <p data-bcm-plea>你真的忍心把它关闭吗？</p>
      <div class="bcm-confirm-btns">
        <button type="button" class="bcm-no" data-bcm="cancel-hide">舍不得</button>
        <button type="button" class="bcm-yes" data-bcm="confirm-hide">忍心，关掉</button>
      </div>
    </div>`;
  document.body.appendChild(menuEl);

  const recallPill = document.createElement('button');
  recallPill.type = 'button';
  recallPill.className = 'buddy-recall-pill';
  recallPill.textContent = '把阿柴叫回来';
  recallPill.hidden = true;
  document.body.appendChild(recallPill);

  // 阿柴现在正式住在主页与全站页面上，不再需要「送回实验室」按钮。
  // 但用户可右键关闭（3 次关卡后）或点下方召回胶囊叫回。
  const sendHomeBtn = null;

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
  const elBellyPatch = $('.b-belly-patch');
  const elYawnMouth = $('.b-yawn-mouth');
  const elShades = $('.b-shades');
  const elPaws = $('.b-paws-cover');
  const bubbleEl = wrap.querySelector('[data-buddy-bubble]');
  const LEG_ORIGINS = ['46px 42px', '49px 42px', '23px 42px', '19px 42px'];
  [elLegB1, elLegB2, elLegF1, elLegF2].forEach((el, i) => { el.style.transformOrigin = LEG_ORIGINS[i]; });

  /* ---------------- 2. 状态变量 ---------------- */
  let x = vw() * 0.7;
  let y = vh() * 0.62;
  let hopOffset = 0;
  let vx = 0;
  let vy = 0;
  let mx = vw() * 0.5;
  let my = vh() * 0.5;
  let lastMouseMoveAt = performance.now();
  let mouseInterestAt = performance.now() + 650;
  let rot = 0;
  let spinDeg = 0;
  let leanDeg = 0;
  let squashX = 1;
  let squashY = 1;
  let facing = 1; // 1 朝左（默认），-1 朝右（水平镜像）

  // autonomous | drag | fly | return_arc | in_vortex | edge_peek | stashed_remote | in_room | stashed_tab | disabled
  let mode = 'autonomous';
  let mood = 'normal';
  let pose = 'sit';
  let hasInteracted = false;
  let followAcross = false;
  let isLeavingPage = false;
  let draggingPointerId = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let dragTargetX = 0;
  let dragTargetY = 0;
  const velHistory = [];
  let downPos = null;
  let downTime = 0;
  const recentPats = [];
  let flight = null;
  let flyState = null;
  let returnJob = null;
  let easter = null;
  let brainTimer = performance.now() + 1800;
  let wanderTarget = null;
  let boxTargetRect = null;
  let stealState = null;
  let nextStealAt = performance.now() + 13000;
  let activeVortexBox = null;
  let stashScarePhase = 0;
  let stashedEdgeSide = 'right';
  let retreatingToEdge = false;
  let hideTimer = 0;
  let hoverBoxForSteal = null;
  let hoverZoneForDrop = null;
  let roomId = null;
  let zoneDropAt = 0;
  let zoneWasOutside = false;
  let tabDropKey = null;
  let hasInteractedRecently = false;
  let wallChargeT0 = 0;
  let lastAutoEasterAt = performance.now();
  let lastEasterId = '';
  let lastReturnKind = 'arc';
  const returnHistory = [];
  let rafId = 0;
  let lastT = 0;
  let nextBlinkAt = performance.now() + 2000;
  let blinkUntil = 0;
  let bubbleTimer = 0;
  let persistTick = 0;
  let sleepWakeArmed = false;
  // ---- v5 生命周期矩阵核心字段 ----
  let pageEpoch = 0;             // 每次页面进入 / bfcache 恢复 / 路由变化递增
  let crossFollowWanted = true;  // 用户没关它、没把它专门埋伏在别处时，始终全站跨页跟随
  let explicitStashTarget = null; // 用户「丢进隔壁小屋/某页」专门埋的路径
  let returnQueue = [];          // 用户点播/轮询排队队列（用户明确点看时排队依次播）
  let autoReturnCursor = 0;      // 自动回来（召回/扔后）轮询游标
  let nextAutoEasterIdx = 0;     // 12 种自找乐子循环指针（确保 12 种都会轮到）
  let closeAttempts = 0;         // 「忍心关闭」已尝试次数（0,1,2 → 第3次真关闭）
  let introPlayed = false;
  let menuAnchorTimer = 0;
  let lastPointerMoveAt = performance.now();
  let leavingToken = 0;          // 跳转看门狗令牌
  let leaveStorageLockUntil = 0; // 只锁 300ms 存储覆写（绝不锁主循环！）
  let nextAutoEasterAt = performance.now() + 8500; // 高频自找乐子计时器
  let introJob = null;           // 主页开场引导任务

  /* ---------------- 基础显示与情绪工具 ---------------- */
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
    if (pose !== p) {
      pose = p;
      wrap.dataset.pose = p;
      wrap.classList.toggle('is-sleeping', p === 'sleep');
    }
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
    elTongue.style.display = (isHappy || m === 'steal' || m === 'pant') ? '' : 'none';
    clearGroup('mood');
    if (duration > 0) later(() => { if (mood === m) setMood('normal'); }, duration, 'mood');
  }

  function setLegsReset() {
    [elLegB1, elLegB2, elLegF1, elLegF2].forEach((l) => { l.style.transform = ''; });
  }

  function resetInnerVisuals() {
    rot = 0; spinDeg = 0; leanDeg = 0;
    squashX = 1; squashY = 1;
    inner.style.opacity = '';
    inner.style.transformOrigin = '';
    wrap.classList.remove('is-ball-curled', 'is-belly-up', 'easter-belly');
    elBellyPatch.style.display = 'none';
    elYawnMouth.style.display = 'none';
    elShades.style.display = 'none';
    elPaws.style.display = 'none';
    elPaws.style.transform = '';
    elPaws.style.opacity = '';
    elCarryDot.style.display = 'none';
    elTail.style.transform = '';
    elHead.style.transform = '';
    elBody.style.transform = '';
    elTongue.style.transform = '';
    setLegsReset();
  }

  function ensureVisible() {
    wrap.classList.remove('is-away');
    wrap.style.opacity = '1';
    inner.style.opacity = '1';
    closeContextMenu();
  }

  // 跨页持久化的唯一真源：模式 → modeTag 与跨页行为的严格映射（生命周期矩阵核心）
  // 规则：
  //   - autonomous / return_arc / fly（自由态）        → modeTag='follow', followAcross=true, 跨页继续跟
  //   - edge_peek（用户丢在某页边缘埋伏）               → modeTag='edge_peek', stashedPath=该页路径, followAcross=false
  //   - stashed_remote（还没去那页时留的提示）           → stashedPath=目标路径, followAcross=false
  //   - in_vortex / in_room / stashed_tab              → 原页原地保留（in_room/in_vortex 跟不跟由模式决定：原地等）
  //   - disabled                                       → disabled=true, followAcross=false
  function storageLockActive() { return performance.now() < leaveStorageLockUntil; }

  function persistNow() {
    if (isLeavingPage && storageLockActive()) return;
    if (isLeavingPage && !storageLockActive()) isLeavingPage = false;
    if (['drag', 'in_vortex', 'in_room', 'stashed_tab'].includes(mode)) return;
    const isStashHere = mode === 'edge_peek';
    const stashedPath = mode === 'stashed_remote'
      ? (explicitStashTarget || wrap.dataset.stashTargetPath || null)
      : isStashHere ? (explicitStashTarget || wrap.dataset.stashTargetPath || location.pathname) : null;
    writeState({
      v: 5,
      path: location.pathname,
      xRatio: clamp(x / vw(), 0.05, 0.95),
      yRatio: clamp(y / vh(), 0.08, 0.92),
      ts: Date.now(),
      stashedPath,
      explicitStash: mode === 'stashed_remote' ? explicitStashTarget : (isStashHere ? (explicitStashTarget || location.pathname) : null),
      modeTag: isStashHere ? 'edge_peek' : 'follow',
      followAcross: !isStashHere && mode !== 'disabled' && mode !== 'stashed_remote' && crossFollowWanted,
      hasInteracted: Boolean(hasInteracted),
      disabled: mode === 'disabled',
    });
    try { sessionStorage.removeItem(LEGACY_STORAGE_KEY); } catch { /* ignore */ }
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

  function clearDropHighlights() {
    root.querySelectorAll('.is-vortex-armed').forEach((el) => el.classList.remove('is-vortex-armed'));
    root.querySelectorAll('.is-zone-armed').forEach((el) => el.classList.remove('is-zone-armed'));
    hoverBoxForSteal = null;
    hoverZoneForDrop = null;
  }

  function cancelIntro() {
    if (!introJob) return;
    introJob = null;
    propLayer.innerHTML = '';
    clearGroup('intro');
  }

  function enterAutonomous(nextBrainMs = 1800) {
    cancelIntro();
    flight = null;
    flyState = null;
    returnJob = null;
    if (mode !== 'disabled') mode = 'autonomous';
    wrap.dataset.mode = mode;
    wrap.classList.remove('is-wall-burst', 'is-wall-charge', 'is-edge-peek');
    if (stashScarePhase !== 2) stashScarePhase = 0;
    setLegsReset();
    scheduleNextBrain(nextBrainMs);
    wake();
  }

  function endEaster() {
    if (!easter && !RES.has('easter')) return;
    const prev = easter;
    easter = null;
    sleepWakeArmed = false;
    clearGroup('easter');
    if (prev && prev.cleanup) { try { prev.cleanup(); } catch { /* ignore */ } }
    propLayer.innerHTML = '';
    resetInnerVisuals();
    wrap.classList.remove('easter-active');
    if (!stealState && mode === 'autonomous') setPose('sit');
    nextAutoEasterAt = performance.now() + 7500 + Math.random() * 4500;
    wake();
  }


  /* ---------------- 3. 通用视觉小部件（粒子、爱心、道具 DOM） ---------------- */
  function fxNode(cls, cssText, html, parent = document.body) {
    const el = document.createElement('div');
    el.className = cls;
    if (cssText) el.style.cssText = cssText;
    if (html !== undefined) el.innerHTML = html;
    parent.appendChild(el);
    trackDom(el, 'fxGlobal');
    return el;
  }
  onClean('fxGlobal', () => {});

  function spawnSparkBurst(cx, cy, color = '#c8ee58', count = 6) {
    if (reduceMotion) return;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const d = 36 + Math.random() * 32;
      const s = fxNode('b-spark', `left:${cx.toFixed(0)}px;top:${cy.toFixed(0)}px;background:${color}`);
      const an = s.animate([
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${(Math.cos(a) * d).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * d).toFixed(0)}px)) scale(0.2)`, opacity: 0 },
      ], { duration: 460, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
      trackAnim(an, 'fxGlobal');
      later(() => { s.remove(); bucket('fxGlobal').doms.delete(s); }, 520, 'fxGlobal');
    }
  }

  function dogHeadAnchor() {
    const r = wrap.getBoundingClientRect();
    if (r.width > 4 && r.height > 4 && wrap.style.opacity !== '0' && !wrap.classList.contains('is-away')) {
      return { cx: r.left + r.width * 0.5, cy: r.top + r.height * 0.18 };
    }
    return { cx: x, cy: y + hopOffset - 22 };
  }

  function spawnHearts(cx, cy, count = 8, spread = 70) {
    for (let i = 0; i < count; i++) {
      const h = fxNode('b-heart-f', `left:${cx.toFixed(0)}px;top:${cy.toFixed(0)}px`, i % 2 === 0 ? '♥' : '<svg width="14" height="13" viewBox="0 0 16 15"><path d="M8 13.5 C3 10 0.5 7 0.5 4.5 C0.5 2 2.3 0.6 4.3 0.6 C6 0.6 7.3 1.6 8 2.8 C8.7 1.6 10 0.6 11.7 0.6 C13.7 0.6 15.5 2 15.5 4.5 C15.5 7 13 10 8 13.5 Z" fill="#ff7f9c"/></svg>');
      h.style.position = 'fixed';
      h.style.pointerEvents = 'none';
      h.style.zIndex = '2147482520';
      const dx = (Math.random() - 0.5) * spread * 2;
      const dy = -(55 + Math.random() * 75);
      const dur = reduceMotion ? 320 : 900 + Math.random() * 420;
      const delay = reduceMotion ? 0 : i * 45;
      const an = h.animate([
        { transform: 'translate(-50%, -50%) scale(0.5)', opacity: 0 },
        { transform: `translate(calc(-50% + ${(dx * 0.4).toFixed(0)}px), ${(dy * 0.45).toFixed(0)}px) scale(1.15)`, opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${dx.toFixed(0)}px), ${dy.toFixed(0)}px) scale(0.95)`, opacity: 0 },
      ], { duration: dur, delay, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'forwards' });
      trackAnim(an, 'fxGlobal');
      later(() => { h.remove(); bucket('fxGlobal').doms.delete(h); }, dur + delay + 80, 'fxGlobal');
    }
  }

  const PROP_SVG = {
    parachute: `<svg viewBox="0 0 120 86" width="118" height="84" aria-hidden="true">
      <path d="M6 46 C6 12 34 2 60 2 C86 2 114 12 114 46 Q96 36 86 46 Q72 36 60 46 Q48 36 34 46 Q24 36 6 46 Z" fill="#e85d4a" stroke="#7c2b20" stroke-width="2.5"/>
      <path d="M34 46 Q34 14 60 2 Q86 14 86 46" fill="none" stroke="#ffd7cc" stroke-width="6" opacity="0.65"/>
      <path d="M14 44 L46 86 M106 44 L74 86 M38 44 L52 86 M82 44 L68 86" stroke="#d8cfb8" stroke-width="1.8"/>
    </svg>`,
    boxClosed: `<svg viewBox="0 0 110 86" width="106" height="82" aria-hidden="true">
      <rect x="5" y="18" width="100" height="64" rx="5" fill="#c8965a" stroke="#6b4a26" stroke-width="3"/>
      <rect x="45" y="18" width="20" height="64" fill="#e8cf9c" opacity="0.9"/>
      <path d="M5 34 H105" stroke="#6b4a26" stroke-width="2"/>
      <rect x="14" y="46" width="26" height="16" rx="2" fill="#f4ead2" stroke="#6b4a26" stroke-width="1.5"/>
      <path d="M19 52 h16 M19 57 h11" stroke="#6b4a26" stroke-width="2"/>
    </svg>`,
    spring: `<svg viewBox="0 0 90 60" width="88" height="56" aria-hidden="true">
      <path d="M12 8 H78 M12 52 H78" stroke="#8f9aa8" stroke-width="6" stroke-linecap="round"/>
      <path d="M18 12 L72 20 L18 28 L72 36 L18 44" fill="none" stroke="#c8d2de" stroke-width="5" stroke-linejoin="round"/>
    </svg>`,
    portal: `<svg viewBox="0 0 110 110" width="108" height="108" aria-hidden="true">
      <ellipse cx="55" cy="55" rx="44" ry="48" fill="rgba(110,80,255,0.18)" stroke="#8f7bff" stroke-width="5"/>
      <ellipse cx="55" cy="55" rx="32" ry="36" fill="rgba(200,238,88,0.12)" stroke="#c8ee58" stroke-width="3" stroke-dasharray="10 7"/>
    </svg>`,
    magnifier: `<svg viewBox="0 0 70 70" width="64" height="64" aria-hidden="true">
      <circle cx="28" cy="28" r="19" fill="rgba(190,235,255,0.32)" stroke="#c8ee58" stroke-width="5"/>
      <path d="M42 42 L62 62" stroke="#e8cf9c" stroke-width="8" stroke-linecap="round"/>
    </svg>`,
    dust: `<svg viewBox="0 0 80 44" width="80" height="44" aria-hidden="true">
      <circle cx="20" cy="26" r="12" fill="#8c7a62" opacity="0.45"/><circle cx="42" cy="20" r="16" fill="#b3a085" opacity="0.4"/><circle cx="62" cy="28" r="11" fill="#8c7a62" opacity="0.4"/>
    </svg>`,
    note: `<svg viewBox="0 0 40 48" width="30" height="36" aria-hidden="true">
      <path d="M14 34 V8 L32 4 V30" fill="none" stroke="#c8ee58" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse cx="10" cy="35" rx="6" ry="4.5" fill="#c8ee58"/><ellipse cx="28" cy="31" rx="6" ry="4.5" fill="#c8ee58"/>
    </svg>`,
    star: `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
      <path d="M16 2 L20 12 L30 12 L22 19 L25 30 L16 23 L7 30 L10 19 L2 12 L12 12 Z" fill="#ffd34e" stroke="#9c6b12" stroke-width="1.5"/>
    </svg>`,
  };

  function propOnDog(svgHtml, cssText = '', group = 'return') {
    const el = document.createElement('div');
    el.className = 'b-prop-item';
    if (cssText) el.style.cssText = cssText;
    el.innerHTML = svgHtml;
    propLayer.appendChild(el);
    trackDom(el, group);
    return el;
  }

  // 落地挤压回弹（Clawd 脚底支点参数，按时长与冲击强度缩放）
  function playLandSquash(intensity = 0.5) {
    clearGroup('squash');
    const it = clamp(intensity, 0, 1);
    inner.style.transformOrigin = '50% 95%';
    if (!reduceMotion) {
      const a = inner.animate([
        { transform: `rotate(${rot.toFixed(1)}deg) scale(${facing * 1.35}, 0.45)`, offset: 0 },
        { transform: `rotate(${rot.toFixed(1)}deg) scale(${facing * 1.25}, 0.6)`, offset: 0.32 },
        { transform: `rotate(${rot.toFixed(1)}deg) scale(${facing * 1.08}, 0.88)`, offset: 0.62 },
        { transform: `rotate(${rot.toFixed(1)}deg) scale(${facing * 0.97}, 1.04)`, offset: 0.84 },
        { transform: `rotate(${rot.toFixed(1)}deg) scale(${facing}, 1)`, offset: 1 },
      ], { duration: 210 + 150 * it, easing: 'ease-out' });
      trackAnim(a, 'squash');
    }
    squashX = 1 + 0.3 * it;
    squashY = 1 - 0.32 * it;
    later(() => { inner.style.transformOrigin = ''; }, 240 + 160 * it, 'squash');
    wake();
  }

  /* ---------------- 4. Clawd 物理投掷：测速 → 一圈旋转 → 撞墙贴墙 → 冲击挤压 → 落地 → 回来 ---------------- */
  const G_PX = 2800;
  const MAX_FALL = 2400;
  const THROW_MIN = 650;
  const THROW_CAP = 2400;

  function measureThrowVelocity(now) {
    if (velHistory.length < 2) return { vx: 0, vy: 0, active: false };
    const last = velHistory[velHistory.length - 1];
    if (now - last.t > 80) return { vx: 0, vy: 0, active: false }; // 松手前已停手 → 轻轻放下
    const recent = velHistory.filter((p) => now - p.t <= 120);
    let bestSpeed = 0;
    let bestVx = 0;
    let bestVy = 0;
    for (let i = 0; i < recent.length; i++) {
      for (let j = i + 1; j < recent.length; j++) {
        const span = recent[j].t - recent[i].t;
        if (span < 28) continue;
        const vxi = ((recent[j].x - recent[i].x) / span) * 1000;
        const vyi = ((recent[j].y - recent[i].y) / span) * 1000;
        const sp = Math.hypot(vxi, vyi);
        if (sp > bestSpeed) { bestSpeed = sp; bestVx = vxi; bestVy = vyi; }
      }
    }
    if (bestSpeed < THROW_MIN) return { vx: 0, vy: 0, active: false };
    const tvx = THROW_CAP * Math.tanh(bestVx / THROW_CAP);
    const tvy = THROW_CAP * Math.tanh(bestVy / THROW_CAP);
    return { vx: tvx, vy: tvy, active: true };
  }

  // 原地轻轻放下（松手前鼠标已停稳或无惯性）：在原地落地、小挤压回弹、摇尾巴进入自主态，绝不飞回鼠标旁
  function settleInPlace() {
    flight = null;
    flyState = null;
    returnJob = null;
    mode = 'autonomous';
    wrap.dataset.mode = 'autonomous';
    wrap.classList.remove('is-wall-burst', 'is-wall-charge', 'is-edge-peek', 'is-dragging', 'is-away');
    stashScarePhase = 0;
    resetInnerVisuals();
    ensureVisible();
    y = clamp(y, 90, vh() - 46);
    x = clamp(x, 36, vw() - 36);
    playLandSquash(0.32);
    setPose('sit');
    setMood('happy', 1100);
    say('♪', 800);
    scheduleNextBrain(2000);
    persistNow();
    wake();
    // 若松手点正好压住「回到顶部 / 主页」等浮动按钮，轻跳到按钮旁让开（空地则原地不动）
    const rects = floatingObstacleRects();
    if (rects.some((r) => overlapsRect(x, y, r))) {
      const safe = avoidFloatingUi(x, y);
      if (Math.hypot(safe.x - x, safe.y - y) > 10) {
        startHopMove(safe.x, safe.y, 'jump');
      }
    }
  }

  function startThrow(tvX, tvY, opts = {}) {
    endEaster();
    clearAllTransient();
    clearGroup('fxGlobal');
    releaseCursorSteal(true);
    ensureVisible();
    clearDropHighlights();
    stealState = null;
    mode = 'fly';
    wrap.dataset.mode = 'fly';
    wrap.classList.remove('is-wall-burst', 'is-wall-charge', 'is-edge-peek', 'is-dragging');
    stashScarePhase = 0;
    resetRetreatState();
    const gentle = !opts.forceArc && Math.hypot(tvX, tvY) < THROW_MIN;
    if (gentle) {
      settleInPlace();
      return;
    } else {
      const dir = (tvX !== 0 ? Math.sign(tvX) : (vx >= 0 ? -1 : 1)) * -1; // facing=1 朝左时 dir 与屏幕方向协调
      const sideways = clamp(Math.abs(tvX) / (Math.abs(tvX) + Math.abs(tvY) + 1), 0, 1);
      const turnMs = Math.round(1100 - 500 * sideways);
      flyState = {
        vx: clamp(tvX, -2300, 2300),
        vy: clamp(tvY, -1950, 900),
        t0: performance.now(),
        gentle: false,
        wallPauseUntil: 0,
        wallAngle: 0,
        turning: true,
        turnMs: Math.max(450, turnMs),
        rotStart: 0,
        spinDir: tvX >= 0 ? 1 : -1,
        wallDir: dir >= 0 ? 1 : -1,
        settled: false,
      };
    }
    vx = flyState.vx;
    vy = flyState.vy;
    rot = 0;
    setMood(gentle ? 'normal' : 'dizzy', 1500);
    setPose('jump');
    say(gentle ? '!' : '♪', 900);
    scheduleNextBrain(999999);
    wake();
  }

  function resetRetreatState() {
    hasInteractedRecently = false;
    clearTimeout(hideTimer);
    hideTimer = 0;
  }

  function startFlyFromHand(now) {
    const meas = measureThrowVelocity(now);
    if (!meas.active) {
      startThrow(vx * 0.12, 0, {});
      return;
    }
    // 手部测量速度 + 弹簧跟随速度混合，保证有质量又飞得出去
    const hvX = meas.vx * 0.78 + vx * 0.22;
    const hvY = meas.vy * 0.72 + vy * 0.18 - 120;
    startThrow(hvX, hvY);
  }

  function updateFly(dt, now) {
    const fs = flyState;
    if (!fs) return enterAutonomous();
    const tFlight = now - fs.t0;
    let impactSpeed = 0;
    let touchingGround = false;

    if (now >= fs.wallPauseUntil) {
      fs.vy = Math.min(MAX_FALL, fs.vy + G_PX * dt);
      x += fs.vx * dt;
      y += fs.vy * dt;
      // 旋转：每次投掷恰好转一圈（前快后慢平滑归零）；撞墙后按 720°/s 扶正
      if (fs.wallDir !== 0) {
        const target = fs.wallAngle;
        const diff = ((target - rot + 540) % 360) - 180;
        rot += Math.sign(diff) * Math.min(Math.abs(diff), 720 * dt);
      } else if (fs.turning && !fs.gentle) {
        const p = clamp((now - fs.t0) / fs.turnMs, 0, 1);
        rot = fs.spinDir * 360 * Math.sin(p * Math.PI * 0.5);
        if (p >= 1) { fs.turning = false; rot = 0; }
      } else if (!fs.gentle) {
        rot *= Math.pow(0.02, dt);
      }
      vx = fs.vx;
      vy = fs.vy;
    }

    // 撞侧墙：停转、朝墙摆 ±90°、短顿 60ms、20% 弹性反弹
    const margin = 36;
    if (x < margin || x > vw() - margin) {
      const leftHit = x < margin;
      x = leftHit ? margin : vw() - margin;
      if (now >= fs.wallPauseUntil - 0.05) {
        fs.vx = (leftHit ? 1 : -1) * Math.max(120, Math.abs(fs.vx) * 0.2);
        fs.wallAngle = leftHit ? -90 : 90;
        fs.wallDir = leftHit ? -1 : 1;
        fs.wallPauseUntil = now + 60;
        fs.turning = false;
        rot = fs.wallAngle;
        spawnSparkBurst(x, y, '#c8ee58', 5);
        setMood('dizzy', 900);
      }
    }

    // 地面碰撞与冲击挤压
    const floorY = vh() - 46;
    if (y >= floorY) {
      impactSpeed = Math.max(fs.vy, vy);
      y = floorY;
      touchingGround = true;
      const reboundThreshold = Math.sqrt(2 * G_PX * 55);
      if (fs.vy > reboundThreshold) {
        const inten = (fs.vy - reboundThreshold) / (Math.sqrt(2 * G_PX * 420) - reboundThreshold);
        fs.vy = -fs.vy * (fs.gentle ? 0.18 : 0.24);
        fs.vx *= 0.62;
        playLandSquash(clamp(inten, 0.2, 1));
        if (!fs.gentle && impactSpeed > 1200) setMood('dizzy', 900);
      } else {
        fs.vy = 0;
        fs.vx *= Math.pow(0.001, dt);
        if (!fs.gentle && Math.hypot(fs.vx, fs.vy) < 60) fs.gentle = true;
      }
    }

    // 天花板防飞出视口
    if (y < 34) { y = 34; fs.vy = Math.max(80, fs.vy); }

    // 用户伸手来接（飞行 450ms 后鼠标靠近小狗 78px 内）→ 乖乖停下等你摸，绝不从指尖溜走
    if (tFlight > 450 && Math.hypot(mx - x, my - y) < 78) {
      rot = 0; spinDeg = 0;
      playLandSquash(0.35);
      setLegsReset();
      setMood('happy', 1200);
      enterAutonomous(2400);
      setPose('sit');
      schedulePersist();
      return;
    }

    // 结束条件：地面停稳，或超时兜底（保证一定回来）
    const speedLow = Math.hypot(fs.vx, fs.vy) < 85;
    const doneFly = (touchingGround && fs.gentle && speedLow && tFlight > 320) || (touchingGround && speedLow && tFlight > 700) || tFlight > 2600;
    if (doneFly) {
      rot = 0;
      vx = 0;
      vy = 0;
      setLegsReset();
      setMood('normal');
      const afterThrowKind = pickContextualReturn('afterThrow');
      startReturnAnimation(afterThrowKind);
    }
  }

  /* ---------------- 5. 十套「回来动画」引擎（纯 rAF 驱动 + 分组道具定时器） ---------------- */
  // 用户钦定前三：1 快递箱、2 传送门、3 弹簧三连跳；爬墙也放前面；其余按趣味节奏排满 12 种
  const RETURN_KINDS = ['box', 'portal', 'spring', 'climb', 'parachute', 'slingshot', 'rocket', 'mole', 'ball', 'backflip', 'dash', 'arc'];
  let returnCursor = 0; // 严格轮询游标：保证连续回来绝不重样、一轮 12 种全部展现

  function nextReturnInOrder() {
    const k = RETURN_KINDS[returnCursor % RETURN_KINDS.length];
    returnCursor = (returnCursor + 1) % RETURN_KINDS.length;
    return k;
  }

  function pickContextualReturn(context, fallback = 'arc') {
    if (reduceMotion) return 'arc';
    if (context === 'vortex') return 'spring';
    if (context === 'wake') return 'climb';
    // 其余所有自动回来的场合统一走严格轮询（不随机重样）
    return nextReturnInOrder();
  }

  function startReturnAnimation(kind = 'arc', opts = {}) {
    cancelIntro();
    if (!RETURN_KINDS.includes(kind)) kind = 'arc';
    clearGroups(['return', 'squash']);
    endEaster();
    clearGroup('easter');
    releaseCursorSteal(true);
    wanderTarget = null;
    flight = null;
    flyState = null;
    boxTargetRect = null;
    if (opts.fromEdge) wrap.dataset.stashTargetPath = wrap.dataset.stashTargetPath || '';

    const wasHiddenAway = mode === 'in_room' || mode === 'stashed_tab' || mode === 'in_vortex';
    if (wasHiddenAway) clearRoomAndTabMarks();

    let sx = x;
    let sy = y;
    if (mode === 'disabled') { sx = vw() * 0.5; sy = vh() * 0.35; x = sx; y = sy; }

    // 目标点：鼠标附近偏下（不挡鼠标本身），或显式指定
    const defaultTx = opts.tx !== undefined ? opts.tx : clamp(mx + (mx > vw() * 0.62 ? -120 : 120), 90, vw() - 90);
    const defaultTy = opts.ty !== undefined ? opts.ty : clamp(Math.max(my + 24, vh() * 0.42), 120, vh() - 90);
    const tx = clamp(defaultTx, 80, vw() - 80);
    const ty = clamp(defaultTy, 100, vh() - 70);

    recallPill.hidden = true;
    stashScarePhase = 0;
    mode = 'return_arc';
    wrap.dataset.mode = 'return_arc';
    wrap.classList.remove('is-away', 'is-wall-burst', 'is-wall-charge', 'is-edge-peek', 'is-dragging', 'is-ball-curled', 'is-belly-up');
    wrap.style.opacity = '1';
    wrap.style.transform = `translate3d(${(x - DOG_W / 2).toFixed(1)}px, ${(y - DOG_H / 2).toFixed(1)}px, 0)`;
    inner.style.opacity = '1';
    inner.style.transformOrigin = '';
    setLegsReset();
    setPose('jump');

    const effKind = reduceMotion && kind !== 'arc' ? 'arc' : kind;
    const job = {
      kind: effKind, t0: performance.now(), dur: 800,
      sx, sy, tx, ty, startRot: rot, props: [], finished: false,
      customStep: null, customDone: null, doneMode: opts.doneMode || 'autonomous',
      extraScale: 1,
    };
    returnJob = job;
    lastReturnKind = effKind;
    returnHistory.push({ kind: effKind, at: Date.now() });
    if (returnHistory.length > 40) returnHistory.shift();

    // 清空身上残留道具并放入本次专属道具
    propLayer.innerHTML = '';
    clearGroup('returnProps');

    const durScale = reduceMotion ? 0.45 : 1;
    switch (effKind) {
      case 'arc': {
        job.dur = 620 * durScale;
        job.arcH = -clamp(Math.hypot(tx - sx, ty - sy) * 0.32 + 60, 80, 200);
        job.spin = 360;
        break;
      }
      case 'parachute': {
        job.sx = clamp(tx + (tx > vw() * 0.5 ? 70 : -70), 60, vw() - 60);
        job.sy = -80;
        job.dur = 1520 * durScale;
        const p = propOnDog(PROP_SVG.parachute, 'left:-26px;top:-84px;transform-origin:50% 100%;', 'returnProps');
        job.propEls = { para: p };
        break;
      }
      case 'mole': {
        job.sx = tx; job.sy = ty;
        job.dur = 1400 * durScale;
        job.propEls = { dust: null };
        break;
      }
      case 'spring': {
        job.dur = 1250 * durScale;
        job.bounces = 3;
        const s = propOnDog(PROP_SVG.spring, 'left:-10px;top:52px;', 'returnProps');
        job.propEls = { spring: s };
        break;
      }
      case 'ball': {
        job.sx = opts.sx !== undefined ? opts.sx : clamp(tx - (tx > vw() * 0.5 ? -240 : 240), 60, vw() - 60);
        job.sy = clamp(ty - 20, 100, vh() - 70);
        job.dur = 1350 * durScale;
        x = job.sx; y = job.sy;
        wrap.classList.add('is-ball-curled');
        break;
      }
      case 'slingshot': {
        job.dur = 1150 * durScale;
        job.sx = tx; job.sy = ty;
        break;
      }
      case 'box': {
        job.dur = 1350 * durScale;
        // 快递箱落在 (tx, ty) 正下方（箱底贴 ty + 24），小狗藏在箱子里从正上方蹦出来
        job.boxX = opts.boxX !== undefined ? opts.boxX : tx;
        job.boxY = opts.boxY !== undefined ? opts.boxY : ty;
        job.sx = job.boxX;
        job.sy = job.boxY;
        const bx = fxNode('b-prop-fixed b-return-box', `position:fixed;left:${(job.boxX - 53).toFixed(1)}px;top:${(job.boxY - 60).toFixed(1)}px;z-index:2147482498;pointer-events:none;`, PROP_SVG.boxClosed);
        trackDom(bx, 'return');
        job.propEls = { box: bx };
        break;
      }
      case 'portal': {
        job.dur = 1150 * durScale;
        const r1 = fxNode('b-portal-ring', `position:fixed;left:${sx.toFixed(1)}px;top:${sy.toFixed(1)}px;`, PROP_SVG.portal);
        const r2 = fxNode('b-portal-ring', `position:fixed;left:${tx.toFixed(1)}px;top:${ty.toFixed(1)}px;`, PROP_SVG.portal);
        trackDom(r1, 'return'); trackDom(r2, 'return');
        job.propEls = { r1, r2 };
        break;
      }
      case 'climb': {
        job.edgeX = opts.edgeX !== undefined ? opts.edgeX : (sx < vw() * 0.5 ? 28 : vw() - 28);
        job.edgeY = clamp(Math.max(sy, ty + 70), 120, vh() - 60);
        job.dur = 1350 * durScale;
        if (opts.fromEdge) { x = job.edgeX; y = job.edgeY; sx = x; sy = y; }
        break;
      }
      case 'rocket': {
        // 火箭背包：背个喷气筒从侧下方斜喷升空绕一圈再稳稳喷落到目标点
        job.dur = 1650 * durScale;
        job.sx = job.tx < vw() * 0.5 ? -70 : vw() + 70;
        job.sy = clamp(job.ty + 160, 120, vh() - 30);
        x = job.sx; y = job.sy;
        job.midX = clamp((job.sx + job.tx) * 0.5, 120, vw() - 120);
        job.midY = clamp(job.ty - 210, 110, vh() - 220);
        break;
      }
      case 'backflip': {
        // 后空翻：先小碎步助跑 → 深蹲蓄力 → 原地连翻 2 周落到鼠标旁
        job.dur = 1450 * durScale;
        job.sx = clamp(job.tx + (job.tx > vw() * 0.5 ? -190 : 190), 60, vw() - 60);
        job.sy = clamp(job.ty + 10, 100, vh() - 80);
        x = job.sx; y = job.sy;
        break;
      }
      case 'dash': {
        job.dur = 820 * durScale;
        job.sx = clamp(tx + (tx > vw() * 0.5 ? -460 : 460), -40, vw() + 40);
        job.sy = ty - 30;
        x = job.sx; y = job.sy;
        job.lastGhost = 0;
        break;
      }
      default: {
        job.kind = 'arc';
        job.dur = 620 * durScale;
        job.arcH = -140;
        job.spin = 0;
      }
    }
    lastReturnKind = job.kind;
    job.onDone = opts.onDone || null;
    wake();
    return effKind;
  }

  function finishReturnJob() {
    const job = returnJob;
    if (!job || job.finished) return;
    job.finished = true;
    returnJob = null;
    propLayer.innerHTML = '';
    clearGroup('returnProps');
    clearGroup('return');
    x = job.tx;
    y = job.ty;
    hopOffset = 0;
    rot = 0; spinDeg = 0;
    inner.style.opacity = '1';
    inner.style.transformOrigin = '';
    wrap.style.opacity = '1';
    wrap.classList.remove('is-ball-curled');
    resetInnerVisuals();
    playLandSquash(job.kind === 'mole' || job.kind === 'spring' ? 0.25 : 0.55);
    setLegsReset();
    setPose('sit');
    mode = job.doneMode === 'autonomous' ? 'autonomous' : job.doneMode;
    wrap.dataset.mode = mode;
    scheduleNextBrain(1800);
    if (job.kind !== 'mole' && job.kind !== 'box') {
      setMood('happy', 1200);
    } else {
      setMood('heart', 1300);
      spawnHearts(dogHeadAnchor().cx + (Math.random() - 0.5) * 24, dogHeadAnchor().cy, 5, 46);
    }
    say('♪', 900);
    schedulePersist();
    if (job.onDone) { try { job.onDone(); } catch { /* ignore */ } }
    if (returnQueue.length) {
      later(() => { drainReturnQueue(); }, 360, 'returnQueue');
    }
    wake();
  }

  function stepReturnJob(dt, now) {
    const job = returnJob;
    if (!job) return;
    const p = clamp((now - job.t0) / job.dur, 0, 1);
    hopOffset = 0;

    if (job.kind === 'arc') {
      const e = easeInOut(p);
      x = lerp(job.sx, job.tx, e);
      y = lerp(job.sy, job.ty, e);
      hopOffset = Math.sin(p * Math.PI) * (job.arcH || -100);
      spinDeg = (job.spin || 0) * easeOutCubic(p);
      squashX = 1.04; squashY = 0.96;
    } else if (job.kind === 'parachute') {
      if (p < 0.78) {
        const q = p / 0.78;
        x = lerp(job.sx, job.tx, easeInOut(q)) + Math.sin(q * Math.PI * 3) * 22 * (1 - q);
        y = lerp(job.sy, job.ty, q * q * 0.65 + q * 0.35);
        leanDeg = Math.sin(q * Math.PI * 3) * 9;
        if (job.propEls?.para) {
          job.propEls.para.style.transform = `rotate(${(Math.sin(q * Math.PI * 3) * -10).toFixed(1)}deg)`;
        }
      } else {
        if (!job.landedOnce) {
          job.landedOnce = true;
          if (job.propEls?.para) {
            const para = job.propEls.para;
            const an = para.animate([{ opacity: 1, transform: 'translateY(0) scale(1)' }, { opacity: 0, transform: 'translateY(-36px) scale(1.25)' }], { duration: 320, fill: 'forwards' });
            trackAnim(an, 'returnProps');
          }
          spawnSparkBurst(x, y + 22, '#c8ee58', 6);
          setMood('heart', 1200);
        }
        const q = (p - 0.78) / 0.22;
        x = job.tx;
        y = lerp(job.ty - 6, job.ty, q);
        leanDeg = 0;
        hopOffset = -Math.sin(q * Math.PI) * 18;
      }
    } else if (job.kind === 'mole') {
      // 地底钻出：先在落点抖土 → 地下蓄力 → 啵地钻出抛高 → 落下
      x = job.tx; y = job.ty;
      if (p < 0.25) {
        const q = p / 0.25;
        hopOffset = Math.sin(q * 42) * 2.5;
        squashX = 1.12; squashY = 0.88;
        if (Math.floor(now / 120) !== Math.floor((now - dt * 1000) / 120)) {
          const d = fxNode('b-dust', `position:fixed;left:${(job.tx - 40 + (Math.random() * 30)).toFixed(0)}px;top:${(job.ty + 12).toFixed(0)}px;pointer-events:none;z-index:2147482498;`, PROP_SVG.dust);
          trackDom(d, 'return');
          trackAnim(d.animate([{ transform: 'translate(0,0) scale(0.6)', opacity: 0.9 }, { transform: 'translate(0,-22px) scale(1.3)', opacity: 0 }], { duration: 360, fill: 'forwards' }), 'return');
          later(() => d.remove(), 380, 'return');
        }
      } else if (p < 0.45) {
        const q = (p - 0.25) / 0.2;
        inner.style.opacity = String(1 - q * 0.95);
        hopOffset = q * 30;
        squashY = 0.82;
      } else if (p < 0.72) {
        const q = (p - 0.45) / 0.27;
        inner.style.opacity = '1';
        hopOffset = lerp(34, -95, easeOutCubic(q));
        spinDeg = -easeOutCubic(q) * 360;
        squashX = 0.88; squashY = 1.16;
        if (!job.moleBurst) {
          job.moleBurst = true;
          spawnSparkBurst(job.tx, job.ty + 22, '#d8c9a8', 10);
        }
      } else {
        const q = (p - 0.72) / 0.28;
        hopOffset = lerp(-95, 0, q * q);
        spinDeg = 0;
        inner.style.opacity = '1';
      }
    } else if (job.kind === 'spring') {
      const b = job.bounces || 3;
      const seg = Math.min(b - 1, Math.floor(p * b));
      const q = (p * b) - seg;
      const segTargetX = lerp(job.sx, job.tx, seg / (b - 1));
      x = segTargetX;
      const hgt = 150 - seg * 32;
      hopOffset = -Math.sin(q * Math.PI) * hgt;
      y = lerp(job.sy, job.ty, seg / (b - 1));
      inner.style.transformOrigin = '50% 96%';
      if (q < 0.14 || q > 0.88) {
        squashX = 1.24; squashY = 0.76;
      } else {
        squashX = 0.9; squashY = 1.12;
      }
      if (job.propEls?.spring) {
        const sq = (q < 0.18 || q > 0.86) ? 0.45 : (1 + Math.sin(q * Math.PI) * 0.45);
        job.propEls.spring.style.opacity = q > 0.25 && q < 0.75 ? '0.85' : '1';
        job.propEls.spring.style.transform = `translateY(${(-(1 - sq) * 20).toFixed(1)}px) scaleY(${sq.toFixed(2)})`;
      }
      leanDeg = 0; spinDeg = 0;
    } else if (job.kind === 'ball') {
      const e = easeInOut(p);
      const startX = job.sx;
      const totalDist = job.tx - startX;
      x = lerp(startX, job.tx, e);
      y = lerp(job.sy, job.ty, e);
      // 4 次越来越低的弹跳滚回 + 滚动旋转
      const bounces = 4;
      const q = (p * bounces) % 1;
      const decay = 1 - (Math.floor(p * bounces) / bounces) * 0.7;
      hopOffset = p < 0.92 ? -Math.sin(q * Math.PI) * 85 * decay : 0;
      rot = (totalDist / 110) * e * 180 * (totalDist >= 0 ? 1 : -1) * facing;
      squashX = 1; squashY = 1;
      leanDeg = 0; spinDeg = 0;
      wrap.classList.add('is-ball-curled');
    } else if (job.kind === 'slingshot') {
      x = job.tx; y = job.ty;
      if (p < 0.3) {
        const q = p / 0.3;
        const pull = Math.sin(q * Math.PI * 0.5);
        hopOffset = pull * 42;
        squashX = 0.84 + (1 - pull) * 0.16;
        squashY = 1.22 - (1 - pull) * 0.22;
        inner.style.transformOrigin = '50% 100%';
        if (!job.pulledOnce && q > 0.8) { job.pulledOnce = true; say('!', 600); }
      } else if (p < 0.56) {
        const q = (p - 0.3) / 0.26;
        hopOffset = lerp(42, -165, easeOutCubic(q));
        squashX = 0.86; squashY = 1.24;
        inner.style.transformOrigin = '50% 60%';
      } else {
        const q = (p - 0.56) / 0.44;
        hopOffset = lerp(-165, 0, q * q);
        squashX = 1; squashY = 1;
        spinDeg = 0;
      }
    } else if (job.kind === 'box') {
      const boxEl = job.propEls?.box;
      const bx0 = job.boxX !== undefined ? job.boxX : job.tx;
      const by0 = job.boxY !== undefined ? job.boxY : job.ty;
      if (p < 0.46) {
        // 箱子从画面底部弹跳到落点，落地压一下再回弹
        const q = p / 0.46;
        x = bx0;
        if (job.boxFromRoom) {
          y = by0 - Math.sin(q * Math.PI) * 10;
        } else if (q < 0.72) {
          y = lerp(vh() + 60, by0, easeOutCubic(q / 0.72));
        } else {
          const r = (q - 0.72) / 0.28;
          y = by0 - Math.sin(r * Math.PI) * 16;
        }
        hopOffset = 0;
        if (boxEl) boxEl.style.transform = `translate3d(0, ${(y - by0).toFixed(1)}px, 0)`;
        inner.style.opacity = '0';
      } else {
        // 拆箱：小狗在箱子正上方冲天蹦起再稳稳落下，箱子缩小消散
        x = lerp(bx0, job.tx, clamp((p - 0.46) / 0.54, 0, 1));
        y = lerp(by0, job.ty, clamp((p - 0.46) / 0.54, 0, 1));
        if (!job.boxOpened) {
          job.boxOpened = true;
          inner.style.opacity = '1';
          if (boxEl) {
            boxEl.style.transition = 'opacity 340ms ease, transform 420ms cubic-bezier(0.2, 0.8, 0.3, 1)';
            boxEl.style.opacity = '0';
            boxEl.style.transform = `translate3d(0, ${(by0 - (job.boxY || by0) + 10).toFixed(1)}px, 0) scale(1.22)`;
          }
          spawnHearts(bx0, by0 - 24, 7, 52);
          setMood('heart', 1300);
        }
        const q = clamp((p - 0.46) / 0.46, 0, 1);
        hopOffset = -Math.sin(q * Math.PI) * 92;
        squashX = 1 - Math.sin(q * Math.PI) * 0.08;
        squashY = 1 + Math.sin(q * Math.PI) * 0.1;
        inner.style.transformOrigin = '50% 95%';
      }
    } else if (job.kind === 'portal') {
      if (p < 0.4) {
        const q = p / 0.4;
        x = lerp(job.sx, lerp(job.sx, job.tx, 0.15), q);
        y = lerp(job.sy, lerp(job.sy, job.ty, 0.15), q);
        inner.style.transformOrigin = '50% 50%';
        rot = q * 360;
        squashX = squashY = 1 - q * 0.92;
      } else if (p < 0.52) {
        x = lerp(job.sx, job.tx, 0.15);
        y = lerp(job.sy, job.ty, 0.15);
        inner.style.opacity = '0';
        squashX = squashY = 0.05;
      } else {
        const q = clamp((p - 0.52) / 0.34, 0, 1);
        inner.style.opacity = '1';
        x = job.tx;
        y = job.ty - (1 - easeOutCubic(q)) * 20;
        rot = (1 - easeOutCubic(q)) * 360;
        const sc = Math.min(1.12, easeOutCubic(q) * 1.2);
        squashX = sc; squashY = sc;
      }
      if (!job.portalPopped && p >= 0.5) {
        job.portalPopped = true;
        spawnSparkBurst(job.tx, job.ty, '#8f7bff', 10);
      }
    } else if (job.kind === 'climb') {
      if (p < 0.42) {
        const q = easeInOut(p / 0.42);
        x = job.edgeX;
        y = lerp(Math.max(job.sy, job.edgeY), job.edgeY - 175, q) + Math.sin(q * 26) * 4;
        facing = job.edgeX < vw() / 2 ? -1 : 1;
        leanDeg = (job.edgeX < vw() / 2 ? -1 : 1) * 12;
        const climbSwing = Math.sin(now * 0.03) * 26;
        elLegB1.style.transform = `rotate(${climbSwing}deg)`;
        elLegF2.style.transform = `rotate(${-climbSwing}deg)`;
      } else if (p < 0.85) {
        const q = (p - 0.42) / 0.43;
        const startY = job.edgeY - 175;
        x = lerp(job.edgeX, job.tx, easeOutCubic(q));
        y = lerp(startY, job.ty, easeInOut(q));
        hopOffset = -Math.sin(q * Math.PI) * 85;
        spinDeg = -360 * easeOutCubic(q) * (job.edgeX < vw() / 2 ? 1 : -1);
        facing = job.tx >= job.edgeX ? -1 : 1;
        leanDeg = 0;
        setLegsReset();
      } else {
        const q = (p - 0.85) / 0.15;
        x = job.tx; y = job.ty;
        hopOffset = -Math.sin(q * Math.PI) * 12;
        spinDeg = 0; leanDeg = 0;
      }
    } else if (job.kind === 'rocket') {
      // 两段贝塞尔火箭弧线：从边缘斜喷 → 高空顶点 → 垂直喷落到落点
      if (p < 0.88) {
        const q = easeInOut(p / 0.88);
        const x1 = lerp(job.sx, job.midX, q);
        const y1 = lerp(job.sy, job.midY, q) - Math.sin(q * Math.PI) * 70;
        const x2 = lerp(job.midX, job.tx, q);
        const y2 = lerp(job.midY, job.ty, q * q);
        x = lerp(x1, x2, q);
        y = lerp(y1, y2, q);
        leanDeg = p < 0.55 ? 20 : lerp(20, -8, clamp((p - 0.55) / 0.33, 0, 1));
        squashX = 0.9; squashY = 1.12;
        if (now - (job.lastFlame || 0) > 65 && !reduceMotion) {
          job.lastFlame = now;
          const fl = document.createElement('i');
          fl.className = 'b-spark';
          fl.style.background = '#ff9a3d';
          fl.style.left = (x + (Math.random() - 0.5) * 10).toFixed(1) + 'px';
          fl.style.top = (y + 24).toFixed(1) + 'px';
          document.body.appendChild(fl);
          trackDom(fl, 'return');
          later(() => fl.remove(), 260, 'return');
        }
      } else {
        const q = (p - 0.88) / 0.12;
        x = job.tx; y = job.ty; leanDeg = 0;
        hopOffset = -Math.sin(q * Math.PI) * 14;
      }
    } else if (job.kind === 'backflip') {
      if (p < 0.22) {
        const q = p / 0.22;
        x = lerp(job.sx, job.tx, easeInOut(q));
        y = lerp(job.sy, job.ty, easeInOut(q));
        hopOffset = -Math.abs(Math.sin(q * Math.PI * 4)) * 8; // 小碎步助跑
        inner.style.transformOrigin = '50% 95%';
        squashX = 1.02; squashY = 0.98;
      } else if (p < 0.34) {
        const q = (p - 0.22) / 0.12;
        x = job.tx; y = job.ty;
        inner.style.transformOrigin = '50% 95%';
        squashX = 1 + q * 0.24; squashY = 1 - q * 0.26;
        hopOffset = 0;
      } else if (p < 0.86) {
        const q = (p - 0.34) / 0.52;
        x = job.tx; y = job.ty;
        squashX = 0.94; squashY = 1.08;
        inner.style.transformOrigin = '50% 52%';
        hopOffset = -Math.sin(q * Math.PI) * 120;
        rot = easeInOut(q) * 720; // 连翻两周
        spinDeg = 0;
      } else {
        const q = (p - 0.86) / 0.14;
        rot = 0; x = job.tx; y = job.ty;
        inner.style.transformOrigin = '50% 95%';
        hopOffset = -Math.sin(q * Math.PI) * 10;
        squashX = 1 + (1 - q) * 0.2; squashY = 1 - (1 - q) * 0.2;
      }
    } else if (job.kind === 'dash') {
      if (p < 0.2) {
        const q = p / 0.2;
        x = job.sx; y = job.sy;
        inner.style.opacity = '0.2';
        squashX = 1 + q * 0.2; squashY = 1 - q * 0.1;
        leanDeg = 14;
      } else if (p < 0.86) {
        const q = (p - 0.2) / 0.66;
        const e = 1 - Math.pow(1 - q, 3);
        x = lerp(job.sx, job.tx, e);
        y = lerp(job.sy, job.ty, e) - Math.sin(q * Math.PI) * 24;
        inner.style.opacity = '1';
        squashX = 1.28; squashY = 0.84;
        leanDeg = -12;
        facing = job.tx >= job.sx ? -1 : 1;
        if (now - job.lastGhost > 55 && !reduceMotion) {
          job.lastGhost = now;
          const g = document.createElement('div');
          g.className = 'b-ghost';
          g.style.left = (x - DOG_W / 2).toFixed(1) + 'px';
          g.style.top = (y - DOG_H / 2).toFixed(1) + 'px';
          g.style.transform = `scaleX(${facing})`;
          document.body.appendChild(g);
          trackDom(g, 'return');
          trackAnim(g.animate([{ opacity: 0.5 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }), 'return');
          later(() => g.remove(), 280, 'return');
        }
      } else {
        x = job.tx; y = job.ty;
        squashX = 1.2; squashY = 0.86;
        leanDeg = 0;
      }
    }

    if (p >= 1) finishReturnJob();
  }

  /* ---------------- 6. 破墙埋伏：边缘偷看 → 蓄力变大 → 破墙冲出 → 互动后缩回 ---------------- */
  function spawnWallDebris(cx, cy) {
    const ring = document.createElement('div');
    ring.className = 'b-wall-ring';
    ring.style.left = cx + 'px';
    ring.style.top = cy + 'px';
    document.body.appendChild(ring);
    trackDom(ring, 'wall');
    later(() => { ring.remove(); bucket('wall').doms.delete(ring); }, 700, 'wall');
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('i');
      s.className = 'b-debris';
      s.style.left = cx + 'px';
      s.style.top = cy + 'px';
      document.body.appendChild(s);
      trackDom(s, 'wall');
      const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
      const d = 70 + Math.random() * 90;
      const an = s.animate([
        { transform: 'translate(0px,0px) rotate(0deg)', opacity: 1 },
        { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) rotate(${Math.random() * 260}deg)`, opacity: 0 },
      ], { duration: 620, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
      trackAnim(an, 'wall');
      later(() => { s.remove(); bucket('wall').doms.delete(s); }, 680, 'wall');
    }
  }

  function startEdgePeek(side, autoTriggerSoon = true) {
    endEaster();
    clearAllTransient();
    clearGroup('fxGlobal');
    clearGroups(['vortex', 'zone', 'tab']);
    releaseCursorSteal(true);
    clearRoomAndTabMarks();
    activeVortexBox = null;
    restoreAllVortexBoxes();
    resetRetreatState();
    closeContextMenu();
    recallPill.hidden = true;
    stashChip.hidden = true;
    stashScarePhase = 0;
    stashedEdgeSide = side === 'left' ? 'left' : 'right';
    mode = 'edge_peek';
    wrap.dataset.mode = 'edge_peek';
    ensureVisible();
    wrap.classList.add('is-edge-peek');
    x = stashedEdgeSide === 'left' ? -2 : vw() + 2;
    y = clamp(my || vh() * 0.6, 120, vh() - 100);
    resetInnerVisuals();
    setPose('sit');
    setMood('normal');
    say('?', 1200);
    persistNow();
    if (autoTriggerSoon) {
      later(() => {
        if (mode === 'edge_peek' && stashScarePhase === 0) triggerWallBreak();
      }, 1900, 'wall');
    }
    wake();
  }

  function triggerWallBreak() {
    if (mode !== 'edge_peek' || stashScarePhase !== 0) return;
    clearGroup('wall');
    stashScarePhase = 1;
    wallChargeT0 = performance.now();
    wrap.classList.add('is-wall-charge');
    say('!', 700);
    wake();
    // 第一阶段：蓄力变大（rAF 驱动 baseScale 到 ~1.55）；430ms 后第二阶段破墙冲出
    later(() => {
      if (mode !== 'edge_peek' || stashScarePhase !== 1) return;
      stashScarePhase = 2;
      const startX = x;
      const startY = y;
      const tx = clamp(startX < vw() / 2 ? startX + 250 : startX - 250, 150, vw() - 150);
      const ty = clamp(startY - 40, 150, vh() - 130);
      spawnWallDebris(startX, startY);
      wrap.classList.remove('is-wall-charge', 'is-edge-peek');
      wrap.classList.add('is-wall-burst');
      mode = 'return_arc';
      wrap.dataset.mode = mode;
      setMood('happy', 2200);
      flight = {
        fromX: startX, fromY: startY, toX: tx, toY: ty,
        t0: performance.now(), dur: reduceMotion ? 150 : 360, arc: -120, spin: 0, wallScale: true,
        onDone: () => {
          mode = 'autonomous';
          wrap.dataset.mode = mode;
          setMood('happy', 2200);
          spawnSparkBurst(x, y - 20, '#c8ee58', 8);
          spawnHearts(dogHeadAnchor().cx + (Math.random() - 0.5) * 24, dogHeadAnchor().cy, 6, 50);
          say('!', 1000);
          scheduleNextBrain(2400);
          clearTimeout(hideTimer);
          hideTimer = setTimeout(() => {
            if (!hasInteractedRecently && stashScarePhase === 2 && !isLeavingPage) retreatToEdge();
          }, 9000);
        },
      };
      setPose('jump');
      scheduleNextBrain(2500);
      wake();
    }, 430, 'wall');
  }

  function retreatToEdge() {
    clearTimeout(hideTimer);
    hideTimer = 0;
    hasInteractedRecently = false;
    if (mode === 'edge_peek' && stashScarePhase === 0) return;
    clearGroup('wall');
    endEaster();
    clearAllTransient();
    releaseCursorSteal(true);
    stashScarePhase = 0;
    retreatingToEdge = true;
    wrap.classList.remove('is-wall-burst', 'is-wall-charge');
    wrap.classList.add('is-edge-peek');
    ensureVisible();
    const edgeX = stashedEdgeSide === 'left' ? -24 : vw() + 24;
    const edgeY = clamp(y, 120, vh() - 90);
    say('♪', 800);
    startArcTo(edgeX, edgeY, 560, -80, () => {
      retreatingToEdge = false;
      startEdgePeek(stashedEdgeSide, false);
    });
    wake();
  }

  function dropPath(path) {
    endEaster();
    clearAllTransient();
    clearGroup('fxGlobal');
    releaseCursorSteal(true);
    clearRoomAndTabMarks();
    restoreAllVortexBoxes();
    activeVortexBox = null;
    resetRetreatState();
    closeContextMenu();
    const absPath = new URL(path, location.origin).pathname;
    explicitStashTarget = absPath;
    wrap.dataset.stashTargetPath = absPath;
    mode = 'stashed_remote';
    wrap.dataset.mode = 'stashed_remote';
    stashScarePhase = 0;
    wrap.classList.add('is-away');
    wrap.classList.remove('is-edge-peek');
    wrap.style.opacity = '0';
    shadow.style.opacity = '0';
    followAcross = false;
    writeState({
      v: 5,
      path: absPath,
      stashedPath: absPath,
      explicitStash: absPath,
      xRatio: 0.85,
      yRatio: 0.7,
      ts: Date.now(),
      hasInteracted: true,
      followAcross: false,
      modeTag: 'edge_peek',
      disabled: false,
    });
    refreshStashChip();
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

  function clearRoomAndTabMarks() {
    root.querySelectorAll('.is-buddy-inside').forEach((el) => {
      el.classList.remove('is-buddy-inside');
      const badge = el.querySelector('[data-buddy-inside-badge]');
      if (badge) badge.hidden = true;
    });
    roomId = null;
    zoneDropAt = 0;
    zoneWasOutside = false;
    tabDropKey = null;
  }


  /* ---------------- 7. 文字漩涡：受管阶段机（随时可取消，绝不把已召回的小狗再藏起来） ---------------- */
  let vortexSeq = 0;

  function cancelWrapWAAPI() {
    wrap.getAnimations().forEach((a) => { try { a.cancel(); } catch { /* ignore */ } });
    inner.getAnimations().forEach((a) => { try { a.cancel(); } catch { /* ignore */ } });
  }

  function restoreVortexChars(box, animateIn = false) {
    if (!box) return;
    box.querySelectorAll('.bc-char').forEach((c) => {
      if (c._buddyAnim && typeof c._buddyAnim.cancel === 'function') { try { c._buddyAnim.cancel(); } catch { /* ignore */ } }
      c._buddyAnim = null;
      c.style.transform = '';
      c.style.opacity = '';
      delete c.dataset.broken;
      c._buddyEndTf = '';
      if (animateIn) {
        c.animate([
          { transform: 'scale(0.6) rotate(8deg)', opacity: 0.4 },
          { transform: 'scale(1) rotate(0deg)', opacity: 1 },
        ], { duration: reduceMotion ? 80 : 260, easing: 'ease-out' });
      }
    });
  }

  function restoreAllVortexBoxes() {
    root.querySelectorAll('[data-buddy-vortex]').forEach((box) => {
      const wasBusy = box.dataset.vortexBusy === '1' || box.classList.contains('is-vortex-spinning');
      box.classList.remove('is-vortex-spinning', 'is-vortex-filled', 'is-vortex-armed');
      box.dataset.vortexBusy = '0';
      box.removeAttribute('data-vortex-has-buddy');
      restoreVortexChars(box, false);
      if (wasBusy) box.dispatchEvent(new CustomEvent('buddy-vortex-released', { bubbles: true }));
    });
  }

  function detachFromVortex(restoreChars = true) {
    vortexSeq++;
    clearGroup('vortex');
    clearGroup('vortexChars');
    cancelWrapWAAPI();
    const box = activeVortexBox;
    activeVortexBox = null;
    if (box) {
      box.classList.remove('is-vortex-spinning', 'is-vortex-filled', 'is-vortex-armed');
      box.dataset.vortexBusy = '0';
      box.removeAttribute('data-vortex-has-buddy');
      if (restoreChars) restoreVortexChars(box, false);
      box.dispatchEvent(new CustomEvent('buddy-vortex-released', { bubbles: true }));
    }
    // 兜底清掉页面上残留的「含小狗」但已不属于 activeVortexBox 的框
    root.querySelectorAll('[data-buddy-vortex][data-vortex-has-buddy="1"]').forEach((b) => {
      if (b !== box) {
        b.removeAttribute('data-vortex-has-buddy');
        b.classList.remove('is-vortex-filled');
        b.dataset.vortexBusy = '0';
        restoreVortexChars(b, false);
      }
    });
  }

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
    if (!box || box.dataset.vortexBusy === '1' || box.getAttribute('data-vortex-has-buddy') === '1') return false;
    endEaster();
    clearAllTransient();
    clearGroup('fxGlobal');
    releaseCursorSteal(true);
    clearRoomAndTabMarks();
    clearDropHighlights();
    closeContextMenu();
    // 若之前在另一个漩涡里，干净脱离（不触发跳转）
    if (activeVortexBox && activeVortexBox !== box) detachFromVortex(true);
    else clearGroup('vortex');
    clearGroup('vortexChars');
    const seq = ++vortexSeq;
    cancelWrapWAAPI();
    resetRetreatState();

    // 若该框此前处于被击溃状态，先立即恢复干净原文，避免两套字符状态叠加
    if (box._restoreTimer || box.dataset.buddyPrepared === '1') hardResetBreakableNow(box);

    const chars = Array.from(prepareBreakable(box));
    const rect = box.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    box.classList.remove('is-vortex-armed', 'is-vortex-filled');
    box.removeAttribute('data-vortex-has-buddy');
    box.classList.add('is-vortex-spinning');
    box.dataset.vortexBusy = '1';
    mode = 'in_vortex';
    wrap.dataset.mode = 'in_vortex';
    activeVortexBox = box;
    wanderTarget = null;
    flight = null;
    flyState = null;
    returnJob = null;
    setPose('sit');
    setMood('normal');
    say('!', 800);

    // 1) 字符旋转收拢成漩涡（310ms），小狗旋入中心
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
      ], { duration: reduceMotion ? 90 : 310, easing: 'cubic-bezier(0.4, 0, 0.7, 1)', fill: 'forwards' });
    });

    const inAnim = wrap.animate([
      { transform: `translate3d(${(x - DOG_W / 2).toFixed(1)}px, ${(y - DOG_H / 2).toFixed(1)}px, 0) scale(1) rotate(0deg)`, opacity: 1 },
      { transform: `translate3d(${(cx - DOG_W / 2).toFixed(1)}px, ${(cy - DOG_H / 2).toFixed(1)}px, 0) scale(0.1) rotate(720deg)`, opacity: 0 },
    ], { duration: reduceMotion ? 90 : 330, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'forwards' });
    trackAnim(inAnim, 'vortex');
    x = cx; y = cy;

    // 2) 吸入完成后：小狗隐藏休眠，字符旋开恢复（所有定时器受 vortex 组管理，召回/拖拽立即取消）
    later(() => {
      if (seq !== vortexSeq || mode !== 'in_vortex' || activeVortexBox !== box) return;
      wrap.style.opacity = '0';
      wrap.classList.add('is-away');
      inner.style.opacity = '1';
      inner.style.transform = '';
      shadow.style.opacity = '0';
      restoreVortexChars(box, false);
      if (chars.length) {
        chars.forEach((c) => {
          const a = c.animate([
            { transform: 'rotate(-300deg) scale(0.12)', opacity: 0.2 },
            { transform: 'rotate(0deg) scale(1.06)', opacity: 1, offset: 0.8 },
            { transform: 'rotate(0deg) scale(1)', opacity: 1 },
          ], { duration: reduceMotion ? 80 : 330, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
          const clearC = () => {
            if (seq !== vortexSeq) return;
            try { a.cancel(); } catch { /* ignore */ }
            c.style.transform = '';
            c.style.opacity = '';
            if (c._buddyAnim === a) c._buddyAnim = null;
          };
          c._buddyAnim = a;
          try { a.addEventListener('finish', clearC, { once: true }); } catch { /* ignore */ }
          later(clearC, 380, 'vortexChars');
        });
      }
      later(() => {
        if (seq !== vortexSeq || mode !== 'in_vortex' || activeVortexBox !== box) return;
        clearGroup('vortexChars');
        box.querySelectorAll('.bc-char').forEach((c) => {
          if (c._buddyAnim && typeof c._buddyAnim.cancel === 'function') c._buddyAnim.cancel();
          c._buddyAnim = null;
          c.style.transform = '';
          c.style.opacity = '';
        });
        box.classList.remove('is-vortex-spinning');
        box.classList.add('is-vortex-filled');
        box.dataset.vortexBusy = '0';
        box.setAttribute('data-vortex-has-buddy', '1');
        box.dispatchEvent(new CustomEvent('buddy-vortex-absorbed', { bubbles: true }));
      }, reduceMotion ? 100 : 360, 'vortex');
    }, reduceMotion ? 100 : 330, 'vortex');
    return true;
  }

  function releaseFromVortex(box, navigateUrl) {
    const targetBox = box || activeVortexBox;
    detachFromVortex(true);
    if (targetBox) restoreVortexChars(targetBox, true);

    const r = targetBox ? targetBox.getBoundingClientRect() : { left: vw() * 0.5, top: vh() * 0.5, width: 120, height: 80 };
    const cx = clamp(r.left + Math.min(r.width * 0.5, 160), 70, vw() - 70);
    const cy = clamp(r.top + r.height / 2, 90, vh() - 80);
    x = cx; y = cy;
    resetInnerVisuals();
    ensureVisible();
    setMood('happy', 1500);
    spawnSparkBurst(cx, cy - 20, '#c8ee58', 8);
    markInteracted();

    if (navigateUrl && !navigateUrl.startsWith('#')) {
      // 带跳转的漩涡：写入跨页跟随状态并跳转；若页面未真正离开（如被拦截），小狗依然在原地正常运行
      followAcross = true;
      crossFollowWanted = true;
      explicitStashTarget = null;
      const lx = x, ly = y;
      writeState({
        v: 5,
        path: location.pathname,
        xRatio: clamp(lx / vw(), 0.05, 0.95),
        yRatio: clamp(ly / vh(), 0.08, 0.92),
        ts: Date.now(),
        stashedPath: null,
        explicitStash: null,
        modeTag: 'follow',
        followAcross: true,
        hasInteracted: true,
        disabled: false,
      });
      leaveStorageLockUntil = performance.now() + 300;
      // 继续播放出来动画（防跳转被拦时干等）
      startReturnAnimation('spring', { tx: clamp(cx + (cx < vw() / 2 ? 110 : -110), 90, vw() - 90), ty: clamp(cy + 20, 110, vh() - 90) });
      location.href = new URL(navigateUrl, location.href).href;
      return true;
    }

    // 不跳转：从文字框位置弹跳着跑出来
    const k = pickContextualReturn('vortex');
    startReturnAnimation(k === 'arc' ? 'spring' : k, { tx: clamp(cx + (cx < vw() / 2 ? 110 : -110), 90, vw() - 90), ty: clamp(cy + 20, 110, vh() - 90) });
    persistNow();
    return true;
  }

  // 全局点击委托：点击吸着小猫的文本框把它叫出来
  document.addEventListener('click', (e) => {
    const box = e.target instanceof Element ? e.target.closest('[data-buddy-vortex]') : null;
    if (!box) return;
    if (box.getAttribute('data-vortex-has-buddy') === '1' || activeVortexBox === box) {
      const hrefStr = box.getAttribute('data-vortex-href')
        || (box.matches('a[href]') ? box.getAttribute('href') : (box.querySelector('a[href]')?.getAttribute('href') || ''));
      e.preventDefault();
      e.stopPropagation();
      releaseFromVortex(box, hrefStr);
    }
  }, true);

  /* ---------------- 8. 文字击溃/打乱 + 3.5s 自动复原（序号令牌 + 硬复位防竞态） ---------------- */
  function prepareBreakable(el) {
    if (el._origHTML === undefined) el._origHTML = el.innerHTML;
    if (el.dataset.buddyPrepared === '1' && el._charSpans && el._charSpans.length && el._charSpans[0].isConnected) {
      return el._charSpans;
    }
    // 拆字前若残留旧的进度条先去掉，保证 _charSpans 只含文字
    el.querySelectorAll(':scope > .b-recover-bar').forEach((b) => b.remove());
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (n.parentElement && n.parentElement.closest('script, style, .b-recover-bar')) continue;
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

  function hardResetBreakableNow(el) {
    el._restoreSeq = (el._restoreSeq || 0) + 1;
    if (el._restoreTimer) { clearTimeout(el._restoreTimer); el._restoreTimer = 0; }
    if (el._restoreFinishTimer) { clearTimeout(el._restoreFinishTimer); el._restoreFinishTimer = 0; }
    (el._charSpans || Array.from(el.querySelectorAll('.bc-char'))).forEach((c) => {
      if (c._buddyAnim && typeof c._buddyAnim.cancel === 'function') { try { c._buddyAnim.cancel(); } catch { /* ignore */ } }
      c._buddyAnim = null;
      c._buddyEndTf = '';
    });
    if (el._origHTML !== undefined) el.innerHTML = el._origHTML;
    delete el.dataset.buddyPrepared;
    el._charSpans = null;
  }
  // 挂到原型式访问：给每个拆字元素绑定快捷引用

  function isVortexProtected(el) {
    if (!el) return false;
    return el === activeVortexBox || el.dataset.vortexBusy === '1' || el.getAttribute('data-vortex-has-buddy') === '1' || el.classList.contains('is-vortex-spinning');
  }

  function ensureRecoveryBar(el) {
    if (isVortexProtected(el) || el.hasAttribute('data-buddy-vortex')) return null;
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
    if (el._restoreTimer) clearTimeout(el._restoreTimer);
    const seq = el._restoreSeq || 0;
    const bar = ensureRecoveryBar(el);
    if (bar) {
      bar.classList.remove('is-running');
      void bar.offsetWidth;
      bar.classList.add('is-running');
      const innerBar = bar.querySelector('i');
      if (innerBar) innerBar.style.animationDuration = `${delayMs}ms`;
    }
    el._restoreTimer = setTimeout(() => {
      el._restoreTimer = 0;
      if ((el._restoreSeq || 0) !== seq) return;
      restoreElement(el, true);
    }, delayMs);
  }

  function restoreElement(el, announce) {
    if (isVortexProtected(el)) return; // 漩涡框交给漩涡自己的状态机管，绝不互相打架
    const seq = (el._restoreSeq || 0) + 1;
    el._restoreSeq = seq;
    if (el._restoreTimer) { clearTimeout(el._restoreTimer); el._restoreTimer = 0; }
    if (el._restoreFinishTimer) { clearTimeout(el._restoreFinishTimer); el._restoreFinishTimer = 0; }
    if (el._origHTML === undefined) return;

    const chars = Array.from(el.querySelectorAll('.bc-char'));
    let hadBroken = false;
    chars.forEach((c) => {
      if (c._buddyAnim && typeof c._buddyAnim.cancel === 'function') { try { c._buddyAnim.cancel(); } catch { /* ignore */ } }
      c._buddyAnim = null;
      c.style.position = '';
      c.style.zIndex = '';
      delete c.dataset.broken;
      if (c._buddyEndTf && !reduceMotion && c.isConnected) {
        hadBroken = true;
        const tf = c._buddyEndTf;
        c._buddyEndTf = '';
        const an = c.animate(
          [{ transform: tf, opacity: 0.6 }, { transform: 'translate3d(0px, 0px, 0px) rotate(0deg)', opacity: 1 }],
          { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
        if (an) { an.onfinish = () => { try { an.cancel(); } catch { /* ignore */ } c.style.transform = ''; }; }
      }
    });
    const finish = () => {
      if ((el._restoreSeq || 0) !== seq) return; // 序号过期 = 期间又有新动作，不覆盖
      el._restoreFinishTimer = 0;
      hardResetBreakableNow(el);
    };
    if (hadBroken && !reduceMotion) el._restoreFinishTimer = setTimeout(finish, 430);
    else finish();
    if (announce) say('♪', 900);
  }

  function getVisibleBreakables() {
    return Array.from(root.querySelectorAll('[data-buddy-breakable]')).filter((el) => {
      if (el.closest('[hidden]')) return false;
      if (isVortexProtected(el)) return false;
      const r = el.getBoundingClientRect();
      return r.bottom > 40 && r.top < vh() - 20 && r.width > 10;
    });
  }

  function smashLine(el, impactX, impactY, opts = {}) {
    if (!el || isVortexProtected(el)) return false;
    // 若正处于上一次复原飞回的 430ms 窗口内，先立即复位干净 DOM 再重新拆字，杜绝竞态
    if (el._restoreFinishTimer) hardResetBreakableNow(el);
    const chars = Array.from(prepareBreakable(el));
    if (!chars.length) return false;
    if (isVortexProtected(el)) return false;

    const candidates = chars
      .map((c) => {
        const r = c.getBoundingClientRect();
        return { c, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      })
      .filter((it) => opts.all || Math.hypot(it.cx - impactX, it.cy - impactY) < 250);
    candidates.sort((a, b) => Math.hypot(a.cx - impactX, a.cy - impactY) - Math.hypot(b.cx - impactX, b.cy - impactY));
    const chosen = candidates.slice(0, 72);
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
    say('!', 900);
    scheduleAutoRestore(el, 3500);
    return chosen.length;
  }

  function smashRandomVisibleLine(preferNearDog = false) {
    const lines = getVisibleBreakables();
    if (!lines.length) return false;
    let line = lines[Math.floor(Math.random() * lines.length)];
    if (preferNearDog) {
      lines.sort((a, b) => {
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return Math.hypot(ra.left - x, ra.top - y) - Math.hypot(rb.left - x, rb.top - y);
      });
      line = lines[0];
    }
    const r = line.getBoundingClientRect();
    // 若完全在视口外才滚动，避免正常可见时 smooth scroll 把目标滚跑
    if (r.top < 60 || r.bottom > vh() - 30) line.scrollIntoView({ block: 'center', behavior: 'auto' });
    const r2 = line.getBoundingClientRect();
    const ix = r2.left + Math.min(r2.width * 0.5, 150);
    const iy = r2.top + Math.min(r2.height / 2, 30);
    const distance = Math.hypot(ix - x, iy - y);
    if (distance > 160) {
      // 小狗真的冲刺过去撞散（更快的冲线动画，保证 1.4s 内已飞出文字）
      startArcTo(ix, iy - 6, 260, -50, () => {
        smashLine(line, ix, iy);
        enterAutonomous(1800);
      });
    } else {
      startArcTo(ix, iy - 6, 220, -40, () => {
        smashLine(line, ix, iy);
        enterAutonomous(1800);
      });
    }
    return true;
  }

  function scrambleLine(line) {
    if (!line || isVortexProtected(line)) return false;
    if (line._restoreFinishTimer) hardResetBreakableNow(line);
    const chars = Array.from(prepareBreakable(line));
    if (chars.length < 4) return false;
    const pool = chars.map((c) => c.textContent || '');
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    chars.forEach((c, i) => {
      if (c._buddyAnim) { try { c._buddyAnim.cancel(); } catch { /* ignore */ } c._buddyAnim = null; }
      c.style.transform = '';
      c._buddyEndTf = '';
      delete c.dataset.broken;
      c.textContent = pool[i];
      c.animate([{ transform: 'scale(0.75)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    });
    say('?', 1000);
    scheduleAutoRestore(line, 3500);
    return true;
  }

  function scrambleRandomVisibleLine() {
    const lines = getVisibleBreakables();
    if (!lines.length) return false;
    const line = lines[Math.floor(Math.random() * lines.length)];
    const r = line.getBoundingClientRect();
    if (r.top < 60 || r.bottom > vh() - 30) line.scrollIntoView({ block: 'center', behavior: 'auto' });
    return scrambleLine(line);
  }

  function restoreAllText(silent = false) {
    root.querySelectorAll('[data-buddy-breakable], [data-buddy-vortex]').forEach((el) => {
      if (isVortexProtected(el)) return; // 正在漩涡吸入或装着小猫的框不动
      if (el.dataset.buddyPrepared === '1' || el._restoreTimer || el._restoreFinishTimer) restoreElement(el, false);
    });
    if (!silent) say('♪', 900);
  }

  // 用户主动点击藏有小狗的卡片 → 小狗出来（按钮 enterZone 会阻止冒泡走自己的逻辑）
  document.addEventListener('click', (e) => {
    if (mode !== 'in_room' || !roomId) return;
    if (!(e.target instanceof Element)) return;
    if (e.target.closest('[data-buddy-zone-enter]')) return; // enterZone 按钮自己处理
    const card = e.target.closest('[data-buddy-dropzone]');
    if (card && card.getAttribute('data-buddy-dropzone') === roomId) {
      e.preventDefault();
      enterZone(roomId);
    }
  }, true);

  // 直接单击试验区文字也能撞散（不影响链接/按钮/弹窗按钮点击）
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    const line = e.target.closest('[data-buddy-breakable]');
    if (!line || !root.contains(line)) return;
    if (e.target.closest('a, button, [data-pdf-open], [data-no-buddy-smash]')) return;
    if (isVortexProtected(line) || mode === 'disabled' || mode === 'in_vortex') return;
    const r = line.getBoundingClientRect();
    const px = e.clientX || r.left + 80;
    const py = e.clientY || r.top + 16;
    // 让小狗跳向点击处附近再撞散（直接撞，立即有字符飞散反馈）
    smashLine(line, px, py);
    spawnSparkBurst(px, py, '#c8ee58', 8);
  }, true);

  /* ---------------- 9. 房间躲藏（dropZone / enterZone）与页签躲藏（dropTab） ---------------- */
  function findZoneAtPoint(px, py) {
    const els = document.elementsFromPoint(px, py);
    for (const el of els) {
      if (el.closest('.buddy-dog, .buddy-context-menu')) continue;
      const card = el.closest('[data-buddy-dropzone]');
      if (card) return card;
    }
    return null;
  }

  function dropZone(zoneId, immediate = false) {
    const card = root.querySelector(`[data-buddy-dropzone="${CSS.escape(String(zoneId))}"]`);
    if (!card) return false;
    endEaster();
    clearAllTransient();
    clearGroup('fxGlobal');
    releaseCursorSteal(true);
    if (activeVortexBox) detachFromVortex(true);
    else restoreAllVortexBoxes();
    clearRoomAndTabMarks();
    clearDropHighlights();
    closeContextMenu();
    recallPill.hidden = true;
    ensureVisible();

    const r = card.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + Math.min(r.height * 0.42, 95);
    const enterRoom = () => {
      mode = 'in_room';
      wrap.dataset.mode = 'in_room';
      roomId = zoneId;
      x = cx; y = cy;
      wrap.style.opacity = '0';
      wrap.classList.add('is-away');
      shadow.style.opacity = '0';
      card.classList.add('is-buddy-inside');
      const badge = card.querySelector('[data-buddy-inside-badge]');
      if (badge) badge.hidden = false;
      zoneDropAt = performance.now();
      zoneWasOutside = false;
      spawnSparkBurst(cx, cy, '#c8ee58', 6);
      say('!', 900);
      schedulePersist();
      wake();
    };
    if (immediate || reduceMotion) {
      x = cx; y = cy;
      enterRoom();
    } else {
      startArcTo(cx, cy, 380, -65, enterRoom);
    }
    return true;
  }

  function enterZone(zoneId) {
    const targetId = zoneId || roomId;
    const card = targetId ? root.querySelector(`[data-buddy-dropzone="${CSS.escape(String(targetId))}"]`) : null;
    if (mode !== 'in_room' && roomId !== targetId && !(card && card.classList.contains('is-buddy-inside'))) {
      // 不在房间里点「进房间看看」：小狗跑过来跳进卡片玩一下
      if (card) {
        const rr = card.getBoundingClientRect();
        startReturnAnimation('arc', { tx: rr.left + rr.width / 2, ty: rr.top + rr.height * 0.45 });
      }
      return false;
    }
    clearGroup('return');
    clearRoomAndTabMarks();
    const r = card ? card.getBoundingClientRect() : { left: vw() * 0.5 - 100, top: vh() * 0.5, width: 200, height: 120 };
    const sx = r.left + r.width / 2;
    const sy = r.top + Math.min(r.height * 0.45, 110);
    x = sx; y = sy;
    ensureVisible();
    const kind = pickContextualReturn('room');
    const tx = clamp(sx + (sx > vw() / 2 ? -90 : 90), 90, vw() - 90);
    const ty = clamp(sy + 36, 120, vh() - 90);
    if (kind === 'box') {
      // 快递箱就在房间卡片里弹起再拆箱蹦出
      startReturnAnimation('box', { tx, ty, boxX: sx, boxY: sy });
      if (returnJob) returnJob.boxFromRoom = true;
    } else {
      startReturnAnimation(kind, { tx, ty });
    }
    markInteracted();
    wake();
    return true;
  }

  function checkRoomHover(now) {
    if (mode !== 'in_room' || !roomId) return;
    const card = root.querySelector(`[data-buddy-dropzone="${CSS.escape(String(roomId))}"]`);
    if (!card) return;
    // 严格生命周期：藏进房间后一直安静躲着。
    // 只有用户「主动点卡片」或「点进房间看看按钮」才会出来；鼠标移过去、等多久都绝不擅自出来！
    return;
  }

  function dropTab(tabKey) {
    const key = String(tabKey || '');
    const btn = document.querySelector(`[data-lab-tab="${CSS.escape(key)}"]`);
    if (!btn) return false;
    endEaster();
    clearAllTransient();
    releaseCursorSteal(true);
    if (activeVortexBox) detachFromVortex(true);
    clearRoomAndTabMarks();
    clearDropHighlights();
    recallPill.hidden = true;
    ensureVisible();
    document.querySelectorAll('.is-buddy-stashed-tab').forEach((el) => el.classList.remove('is-buddy-stashed-tab'));

    const r = btn.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;
    startArcTo(tx, ty, 400, -70, () => {
      if (mode === 'disabled' || mode === 'in_vortex') return;
      mode = 'stashed_tab';
      wrap.dataset.mode = 'stashed_tab';
      tabDropKey = key;
      x = tx; y = ty;
      wrap.style.opacity = '0';
      wrap.classList.add('is-away');
      shadow.style.opacity = '0';
      btn.classList.add('is-buddy-stashed-tab');
      say('?', 900);
      scheduleNextBrain(999999);
    });
    return true;
  }

  function popFromTab() {
    if (mode !== 'stashed_tab') return;
    const key = tabDropKey;
    document.querySelectorAll('.is-buddy-stashed-tab').forEach((el) => el.classList.remove('is-buddy-stashed-tab'));
    tabDropKey = null;
    const btn = key ? document.querySelector(`[data-lab-tab="${CSS.escape(key)}"]`) : null;
    const r = btn ? btn.getBoundingClientRect() : null;
    if (r && r.width) { x = r.left + r.width / 2; y = r.top + r.height / 2; }
    ensureVisible();
    startReturnAnimation('parachute', {
      tx: clamp(x + 60, 110, vw() - 110),
      ty: clamp(Math.max(y + 180, vh() * 0.5), 180, vh() - 110),
    });
    markInteracted();
  }

  /* ---------------- 10. 叼光标（单一真源广播；鼠标一动/一按立即归还） ---------------- */
  function tryStartCursorSteal(now) {
    if (now < nextStealAt || mode !== 'autonomous' || activeVortexBox || stealState || easter || introJob) return;
    if (boxTargetRect && now - lastMouseMoveAt < 4500) { nextStealAt = Math.max(nextStealAt, now + 3500); return; }
    if (isDialogOpen()) return;
    if (now - lastMouseMoveAt < 1600) { nextStealAt = now + 2500; return; }
    nextStealAt = now + 19000 + Math.random() * 7000;
    stealState = { phase: 'approach', originX: mx, originY: my, until: now + 1800 };
    startHopMove(mx - 20, my + 22, 'walk');
    say('!', 900);
  }

  function releaseCursorSteal(immediate = true) {
    if (!stealState && !document.documentElement.classList.contains('buddy-carrying-cursor')) return;
    stealState = null;
    elCarryDot.style.display = 'none';
    document.documentElement.classList.remove('buddy-carrying-cursor');
    window.dispatchEvent(new CustomEvent('buddy-cursor-release'));
    if (mode === 'autonomous') {
      scheduleNextBrain(1400);
      if (!immediate) setMood('happy', 800);
    }
    render(performance.now());
    wake();
  }

  function stepSteal(dt, now) {
    const s = stealState;
    if (!s) return;
    if (s.phase === 'approach') {
      const dx = (mx - 16) - x;
      const dy = (my + 20) - y;
      x += dx * Math.min(1, dt * 8);
      y += dy * Math.min(1, dt * 8);
      hopOffset = -Math.abs(Math.sin(now * 0.022)) * 10;
      facing = dx > 0 ? -1 : 1;
      setPose('walk');
      if (Math.hypot(mx - 16 - x, my + 20 - y) < 22) {
        s.phase = 'carry';
        s.lastMx = mx; s.lastMy = my;
        s.until = now + 2400;
        setPose('walk');
        setMood('steal');
        elCarryDot.style.display = '';
        document.documentElement.classList.add('buddy-carrying-cursor');
        window.dispatchEvent(new CustomEvent('buddy-cursor-steal'));
        window.dispatchEvent(new CustomEvent('buddy-cursor-move', { detail: { x: x + 8, y: y - 2 } }));
      }
    } else if (s.phase === 'carry') {
      const targetX = clamp(s.originX + (s.originX < vw() / 2 ? 105 : -105), 70, vw() - 70);
      const targetY = clamp(s.originY - 40, 80, vh() - 80);
      x += (targetX - x) * Math.min(1, dt * 2.6);
      y += (targetY - y) * Math.min(1, dt * 2.6);
      hopOffset = -Math.abs(Math.sin(now * 0.025)) * 12;
      facing = (targetX - x) > 0 ? -1 : 1;
      window.dispatchEvent(new CustomEvent('buddy-cursor-move', { detail: { x: x + 8, y: y - 2 } }));
      if (now > s.until || Math.hypot(x - targetX, y - targetY) < 12) {
        releaseCursorSteal(false);
      }
    }
  }

  function chaseCursorNow() {
    markInteracted();
    endEaster();
    releaseCursorSteal(true);
    ensureVisible();
    if (mode !== 'autonomous') enterAutonomous();
    nextStealAt = performance.now() - 10; // 立即触发一次叼光标尝试（若鼠标正动则自动顺延并跑向鼠标）
    startHopMove(clamp(mx - 10, 60, vw() - 60), clamp(my + 18, 90, vh() - 70), 'walk');
    wake();
  }

  function isDialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function computeBoxTarget() {
    boxTargetRect = null;
    if (mode !== 'autonomous') return;
    if (mx < 2 || my < 2 || mx > vw() - 2 || my > vh() - 2) return;
    const under = document.elementFromPoint(mx, my);
    if (!(under instanceof Element) || under.closest('.buddy-dog, .buddy-context-menu')) return;
    const box = under.closest('a.btn, button.btn, .hp-vcard, .hp-pcard, [data-buddy-perch]');
    if (!box || box.closest('[hidden]')) return;
    const r = box.getBoundingClientRect();
    if (r.width >= 12 && r.height >= 12 && r.bottom > 0 && r.top < vh()) boxTargetRect = r;
  }


  /* ---------------- 11. 十二种猎奇互动彩蛋（点播完整播完；鼠标动不随意打断，拖拽立即让位） ---------------- */
  const EASTER_IDS = [
    'tailSpin', 'bellyRub', 'sunglasses', 'magnifier', 'boxStealth', 'peekaboo',
    'yawnSleep', 'laserChase', 'trampoline', 'heartFountain', 'spinJump', 'sneeze',
  ];

  function resetEasterInner() {
    inner.style.transformOrigin = '';
    elShades.style.display = 'none';
    elPaws.style.display = 'none';
    elPaws.style.transform = '';
    elPaws.style.opacity = '';
    elYawnMouth.style.display = 'none';
    elBellyPatch.style.display = 'none';
    wrap.classList.remove('is-belly-up', 'is-ball-curled', 'easter-belly');
    setLegsReset();
  }

  function triggerEasterEgg(id, fromAuto = false) {
    if (mode === 'disabled' || isLeavingPage) return false;
    if (!EASTER_IDS.includes(id)) {
      // 未指定 id → 随机选一个与上次不同的
      const pool = EASTER_IDS.filter((k) => k !== lastEasterId);
      id = pool[Math.floor(Math.random() * pool.length)];
    }
    // 若小狗躲在漩涡 / 房间 / 页签 / 远处埋伏里，先安全请回当前位置再表演
    if (activeVortexBox || mode === 'in_vortex') {
      detachFromVortex(true);
    }
    if (mode === 'in_room' || mode === 'stashed_tab' || mode === 'stashed_remote') {
      clearRoomAndTabMarks();
      clearDropHighlights();
      const tx = clamp(mx + 110, 100, vw() - 100);
      const ty = clamp(my + 40, 120, vh() - 100);
      x = tx; y = ty;
      ensureVisible();
    }
    if (mode === 'edge_peek') {
      startArcTo(clamp(x < vw() / 2 ? x + 180 : x - 180, 90, vw() - 90), clamp(y, 120, vh() - 100), 360, -70, null);
    }

    endEaster();
    clearGroups(['return', 'squash', 'wall', 'smashFx']);
    releaseCursorSteal(true);
    clearGroup('fxGlobal');
    wanderTarget = null;
    boxTargetRect = null;
    flight = null;
    flyState = null;
    returnJob = null;
    resetRetreatState();
    stashScarePhase = 0;
    closeContextMenu();
    recallPill.hidden = true;
    ensureVisible();
    wrap.classList.remove('is-edge-peek', 'is-wall-burst', 'is-wall-charge');
    mode = 'autonomous';
    wrap.dataset.mode = mode;
    scheduleNextBrain(999999);
    resetInnerVisuals();
    setMood('normal');
    markInteracted();

    lastEasterId = id;
    lastAutoEasterAt = performance.now();
    const now = performance.now();
    easter = { id, t0: now, dur: 3000, step: null, flags: {} };
    wrap.classList.add('easter-active');
    const F = easter.flags;

    switch (id) {
      case 'tailSpin': {
        easter.dur = 2600;
        setPose('sit');
        say('?', 800);
        inner.style.transformOrigin = '50% 52%';
        easter.step = (p, dt, n) => {
          if (p < 0.62) {
            inner.style.transformOrigin = '50% 52%';
            const q = p / 0.62;
            rot = easeInOut(q) * 360 * 3; // 绕身体中心原地追尾巴转三圈
            hopOffset = -Math.abs(Math.sin(n * 0.03)) * 6;
            squashX = 0.94; squashY = 1.05;
            setMood('normal');
          } else {
            if (!F.dizzy) {
              F.dizzy = true;
              rot = 0;
              resetEasterInner();
              setMood('dizzy', 0);
              setPose('sleep');
              say('~', 1200);
              easter.orbit = propOnDog(PROP_SVG.star, 'left:22px;top:-36px;', 'easter');
            }
            rot = Math.sin(n * 0.012) * 12;
            if (easter.orbit) {
              const a = n * 0.008;
              easter.orbit.style.transform = `translate(${(Math.cos(a) * 26).toFixed(1)}px, ${(Math.sin(a) * 6).toFixed(1)}px) rotate(${(a * 60).toFixed(0)}deg)`;
            }
          }
        };
        break;
      }

      case 'bellyRub': {
        easter.dur = 4200;
        F.rubs = 0;
        wrap.dataset.bellyRubbed = '0';
        inner.style.transformOrigin = '50% 50%';
        // 摸肚皮即时反馈（悬停轻抚或点击肚皮都有效，且不会被当成拖拽打断）
        const doBellyRub = () => {
          const nowMs = performance.now();
          if (nowMs - (F.lastRubBurst || 0) < 170) return false;
          F.lastRubBurst = nowMs;
          F.rubs = (F.rubs || 0) + 1;
          wrap.dataset.bellyRubbed = String(F.rubs);
          const hd = dogHeadAnchor();
          spawnHearts(hd.cx, hd.cy, 6, 58);
          say('♥', 900, true);
          setMood('heart', 700);
          return true;
        };
        easter.rubBelly = doBellyRub;
        easter.step = (p, dt, n) => {
          if (p < 0.2) {
            // 原地打滚翻到仰面朝天（脚朝天）
            const q = easeInOut(p / 0.2);
            inner.style.transformOrigin = '50% 50%';
            rot = -q * 172;
            hopOffset = -Math.sin(q * Math.PI) * 10;
            if (q > 0.5 && !F.onBack) {
              F.onBack = true;
              wrap.classList.add('easter-belly');
              elBellyPatch.style.display = '';
              setPose('sit');
              setMood('heart');
              say('♥ 摸我', 1500);
            }
          } else {
            const touching = Math.hypot(mx - x, my - y) < 106;
            F.touching = touching;
            if (touching) doBellyRub();
            rot = -172 + Math.sin(n * (touching ? 0.02 : 0.01)) * (touching ? 9 : 4);
            hopOffset = Math.sin(n * 0.016) * (touching ? 5 : 2.5);
            squashX = touching ? 1.1 : 1.04;
            squashY = touching ? 0.96 : 1.04;
            const wave = Math.floor((p - 0.2) * 8);
            if (wave !== F.lastWave && wave >= 0) {
              F.lastWave = wave;
              const hd = dogHeadAnchor();
              spawnHearts(hd.cx, hd.cy, touching ? 5 : 2, touching ? 48 : 32);
            }
          }
        };
        easter.cleanup = () => { wrap.classList.remove('easter-belly'); inner.style.transformOrigin = ''; };
        break;
      }

      case 'sunglasses': {
        easter.dur = 2900;
        setPose('sit');
        say('♪', 1200);
        easter.step = (p, dt, n) => {
          if (!F.shades && p > 0.1) {
            F.shades = true;
            elShades.style.display = '';
            setMood('normal');
            elEyeL.style.display = 'none'; elEyeR.style.display = 'none'; elHappy.style.display = 'none';
            if (!F.note1) {
              F.note1 = propOnDog(PROP_SVG.note, 'left:-16px;top:-28px;', 'easter');
              F.note2 = propOnDog(PROP_SVG.note, 'left:58px;top:-34px;', 'easter');
            }
          }
          if (p > 0.1) {
            const beat = n * 0.016;
            hopOffset = -Math.abs(Math.sin(beat)) * 10;
            elHead.style.transform = `rotate(${(Math.sin(beat * 0.5) * 13).toFixed(1)}deg)`;
            elBody.style.transform = `scale(1.02, 0.98) rotate(${(Math.sin(beat * 0.5) * 5).toFixed(1)}deg)`;
            if (F.note1) {
              F.note1.style.opacity = String(0.5 + 0.5 * Math.abs(Math.sin(beat)));
              F.note1.style.transform = `translateY(${(-6 + Math.sin(beat) * 8).toFixed(1)}px)`;
              F.note2.style.opacity = String(0.5 + 0.5 * Math.abs(Math.cos(beat)));
              F.note2.style.transform = `translateY(${(-6 + Math.cos(beat) * 8).toFixed(1)}px)`;
            }
          }
        };
        break;
      }

      case 'magnifier': {
        easter.dur = 3300;
        const underBtn = document.elementFromPoint(clamp(mx, 30, vw() - 30), clamp(my, 30, vh() - 30));
        const btnEl = underBtn && underBtn.closest ? underBtn.closest('a.btn, button.btn, [data-buddy-perch]') : null;
        const br = btnEl && !btnEl.closest('[hidden]') ? btnEl.getBoundingClientRect() : null;
        const tx = br ? clamp(br.left + br.width / 2 + 46, 80, vw() - 80) : clamp(x + 110, 80, vw() - 80);
        const ty = br ? clamp(br.top + Math.min(br.height, 40), 100, vh() - 90) : y;
        const sx = x, sy = y;
        easter.step = (p) => {
          if (p < 0.42) {
            const q = easeOutCubic(p / 0.42);
            x = lerp(sx, tx, q);
            y = lerp(sy, ty, q);
            hopOffset = -Math.abs(Math.sin(q * 12)) * 10 * (1 - q);
            facing = tx >= sx ? -1 : 1;
            if (!F.mag) F.mag = propOnDog(PROP_SVG.magnifier, 'left:-34px;top:2px;', 'easter');
          } else {
            if (F.mag) F.mag.style.transform = `translate(${(Math.sin(p * 26) * 12).toFixed(1)}px, ${(Math.cos(p * 21) * 7).toFixed(1)}px)`;
            setPose('sniff');
            const lookDir = facing === 1 ? -18 : 18;
            elHead.style.transform = `rotate(${lookDir}deg)`;
            if (!F.spotted && p > 0.72) {
              F.spotted = true;
              say('!', 1000);
              spawnSparkBurst(x + (facing === 1 ? -20 : 20), y - 14, '#c8ee58', 6);
            }
          }
        };
        break;
      }

      case 'boxStealth': {
        easter.dur = 3400;
        const sx = x, sy = y;
        const tx = clamp(mx - 36, 80, vw() - 80);
        const ty = clamp(my + 22, 120, vh() - 80);
        easter.step = (p, dt, n) => {
          if (p < 0.16) {
            inner.style.opacity = String(1 - p / 0.16);
            squashY = 0.8 + (p / 0.16) * 0.2;
            if (!F.box) {
              F.box = propOnDog(PROP_SVG.boxClosed, 'left:-19px;top:-14px;z-index:4;', 'easter');
            }
            F.box.style.opacity = String(Math.min(1, p / 0.12));
          } else if (p < 0.78) {
            inner.style.opacity = '1';
            if (F.box) F.box.style.opacity = '1';
            const q = (p - 0.16) / 0.62;
            // 一顿一顿地潜行挪动（走一下停一下）
            const steps = 5;
            const sq = (q * steps) % 1;
            const stepped = Math.floor(q * steps) + (sq > 0.5 ? (sq - 0.5) * 2 : 0);
            const overall = stepped / steps;
            x = lerp(sx, tx, overall);
            y = lerp(sy, ty, overall);
            hopOffset = sq > 0.4 && sq < 0.7 ? -4 : 0;
            if (F.box) F.box.style.transform = `rotate(${((sq - 0.5) * 6).toFixed(1)}deg)`;
          } else {
            if (!F.pop) {
              F.pop = true;
              inner.style.opacity = '1';
              if (F.box) F.box.style.opacity = '0';
              propLayer.innerHTML = '';
              setPose('jump');
              setMood('heart');
              say('!', 900);
              spawnHearts(dogHeadAnchor().cx + (Math.random() - 0.5) * 24, dogHeadAnchor().cy, 7, 52);
            }
            const q = (p - 0.78) / 0.22;
            hopOffset = -Math.sin(q * Math.PI) * 34;
          }
        };
        break;
      }

      case 'peekaboo': {
        easter.dur = 2900;
        setPose('sit');
        easter.step = (p) => {
          if (p < 0.18) {
            inner.style.opacity = String(1 - (p / 0.18) * 0.8);
            if (p / 0.18 > 0.85) {
              inner.style.opacity = '1';
              elPaws.style.display = '';
              setMood('normal');
              elEyeL.style.display = 'none'; elEyeR.style.display = 'none';
              elHappy.style.display = 'none'; elDizzy.style.display = 'none';
            }
          } else if (p < 0.72) {
            elPaws.style.display = '';
            elEyeL.style.display = 'none'; elEyeR.style.display = 'none';
            elPaws.style.opacity = '1';
            // 偷看时右爪捂住右眼、左爪悄悄挪开露出左眼瞟你一下
            const peeking = p > 0.42 && p < 0.66;
            elPaws.style.transform = peeking ? 'translate(-17px, -5px)' : 'translate(0px, 0px)';
            elHead.style.transform = `translateY(${(Math.sin(p * 24) * 1.6).toFixed(1)}px)`;
          } else {
            if (!F.reveal) {
              F.reveal = true;
              elPaws.style.display = 'none';
              resetInnerVisuals();
              setMood('heart');
              spawnHearts(dogHeadAnchor().cx + (Math.random() - 0.5) * 24, dogHeadAnchor().cy, 8, 56);
              say('♥', 1200);
            }
            hopOffset = -Math.abs(Math.sin((p - 0.72) * 40)) * 16 * (1 - p);
          }
        };
        break;
      }

      case 'yawnSleep': {
        easter.dur = 4800;
        easter.step = (p, dt, n) => {
          if (p < 0.24) {
            // 打哈欠：张大嘴 + 身体拉长闭眼
            const q = Math.sin((p / 0.24) * Math.PI);
            elYawnMouth.style.display = '';
            elYawnMouth.setAttribute('ry', (2 + q * 4.5).toFixed(2));
            setPose('sit');
            elHead.style.transform = `rotate(${(-8 * q).toFixed(1)}deg) translateY(${(-3 * q).toFixed(1)}px)`;
            inner.style.transformOrigin = '50% 100%';
            squashY = 1 + q * 0.08;
          } else if (p < 0.78) {
            if (!F.slept) {
              F.slept = true;
              resetEasterInner();
              setPose('sleep');
              setMood('normal');
              say('Z', 2400);
            }
            sleepWakeArmed = true;
            hopOffset = Math.sin(n * 0.0035) * 1.6;
            // 每 700ms 飘一个 Z
            if (Math.floor(n / 700) !== F.lastZ) {
              F.lastZ = Math.floor(n / 700);
              const zEl = propOnDog('<span class="b-z-float">Z</span>', 'left:42px;top:-22px;', 'easter');
              trackAnim(zEl.animate([
                { transform: 'translate(0, 0) scale(0.7)', opacity: 0 },
                { transform: 'translate(12px, -18px) scale(1)', opacity: 1, offset: 0.3 },
                { transform: 'translate(24px, -44px) scale(1.2)', opacity: 0 },
              ], { duration: 900, fill: 'forwards' }), 'easter');
            }
          } else {
            // 惊醒跳起 → 揉揉眼睛坐下
            if (!F.woke) {
              F.woke = true;
              sleepWakeArmed = false;
              propLayer.innerHTML = '';
              resetEasterInner();
              setPose('jump');
              say('!', 1100);
              spawnSparkBurst(x, y - 20, '#c8ee58', 6);
            }
            const q = (p - 0.78) / 0.22;
            setMood(q < 0.4 ? 'dizzy' : 'happy', 0);
            if (q < 0.4) { elDizzy.style.display = ''; elEyeL.style.display = 'none'; elEyeR.style.display = 'none'; }
            hopOffset = q < 0.5 ? -Math.sin((q / 0.5) * Math.PI) * 38 : 0;
            setPose(q < 0.5 ? 'jump' : 'sit');
          }
        };
        easter.wakeNow = () => {
          if (easter && easter.id === 'yawnSleep' && easter.flags.slept && !easter.flags.woke) {
            // 快进到惊醒段
            easter.t0 = performance.now() - easter.dur * 0.78;
          }
        };
        break;
      }

      case 'laserChase': {
        easter.dur = 3500;
        const lx0 = x, ly0 = y;
        const dot = document.createElement('div');
        dot.className = 'b-laser-dot';
        document.body.appendChild(dot);
        trackDom(dot, 'easter');
        easter.step = (p, dt, n) => {
          if (p < 0.84) {
            const q = p / 0.84;
            const r = 95 + Math.sin(q * 18) * 35;
            const angle = q * Math.PI * 5;
            const dX = clamp(lx0 + Math.cos(angle) * r + Math.sin(q * 31) * 40, 50, vw() - 50);
            const dY = clamp(ly0 + Math.sin(angle) * r * 0.7 - 30, 80, vh() - 60);
            dot.style.transform = `translate3d(${(dX - 7).toFixed(1)}px, ${(dY - 7).toFixed(1)}px, 0)`;
            // 小狗努力追红点（每帧逼近 28%）
            const dx = dX - x, dy = dY - y;
            const dist = Math.hypot(dx, dy);
            if (dist > 10) {
              x += dx * Math.min(1, dt * 11);
              y += dy * Math.min(1, dt * 11);
              facing = dx > 0 ? -1 : 1;
              hopOffset = -Math.abs(Math.sin(n * 0.035)) * 18;
              const sw = Math.sin(n * 0.04) * 32;
              elLegB1.style.transform = `rotate(${sw}deg)`;
              elLegB2.style.transform = `rotate(${-sw}deg)`;
              elLegF1.style.transform = `rotate(${-sw}deg)`;
              elLegF2.style.transform = `rotate(${sw}deg)`;
              setPose('walk');
            }
            if (!F.pounce && q > 0.55) {
              F.pounce = true;
              spawnSparkBurst(dX, dY, '#ff5a5a', 4);
            }
          } else {
            if (!F.pant) {
              F.pant = true;
              dot.remove();
              resetEasterInner();
              setPose('sit');
              setMood('pant');
              say('~', 1100);
            }
            setMood('pant');
            hopOffset = Math.sin(n * 0.025) * 1.5;
            elTongue.style.display = '';
            elTongue.style.transform = `scaleY(${(1 + Math.sin(n * 0.03) * 0.28).toFixed(2)})`;
          }
        };
        easter.cleanup = () => { dot.remove(); elTongue.style.transform = ''; };
        break;
      }

      case 'trampoline': {
        // 借文字蹦床：挑一段可见文字，轻轻压弯字符两下（不破坏文字），借力后空翻
        const lines = getVisibleBreakables().filter((el) => el.getBoundingClientRect().height < 110);
        const line = lines.length ? lines.sort((a, b) => {
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          return Math.hypot(ra.left - x, ra.top - y) - Math.hypot(rb.left - x, rb.top - y);
        })[0] : null;
        const r = line ? line.getBoundingClientRect() : null;
        const tx = r ? clamp(r.left + r.width * 0.3, 80, vw() - 80) : clamp(x + 80, 80, vw() - 80);
        const ty = r ? clamp(r.top - 8, 100, vh() - 70) : clamp(y, 100, vh() - 70);
        const sx = x, sy = y;
        let spans = null;
        easter.dur = 3000;
        easter.step = (p, dt, n) => {
          if (p < 0.3) {
            const q = easeOutCubic(p / 0.3);
            x = lerp(sx, tx, q);
            y = lerp(sy, ty, q) + Math.sin(q * Math.PI) * -40;
            hopOffset = 0;
            facing = tx >= sx ? -1 : 1;
          } else if (p < 0.68) {
            if (!spans && line) spans = prepareBreakable(line);
            x = tx;
            y = ty;
            const q = (p - 0.3) / 0.38;
            const push = Math.max(0, Math.sin(q * Math.PI * 3)) * 11;
            hopOffset = push - 4;
            inner.style.transformOrigin = '50% 100%';
            squashX = 1 + (push / 60); squashY = 1 - (push / 60);
            if (spans) {
              spans.forEach((c) => {
                const cr = c.getBoundingClientRect();
                const near = Math.max(0, 1 - Math.abs(cr.left - x) / 130);
                c.style.transform = `translateY(${(push * near * 0.65).toFixed(1)}px)`;
              });
            }
          } else {
            if (!F.flipped) {
              F.flipped = true;
              if (spans) spans.forEach((c) => { c.style.transform = ''; });
            }
            const q = (p - 0.68) / 0.32;
            const landX = clamp(tx + 90, 90, vw() - 90);
            const landY = Math.min(vh() - 80, ty + 90);
            x = lerp(tx, landX, easeOutCubic(q));
            y = lerp(ty, landY, q * q);
            hopOffset = -Math.sin(q * Math.PI) * 95;
            rot = -360 * easeOutCubic(q);
            squashX = 1; squashY = 1;
          }
        };
        easter.cleanup = () => {
          if (spans) spans.forEach((c) => { c.style.transform = ''; });
        };
        break;
      }

      case 'heartFountain': {
        easter.dur = 2800;
        setPose('sit');
        setMood('heart');
        say('♥', 2000);
        easter.step = (p, dt, n) => {
          setMood('heart');
          hopOffset = -Math.abs(Math.sin(n * 0.018)) * 9;
          const wave = Math.floor(p * 7);
          if (wave !== F.lastWave) {
            F.lastWave = wave;
            spawnHearts(x + (wave % 2 ? -8 : 8), y - 24, 6, 58);
          }
        };
        break;
      }

      case 'spinJump': {
        easter.dur = 2100;
        setPose('sit');
        easter.step = (p, dt, n) => {
          if (p < 0.22) {
            const q = p / 0.22;
            inner.style.transformOrigin = '50% 96%';
            squashX = 1 + q * 0.28;
            squashY = 1 - q * 0.3;
            hopOffset = 0;
          } else if (p < 0.78) {
            const q = (p - 0.22) / 0.56;
            squashX = 1; squashY = 1;
            hopOffset = -Math.sin(q * Math.PI) * 170;
            rot = easeInOut(q) * 720;
            say(q < 0.3 ? '!' : '', 100);
          } else {
            if (!F.landed) {
              F.landed = true;
              rot = 0;
              spawnSparkBurst(x, y + 20, '#ffd34e', 10);
              say('♪', 1000);
            }
            const q = (p - 0.78) / 0.22;
            hopOffset = -Math.sin(q * Math.PI) * 12;
            squashX = 1 + (1 - q) * 0.18;
            squashY = 1 - (1 - q) * 0.16;
          }
        };
        break;
      }

      case 'sneeze': {
        easter.dur = 2600;
        const sx = x, sy = y;
        easter.step = (p) => {
          if (p < 0.52) {
            setPose('sniff');
            const q = p / 0.52;
            hopOffset = 0;
            elHead.style.transform = `rotate(${(8 + q * 14).toFixed(1)}deg) translateY(${(q * 4).toFixed(1)}px)`;
            leanDeg = 4 + Math.sin(p * 90) * 2.5; // 酝酿喷嚏的轻抖
          } else {
            if (!F.achoo) {
              F.achoo = true;
              leanDeg = 0;
              elHead.style.transform = '';
              setPose('jump');
              say('!', 900);
              spawnSparkBurst(x + (facing === 1 ? -30 : 30), y + 4, '#e8f2ff', 12);
            }
            const q = (p - 0.52) / 0.48;
            const push = q < 0.3 ? easeOutCubic(q / 0.3) : 1 - (q - 0.3) / 0.7;
            const dir = facing === 1 ? -1 : 1;
            x = clamp(sx + dir * push * 54, 60, vw() - 60);
            y = sy;
            hopOffset = q < 0.3 ? -push * 18 : 0;
            setMood(q > 0.6 ? 'heart' : 'normal');
            if (q > 0.72) { setPose('sit'); setMood('heart'); }
          }
        };
        break;
      }
    }

    wake();
    return true;
  }

  function stepEaster(dt, now) {
    if (!easter) return;
    const p = clamp((now - easter.t0) / easter.dur, 0, 1);
    hopOffset = 0;
    try {
      if (easter.step) easter.step(p, dt, now);
    } catch (err) {
      console.warn('[buddy easter]', easter.id, err);
      endEaster();
      enterAutonomous();
      return;
    }
    if (p >= 1) {
      endEaster();
      resetInnerVisuals();
      setPose('sit');
      setMood('happy', 700);
      enterAutonomous(1600);
      nextAutoEasterAt = performance.now() + 7500 + Math.random() * 4500;
    }
  }


  /* ---------------- 12. 自主大脑与运动原语 ---------------- */
  function scheduleNextBrain(ms) {
    brainTimer = performance.now() + (ms || (1800 + Math.random() * 2400));
  }

  // 浮动 UI 避让区：「回到顶部 / 主页」胶囊、召回胶囊、「去找它」提示等固定在屏幕角落的按钮
  // 小狗绝不压着这些按钮挂机或停在它们身上；若页面滚动把按钮送到小狗身下，也会主动跳开让位。
  let lastUiAvoidCheck = 0;
  function floatingObstacleRects() {
    const out = [];
    const sels = ['.float-nav.is-visible', '.buddy-recall-pill', '.buddy-stash-chip'];
    for (const sel of sels) {
      const els = document.querySelectorAll(sel);
      els.forEach((el) => {
        if (el.hidden) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity || '1') < 0.2) return;
        const r = el.getBoundingClientRect();
        if (r.width > 8 && r.height > 8) out.push(r);
      });
    }
    return out;
  }

  function overlapsRect(px, py, r, halfW = 44, halfH = 34, pad = 16) {
    return px + halfW > r.left - pad && px - halfW < r.right + pad && py + halfH > r.top - pad && py - halfH < r.bottom + pad;
  }

  function avoidFloatingUi(px, py) {
    let ax = clamp(px, 48, vw() - 48);
    let ay = clamp(py, 86, vh() - 58);
    const rects = floatingObstacleRects();
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const r of rects) {
        if (!overlapsRect(ax, ay, r)) continue;
        const candLeft = { x: r.left - 44 - 24, y: ay };
        const candAbove = { x: ax, y: r.top - 34 - 24 };
        const candRight = { x: r.right + 44 + 24, y: ay };
        const cands = [candLeft, candAbove, candRight]
          .map((c) => ({ x: clamp(c.x, 48, vw() - 48), y: clamp(c.y, 86, vh() - 58) }))
          .filter((c) => !rects.some((rr) => overlapsRect(c.x, c.y, rr)));
        if (cands.length) {
          cands.sort((a, b) => Math.hypot(a.x - ax, a.y - ay) - Math.hypot(b.x - ax, b.y - ay));
          ax = cands[0].x; ay = cands[0].y;
          moved = true;
        }
      }
      if (!moved) break;
    }
    return { x: ax, y: ay };
  }

  function startHopMove(tx, ty, p = 'walk') {
    const safe = avoidFloatingUi(tx, ty);
    wanderTarget = { x: safe.x, y: safe.y };
    setPose(p);
    wake();
  }

  function startArcTo(tx, ty, dur = 480, arc = -80, onDone = null) {
    clearGroups(['return']);
    returnJob = null;
    flight = {
      fromX: x, fromY: y, toX: tx, toY: ty,
      t0: performance.now(), dur: reduceMotion ? Math.min(dur, 160) : dur,
      arc: reduceMotion ? 0 : arc, spin: 0, onDone,
    };
    if (mode !== 'disabled') {
      mode = 'return_arc';
      wrap.dataset.mode = mode;
    }
    setPose('jump');
    wake();
  }

  function cancelMovement() {
    clearGroups(['return', 'squash']);
    returnJob = null;
    flight = null;
    flyState = null;
    propLayer.innerHTML = '';
  }

  function doPat() {
    if (mode === 'disabled') return;
    if (stealState) releaseCursorSteal(false);
    markInteracted();
    if (activeVortexBox) { detachFromVortex(true); ensureVisible(); }
    if (mode === 'in_room' || mode === 'stashed_tab') {
      clearRoomAndTabMarks();
      ensureVisible();
    }
    if (mode !== 'edge_peek') {
      cancelMovement();
      endEaster();
      mode = 'autonomous';
      wrap.dataset.mode = mode;
      wrap.classList.remove('is-edge-peek', 'is-wall-charge', 'is-wall-burst');
      resetInnerVisuals();
      ensureVisible();
    }
    setMood('heart', 1700);
    setPose('sit');
    wanderTarget = null;
    say('♥', 1100, true);
    squashX = 1.15; squashY = 0.86;
    spawnHearts(dogHeadAnchor().cx + (Math.random() - 0.5) * 24, dogHeadAnchor().cy, 7, 52);
    spawnSparkBurst(x, y - 24, '#f0a294', 5);
    scheduleNextBrain(2400);
    persistNow();
    wake();
  }

  function think(now) {
    if (mode !== 'autonomous' || now < brainTimer || introJob) return;
    scheduleNextBrain(2200 + Math.random() * 2600);
    if (activeVortexBox || easter) return;

    const mouseIdleMs = now - lastMouseMoveAt;
    const distMouse = Math.hypot(mx - x, my - y);
    const r = Math.random();

    if (now >= mouseInterestAt && mouseIdleMs < 2600 && distMouse > 90 && distMouse < 520 && r < 0.52) {
      const tx = mx + (mx < vw() / 2 ? 85 : -85);
      const ty = my + 12;
      startHopMove(tx, ty);
      return;
    }
    if (boxTargetRect && mouseIdleMs < 3500 && r < 0.45) {
      startHopMove(boxTargetRect.left + boxTargetRect.width / 2, boxTargetRect.top + boxTargetRect.height / 2 - 8, 'jump');
      return;
    }

    if (r < 0.34) {
      const wx = 120 + Math.random() * Math.max(160, vw() - 260);
      const wy = Math.min(vh() - 90, Math.max(vh() * 0.45, y + (Math.random() - 0.5) * 220));
      startHopMove(wx, wy, 'walk');
    } else if (r < 0.62) {
      setPose('sit');
      wanderTarget = null;
      setMood('happy', 1400);
    } else if (r < 0.78) {
      // 打盹：飘 Z，鼠标靠近立即醒来
      setPose('sleep');
      wanderTarget = null;
      scheduleNextBrain(3600 + Math.random() * 1800);
      if (mode === 'autonomous') {
        const zEl = document.createElement('span');
        zEl.className = 'b-sleep-z';
        zEl.textContent = 'Z';
        propLayer.appendChild(zEl);
        later(() => { zEl.remove(); }, 2600, 'sleepZ');
      }
    } else if (r < 0.9) {
      setPose('walk');
      wanderTarget = {
        x: 100 + Math.random() * Math.max(160, vw() - 200),
        y: 120 + Math.random() * Math.max(120, vh() - 230),
      };
    } else {
      // 偶尔来个轻量小互动（摇尾冒一颗爱心，不折腾用户）
      say('♥', 1100);
      spawnHearts(dogHeadAnchor().cx + (Math.random() - 0.5) * 24, dogHeadAnchor().cy, 3, 30);
    }
  }

  // 高频自找乐子：每隔约 8~12 秒（且当前空闲时）就自己表演一个节目，严格循环遍历全部 12 种，
  // 保证 12 种在用户正常浏览的两分钟内都能看全；翻肚皮时鼠标摸过来真的会回应！
  function maybeAutoEaster(now) {
    if (mode !== 'autonomous' || easter || stealState || introJob || boxTargetRect || activeVortexBox) return;
    if (isDialogOpen() || document.hidden) return;
    if (now < nextAutoEasterAt) return;
    nextAutoEasterAt = now + 8000 + Math.random() * 4000;
    const id = EASTER_IDS[nextAutoEasterIdx % EASTER_IDS.length];
    nextAutoEasterIdx = (nextAutoEasterIdx + 1) % EASTER_IDS.length;
    lastAutoEasterAt = now;
    triggerEasterEgg(id, true);
  }

  /* ---------------- 13. 主循环 tick / render ---------------- */
  function tick(now) {
    rafId = 0;
    if (document.hidden) return;
    const dt = Math.min(lastT ? (now - lastT) / 1000 : 0.016, 0.032);
    lastT = now;

    squashX += (1 - squashX) * Math.min(1, dt * 13);
    squashY += (1 - squashY) * Math.min(1, dt * 13);
    leanDeg *= Math.pow(0.002, dt);
    hopOffset = 0;

    if (mode !== 'autonomous' && mode !== 'drag' && stealState && mode !== 'fly') {
      // 进入其它模式时确保光标立即归还
      releaseCursorSteal(true);
    }

    if (mode === 'autonomous') {
      if (!menuEl.hidden) {
        // 右键菜单开着：小狗原地坐好不乱跑，菜单稳稳当当好点击
        wanderTarget = null;
        if (pose !== 'sit') setPose('sit');
      } else if (stealState) {
        stepSteal(dt, now);
      } else if (!easter && menuEl.hidden) {
        tryStartCursorSteal(now);
      }
      if (mode === 'autonomous' && !stealState && !easter && menuEl.hidden) {
        const distMouseNow = Math.hypot(mx - x, my - y);
        // 睡着了被鼠标凑近 → 惊醒小跳一下
        if (pose === 'sleep' && distMouseNow < 95 && now - lastMouseMoveAt < 300 && !sleepWakeArmed) {
          setPose('jump');
          say('!', 700);
          startArcTo(clamp(x + (x < vw() / 2 ? 60 : -60), 60, vw() - 60), y, 300, -40, () => {
            enterAutonomous(2000);
            setMood('happy', 1000);
          });
        } else if (distMouseNow < 82) {
          wanderTarget = null;
          if (pose === 'walk' || pose === 'sniff') setPose('sit');
        } else {
          // 浮动按钮避让兜底：滚屏或鼠标推挤导致小狗停在回到顶部等按钮上时，主动跳开让位
          if (now - lastUiAvoidCheck > 320) {
            lastUiAvoidCheck = now;
            const rects = floatingObstacleRects();
            if (rects.some((r) => overlapsRect(x, y, r))) {
              const safe = avoidFloatingUi(x, y);
              if (Math.hypot(safe.x - x, safe.y - y) > 12) {
                startHopMove(safe.x, safe.y, 'jump');
                return;
              }
            }
          }
          think(now);
        }

        const boxActive = boxTargetRect && now - lastMouseMoveAt > 650 && now - lastMouseMoveAt < 6000;
        if (boxActive) {
          brainTimer = Math.max(brainTimer, now + 1200);
          const cx = boxTargetRect.left + boxTargetRect.width / 2;
          const cy = boxTargetRect.top + Math.min(24, boxTargetRect.height * 0.35);
          const dBox = Math.hypot(cx - x, cy - y);
          if (dBox > 16) {
            wanderTarget = { x: cx, y: cy };
            setPose('jump');
          } else {
            wanderTarget = null;
            setLegsReset();
            if (pose === 'jump') setPose('sit');
            hopOffset = -Math.abs(Math.sin(now * 0.008)) * 3;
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
            hopOffset = -Math.abs(Math.sin(now * 0.017)) * 12;
            leanDeg = clamp(dx * 0.03, -10, 10);
            const swing = Math.sin(now * 0.028) * 28;
            elLegB1.style.transform = `rotate(${swing.toFixed(1)}deg)`;
            elLegB2.style.transform = `rotate(${(-swing).toFixed(1)}deg)`;
            elLegF1.style.transform = `rotate(${(-swing).toFixed(1)}deg)`;
            elLegF2.style.transform = `rotate(${swing.toFixed(1)}deg)`;
            schedulePersist();
          } else {
            wanderTarget = null;
            setLegsReset();
            if (pose !== 'sleep') setPose('sit');
          }
        } else {
          setLegsReset();
        }
        maybeAutoEaster(now);
      }
    } else if (mode === 'return_arc' && introJob) {
      // 兼容保护：intro 期间由下面 stepIntroJob 驱动
    } else if (mode === 'return_arc') {
      if (returnJob) {
        stepReturnJob(dt, now);
      } else if (flight) {
        const p = Math.min(1, (now - flight.t0) / flight.dur);
        const ease = easeInOut(p);
        x = flight.fromX + (flight.toX - flight.fromX) * ease;
        y = flight.fromY + (flight.toY - flight.fromY) * ease + Math.sin(p * Math.PI) * flight.arc;
        spinDeg = flight.spin * ease;
        if (p >= 1) {
          spinDeg = 0;
          rot = 0;
          squashX = flight.wallScale ? 1.32 : 1.24;
          squashY = flight.wallScale ? 0.68 : 0.78;
          setLegsReset();
          const done = flight.onDone;
          flight = null;
          if (done) done();
          if (mode === 'return_arc') {
            mode = 'autonomous';
            scheduleNextBrain(1600);
          }
          wrap.dataset.mode = mode;
          persistNow();
        }
      } else {
        enterAutonomous();
      }
    } else if (mode === 'drag') {
      const springK = 160;
      const damp = 19;
      vx += ((dragTargetX - x) * springK - vx * damp) * dt;
      vy += ((dragTargetY - y) * springK - vy * damp) * dt;
      x += vx * dt;
      y += vy * dt;
      // Clawd 果冻体积守恒拉伸
      const spd = Math.hypot(vx, vy);
      const stretch = Math.min(0.26, spd * 0.0002);
      squashX = 1 / Math.sqrt(1 + stretch * 2.2);
      squashY = (1 + stretch) * 1.04;
      leanDeg = clamp(vx * 0.022, -28, 28);
      if (spd > 45) facing = vx > 0 ? -1 : 1;
      const pedal = Math.sin(now * 0.042) * 32;
      elLegB1.style.transform = `rotate(${pedal.toFixed(1)}deg)`;
      elLegB2.style.transform = `rotate(${(-pedal).toFixed(1)}deg)`;
      elLegF1.style.transform = `rotate(${(-pedal).toFixed(1)}deg)`;
      elLegF2.style.transform = `rotate(${pedal.toFixed(1)}deg)`;
    } else if (mode === 'fly') {
      updateFly(dt, now);
    } else if (mode === 'edge_peek') {
      const chargeP = stashScarePhase === 1 ? clamp((now - wallChargeT0) / 430, 0, 1) : 0;
      const basePeekX = stashedEdgeSide === 'left' ? -2 : vw() + 2;
      const chargedX = stashedEdgeSide === 'left' ? lerp(-2, 32, chargeP) : lerp(vw() + 2, vw() - 32, chargeP);
      x += (chargedX - x) * Math.min(1, dt * 10);
      const targetY = clamp(my || y, 120, vh() - 90);
      y += (targetY - y) * Math.min(1, dt * 5);
      const distToMouse = Math.hypot(mx - x, my - y);
      if (stashScarePhase === 0 && distToMouse < 135 && now - lastMouseMoveAt < 1500) triggerWallBreak();
    } else if (mode === 'in_room') {
      checkRoomHover(now);
    }

    if (introJob) stepIntroJob(dt, now);
    if (easter) stepEaster(dt, now);
    render(now);

    const active = ['drag', 'fly'].includes(mode) || Boolean(returnJob) || Boolean(flight) || Boolean(stealState) || Boolean(easter) || Boolean(introJob);
    const wallCharging = mode === 'edge_peek' && stashScarePhase === 1;
    const peekMoving = mode === 'edge_peek' && stashScarePhase === 0 && Math.hypot((stashedEdgeSide === 'left' ? -2 : vw() + 2) - x, clamp(my || y, 120, vh() - 90) - y) > 2;
    const inRoomWatching = mode === 'in_room';
    const settling = Math.abs(squashX - 1) > 0.012 || Math.abs(squashY - 1) > 0.012 || Math.abs(leanDeg) > 0.3;
    const boxActiveNow = mode === 'autonomous' && boxTargetRect && now - lastMouseMoveAt < 6000 && !easter;
    const autonomousMoving = mode === 'autonomous' && (Boolean(wanderTarget) || boxActiveNow);
    const eyeTrackingActive = mode === 'autonomous' && now - lastMouseMoveAt < 1200;

    if (active || wallCharging || peekMoving || inRoomWatching || settling || autonomousMoving || eyeTrackingActive) {
      rafId = requestAnimationFrame(tick);
    } else {
      // 低频唤醒兜底（保证 650ms 延迟兴趣、页面恢复、低频检查一定按时发生）
      const waitMs = Math.max(80, Math.min(brainTimer - performance.now(), 420));
      later(() => {
        if (!rafId && !document.hidden && mode !== 'disabled' && mode !== 'in_vortex' && mode !== 'stashed_remote') {
          wake();
        }
      }, waitMs, 'idleWake');
    }
  }

  function render(now) {
    let baseScale = 1;
    if (mode === 'edge_peek') {
      const chargeP = stashScarePhase === 1 ? clamp((now - wallChargeT0) / 430, 0, 1) : 0;
      baseScale = lerp(0.92, 1.55, chargeP);
    }
    if (flight && flight.wallScale) {
      const p = Math.min(1, (now - flight.t0) / flight.dur);
      baseScale = 1.3 + Math.sin(p * Math.PI) * 1.2;
    }
    wrap.style.transform = `translate3d(${(x - DOG_W / 2).toFixed(1)}px, ${(y - DOG_H / 2 + hopOffset).toFixed(1)}px, 0)`;
    const flipX = facing * baseScale * squashX;
    inner.style.transform = `rotate(${((rot + spinDeg + leanDeg) * facing).toFixed(2)}deg) scale(${flipX.toFixed(3)}, ${(baseScale * squashY).toFixed(3)})`;

    // 影子联动：离地越高影子越小越淡，随视线水平微移
    const groundY = Math.min(vh() - 14, Math.max(y + DOG_H * 0.44, vh() - 26));
    const heightAbove = Math.max(0, vh() - 44 - y);
    const shScale = clamp(1 - heightAbove / 900, 0.45, 1);
    const shShift = clamp((mx - x) * 0.03, -12, 12);
    shadow.style.transform = `translate3d(${(x - 24 + shShift).toFixed(1)}px, ${groundY.toFixed(1)}px, 0) scaleX(${shScale.toFixed(2)})`;
    const hiddenMode = ['in_vortex', 'stashed_remote', 'in_room', 'stashed_tab'].includes(mode);
    shadow.style.opacity = hiddenMode || wrap.classList.contains('is-away') || inner.style.opacity === '0' ? '0' : (mode === 'edge_peek' ? '0.12' : String((0.3 * shScale).toFixed(2)));

    // 眼睛追踪鼠标（更灵动的大瞳距偏移）+ 自然眨眼
    if (mood === 'normal' && !easter) {
      if (now > nextBlinkAt) { blinkUntil = now + 125; nextBlinkAt = now + 2300 + Math.random() * 3200; }
      const blinking = now < blinkUntil;
      const dx = mx - x;
      const dy = my - y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const ex = blinking ? 0 : clamp((dx / d) * 2.6, -2.6, 2.6);
      const ey = blinking ? 0 : clamp((dy / d) * 1.9, -1.9, 1.9);
      elEyeL.style.transform = blinking ? 'translate(0px, 3px) scaleY(0.25)' : `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px)`;
      elEyeR.style.transform = blinking ? 'translate(0px, 3px) scaleY(0.25)' : `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px)`;
    } else if (mood === 'normal' && easter) {
      const dx = mx - x, dy = my - y, d = Math.max(1, Math.hypot(dx, dy));
      const ex = clamp((dx / d) * 2.2, -2.2, 2.2), ey = clamp((dy / d) * 1.6, -1.6, 1.6);
      elEyeL.style.transform = `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px)`;
      elEyeR.style.transform = `translate(${ex.toFixed(2)}px, ${ey.toFixed(2)}px)`;
    }

    // 头部与身体姿态（彩蛋表演期间由彩蛋脚本控制，不覆盖）
    if (!easter) {
      const lookTilt = clamp((mx - x) * 0.022, -14, 14); // 身体随视线微倾
      if (pose === 'sleep') {
        elHead.style.transform = 'rotate(-12deg) translate(0px, 8px)';
        elBody.style.transform = 'scale(1.05, 0.88) translate(0px, 5px)';
      } else if (pose === 'sit') {
        elHead.style.transform = `rotate(${(clamp(dx_clamp(mx - x), -10, 10) * 0.8).toFixed(1)}deg) translate(0px, -1px)`;
        elBody.style.transform = `scale(0.95, 1.07) rotate(${(lookTilt * 0.25).toFixed(1)}deg)`;
      } else if (pose === 'sniff') {
        elHead.style.transform = 'rotate(16deg) translate(0px, 3px)';
        elBody.style.transform = 'scale(1.04, 0.94)';
      } else {
        elHead.style.transform = `rotate(${lookTilt.toFixed(1)}deg)`;
        elBody.style.transform = `rotate(${(lookTilt * 0.35).toFixed(1)}deg)`;
      }
    }
  }

  function dx_clamp(v) { return clamp(v * 0.02, -10, 10); }

  function wake() {
    if (!rafId && !document.hidden) {
      lastT = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  /* ---------------- 14. 右键菜单 / 关闭确认 / 召回胶囊 ---------------- */
  // 右键菜单严格贴着小狗当前实际位置弹出，并在小狗移动时跟随它（绝不固定在屏幕底部同一个位置）
  function placeMenuByDog() {
    if (menuEl.hidden || mode === 'disabled') return;
    const r = wrap.getBoundingClientRect();
    const mw = menuEl.offsetWidth || 228;
    const mh = menuEl.offsetHeight || 240;
    // 优先放在小狗右侧偏上（不挡小狗本身），右侧不够宽就放左侧，上下都夹紧在视口内
    let left = r.right + 14;
    if (left + mw > vw() - 10) left = r.left - mw - 14;
    left = clamp(left, 10, Math.max(10, vw() - mw - 10));
    let top = r.top - 24;
    if (top + mh > vh() - 10) top = vh() - mh - 10;
    top = clamp(top, 10, Math.max(10, vh() - mh - 10));
    menuEl.style.left = Math.round(left) + 'px';
    menuEl.style.top = Math.round(top) + 'px';
  }

  function startMenuAnchorFollow() {
    stopMenuAnchorFollow();
    // 菜单打开期间小狗保持坐定不动，菜单绝不晃动；只有小狗真的被挪动超过 8px 才重新贴过去
    let lastL = parseFloat(menuEl.style.left) || 0;
    let lastT = parseFloat(menuEl.style.top) || 0;
    const loop = () => {
      if (menuEl.hidden || mode === 'disabled') { menuAnchorTimer = 0; return; }
      const r = wrap.getBoundingClientRect();
      const mw = menuEl.offsetWidth || 228;
      const distToDogX = r.right - lastL;
      // 小狗离菜单太远（被外力拖动）才重算贴合
      if (Math.hypot(r.left + r.width / 2 - (lastL + mw / 2), r.top - lastT) > 260) {
        placeMenuByDog();
      }
      lastL = parseFloat(menuEl.style.left) || lastL;
      lastT = parseFloat(menuEl.style.top) || lastT;
      menuAnchorTimer = window.setTimeout(loop, 140);
    };
    menuAnchorTimer = window.setTimeout(loop, 140);
  }

  function stopMenuAnchorFollow() {
    if (menuAnchorTimer) { clearTimeout(menuAnchorTimer); menuAnchorTimer = 0; }
  }

  function resetMenuCloseGag() {
    closeAttempts = 0;
    const row = menuEl.querySelector('.bcm-confirm-btns');
    if (row) {
      const noBtn = row.querySelector('[data-bcm="cancel-hide"]');
      const yesBtn = row.querySelector('[data-bcm="confirm-hide"]');
      if (noBtn && yesBtn) { noBtn.style.order = '1'; yesBtn.style.order = '2'; yesBtn.textContent = '忍心，关掉'; }
    }
    const plea = menuEl.querySelector('[data-bcm-plea]');
    if (plea) plea.textContent = '你真的忍心把它关闭吗？';
  }

  function openContextMenu(cx, cy) {
    if (mode === 'disabled') return;
    endEaster();
    if (stealState) releaseCursorSteal(true);
    wanderTarget = null;
    cancelMovement();
    if (mode === 'autonomous' || mode === 'return_arc') {
      mode = 'autonomous';
      wrap.dataset.mode = mode;
      setPose('sit');
      scheduleNextBrain(4000);
      hopOffset = 0; spinDeg = 0; rot = 0;
      render(performance.now());
    }
    ensureMenuUsable();
    menuEl.hidden = false;
    menuEl.querySelector('[data-bcm-confirm]').hidden = true;
    resetMenuCloseGag();
    const hideBtn = menuEl.querySelector('[data-bcm="hide"]');
    if (hideBtn) {
      hideBtn.disabled = false; // 右键直接给关闭入口（本身就是主动触达，不需先摸它）
      hideBtn.title = '';
    }
    // 菜单始终相对「小狗现在的位置」弹出；若右键点的就是小狗，紧挨它弹开
    placeMenuByDog();
    startMenuAnchorFollow();
    if (mode === 'autonomous') setPose('sit');
    wake();
  }

  function ensureMenuUsable() {
    // 小狗若正躲房间/漩涡里被右键快捷键打开菜单，保持安静状态即可，菜单位置已按 wrap 实时几何夹紧
    if (wrap.style.opacity === '0') {
      ensureVisible();
      mode = 'autonomous';
      wrap.dataset.mode = 'autonomous';
    }
  }

  function closeContextMenu() {
    stopMenuAnchorFollow();
    if (!menuEl.hidden) {
      menuEl.hidden = true;
      menuEl.querySelector('[data-bcm-confirm]').hidden = true;
    }
  }

  // 「最多 3 次」关闭机制：前 2 次点「忍心，关掉」按钮会调皮换位跳动 + 小狗搞怪反应，第 3 次才真的关掉！
  const DODGE_LINES = [
    '啊嘞？手滑了吧',
    '再点一次我就真走啦',
  ];
  function handleConfirmHideClick(btn) {
    closeAttempts++;
    if (closeAttempts >= 3) {
      // 第 3 次触达机制：信守承诺，立刻安静关闭，不再骚扰
      closeContextMenu();
      disableBuddy();
      return;
    }
    // 前 2 次：交换「忍心」和「舍不得」的位置（1、3 次互换、或跳到不同格位），按钮做跳动动画
    const row = menuEl.querySelector('.bcm-confirm-btns');
    if (row) {
      const noBtn = row.querySelector('[data-bcm="cancel-hide"]');
      const yesBtn = row.querySelector('[data-bcm="confirm-hide"]');
      if (noBtn && yesBtn) {
        if (closeAttempts === 1) { yesBtn.style.order = '1'; noBtn.style.order = '2'; }
        else { noBtn.style.order = '1'; yesBtn.style.order = '2'; }
      }
    }
    const plea = menuEl.querySelector('[data-bcm-plea]');
    if (plea) plea.textContent = DODGE_LINES[Math.min(closeAttempts - 1, DODGE_LINES.length - 1)];
    if (btn && !reduceMotion) {
      btn.classList.remove('bcm-dodge-jump');
      void btn.offsetWidth;
      btn.classList.add('bcm-dodge-jump');
      setTimeout(() => btn.classList.remove('bcm-dodge-jump'), 420);
    }
    // 小狗原地做搞怪表情回应（绝不移动小狗或菜单位置，保证下一次点击稳准狠）
    setMood(closeAttempts === 1 ? 'happy' : 'dizzy', 1000);
    say('?', 800);
    spawnHearts(dogHeadAnchor().cx, dogHeadAnchor().cy - 8, 2, 22);
    placeMenuByDog();
    wake();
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
    } else if (act === 'belly') {
      closeContextMenu();
      triggerEasterEgg('bellyRub');
    } else if (act === 'heartburst') {
      closeContextMenu();
      triggerEasterEgg('heartFountain');
    } else if (act === 'hide') {
      menuEl.querySelector('[data-bcm-confirm]').hidden = false;
      resetMenuCloseGag();
      placeMenuByDog();
      startMenuAnchorFollow();
    } else if (act === 'confirm-hide') {
      handleConfirmHideClick(btn);
    } else if (act === 'cancel-hide') {
      closeAttempts = 0;
      closeContextMenu();
      if (mode !== 'disabled') {
        setMood('heart', 1700);
        say('♥', 1200, true);
        const hd = dogHeadAnchor();
        spawnHearts(hd.cx, hd.cy, 6, 44);
        wake();
      }
    }
  });

  function disableBuddy() {
    endEaster();
    clearAllTransient();
    clearGroup('fxGlobal');
    clearGroups(['vortex', 'vortexChars', 'zone', 'tab', 'returnProps', 'sleepZ']);
    vortexSeq++;
    releaseCursorSteal(true);
    cancelWrapWAAPI();
    clearRoomAndTabMarks();
    clearDropHighlights();
    closeContextMenu();
    clearTimeout(hideTimer);
    resetRetreatState();
    stashScarePhase = 0;
    returnJob = null;
    flight = null;
    flyState = null;
    propLayer.innerHTML = '';
    mode = 'disabled';
    wrap.dataset.mode = 'disabled';
    followAcross = false;
    if (sendHomeBtn) sendHomeBtn.hidden = true;
    wrap.classList.add('is-away');
    wrap.classList.remove('is-dragging');
    wrap.style.opacity = '0';
    shadow.style.opacity = '0';
    recallPill.hidden = false;
    restoreAllVortexBoxes();
    activeVortexBox = null;
    const st = readState() || {};
    st.disabled = true;
    st.followAcross = false;
    writeState(st);
    try { sessionStorage.removeItem(LEGACY_STORAGE_KEY); } catch { /* ignore */ }
    crossFollowWanted = false;
    stopMenuAnchorFollow();
    wake();
  }

  recallPill.addEventListener('click', () => {
    recallPill.hidden = true;
    const st = readState() || {};
    delete st.disabled;
    writeState(st);
    callHome('arc');
  });

  /* ---------------- 15. 左键摸头 / 拖拽 / 漩涡与房间投放 ---------------- */
  wrap.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (mode === 'disabled') return;
    openContextMenu(e.clientX, e.clientY);
  });

  function interactAfterWallBurst() {
    clearTimeout(hideTimer);
    hasInteractedRecently = true;
    markInteracted();
    setMood('heart');
    say('♥', 1000, true);
    spawnHearts(dogHeadAnchor().cx + (Math.random() - 0.5) * 24, dogHeadAnchor().cy, 8, 52);
    spawnSparkBurst(x, y - 20, '#f0a294', 6);
    wake();
    later(() => {
      if (stashScarePhase === 2 || mode === 'autonomous') retreatToEdge();
    }, 650, 'wallRetreat');
  }

  wrap.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    closeContextMenu();
    mx = e.clientX; my = e.clientY;
    lastMouseMoveAt = performance.now();
    if (mode === 'disabled') return;

    if (mode === 'edge_peek') {
      if (stashScarePhase === 0) triggerWallBreak();
      else { hasInteractedRecently = true; doPat(); }
      return;
    }

    if (stashScarePhase === 2 && (mode === 'return_arc' || mode === 'autonomous')) {
      interactAfterWallBurst();
      return;
    }

    if (stealState) releaseCursorSteal(false);

    // 翻肚皮求摸摸时，点小肚皮 / 在肚皮上轻划 = 摸它（冒爱心扭动），不会被当成拎起来打断
    if (easter && easter.id === 'bellyRub' && easter.rubBelly) {
      easter.rubBelly();
      wake();
      return;
    }

    // 拎起来：打断一切回来/彩蛋/飞行/吸入，干净进入拖拽
    if (activeVortexBox) detachFromVortex(true);
    if (mode === 'in_room' || mode === 'stashed_tab') clearRoomAndTabMarks();
    cancelMovement();
    cancelIntro();
    endEaster();
    clearGroup('wall');
    clearGroup('wallRetreat');
    resetRetreatState();
    stashScarePhase = 0;
    wrap.classList.remove('is-wall-burst', 'is-wall-charge', 'is-edge-peek', 'is-away');
    wrap.style.opacity = '1';
    resetInnerVisuals();

    downPos = { x: e.clientX, y: e.clientY };
    downTime = performance.now();
    velHistory.length = 0;
    velHistory.push({ x: e.clientX, y: e.clientY, t: downTime });
    vx = 0; vy = 0;

    draggingPointerId = e.pointerId;
    dragOffsetX = clamp(x - e.clientX, -40, 40);
    dragOffsetY = clamp(y - e.clientY, -30, 30);
    dragTargetX = x;
    dragTargetY = y;
    try { wrap.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    mode = 'drag';
    wrap.dataset.mode = 'drag';
    wrap.classList.add('is-dragging');
    setMood('normal');
    setPose('jump');
    wake();
  });

  wrap.addEventListener('pointermove', (e) => {
    if (mode !== 'drag' || e.pointerId !== draggingPointerId) return;
    mx = e.clientX; my = e.clientY;
    lastMouseMoveAt = performance.now();
    const now = performance.now();
    velHistory.push({ x: e.clientX, y: e.clientY, t: now });
    while (velHistory.length && now - velHistory[0].t > 140) velHistory.shift();

    dragTargetX = e.clientX + dragOffsetX;
    dragTargetY = e.clientY + dragOffsetY;

    const vb = findVortexAtPoint(e.clientX, e.clientY);
    const usableVb = vb && vb.dataset.vortexBusy !== '1' && vb.getAttribute('data-vortex-has-buddy') !== '1' ? vb : null;
    const zc = usableVb ? null : findZoneAtPoint(e.clientX, e.clientY);
    root.querySelectorAll('.is-vortex-armed').forEach((el) => { if (el !== usableVb) el.classList.remove('is-vortex-armed'); });
    root.querySelectorAll('.is-zone-armed').forEach((el) => { if (el !== zc) el.classList.remove('is-zone-armed'); });
    if (usableVb) {
      usableVb.classList.add('is-vortex-armed');
      prepareBreakable(usableVb);
      hoverBoxForSteal = usableVb;
      hoverZoneForDrop = null;
    } else if (zc) {
      zc.classList.add('is-zone-armed');
      hoverZoneForDrop = zc;
      hoverBoxForSteal = null;
    } else {
      hoverBoxForSteal = null;
      hoverZoneForDrop = null;
    }
    wake();
  }, { passive: true });

  function finishDrag(e) {
    if (mode !== 'drag') return;
    try { if (draggingPointerId !== null) wrap.releasePointerCapture(draggingPointerId); } catch { /* ignore */ }
    draggingPointerId = null;
    wrap.classList.remove('is-dragging');
    setLegsReset();

    const vb = findVortexAtPoint(e.clientX, e.clientY) || hoverBoxForSteal;
    const zc = vb ? null : (findZoneAtPoint(e.clientX, e.clientY) || hoverZoneForDrop);
    clearDropHighlights();

    if (vb && vb.dataset.vortexBusy !== '1' && vb.getAttribute('data-vortex-has-buddy') !== '1') {
      suckIntoVortex(vb);
      markInteracted();
      return;
    }
    if (zc) {
      dropZone(zc.getAttribute('data-buddy-dropzone'));
      markInteracted();
      return;
    }

    const heldMs = performance.now() - downTime;
    const movedDist = downPos ? Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) : 0;

    if (heldMs < 260 && movedDist < 9) {
      const now = performance.now();
      recentPats.push(now);
      while (recentPats.length && now - recentPats[0] > 650) recentPats.shift();
      if (recentPats.length >= 4) {
        recentPats.length = 0;
        say('!', 900);
        startArcTo(clamp(x + (mx < vw() / 2 ? 90 : -90), 70, vw() - 70), Math.max(110, y - 20), 380, -60, () => {
          enterAutonomous(1500);
        });
        markInteracted();
        return;
      }
      doPat();
      return;
    }

    startFlyFromHand(performance.now());
  }

  wrap.addEventListener('pointerup', finishDrag);
  wrap.addEventListener('pointercancel', (e) => {
    if (mode !== 'drag') return;
    clearDropHighlights();
    try { if (draggingPointerId !== null) wrap.releasePointerCapture(draggingPointerId); } catch { /* ignore */ }
    draggingPointerId = null;
    wrap.classList.remove('is-dragging');
    setLegsReset();
    settleInPlace(); // 中断拖拽也原地稳稳落下，不乱跑
  });

  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doPat(); }
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); openContextMenu(x, y); }
  });

  /* ---------------- 16. 全局事件与跨页跟随 ---------------- */
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const prevMx = mx, prevMy = my;
    const moved = Math.hypot(e.clientX - prevMx, e.clientY - prevMy);
    mx = e.clientX;
    my = e.clientY;
    if (mode !== 'drag') {
      lastMouseMoveAt = performance.now();
      if (moved > 8) mouseInterestAt = performance.now() + 650 + Math.random() * 450;
    }
    computeBoxTarget();

    if (stealState && stealState.phase === 'carry') {
      const refX = stealState.lastMx ?? mx;
      const refY = stealState.lastMy ?? my;
      if (Math.hypot(mx - refX, my - refY) > 36) releaseCursorSteal(false);
    }

    // 鼠标快速甩动靠近小狗，或彩蛋是睡眠时鼠标靠近 → 让彩蛋里的睡眠立即醒来
    if (easter && easter.id === 'yawnSleep' && easter.wakeNow && moved > 12 && Math.hypot(mx - x, my - y) < 150) {
      easter.wakeNow();
    }
    // 睡眠中鼠标靠近自动醒来（非彩蛋普通打盹）
    if (pose === 'sleep' && mode === 'autonomous' && !easter && Math.hypot(mx - x, my - y) < 100 && moved > 10) {
      setPose('sit');
      say('!', 700);
      propLayer.innerHTML = '';
    }

    if (mode === 'edge_peek' || boxTargetRect) wake();
    if (mode === 'autonomous' && (wanderTarget || moved > 20) && now_delta_ok()) wake();
  }, { passive: true });

  let lastPmWake = 0;
  function now_delta_ok() {
    const n = performance.now();
    if (n - lastPmWake < 90) return false;
    lastPmWake = n;
    return true;
  }

  window.addEventListener('pointerdown', () => {
    if (stealState) releaseCursorSteal(true);
    mouseInterestAt = performance.now() + 900;
  }, true);

  // 破墙出来后兜底：点中小狗或其附近 70px 范围内也算互动（防飞行缩放瞬间没点中）
  document.addEventListener('pointerdown', (e) => {
    if (stashScarePhase !== 2 || mode === 'edge_peek' || mode === 'disabled') return;
    if (e.target instanceof Element && e.target.closest('.buddy-dog, .buddy-context-menu, [data-ar-find-buddy], [data-ar-retreat], button, a')) return;
    if (Math.hypot(e.clientX - x, e.clientY - y) < 70) interactAfterWallBurst();
  }, true);

  window.addEventListener('lab-tab-change', (e) => {
    const tab = e.detail && e.detail.tab;
    computeBoxTarget();
    if (mode === 'stashed_tab') {
      if (tabDropKey && tab === tabDropKey) popFromTab();
      return;
    }
    if (['in_vortex', 'edge_peek', 'disabled', 'stashed_remote', 'drag', 'fly', 'in_room'].includes(mode)) return;
    if (mode === 'return_arc') return; // 正在路上不重复打断
    if (mode === 'autonomous' && !easter) {
      scheduleNextBrain(1000);
      startArcTo(clamp(x + (Math.random() - 0.5) * 90, 90, vw() - 90), clamp(y, 130, vh() - 120), 460, -50, () => {
        enterAutonomous(1200);
      });
    }
  });

  // 点击站内链接：先写入跨页跟随状态，但【绝不暂停主循环、绝不永久锁死】。
  // 跳转存储锁只有 300ms 且在页面真正卸载时自然销毁；若点击被拦截（弹窗/Ctrl/页内锚点）没跳走，
  // 300ms 后（或用户下一次鼠标按下时）锁自动解除，小狗在原地毫发无损地继续跑！
  document.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (mode === 'disabled' || mode === 'stashed_remote' || mode === 'edge_peek') return;
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-pdf-open') || a.hasAttribute('data-video-open') || a.hasAttribute('data-no-pdf-dialog')) return;
    const hrefStr = a.getAttribute('href') || '';
    if (!hrefStr || hrefStr.startsWith('#') || hrefStr.startsWith('mailto:') || hrefStr.startsWith('tel:')) return;
    let u;
    try { u = new URL(a.href, location.href); } catch { return; }
    if (u.origin !== location.origin || (u.pathname === location.pathname)) return;

    const wasInVortex = Boolean(activeVortexBox && mode === 'in_vortex');
    const lockUntil = performance.now() + 300;
    const snapX = x, snapY = y;
    later(() => {
      // 等本轮所有 click 监听（含 preventDefault 的弹窗/视频/扩展图）执行完再写
      if (e.defaultPrevented && !wasInVortex) {
        isLeavingPage = false; leaveStorageLockUntil = 0;
        return;
      }
      leaveStorageLockUntil = lockUntil;
      writeState({
        v: 5,
        path: location.pathname,
        xRatio: clamp(snapX / vw(), 0.05, 0.95),
        yRatio: clamp(snapY / vh(), 0.08, 0.92),
        ts: Date.now(),
        stashedPath: null,
        explicitStash: null,
        modeTag: 'follow',
        followAcross: true, // 自由态/本地藏匿态下，跨页时小狗都来找你（房间/漩涡只是当前页的小把戏）
        hasInteracted: true,
        disabled: false,
      });
      leaveStorageLockUntil = lockUntil;
    }, 0, 'nav');
    // 用户点了「向下探索作品」：撤掉开场引导对按钮的围观，小狗跟着你往下探索
    if (a.matches('[data-hp-enter]') || (e.target instanceof Element && e.target.closest('[data-hp-enter]'))) cancelIntro();
  }, false);

  document.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('[data-hp-enter]')) {
      // 点了首屏向下按钮：小狗开心地先跳一步表示「跟我来」
      if (!introJob && mode === 'autonomous' && !easter) {
        say('♪', 800);
        spawnHearts(dogHeadAnchor().cx, dogHeadAnchor().cy, 4, 36);
      }
    }
  });

  window.addEventListener('pagehide', () => {
    isLeavingPage = false;
    if (!storageLockActive()) persistNow();
  });

  // 从浏览器后退/前进缓存（bfcache）恢复时：彻底复活主循环与位置，绝不卡死在半路
  window.addEventListener('pageshow', (e) => {
    isLeavingPage = false;
    leaveStorageLockUntil = 0;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    lastT = 0;
    if (mode !== 'disabled' && mode !== 'in_vortex' && mode !== 'in_room' && mode !== 'stashed_tab' && mode !== 'edge_peek') {
      if (e.persisted || flight || flyState || returnJob) {
        // bfcache 恢复时若正卡在半路飞行/回跳，稳稳落地进入自主态
        flight = null; flyState = null;
        if (returnJob) { const k = returnJob.kind; returnJob = null; startReturnAnimation(k === 'mole' ? 'arc' : k); }
        else enterAutonomous(1500);
      }
      ensureVisible();
      wake();
    }
    if (stealState && e.persisted) releaseCursorSteal(true);
  });

  // 原生模态弹窗生命周期协调：
  // <dialog showModal()> 打开期间，浏览器强制把弹窗外全部元素设为 inert（点不到、拖不动、右键无效）。
  // 对策：弹窗打开时小狗安静原地待命、结束半途飞行与拖拽；弹窗关闭瞬间立即满血恢复交互！
  let modalPause = false;
  function checkModalState() {
    const anyModal = Boolean(document.querySelector('dialog[open]'));
    if (anyModal && !modalPause) {
      modalPause = true;
      closeContextMenu();
      if (stealState) releaseCursorSteal(true);
      if (mode === 'drag') {
        draggingPointerId = null;
        wrap.classList.remove('is-dragging');
        clearDropHighlights();
      }
      if (mode === 'fly' || mode === 'return_arc') {
        if (returnJob) { returnJob.finished = true; returnJob = null; }
        flight = null; flyState = null;
        propLayer.innerHTML = '';
        clearGroups(['return', 'returnProps', 'squash']);
        x = clamp(x, 50, vw() - 50);
        y = clamp(y, 90, vh() - 70);
        rot = 0; spinDeg = 0; hopOffset = 0;
        wrap.style.opacity = '1';
        inner.style.opacity = '1';
        setLegsReset();
        setPose('sit');
        mode = 'autonomous';
        wrap.dataset.mode = mode;
      }
      render(performance.now());
      return;
    }
    if (!anyModal && modalPause) {
      modalPause = false;
      isLeavingPage = false;
      leaveStorageLockUntil = 0;
      lastT = 0;
      if (mode !== 'disabled' && mode !== 'in_vortex' && mode !== 'in_room' && mode !== 'stashed_tab' && mode !== 'edge_peek' && mode !== 'stashed_remote') {
        mode = 'autonomous';
        wrap.dataset.mode = mode;
        ensureVisible();
        setPose('sit');
        scheduleNextBrain(1800);
      }
      wake();
    }
  }
  new MutationObserver(checkModalState).observe(document.documentElement, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['open'],
  });
  document.addEventListener('close', () => later(checkModalState, 20, 'modalWatch'), true);
  document.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('dialog')) {
      later(checkModalState, 30, 'modalWatch');
      later(checkModalState, 160, 'modalWatch');
    }
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!menuEl.hidden) closeContextMenu();
      later(checkModalState, 40, 'modalWatch');
    }
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (stealState) releaseCursorSteal(true); }
    else { lastT = 0; wake(); }
  });

  // 任何真实鼠标按下都视作「用户正在当前页面上活跃」：立即解除跳转存储锁（若上次点击其实没跳成）
  window.addEventListener('pointerdown', () => {
    if (isLeavingPage) {
      isLeavingPage = false;
      leaveStorageLockUntil = 0;
      lastT = 0;
      wake();
    }
  }, true);
  window.addEventListener('buddy-cursor-release-done', () => {
    document.documentElement.classList.remove('buddy-carrying-cursor');
  });

  /* ---------------- 17. 统一召回入口 ---------------- */
  function callHome(kind) {
    cancelIntro();
    callHomeCleanupOnly();
    let chosenKind = kind;
    if (!chosenKind || chosenKind === 'auto') chosenKind = nextReturnInOrder();
    // 若小狗当前在视口外很远或刚关闭，指定漂亮落点
    const tx = clamp(mx + (mx > vw() * 0.62 ? -120 : 120), 90, vw() - 90);
    const ty = clamp(Math.max(my + 24, vh() * 0.42), 120, vh() - 90);
    const eff = startReturnAnimation(chosenKind, { tx, ty });
    markInteracted();
    persistNow();
    wake();
    return eff;
  }

  function callHomeCleanupOnly() {
    cancelIntro();
    vortexSeq++;
    detachFromVortex(true);
    endEaster();
    clearAllTransient();
    clearGroup('fxGlobal');
    clearGroups(['vortex', 'vortexChars', 'zone', 'tab', 'wall', 'wallRetreat', 'returnProps', 'intro']);
    releaseCursorSteal(true);
    cancelWrapWAAPI();
    clearTimeout(hideTimer);
    hideTimer = 0;
    hasInteractedRecently = false;
    retreatingToEdge = false;
    stashScarePhase = 0;
    returnQueue = [];
    clearRoomAndTabMarks();
    clearDropHighlights();
    closeContextMenu();
    recallPill.hidden = true;
    propLayer.innerHTML = '';
    restoreAllVortexBoxes();
    explicitStashTarget = null;
    crossFollowWanted = true;

    const st = readState() || {};
    delete st.disabled;
    st.followAcross = true;
    writeState(st);
    resetInnerVisuals();
    ensureVisible();
    markInteracted();
  }

  // 回来动画队列：用户连续点击多个不同动画按钮时依次完整播完，绝不互相挤掉（满足「先全部展现一遍」）
  function enqueueReturn(kind) {
    if (kind && !RETURN_KINDS.includes(kind)) kind = 'arc';
    if (!kind) {
      // 随机来一种 = 严格轮询的下一个（保证 12 种都能轮出来）
      kind = nextReturnInOrder();
    }
    if (returnQueue.includes(kind) && returnJob && returnJob.kind === kind) return false;
    returnQueue.push(kind);
    if (!returnJob || mode !== 'return_arc') drainReturnQueue();
    else wake();
    return true;
  }

  function drainReturnQueue() {
    if (!returnQueue.length) return false;
    const kind = returnQueue.shift();
    // 保持坐标在当前位置起跳/出场，不用 callHomeCleanup 清空队列
    cancelIntro();
    vortexSeq++;
    detachFromVortex(true);
    endEaster();
    clearGroups(['return', 'returnProps', 'wall', 'wallRetreat', 'squash', 'fxGlobal']);
    releaseCursorSteal(true);
    cancelWrapWAAPI();
    clearTimeout(hideTimer);
    hasInteractedRecently = false;
    retreatingToEdge = false;
    stashScarePhase = 0;
    clearRoomAndTabMarks();
    clearDropHighlights();
    closeContextMenu();
    recallPill.hidden = true;
    restoreAllVortexBoxes();
    explicitStashTarget = null;
    crossFollowWanted = true;
    resetInnerVisuals();
    ensureVisible();
    return startReturnAnimation(kind);
  }

  // 在 stepReturnJob 完成末尾自动接队列里的下一个
  // （通过包装 finishReturnJob 实现，集中管理，不散落多处）

  /* ---------------- 主页开场引导小剧场：出现 → 引导点「向下探索」→ 四处蹦跶勾引互动 → 安静守候 ---------------- */
  function startIntroSequence() {
    if (reduceMotion || mode === 'disabled') { enterAutonomous(1200); return; }
    cancelIntro();
    callHomeCleanupOnly();
    ensureVisible();
    const startX = Math.max(80, vw() * 0.16);
    const startY = vh() - 70;
    x = startX; y = startY;
    introJob = {
      t0: performance.now(),
      dur: 8600,
      sx: startX, sy: startY,
      lastHopSound: 0,
      paths: [],
      flags: {},
    };
    mode = 'autonomous'; // 在自主态演出，由 introJob 标志屏蔽大脑与偷光标
    wrap.dataset.mode = mode;
    scheduleNextBrain(999999);
    setPose('jump');
    say('!', 1200);
    wake();
  }

  function stepIntroJob(dt, now) {
    const j = introJob;
    if (!j) return;
    const p = (now - j.t0) / j.dur;
    const enterBtn = document.querySelector('[data-hp-enter]');
    const br = enterBtn ? enterBtn.getBoundingClientRect() : null;
    const btnOk = br && br.width > 10 && br.bottom > 80 && br.top < vh() - 60;
    const hoverX = btnOk ? clamp(br.left - 56, 60, vw() - 60) : clamp(vw() * 0.42, 90, vw() - 90);
    const hoverY = btnOk ? clamp(br.top + br.height / 2, 100, vh() - 80) : clamp(vh() * 0.7, 120, vh() - 100);
    hopOffset = 0;

    if (p < 0.14) {
      // 阶段 1：从画面左下「蹦」出来滚进场
      const q = easeOutCubic(p / 0.14);
      x = lerp(j.sx, hoverX - 40, q);
      y = lerp(j.sy, hoverY, q);
      hopOffset = -Math.sin(q * Math.PI) * 110;
      spinDeg = -360 * easeOutCubic(q);
    } else if (p < 0.4) {
      // 阶段 2：在「向下探索作品」按钮左侧蹦蹦跳跳，朝按钮歪头指着 ↓，邀请你点它（绝不挡住按钮！）
      // 注意：即使按钮此刻不在视口（btnOk=false），也留在本阶段原地轻跳，绝不提前跳入阶段 3 造成时间轴错位
      x = hoverX + Math.sin(now * 0.006) * 12;
      y = hoverY + Math.sin(now * 0.012) * 4;
      const bounce = Math.abs(Math.sin(now * 0.009));
      hopOffset = -bounce * 26;
      if (btnOk) {
        if (!j.flags.pointed) {
          j.flags.pointed = true;
          const arrow = propOnDog('<span class="b-intro-point">↓</span>', 'left:-10px;top:-30px;', 'intro');
          j.pointArrow = arrow;
        }
        facing = br.left > x ? -1 : 1;
        leanDeg = facing === -1 ? -8 : 8;
        if (j.pointArrow) {
          j.pointArrow.style.transform = `translateY(${(Math.sin(now * 0.01) * 6).toFixed(1)}px)`;
        }
        if (!j.flags.pulseBtn) { j.flags.pulseBtn = true; say('↓', 1600, true); }
      } else {
        facing = mx >= x ? -1 : 1;
        leanDeg = 0;
      }
    } else if (p < 0.86) {
      // 阶段 3：在首屏空地上活蹦乱跳四处晃荡（3 次大跳 + 原地翻跟斗），让你忍不住想抓它
      if (j.pointArrow) { j.pointArrow.remove(); j.pointArrow = null; }
      if (!j.flags.rompStart) {
        j.flags.rompStart = true;
        j.rx0 = x; j.ry0 = y;
        j.waypoints = [
          { x: clamp(vw() * 0.68, 120, vw() - 120), y: clamp(vh() * 0.68, 140, vh() - 90) },
          { x: clamp(vw() * 0.3, 100, vw() - 100), y: clamp(vh() * 0.78, 140, vh() - 90) },
          { x: clamp(vw() * 0.78, 120, vw() - 120), y: clamp(vh() * 0.58, 140, vh() - 90) },
          { x: clamp(vw() * 0.56, 120, vw() - 120), y: clamp(vh() * 0.74, 140, vh() - 90) },
        ];
        // 若「向下探索作品」按钮就在这些路径点上，横向避开 ±90px 绝不压按钮
        if (btnOk) {
          j.waypoints.forEach((wp) => {
            if (Math.abs(wp.x - (br.left + br.width / 2)) < 140 && Math.abs(wp.y - (br.top + br.height / 2)) < 70) {
              wp.y = clamp(br.top - 86, 120, vh() - 90);
            }
          });
        }
      }
      const q = clamp((p - 0.4) / 0.46, 0, 0.99999);
      const segs = Math.max(1, j.waypoints.length);
      const pos = clamp(q * segs, 0, segs - 0.0001);
      const idx = clamp(Math.floor(pos), 0, segs - 1);
      const t = clamp(pos - idx, 0, 1);
      const from = (idx === 0 ? { x: j.rx0, y: j.ry0 } : j.waypoints[idx - 1]) || { x: x, y: y };
      const to = j.waypoints[idx] || from;
      x = lerp(from.x, to.x, easeInOut(t));
      y = lerp(from.y, to.y, easeInOut(t));
      facing = to.x >= from.x ? -1 : 1;
      hopOffset = -Math.sin(t * Math.PI) * 78;
      spinDeg = -360 * easeInOut(t);
      setPose('jump');
      if (now - j.lastHopSound > 480) {
        j.lastHopSound = now;
        spawnSparkBurst(x, y + 22, '#c8ee58', 4);
      }
    } else {
      // 阶段 4：停在你视线旁边坐下摇尾巴、冒颗爱心，邀请你伸手摸摸
      if (j.pointArrow) { j.pointArrow.remove(); j.pointArrow = null; }
      const restX = clamp(vw() * 0.62, 100, vw() - 100);
      const restY = clamp(vh() * 0.74, 140, vh() - 90);
      const q = (p - 0.86) / 0.14;
      x = lerp(x, restX, Math.min(1, dt * 10));
      y = lerp(y, restY, Math.min(1, dt * 10));
      hopOffset = 0; spinDeg = 0; rot = 0;
      facing = mx >= x ? -1 : 1;
      setPose('sit');
      if (!j.flags.heartSent) {
        j.flags.heartSent = true;
        spawnHearts(x, y - 26, 6, 42);
        setMood('heart', 1800);
        say('♥', 1200, true);
      }
    }

    if (p >= 1) {
      introJob = null;
      propLayer.innerHTML = '';
      clearGroup('intro');
      resetInnerVisuals();
      mode = 'autonomous';
      wrap.dataset.mode = mode;
      setPose('sit');
      setMood('happy', 1200);
      scheduleNextBrain(2200);
      nextAutoEasterAt = performance.now() + 6500; // 引导完 6.5 秒就开始频繁自找乐子
      nextStealAt = Math.min(nextStealAt, performance.now() + 11000); // 过一会儿就来偷叼光标
      persistNow();
    }
  }

  /* ---------------- 启动初始化（严格生命周期矩阵） ----------------
     状态来源 → 当前页面行为：
     1) st.disabled === true                     → 关闭态（显示召回胶囊，不跟随跨页）
     2) st.explicitStash 存在（用户主动丢去埋伏）：
        a. explicitStash === 当前页路径          → 边缘偷看 edge_peek（靠近/点它才破墙出来，互动后缩回）
        b. explicitStash !== 当前页路径          → 本页【不出现小狗】！只显示「它埋伏在XX」小提示，绝不擅自冒出来
     3) 其它（自由跟随模式）                     → 在当前页出现：
        - 主页 `/`：播放「开场引导小剧场」（刚进来时出现→引导向下探索→四处蹦跳→坐旁边冒爱心）
        - 其它页：用快速弧线跳到鼠标附近（0.6s 内落定，随叫随到）
     ---------------------------------------------------------------- */
  function initFromStorage() {
    const st = readState();
    const now = Date.now();
    const fresh = st && now - st.ts < 60 * 60 * 1000;
    const isHome = location.pathname.replace(/^\/personal-homepage/, '') === '/';

    if (st && st.disabled) {
      mode = 'disabled';
      wrap.dataset.mode = 'disabled';
      followAcross = false;
      crossFollowWanted = false;
      wrap.classList.add('is-away');
      wrap.style.opacity = '0';
      shadow.style.opacity = '0';
      recallPill.hidden = false;
      return;
    }

    // 显式跨页埋伏（dropPath 丢进隔壁小屋 / 边缘埋伏指定页）
    const explicitTarget = fresh ? (st.explicitStash || (st.modeTag === 'edge_peek' ? st.stashedPath : null) || (st.stashedPath && st.followAcross === false ? st.stashedPath : null)) : null;
    if (explicitTarget) {
      if (explicitTarget === location.pathname || new URL(explicitTarget, location.origin).pathname === location.pathname) {
        explicitStashTarget = explicitTarget;
        crossFollowWanted = false;
        startEdgePeek(st && st.xRatio > 0.5 ? 'right' : 'left', false);
        return;
      } else {
        // 丢在另一页：本页不冒小狗，显示「去找它」胶囊提示（点「召回」或去那一页才会出来）
        explicitStashTarget = explicitTarget;
        crossFollowWanted = false;
        wrap.dataset.stashTargetPath = explicitTarget;
        mode = 'stashed_remote';
        wrap.dataset.mode = 'stashed_remote';
        wrap.classList.add('is-away');
        wrap.style.opacity = '0';
        shadow.style.opacity = '0';
        refreshStashChip();
        return;
      }
    }

    // 自由跟随模式
    hasInteracted = Boolean(st && st.hasInteracted);
    crossFollowWanted = true;
    followAcross = true;
    const prevRatioX = st && st.xRatio ? st.xRatio : 0.62;
    const prevRatioY = st && st.yRatio ? st.yRatio : 0.62;
    x = clamp(prevRatioX * vw(), 90, vw() - 90);
    y = clamp(prevRatioY * vh(), 110, vh() - 90);
    ensureVisible();
    mode = 'autonomous';
    wrap.dataset.mode = 'autonomous';

    // 主页刷新或首次进来：走开场引导小剧场（延迟 450ms 等首屏版式稳定，绝不挡首屏加载）
    const navType = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0] && performance.getEntriesByType('navigation')[0].type) || 'navigate';
    const cameFromOtherPage = Boolean(st && st.path && st.path !== location.pathname);
    if (isHome && navType !== 'back_forward' && !cameFromOtherPage) {
      later(() => {
        if (mode === 'autonomous' && !document.hidden) startIntroSequence();
      }, 450, 'introBoot');
      return;
    }

    // 其它页面跟随过来：快速跳到鼠标侧旁（若鼠标在页面外则落在视野中央偏右）
    const fromX = x, fromY = y;
    const tx = clamp(mx > 60 && mx < vw() - 60 ? mx + (mx > vw() * 0.65 ? -120 : 120) : vw() * 0.68, 90, vw() - 90);
    const ty = clamp(my > 80 && my < vh() - 80 ? my + 20 : vh() * 0.62, 120, vh() - 90);
    x = fromX; y = fromY;
    startReturnAnimation('arc', { tx, ty });
    nextAutoEasterAt = performance.now() + 8000;
  }

  // 队列续播已内置在 finishReturnJob 中（统一走同一函数引用）

  /* ---------------- 对外 API ---------------- */
  window.__buddyWallBreak = {
    trigger() { if (mode === 'edge_peek') triggerWallBreak(); },
    retreat() { retreatToEdge(); },
  };

  window.__buddyApi = {
    callHome(kind) { return callHome(kind); },
    dropPath(path) {
      const abs = new URL(path, location.origin).pathname;
      explicitStashTarget = abs;
      crossFollowWanted = false;
      return dropPath(path);
    },
    stashHereEdge(side = 'right') {
      crossFollowWanted = false;
      explicitStashTarget = location.pathname;
      startEdgePeek(side, true);
    },
    dropZone(zoneId) { return dropZone(zoneId); },
    enterZone(zoneId) { return enterZone(zoneId); },
    dropTab(tabKey) { return dropTab(tabKey); },
    releaseFromVortex() { if (activeVortexBox) releaseFromVortex(activeVortexBox, null); },
    putInVortex(selector) {
      const box = root.querySelector(selector);
      if (box) return suckIntoVortex(box);
      return false;
    },
    smashOnce() { return smashRandomVisibleLine(true); },
    scrambleOnce() { return scrambleRandomVisibleLine(); },
    restoreText() { restoreAllText(false); },
    setSmashMode(on) {
      if (window.__buddySmashAutoTimer) {
        clearInterval(window.__buddySmashAutoTimer);
        window.__buddySmashAutoTimer = null;
      }
      if (on) {
        const tickSmash = () => {
          if (['in_vortex', 'edge_peek', 'stashed_remote', 'in_room', 'stashed_tab', 'disabled'].includes(mode)) return;
          const lines = getVisibleBreakables();
          if (lines.length) smashLine(lines[0], lines[0].getBoundingClientRect().left + 80, lines[0].getBoundingClientRect().top + 14);
        };
        window.__buddySmashAutoTimer = setInterval(tickSmash, 3600);
        say('♪', 1000);
      } else {
        restoreAllText(true);
      }
    },
    throwTest() {
      cancelIntro();
      const dir = Math.random() > 0.5 ? 1 : -1;
      startThrow(dir * 860, -620, { forceArc: true });
    },
    throwAt(vx0, vy0) { cancelIntro(); startThrow(vx0, vy0, { forceArc: true }); },
    playReturn(kind) {
      cancelIntro();
      if (!kind) {
        kind = nextReturnInOrder();
      }
      // 若当前正在播一个用户点播的回来动画，把新点的排进队列依次看；否则立即开始
      if (returnJob && mode === 'return_arc' && returnJob.kind !== kind) {
        returnQueue.push(kind);
        wake();
        return true;
      }
      if (returnJob && mode === 'return_arc' && returnJob.kind === kind) return true;
      const eff = startReturnAnimation(kind);
      markInteracted();
      return eff;
    },
    playReturnTour() {
      cancelIntro();
      callHomeCleanupOnly();
      returnQueue = RETURN_KINDS.slice();
      drainReturnQueue();
      return RETURN_KINDS.slice();
    },
    returnKinds() { return RETURN_KINDS.slice(); },
    triggerEasterEgg(id) {
      cancelIntro();
      nextAutoEasterAt = performance.now() + 9000;
      return triggerEasterEgg(id || EASTER_IDS[nextAutoEasterIdx++ % EASTER_IDS.length], false);
    },
    easterIds() { return EASTER_IDS.slice(); },
    triggerSteal() {
      cancelIntro();
      releaseCursorSteal(true);
      endEaster();
      ensureVisible();
      if (Math.hypot(mx - x, my - y) > 160) {
        x = clamp(mx - 38, 50, vw() - 50);
        y = clamp(my + 22, 80, vh() - 80);
      }
      wanderTarget = null;
      flight = null;
      flyState = null;
      returnJob = null;
      mode = 'autonomous';
      wrap.dataset.mode = 'autonomous';
      stealState = { phase: 'approach', originX: mx, originY: my, until: performance.now() + 2000 };
      setPose('walk');
      wake();
    },
    openMenu() { openContextMenu(x + 30, y - 10); },
    doPat() { cancelIntro(); doPat(); },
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
        closeAttempts,
        menuLeft: menuEl.hidden ? null : Math.round(parseFloat(menuEl.style.left) || 0),
        menuTop: menuEl.hidden ? null : Math.round(parseFloat(menuEl.style.top) || 0),
        disabled: mode === 'disabled',
        returnKind: returnJob ? returnJob.kind : null,
        returnQueue: returnQueue.slice(),
        lastReturnKind,
        returnHistory: returnHistory.slice(-14).map((r) => r.kind),
        returnOrder: RETURN_KINDS.slice(),
        easterId: easter ? easter.id : null,
        roomId: roomId || null,
        tabDropKey: tabDropKey || null,
        facing,
        squashX,
        squashY,
        rot,
        introActive: Boolean(introJob),
        bellyRubs: Number(wrap.dataset.bellyRubbed || 0),
        isLeavingPage,
        modalPause,
        propsInWrap: propLayer.childElementCount,
        floatingProps: document.querySelectorAll('.b-wall-ring, .b-debris, .b-portal-ring, .b-return-box, .b-ghost, .b-laser-dot, .b-heart-f, .b-dust, .b-spark').length,
        activeTimerGroups: Array.from(RES.keys()).filter((k) => {
          const b = RES.get(k);
          return b && (b.timers.size > 0 || b.anims.size > 0);
        }),
      };
    },
  };

  // 启动
  introJob = null;
  nextAutoEasterAt = performance.now() + 8500;
  initFromStorage();
  render(performance.now());
})();

