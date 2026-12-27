/* ==========================================================================
   预览测试专用取景框 v3（只在 /preview/ 下加载，正式页不加载）
   规则（按用户最新裁定）：
   1. 系统鼠标一直存在：取景框只是叠加在系统鼠标周围的预览效果，绝不隐藏或替代鼠标，不用 Pointer Lock。
   2. 常态是绿色的框：四角绿色角标 + 吸附元素时细虚线绿框（无边底填充，绝无底板色块、绝无迷彩噪点）。
   3. 按住（pointerdown）语义：
      - 可点击按钮/链接 → 变成正确的鲜绿色（点击有效果），框轻收，干净利落。
      - 不可点击文本/空白 → 变成白色（点击没有效果），保持原样收紧。
   4. 松开：可点击目标给约 0.2s 角标向外弹开的释放反馈（纯视觉、不拦截事件、绝不延迟跳转）。
      真实链接与真实业务一律立即执行，零阻塞。
   5. 下载保护：实验区内所有 download 链接必须经确认弹层；已下载过同一文件会提示「确认再次下载」；
      任何情况下同一时间只允许触发一次浏览器下载，绝不连下多份。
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
  isDownload?: boolean;
};

const PREF_KEY = 'pv-cursor-enabled-v3';
let enabled = true;
try {
  const saved = localStorage.getItem(PREF_KEY);
  if (saved === '0') enabled = false;
} catch {
  /* ignore */
}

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

