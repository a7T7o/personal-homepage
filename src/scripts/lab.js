/**
 * 实验与试玩区交互：
 * 1) 猫咪三套规则版本 Tab + 实机截图切换
 * 2) 鼠标与动效实验台（4 种效果：磁吸取景框 / 粒子磁场 / 流体墨迹 / 像素波场）
 * 3) 「应用到全站」会话内临时试效果（内存态，刷新页面即恢复默认取景框，不写 localStorage）
 */

function initCatLab() {
  const root = document.querySelector('[data-cat-lab]');
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  const tabs = Array.from(root.querySelectorAll('[data-cat-tab]'));
  const panels = Array.from(root.querySelectorAll('[data-cat-panel]'));

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => {
      const key = tab.getAttribute('data-cat-tab');
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      panels.forEach((p) => {
        p.hidden = p.getAttribute('data-cat-panel') !== key;
      });
    });
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      next.click();
    });
  });

  panels.forEach((panel) => {
    const imgs = Array.from(panel.querySelectorAll('[data-cat-img]'));
    const thumbs = Array.from(panel.querySelectorAll('[data-cat-thumb]'));
    const caption = panel.querySelector('[data-cat-caption]');
    if (!imgs.length || !thumbs.length) return;
    thumbs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const j = Number(btn.getAttribute('data-cat-thumb')) || 0;
        imgs.forEach((im, i) => im.classList.toggle('is-active', i === j));
        thumbs.forEach((b, i) => {
          b.classList.toggle('is-active', i === j);
          b.setAttribute('aria-pressed', i === j ? 'true' : 'false');
        });
        if (caption) caption.textContent = thumbs[j].getAttribute('data-caption') || caption.textContent || '';
      });
      // 直接读取对应 img 的 alt 作为说明补充
      const targetImg = imgs[Number(btn.getAttribute('data-cat-thumb')) || 0];
      if (targetImg && !btn.getAttribute('data-caption')) {
        btn.setAttribute('data-caption', targetImg.getAttribute('alt') || '');
      }
    });
  });
}

/* ---------------- 实验效果内核 ---------------- */
const LAB_HINTS = {
  magnet: '当前：磁吸取景框 · 移到按钮与测试卡上，四角框平滑吸附包住目标，点击有收缩回弹',
  particles: '当前：粒子磁场 · 靠近粒子会被推开并绕流，点击画布会迸出一圈新粒子',
  ink: '当前：流体墨迹 · 划动留下丝滑青柠光带并自然消散，点击晕开一团浓墨',
  grid: '当前：像素波场 · 网格随鼠标起伏发亮，点击产生向外扩散的方形冲击波',
};

const LAB_MODE_LABELS = {
  magnet: '磁吸取景框（当前线上默认）',
  particles: '粒子磁场',
  ink: '流体墨迹',
  grid: '像素波场',
};

/**
 * 在指定 canvas 上挂载一个模式渲染器。
 * getState() -> { px, py, inside, down, clicks: [{x,y,t}] }
 */
