{
const C = Ciclos, A = Aire;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s === '' || s == null ? NaN : Number(String(s).trim().replace(',', '.')));
const { fmt, fsig } = C;
const KP = { kPa: 1, bar: 100, MPa: 1000 };
const limpio = (x) => String(parseFloat(x.toPrecision(5))).replace('.', ',');

const CAMPOS = ['modelo', 'k', 'up', 'tu', 'p1', 'T1', 'r', 'motto', 'votto', 'mdie', 'vdie', 'mmix', 'a1', 'a2', 'rp', 'T3b', 'etac', 'etat', 'eps', 'mdot', 'Vd', 'rpm', 'tiempos'];
const BASE = { modelo: 'var', k: '1,4', up: 'kPa', tu: 'K', p1: '100', T1: '290', r: '8', motto: 'q', votto: '800', mdie: 'rc', vdie: '2', mmix: 'pT', a1: '7000', a2: '2000', rp: '8', T3b: '1300', etac: '100', etat: '100', eps: '0', mdot: '', Vd: '', rpm: '', tiempos: '4' };
const EJ = {
  otto: { ciclo: 'otto', f: { modelo: 'var', up: 'kPa', tu: 'C', p1: '100', T1: '17', r: '8', motto: 'q', votto: '800', Vd: '', rpm: '' }, nota: 'Ejemplo clásico: r = 8, aire a 100 kPa y 17 °C, 800 kJ/kg a volumen constante. Resultado del libro: Tmáx = 1575 K, pmáx = 4,345 MPa, η = 52,3 % y PME = 574 kPa.' },
  ottofrio: { ciclo: 'otto', f: { modelo: 'const', k: '1,4', up: 'kPa', tu: 'C', p1: '100', T1: '17', r: '8', motto: 'q', votto: '800', Vd: '1600', rpm: '4000', tiempos: '4' }, nota: 'El mismo Otto con aire frío (k = 1,4): el rendimiento sale de η = 1 − 1/r^(k−1) = 56,5 %, más que con cp variable. Con 1600 cm³ a 4000 rpm se calcula también la potencia del ciclo teórico.' },
  diesel: { ciclo: 'diesel', f: { modelo: 'const', k: '1,4', up: 'kPa', tu: 'C', p1: '100', T1: '27', r: '18', mdie: 'rc', vdie: '2', Vd: '', rpm: '' }, nota: 'Diesel de aire frío: r = 18, relación de corte 2, aire a 100 kPa y 27 °C. Fíjate en que a igual r un Diesel rinde menos que un Otto, pero admite r mucho mayores.' },
  dieselvar: { ciclo: 'diesel', f: { modelo: 'var', up: 'bar', tu: 'K', p1: '1', T1: '300', r: '18', mdie: 'T3', vdie: '2000', Vd: '', rpm: '' }, nota: 'Diesel con cp variable: r = 18, aire a 1 bar y 300 K, temperatura máxima 2000 K.' },
  mixto: { ciclo: 'mixto', f: { modelo: 'var', up: 'bar', tu: 'K', p1: '1', T1: '300', r: '16', mmix: 'pT', a1: '70', a2: '2000', Vd: '', rpm: '' }, nota: 'Ciclo mixto típico de examen: r = 16, aire a 1 bar y 300 K, presión máxima 70 bar y temperatura máxima 2000 K.' },
  brayton: { ciclo: 'brayton', f: { modelo: 'var', up: 'kPa', tu: 'K', p1: '100', T1: '300', rp: '8', T3b: '1300', etac: '100', etat: '100', eps: '0', mdot: '' }, nota: 'Brayton ideal: rp = 8, 300 K a la entrada del compresor y 1300 K a la de la turbina. Libro: r_bw = 40,3 % y η = 42,6 %.' },
  braytonreal: { ciclo: 'brayton', f: { modelo: 'var', up: 'kPa', tu: 'K', p1: '100', T1: '300', rp: '8', T3b: '1300', etac: '80', etat: '85', eps: '0', mdot: '' }, nota: 'El mismo Brayton con compresor del 80 % y turbina del 85 %: r_bw sube al 59,2 % y η cae al 26,6 %.' },
  regen: { ciclo: 'brayton', f: { modelo: 'var', up: 'kPa', tu: 'K', p1: '100', T1: '300', rp: '8', T3b: '1300', etac: '80', etat: '85', eps: '80', mdot: '10' }, nota: 'El Brayton real anterior con un regenerador de eficacia 80 %: η sube al 36,9 %. Con ṁ = 10 kg/s salen las potencias.' },
};

