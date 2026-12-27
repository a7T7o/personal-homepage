/* ==========================================================================
   全站分级资源加载队列（长期、有序、低占用）
   优先级定义（严格按序推进，不并发争抢首屏带宽）：
     P0  浏览器原生：HTML / CSS / core 字体分片（78KB） / 首屏封面图（fetchpriority=high）
     P1  首屏封面稳定后：轮播第 1 张备用图 + rest 字体分片（按 unicode-range 原生按需，这里只做低优空闲预取）
     P2  空闲时段：串行队列预取「用户可能下一步进入」的少量 HTML（不整页预渲染，只拉几 KB HTML 文档）
     P3  首屏完全稳定且空闲之后（≥9s，或用户点击视频/开启声音时立即提前）：首页演示视频静默后台缓冲
         - 视频全程 preload="none"，未轮到它之前绝不发 mp4 请求
         - 一旦触发 load()，就绪后静音后台连续播放，切到图片只隐藏不暂停，接入轮播时不重头看片头
     悬停预取：鼠标悬停站内链接 60ms 才预取目标 HTML（只拉 HTML 文档，不拉内嵌大媒体），兼顾点击体感
   ========================================================================== */

(function () {
  const html = document.documentElement;
  const base = html.dataset.base || '/';
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = Boolean(
    window.matchMedia('(prefers-reduced-data: reduce)').matches ||
      (conn && (conn.saveData || /(^|-)(slow-)?2g$/.test(conn.effectiveType || ''))),
  );

  const idle = (fn, timeout = 1800) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout });
    else window.setTimeout(fn, 600);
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
      if (key.startsWith('/preview/')) return;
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

  // 通用低优先级任务队列（串行，每次空闲只跑 1 件，绝不挤占交互和首屏渲染）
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
      try {
        task();
      } catch {
        /* ignore */
      }
      lowRunning = false;
      setTimeout(pumpLow, 420);
    }, 2600);
  }

  // P1：空闲后低优预取 rest 字体分片（若当前页有 rest 字符浏览器本来就会拉；预取覆盖后续路由切换）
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

    // P2：串行低优预取少量相邻 HTML 文档（取代旧的 5 页立即整页预渲染）
    if (!saveData) {
      const candidates = [
        base + 'works/',
        base + 'resume/',
        base + 'games/',
        base + 'archive/',
      ];
      candidates.forEach((p) => scheduleLow(() => prefetchDoc(p)));
    }
  });

  // P3：首页 Sunset 视频后台缓冲（无论 HomeFeatured 与队列谁先加载都能正确衔接）
  let registeredVideoFn = null;
  let queueFired = false;
  function runVideoBuffer() {
    if (queueFired) return;
    queueFired = true;
    const fn = registeredVideoFn || window.__startSunsetVideoBuffer;
    if (typeof fn === 'function') {
      try { fn(); } catch { /* ignore */ }
    }
  }
  window.__videoQueueRegister = function (fn) {
    registeredVideoFn = fn;
    if (queueFired) runVideoBuffer();
  };
  afterLoad(() => {
    setTimeout(() => {
      scheduleLow(runVideoBuffer);
    }, 8500);
  });

  // 悬停/聚焦预取目标 HTML（60ms 意图确认，外链不预取）
  let hoverTimer = 0;
  document.addEventListener(
    'pointerover',
    (e) => {
      const t = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!t || t.target === '_blank' || t.hasAttribute('download') || t.hasAttribute('data-video-open') || t.hasAttribute('data-pdf-open')) return;
      clearTimeout(hoverTimer);
      hoverTimer = window.setTimeout(() => prefetchDoc(t.href), 60);
    },
    { passive: true },
  );
  document.addEventListener(
    'touchstart',
    (e) => {
      const t = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (t) prefetchDoc(t.href);
    },
    { passive: true },
  );
})();