function createLabEffect(mode, canvas, getState) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { resize() {}, step() {}, destroy() {} };

  let w = 1;
  let h = 1;
  let dpr = 1;
  const clickSeen = new WeakMap();
  let localClicks = [];
  let ripples = [];

  // 粒子场初始化（固定上限，避免移动端卡顿）
  const particles = Array.from({ length: 90 }, () => ({
    x: Math.random(),
    y: Math.random(),
    vx: 0,
    vy: 0,
    r: 1.4 + Math.random() * 2.2,
  }));

  // 墨迹点列
  let strokes = [];

  // 取景框状态（临界阻尼）
  const box = { x: 0, y: 0, w: 36, h: 36, tx: 0, ty: 0, tw: 36, th: 36, init: false, ang: 0 };

  // 网格（像素波场）
  let cols = 0;
  let rows = 0;
  const GAP = 34;
  let heights = new Float32Array(0);
  let vel = new Float32Array(0);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.ceil(w / GAP) + 1;
    rows = Math.ceil(h / GAP) + 1;
    heights = new Float32Array(cols * rows);
    vel = new Float32Array(cols * rows);
    if (mode === 'grid' && heights.length) {
      for (let i = 0; i < heights.length; i++) heights[i] = 2;
    }
  }

  resize();

  return {
    resize,
    step(dt) {
      const s = getState();
      ctx.clearRect(0, 0, w, h);

      if (mode === 'magnet') {
        // 暗网格底
        ctx.strokeStyle = 'rgba(200,238,88,0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x < w; x += 34) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
        for (let y = 0; y < h; y += 34) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
        ctx.stroke();

        // 尾迹余晖点
        s.trail.forEach((pt) => {
          const age = (performance.now() - pt.t) / 900;
          if (age > 1) return;
          ctx.fillStyle = `rgba(200,238,88,${(1 - age) * 0.16})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 22 * (1 - age * 0.6), 0, Math.PI * 2);
          ctx.fill();
        });

        if (!s.inside) {
          box.init = false;
          return;
        }

        // 命中测试
        const targets = s.targets || [];
        let hit = null;
        for (const el of targets) {
          const r = el.getBoundingClientRect();
          const cr = canvas.getBoundingClientRect();
          const rx = r.left - cr.left;
          const ry = r.top - cr.top;
          if (s.px >= rx - 10 && s.px <= rx + r.width + 10 && s.py >= ry - 10 && s.py <= ry + r.height + 10) {
            const pad = el.classList.contains('mlab-fake-card') ? 6 : 4;
            hit = { x: rx - pad, y: ry - pad, w: r.width + pad * 2, h: r.height + pad * 2, label: el.getAttribute('data-lab-target') || '' };
            break;
          }
        }

        if (!box.init) {
          box.x = hit ? hit.x : s.px - 13;
          box.y = hit ? hit.y : s.py - 13;
          box.w = hit ? hit.w : 26;
          box.h = hit ? hit.h : 26;
          box.init = true;
        }

        if (hit) {
          box.tx = hit.x; box.ty = hit.y; box.tw = hit.w; box.th = hit.h;
        } else {
          const sz = s.down ? 19 : 26;
          box.tx = s.px - sz / 2; box.ty = s.py - sz / 2; box.tw = sz; box.th = sz;
        }

        const k = 1 - Math.exp(-(hit ? 22 : 34) * Math.min(dt, 0.05));
        box.x += (box.tx - box.x) * k;
        box.y += (box.ty - box.y) * k;
        box.w += (box.tw - box.w) * k;
        box.h += (box.th - box.h) * k;

        const cl = Math.max(0, (hit ? 12 : 7) * (s.down ? 0.85 : 1));
        const x0 = box.x, y0 = box.y, x1 = box.x + box.w, y1 = box.y + box.h;

        if (hit) {
          ctx.strokeStyle = `rgba(200,238,88,${s.down ? 0.75 : 0.45})`;
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          ctx.strokeRect(x0 + 0.5, y0 + 0.5, box.w - 1, box.h - 1);
          ctx.setLineDash([]);
        }

        ctx.strokeStyle = '#C8EE58';
        ctx.lineWidth = 2;
        ctx.lineCap = 'square';
        ctx.beginPath();
        // 四角 L 标
        ctx.moveTo(x0, y0 + cl); ctx.lineTo(x0, y0); ctx.lineTo(x0 + cl, y0);
        ctx.moveTo(x1 - cl, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + cl);
        ctx.moveTo(x0, y1 - cl); ctx.lineTo(x0, y1); ctx.lineTo(x0 + cl, y1);
        ctx.moveTo(x1 - cl, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - cl);
        ctx.stroke();

        if (hit && hit.label) {
          const label = hit.label;
          ctx.font = '600 12px "Noto Sans SC", system-ui, sans-serif';
          const tw = ctx.measureText(label).width + 20;
          const lx = Math.max(8, Math.min(w - tw - 8, x0));
          let ly = y0 - 30;
          if (ly < 6) ly = y1 + 8;
          ctx.fillStyle = 'rgba(18, 20, 14, 0.92)';
          ctx.strokeStyle = 'rgba(200,238,88,0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(lx, ly, tw, 24, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#E8F5C0';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, lx + 10, ly + 12.5);
        }

        // 点击小反馈环
        localClicks = localClicks.filter((c) => performance.now() - c.t < 360);
        localClicks.forEach((c) => {
          const p = (performance.now() - c.t) / 360;
          ctx.strokeStyle = `rgba(200,238,88,${(1 - p) * 0.8})`;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(c.x - 8 - p * 18, c.y - 8 - p * 18, 16 + p * 36, 16 + p * 36);
        });
      } else if (mode === 'particles') {
        ctx.fillStyle = 'rgba(11, 14, 10, 0.28)';
        ctx.fillRect(0, 0, w, h);

        for (const p of particles) {
          let px = p.x * w;
          let py = p.y * h;
          if (s.inside) {
            const dx = px - s.px;
            const dy = py - s.py;
            const d2 = dx * dx + dy * dy;
            const R = 150;
            if (d2 < R * R && d2 > 0.01) {
              const d = Math.sqrt(d2);
              const f = ((R - d) / R) * 0.55;
              p.vx += (dx / d) * f;
              p.vy += (dy / d) * f;
              // 一点切向力形成绕流
              p.vx += (-dy / d) * f * 0.35;
              p.vy += (dx / d) * f * 0.35;
            }
          }
          // 极慢漂移
          p.vx += (Math.sin(p.y * 17) * 0.015);
          p.vy += (Math.cos(p.x * 13) * 0.015);
          p.vx *= 0.93;
          p.vy *= 0.93;
          p.x = (p.x + (p.vx / w)) % 1;
          p.y = (p.y + (p.vy / h)) % 1;
          if (p.x < 0) p.x += 1;
          if (p.y < 0) p.y += 1;

          px = p.x * w;
          py = p.y * h;
          const speed = Math.min(1, Math.hypot(p.vx, p.vy) / 6);
          ctx.fillStyle = `rgba(${Math.round(200 - speed * 40)}, ${Math.round(238 - speed * 30)}, ${Math.round(88 + speed * 90)}, ${0.45 + speed * 0.5})`;
          ctx.beginPath();
          ctx.arc(px, py, p.r + speed * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // 粒子连线（限距，省性能）
        ctx.lineWidth = 1;
        for (let i = 0; i < particles.length; i += 2) {
          const a = particles[i];
          for (let j = i + 2; j < Math.min(particles.length, i + 14); j += 2) {
            const b = particles[j];
            const dx = (a.x - b.x) * w;
            const dy = (a.y - b.y) * h;
            const d2 = dx * dx + dy * dy;
            if (d2 < 5200) {
              const alpha = (1 - d2 / 5200) * 0.22;
              ctx.strokeStyle = `rgba(200,238,88,${alpha})`;
              ctx.beginPath();
              ctx.moveTo(a.x * w, a.y * h);
              ctx.lineTo(b.x * w, b.y * h);
              ctx.stroke();
            }
          }
        }

        if (s.inside) {
          ctx.strokeStyle = 'rgba(232,245,192,0.55)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(s.px, s.py, s.down ? 12 : 18, 0, Math.PI * 2);
          ctx.stroke();
        }

        ripples = ripples.filter((r) => performance.now() - r.t < 900);
        ripples.forEach((r) => {
          const p = (performance.now() - r.t) / 900;
          ctx.strokeStyle = `rgba(245,158,91,${(1 - p) * 0.65})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(r.x, r.y, p * 150, 0, Math.PI * 2);
          ctx.stroke();
        });
      } else if (mode === 'ink') {
        ctx.fillStyle = 'rgba(11, 14, 10, 0.11)';
        ctx.fillRect(0, 0, w, h);

        if (s.inside && s.moved) {
          strokes.push({ x: s.px, y: s.py, vx: s.dx, vy: s.dy, life: 1 });
        }
        strokes = strokes.filter((p) => p.life > 0.02);
        for (const p of strokes) {
          p.life *= Math.pow(0.34, dt);
          p.x += p.vx * 0.25;
          p.y += p.vy * 0.25;
          p.vx *= 0.96;
          p.vy *= 0.96;
          const rad = 3 + (1 - p.life) * 12;
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 3);
          g.addColorStop(0, `rgba(200,238,88,${p.life * 0.7})`);
          g.addColorStop(0.45, `rgba(160,220,90,${p.life * 0.3})`);
          g.addColorStop(1, 'rgba(160,220,90,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad * 3, 0, Math.PI * 2);
          ctx.fill();
        }

        if (s.inside) {
          ctx.strokeStyle = 'rgba(232,245,192,0.8)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(s.px, s.py, 5, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (mode === 'grid') {
        ctx.fillStyle = '#0B0E0A';
        ctx.fillRect(0, 0, w, h);

        // 简单二维波传播
        for (let y = 1; y < rows - 1; y++) {
          for (let x = 1; x < cols - 1; x++) {
            const i = y * cols + x;
            const lap = heights[i - 1] + heights[i + 1] + heights[i - cols] + heights[i + cols] - 4 * heights[i];
            vel[i] = (vel[i] + lap * 0.16) * 0.93;
          }
        }
        for (let y = 1; y < rows - 1; y++) {
          for (let x = 1; x < cols - 1; x++) {
            const i = y * cols + x;
            heights[i] = Math.max(-40, Math.min(40, heights[i] + vel[i]));
          }
        }

        if (s.inside) {
          const gx = Math.round(s.px / GAP);
          const gy = Math.round(s.py / GAP);
          const rad = 2;
          for (let dy = -rad; dy <= rad; dy++) {
            for (let dx = -rad; dx <= rad; dx++) {
              const xx = gx + dx, yy = gy + dy;
              if (xx > 0 && xx < cols - 1 && yy > 0 && yy < rows - 1) {
                const fall = 1 - Math.hypot(dx, dy) / 3.2;
                heights[yy * cols + xx] += fall * 8 * (s.down ? 1.8 : 1);
              }
            }
          }
        }

        ripples = ripples.filter((r) => performance.now() - r.t < 1200);
        ripples.forEach((r) => {
          const age = (performance.now() - r.t) / 1000;
          const gx = Math.round(r.x / GAP);
          const gy = Math.round(r.y / GAP);
          const ring = Math.floor(age * 26);
          for (let a = 0; a < 64; a++) {
            const ang = (a / 64) * Math.PI * 2;
            const xx = Math.round(gx + Math.cos(ang) * ring);
            const yy = Math.round(gy + Math.sin(ang) * ring);
            if (xx > 0 && xx < cols - 1 && yy > 0 && yy < rows - 1) heights[yy * cols + xx] += 18;
          }
        });

        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const v = Math.abs(heights[y * cols + x]);
            const px = x * GAP - 6;
            const py = y * GAP - 6;
            if (px > w || py > h) continue;
            if (v < 0.6) {
              ctx.fillStyle = 'rgba(200,238,88,0.10)';
              ctx.fillRect(px + 5, py + 5, 2, 2);
            } else {
              const a = Math.min(0.95, 0.16 + v / 22);
              ctx.fillStyle = `rgba(200,238,88,${a})`;
              const sz = Math.min(10, 3 + v * 0.35);
              ctx.fillRect(px + (12 - sz) / 2, py + (12 - sz) / 2, sz, sz);
            }
          }
        }
      }
    },
    burst(x, y) {
      localClicks.push({ x, y, t: performance.now() });
      ripples.push({ x, y, t: performance.now() });
      if (mode === 'ink') {
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          const sp = 2 + Math.random() * 7;
          strokes.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1 });
        }
      }
      if (mode === 'particles') {
        for (let i = 0; i < 14; i++) {
          const p = particles[i];
          p.x = x / w;
          p.y = y / h;
          const a = (i / 14) * Math.PI * 2;
          p.vx = Math.cos(a) * 9;
          p.vy = Math.sin(a) * 9;
        }
      }
    },
    destroy() {
      ctx.clearRect(0, 0, w, h);
    },
  };
}