let state;
const DEF = () => ({ ciclo: 'otto', f: { ...BASE }, op: { aux: false, area: true, log: false }, ej: 'otto' });
function cargarEjemplo(n) {
  const e = EJ[n];
  state.ciclo = e.ciclo; state.f = { ...BASE, ...e.f }; state.ej = n;
}
const guardar = () => { try { localStorage.setItem('aire-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };

// ---------- unidades ----------
const pU = (kPa) => kPa / KP[state.f.up];
const Fp = (kPa) => limpio(pU(kPa));
const tC = () => state.f.tu === 'C';
const TU = () => (tC() ? '°C' : 'K');
const Ft = (T) => fmt(tC() ? T - 273.15 : T, 2);
const leerT = (s) => num(s) + (tC() ? 273.15 : 0);
const leerP = (s) => num(s) * KP[state.f.up];

function config() {
  const f = state.f, c = { ciclo: state.ciclo, modelo: f.modelo, k: num(f.k), p1: leerP(f.p1), T1: leerT(f.T1), r: num(f.r) };
  if (c.ciclo === 'otto') { c.modoQ = f.motto; const v = num(f.votto); if (f.motto === 'q') c.q = v; else if (f.motto === 'T3') c.T3 = leerT(f.votto); else c.rpv = v; }
  if (c.ciclo === 'diesel') { c.modoQ = f.mdie; const v = num(f.vdie); if (f.mdie === 'q') c.q = v; else if (f.mdie === 'T3') c.T3 = leerT(f.vdie); else c.rc = v; }
  if (c.ciclo === 'mixto') { c.modoQ = f.mmix; if (f.mmix === 'pT') { c.pmax = leerP(f.a1); c.Tmax = leerT(f.a2); } else { c.alfa = num(f.a1); c.beta = num(f.a2); } }
  if (c.ciclo === 'brayton') { c.rp = num(f.rp); c.T3 = leerT(f.T3b); c.etac = num(f.etac) / 100; c.etat = num(f.etat) / 100; c.eps = (num(f.eps) || 0) / 100; c.mdot = num(f.mdot); }
  else { c.Vd = num(f.Vd); c.rpm = num(f.rpm); c.tiempos = +f.tiempos; }
  return c;
}

// ---------- formulario ----------
function sincronizar() {
  const f = state.f, ci = state.ciclo;
  for (const k of CAMPOS) { const el = $(k); if (el && el.value !== f[k]) el.value = f[k]; }
  document.querySelectorAll('[data-ciclo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ciclo === ci)));
  $('c-k').hidden = f.modelo !== 'const';
  $('c-r').hidden = ci === 'brayton';
  for (const k of ['otto', 'diesel', 'mixto', 'brayton']) $('c-' + k).hidden = ci !== k;
  $('c-motor').hidden = ci === 'brayton';
  const pu = f.up, tu = TU();
  $('l-p1').textContent = `p₁ (${pu})`; $('l-T1').textContent = `T₁ (${tu})`;
  $('l-votto').textContent = { q: 'q entrada (kJ/kg)', T3: `T₃ (${tu})`, rp: 'p₃/p₂' }[f.motto];
  $('l-vdie').textContent = { q: 'q entrada (kJ/kg)', T3: `T₃ (${tu})`, rc: 'rc = v₃/v₂' }[f.mdie];
  $('l-a1').textContent = f.mmix === 'pT' ? `p máxima (${pu})` : 'α = p₃/p₂';
  $('l-a2').textContent = f.mmix === 'pT' ? `T máxima (${tu})` : 'β = v₄/v₃';
  $('l-T3b').textContent = `T entrada turbina (${tu})`;
  for (const k of ['aux', 'area', 'log']) $('o-' + k).checked = !!state.op[k];
  $('nota-ej').textContent = state.ej && EJ[state.ej] ? EJ[state.ej].nota : '';
}
function convertirP(viejo, nuevo) {
  const f = state.f, fac = KP[viejo] / KP[nuevo];
  const conv = (k) => { const v = num(f[k]); if (isFinite(v)) f[k] = limpio(v * fac); };
  conv('p1'); if (f.mmix === 'pT') conv('a1');
}
function convertirT(viejo, nuevo) {
  const f = state.f, d = viejo === 'K' && nuevo === 'C' ? -273.15 : viejo === 'C' && nuevo === 'K' ? 273.15 : 0;
  const conv = (k) => { const v = num(f[k]); if (isFinite(v)) f[k] = limpio(v + d); };
  conv('T1'); conv('T3b'); if (f.motto === 'T3') conv('votto'); if (f.mdie === 'T3') conv('vdie'); if (f.mmix === 'pT') conv('a2');
}

// ---------- cálculo ----------
let sol = null, texSrc = '';
function calcular() {
  let s;
  try { s = C.resolver(config()); } catch (e) { s = { err: 'No se pudo calcular con estos datos.' }; }
  if (s.err) { sol = null; $('error').textContent = s.err; $('error').hidden = false; }
  else { sol = s; $('error').textContent = s.grave || ''; $('error').hidden = !s.grave; }
  pintarKpis(); pintarTablas(); pintarPasos(); dibujarTodo();
  guardar();
}
function pintarKpis() {
  if (!sol) { $('kpis').innerHTML = ''; return; }
  const r = sol.res, K = [];
  K.push(['Rendimiento η', fmt(r.eta * 100, 1), '%', 'ac']);
  K.push(['Trabajo neto', fmt(r.wnet, 1), 'kJ/kg', '']);
  K.push(['Calor que entra', fmt(r.qin, 1), 'kJ/kg', '']);
  K.push(['Calor que sale', fmt(r.qout, 1), 'kJ/kg', '']);
  if (sol.cerrado) K.push(['PME', Fp(r.pme), state.f.up, '']);
  else K.push(['Relación de acoplamiento', fmt(r.rbw * 100, 1), '%', '']);
  K.push(['T máxima', Ft(r.Tmax), TU(), '']);
  K.push(['p máxima', Fp(r.pmax), state.f.up, '']);
  K.push(['η de Carnot', fmt(r.etaC * 100, 1), '%', '']);
  if (r.etaF != null && sol.V) K.push(['η con aire frío', fmt(r.etaF * 100, 1), '%', '']);
  if (r.pot > 0) K.push(['Potencia teórica', fsig(r.pot, 4), 'kW', 'ac']);
  else if (r.Wciclo > 0) K.push(['Trabajo por ciclo', fsig(r.Wciclo * 1000, 4), 'J', '']);
  if (r.Wn > 0) K.push(['Potencia neta', fsig(r.Wn >= 1e4 ? r.Wn / 1000 : r.Wn, 4), r.Wn >= 1e4 ? 'MW' : 'kW', 'ac']);
  $('kpis').innerHTML = K.map(([k, v, u, c]) => `<div class="kpi ${c}"><small>${k}</small><b>${v} <i>${u}</i></b></div>`).join('');
}
function pintarTablas() {
  if (!sol) { $('test').innerHTML = ''; $('tproc').innerHTML = ''; $('avisos').textContent = ''; $('leg-reg').hidden = true; return; }
  const cab = `<tr><th>Estado</th><th>p (${state.f.up})</th><th>T (${TU()})</th><th>v (m³/kg)</th><th>u (kJ/kg)</th><th>h (kJ/kg)</th><th>s (kJ/(kg·K))</th></tr>`;
  const fila = (e, cls) => `<tr class="${cls || ''}${e.n === selN ? ' sel' : ''}" data-n="${esc(e.n)}"><td>${esc(e.n)}</td><td>${Fp(e.p)}</td><td>${Ft(e.T)}</td><td>${fsig(e.v, 4)}</td><td>${fmt(e.u, 2)}</td><td>${fmt(e.h, 2)}</td><td>${fmt(e.s, 4)}</td></tr>`;
  $('test').innerHTML = cab + sol.est.map((e) => fila(e)).join('') + sol.ideales.map((e) => fila(e, 'ideal')).join('');
  const d = sol.cerrado ? 'Δu' : 'Δh';
  let qs = 0, ws = 0;
  $('tproc').innerHTML = `<tr><th>Proceso</th><th>Tipo</th><th>q (kJ/kg)</th><th>w (kJ/kg)</th><th>${d} (kJ/kg)</th></tr>` + sol.proc.map((p) => {
    const a = sol.est[p.a], b = sol.est[p.b];
    if (!p.interno) qs += p.q;
    ws += p.w;
    return `<tr><td>${a.n}→${b.n}</td><td style="text-align:left">${esc(p.nombre)}</td><td>${fmt(p.q, 2)}</td><td>${fmt(p.w, 2)}</td><td>${fmt(p.d, 2)}</td></tr>`;
  }).join('') + `<tr class="tot"><td>Ciclo</td><td style="text-align:left">${sol.proc.some((p) => p.interno) ? 'Suma (sin el regenerador, que es interno)' : 'Suma'}</td><td>${fmt(qs, 2)}</td><td>${fmt(ws, 2)}</td><td>0,00</td></tr>`;
  $('avisos').textContent = sol.avisos.join(' ');
  $('leg-reg').hidden = !sol.proc.some((p) => p.interno);
}
function inline(s) {
  return s.split('$').map((seg, k) => (k % 2 ? (window.katex ? katex.renderToString(seg, { throwOnError: false }) : esc(seg)) : seg)).join('');
}
function pintarPasos() {
  if (!sol) { $('pasos').innerHTML = ''; texSrc = ''; return; }
  const K = window.katex;
  $('pasos').innerHTML = sol.pasos.map((s) => `<h4>${esc(s.t)}</h4>` + s.b.map((b) => b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false }) : esc(b.eq)}</div>`).join('')).join('');
  texSrc = C.latex(sol, 'Ciclo ' + C.NOMBRES[state.ciclo] + ' de aire estándar');
  $('tex-src').value = texSrc;
}

// ---------- diagramas ----------
const FIG = {
  pv: { svg: $('sv-pv'), lect: $('lect-pv'), geo: null },
  ts: { svg: $('sv-ts'), lect: $('lect-ts'), geo: null },
};
function colorProc(p) { return p.interno ? 'var(--ora)' : p.q > 1e-9 ? 'var(--red)' : p.q < -1e-9 ? 'var(--blue)' : 'var(--ink)'; }
function ticks(lo, hi, n) {
  const paso0 = (hi - lo) / n, e = Math.pow(10, Math.floor(Math.log10(paso0))), r = paso0 / e;
  const paso = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * e;
  const out = [];
  for (let t = Math.ceil(lo / paso) * paso; t <= hi + 1e-9 * paso; t += paso) out.push(+t.toPrecision(12));
  return out;
}
function ticksLog(lo, hi) {
  const out = [];
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const m of [1, 2, 5]) { const t = m * 10 ** e; if (t >= lo * 0.999 && t <= hi * 1.001) out.push(t); }
  return out;
}
function dibujarTodo() { dibujar('pv'); dibujar('ts'); }
function dibujar(id) {
  const F = FIG[id], svg = F.svg;
  const w = svg.clientWidth || 400, h = Math.round(Math.max(280, Math.min(460, w * 0.82)));
  svg.setAttribute('height', h); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (!sol) { svg.innerHTML = ''; F.geo = null; return; }
  const m = sol.m, est = sol.est;
  const tray = sol.proc.map((p) => C.trayectoria(m, est[p.a], est[p.b], p.linea));
  const pts = tray.flat().concat(sol.ideales);
  const log = id === 'pv' && state.op.log;
  const xk = id === 'pv' ? 'v' : 's', yk = id === 'pv' ? 'p' : 'T';
  const xs = pts.map((q) => q[xk]), ys = pts.map((q) => q[yk]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (log) { x0 /= 1.25; x1 *= 1.25; y0 /= 1.4; y1 *= 1.4; }
  else {
    const dx = (x1 - x0) || 1, dy = (y1 - y0) || 1;
    x0 -= dx * 0.08; x1 += dx * 0.1; y1 += dy * 0.1;
    y0 = id === 'pv' ? 0 : Math.max(0, y0 - dy * 0.12);
    if (id === 'pv') x0 = 0;
  }
  const M = { l: 56, r: 14, t: 22, b: 40 };
  const fx = log ? (x) => (Math.log(x) - Math.log(x0)) / (Math.log(x1) - Math.log(x0)) : (x) => (x - x0) / (x1 - x0);
  const fy = log ? (y) => (Math.log(y) - Math.log(y0)) / (Math.log(y1) - Math.log(y0)) : (y) => (y - y0) / (y1 - y0);
  const X = (x) => M.l + fx(x) * (w - M.l - M.r), Y = (y) => h - M.b - fy(y) * (h - M.t - M.b);
  const ix = (px) => { const t = (px - M.l) / (w - M.l - M.r); return log ? x0 * Math.pow(x1 / x0, t) : x0 + t * (x1 - x0); };
  const iy = (py) => { const t = (h - M.b - py) / (h - M.t - M.b); return log ? y0 * Math.pow(y1 / y0, t) : y0 + t * (y1 - y0); };
  F.geo = { M, w, h, X, Y, ix, iy, xk, yk };
  const P = (arr) => arr.length ? 'M' + arr.map((q) => X(q[xk]).toFixed(1) + ' ' + Y(q[yk]).toFixed(1)).join('L') : '';
  const cid = 'cp-' + id;
  let s = `<defs><clipPath id="${cid}"><rect x="${M.l}" y="${M.t}" width="${w - M.l - M.r}" height="${h - M.t - M.b}"/></clipPath></defs>`;
  // rejilla
  const ylab = id === 'pv' ? (y) => limpio(pU(y)) : (y) => limpio(tC() ? y - 273.15 : y);
  let yt;
  if (id === 'pv') { const a = pU(y0), b = pU(y1); yt = (log ? ticksLog(a, b) : ticks(a, b, 6)).map((t) => t * KP[state.f.up]); }
  else { const off = tC() ? 273.15 : 0; yt = ticks(y0 - off, y1 - off, 6).map((t) => t + off); }
  const xt = log ? ticksLog(x0, x1) : ticks(x0, x1, 6);
  for (const t of yt) s += `<line x1="${M.l}" x2="${w - M.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${M.l - 6}" y="${Y(t) + 4}" text-anchor="end">${ylab(t)}</text>`;
  for (const t of xt) s += `<line y1="${M.t}" y2="${h - M.b}" x1="${X(t)}" x2="${X(t)}" stroke="var(--line)"/><text x="${X(t)}" y="${h - M.b + 16}" text-anchor="middle">${limpio(t)}</text>`;
  s += `<text x="${w - M.r}" y="${h - 6}" text-anchor="end" style="fill:var(--grey)">${id === 'pv' ? 'v (m³/kg)' : 's (kJ/kg·K)'}</text><text x="${M.l - 6}" y="${M.t - 8}" text-anchor="start" style="fill:var(--grey)">${id === 'pv' ? 'p (' + state.f.up + ')' : 'T (' + TU() + ')'}</text>`;
  s += `<g clip-path="url(#${cid})">`;
  // líneas auxiliares por los estados
  if (state.op.aux) {
    const R = m.R, n = 60;
    const lineas = [];
    if (id === 'ts') {
      const Ta = Math.max(m.Tmin, y0), Tb = Math.min(m.Tmax, y1);
      const ps = [...new Set(est.map((e) => +e.p.toPrecision(6)))], vs = [...new Set(est.map((e) => +e.v.toPrecision(6)))];
      for (const p of ps) { const arr = []; for (let i = 0; i <= n; i++) { const T = Ta + (Tb - Ta) * i / n; arr.push({ T, s: m.s(T, p) }); } lineas.push({ arr, col: 'var(--blue)', lab: Fp(p) + ' ' + state.f.up }); }
      for (const v of vs) { const arr = []; for (let i = 0; i <= n; i++) { const T = Ta + (Tb - Ta) * i / n; arr.push({ T, s: m.s(T, R * T / v) }); } lineas.push({ arr, col: 'var(--teal)', lab: fsig(v, 3) + ' m³/kg', dash: '6 3' }); }
    } else {
      const Ts = [...new Set(est.map((e) => +e.T.toPrecision(6)))];
      const va = log ? x0 : Math.max(x0, (x1 - x0) * 0.01), vb = x1;
      for (const T of Ts) { const arr = []; for (let i = 0; i <= n; i++) { const v = va * Math.pow(vb / va, i / n); arr.push({ v, p: R * T / v }); } lineas.push({ arr, col: 'var(--ora)', lab: fmt(tC() ? T - 273.15 : T, 0) + ' ' + TU() }); }
    }
    const puestas = est.map((e) => [X(e[xk]), Y(e[yk])]);
    for (const l of lineas) {
      s += `<path d="${P(l.arr)}" fill="none" stroke="${l.col}" stroke-width="1" opacity="0.8"${l.dash ? ` stroke-dasharray="${l.dash}"` : ''}/>`;
      const libre = (x, y) => !puestas.some(([a, b]) => Math.abs(a - x) < 70 && Math.abs(b - y) < 13) && !est.some((e) => { const ex = X(e[xk]), ey = Y(e[yk]); return ex > x - 80 && ex < x + 14 && Math.abs(ey - y + 4) < 16; });
      const q = l.arr.slice().reverse().find((q) => X(q[xk]) < w - M.r - 4 && X(q[xk]) > M.l + 70 && Y(q[yk]) > M.t + 10 && Y(q[yk]) < h - M.b - 4 && libre(X(q[xk]), Y(q[yk])));
      if (q) puestas.push([X(q[xk]), Y(q[yk])]);
      if (q) s += `<text x="${X(q[xk]) - 3}" y="${Y(q[yk]) - 4}" text-anchor="end" style="fill:${l.col};font-size:10.5px">${esc(l.lab)}</text>`;
    }
  }
  // área del ciclo
  if (state.op.area) s += `<path d="${P(tray.flat())}Z" fill="var(--red)" opacity="0.08" stroke="none"/>`;
  // procesos
  sol.proc.forEach((p, i) => {
    const arr = tray[i], col = colorProc(p);
    const dash = p.linea === 'poli' ? ' stroke-dasharray="7 5"' : p.abierto ? ' stroke-dasharray="2 4"' : '';
    s += `<path d="${P(arr)}" fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"${dash}/>`;
    // flecha a mitad del recorrido (en pantalla)
    const xy = arr.map((q) => [X(q[xk]), Y(q[yk])]);
    let L = 0; const acc = [0];
    for (let j = 1; j < xy.length; j++) { L += Math.hypot(xy[j][0] - xy[j - 1][0], xy[j][1] - xy[j - 1][1]); acc.push(L); }
    if (L > 30) {
      const j = acc.findIndex((a) => a >= L / 2) || 1;
      const [ax, ay] = xy[j - 1], [bx, by] = xy[j];
      const ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI, cx = (ax + bx) / 2, cy = (ay + by) / 2;
      s += `<path d="M-6 -5 L6 0 L-6 5 Z" fill="${col}" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${ang.toFixed(1)})"/>`;
    }
  });
  // estados ideales
  for (const e of sol.ideales) s += `<circle cx="${X(e[xk])}" cy="${Y(e[yk])}" r="4.5" fill="var(--bg)" stroke="var(--grey)" stroke-width="2"/>`;
  s += '</g>';
  for (const e of sol.ideales) s += `<text x="${X(e[xk]) + 7}" y="${Y(e[yk]) + 14}" style="fill:var(--grey);font-size:12px">${esc(e.n)}</text>`;
  // estados
  const cx = est.reduce((a, e) => a + X(e[xk]), 0) / est.length, cy = est.reduce((a, e) => a + Y(e[yk]), 0) / est.length;
  const etis = [];
  for (const e of est) {
    const x = X(e[xk]), y = Y(e[yk]);
    let dx = x - cx, dy = y - cy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    let lx = x + dx * 14, ly = y + dy * 14 + 5;
    for (let k = 0; k < 4; k++) {
      const o = etis.find(([a, b2]) => Math.abs(a - lx) < 12 && Math.abs(b2 - ly) < 14);
      if (!o) break;
      lx += (x > o[2] || (x === o[2] && dx >= 0)) ? 11 : -11;
    }
    etis.push([lx, ly, x]);
    const sel = e.n === selN;
    s += `<circle cx="${x}" cy="${y}" r="${sel ? 7.5 : 5.5}" fill="var(--red)" stroke="var(--bg)" stroke-width="2"/>`;
    s += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" style="font-weight:800;font-size:14px;fill:var(--red);paint-order:stroke;stroke:var(--bg);stroke-width:3px">${esc(e.n)}</text>`;
  }
  s += '<g class="hov" pointer-events="none"></g>';
  svg.innerHTML = s;
}
let selN = null;
const ro = new ResizeObserver(() => dibujarTodo());
ro.observe($('sv-pv')); ro.observe($('sv-ts'));

// ---------- lectura de los diagramas ----------
function leer(id, ev) {
  const F = FIG[id], g = F.geo;
  const hov = F.svg.querySelector('.hov');
  if (!g || !sol || !hov) return;
  const r = F.svg.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
  if (px < g.M.l || px > g.w - g.M.r || py < g.M.t || py > g.h - g.M.b) { ocultar(id); return; }
  const m = sol.m, R = m.R;
  const xv = g.ix(px), yv = g.iy(py);
  let T, p, v, s;
  if (id === 'pv') { v = xv; p = yv; T = p * v / R; s = m.s(T, p); }
  else { s = xv; T = yv; p = A.P0 * Math.exp((m.s0(T) - m.s0ref - s) / R); v = R * T / p; }
  hov.innerHTML = `<line x1="${g.M.l}" x2="${g.w - g.M.r}" y1="${py}" y2="${py}" stroke="var(--ink)" stroke-dasharray="3 3" stroke-width="0.8"/><line x1="${px}" x2="${px}" y1="${g.M.t}" y2="${g.h - g.M.b}" stroke="var(--ink)" stroke-dasharray="3 3" stroke-width="0.8"/><circle cx="${px}" cy="${py}" r="4.5" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
  const fuera = !(T > 0) || (sol.V && (T < m.Tmin || T > m.Tmax));
  F.lect.innerHTML = fuera ? `<b>Fuera del rango</b>` : `<b>T = ${fmt(T, 1)} K</b> (${fmt(T - 273.15, 1)} °C)<br>p = ${Fp(p)} ${state.f.up}<br>v = ${fsig(v, 4)} m³/kg<br>s = ${fmt(s, 4)} kJ/(kg·K)<br>h = ${fmt(m.h(T), 1)} kJ/kg`;
  F.lect.hidden = false;
  F.lect.style.right = px > g.w * 0.55 ? 'auto' : '8px';
  F.lect.style.left = px > g.w * 0.55 ? (g.M.l + 8) + 'px' : 'auto';
}
function ocultar(id) { const F = FIG[id]; F.lect.hidden = true; const hov = F.svg.querySelector('.hov'); if (hov) hov.innerHTML = ''; }
for (const id of ['pv', 'ts']) {
  const svg = FIG[id].svg;
  let raf = 0, ult = null;
  svg.addEventListener('pointermove', (ev) => { ult = ev; if (raf) return; raf = requestAnimationFrame(() => { raf = 0; leer(id, ult); }); });
  svg.addEventListener('pointerdown', (ev) => { if (ev.pointerType !== 'mouse') leer(id, ev); });
  svg.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') ocultar(id); });
}

// ---------- eventos ----------
document.querySelectorAll('[data-ciclo]').forEach((b) => b.addEventListener('click', () => {
  const n = b.dataset.ciclo;
  if (n === state.ciclo) return;
  state.ciclo = n; state.ej = '';
  const f = state.f;
  // valores de partida razonables al cambiar de ciclo
  if (n === 'diesel' && num(f.r) < 12) f.r = '18';
  if ((n === 'mixto') && num(f.r) < 12) f.r = '16';
  if (n === 'otto' && num(f.r) > 12) f.r = '9';
  if (n === 'mixto' && f.mmix === 'pT') { f.a1 = limpio(7000 / KP[f.up]); f.a2 = limpio(tC() ? 2000 - 273.15 : 2000); }
  if (n === 'mixto' && f.mmix === 'ab') { f.a1 = '1,5'; f.a2 = '1,6'; }
  sincronizar(); calcular();
}));
for (const k of CAMPOS) {
  const el = $(k);
  el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
    const f = state.f, viejo = f[k];
    f[k] = el.value;
    if (k === 'up') convertirP(viejo, el.value);
    if (k === 'tu') convertirT(viejo, el.value);
    if (k === 'motto') f.votto = { q: '800', T3: limpio(tC() ? 1700 - 273.15 : 1700), rp: '3' }[el.value];
    if (k === 'mdie') f.vdie = { q: '1000', T3: limpio(tC() ? 2000 - 273.15 : 2000), rc: '2' }[el.value];
    if (k === 'mmix') { if (el.value === 'pT') { f.a1 = limpio(7000 / KP[f.up]); f.a2 = limpio(tC() ? 2000 - 273.15 : 2000); } else { f.a1 = '1,5'; f.a2 = '1,6'; } }
    if (el.tagName === 'SELECT') sincronizar();
    calcular();
  });
}
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; if (!n) return; X.cambiar(() => { cargarEjemplo(n); sincronizar(); calcular(); }, true); ev.target.value = ''; });
for (const k of ['aux', 'area', 'log']) $('o-' + k).addEventListener('change', (ev) => { state.op[k] = ev.target.checked; guardar(); dibujarTodo(); });
$('test').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-n]'); if (!tr) return; selN = selN === tr.dataset.n ? null : tr.dataset.n; document.querySelectorAll('#test tr').forEach((t) => t.classList.toggle('sel', t.dataset.n === selN)); dibujarTodo(); });
$('copiar-tex').addEventListener('click', async (ev) => {
  ev.preventDefault(); ev.stopPropagation();
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});

// ---------- informe en PDF, enlace y copia de los datos ----------
const valida = (d) => !!(d && d.f && typeof d.f === 'object' && C.NOMBRES[d.ciclo] && KP[d.f.up || 'kPa'] && CAMPOS.every((k) => d.f[k] === undefined || typeof d.f[k] === 'string')
  && ['K', 'C', undefined].includes(d.f.tu) && ['q', 'T3', 'rp', undefined].includes(d.f.motto) && ['rc', 'q', 'T3', undefined].includes(d.f.mdie));
Informe.boton($('acciones'), () => {
  if (!sol) return 'Corrige los datos antes de exportar.';
  const filas = [['Ciclo', C.NOMBRES[state.ciclo]]];
  for (const k of CAMPOS) {
    const el = $(k), lab = document.querySelector(`label[for="${k}"]`);
    if (!el || el.closest('[hidden]') || !el.value || ['up', 'tu', 'motto', 'mdie', 'mmix'].includes(k) || (k === 'tiempos' && !(num(state.f.rpm) > 0))) continue;
    filas.push([lab.innerHTML, esc(el.tagName === 'SELECT' ? el.selectedOptions[0].text : el.value.replace('.', ','))]);
  }
  return {
    titulo: `Ciclo ${C.NOMBRES[state.ciclo]}`, nombre: `ciclo-${state.ciclo}`, pie: 'la calculadora de ciclos de aire', filas,
    kpis: [$('kpis')], tablas: [['Estados', $('test')], ['Procesos', $('tproc')]],
    figuras: [[FIG.pv.svg, 'Diagrama p-v', 480], [FIG.ts.svg, 'Diagrama T-s', 480]],
    pasos: [['Resolución paso a paso', $('pasos')]],
  };
});
const X = Extras.iniciar({ clave: 'aire-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => start(d), huella: (d) => ({ ciclo: d.ciclo, f: d.f }) });

function start(d) {
  state = DEF();
  if (!d || !d.f) { try { d = JSON.parse(localStorage.getItem('aire-v1') || 'null'); } catch (e) { d = null; } if (!valida(d)) d = null; }
  if (d && d.f && EJ.otto) Object.assign(state, { ciclo: d.ciclo || 'otto', f: { ...BASE, ...d.f }, op: { ...state.op, ...(d.op || {}) }, ej: d.ej || '' });
  else cargarEjemplo('otto');
  // un ejemplo guardado sin tocar no cuenta como datos propios
  const e = EJ[state.ej];
  if (e && e.ciclo === state.ciclo && JSON.stringify(state.f) === JSON.stringify({ ...BASE, ...e.f })) X.marcarEjemplo();
  sincronizar(); calcular();
}
window.claude?.hot?.snapshot?.(() => state);
function probarEjemplo() { const e = $('ej'); e.value = 'otto'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
