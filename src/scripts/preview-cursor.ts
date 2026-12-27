/* ==========================================================================
   预览测试专用取景框（不影响正式页 cursor.js）
   范式：
   - 网页内隐藏系统光标，小方框代表鼠标；不使用 Pointer Lock。
   - 移出窗口 / 切后台 / 失焦 / 按 Esc：立刻隐藏小方框并归还系统光标；重进时直接以当前位置起算，不瞬移。
   - 不可点击文本 / 文本块：四角小框也能贴合，按压保持线上保留的收紧反馈（不套深绿、不瓦解、不延迟），默认不弹预览标签。
   - 可点击按钮 / 链接：悬停吸附 + 明确动作提示（图标 + 文案）；按住深绿压缩、按钮本体同步深绿瓦解纹；松开播放约 0.2s 瓦解外扩释放后再执行跳转。
   - 彻底消灭长按泛白：选区色改为深绿半透明，按钮与卡片禁止文本选中。
   ========================================================================== */

const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const root = document.documentElement;
const layer = document.querySelector<HTMLElement>('[data-pv-cur]');

type TargetKind = 'action' | 'text' | 'none';
type TargetInfo = {
  kind: TargetKind;
  el: HTMLElement;
  label: string;
  icon: string;
  pad: number;
};

const PREF_KEY = 'pv-cursor-enabled';
let enabled = true;
try {
  const saved = localStorage.getItem(PREF_KEY);
  if (saved === '0') enabled = false;
} catch {
  /* ignore */
}

// 文本上的弱提示开关：默认关闭（不显示误导性预览标签），实验页可打开看「不可点击」提示
let textHint = false;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const ACTION_SELECTOR = [
  'button',
  '[role="button"]',
  'summary',
  'a.btn',
  '.btn',
  'a[href]',
  '[data-cur-action]',
  '[data-cur-card]',
  'input[type="checkbox"]',
  'label[for]',
].join(', ');

const TEXT_SELECTOR = [
  '[data-cur-text]',
  '.pv-text-sample',
  '.pv-point-card',
  '.pv-design-card',
  '.pv-belt-cell',
  '.pv-note-card',
  'p',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
].join(', ');