/* ---------------- 实验台挂载 ---------------- */
function initMotionLab() {
  const root = document.querySelector('[data-motion-lab]');
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  const stage = root.querySelector('[data-lab-stage]');
  const canvas = root.querySelector('[data-lab-canvas]');
  const hint = root.querySelector('[data-lab-hint]');
  const modeBtns = Array.from(root.querySelectorAll('[data-lab-mode]'));
  const applyBtn = root.querySelector('[data-lab-apply]');
  const resetBtn = root.querySelector('[data-lab-reset]');
  const stateText = root.querySelector('[data-lab-state]');
  const fakeTargets = Array.from(root.querySelectorAll('[data-lab-target]'));

  if (!stage || !canvas) return;

  let mode = 'magnet';
  let effect = createLabEffect(mode, canvas, () => state);
  let raf = 0;
  let lastT = performance.now();
  let visible = true;
  let running = false;
  let appliedCleanup = null;

  const state = {
    px: 200, py: 150, dx: 0, dy: 0, inside: false, down: false, moved: false,
    trail: [], targets: fakeTargets,
  };

  let lastMoveT = 0;

  function tick(now) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    const idle = now - lastMoveT > 2400 && state.trail.length === 0;
    state.moved = now - lastMoveT < 80;
    effect.step(dt);
    state.trail = state.trail.filter((p) => now - p.t < 900);
    if (document.hidden || !visible) {
      running = false;
      return;
    }
    raf = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (running || !visible || document.hidden) return;
    running = true;
    lastT = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function stopLoop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function setMode(next) {
    if (!LAB_HINTS[next]) return;
    mode = next;
    stage.setAttribute('data-mode', mode);
    effect.destroy();
    effect = createLabEffect(mode, canvas, () => state);
    state.trail = [];
    if (hint) hint.textContent = LAB_HINTS[mode];
    modeBtns.forEach((b) => {
      const on = b.getAttribute('data-lab-mode') === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    startLoop();
  }

  modeBtns.forEach((b) => {
    b.addEventListener('click', () => setMode(b.getAttribute('data-lab-mode')));
  });

  stage.addEventListener('pointerenter', (e) => {
    const r = stage.getBoundingClientRect();
    state.px = e.clientX - r.left;
    state.py = e.clientY - r.top;
    state.inside = true;
    lastMoveT = performance.now();
    startLoop();
  });
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    const nx = e.clientX - r.left;
    const ny = e.clientY - r.top;
    state.dx = nx - state.px;
    state.dy = ny - state.py;
    state.px = nx;
    state.py = ny;
    state.inside = true;
    lastMoveT = performance.now();
    if (mode === 'magnet' || mode === 'ink') {
      state.trail.push({ x: nx, y: ny, t: performance.now() });
      if (state.trail.length > 60) state.trail.shift();
    }
    startLoop();
  });
  stage.addEventListener('pointerleave', () => {
    state.inside = false;
    state.down = false;
    startLoop();
  });
  stage.addEventListener('pointerdown', (e) => {
    const r = stage.getBoundingClientRect();
    state.down = true;
    if (effect.burst) effect.burst(e.clientX - r.left, e.clientY - r.top);
    startLoop();
  });
  window.addEventListener('pointerup', () => {
    state.down = false;
  }, { passive: true });

  // 点击假目标按钮不跳转，给轻量回弹提示
  fakeTargets.forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.tagName === 'A') e.preventDefault();
      el.classList.remove('is-pinged');
      void el.offsetWidth;
      el.classList.add('is-pinged');
      setTimeout(() => el.classList.remove('is-pinged'), 420);
    });
  });

  const ro = new ResizeObserver(() => effect.resize());
  ro.observe(canvas);

  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? true;
    if (visible) startLoop();
    else stopLoop();
  }, { rootMargin: '120px 0px' });
  io.observe(stage);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (visible) startLoop();
  });

  // 全站临时应用（内存态，刷新即恢复）
  let tempOverlay = null;
  let tempRaf = 0;
  let tempStop = null;

  function clearApplied() {
    if (tempStop) { tempStop(); tempStop = null; }
    if (tempOverlay) { tempOverlay.remove(); tempOverlay = null; }
    document.documentElement.classList.remove('is-lab-mode-applied');
    document.body.className = document.body.className.replace(/\blab-mode-\S+/g, '').trim();
    applyBtn.hidden = false;
    resetBtn.hidden = true;
    if (stateText) stateText.textContent = '已恢复全站默认「磁吸取景框 + 背景柔光余晖」。';
  }

  function applyToSite() {
    if (mode === 'magnet') {
      clearApplied();
      if (stateText) stateText.textContent = '磁吸取景框就是当前线上默认效果，无需切换——把鼠标移到任意按钮、链接或作品卡上就能体验。';
      return;
    }
    clearApplied();

    // 背景柔光余晖由 body 上的全屏 canvas（z-index 0）承担，这里建一个同级视觉层
    const overlay = document.createElement('canvas');
    tempOverlay = overlay;
    overlay.className = 'lab-global-fx';
    overlay.setAttribute('aria-hidden', 'true');
    document.body.appendChild(overlay);
    document.documentElement.classList.add('is-lab-mode-applied');
    document.body.classList.add('is-lab-mode-applied', `lab-mode-${mode}`);

    const gstate = { px: -999, py: -999, dx: 0, dy: 0, inside: false, down: false, moved: false, trail: [] };
    let lastMove = 0;
    const gEffect = createLabEffect(mode, overlay, () => gstate);
    gEffect.resize();

    const onMove = (e) => {
      const nx = e.clientX, ny = e.clientY;
      gstate.dx = nx - gstate.px;
      gstate.dy = ny - gstate.py;
      gstate.px = nx;
      gstate.py = ny;
      gstate.inside = true;
      lastMove = performance.now();
      if (mode === 'ink') {
        gstate.trail.push({ x: nx, y: ny, t: performance.now() });
        if (gstate.trail.length > 80) gstate.trail.shift();
      }
    };
    const onDown = (e) => {
      gstate.down = true;
      if (gEffect.burst) gEffect.burst(e.clientX, e.clientY);
    };
    const onUp = () => { gstate.down = false; };
    const onLeave = () => { gstate.inside = false; };
    const onResize = () => gEffect.resize();

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    window.addEventListener('resize', onResize);

    let prev = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      gstate.moved = now - lastMove < 60;
      gstate.trail = gstate.trail.filter((p) => now - p.t < 900);
      gEffect.step(dt);
      tempRaf = requestAnimationFrame(loop);
    };
    tempRaf = requestAnimationFrame(loop);

    tempStop = () => {
      cancelAnimationFrame(tempRaf);
      tempRaf = 0;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('resize', onResize);
    };

    applyBtn.hidden = true;
    resetBtn.hidden = false;
    if (stateText) stateText.textContent = `正在全站试效果：「${LAB_MODE_LABELS[mode]}」。随便移鼠标、点按钮、换页面试试——刷新页面立即恢复默认。`;
  }

  applyBtn?.addEventListener('click', applyToSite);
  resetBtn?.addEventListener('click', clearApplied);
  window.addEventListener('pagehide', clearApplied);

  // 切标签离开视野时省电
  startLoop();
}

function bootLab() {
  initCatLab();
  initMotionLab();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootLab, { once: true });
} else {
  bootLab();
}
