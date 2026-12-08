/*
  The figure at the top of the page.

  A Swiss roll is a flat sheet rolled into a spiral. Two points that look close
  in 3D can be far apart if you have to stay on the sheet. The dashed line is
  the straight path between A and B. The solid curve is the geodesic: the
  shortest path that never leaves the sheet. Because the roll is just a flat
  sheet rolled up, the geodesic is a straight line once you unroll it, so it
  is computed exactly here, not approximated.
*/
(() => {
  const canvas = document.getElementById('roll');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const INK = '#17181c', PAPER = '#fbfaf6', CORAL = '#e2573a';
  // Colour runs along the sheet, from the inner end to the outer end.
  const RAMP = [[43, 58, 140], [31, 143, 138], [227, 178, 60], [226, 87, 58]];

  // Small seeded random generator, so the cloud looks the same on every visit.
  function rng(a) {
    return () => {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const rand = rng(11);

  // ── The sheet ────────────────────────────────────────
  // Spiral r = t for t in [T0, T1]. Arc length of that spiral has a closed form.
  const T0 = 1.5 * Math.PI, T1 = 4.5 * Math.PI, DEPTH = 12;
  const arc = t => 0.5 * (t * Math.sqrt(1 + t * t) + Math.asinh(t));
  const S0 = arc(T0), SL = arc(T1) - S0;
  const NT = 600, table = new Float64Array(NT + 1);
  for (let i = 0; i <= NT; i++) table[i] = arc(T0 + (T1 - T0) * i / NT);

  // u in [0, 1] is distance along the spiral, so equal steps in u are equal steps on the sheet.
  function tAt(u) {
    const s = S0 + Math.min(1, Math.max(0, u)) * SL;
    let lo = 0, hi = NT;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (table[m] <= s) lo = m; else hi = m; }
    const f = (s - table[lo]) / ((table[hi] - table[lo]) || 1);
    return T0 + (T1 - T0) * (lo + f) / NT;
  }
  const CX = 1.6, CY = 1.55;
  function surf(u, v) {
    const t = tAt(u);
    return [t * Math.cos(t) - CX, t * Math.sin(t) - CY, (v - 0.5) * DEPTH];
  }
  function colour(u) {
    const x = Math.min(0.9999, Math.max(0, u)) * (RAMP.length - 1);
    const i = Math.floor(x), f = x - i, a = RAMP[i], b = RAMP[i + 1];
    return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
  }

  // Dots sit on a loose grid: rows across the sheet, lightly shaken so it still reads as data.
  const NU = 118, NV = 13, N = NU * NV;
  const P = new Array(N), COL = new Array(N);
  for (let i = 0, k = 0; i < NU; i++) {
    for (let j = 0; j < NV; j++, k++) {
      const u = (i + 0.5 + (rand() - 0.5) * 0.7) / NU, v = (j + 0.5 + (rand() - 0.5) * 0.7) / NV;
      P[k] = surf(u, v); COL[k] = colour(u);
    }
  }
  const sx = new Float32Array(N), sy = new Float32Array(N), sz = new Float32Array(N), sd = new Float32Array(N);
  const order = Array.from({ length: N }, (_, i) => i);

  // ── The two paths ────────────────────────────────────
  // Each pair is [u, v] for A then [u, v] for B.
  const PAIRS = [
    [0.70, 0.74, 0.08, 0.26],   // same side of the roll, one layer apart
    [0.93, 0.22, 0.30, 0.78],
    [0.98, 0.62, 0.52, 0.22],   // straight line goes through the middle
    [0.42, 0.30, 0.86, 0.76],
  ];
  const GN = 150, CN = 48;
  let pairIndex = 0, geo = [], chord = [];
  function setPair(k) {
    pairIndex = (k + PAIRS.length) % PAIRS.length;
    const [ua, va, ub, vb] = PAIRS[pairIndex];
    geo = []; chord = [];
    // Straight in (u, v) means straight on the unrolled sheet: that is the geodesic.
    for (let i = 0; i <= GN; i++) { const f = i / GN; geo.push(surf(ua + (ub - ua) * f, va + (vb - va) * f)); }
    const A = geo[0], B = geo[GN];
    for (let i = 0; i <= CN; i++) { const f = i / CN; chord.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f]); }
  }
  setPair(0);

  // ── Camera ───────────────────────────────────────────
  let W = 0, H = 0, dpr = 1, scale = 1;
  const CAM = 70, BASE_YAW = -0.42, BASE_PITCH = 0.26;
  let userYaw = 0, userPitch = 0, hoverYaw = 0, hoverPitch = 0, hoverYawT = 0, hoverPitchT = 0;
  let cy = 1, syw = 0, cp = 1, sp = 0;
  const out = [0, 0, 0, 0];
  function proj(p) {
    const x1 = p[0] * cy + p[2] * syw;
    const z1 = -p[0] * syw + p[2] * cy;
    const y1 = p[1] * cp - z1 * sp;
    const z2 = p[1] * sp + z1 * cp;
    const d = CAM / (CAM - z2);
    out[0] = W / 2 + x1 * d * scale; out[1] = H / 2 - y1 * d * scale; out[2] = z2; out[3] = d;
    return out;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    scale = Math.min(W, H) / 2 / 16.3;
  }

  // ── Animation state ──────────────────────────────────
  const DRAW = 2.4, HOLD = 6.0, FADE = 0.45;
  let phase = reduce ? 'hold' : 'draw', clock = 0, spin = 0, pendingNext = false;
  const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

  function strokePath(pts, upto, frac) {
    ctx.beginPath();
    let q = proj(pts[0]); ctx.moveTo(q[0], q[1]);
    for (let i = 1; i <= upto; i++) { q = proj(pts[i]); ctx.lineTo(q[0], q[1]); }
    if (upto < pts.length - 1 && frac > 0) {
      const a = pts[upto], b = pts[upto + 1];
      q = proj([a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, a[2] + (b[2] - a[2]) * frac]);
      ctx.lineTo(q[0], q[1]);
    }
    ctx.stroke();
    return [q[0], q[1]];
  }

  function dot(x, y, r, fill, ring) {
    ctx.beginPath(); ctx.arc(x, y, r + 2.2, 0, 6.2832); ctx.fillStyle = ring; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fillStyle = fill; ctx.fill();
  }
  function label(text, x, y) {
    ctx.font = '500 13px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = PAPER; ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y); ctx.fillStyle = INK; ctx.fillText(text, x, y);
  }

  function draw() {
    const yaw = BASE_YAW + (reduce ? 0 : 0.2 * Math.sin(spin * 0.23)) + userYaw + hoverYaw;
    const pitch = BASE_PITCH + (reduce ? 0 : 0.05 * Math.sin(spin * 0.17 + 1)) + userPitch + hoverPitch;
    cy = Math.cos(yaw); syw = Math.sin(yaw); cp = Math.cos(pitch); sp = Math.sin(pitch);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // points, far ones first
    let zmin = Infinity, zmax = -Infinity;
    for (let i = 0; i < N; i++) {
      const q = proj(P[i]); sx[i] = q[0]; sy[i] = q[1]; sz[i] = q[2]; sd[i] = q[3];
      if (q[2] < zmin) zmin = q[2]; if (q[2] > zmax) zmax = q[2];
    }
    order.sort((a, b) => sz[a] - sz[b]);
    const zr = (zmax - zmin) || 1, base = Math.max(1.05, scale * 0.135);
    for (let k = 0; k < N; k++) {
      const i = order[k], near = (sz[i] - zmin) / zr;
      ctx.globalAlpha = 0.22 + 0.66 * near;
      ctx.fillStyle = COL[i];
      ctx.beginPath(); ctx.arc(sx[i], sy[i], base * sd[i] * (0.8 + 0.35 * near), 0, 6.2832); ctx.fill();
    }

    // how much of each path to show
    let prog = 1, alpha = 1;
    if (phase === 'draw') prog = ease(Math.max(0, Math.min(1, clock / DRAW)));
    if (phase === 'fade') alpha = 1 - Math.min(1, clock / FADE);

    // straight line
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const cPos = prog * CN, ci = Math.min(CN, Math.floor(cPos));
    ctx.setLineDash([]); ctx.strokeStyle = PAPER; ctx.lineWidth = 4.6; ctx.globalAlpha = alpha * 0.75;
    strokePath(chord, ci, cPos - ci);
    ctx.globalAlpha = alpha; ctx.setLineDash([5, 5.5]); ctx.strokeStyle = CORAL; ctx.lineWidth = 2;
    const cHead = strokePath(chord, ci, cPos - ci);
    ctx.setLineDash([]);

    // geodesic
    const gPos = prog * GN, gi = Math.min(GN, Math.floor(gPos));
    ctx.strokeStyle = PAPER; ctx.lineWidth = 6; ctx.globalAlpha = alpha * 0.9;
    strokePath(geo, gi, gPos - gi);
    ctx.globalAlpha = alpha; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    const gHead = strokePath(geo, gi, gPos - gi);

    // moving heads while drawing
    if (phase === 'draw' && prog < 1) {
      dot(cHead[0], cHead[1], 2.6, CORAL, PAPER);
      dot(gHead[0], gHead[1], 3, INK, PAPER);
    }

    // endpoints
    const a = proj(geo[0]), ax = a[0], ay = a[1];
    const b = proj(geo[GN]), bx = b[0], by = b[1];
    const mx = W / 2, my = H / 2;
    const off = (x, y) => { const dx = x - mx, dy = y - my, n = Math.hypot(dx, dy) || 1; return [x + dx / n * 17, y + dy / n * 17]; };
    ctx.globalAlpha = alpha;
    dot(ax, ay, 4.4, INK, PAPER);
    const la = off(ax, ay); label('A', la[0], la[1]);
    const bShow = phase === 'draw' ? Math.max(0, Math.min(1, (prog - 0.82) / 0.18)) : 1;
    if (bShow > 0) {
      ctx.globalAlpha = alpha * bShow;
      dot(bx, by, 4.4, INK, PAPER);
      const lb = off(bx, by); label('B', lb[0], lb[1]);
    }
    ctx.globalAlpha = 1;
  }

  // ── Loop ─────────────────────────────────────────────
  let last = 0, running = false, visible = true;
  function tick(now) {
    if (!running) return;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000 || 0)); last = now;
    spin += dt; clock += dt;
    hoverYaw += (hoverYawT - hoverYaw) * Math.min(1, dt * 5);
    hoverPitch += (hoverPitchT - hoverPitch) * Math.min(1, dt * 5);
    if (phase === 'draw' && clock >= DRAW) { phase = 'hold'; clock = 0; }
    else if (phase === 'hold' && (clock >= HOLD || pendingNext)) { phase = 'fade'; clock = 0; pendingNext = false; }
    else if (phase === 'fade' && clock >= FADE) { setPair(pairIndex + 1); phase = 'draw'; clock = 0; }
    draw();
    requestAnimationFrame(tick);
  }
  function start() { if (running || reduce || !visible || document.hidden) return; running = true; last = performance.now(); requestAnimationFrame(tick); }
  function stop() { running = false; }

  function next() {
    if (reduce) { setPair(pairIndex + 1); draw(); return; }
    if (phase === 'hold') pendingNext = true;
    else if (phase === 'draw') { phase = 'fade'; clock = 0; }
  }

  // ── Input ────────────────────────────────────────────
  let dragging = false, moved = 0, px = 0, py = 0;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  canvas.addEventListener('pointerdown', e => { dragging = true; moved = 0; px = e.clientX; py = e.clientY; canvas.classList.add('dragging'); try { canvas.setPointerCapture(e.pointerId); } catch (_) {} });
  canvas.addEventListener('pointermove', e => {
    if (dragging) {
      const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      userYaw = clamp(userYaw + dx * 0.007, -1.3, 1.3);
      userPitch = clamp(userPitch + dy * 0.005, -0.5, 0.6);
      if (reduce) draw();
    } else if (e.pointerType === 'mouse') {
      const r = canvas.getBoundingClientRect();
      hoverYawT = ((e.clientX - r.left) / r.width - 0.5) * 0.22;
      hoverPitchT = ((e.clientY - r.top) / r.height - 0.5) * 0.14;
    }
  });
  const release = () => { if (!dragging) return; dragging = false; canvas.classList.remove('dragging'); if (moved < 6) next(); };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', () => { dragging = false; canvas.classList.remove('dragging'); });
  canvas.addEventListener('pointerleave', () => { hoverYawT = 0; hoverPitchT = 0; });
  const btn = document.getElementById('roll-next');
  if (btn) btn.addEventListener('click', next);

  // ── Lifecycle ────────────────────────────────────────
  if ('ResizeObserver' in window) new ResizeObserver(() => { resize(); draw(); }).observe(canvas);
  else window.addEventListener('resize', () => { resize(); draw(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; visible ? start() : stop(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { document.hidden ? stop() : start(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!running) draw(); });

  resize(); draw(); start();

  // thin line under the top bar once the page has scrolled
  const bar = document.getElementById('topbar');
  if (bar) {
    const onScroll = () => bar.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }
})();
