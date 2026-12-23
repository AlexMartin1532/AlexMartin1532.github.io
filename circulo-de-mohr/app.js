{
const M = Mohr;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s === '' || s == null ? NaN : Number(String(s).trim().replace(',', '.')));
const { fmt, F } = M;
const RAD = Math.PI / 180;
const NS = 'http://www.w3.org/2000/svg';

const CAMPOS = ['u', 'conv', 'sx', 'sy', 'sz', 'txy', 'tyz', 'txz', 'th', 'nx', 'ny', 'nz', 'fy'];
const BASE = { u: 'MPa', conv: 'abajo', sx: '-20', sy: '90', sz: '0', txy: '60', tyz: '0', txz: '0', th: '30', nx: '', ny: '', nz: '', fy: '' };
const EJ = {
  hib: { modo: '2d', f: { sx: '-20', sy: '90', txy: '60', th: '30', fy: '' }, nota: 'σx = −20, σy = 90 y τxy = 60 MPa. Sale σ1 = 116,4 MPa con θp1 = 66,3° y σ2 = −46,4 MPa con θp2 = −23,7°. Arrastra el punto X′ por el círculo para ver cómo cambian las tensiones al girar.' },
  torsion: { modo: '2d', f: { sx: '0', sy: '0', txy: '50', th: '0', fy: '' }, nota: 'En la superficie de un eje a torsión solo hay cortante. El círculo está centrado en el origen: σ1 = τ y σ2 = −τ, a 45°. Por eso un material frágil (una tiza) rompe a torsión en hélice a 45°.' },
  uni: { modo: '2d', f: { sx: '100', sy: '0', txy: '0', th: '45', fy: '' }, nota: 'Tracción simple de 100 MPa. El cortante máximo es la mitad, 50 MPa, en planos a 45°: es el plano por el que deslizan los materiales dúctiles en el ensayo de tracción.' },
  eje: { modo: '2d', f: { sx: '120', sy: '0', txy: '-60', th: '0', fy: '275' }, nota: 'Punto de la superficie de un eje con σ = 120 MPa de flexión y τ = 60 MPa de torsión, de acero S275. σVM = √(σ² + 3τ²) = 158,7 MPa y n = 1,73 según von Mises.' },
  dep: { modo: '2d', f: { sx: '50', sy: '100', txy: '0', th: '0', fy: '' }, nota: 'Depósito cilíndrico de pared delgada (p = 2 MPa, r = 500 mm, t = 10 mm): tensión longitudinal pr/2t = 50 MPa y circunferencial pr/t = 100 MPa. El cortante máximo en el plano es solo 25 MPa, pero el absoluto es 50 MPa, fuera del plano: activa los tres círculos.' },
  tri: { modo: '3d', f: { sx: '50', sy: '-20', sz: '30', txy: '40', tyz: '-10', txz: '20', nx: '1', ny: '1', nz: '1', fy: '250' }, nota: 'Tensor completo con las seis componentes. Se resuelve la ecuación característica, se sacan las direcciones principales y se estudia el plano octaédrico n = (1, 1, 1).' },
  tri2: { modo: '3d', f: { sx: '80', sy: '-40', sz: '-30', txy: '25', tyz: '0', txz: '0', nx: '', ny: '', nz: '', fy: '' }, nota: 'Si τxz = τyz = 0, σz ya es principal y las otras dos salen del círculo del plano xy. Aquí σz = −30 MPa queda en medio.' },
};

let state, sol = null, texSrc = '', sel = null, arrastre = false;
const DEF = () => ({ modo: '2d', f: { ...BASE }, op: { c3: true, ang: true, val: true }, vista: 'rot', vista3: 'dado', ej: 'hib' });
const guardar = () => { try { localStorage.setItem('mohr-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };
function cargarEjemplo(n) {
  const e = EJ[n];
  state.modo = e.modo; state.f = { ...BASE, conv: state.f.conv, ...e.f }; state.ej = n;
  if (n === 'dep') state.op.c3 = true;
}
const UN = () => M.UNI[state.f.u] || 'MPa';
const limpio = (x) => String(parseFloat((+x).toFixed(2))).replace('.', ',');

// ---------- formulario ----------
function sincronizar() {
  const f = state.f, d3 = state.modo === '3d';
  document.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === state.modo)));
  document.querySelectorAll('.c3').forEach((e) => (e.hidden = !d3));
  document.querySelectorAll('.c2').forEach((e) => (e.hidden = d3));
  for (const k of CAMPOS) { const el = $(k); if (el && document.activeElement !== el) el.value = f[k] ?? ''; }
  const t = num(f.th); $('thr').value = isFinite(t) ? Math.max(-90, Math.min(90, t)) : 0;
  $('o-c3').checked = state.op.c3; $('o-ang').checked = state.op.ang; $('o-val').checked = state.op.val;
  const u = UN();
  for (const k of ['sx', 'sy', 'sz', 'txy', 'tyz', 'txz']) $(k).previousElementSibling.textContent = k.replace(/^s/, 'σ').replace(/^t/, 'τ') + ' (' + u + ')';
  $('fy').previousElementSibling.textContent = 'Límite elástico fy (' + u + ', opcional)';
  $('nota-ej').textContent = state.ej && EJ[state.ej] ? EJ[state.ej].nota : '';
}

function calcular() {
  const f = state.f;
  const c = { u: f.u, conv: f.conv, sx: num(f.sx), sy: num(f.sy), txy: num(f.txy), fy: num(f.fy) };
  if (state.modo === '2d') { c.th = f.th === '' ? 0 : num(f.th); sol = isFinite(c.th) ? M.plano(c) : { err: 'θ debe ser un número (en grados).' }; }
  else {
    Object.assign(c, { sz: num(f.sz), tyz: num(f.tyz), txz: num(f.txz) });
    const n = [f.nx, f.ny, f.nz];
    if (n.some((s) => s !== '')) c.n = n.map((s) => (s === '' ? 0 : num(s)));
    sol = M.triaxial(c);
  }
  if (sol.err) { $('error').textContent = sol.err; $('error').hidden = false; sol = null; }
  else $('error').hidden = true;
  guardar();
  pintar();
}

