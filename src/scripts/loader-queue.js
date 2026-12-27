/* ==========================================================================
   全站分级资源加载队列（轻量、低占用、绝不抢首屏带宽）
   P0：HTML / CSS / core 字体分片（~92KB）由浏览器原生高优先加载
   P1：window.load 后空闲串行低优预取 rest 字体分片（供下一页使用）
   P2：空闲串行预取少量相邻 HTML 文档（仅几 KB 文本，绝不预取视频/PDF/大字体）
   悬停/触屏：60ms 意图确认后仅预取站内 HTML 文档（外链、下载、弹窗媒体一律不预取）
   ========================================================================== */

(function () {
  const html = document.documentElement;
  const base = html.dataset.base || '/';
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = Boolean(
    window.matchMedia('(prefers-reduced-data: reduce)').matches ||
      (conn && (conn.saveData || /(^|-)(slow-)?2g$/.test(conn.effectiveType || ''))),
  );

  const idle = (fn, timeout = 2400) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout });
    else window.setTimeout(fn, 700);
  };
  const afterLoad = (fn) => {
    if (document.readyState === 'complete') fn();
    else window.addEventListener('load', fn, { once: true });
  };

  const currentPath = location.pathname.replace(/\/index\.html$/, '/');
  const prefetchedDocs = new Set([currentPath]);

  function prefetchDoc(url) {
    if (!url || saveData) return;
    try {
      const u = new URL(url, location.href);
      if (u.origin !== location.origin) return;
      const key = u.pathname.replace(/\/index\.html$/, '/');
      if (prefetchedDocs.has(key)) return;
      if (key.includes('/preview/')) return;
      prefetchedDocs.add(key);
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.as = 'document';
      link.href = u.origin + u.pathname;
      link.fetchPriority = 'low';
      document.head.appendChild(link);
    } catch {
      /* ignore */
    }
  }

  const lowTasks = [];
  let lowRunning = false;
  function scheduleLow(fn) {
    lowTasks.push(fn);
    pumpLow();
  }
  function pumpLow() {
    if (lowRunning || !lowTasks.length) return;
    lowRunning = true;
    idle(() => {
      const task = lowTasks.shift();
      try { task(); } catch { /* ignore */ }
      lowRunning = false;
      setTimeout(pumpLow, 420);
    }, 2600);
  }

  afterLoad(() => {
    scheduleLow(() => {
      const restLink = document.querySelector('link[data-serif-rest]');
      const restHref = restLink && restLink.getAttribute('href');
      if (restHref) {
        const l = document.createElement('link');
        l.rel = 'prefetch';
        l.as = 'font';
        l.type = 'font/woff2';
        l.crossOrigin = 'anonymous';
        l.href = restHref;
        document.head.appendChild(l);
      }
    });
    if (!saveData) {
      [base + 'works/', base + 'resume/', base + 'games/', base + 'archive/'].forEach((p) => {
        scheduleLow(() => prefetchDoc(p));
      });
    }
  });

  let hoverTimer = 0;
  document.addEventListener('pointerover', (e) => {
    const t = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!t || t.target === '_blank' || t.hasAttribute('download') || t.hasAttribute('data-video-open') || t.hasAttribute('data-pdf-open')) return;
    clearTimeout(hoverTimer);
    hoverTimer = window.setTimeout(() => prefetchDoc(t.href), 60);
  }, { passive: true });
  document.addEventListener('touchstart', (e) => {
    const t = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (t) prefetchDoc(t.href);
  }, { passive: true });
})();