function cleanText(raw: string | null | undefined, max = 18): string {
  const s = (raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function stripLeadingIcon(s: string): string {
  return s.replace(/^[▶↓↑↗→←⇅✓✕·–—\s]+/, '').trim() || s;
}

function inferIcon(el: HTMLElement, label: string): string {
  if (el instanceof HTMLAnchorElement && el.hasAttribute('download')) return '↓';
  if (el instanceof HTMLAnchorElement && el.target === '_blank') return '↗';
  if (/下载|保存/.test(label)) return '↓';
  if (/播放|预览|试玩|观看/.test(label)) return '▶';
  if (/排序|优先|切到|切换|换/.test(label)) return '⇅';
  return '→';
}

function labelForAction(el: HTMLElement): string {
  const explicit = el.getAttribute('data-cur-action') || el.getAttribute('data-cur-label');
  if (explicit) return cleanText(stripLeadingIcon(explicit), 18);
  if (el.hasAttribute('data-pdf-open')) return '预览 PDF';
  if (el.hasAttribute('download')) return '下载文件（先确认）';
  if (el instanceof HTMLAnchorElement) {
    const txt = cleanText(el.textContent, 12);
    if (el.target === '_blank') return txt || '新标签打开';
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
  if (from.closest('input:not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"]')) {
    return null;
  }

  // 0) 显式声明为可点击或纯文本
  const forceText = from.closest('[data-cur-text-force]');
  if (forceText instanceof HTMLElement && !isHiddenOrDisabled(forceText)) {
    return { kind: 'text', el: forceText, label: '', icon: '', pad: 6 };
  }

  // 1) 显式整卡
  const cardWrap = from.closest('[data-cur-card]');
  if (cardWrap instanceof HTMLElement && !isHiddenOrDisabled(cardWrap)) {
    const innerBtn = from.closest('button, a, [role="button"]');
    if (!innerBtn || innerBtn === cardWrap) {
      const label = labelForAction(cardWrap);
      return {
        kind: 'action',
        el: cardWrap,
        label,
        icon: inferIcon(cardWrap, label),
        pad: 7,
        isDownload: cardWrap instanceof HTMLAnchorElement && cardWrap.hasAttribute('download'),
      };
    }
  }

  // 2) 可点击
  const action = from.closest(ACTION_SELECTOR);
  if (action instanceof HTMLElement && !isHiddenOrDisabled(action)) {
    const label = labelForAction(action);
    const isDownload = action instanceof HTMLAnchorElement && action.hasAttribute('download');
    return {
      kind: 'action',
      el: action,
      label: isDownload && !action.getAttribute('data-cur-action') ? '下载（需确认）' : label,
      icon: inferIcon(action, label),
      pad: 5,
      isDownload,
    };
  }

  // 3) 不可点击文本：也有绿框贴住（用户原话：“观察四角会贴住文字块，我本身要的点击也是这样贴住的”）
  const textEl = from.closest(TEXT_SELECTOR);
  if (textEl instanceof HTMLElement && !isHiddenOrDisabled(textEl)) {
    const r = textEl.getBoundingClientRect();
    if (r.width >= 32 && r.height <= 240) {
      return {
        kind: 'text',
        el: textEl,
        label: textHint ? '不可点击' : '',
        icon: '',
        pad: 6,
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
  const edgeEl = layer.querySelector<HTMLElement>('.pv-cur-fill');
  const tagEl = layer.querySelector<HTMLElement>('.pv-cur-tag');
  const tagText = layer.querySelector<HTMLElement>('[data-pv-cur-text]');
  const tagIcon = layer.querySelector<HTMLElement>('[data-pv-cur-icon]');

  let px = -100;
  let py = -100;
  let inside = false;
  let geom: { x: number; y: number; w: number; h: number } | null = null;
  let target: TargetInfo | null = null;
  let down = false;
  let downTarget: TargetInfo | null = null;
  let burstUntil = 0;
  let burstOrigin: { x: number; y: number; w: number; h: number } | null = null;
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
    toastTimer = window.setTimeout(() => toastEl.classList.remove('is-show'), 1700);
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
    layer.classList.toggle('is-press-text', down && (kind === 'text' || kind === 'none'));
  }

  function leavePage() {
    inside = false;
    down = false;
    downTarget = null;
    target = null;
    geom = null;
    burstUntil = 0;
    root.classList.remove('pv-cursor-in');
    layer?.classList.remove(
      'is-targeting',
      'is-down',
      'is-press-action',
      'is-press-text',
      'is-releasing',
      'is-release-action',
    );
    if (tagEl) tagEl.hidden = true;
    clearLitClasses();
    window.dispatchEvent(new CustomEvent('pv-cursor-visibility', { detail: { inside: false } }));
  }

  function enterPage(x: number, y: number) {
    if (!enabled || !finePointer.matches) return;
    px = x;
    py = y;
    inside = true;
    geom = null;
    target = resolveTarget(document.elementFromPoint(x, y));
    root.classList.add('pv-cursor-in');
    applyModeClasses();
    wake();
    window.dispatchEvent(new CustomEvent('pv-cursor-visibility', { detail: { inside: true } }));
  }

  function computeGoal(): { x: number; y: number; w: number; h: number } {
    if (performance.now() < burstUntil && burstOrigin) {
      // 松开后的释放态：200ms 内平滑向外弹开再收回，无阻塞
      const prog = Math.min(1, Math.max(0, 1 - (burstUntil - performance.now()) / 210));
      const grow = 18 * Math.sin(Math.PI * prog);
      return {
        x: burstOrigin.x - grow,
        y: burstOrigin.y - grow,
        w: burstOrigin.w + grow * 2,
        h: burstOrigin.h + grow * 2,
      };
    }
    const t = down ? downTarget : target;
    if (t && t.el.isConnected) {
      const r = t.el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        // 与线上保留版一致：按住内收 pad 减 3，不压扁高度
        const pad = down ? Math.max(2, t.pad - 3) : t.pad;
        return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
      }
    }
    const s = down ? 19 : 26;
    return { x: px - s / 2, y: py - s / 2, w: s, h: s };
  }

  function paint(now: number) {
    rafId = 0;
    if (!inside || !enabled || !finePointer.matches || document.hidden) {
      leavePage();
      return;
    }
    // 移出窗口边缘即收起取景框（系统鼠标本来就在，始终可自由离开）
    if (px <= 0.5 || py <= 0.5 || px >= window.innerWidth - 0.5 || py >= window.innerHeight - 0.5) {
      leavePage();
      return;
    }

    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0.016;
    lastFrame = now;

    if (target && (!target.el.isConnected || isHiddenOrDisabled(target.el))) {
      target = resolveTarget(document.elementFromPoint(px, py));
      applyModeClasses();
    }
    if (down && downTarget && !downTarget.el.isConnected) downTarget = null;

    const goal = computeGoal();
    if (!geom) geom = { ...goal };
    const k = reducedMotion.matches ? 1 : 1 - Math.exp(-26 * dt);
    for (const p of ['x', 'y', 'w', 'h'] as const) {
      geom[p] += (goal[p] - geom[p]) * k;
      if (Math.abs(goal[p] - geom[p]) < 0.08) geom[p] = goal[p];
    }

    const x0 = geom.x;
    const y0 = geom.y;
    const x1 = geom.x + geom.w;
    const y1 = geom.y + geom.h;
    const cw = corners[0]?.offsetWidth || 10;
    const ch = corners[0]?.offsetHeight || 10;
    const pts = [
      [x0, y0],
      [x1 - cw, y0],
      [x1 - cw, y1 - ch],
      [x0, y1 - ch],
    ];
    corners.forEach((c, i) => {
      if (c) c.style.transform = `translate3d(${pts[i][0].toFixed(2)}px, ${pts[i][1].toFixed(2)}px, 0)`;
    });

    // 细虚线边（只画线，无底色填充）
    if (edgeEl) {
      edgeEl.style.left = `${geom.x.toFixed(2)}px`;
      edgeEl.style.top = `${geom.y.toFixed(2)}px`;
      edgeEl.style.width = `${geom.w.toFixed(2)}px`;
      edgeEl.style.height = `${geom.h.toFixed(2)}px`;
    }

    // 不点亮、不改底色，绝不给元素套底板/迷彩
    clearLitClasses();

    // 标签只在可点击目标上出现
    const activeT = down ? downTarget : target;
    const showLabel = Boolean(activeT && activeT.kind === 'action' && activeT.label && performance.now() >= burstUntil);
    if (showLabel && tagEl && tagText && tagIcon && activeT) {
      const text = down && activeT.kind === 'action' ? `${activeT.label} ✓` : activeT.label;
      if (tagText.textContent !== text) tagText.textContent = text;
      if (tagIcon.textContent !== activeT.icon) tagIcon.textContent = activeT.icon;
      tagEl.classList.remove('is-muted');
      tagEl.hidden = false;
      const lw = tagEl.offsetWidth || 120;
      const lh = tagEl.offsetHeight || 30;
      let lx = Math.max(10, Math.min(window.innerWidth - lw - 10, geom.x));
      let ly = y0 - lh - 10;
      // 放在角标上方，避开鼠标箭头本身（系统鼠标在 geom 附近）
      if (ly < 68) ly = y1 + 12;
      tagEl.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
    } else if (tagEl) {
      tagEl.hidden = true;
    }

    if (performance.now() < burstUntil || Math.abs(goal.x - geom.x) > 0.12 || Math.abs(goal.y - geom.y) > 0.12) {
      rafId = window.requestAnimationFrame(paint);
    } else {
      lastFrame = 0;
      rafId = window.requestAnimationFrame(paint);
    }
  }

  function wake() {
    if (!rafId && inside) rafId = window.requestAnimationFrame(paint);
  }

  /* ---------- 松开的释放反馈：只在原框上让四角向外弹 0.2s，纯视觉、绝不拦截跳转 ---------- */
  function triggerReleaseVisual(el: HTMLElement | null) {
    if (!layer) return;
    const r = el && el.isConnected ? el.getBoundingClientRect() : null;
    burstOrigin = r ? { x: r.left - 5, y: r.top - 5, w: r.width + 10, h: r.height + 10 } : null;
    burstUntil = performance.now() + 210;
    layer.classList.add('is-releasing');
    if (r) layer.classList.add('is-release-action');
    window.setTimeout(() => {
      layer.classList.remove('is-releasing', 'is-release-action');
      burstOrigin = null;
      wake();
    }, 215);
    window.dispatchEvent(new CustomEvent('pv-cursor-burst', { detail: r }));
    wake();
  }

  /* ---------- 下载保护：全局唯一弹窗 + 单次下载锁 ---------- */
  const downloadedFiles = new Map<string, { name: string; at: number }>();
  let confirmOpen = false;

  function ensureDownloadDialog(): HTMLDialogElement {
    let dlg = document.querySelector<HTMLDialogElement>('[data-pv-dl-dialog]');
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.setAttribute('data-pv-dl-dialog', '');
    dlg.className = 'pv-dl-dialog';
    dlg.innerHTML = `
      <div class="pv-dl-box">
        <p class="pv-dl-kicker">下载确认</p>
        <h3 data-pv-dl-title>确认下载这份文件吗？</h3>
        <p class="pv-dl-desc" data-pv-dl-desc></p>
        <div class="pv-dl-actions">
          <button type="button" class="btn btn-ghost" data-pv-dl-cancel>取消</button>
          <button type="button" class="btn btn-primary" data-pv-dl-ok>确认下载（仅此 1 份）</button>
        </div>
      </div>
    `;
    document.body.appendChild(dlg);
    return dlg;
  }

  function askDownload(url: string, filename: string) {
    if (confirmOpen) {
      showToast('请先处理当前的下载确认框');
      return;
    }
    const dlg = ensureDownloadDialog();
    const prev = downloadedFiles.get(url);
    const title = dlg.querySelector<HTMLElement>('[data-pv-dl-title]');
    const desc = dlg.querySelector<HTMLElement>('[data-pv-dl-desc]');
    const okBtn = dlg.querySelector<HTMLButtonElement>('[data-pv-dl-ok]');
    const cancelBtn = dlg.querySelector<HTMLButtonElement>('[data-pv-dl-cancel]');

    if (title) title.textContent = prev ? '确认再次下载这份文件吗？' : '确认下载这份文件吗？';
    if (desc) {
      desc.textContent = prev
        ? `你在 ${new Date(prev.at).toLocaleTimeString('zh-CN', { hour12: false })} 已经下载过「${prev.name}」。是否再下载 1 份？系统已锁定防连发，确认后只会下载 1 份。`
        : `文件：${filename}。点击「确认下载」只会触发一次下载，不会连续蹦出多份。`;
    }

    let settled = false;
    const cleanup = () => {
      confirmOpen = false;
      settled = true;
      if (dlg.open) dlg.close();
      okBtn?.removeEventListener('click', onOk);
      cancelBtn?.removeEventListener('click', onCancel);
      dlg.removeEventListener('cancel', onNativeCancel);
    };
    const onOk = () => {
      if (settled) return;
      settled = true;
      cleanup();
      triggerReleaseVisual(null);
      performSingleDownload(url, filename);
    };
    const onCancel = () => {
      cleanup();
      showToast('已取消下载，没有产生任何文件');
    };
    const onNativeCancel = (e: Event) => {
      e.preventDefault();
      onCancel();
    };

    okBtn?.addEventListener('click', onOk);
    cancelBtn?.addEventListener('click', onCancel);
    dlg.addEventListener('cancel', onNativeCancel);
    confirmOpen = true;
    dlg.showModal();
  }

  let downloadInFlight = false;
  function performSingleDownload(url: string, filename: string) {
    if (downloadInFlight) {
      showToast('正在下载中，请勿重复点击');
      return;
    }
    downloadInFlight = true;
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('data-pv-internal-dl', '1');
    a.download = filename || '';
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => a.remove(), 1000);
    downloadedFiles.set(url, { name: filename || url.split('/').pop() || url, at: Date.now() });
    window.setTimeout(() => {
      downloadInFlight = false;
    }, 1500);
    showToast(`已发起下载（仅 1 份）：${filename || '文件'}`);
    window.dispatchEvent(new CustomEvent('pv-single-download', { detail: { url, filename } }));
  }

  /* ---------- 事件绑定 ---------- */
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
        if (inside) leavePage();
        return;
      }
      px = e.clientX;
      py = e.clientY;
      if (!inside) {
        enterPage(px, py);
        return;
      }
      if (!enabled) return;
      const next = resolveTarget(document.elementFromPoint(px, py));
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
    (e) => {
      if (!down) return;
      const dt = downTarget;
      down = false;
      downTarget = null;
      applyModeClasses();
      // 松开在可点击上：视觉反馈立即播放；若这个 click 马上要真跳转/下载，真实动作照常立即执行不延迟
      if (e.button === 0 && inside) {
        const under = document.elementFromPoint(e.clientX, e.clientY);
        const el = under ? under.closest(ACTION_SELECTOR) : null;
        if (dt && dt.kind === 'action' && el instanceof HTMLElement) {
          triggerReleaseVisual(el);
        }
      }
      wake();
    },
    { passive: true },
  );

  // click：除了「拦截真实 download 链接改走确认弹窗」以外，绝不拦截任何跳转，零延迟
  document.addEventListener(
    'click',
    (e) => {
      const me = e as MouseEvent;
      if (me.button !== 0 || me.metaKey || me.ctrlKey || me.shiftKey || me.altKey) return;
      const origin = me.target as Element | null;
      if (!origin) return;

      // 程序内部已确认过的下载直通放行（不再触发确认框）
      const internal = origin.closest('a[data-pv-internal-dl]');
      if (internal) return;

      const dlLink = origin.closest('a[download]');
      if (dlLink instanceof HTMLAnchorElement) {
        // 非用户真实点击（脚本自动触发）且不是真实键盘/辅助技术激活（detail===0 且非 keyboard）：
        // 测试脚本用 el.click() 模拟时 isTrusted=false，这里仅拦截 detail===1 的真实鼠标点击或键盘激活；
        // 但为防页内任何程序自动弹下载，非内部标记的 download 链接统一拦截确认。
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        askDownload(dlLink.href, dlLink.getAttribute('download') || '');
        return;
      }

      // 其它所有链接（站内/站外/锚点）直接让浏览器原生处理，完全无阻塞延迟
    },
    true,
  );

  // 移出窗口 / 切后台
  document.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget) leavePage();
  }, { passive: true });
  root.addEventListener('mouseleave', leavePage, { passive: true });
  window.addEventListener('mouseleave', leavePage, { passive: true });
  window.addEventListener('blur', leavePage);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leavePage();
  });
  document.addEventListener('fullscreenchange', leavePage);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') leavePage();
  });

  finePointer.addEventListener('change', (e) => {
    if (!e.matches) leavePage();
  });

  const api = {
    setEnabled(next: boolean) {
      enabled = next;
      try {
        localStorage.setItem(PREF_KEY, enabled ? '1' : '0');
      } catch {
        /* ignore */
      }
      if (!enabled) leavePage();
      else showToast('取景框已开启（系统鼠标会保留）');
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
    /** 给页面内演示按钮用：点击时触发一次 0.2s 视觉释放（不影响任何跳转） */
    pulseRelease: (el?: HTMLElement | null) => triggerReleaseVisual(el || null),
    downloadUrlOnce: (url: string, name: string) => askDownload(url, name),
  };
  (window as unknown as { __pvCursor?: typeof api }).__pvCursor = api;
}