function pintar() {
  pintarKpis(); pintarTabla(); pintarPasos(); pintarVista(); dibujarTodo();
  $('avisos').textContent = sol ? sol.avisos.join(' ') : '';
}

// ---------- resultados ----------
function pintarKpis() {
  if (!sol) { $('kpis').innerHTML = ''; return; }
  const u = `<i> ${esc(UN())}</i>`;
  const k = (v, t, cl = '') => `<div class="kpi ${cl}"><b>${v}</b><small>${t}</small></div>`;
  let h = '';
  if (sol.tipo === '2d') {
    h += k(F(sol.s1) + u, 'σ<sub>1</sub>') + k(F(sol.s2) + u, 'σ<sub>2</sub>') + k(fmt(sol.tp1, 2) + '<i>°</i>', 'θ<sub>p1</sub> (cara x → σ<sub>1</sub>)');
    h += k(F(sol.R) + u, 'τ<sub>máx</sub> en el plano') + k(F(sol.tabs) + u, 'τ<sub>máx</sub> absoluto', sol.fuera ? 'mal' : '');
  } else {
    h += k(F(sol.s1) + u, 'σ<sub>1</sub>') + k(F(sol.s2) + u, 'σ<sub>2</sub>') + k(F(sol.s3) + u, 'σ<sub>3</sub>') + k(F(sol.tabs) + u, 'τ<sub>máx</sub> absoluto');
  }
  h += k(F(sol.vm) + u, 'σ von Mises');
  if (isFinite(sol.nvm)) h += k(fmt(sol.nvm, 2), 'n von Mises (Tresca ' + fmt(sol.ntr, 2) + ')', sol.nvm < 1 ? 'mal' : '');
  $('kpis').innerHTML = h;
}

const COL = { x: 'var(--red)', y: 'var(--red)', p: 'var(--ink)', s: 'var(--teal)', r: 'var(--blue)', n: 'var(--ora)' };
function filas2d() {
  const s = sol, r = s.rot, th = s.th;
  const L = [
    { k: 'x', n: 'Cara x (punto X)', th: 0, s: s.sx, t: s.txy },
    { k: 'y', n: 'Cara y (punto Y)', th: 90, s: s.sy, t: -s.txy },
    { k: 'p', n: 'Principal σ₁', th: s.tp1, s: s.s1, t: 0 },
    { k: 'p', n: 'Principal σ₂', th: s.tp2, s: s.s2, t: 0 },
    { k: 's', n: 'Cortante máximo +', th: s.ts1, s: s.m, t: s.R },
    { k: 's', n: 'Cortante máximo −', th: s.ts2, s: s.m, t: -s.R },
  ];
  if (Math.abs(th) > 1e-12) L.push({ k: 'r', n: 'Cara x′ (girada θ)', th, s: r.sx, t: r.txy }, { k: 'r', n: 'Cara y′', th: M.n90(th + 90), s: r.sy, t: -r.txy });
  return L;
}
function pintarTabla() {
  const t = $('tab');
  if (!sol) { t.innerHTML = ''; return; }
  const u = esc(UN());
  if (sol.tipo === '2d') {
    $('t-tab').textContent = 'Planos';
    $('h-tab').textContent = 'Pulsa una fila para girar el elemento a ese plano. τ es el cortante en esa cara, con el convenio del elemento girado.';
    const th0 = sol.th;
    t.innerHTML = `<thead><tr><th>Plano</th><th>θ (°)</th><th>σ (${u})</th><th>τ (${u})</th></tr></thead><tbody>` + filas2d().map((f) =>
      `<tr data-th="${f.th}" class="${Math.abs(M.n90(f.th) - M.n90(th0)) < 1e-6 && f.k !== 'y' ? 'sel' : ''}"><td><i style="background:${COL[f.k]}"></i>${esc(f.n)}</td><td>${fmt(f.th, 2)}</td><td>${F(f.s)}</td><td>${F(f.t)}</td></tr>`).join('') + '</tbody>';
  } else {
    $('t-tab').textContent = 'Direcciones principales';
    $('h-tab').textContent = 'Cosenos directores l, m, n de cada dirección principal (cosenos de los ángulos con x, y, z).';
    const rows = sol.eig.map((e, i) => ({ n: `σ${'₁₂₃'[i]}`, s: e.v, t: 0, v: e.n, c: ['var(--red)', 'var(--ink)', 'var(--blue)'][i] }));
    if (sol.nTau) rows.push({ n: 'τ máx. absoluto', s: sol.C[2].c, t: sol.tabs, v: sol.nTau, c: 'var(--teal)' });
    if (sol.pl) rows.push({ n: 'Plano n', s: sol.pl.sn, t: sol.pl.tn, v: sol.pl.n, c: 'var(--ora)' });
    t.innerHTML = `<thead><tr><th>Dirección</th><th>σ (${u})</th><th>τ (${u})</th><th>l</th><th>m</th><th>n</th></tr></thead><tbody>` + rows.map((r) =>
      `<tr><td><i style="background:${r.c}"></i>${r.n}</td><td>${F(r.s)}</td><td>${F(r.t)}</td>${r.v.map((x) => `<td>${fmt(x, 4)}</td>`).join('')}</tr>`).join('') + '</tbody>';
  }
}
function inline(s) {
  return s.split('$').map((seg, k) => (k % 2 ? (window.katex ? katex.renderToString(seg, { throwOnError: false }) : esc(seg)) : esc(seg))).join('');
}
function pintarPasos() {
  if (!sol) { $('pasos').innerHTML = ''; texSrc = ''; return; }
  const K = window.katex;
  $('pasos').innerHTML = sol.pasos.map((s) => `<h4>${esc(s.t)}</h4>` + s.b.map((b) => b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false }) : esc(b.eq)}</div>`).join('')).join('');
  texSrc = M.latex(sol, sol.tipo === '2d' ? 'Círculo de Mohr: tensión plana' : 'Círculo de Mohr: estado triaxial');
  $('tex-src').value = texSrc;
}
function pintarVista() {
  const v = $('vista');
  const ops = state.modo === '2d'
    ? [['rot', 'Girado θ'], ['pr', 'Principales'], ['cort', 'Cortante máx.']]
    : [['dado', 'Tensiones dadas'], ['pr', 'Direcciones principales']];
  const cur = state.modo === '2d' ? state.vista : state.vista3;
  v.innerHTML = ops.map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${k === cur}">${t}</button>`).join('');
  $('t-mohr').textContent = state.modo === '2d' ? 'Círculo de Mohr' : 'Círculos de Mohr';
  const leg = state.modo === '2d'
    ? '<span class="lr">Caras x e y</span><span class="ld">Principales</span><span class="lt">Cortante máximo</span><span class="lb">Elemento girado θ</span>'
    : '<span class="lr">σ₁</span><span class="ld">σ₂</span><span class="lb">σ₃</span><span class="lt">τ máx. absoluto</span><span class="lo">Plano n</span>';
  $('leg').innerHTML = leg;
}