function cleanText(raw: string | null | undefined, max = 16): string {
  const s = (raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function inferIcon(el: HTMLElement, label: string): string {
  if (el instanceof HTMLAnchorElement && el.hasAttribute('download')) return '↓';
  if (el instanceof HTMLAnchorElement && el.target === '_blank') return '↗';
  if (/下载|保存/.test(label)) return '↓';
  if (/播放|预览|试玩|观看/.test(label)) return '▶';
  if (/排序|优先|切到|切换/.test(label)) return '⇅';
  return '→';
}

function stripLeadingIcon(s: string): string {
  return s.replace(/^[▶↓↑↗→←⇅✓✕·–—\s]+/, '').trim() || s;
}

function labelForAction(el: HTMLElement): string {
  const explicit = el.getAttribute('data-cur-action') || el.getAttribute('data-cur-label');
  if (explicit) return cleanText(stripLeadingIcon(explicit), 18);
  if (el.hasAttribute('data-pdf-open')) return '预览 PDF';
  if (el.hasAttribute('download')) return '下载文件';
  if (el instanceof HTMLAnchorElement) {
    const href = el.getAttribute('href') || '';
    const txt = cleanText(el.textContent, 12);
    if (href.startsWith('http') && el.target === '_blank') return txt ? `${txt}` : '新标签打开';
    return txt || '打开';
  }
  return cleanText(el.getAttribute('aria-label') || el.textContent, 14) || '点击';
}

function isHiddenOrDisabled(el: HTMLElement): boolean {
  if (el.matches(':disabled, [aria-disabled="true"], [hidden]')) return true;
  const r = el.getBoundingClientRect();
  return r.width < 6 || r.height < 6 || r.bottom <= 0 || r.top >= window.innerHeight;
}

function resolveTarget(from: Element | null): TargetInfo | null {
  if (!from) return null;
  if (from.closest('input[type="text"], textarea, select, [contenteditable="true"]')) return null;

  // 0) 显式声明不可点击文本（优先级高于外层链接卡片）
  const explicitText = from.closest('[data-cur-text-force]');
  if (explicitText instanceof HTMLElement && !isHiddenOrDisabled(explicitText)) {
    return { kind: 'text', el: explicitText, label: '不可点击', icon: '·', pad: 6 };
  }

  // 1) 显式整卡容器：若点在卡片空白/图片上（非内部小按钮），直接框整张卡
  const cardWrap = from.closest('[data-cur-card]');
  if (cardWrap instanceof HTMLElement && !isHiddenOrDisabled(cardWrap)) {
    const innerBtn = from.closest('button, a, [role="button"]');
    if (!innerBtn || innerBtn === cardWrap || cardWrap.contains(innerBtn) === false) {
      // 若卡片本身是 a/button 或内部未点中更小控件，优先整卡
      if (!innerBtn || innerBtn === cardWrap) {
        const label = labelForAction(cardWrap);
        return { kind: 'action', el: cardWrap, label, icon: inferIcon(cardWrap, label), pad: 7 };
      }
    }
  }

  // 2) 可点击目标
  const action = from.closest(ACTION_SELECTOR);
  if (action instanceof HTMLElement && !isHiddenOrDisabled(action)) {
    // 卡片整体被点击时，若来自卡片内另一个独立按钮，则吸附内部按钮（closest 已保证就近）
    const label = labelForAction(action);
    return {
      kind: 'action',
      el: action,
      label,
      icon: inferIcon(action, label),
      pad: action.classList.contains('btn') || action.classList.contains('pv-seg') ? 5 : 6,
    };
  }

  // 2) 不可点击文本 / 信息块：同样给四角框效果，但不显示可点击预览标签
  const textEl = from.closest(TEXT_SELECTOR);
  if (textEl instanceof HTMLElement && !isHiddenOrDisabled(textEl)) {
    const r = textEl.getBoundingClientRect();
    if (r.width >= 32 && r.height <= 240) {
      return {
        kind: 'text',
        el: textEl,
        label: textHint ? '仅阅读 · 不可点击' : '',
        icon: '–',
        pad: 5,
      };
    }
  }
  return null;
}

if (layer) {
  const corners = [
    layer.querySelector<HTMLElement>('.c0'),
    layer.querySelector<HTMLElement>('.c1'),
    layer.querySelector<HTMLElement>('.c2'),
    layer.querySelector<HTMLElement>('.c3'),
  ];
  const fillEl = layer.querySelector<HTMLElement>('.pv-cur-fill');
  const tagEl = layer.querySelector<HTMLElement>('.pv-cur-tag');
  const tagText = layer.querySelector<HTMLElement>('[data-pv-cur-text]');
  const tagIcon = layer.querySelector<HTMLElement>('[data-pv-cur-icon]');

  let px = -100;
  let py = -100;
  let inside = false;
  let lastMoveAt = 0;
  let geom: { x: number; y: number; w: number; h: number } | null = null;
  let target: TargetInfo | null = null;
  let down = false;
  let downTarget: TargetInfo | null = null;
  let lockUntil = 0;
  let lockRect: { x: number; y: number; w: number; h: number } | null = null;
  let rafId = 0;
  let lastFrame = 0;
  let toastTimer = 0;

  const toastEl = document.createElement('div');
  toastEl.className = 'pv-cur-toast';
  document.body.appendChild(toastEl);

  function showToast(msg: string) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('is-show'), 1800);
  }

  function syncMount() {
    const dlg = document.querySelector('dialog[open]');
    const host = (dlg as HTMLElement | null) || document.body;
    if (layer && layer.parentElement !== host) host.appendChild(layer);
    if (toastEl.parentElement !== host) host.appendChild(toastEl);
  }

  function clearLitClasses() {
    document.querySelectorAll('.is-pv-action-lit, .is-pv-action-press, .is-pv-text-press').forEach((n) => {
      n.classList.remove('is-pv-action-lit', 'is-pv-action-press', 'is-pv-text-press');
    });
  }

  function applyModeClasses() {
    if (!layer) return;
    const t = down ? downTarget : target;
    const kind = t ? t.kind : 'none';
    layer.classList.toggle('is-free', kind === 'none');
    layer.classList.toggle('is-text', kind === 'text');
    layer.classList.toggle('is-targeting', kind !== 'none');
    layer.classList.toggle('is-down', down);
    layer.classList.toggle('is-press-action', down && kind === 'action');
    layer.classList.toggle('is-press-text', down && kind === 'text');
  }

  function leavePage() {
    inside = false;
    down = false;
    downTarget = null;
    target = null;
    geom = null;
    lockUntil = 0;
    lockRect = null;
    root.classList.remove('pv-cursor-in');
    layer?.classList.remove('is-targeting', 'is-down', 'is-press-action', 'is-press-text');
    if (tagEl) tagEl.hidden = true;
    clearLitClasses();
    window.dispatchEvent(new CustomEvent('pv-cursor-visibility', { detail: { inside: false } }));
  }

  function enterPage(x: number, y: number) {
    if (!enabled || !finePointer.matches) return;
    px = x;
    py = y;
    inside = true;
    lastMoveAt = performance.now();
    geom = null;
    target = resolveTarget(document.elementFromPoint(x, y));
    downTarget = down ? target : null;
    root.classList.add('pv-cursor-in');
    syncMount();
    applyModeClasses();
    wake();
    window.dispatchEvent(new CustomEvent('pv-cursor-visibility', { detail: { inside: true } }));
  }

  function computeGoal(): { x: number; y: number; w: number; h: number } {
    if (performance.now() < lockUntil && lockRect) return lockRect;
    const t = down ? downTarget : target;
    if (t && t.el.isConnected) {
      const r = t.el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        if (t.kind === 'action') {
          const pad = down ? Math.max(2, t.pad - 3) : t.pad;
          const h = (r.height + pad * 2) * (down ? 0.84 : 1);
          const yShift = down ? (r.height + pad * 2 - h) * 0.72 : 0;
          return { x: r.left - pad, y: r.top - pad + yShift, w: r.width + pad * 2, h };
        }
        // 文本按压：保持现在线上保留的轻微内收（pad 4->2，高度不压缩）
        const pad = down ? 2 : t.pad;
        return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
      }
    }
    // 自由小方框：22x22 跟随鼠标中心
    const s = down ? 17 : 22;
    return { x: px - s / 2, y: py - s / 2, w: s, h: s };
  }

  function paint(now: number) {
    rafId = 0;
    if (!inside || !enabled || !finePointer.matches || document.hidden) {
      leavePage();
      return;
    }

    // 视口边缘与失活超时兜底：鼠标已经离开窗口但没触发 mouseout 时（如快速甩出），也能归还系统光标
    if (px <= 0.5 || py <= 0.5 || px >= window.innerWidth - 0.5 || py >= window.innerHeight - 0.5) {
      leavePage();
      return;
    }

    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0.016;
    lastFrame = now;

    // 目标有效性复检
    if (target && (!target.el.isConnected || isHiddenOrDisabled(target.el))) {
      target = resolveTarget(document.elementFromPoint(px, py));
      applyModeClasses();
    }
    if (down && downTarget && !downTarget.el.isConnected) downTarget = null;

    const goal = computeGoal();
    if (!geom) geom = { ...goal };
    const k = reducedMotion.matches ? 1 : 1 - Math.exp(-34 * dt);
    for (const p of ['x', 'y', 'w', 'h'] as const) {
      geom[p] += (goal[p] - geom[p]) * k;
      if (Math.abs(goal[p] - geom[p]) < 0.08) geom[p] = goal[p];
    }

    // 四角坐标
    const x0 = geom.x;
    const y0 = geom.y;
    const x1 = geom.x + geom.w;
    const y1 = geom.y + geom.h;
    const pts = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    corners.forEach((c, i) => {
      if (c) c.style.transform = `translate3d(${pts[i][0].toFixed(2)}px, ${pts[i][1].toFixed(2)}px, 0)`;
    });

    if (fillEl) {
      fillEl.style.width = `${geom.w.toFixed(2)}px`;
      fillEl.style.height = `${geom.h.toFixed(2)}px`;
      fillEl.style.left = `${geom.x.toFixed(2)}px`;
      fillEl.style.top = `${geom.y.toFixed(2)}px`;
    }

    // 元素高亮态
    const activeT = down ? downTarget : target;
    document.querySelectorAll('.is-pv-action-lit, .is-pv-action-press, .is-pv-text-press').forEach((n) => {
      if (!activeT || n !== activeT.el) {
        n.classList.remove('is-pv-action-lit', 'is-pv-action-press', 'is-pv-text-press');
      }
    });
    if (activeT) {
      if (activeT.kind === 'action') {
        activeT.el.classList.add(down ? 'is-pv-action-press' : 'is-pv-action-lit');
        activeT.el.classList.remove('is-pv-text-press');
      } else if (down) {
        activeT.el.classList.add('is-pv-text-press');
      }
    }

    // 提示标签：可点击常驻显示动作；不可点击默认隐藏（开关打开时淡色显示「不可点击」）
    const showLabel =
      activeT &&
      ((activeT.kind === 'action' && Boolean(activeT.label)) || (activeT.kind === 'text' && textHint));
    if (showLabel && tagEl && tagText && tagIcon) {
      const text = activeT.kind === 'action' && down ? `${activeT.label} · 松开` : activeT.label;
      if (tagText.textContent !== text) tagText.textContent = text;
      if (tagIcon.textContent !== activeT.icon) tagIcon.textContent = activeT.icon;
      tagEl.classList.toggle('is-muted', activeT.kind === 'text');
      tagEl.hidden = false;
      const lw = tagEl.offsetWidth || 120;
      const lh = tagEl.offsetHeight || 28;
      let lx = Math.max(10, Math.min(window.innerWidth - lw - 10, geom.x + geom.w - lw + 4));
      let ly = y0 - lh - 10;
      if (ly < 72) ly = y1 + 12;
      tagEl.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
    } else if (tagEl) {
      tagEl.hidden = true;
    }

    const settled =
      Math.abs(goal.x - geom.x) < 0.12 &&
      Math.abs(goal.y - geom.y) < 0.12 &&
      Math.abs(goal.w - geom.w) < 0.12 &&
      Math.abs(goal.h - geom.h) < 0.12 &&
      now >= lockUntil;

    if (!settled || now < lockUntil) {
      rafId = window.requestAnimationFrame(paint);
    } else {
      lastFrame = 0;
      rafId = window.requestAnimationFrame(paint); // 持续低频保活以处理锁定到期与越界兜底
    }
  }

  function wake() {
    if (!rafId && inside) rafId = window.requestAnimationFrame(paint);
  }

  /* ---------- 瓦解外扩释放动效（约 0.2s） ---------- */
  function playBurst(rect: { x: number; y: number; w: number; h: number }) {
    if (!layer) return;
    const host = layer.parentElement || document.body;
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;

    // 1) 虚线外扩环
    const ring = document.createElement('div');
    ring.className = 'pv-burst-ring';
    ring.style.left = `${rect.x - 4}px`;
    ring.style.top = `${rect.y - 4}px`;
    ring.style.width = `${rect.w + 8}px`;
    ring.style.height = `${rect.h + 8}px`;
    host.appendChild(ring);

    // 2) 四个角标向外飞散
    const cornersSpec = [
      { x: rect.x - 4, y: rect.y - 4, dx: -26, dy: -20, b: 'border-top-width:2px;border-left-width:2px;' },
      { x: rect.x + rect.w - 8, y: rect.y - 4, dx: 26, dy: -20, b: 'border-top-width:2px;border-right-width:2px;' },
      { x: rect.x + rect.w - 8, y: rect.y + rect.h - 8, dx: 26, dy: 20, b: 'border-bottom-width:2px;border-right-width:2px;' },
      { x: rect.x - 4, y: rect.y + rect.h - 8, dx: -26, dy: 20, b: 'border-bottom-width:2px;border-left-width:2px;' },
    ];
    cornersSpec.forEach((c) => {
      const el = document.createElement('i');
      el.className = 'pv-burst-corner';
      el.style.cssText += c.b;
      host.appendChild(el);
      el.animate(
        [
          { transform: `translate(${c.x}px, ${c.y}px) rotate(0deg)`, opacity: 1 },
          { transform: `translate(${c.x + c.dx}px, ${c.y + c.dy}px) rotate(${c.dx > 0 ? 28 : -28}deg)`, opacity: 0 },
        ],
        { duration: 230, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
      ).onfinish = () => el.remove();
    });

    // 3) 细碎屑微粒向外释放（“小小的瓦解感”）
    for (let i = 0; i < 12; i += 1) {
      const a = (Math.PI * 2 * i) / 12 + (i % 2) * 0.2;
      const dist = 30 + (i % 3) * 14;
      const bit = document.createElement('i');
      bit.className = 'pv-burst-bit';
      if (i % 2 === 0) bit.style.background = '#2e7d46';
      host.appendChild(bit);
      const sx = cx + Math.cos(a) * rect.w * 0.42;
      const sy = cy + Math.sin(a) * rect.h * 0.38;
      bit.animate(
        [
          { transform: `translate(${sx}px, ${sy}px) scale(1)`, opacity: 0.95 },
          { transform: `translate(${sx + Math.cos(a) * dist}px, ${sy + Math.sin(a) * dist}px) scale(0.3)`, opacity: 0 },
        ],
        { duration: 210 + (i % 3) * 20, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
      ).onfinish = () => bit.remove();
    }

    window.setTimeout(() => ring.remove(), 260);
    window.dispatchEvent(new CustomEvent('pv-cursor-burst', { detail: rect }));
  }

  /* ---------- 事件绑定 ---------- */
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      // 刚移回窗口（如移出窗口后鼠标悬在浏览器边框 / 标签页外）：直接忽略
      if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
        if (inside) leavePage();
        return;
      }
      const wasInside = inside;
      px = e.clientX;
      py = e.clientY;
      lastMoveAt = performance.now();
      if (!inside) {
        enterPage(px, py);
        return;
      }
      if (!enabled) return;
      if (!wasInside) return;
      const under = document.elementFromPoint(px, py);
      const next = resolveTarget(under);
      const changed = (next?.el || null) !== (target?.el || null) || (next?.kind || 'none') !== (target?.kind || 'none');
      target = next;
      if (changed) applyModeClasses();
      wake();
    },
    { passive: true },
  );

  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      if (!enabled || !finePointer.matches) return;
      px = e.clientX;
      py = e.clientY;
      if (!inside) enterPage(px, py);
      down = true;
      downTarget = target || resolveTarget(document.elementFromPoint(px, py));
      applyModeClasses();
      wake();
      window.dispatchEvent(
        new CustomEvent('pv-cursor-down', {
          detail: { kind: downTarget ? downTarget.kind : 'none', label: downTarget?.label || '' },
        }),
      );
    },
    { passive: true },
  );

  window.addEventListener(
    'pointerup',
    () => {
      if (!down) return;
      down = false;
      downTarget = null;
      applyModeClasses();
      wake();
    },
    { passive: true },
  );

  // 捕获阶段拦截可点击跳转：先播约 0.2s 瓦解外扩动效，再执行跳转
  document.addEventListener(
    'click',
    (e) => {
      const me = e as MouseEvent;
      if (me.button !== 0 || me.metaKey || me.ctrlKey || me.shiftKey || me.altKey) return;
      if (!enabled || !inside || !finePointer.matches || me.detail === 0) return;
      const origin = me.target as Element | null;
      if (!origin) return;

      // 显式要求不延迟/不拦截的元素（如页面内演示开关之外的纯本地切换也可播动效，但不拦默认行为）
      const el = origin.closest(ACTION_SELECTOR);
      if (!(el instanceof HTMLElement)) return;
      if (el.hasAttribute('data-no-cur-delay') && el.tagName !== 'BUTTON') return;

      const t = target && target.el === el ? target : resolveTarget(el);
      const rect = el.getBoundingClientRect();
      const r = { x: rect.left, y: rect.top, w: rect.width, h: rect.height };

      if (el.hasAttribute('data-no-cur-delay') && el.tagName === 'BUTTON') {
        // 开关类按钮同样给瓦解散开，只是不拦截其本地业务
        playBurst(r);
        lockUntil = performance.now() + 230;
        lockRect = { x: r.x, y: r.y + 6, w: r.w, h: r.h * 0.84 };
        wake();
        return;
      }

      // 下载类链接：同步触发浏览器下载，当前页原地播瓦解动效
      if (el instanceof HTMLAnchorElement && el.hasAttribute('download')) {
        playBurst(r);
        showToast('已开始下载 · 瓦解反馈完成');
        return;
      }

      // 新标签外链：同步 window.open 防拦截，当前页播放瓦解动效，方便用户反复试手感
      if (el instanceof HTMLAnchorElement && el.target === '_blank') {
        const url = el.href;
        if (url && !url.startsWith('javascript:')) {
          e.preventDefault();
          e.stopPropagation();
          window.open(url, '_blank', 'noopener');
          playBurst(r);
          lockUntil = performance.now() + 230;
          lockRect = { x: r.x, y: r.y + 6, w: r.w, h: r.h * 0.84 };
          wake();
          showToast('已在新标签打开 · 本页完成 0.2s 瓦解动效');
          window.dispatchEvent(new CustomEvent('pv-cursor-nav', { detail: { mode: 'new-tab', url } }));
        }
        return;
      }

      // 同页链接跳转（排除页内 # 锚点平滑滚动，锚点也播动效但立即滚）
      if (el instanceof HTMLAnchorElement) {
        const rawHref = el.getAttribute('href') || '';
        if (!rawHref || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
          playBurst(r);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        playBurst(r);
        lockUntil = performance.now() + 240;
        lockRect = { x: r.x, y: r.y + 6, w: r.w, h: r.h * 0.84 };
        wake();
        if (rawHref.startsWith('#')) {
          const targetEl = document.querySelector(rawHref);
          targetEl?.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
          window.dispatchEvent(new CustomEvent('pv-cursor-nav', { detail: { mode: 'anchor', url: rawHref } }));
        } else {
          const url = el.href;
          window.dispatchEvent(new CustomEvent('pv-cursor-nav', { detail: { mode: 'delay-nav', url } }));
          window.setTimeout(() => {
            window.location.assign(url);
          }, 210);
        }
        return;
      }

      // button 等：直接播瓦解动效，不延迟其业务逻辑（页面内自行处理）
      playBurst(r);
      lockUntil = performance.now() + 230;
      lockRect = { x: r.x, y: r.y + 6, w: r.w, h: r.h * 0.84 };
      wake();
      window.dispatchEvent(new CustomEvent('pv-cursor-nav', { detail: { mode: 'button' } }));
      void t;
    },
    true,
  );

  // 移出窗口 / 失焦 / 切后台：立刻归还系统光标
  document.addEventListener(
    'mouseout',
    (e) => {
      if (!e.relatedTarget) leavePage();
    },
    { passive: true },
  );
  root.addEventListener('mouseleave', leavePage, { passive: true });
  root.addEventListener('pointerleave', (e) => {
    if (!e.pointerType || e.pointerType === 'mouse') leavePage();
  });
  window.addEventListener('mouseleave', leavePage, { passive: true });
  window.addEventListener('blur', leavePage);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leavePage();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      leavePage();
      showToast('已按 Esc 退出取景框，移动鼠标即可重新进入');
    }
  });
  document.addEventListener('fullscreenchange', leavePage);

  // 低耗时兜底巡检：长时间没收到移动但坐标在边缘外、或滚动了但目标变化时重算
  window.setInterval(() => {
    if (!inside) return;
    if (px <= 0 || py <= 0 || px >= window.innerWidth || py >= window.innerHeight) leavePage();
  }, 400);

  window.addEventListener('scroll', () => {
    if (inside && target) wake();
  }, { passive: true });

  window.addEventListener('resize', () => {
    if (inside && (px >= window.innerWidth || py >= window.innerHeight)) leavePage();
  });

  // 弹窗开关时把光标层挂进 top layer
  const mo = new MutationObserver(() => {
    if (inside) {
      syncMount();
      wake();
    }
  });
  mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });

  finePointer.addEventListener('change', (e) => {
    if (!e.matches) leavePage();
  });

  /* ---------- 暴露给测试页底部开关控制 ---------- */
  const api = {
    setEnabled(next: boolean) {
      enabled = next;
      try {
        localStorage.setItem(PREF_KEY, enabled ? '1' : '0');
      } catch {
        /* ignore */
      }
      if (!enabled) leavePage();
      else showToast('移动鼠标进入网页即启用取景框');
      window.dispatchEvent(new CustomEvent('pv-cursor-enabled', { detail: { enabled } }));
    },
    isEnabled: () => enabled,
    setTextHint(next: boolean) {
      textHint = next;
      if (inside) {
        target = resolveTarget(document.elementFromPoint(px, py));
        applyModeClasses();
        wake();
      }
    },
    getTextHint: () => textHint,
  };
  (window as unknown as { __pvCursor?: typeof api }).__pvCursor = api;
}
