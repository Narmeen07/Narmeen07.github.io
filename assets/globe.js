/*
  The globe in "Beyond the papers".

  The Earth is treated as a round sphere of radius 6,371 km. Under that metric
  the shortest path between two places is an arc of a great circle, and its
  length is the radius times the angle between the two places, seen from the
  centre. The dashed lines are the straight segments through the planet
  between the same places. Everything here is computed from the four pairs of
  coordinates below; nothing is hard-coded.
*/
(() => {
  const canvas = document.getElementById('globe');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const fig = canvas.closest('.trip');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // <canvas data-chords="off"> hides the red straight lines through the planet (simple.html).
  const CHORDS = canvas.dataset.chords !== 'off';

  const INK = '#17181c', PAPER = '#fbfaf6', CORAL = '#e2573a', LAND = '#2f8a87', RULE = '#d9d3c6';
  const R_KM = 6371, RAD = Math.PI / 180;
  const { sin, cos, asin, atan2, sqrt, min, max, exp } = Math;

  // Mauritius is taken as the centre of the island; the others are city centres.
  const CITIES = [
    { name: 'Mauritius', lat: -20.2, lon: 57.5, dy: 17 },
    { name: 'Halifax', lat: 44.6488, lon: -63.5752, dy: 17 },
    { name: 'Ottawa', lat: 45.4215, lon: -75.6972, dy: -15 },
    { name: 'San Francisco', lat: 37.7749, lon: -122.4194, dy: -15, now: true },
  ];

  // ── Sphere geometry ──────────────────────────────────
  const vec = (lat, lon) => { const a = lat * RAD, b = lon * RAD; return [cos(a) * cos(b), cos(a) * sin(b), sin(a)]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = a => { const n = sqrt(dot(a, a)) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  const angle = (a, b) => {
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    return atan2(sqrt(dot(c, c)), dot(a, b));
  };
  // Point a fraction f of the way along the great circle from a to b.
  const along = (a, b, th, f) => {
    const s = sin(th) || 1, p = sin((1 - f) * th) / s, q = sin(f * th) / s;
    return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
  };

  const V = CITIES.map(c => vec(c.lat, c.lon));
  const LEGS = [];
  for (let i = 0; i < V.length - 1; i++) {
    const a = V[i], b = V[i + 1], th = angle(a, b), n = max(24, Math.ceil(th / RAD));
    const pts = []; for (let k = 0; k <= n; k++) pts.push(along(a, b, th, k / n));
    const nrm = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
    LEGS.push({ a, b, th, pts, nrm, km: R_KM * th, chordKm: 2 * R_KM * sin(th / 2), mid: unit(mix(a, b, 0.5)) });
  }
  // Resting view: looking at the middle of the whole route.
  const acc = [0, 0, 0];
  LEGS.forEach(l => l.pts.forEach(p => { acc[0] += p[0]; acc[1] += p[1]; acc[2] += p[2]; }));
  const MID = unit(acc);
  // The direct path from the first place to the last, for comparison with the route taken.
  const DIRECT = (() => {
    const a = V[0], b = V[V.length - 1], th = angle(a, b), n = max(24, Math.ceil(th / RAD)), pts = [];
    for (let k = 0; k <= n; k++) pts.push(along(a, b, th, k / n));
    return { pts, km: R_KM * th };
  })();
  // Resting view: half-way between the two places that are farthest apart, which keeps every
  // stop on the near side. It also looks at the long arc from the side. Seen dead on, a great
  // circle looks like a straight line and would hide behind its own shortcut.
  let far = [0, 1, -1];
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) { const t = angle(V[i], V[j]); if (t > far[2]) far = [i, j, t]; }
  const REST = unit(mix(V[far[0]], V[far[1]], 0.5));
  LEGS.forEach(l => { l.view = unit(mix(l.mid, REST, 0.45)); });
  const START = unit(mix(V[0], REST, 0.5));

  const raw = window.LAND_DOTS || [], NL = raw.length >> 1, land = new Float32Array(NL * 3);
  for (let i = 0; i < NL; i++) { const v = vec(raw[2 * i + 1] / 10, raw[2 * i] / 10); land[3 * i] = v[0]; land[3 * i + 1] = v[1]; land[3 * i + 2] = v[2]; }

  // Grid lines every 30 degrees, for a little sense of the surface.
  const GRID = [];
  for (let lat = -60; lat <= 60; lat += 30) { const l = []; for (let lon = -180; lon <= 180; lon += 5) l.push(vec(lat, lon)); GRID.push(l); }
  for (let lon = -180; lon < 180; lon += 30) { const l = []; for (let lat = -85; lat <= 85; lat += 5) l.push(vec(lat, lon)); GRID.push(l); }

  // ── Camera ───────────────────────────────────────────
  let cam = reduce ? REST.slice() : START.slice();
  let E = [0, 1, 0], N = [0, 0, 1], F = [1, 0, 0];
  let W = 0, H = 0, dpr = 1, R = 1, cx = 0, cy = 0;
  function basis() {
    const lat = asin(max(-0.94, min(0.94, cam[2]))), lon = atan2(cam[1], cam[0]);
    F = [cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)];
    E = [-sin(lon), cos(lon), 0];
    N = [-sin(lat) * cos(lon), -sin(lat) * sin(lon), cos(lat)];
  }
  const P = [0, 0, 0];
  function proj(p) { P[0] = cx + R * dot(p, E); P[1] = cy - R * dot(p, N); P[2] = dot(p, F); return P; }
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = min(window.devicePixelRatio || 1, 2); W = r.width; H = r.height;
    canvas.width = max(1, Math.round(W * dpr)); canvas.height = max(1, Math.round(H * dpr));
    R = min(W * 0.36, H * 0.42); cx = W / 2; cy = H / 2;
  }

  // ── State ────────────────────────────────────────────
  const DUR = [3.0, 1.0, 1.6], PAUSE = 0.5;
  const TRACE = DUR.reduce((a, b) => a + b, 0) + PAUSE * DUR.length;
  let mode = reduce ? 'rest' : 'wait', clock = 0, sway = 0, manual = false, focusLeg = -1;
  const prog = reduce ? [1, 1, 1] : [0, 0, 0];
  let directShow = reduce ? 1 : 0;
  const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  function setProg() {
    let t = clock;
    for (let i = 0; i < LEGS.length; i++) { prog[i] = ease(max(0, min(1, t / DUR[i]))); t -= DUR[i] + PAUSE; }
  }
  function head() {
    for (let i = LEGS.length - 1; i >= 0; i--) if (prog[i] > 0) return along(LEGS[i].a, LEGS[i].b, LEGS[i].th, prog[i]);
    return V[0];
  }

  // ── The list beside the globe ────────────────────────
  const cityEls = fig ? Array.from(fig.querySelectorAll('[data-city]')) : [];
  const legEls = fig ? Array.from(fig.querySelectorAll('[data-leg]')) : [];
  const totalEl = fig ? fig.querySelector('[data-total]') : null;
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const put = (el, s) => { if (el && el.textContent !== s) el.textContent = s; };
  function syncList() {
    let total = 0;
    cityEls.forEach((el, k) => el.classList.toggle('on', k === 0 || prog[k - 1] >= 1));
    legEls.forEach((el, i) => {
      const l = LEGS[i], p = prog[i], km = l.km * p, ch = l.chordKm * p, gap = km - ch;
      total += km;
      el.classList.toggle('on', p > 0);
      el.classList.toggle('dim', focusLeg >= 0 && focusLeg !== i);
      put(el.querySelector('[data-km]'), fmt(km));
      put(el.querySelector('[data-chord]'), fmt(ch));
      put(el.querySelector('[data-save]'), gap < 10 ? gap.toFixed(1) : fmt(Math.round(km) - Math.round(ch)));
    });
    put(totalEl, fmt(total));
  }
  if (fig) { put(fig.querySelector('[data-direct]'), fmt(DIRECT.km)); put(fig.querySelector('[data-max]'), fmt(Math.PI * R_KM)); }
  if (fig) fig.classList.add('js');

  // ── Drawing ──────────────────────────────────────────
  function strokeSide(pts, upto, frac, front) {
    // Draw only the part of a path on the near side (front) or the far side of the globe.
    let open = false;
    const n = pts.length - 1;
    ctx.beginPath();
    for (let i = 0; i <= upto + (frac > 0 && upto < n ? 1 : 0); i++) {
      const p = i <= upto ? pts[i] : unit(mix(pts[upto], pts[upto + 1], frac));
      const q = proj(p), ok = front ? q[2] >= 0 : q[2] < 0;
      if (ok) { if (open) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); open = true; } }
      else open = false;
    }
    ctx.stroke();
  }
  function label(text, x, y, alpha) {
    ctx.font = '500 12px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const half = ctx.measureText(text).width / 2 + 4;
    x = max(half, min(W - half, x)); y = max(9, min(H - 9, y));
    ctx.globalAlpha = alpha; ctx.lineWidth = 4; ctx.strokeStyle = PAPER; ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y); ctx.fillStyle = INK; ctx.fillText(text, x, y);
  }

  function draw() {
    basis();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    // the disc
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();

    // grid, near side only
    ctx.strokeStyle = RULE; ctx.lineWidth = 0.7; ctx.globalAlpha = 0.55; ctx.setLineDash([]);
    for (const line of GRID) {
      let open = false; ctx.beginPath();
      for (const p of line) { const q = proj(p); if (q[2] >= 0) { if (open) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); open = true; } } else open = false; }
      ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineWidth = 1; ctx.strokeStyle = RULE;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.stroke();

    // land: far side faint, near side stronger
    ctx.fillStyle = LAND;
    const size = max(1, R * 0.0105);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < NL; i++) {
        const x = land[3 * i], y = land[3 * i + 1], z = land[3 * i + 2];
        const d = x * F[0] + y * F[1] + z * F[2];
        if ((pass === 0) !== (d < 0)) continue;
        ctx.globalAlpha = pass === 0 ? 0.1 : 0.3 + 0.55 * d;
        const sx = cx + R * (x * E[0] + y * E[1] + z * E[2]), sy = cy - R * (x * N[0] + y * N[1] + z * N[2]);
        ctx.beginPath(); ctx.arc(sx, sy, pass === 0 ? size * 0.85 : size * (0.85 + 0.3 * d), 0, 6.2832); ctx.fill();
      }
    }

    // straight lines through the planet
    if (CHORDS) for (let i = 0; i < LEGS.length; i++) {
      const l = LEGS[i], p = prog[i]; if (p <= 0) continue;
      const fade = focusLeg >= 0 && focusLeg !== i ? 0.25 : 1;
      const a = proj(l.a), ax = a[0], ay = a[1];
      const b = proj(mix(l.a, l.b, p));
      ctx.globalAlpha = 0.9 * fade; ctx.strokeStyle = CORAL; ctx.lineWidth = 1.8; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    ctx.setLineDash([]);

    // the direct path, dotted, once the route has been drawn
    if (directShow > 0) {
      const n = DIRECT.pts.length - 1, fade = directShow * (focusLeg >= 0 ? 0.3 : 1);
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.setLineDash([0.1, 5.5]);
      ctx.globalAlpha = 0.2 * fade; strokeSide(DIRECT.pts, n, 0, false);
      ctx.globalAlpha = 0.6 * fade; strokeSide(DIRECT.pts, n, 0, true);
      ctx.setLineDash([]);
    }

    // geodesics: far side thin, near side with a pale edge so they sit above the dots
    for (let i = 0; i < LEGS.length; i++) {
      const l = LEGS[i], p = prog[i]; if (p <= 0) continue;
      const fade = focusLeg >= 0 && focusLeg !== i ? 0.25 : 1;
      const n = l.pts.length - 1, pos = p * n, upto = min(n, Math.floor(pos)), frac = pos - upto;
      ctx.globalAlpha = 0.3 * fade; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; strokeSide(l.pts, upto, frac, false);
      ctx.globalAlpha = 0.9 * fade; ctx.strokeStyle = PAPER; ctx.lineWidth = 5.6; strokeSide(l.pts, upto, frac, true);
      ctx.globalAlpha = fade; ctx.strokeStyle = INK; ctx.lineWidth = 2.3; strokeSide(l.pts, upto, frac, true);
    }

    // the moving tip while the route is being drawn
    if (mode === 'trace') {
      const q = proj(head());
      ctx.globalAlpha = q[2] >= 0 ? 1 : 0.35;
      ctx.beginPath(); ctx.arc(q[0], q[1], 5.4, 0, 6.2832); ctx.fillStyle = PAPER; ctx.fill();
      ctx.beginPath(); ctx.arc(q[0], q[1], 3.2, 0, 6.2832); ctx.fillStyle = INK; ctx.fill();
    }

    // places
    for (let k = 0; k < CITIES.length; k++) {
      const c = CITIES[k], q = proj(V[k]), x = q[0], y = q[1], front = q[2] >= -0.06;
      const reached = k === 0 || prog[k - 1] >= 1;
      const a = (front ? 1 : 0.38) * (reached ? 1 : 0.55);
      ctx.globalAlpha = a;
      if (c.now && reached) { ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.2832); ctx.fillStyle = 'rgba(226,87,58,.18)'; ctx.fill(); }
      ctx.beginPath(); ctx.arc(x, y, 6.2, 0, 6.2832); ctx.fillStyle = PAPER; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.2832);
      if (reached) { ctx.fillStyle = c.now ? CORAL : INK; ctx.fill(); }
      else { ctx.lineWidth = 1.5; ctx.strokeStyle = INK; ctx.stroke(); }
      if (reached) label(c.name, x, y + c.dy, a);
    }
    ctx.globalAlpha = 1;
  }

  // ── Loop ─────────────────────────────────────────────
  let last = 0, running = false, visible = false, started = reduce;
  function target() {
    if (focusLeg >= 0) return LEGS[focusLeg].view;
    if (mode === 'trace') return unit(mix(START, REST, ease(min(1, clock / (DUR[0] * 0.8)))));
    if (mode === 'rest') { const lat = asin(REST[2]) / RAD, lon = atan2(REST[1], REST[0]) / RAD; return vec(lat, lon + 4 * sin(sway * 0.28)); }
    return START;
  }
  function tick(now) {
    if (!running) return;
    const dt = max(0, min(0.05, (now - last) / 1000 || 0)); last = now;
    if (mode === 'trace') { clock += dt; setProg(); if (clock >= TRACE) { mode = 'rest'; prog.fill(1); sway = 0; } }
    else if (mode === 'rest') { sway += dt; directShow = min(1, directShow + dt / 1.2); }
    if (!manual || focusLeg >= 0) cam = unit(mix(cam, target(), 1 - exp(-dt * (mode === 'trace' ? 2.6 : 1.8))));
    syncList(); draw();
    requestAnimationFrame(tick);
  }
  function start() { if (running || reduce || !visible || document.hidden) return; running = true; last = performance.now(); requestAnimationFrame(tick); }
  function stop() { running = false; }
  function replay() {
    if (reduce) return;
    manual = false; focusLeg = -1; mode = 'trace'; clock = 0; prog.fill(0); directShow = 0; started = true; start();
  }

  // ── Input ────────────────────────────────────────────
  let dragging = false, px = 0, py = 0;
  canvas.addEventListener('pointerdown', e => { dragging = true; px = e.clientX; py = e.clientY; canvas.classList.add('dragging'); try { canvas.setPointerCapture(e.pointerId); } catch (_) {} });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY;
    if (Math.abs(dx) + Math.abs(dy) === 0) return;
    manual = true; focusLeg = -1;
    const lat = max(-70, min(70, asin(max(-1, min(1, cam[2]))) / RAD + dy / R / RAD));
    const lon = atan2(cam[1], cam[0]) / RAD - dx / R / RAD;
    cam = vec(lat, lon);
    if (reduce) { syncList(); draw(); }
  });
  const release = () => { dragging = false; canvas.classList.remove('dragging'); };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);

  legEls.forEach((el, i) => {
    const on = () => { if (prog[i] < 1) return; focusLeg = i; if (reduce) { cam = LEGS[i].view.slice(); syncList(); draw(); } };
    const off = () => { if (focusLeg !== i) return; focusLeg = -1; manual = false; if (reduce) { cam = REST.slice(); syncList(); draw(); } };
    el.addEventListener('mouseenter', on); el.addEventListener('mouseleave', off);
    el.addEventListener('focus', on); el.addEventListener('blur', off);
  });
  const btn = document.getElementById('globe-replay');
  if (btn) { if (reduce) btn.hidden = true; else btn.addEventListener('click', replay); }

  // ── Lifecycle ────────────────────────────────────────
  if ('ResizeObserver' in window) new ResizeObserver(() => { resize(); draw(); }).observe(canvas);
  else window.addEventListener('resize', () => { resize(); draw(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => {
      const e = es[0]; visible = e.isIntersecting;
      if (visible && !started && e.intersectionRatio >= 0.45) { started = true; mode = 'trace'; clock = 0; }
      visible ? start() : stop();
    }, { threshold: [0, 0.45, 0.9] }).observe(canvas);
  } else { mode = 'rest'; prog.fill(1); directShow = 1; cam = REST.slice(); visible = true; }
  document.addEventListener('visibilitychange', () => { document.hidden ? stop() : start(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!running) draw(); });

  resize(); syncList(); draw(); start();
})();