// ---------- SVG ----------
function el(tag, at, txt) {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, at[k]);
  if (txt != null) e.textContent = txt;
  return e;
}
function ticks(lo, hi, n) {
  const span = hi - lo || 1, raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw)));
  const st = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => span / s <= n) || 10 * p;
  const out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9 * st; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
  return out;
}
function flecha(g, x1, y1, x2, y2, col, w = 2) {
  const L = Math.hypot(x2 - x1, y2 - y1); if (L < 3) return;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, a = Math.min(8, L * 0.45);
  g.append(el('line', { x1, y1, x2: x2 - ux * a * 0.6, y2: y2 - uy * a * 0.6, stroke: col, 'stroke-width': w }));
  g.append(el('path', { d: `M${x2},${y2} L${x2 - ux * a - uy * a * 0.45},${y2 - uy * a + ux * a * 0.45} L${x2 - ux * a + uy * a * 0.45},${y2 - uy * a - ux * a * 0.45} Z`, fill: col }));
}
function texto(g, x, y, s, at = {}) {
  const t = el('text', { x, y, ...at }, s);
  g.append(t); return t;
}
// texto con fondo para que se lea encima de las líneas
function etiqueta(g, x, y, s, at = {}) {
  const t = texto(g, x, y, s, { 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4, 'stroke-linejoin': 'round', ...at });
  return t;
}

let geo = null; // geometría del círculo para leer el puntero
function dibujarTodo() { dibujarMohr(); dibujarElemento(); }

