/* 产品宣传式首屏：滚动收拢 + 金句轮播（正式主页与 Lab 共用） */
export function initHeroPoster(scope, quotes) {
  if (!scope) return () => {};
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const runway = scope.querySelector('[data-hero-runway]');
  const poster = scope.querySelector('[data-hero-poster]');
  const stageInner = scope.querySelector('[data-hp-stage-inner]');
  const sheets = scope.querySelector('[data-home-sheets]');
  if (!runway || !poster || !sheets) return () => {};

  runway.style.position = 'relative';
  runway.style.zIndex = '1';
  sheets.style.position = 'relative';
  sheets.style.zIndex = '5';
  sheets.style.background = 'var(--bg, #0a0b0d)';

  let active = true;
  let rafPending = false;
  const scrollTarget = (scope.dataset && scope.dataset.heroScrollTarget === 'self') ? scope : window;

  function getScrollY() {
    if (scrollTarget === window) return window.scrollY || 0;
    return scope.scrollTop || 0;
  }

  function update() {
    rafPending = false;
    if (!active) return;
    const travel = Math.max(1, runway.offsetHeight - poster.offsetHeight);
    const runwayTopInScope = scrollTarget === window
      ? runway.getBoundingClientRect().top + window.scrollY
      : runway.offsetTop;
    const relY = Math.max(0, getScrollY() - runwayTopInScope);
    const p = Math.min(1, Math.max(0, relY / travel));
    if (!reduce && stageInner) {
      // 海报轻微后退缩小、柔和变淡，随后被实色详情纸张完整覆盖（中途绝不出现黑屏空档）
      const scale = 1 - p * 0.065;
      const ty = -p * 36;
      const op = Math.max(0, 1 - p * 0.85);
      stageInner.style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      stageInner.style.opacity = op.toFixed(3);
    }
    document.documentElement.style.setProperty('--hero-collapse', p.toFixed(3));
    poster.classList.toggle('is-collapsing', p > 0.02);
  }

  function onScroll() {
    if (!rafPending && active) { rafPending = true; requestAnimationFrame(update); }
  }
  scrollTarget.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', update, { passive: true });
  update();

  const enterHandlers = [];
  scope.querySelectorAll('[data-hp-enter]').forEach((btn) => {
    const fn = () => {
      if (scrollTarget === window) {
        const docTop = runway.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: docTop + runway.offsetHeight + 4, behavior: reduce ? 'auto' : 'smooth' });
      } else {
        scope.scrollTo({ top: runway.offsetTop + runway.offsetHeight + 4, behavior: reduce ? 'auto' : 'smooth' });
      }
    };
    btn.addEventListener('click', fn);
    enterHandlers.push([btn, fn]);
  });

  // 金句轮播
  const qText = scope.querySelector('[data-quote-text]');
  const qSource = scope.querySelector('[data-quote-source]');
  const qDots = Array.from(scope.querySelectorAll('[data-quote-dot]'));
  const qBox = scope.querySelector('.hp-quote-box');
  let qi = 0;
  let qTimer = 0;
  let qPaused = false;
  function showQuote(nextIdx) {
    if (!qText || !qSource || !quotes || !quotes.length) return;
    qi = ((nextIdx % quotes.length) + quotes.length) % quotes.length;
    const apply = () => {
      qText.innerHTML = (quotes[qi].lines || [quotes[qi].text]).map((l) => `<span class="hp-q-line">${l}</span>`).join('');
      qSource.textContent = quotes[qi].source;
      qText.style.opacity = '1';
      qText.style.transform = 'translateY(0)';
      qSource.style.opacity = '1';
      qDots.forEach((d, i) => {
        d.classList.toggle('is-active', i === qi);
        d.setAttribute('aria-pressed', String(i === qi));
      });
    };
    if (reduce) { apply(); return; }
    qText.style.opacity = '0';
    qText.style.transform = 'translateY(8px)';
    qSource.style.opacity = '0';
    setTimeout(apply, 220);
  }
  const dotHandlers = qDots.map((d, i) => {
    const fn = (e) => { e.stopPropagation(); showQuote(i); restartTimer(); };
    d.addEventListener('click', fn);
    return [d, fn];
  });
  scope.querySelectorAll('[data-quote-prev]').forEach((btn) => {
    const fn = (e) => { e.stopPropagation(); showQuote(qi - 1); restartTimer(); };
    btn.addEventListener('click', fn);
    dotHandlers.push([btn, fn]);
  });
  scope.querySelectorAll('[data-quote-next]').forEach((btn) => {
    const fn = (e) => { e.stopPropagation(); showQuote(qi + 1); restartTimer(); };
    btn.addEventListener('click', fn);
    dotHandlers.push([btn, fn]);
  });
  if (qText) {
    const fn = () => { showQuote(qi + 1); restartTimer(); };
    qText.addEventListener('click', fn);
    dotHandlers.push([qText, fn]);
  }
  function restartTimer() {
    clearInterval(qTimer);
    if (reduce) return;
    qTimer = setInterval(() => {
      if (active && !qPaused && !document.hidden) showQuote(qi + 1);
    }, 4800);
  }
  const onEnter = () => { qPaused = true; };
  const onLeave = () => { qPaused = false; };
  if (qBox) { qBox.addEventListener('pointerenter', onEnter); qBox.addEventListener('pointerleave', onLeave); }
  restartTimer();

  return function cleanupOrSetActive(on) {
    if (typeof on === 'boolean') {
      active = on;
      if (on) update();
      return;
    }
    clearInterval(qTimer);
    scrollTarget.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', update);
    enterHandlers.forEach(([b, f]) => b.removeEventListener('click', f));
    dotHandlers.forEach(([b, f]) => b.removeEventListener('click', f));
  };
}
