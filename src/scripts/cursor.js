/* =========================================================
   Cursor system · 背景光场 + 按钮取景框
   - 系统原生鼠标始终可见，不隐藏、不锁住指针；
   - 背景光场在内容层后面（z-index: 0），只在鼠标移动时浮现，
     停住后很快淡出；没有拖尾、没有加号网格，也不遮挡阅读；
   - 只有按钮 / 链接按钮这类可操作控件会吸附取景框，
     标题、正文、目录、导航链接都不再套框；
   - 取景框只是四角细线，上方提示字放大到 14px，保证一眼看清。
   ========================================================= */

const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

if (finePointer.matches && !reducedMotion.matches) {
  const layer = document.querySelector('[data-cursor-layer]');
  const frame = document.querySelector('[data-cursor-frame]');
  const label = document.querySelector('[data-cursor-label]');
  const bg = document.querySelector('[data-bg-cursor]');

  if (layer && frame && label) {
    const html = document.documentElement;
    const ACTION_SELECTOR = [
      'button',
      'a.btn',
      '.card-action',
      '.gallery-arrow',
      '.hero-dot',
      '.text-link',
      '.arrow-link',
      '.archive-open',
      '.archive-dl',
      '.return-home',
      '.footer-mail',
      '.to-top',
      '.copy-btn',
      'summary',
      '[role="button"]',
    ].join(', ');

    let px = -200;
    let py = -200;
    let visible = false;
    let nativeMode = false;
    let frameScheduled = false;
    let bgIdleTimer = 0;

    const isNativeContext = () => {
      if (html.classList.contains('video-open') || html.classList.contains('pdf-open')) return true;
      if (document.fullscreenElement || document.webkitFullscreenElement) return true;
      return false;
    };

    const hideFrame = () => {
      frame.classList.remove('is-visible');
      frame.setAttribute('aria-hidden', 'true');
    };

    const hideAll = () => {
      visible = false;
      if (bgIdleTimer) {
        window.clearTimeout(bgIdleTimer);
        bgIdleTimer = 0;
      }
      bg?.classList.remove('is-active');
      layer.classList.add('is-hidden');
      hideFrame();
    };

    const showLayer = () => {
      if (nativeMode || isNativeContext()) return;
      visible = true;
      layer.classList.remove('is-hidden');
    };

    // 背景光场：位置直接跟随指针，不做插值拖尾；
    // 移动时立刻点亮，停住约 120ms 后交给 CSS 约 0.6 秒淡出。
    const updateBgTarget = (x, y) => {
      if (!bg) return;
      bg.style.setProperty('--mx', `${x.toFixed(1)}px`);
      bg.style.setProperty('--my', `${y.toFixed(1)}px`);
      bg.classList.add('is-active');
      if (bgIdleTimer) window.clearTimeout(bgIdleTimer);
      bgIdleTimer = window.setTimeout(() => {
        bgIdleTimer = 0;
        bg.classList.remove('is-active');
      }, 120);
    };

    const isVisibleRect = (rect) =>
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth;

    const labelFor = (el) => {
      const rawText = (el.textContent || '').replace(/\s+/g, ' ').trim();
      let text = (
        el.getAttribute('data-cursor-label') ||
        rawText ||
        el.getAttribute('aria-label') ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) return '';
      if (el instanceof HTMLAnchorElement && el.target === '_blank' && !text.includes('新标签')) {
        text += ' · 新标签打开';
      } else if (el.hasAttribute('download') && !text.includes('下载')) {
        text += ' · 下载';
      }
      return text.length > 32 ? `${text.slice(0, 32)}…` : text;
    };

    const findTarget = (under) => {
      if (!(under instanceof Element)) return null;
      if (under.closest('dialog[open], input, textarea, select, [contenteditable="true"]')) {
        return null;
      }
      const el = under.closest(ACTION_SELECTOR);
      if (!(el instanceof HTMLElement)) return null;
      if (el.matches(':disabled, [aria-disabled="true"]')) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width < 6 || rect.height < 6) return null;
      return { el, label: labelFor(el) };
    };

    const updateFrame = () => {
      if (!visible || nativeMode || isNativeContext()) {
        hideFrame();
        return;
      }
      let under = null;
      try {
        under = document.elementFromPoint(px, py);
      } catch {
        under = null;
      }
      const hit = findTarget(under);
      if (!hit) {
        hideFrame();
        return;
      }

      const rect = hit.el.getBoundingClientRect();
      if (!isVisibleRect(rect)) {
        hideFrame();
        return;
      }

      const pad = 5;
      const left = Math.max(2, rect.left - pad);
      const top = Math.max(2, rect.top - pad);
      const width = Math.min(window.innerWidth - left - 2, rect.width + pad * 2);
      const height = Math.min(window.innerHeight - top - 2, rect.height + pad * 2);

      frame.style.width = `${Math.round(width)}px`;
      frame.style.height = `${Math.round(height)}px`;
      frame.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
      frame.classList.add('is-visible');
      frame.setAttribute('aria-hidden', 'false');

      if (hit.label) {
        label.textContent = hit.label;
        label.hidden = false;
        frame.classList.toggle('is-label-inside', top < 52);
      } else {
        label.textContent = '';
        label.hidden = true;
        frame.classList.remove('is-label-inside');
      }
    };

    const scheduleFrame = () => {
      if (frameScheduled) return;
      frameScheduled = true;
      window.requestAnimationFrame(() => {
        frameScheduled = false;
        updateFrame();
      });
    };

    const onMove = (event) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      const x = event.clientX;
      const y = event.clientY;
      if (x <= 0 || y <= 0 || x >= window.innerWidth - 1 || y >= window.innerHeight - 1) {
        hideAll();
        return;
      }
      if (isNativeContext()) {
        nativeMode = true;
        hideAll();
        return;
      }
      if (nativeMode) nativeMode = false;
      px = x;
      py = y;
      if (!visible) showLayer();
      updateBgTarget(x, y);
      scheduleFrame();
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', () => layer.classList.add('is-down'), { passive: true });
    document.addEventListener('pointerup', () => layer.classList.remove('is-down'), { passive: true });

    document.documentElement.addEventListener('pointerleave', hideAll);
    document.documentElement.addEventListener('mouseleave', hideAll);
    document.addEventListener(
      'mouseout',
      (event) => {
        if (!event.relatedTarget) hideAll();
      },
      { passive: true },
    );
    window.addEventListener('blur', hideAll);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) hideAll();
    });

    window.addEventListener(
      'scroll',
      () => {
        if (visible) scheduleFrame();
      },
      { passive: true },
    );
    window.addEventListener(
      'resize',
      () => {
        if (visible) scheduleFrame();
      },
      { passive: true },
    );

    const onFullscreenChange = () => {
      if (isNativeContext()) {
        nativeMode = true;
        hideAll();
      } else if (nativeMode) {
        nativeMode = false;
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);

    const classObserver = new MutationObserver(() => {
      if (html.classList.contains('video-open') || html.classList.contains('pdf-open')) {
        nativeMode = true;
        hideAll();
      } else if (nativeMode) {
        nativeMode = false;
      }
    });
    classObserver.observe(html, { attributes: true, attributeFilter: ['class'] });

    layer.classList.add('is-hidden');
  }
}