function dibujarMohr() {
  const svg = $('sv-mohr');
  svg.innerHTML = '';
  if (!sol) { svg.setAttribute('height', 0); return; }
  const W = Math.max(280, svg.clientWidth || 600);
  const d2 = sol.tipo === '2d';
  const c3 = !d2 || state.op.c3;
  const sg = d2 && state.f.conv !== 'arriba' ? 1 : -1; // +τ hacia abajo en pantalla
  // extensión en datos
  const pts = d2 ? [sol.s1, sol.s2, 0, sol.sx, sol.sy] : [sol.s1, sol.s3, 0];
  let lo = Math.min(...pts), hi = Math.max(...pts);
  let te = d2 ? Math.max(sol.R, c3 ? sol.tabs : 0) : sol.tabs;
  const span0 = Math.max(hi - lo, 2 * te, 1e-9 + Math.max(Math.abs(lo), Math.abs(hi)) * 0.5, 1e-9);
  if (hi - lo < span0) { const mid = (hi + lo) / 2; lo = mid - span0 / 2; hi = mid + span0 / 2; }
  if (te < span0 * 0.15) te = span0 * 0.15;
  const pad = 40, padx = Math.min(78, W * 0.13);
  let k = (W - 2 * padx) / (hi - lo);
  let H = 2 * te * k + 2 * pad;
  const Hmax = Math.min(520, W * 0.8);
  if (H > Hmax) { H = Hmax; k = (H - 2 * pad) / (2 * te); }
  H = Math.max(240, H);
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const mid = (lo + hi) / 2;
  const X = (s) => W / 2 + (s - mid) * k;
  const Y = (t) => H / 2 + sg * t * k;
  geo = { X, Y, k, sg, W, H, mid };
  const g = el('g', {}); svg.append(g);

  // rejilla y ejes
  const sLo = mid - (W / 2) / k, sHi = mid + (W / 2) / k, tLim = (H / 2) / k;
  const tk = ticks(sLo + 8 / k, sHi - 8 / k, Math.max(3, Math.floor(W / 80)));
  const ttk = ticks(-tLim + 10 / k, tLim - 10 / k, Math.max(3, Math.floor(H / 70)));
  for (const v of tk) { g.append(el('line', { x1: X(v), x2: X(v), y1: 0, y2: H, stroke: 'var(--line)' })); }
  for (const v of ttk) { g.append(el('line', { x1: 0, x2: W, y1: Y(v), y2: Y(v), stroke: 'var(--line)' })); }
  const x0 = X(0), y0 = Y(0);
  g.append(el('line', { x1: 0, x2: W, y1: y0, y2: y0, stroke: 'var(--grey)', 'stroke-width': 1.2 }));
  if (x0 > 0 && x0 < W) g.append(el('line', { x1: x0, x2: x0, y1: 0, y2: H, stroke: 'var(--grey)', 'stroke-width': 1.2 }));
  for (const v of tk) if (Math.abs(X(v) - x0) > 2 || x0 < 0 || x0 > W) texto(g, X(v), H - 6, F2(v), { 'text-anchor': 'middle', fill: 'var(--grey)', style: 'fill:var(--grey);font-size:11px' });
  const xt = x0 > 0 && x0 < W ? x0 : 4;
  for (const v of ttk) if (Math.abs(v) > 1e-12) texto(g, xt + 4, Y(v) + 4, F2(v), { style: 'fill:var(--grey);font-size:11px' });
  texto(g, W - 6, y0 - 6, `σ (${UN()})`, { 'text-anchor': 'end', style: 'font-weight:700' });
  texto(g, xt + 6, sg > 0 ? H - 8 : 14, d2 ? `τ positivo ${sg > 0 ? '↓' : '↑'}` : 'τ', { style: 'font-weight:700' });

  const circ = (c, r, at) => g.append(el('circle', { cx: X(c), cy: Y(0), r: Math.max(0.5, r * k), fill: 'none', ...at }));
  const punto = (s, t, col, r = 5) => g.append(el('circle', { cx: X(s), cy: Y(t), r, fill: col, stroke: 'var(--bg)', 'stroke-width': 1.5 }));
  const arco = (s0, s1, rr, col, lab) => { // ángulos en pantalla (grados, antihorario visual)
    if (Math.abs(s1 - s0) < 0.5) return;
    const cx = X(d2 ? sol.m : 0), cy = Y(0);
    const P = (a) => [cx + rr * Math.cos(a * RAD), cy - rr * Math.sin(a * RAD)];
    const [ax, ay] = P(s0), [bx, by] = P(s1);
    const large = Math.abs(s1 - s0) > 180 ? 1 : 0, sweep = s1 > s0 ? 0 : 1;
    g.append(el('path', { d: `M${ax},${ay} A${rr},${rr} 0 ${large} ${sweep} ${bx},${by}`, fill: 'none', stroke: col, 'stroke-width': 1.5 }));
    const [mx, my] = P((s0 + s1) / 2);
    const [ex, ey] = P(s1); const tg = (s1 > s0 ? 1 : -1);
    const ta = (s1 + tg * -6) * RAD;
    flecha(g, cx + rr * Math.cos(ta), cy - rr * Math.sin(ta), ex, ey, col, 1.5);
    etiqueta(g, mx + (mx - cx) * 0.25, my + (my - cy) * 0.25 + 4, lab, { 'text-anchor': 'middle', style: `fill:${col};font-weight:700` });
  };

  if (d2) {
    const s = sol;
    if (c3 && !s.hid) {
      const [a, b, cc] = s.pr;
      circ((a + cc) / 2, (a - cc) / 2, { stroke: 'var(--grey)', 'stroke-dasharray': '5 4' });
      circ((a + b) / 2, (a - b) / 2, { stroke: 'var(--grey)', 'stroke-dasharray': '5 4' });
      circ((b + cc) / 2, (b - cc) / 2, { stroke: 'var(--grey)', 'stroke-dasharray': '5 4' });
      if (s.fuera) punto((a + cc) / 2, -sg * s.tabs, 'var(--teal)', 3.5);
    }
    circ(s.m, s.R, { stroke: 'var(--ink)', 'stroke-width': 2.2 });
    // diámetro XY
    g.append(el('line', { x1: X(s.sx), y1: Y(s.txy), x2: X(s.sy), y2: Y(-s.txy), stroke: 'var(--red)', 'stroke-width': 1.5 }));
    const rot = Math.abs(s.th) > 1e-12;
    if (rot) g.append(el('line', { x1: X(s.rot.sx), y1: Y(s.rot.txy), x2: X(s.rot.sy), y2: Y(-s.rot.txy), stroke: 'var(--blue)', 'stroke-width': 1.5 }));
    // ángulos (en pantalla, desde el eje σ+)
    const angP = (sv, tv) => Math.atan2(-(Y(tv) - Y(0)), X(sv) - X(s.m)) / RAD;
    if (state.op.ang && !s.hid) {
      const aX = angP(s.sx, s.txy);
      arco(aX, 0, Math.min(s.R * k * 0.32, 46), 'var(--ink)', `2θp1 = ${fmt(2 * s.tp1, 1)}°`);
      if (rot) {
        arco(aX, aX + sg * 2 * s.th, Math.min(s.R * k * 0.55, 80), 'var(--blue)', `2θ = ${fmt(2 * s.th, 1)}°`);
      }
    }
    // puntos
    punto(s.m, 0, 'var(--grey)', 3);
    etiqueta(g, X(s.m), Y(0) + (sg > 0 ? -8 : 16), 'C', { 'text-anchor': 'middle', style: 'fill:var(--grey)' });
    if (!s.hid) {
      punto(s.m, s.R, 'var(--teal)', 4); punto(s.m, -s.R, 'var(--teal)', 4);
      etiqueta(g, X(s.m) + 7, Y(-sg * s.R) - 6, `τmáx = ${F(s.R)}`, { style: 'fill:var(--teal);font-weight:600' });
    }
    punto(s.s1, 0, 'var(--ink)'); punto(s.s2, 0, 'var(--ink)');
    etiqueta(g, X(s.s1) + 6, Y(0) + 17, `σ1 = ${F(s.s1)}`, { style: 'font-weight:700' });
    etiqueta(g, X(s.s2) - 6, Y(0) + 17, `σ2 = ${F(s.s2)}`, { 'text-anchor': 'end', style: 'font-weight:700' });
    const lab = (sv, tv, txt, col) => {
      const dx = X(sv) - X(s.m), dy = Y(tv) - Y(0), L = Math.hypot(dx, dy) || 1;
      etiqueta(g, X(sv) + dx / L * 12, Y(tv) + dy / L * 12 + 4, txt, { 'text-anchor': dx >= 0 ? 'start' : 'end', style: `fill:${col};font-weight:700` });
    };
    punto(s.sx, s.txy, 'var(--red)', 6); punto(s.sy, -s.txy, 'var(--red)', 5);
    lab(s.sx, s.txy, 'X', 'var(--red)'); lab(s.sy, -s.txy, 'Y', 'var(--red)');
    if (rot) { punto(s.rot.sx, s.rot.txy, 'var(--blue)', 7); punto(s.rot.sy, -s.rot.txy, 'var(--blue)', 5); lab(s.rot.sx, s.rot.txy, "X′", 'var(--blue)'); lab(s.rot.sy, -s.rot.txy, "Y′", 'var(--blue)'); }
    if (sel) punto(sel.s, sel.t, 'var(--ora)', 6);
  } else {
    const s = sol;
    const [c12, c23, c13] = s.C;
    const fondo = el('g', {});
    fondo.append(el('circle', { cx: X(c13.c), cy: Y(0), r: c13.r * k, fill: 'var(--dome)', stroke: 'none' }));
    fondo.append(el('circle', { cx: X(c12.c), cy: Y(0), r: c12.r * k, fill: 'var(--bg)', stroke: 'none' }));
    fondo.append(el('circle', { cx: X(c23.c), cy: Y(0), r: c23.r * k, fill: 'var(--bg)', stroke: 'none' }));
    g.insertBefore(fondo, g.firstChild);
    for (const cc of s.C) circ(cc.c, cc.r, { stroke: 'var(--ink)', 'stroke-width': 1.8 });
    const cols = ['var(--red)', 'var(--ink)', 'var(--blue)'];
    s.pr.forEach((v, i) => { punto(v, 0, cols[i]); etiqueta(g, X(v), Y(0) + 18 + (i === 1 ? 14 : 0), `σ${'₁₂₃'[i]} = ${F(v)}`, { 'text-anchor': i === 0 ? 'start' : i === 2 ? 'end' : 'middle', style: `fill:${cols[i]};font-weight:700` }); });
    punto(c13.c, s.tabs, 'var(--teal)', 4.5);
    etiqueta(g, X(c13.c) + 8, Y(s.tabs) - 4, `τmáx = ${F(s.tabs)}`, { style: 'fill:var(--teal);font-weight:600' });
    s.caras.forEach((c, i) => { punto(c.s, c.t, 'var(--grey)', 3.5); etiqueta(g, X(c.s) + 6, Y(c.t) - 5, ['x', 'y', 'z'][i], { style: 'fill:var(--grey)' }); });
    if (s.pl) { punto(s.pl.sn, s.pl.tn, 'var(--ora)', 5.5); etiqueta(g, X(s.pl.sn) + 8, Y(s.pl.tn) + 4, 'n', { style: 'fill:var(--ora);font-weight:700' }); }
    if (sel) punto(sel.s, sel.t, 'var(--ora)', 4);
  }
  g.append(el('g', { class: 'hov' }));
}
const F2 = (v) => { const a = Math.abs(v); return a >= 1e4 ? fmt(v, 0) : String(parseFloat(v.toPrecision(4))).replace('.', ','); };

// ---------- elemento ----------
function dibujarElemento() {
  const svg = $('sv-el');
  svg.innerHTML = '';
  if (!sol) { svg.setAttribute('height', 0); return; }
  const W = Math.max(280, svg.clientWidth || 400);
  if (sol.tipo === '2d') return elemento2d(svg, W);
  return elemento3d(svg, W);
}
function elemento2d(svg, W) {
  const s = sol, H = Math.round(Math.min(340, Math.max(220, W * 0.62)));
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const v = state.vista;
  const th2 = v === 'pr' ? s.tp1 : v === 'cort' ? s.ts1 : s.th;
  const st2 = M.girar(s.sx, s.sy, s.txy, th2);
  const tit2 = v === 'pr' ? `Principales, θp1 = ${fmt(th2, 1)}°` : v === 'cort' ? `Cortante máximo, θs = ${fmt(th2, 1)}°` : `Girado, θ = ${fmt(th2, 1)}°`;
  const sm = Math.max(1e-12, Math.abs(s.sx), Math.abs(s.sy), Math.abs(s.txy), Math.abs(s.s1), Math.abs(s.s2), s.R);
  if (W < 520) { // uno debajo del otro
    const h1 = Math.round(Math.min(300, W * 0.8));
    svg.setAttribute('height', 2 * h1); svg.setAttribute('viewBox', `0 0 ${W} ${2 * h1}`);
    dibujarCuadro(svg, W / 2, h1 / 2 + 8, W, h1, 0, { sx: s.sx, sy: s.sy, txy: s.txy }, sm, 'Original, θ = 0°', 0);
    svg.append(el('line', { x1: 10, x2: W - 10, y1: h1, y2: h1, stroke: 'var(--line)' }));
    dibujarCuadro(svg, W / 2, h1 + h1 / 2 + 8, W, h1, th2, st2, sm, tit2, h1);
    return;
  }
  const cw = W / 2;
  dibujarCuadro(svg, cw / 2, H / 2 + 8, cw, H, 0, { sx: s.sx, sy: s.sy, txy: s.txy }, sm, 'Original, θ = 0°', 0);
  svg.append(el('line', { x1: cw, x2: cw, y1: 10, y2: H - 10, stroke: 'var(--line)' }));
  dibujarCuadro(svg, cw + cw / 2, H / 2 + 8, cw, H, th2, st2, sm, tit2, 0);
}
function dibujarCuadro(svg, cx, cy, cw, H, th, st, sm, tit, y0) {
  const g = el('g', {}); svg.append(g);
  const h = Math.min(cw, H) * 0.17, Lm = Math.min(cw, H) * 0.2;
  texto(g, cx, y0 + 18, tit, { 'text-anchor': 'middle', style: 'font-weight:700;font-size:13px' });
  // ejes x, y de referencia
  const ax = Math.min(cw, H) * 0.44;
  g.append(el('line', { x1: cx, y1: cy, x2: cx + ax, y2: cy, stroke: 'var(--line)', 'stroke-width': 1 }));
  g.append(el('line', { x1: cx, y1: cy, x2: cx, y2: cy - ax, stroke: 'var(--line)', 'stroke-width': 1 }));
  texto(g, cx + ax + 2, cy + 4, 'x', { style: 'fill:var(--grey)' });
  texto(g, cx - 4, cy - ax - 4, 'y', { style: 'fill:var(--grey)', 'text-anchor': 'end' });
  const c = Math.cos(th * RAD), s = Math.sin(th * RAD);
  const P = (u, w) => [cx + u * c - w * s, cy - (u * s + w * c)]; // coordenadas locales x', y' → pantalla
  const D = (u, w) => [u * c - w * s, -(u * s + w * c)];
  const esq = [P(-h, -h), P(h, -h), P(h, h), P(-h, h)];
  g.append(el('polygon', { points: esq.map((p) => p.join(',')).join(' '), fill: 'var(--soft)', stroke: 'var(--ink)', 'stroke-width': 1.8 }));
  if (Math.abs(th) > 1e-9) {
    const [ex, ey] = P(ax * 0.98, 0);
    flecha(g, cx, cy, ex, ey, 'var(--blue)', 1.2);
    texto(g, ex + 3, ey - 3, "x′", { style: 'fill:var(--blue);font-weight:700' });
    // arco θ
    const r = h * 0.55, a0 = 0, a1 = th;
    g.append(el('path', { d: `M${cx + r},${cy} A${r},${r} 0 0 ${th > 0 ? 0 : 1} ${cx + r * Math.cos(a1 * RAD)},${cy - r * Math.sin(a1 * RAD)}`, fill: 'none', stroke: 'var(--blue)', 'stroke-width': 1.2 }));
    void a0;
  }
  const len = (v) => (Math.abs(v) < sm * 1e-6 ? 0 : 10 + (Lm - 10) * Math.abs(v) / sm);
  const val = state.op.val;
  // normales: caras +x', -x', +y', -y'
  const caras = [[1, 0, st.sx], [-1, 0, st.sx], [0, 1, st.sy], [0, -1, st.sy]];
  caras.forEach(([nu, nw, sv], i) => {
    const L = len(sv); if (!L) return;
    const [fx, fy] = P(nu * (h + 3), nw * (h + 3)), [dx, dy] = D(nu, nw);
    const col = sv > 0 ? 'var(--red)' : 'var(--blue)';
    if (sv > 0) flecha(g, fx, fy, fx + dx * L, fy + dy * L, col);
    else flecha(g, fx + dx * L, fy + dy * L, fx, fy, col);
    if (val && (i === 0 || i === 2)) {
      const [tx, ty] = [fx + dx * (L + 8), fy + dy * (L + 8)];
      etiqueta(g, tx, ty + 4, F(sv), { 'text-anchor': dx > 0.3 ? 'start' : dx < -0.3 ? 'end' : 'middle', style: `fill:${col};font-weight:600;font-size:11px` });
    }
  });
  // cortantes: cara +x' hacia +y', -x' hacia -y', +y' hacia +x', -y' hacia -x' (si τ > 0)
  const t = st.txy, Lt = len(t) ? Math.min(1.6 * h, 8 + (1.6 * h - 8) * Math.abs(t) / sm) : 0;
  if (Lt) {
    const sh = [[1, 0, 0, 1], [-1, 0, 0, -1], [0, 1, 1, 0], [0, -1, -1, 0]];
    sh.forEach(([nu, nw, du, dw], i) => {
      const off = h + 9;
      const [mx, my] = P(nu * off, nw * off), [dx, dy] = D(du * Math.sign(t), dw * Math.sign(t));
      flecha(g, mx - dx * Lt / 2, my - dy * Lt / 2, mx + dx * Lt / 2, my + dy * Lt / 2, 'var(--teal)', 1.8);
      if (val && i === 0) {
        const [tx, ty] = P(nu * (off + 8), nw * (off + 8));
        const [ex, ey] = [mx + dx * Lt / 2, my + dy * Lt / 2];
        etiqueta(g, (tx + ex) / 2 + 6, (ty + ey) / 2 + (dy < 0 ? -4 : 12), F(Math.abs(t)), { style: 'fill:var(--teal);font-weight:600;font-size:11px' });
      }
    });
  }
}
function elemento3d(svg, W) {
  const s = sol, H = Math.round(Math.min(420, Math.max(300, W * 0.75)));
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const g = el('g', {}); svg.append(g);
  const cx = W / 2, cy = H / 2 + 14, sc = Math.min(W * 0.8, H) * 0.3;
  // proyección oblicua: x hacia abajo a la izquierda, y a la derecha, z arriba
  const ex = [-0.62, 0.42], ey = [1, 0], ez = [0, -1];
  const P = (x, y, z) => [cx + sc * (x * ex[0] + y * ey[0] + z * ez[0]), cy + sc * (x * ex[1] + y * ey[1] + z * ez[1])];
  const D = (x, y, z) => { const a = [x * ex[0] + y * ey[0] + z * ez[0], x * ex[1] + y * ey[1] + z * ez[1]]; const L = Math.hypot(...a) || 1; return [a[0] / L, a[1] / L]; };
  if (state.vista3 === 'pr') {
    texto(g, W / 2, 18, 'Direcciones principales', { 'text-anchor': 'middle', style: 'font-weight:700;font-size:13px' });
    const A = 1.5;
    [['x', [A, 0, 0]], ['y', [0, A, 0]], ['z', [0, 0, A]]].forEach(([n, v]) => {
      const [x2, y2] = P(...v); flecha(g, cx, cy, x2, y2, 'var(--grey)', 1); texto(g, x2 + 4, y2 + 4, n, { style: 'fill:var(--grey)' });
    });
    const cols = ['var(--red)', 'var(--ink)', 'var(--blue)'];
    s.eig.forEach((e, i) => {
      const [x2, y2] = P(...e.n.map((x) => x * 1.25));
      const [x1, y1] = P(...e.n.map((x) => -x * 1.25));
      g.append(el('line', { x1, y1, x2: cx, y2: cy, stroke: cols[i], 'stroke-width': 1.4, 'stroke-dasharray': '4 3' }));
      flecha(g, cx, cy, x2, y2, cols[i], 2.4);
      etiqueta(g, x2 + 5, y2 - 4, `σ${'₁₂₃'[i]} = ${F(e.v)}`, { style: `fill:${cols[i]};font-weight:700` });
    });
    texto(g, 8, H - 10, 'Las líneas discontinuas son el sentido opuesto (misma dirección).', { style: 'fill:var(--grey);font-size:11px' });
    return;
  }
  texto(g, W / 2, 18, 'Tensiones en las caras visibles', { 'text-anchor': 'middle', style: 'font-weight:700;font-size:13px' });
  const h = 0.5;
  const V = (a, b, c) => P(a * h, b * h, c * h);
  const cara = (pts, f) => g.append(el('polygon', { points: pts.map((p) => V(...p).join(',')).join(' '), fill: f, stroke: 'var(--ink)', 'stroke-width': 1.6 }));
  cara([[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], 'var(--soft)');
  cara([[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], 'var(--soft)');
  cara([[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], 'var(--soft)');
  const T = s.T, sm = Math.max(1e-12, ...T.flat().map(Math.abs));
  const Lm = 1.0;
  const len = (v) => (Math.abs(v) < sm * 1e-6 ? 0 : 0.3 + (Lm - 0.3) * Math.abs(v) / sm);
  const val = state.op.val;
  const ejes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const nom = ['x', 'y', 'z'];
  for (let i = 0; i < 3; i++) {
    const c0 = ejes[i].map((x) => x * h);
    for (let j = 0; j < 3; j++) {
      const v = T[i][j], L = len(v); if (!L) continue;
      const d = ejes[j].map((x) => x * Math.sign(v) * L);
      let a, b;
      if (i === j) { // normal: sale si tracción, entra si compresión
        const base = ejes[i].map((x) => x * (h + 0.04));
        if (v > 0) { a = base; b = base.map((x, k) => x + d[k]); }
        else { a = base.map((x, k) => x - d[k]); b = base; }
        const [x1, y1] = P(...a), [x2, y2] = P(...b);
        const col = v > 0 ? 'var(--red)' : 'var(--blue)';
        flecha(g, x1, y1, x2, y2, col, 2);
        if (val) { const tip = v > 0 ? [x2, y2] : [x1, y1]; const dd = D(...ejes[i]); etiqueta(g, tip[0] + dd[0] * 10, tip[1] + dd[1] * 10 + 4, `σ${nom[i]} ${F(v)}`, { 'text-anchor': dd[0] < -0.3 ? 'end' : dd[0] > 0.3 ? 'start' : 'middle', style: `fill:${col};font-weight:600;font-size:11px` }); }
      } else { // cortante, sobre la cara, centrado y algo desplazado según j
        const off = ejes.find((_, k) => k !== i && k !== j).map((x) => x * h * 0.45);
        a = c0.map((x, k) => x + off[k] - d[k] / 2); b = c0.map((x, k) => x + off[k] + d[k] / 2);
        const [x1, y1] = P(...a), [x2, y2] = P(...b);
        flecha(g, x1, y1, x2, y2, 'var(--teal)', 1.8);
        if (val) etiqueta(g, x2 + 4, y2 + (y2 > y1 ? 12 : -4), `τ${nom[i]}${nom[j]} ${F(v)}`, { style: 'fill:var(--teal);font-weight:600;font-size:11px' });
      }
    }
  }
  const [ox, oy] = [24, H - 24];
  [['x', ex], ['y', ey], ['z', ez]].forEach(([n, e]) => { flecha(g, ox, oy, ox + e[0] * 26, oy + e[1] * 26, 'var(--grey)', 1); texto(g, ox + e[0] * 32 - 3, oy + e[1] * 32 + 4, n, { style: 'fill:var(--grey)' }); });
}

// ---------- lectura y arrastre en el círculo ----------
function thDesde(ev) {
  if (!sol || sol.tipo !== '2d' || !geo || sol.hid) return null;
  const r = $('sv-mohr').getBoundingClientRect();
  const sx = (ev.clientX - r.left) * geo.W / r.width, sy = (ev.clientY - r.top) * geo.H / r.height;
  const ds = (sx - geo.X(sol.m)) / geo.k, dt = (sy - geo.Y(0)) / (geo.k * geo.sg);
  return M.n90(sol.tp1 + 0.5 * Math.atan2(-dt, ds) / RAD);
}
function leer(ev) {
  const lect = $('lect');
  if (!sol || !geo) return;
  const r = $('sv-mohr').getBoundingClientRect();
  const px = (ev.clientX - r.left) * geo.W / r.width, py = (ev.clientY - r.top) * geo.H / r.height;
  const hov = $('sv-mohr').querySelector('.hov'); if (!hov) return;
  hov.innerHTML = '';
  const u = esc(UN());
  if (sol.tipo === '2d') {
    if (sol.hid) { lect.hidden = true; return; }
    let th = thDesde(ev);
    if (arrastre) th = Math.round(th * 2) / 2;
    const st = M.girar(sol.sx, sol.sy, sol.txy, th);
    hov.append(el('line', { x1: geo.X(sol.m), y1: geo.Y(0), x2: geo.X(st.sx), y2: geo.Y(st.txy), stroke: 'var(--ora)', 'stroke-dasharray': '4 3' }));
    hov.append(el('circle', { cx: geo.X(st.sx), cy: geo.Y(st.txy), r: 5, fill: 'var(--ora)' }));
    lect.innerHTML = `<b>θ = ${fmt(th, 1)}°</b><br>σ<sub>x′</sub> = ${F(st.sx)} ${u}<br>τ<sub>x′y′</sub> = ${F(st.txy)} ${u}<br>σ<sub>y′</sub> = ${F(st.sy)} ${u}<br><span style="color:var(--grey)">${arrastre ? 'Suelta para fijar θ' : 'Pulsa o arrastra para girar'}</span>`;
  } else {
    const s = (px - geo.W / 2) / geo.k + geo.mid, t = -(py - geo.H / 2) / (geo.k * geo.sg);
    lect.innerHTML = `σ = ${F(s)} ${u}<br>τ = ${F(Math.abs(t))} ${u}`;
  }
  lect.hidden = false;
}
const svM = $('sv-mohr');
svM.addEventListener('pointermove', (ev) => { leer(ev); if (arrastre) fijarTh(thDesde(ev)); });
svM.addEventListener('pointerleave', () => { if (!arrastre) { $('lect').hidden = true; const h = svM.querySelector('.hov'); if (h) h.innerHTML = ''; } });
// Con el dedo solo se arrastra desde el punto X′: el resto del dibujo deja desplazar la página
function cercaDeX(ev) {
  if (!sol || sol.tipo !== '2d' || sol.hid || !geo) return false;
  const r = svM.getBoundingClientRect();
  return Math.hypot((ev.clientX - r.left) * geo.W / r.width - geo.X(sol.rot.sx), (ev.clientY - r.top) * geo.H / r.height - geo.Y(sol.rot.txy)) < 32;
}
svM.addEventListener('touchstart', (ev) => { if (ev.touches.length === 1 && cercaDeX(ev.touches[0])) ev.preventDefault(); }, { passive: false });
svM.addEventListener('click', (ev) => { if (ev.pointerType === 'touch') { fijarTh(thDesde(ev)); $('lect').hidden = true; } });
svM.addEventListener('pointerdown', (ev) => {
  if (!sol || sol.tipo !== '2d' || sol.hid) return;
  if (ev.pointerType === 'touch' && !cercaDeX(ev)) return;
  arrastre = true; try { svM.setPointerCapture(ev.pointerId); } catch (e) { /* sin captura */ }
  fijarTh(thDesde(ev)); leer(ev);
});
const soltar = () => { if (arrastre) { arrastre = false; $('lect').hidden = true; } };
svM.addEventListener('pointerup', soltar); svM.addEventListener('pointercancel', soltar);
function fijarTh(th) {
  if (th == null || !isFinite(th)) return;
  th = Math.round(th * 2) / 2;
  if (state.vista !== 'rot') state.vista = 'rot';
  const nuevo = limpio(th);
  if (nuevo === state.f.th) return;
  state.f.th = nuevo; state.ej = '';
  $('th').value = nuevo; $('thr').value = th; $('nota-ej').textContent = '';
  calcular();
}

// ---------- eventos ----------
document.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => {
  state.modo = b.dataset.modo; state.ej = ''; sel = null; sincronizar(); calcular();
}));
for (const k of CAMPOS) {
  const e = $(k);
  e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', () => {
    state.f[k] = e.value; state.ej = '';
    if (k === 'th') { const t = num(e.value); if (isFinite(t)) $('thr').value = Math.max(-90, Math.min(90, t)); }
    if (e.tagName === 'SELECT') sincronizar(); else $('nota-ej').textContent = '';
    calcular();
  });
}
$('thr').addEventListener('input', (ev) => { state.f.th = limpio(+ev.target.value); state.ej = ''; state.vista = 'rot'; $('th').value = state.f.th; calcular(); });
$('ej').addEventListener('change', (ev) => { if (!ev.target.value) return; const n = ev.target.value; X.cambiar(() => { cargarEjemplo(n); sel = null; sincronizar(); calcular(); }, true); ev.target.value = ''; });
for (const k of ['c3', 'ang', 'val']) $('o-' + k).addEventListener('change', (ev) => { state.op[k] = ev.target.checked; guardar(); dibujarTodo(); });
$('vista').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-v]'); if (!b) return;
  if (state.modo === '2d') state.vista = b.dataset.v; else state.vista3 = b.dataset.v;
  guardar(); pintarVista(); dibujarElemento();
});
$('tab').addEventListener('click', (ev) => {
  const tr = ev.target.closest('tr[data-th]'); if (!tr) return;
  fijarTh(+tr.dataset.th);
});
$('copiar-tex').addEventListener('click', async (ev) => {
  ev.preventDefault(); ev.stopPropagation();
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});
const ro = new ResizeObserver(() => dibujarTodo());
ro.observe(svM);

// ---------- informe en PDF, enlace y copia de los datos ----------
const valida = (d) => !!(d && d.f && typeof d.f === 'object' && ['2d', '3d'].includes(d.modo) && CAMPOS.every((k) => d.f[k] === undefined || typeof d.f[k] === 'string')
  && (d.f.u === undefined || M.UNI[d.f.u]) && ['abajo', 'arriba', undefined].includes(d.f.conv));
Informe.boton($('acciones'), () => {
  if (!sol) return 'Corrige los datos antes de exportar.';
  const f = state.f, u = esc(UN()), d3 = sol.tipo === '3d' || state.modo === '3d', v = (k) => esc(String(f[k]).replace('.', ','));
  const filas = [['Estado', d3 ? 'Triaxial (3D)' : 'Tensión plana'],
    ['Tensiones', (d3 ? ['sx', 'sy', 'sz', 'txy', 'tyz', 'txz'] : ['sx', 'sy', 'txy']).map((k) => `${k[0] === 's' ? 'σ' : 'τ'}<sub>${k.slice(1)}</sub> = ${v(k)} ${u}`).join(' · ')]];
  if (!d3) filas.push(['Giro', `θ = ${v('th') || '0'}° (antihorario)`]);
  else if (f.nx || f.ny || f.nz) filas.push(['Plano n', `(${['nx', 'ny', 'nz'].map((k) => v(k) || '0').join('; ')})`]);
  if (f.fy) filas.push(['Límite elástico', `f<sub>y</sub> = ${v('fy')} ${u}`]);
  return {
    titulo: 'Círculo de Mohr', nombre: `mohr-${state.modo}`, pie: 'la calculadora del círculo de Mohr', filas,
    kpis: [$('kpis')], tablas: [[$('t-tab').textContent, $('tab')]],
    figuras: [[svM, $('t-mohr').textContent, 600], [$('sv-el'), 'Elemento', 600]], tituloFiguras: 'Dibujos',
    pasos: [['Resolución paso a paso', $('pasos')]],
  };
});
const X = Extras.iniciar({ clave: 'mohr-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => { sel = null; start(d); }, huella: (d) => ({ modo: d.modo, f: d.f }) });

function start(d) {
  state = DEF();
  if (!d || !d.f) { try { d = JSON.parse(localStorage.getItem('mohr-v1') || 'null'); } catch (e) { d = null; } if (!valida(d)) d = null; }
  if (d && d.f) Object.assign(state, { modo: d.modo === '3d' ? '3d' : '2d', f: { ...BASE, ...d.f }, op: { ...state.op, ...(d.op || {}) }, vista: d.vista || 'rot', vista3: d.vista3 || 'dado', ej: d.ej || '' });
  else cargarEjemplo('hib');
  // un ejemplo guardado sin tocar no cuenta como datos propios
  const e = EJ[state.ej];
  if (e && e.modo === state.modo && JSON.stringify(state.f) === JSON.stringify({ ...BASE, conv: state.f.conv, ...e.f })) X.marcarEjemplo();
  sincronizar(); calcular();
}
window.claude?.hot?.snapshot?.(() => state);
function probarEjemplo() { const e = $('ej'); e.value = 'hib'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
