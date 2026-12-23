{
const W = IF97;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s === '' || s == null ? NaN : Number(String(s).trim().replace(',', '.')));
const K = 273.15;
const FP = { kPa: 1e-3, bar: 0.1, MPa: 1 };
const PARES = {
  pT: { n: 'p y T', a: 'p', b: 'T' },
  px: { n: 'p y x', a: 'p', b: 'x' },
  Tx: { n: 'T y x', a: 'T', b: 'x' },
  ph: { n: 'p y h', a: 'p', b: 'h' },
  ps: { n: 'p y s', a: 'p', b: 's' },
  Ts: { n: 'T y s', a: 'T', b: 's' },
  // El segundo dato sale de otro estado: r.b es su número y, en pis, r.c el rendimiento isoentrópico en %
  pse: { n: 'p, misma s', a: 'p', b: 's', base: 'ps' },
  phe: { n: 'p, misma h', a: 'p', b: 'h', base: 'ph' },
  pis: { n: 'p, rend. ηs', a: 'p', b: 'h', base: 'ph' },
};

// ---------- formato de números ----------
function fmt(x, d) {
  if (!isFinite(x)) return '—';
  let s = x.toFixed(d);
  if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
  return s.replace('.', ',');
}
function fsig(x, n) {
  if (!isFinite(x)) return '—';
  const a = Math.abs(x);
  if (a === 0) return '0';
  const r = Number(x.toPrecision(n));
  return fmt(r, Math.min(8, Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(r))))));
}
const limpio = (x) => String(parseFloat(x.toPrecision(5))).replace('.', ',');
let state;
const guardar = () => { try { localStorage.setItem('vapor-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };
const valida = (d) => !!(d && Array.isArray(d.rows) && FP[d.unit] && d.rows.every((r) => r && PARES[r.par]) && (!d.tipos || Array.isArray(d.tipos)));
// Último trabajo guardado en este navegador, o null si no hay o no es válido
function guardado() {
  try {
    const d = JSON.parse(localStorage.getItem('vapor-v1') || 'null');
    return valida(d) ? d : null;
  } catch (e) { return null; }
}
const U = () => state.unit;
const pU = (pMPa) => pMPa / FP[U()];
const F = {
  T: (T) => fmt(T - K, 2), p: (p) => fsig(pU(p), 5).replace(/(,\d*?)0+$/, '$1').replace(/,$/, ''), v: (v) => fsig(v, 5), u: (u) => fmt(u, 2), h: (h) => fmt(h, 2), s: (s) => fmt(s, 4), x: (x) => fmt(x, 4),
};
const UN = { T: '°C', v: 'm³/kg', u: 'kJ/kg', h: 'kJ/kg', s: 'kJ/(kg·K)', x: '' };
const unidad = (k) => (k === 'p' ? U() : UN[k]);
// LaTeX
const LX = (s) => s.replace(/,/g, '{,}');
const LU = { T: '\\,{}^{\\circ}\\mathrm{C}', v: '\\,\\mathrm{m^3/kg}', u: '\\,\\mathrm{kJ/kg}', h: '\\,\\mathrm{kJ/kg}', s: '\\,\\mathrm{kJ/(kg\\,K)}', x: '' };
const lu = (k) => (k === 'p' ? '\\,\\mathrm{' + U() + '}' : LU[k]);
const L = (k, x) => LX(F[k](x));
const LV = (k, x) => L(k, x) + lu(k);

// ---------- estado de la página ----------
const DEF = () => ({ unit: 'kPa', rows: [], vista: 'full', unir: 'ciclo', op: { p: true, x: true, h: true, v: true }, lineas: 2, ver: 0, ej: 'rankine', tipos: [], mdot: '' });

function ejemplo(nombre) {
  const kp = (pkPa) => String(pkPa / (FP[state.unit] * 1000)).replace('.', ',');
  if (nombre === 'rankine') {
    return { rows: [['px', kp(10), '0'], ['pse', kp(10000), '1'], ['pT', kp(10000), '500'], ['pse', kp(10), '3']], unir: 'ciclo', nota: 'Ejemplo: ciclo Rankine simple entre 10 kPa y 10 MPa con vapor a 500 °C. 1 sale del condensador como líquido saturado, 1→2 bomba isoentrópica, 2→3 caldera a p constante, 3→4 turbina isoentrópica y 4→1 condensador.' };
  }
  if (nombre === 'recal') {
    return { rows: [['px', kp(10), '0'], ['pse', kp(15000), '1'], ['pT', kp(15000), '600'], ['pse', kp(4000), '3'], ['pT', kp(4000), '600'], ['pse', kp(10), '5']], unir: 'ciclo', nota: 'Ejemplo: Rankine con recalentamiento. Turbina de alta de 15 MPa a 4 MPa, recalentamiento hasta 600 °C y turbina de baja hasta 10 kPa.' };
  }
  if (nombre === 'real') {
    return { rows: [['px', kp(10), '0'], ['pis', kp(10000), '1', '85'], ['pT', kp(10000), '500'], ['pis', kp(10), '3', '85']], unir: 'ciclo', nota: 'Ejemplo: el mismo Rankine (10 kPa, 10 MPa, 500 °C) con turbina y bomba de rendimiento isoentrópico 85 %. Las salidas 2 y 4 se calculan a partir del estado isoentrópico; fíjate en que 3→4 ya no es vertical: la entropía aumenta.' };
  }
  if (nombre === 'valv') {
    return { rows: [['px', kp(2000), '0'], ['phe', kp(100), '1']], unir: 'orden', nota: 'Ejemplo: líquido saturado a 2 MPa que se estrangula en una válvula hasta 100 kPa. La entalpía se conserva (1→2 sigue una isoentálpica) y parte del líquido se evapora.' };
  }
  return { rows: [['Tx', '120', '0,25'], ['px', kp(200), '0,9'], ['ps', kp(500), '6,5'], ['Ts', '150', '7,2']], unir: 'no', nota: 'Ejemplo: varios estados de vapor húmedo y uno sobrecalentado, definidos con pares distintos.' };
}
const filasDe = (e) => e.rows.map(([par, a, b, c]) => (c ? { par, a, b, c } : { par, a, b }));
function cargarEjemplo(nombre) {
  const e = ejemplo(nombre);
  state.rows = filasDe(e);
  state.unir = e.unir; state.ver = 0; state.ej = nombre; state.tipos = [];
}

// ---------- resolver un estado ----------
function resolver(r) {
  const a = num(r.a), b = num(r.b);
  if (!isFinite(a) || !isFinite(b)) return { err: 'Faltan datos.' };
  const P = PARES[r.par];
  const p = P.a === 'p' ? a * FP[U()] : NaN, T = P.a === 'T' ? a + K : (P.b === 'T' ? b + K : NaN);
  if (P.a === 'p' && !(p > 0 && p <= W.pmax)) return { err: `La presión debe estar entre 0 y ${limpio(pU(W.pmax))} ${U()}.` };
  if (!isNaN(T) && !(T >= 273.16 - 1e-9 && T <= W.Tmax + 1e-9)) return { err: 'La temperatura debe estar entre 0,01 °C y 800 °C.' };
  let o;
  if (r.par === 'pT') {
    if (p < W.pc && Math.abs(T - W.Tsat(p)) < 1e-6) return { err: 'Con p y T de saturación el estado no queda definido: usa el título x.' };
    o = W.pt(T, p);
  } else if (r.par === 'px' || r.par === 'Tx') {
    if (!(b >= 0 && b <= 1)) return { err: 'El título x debe estar entre 0 y 1.' };
    if (r.par === 'px' && (p < W.psat(273.16) * 0.999999 || p > W.pc)) return { err: `Para una mezcla, p debe estar entre ${limpio(pU(W.psat(273.16)))} y ${limpio(pU(W.pc))} ${U()}.` };
    if (r.par === 'Tx' && T > W.Tc) return { err: 'Para una mezcla, T no puede pasar de 373,95 °C (punto crítico).' };
    const sat = r.par === 'px' ? W.satP(Math.max(p, W.psat(273.16))) : W.satT(T);
    o = W.mezcla(sat, b);
  } else if (r.par === 'ph' || r.par === 'ps') {
    o = W.pY(p, P.b, b);
  } else {
    o = W.Ts(T, b);
  }
  if (!o || o.err) return { err: 'Estado fuera del rango de la calculadora' + (o && o.err ? ': ' + o.err + '.' : '.') };
  return { o };
}
// Resuelve todas las filas; las que se apoyan en otro estado esperan a que ese esté resuelto
function resolverTodo() {
  const res = [], pila = [];
  const fila = (k) => {
    if (res[k]) return res[k];
    const r = state.rows[k], P = PARES[r.par];
    if (!P.base) { try { res[k] = resolver(r); } catch (e) { res[k] = { err: 'No se pudo calcular este estado.' }; } return res[k]; }
    if (pila.includes(k)) return { err: 'Estos estados se apoyan unos en otros en círculo: define uno de ellos con sus propios datos.' };
    pila.push(k);
    let x;
    try { x = conReferencia(r, k, fila); } catch (e) { x = { err: 'No se pudo calcular este estado.' }; }
    pila.pop();
    return (res[k] = x);
  };
  return state.rows.map((_, k) => fila(k));
}
function conReferencia(r, k, fila) {
  const j = num(r.b) - 1, P = PARES[r.par];
  if (!state.rows[j]) return { err: 'Elige de qué estado sale el segundo dato.' };
  if (j === k) return { err: 'Un estado no puede apoyarse en sí mismo.' };
  const e = fila(j);
  if (!e.o) return { err: /círculo/.test(e.err) ? e.err : `Depende del estado ${j + 1}, que no está resuelto.` };
  if (r.par !== 'pis') { const x = resolver({ par: P.base, a: r.a, b: e.o[P.b] }); return x.o ? { o: x.o, ref: { j, e: e.o } } : x; }
  const n = num(r.c);
  if (!isFinite(n)) return { err: 'Falta el rendimiento isoentrópico η_s, en %.' };
  if (!(n > 1 && n <= 100)) return { err: 'Escribe η_s en %, mayor que 1 y hasta 100 (por ejemplo, 85).' };
  const id = resolver({ par: 'ps', a: r.a, b: e.o.s });
  if (!id.o) return id;
  if (Math.abs(id.o.p - e.o.p) < 1e-6 * e.o.p) return { err: `La presión debe ser distinta de la del estado ${j + 1}.` };
  const sube = id.o.p > e.o.p, dh = id.o.h - e.o.h, h = e.o.h + (sube ? dh / (n / 100) : dh * (n / 100));
  const x = resolver({ par: 'ph', a: r.a, b: h });
  return x.o ? { o: x.o, ref: { j, e: e.o, id: id.o, eta: n / 100, sube } } : x;
}
function faseTxt(o) {
  if (o.reg === 4) return o.x <= 0 ? 'Líquido saturado' : o.x >= 1 ? 'Vapor saturado' : 'Mezcla';
  if (o.T >= W.Tc && o.p >= W.pc) return 'Supercrítico';
  if (o.p >= W.pc) return 'Líquido comprimido';
  if (o.T >= W.Tc) return 'Vapor sobrecalentado';
  return o.T < W.Tsat(o.p) ? 'Líquido comprimido' : 'Vapor sobrecalentado';
}

// ---------- datos del diagrama ----------
const D = { listo: false };
function tGrid() {
  const g = [];
  for (let T = 273.16; T < 620; T += 4) g.push(T);
  for (let T = 620; T < 700; T += 0.5) g.push(T);
  for (let T = 700; T <= W.Tmax + 1e-9; T += 5) g.push(T);
  return g;
}
function isobara(p, Tg) {
  const pts = [], add = (o) => pts.push({ s: o.s, T: o.T - K, h: o.h, v: o.v });
  if (p < W.pc && p >= W.psat(273.16)) {
    const Ts = W.Tsat(p), sat = W.satT(Ts);
    for (const T of Tg) if (T < Ts - 1e-6) add(W.pt(T, p));
    add(sat.L); add(sat.V);
    for (const T of Tg) if (T > Ts + 1e-6) add(W.pt(T, p));
  } else for (const T of Tg) { const o = W.pt(T, p); if (o) add(o); }
  return pts;
}
function cruces(fam, key, c) {
  const out = [];
  for (const line of fam) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1];
      if ((a[key] - c) * (b[key] - c) <= 0 && a[key] !== b[key]) {
        const t = (c - a[key]) / (b[key] - a[key]);
        out.push({ s: a.s + t * (b.s - a.s), T: a.T + t * (b.T - a.T) });
        break;
      }
    }
  }
  return out;
}
// Isócora punto a punto: a cada T, mezcla si v cae en la campana y si no se busca p (v baja al subir p)
function isocora(v) {
  const pts = [], add = (o) => pts.push({ s: o.s, T: o.T - K });
  let dentro = null;
  const punto = (T) => {
    const sat = T < W.Tc ? W.satT(T) : null;
    const liq = sat && v < sat.L.v; // sale de la campana por el lado del líquido
    if (sat && !liq && v <= sat.V.v) return { o: W.mezcla(sat, (v - sat.L.v) / (sat.V.v - sat.L.v)), m: true };
    let a = Math.log(liq ? sat.p * (1 + 1e-12) : W.pmin), b = Math.log(sat && !liq ? sat.p * (1 - 1e-12) : W.pmax);
    if (W.pt(T, Math.exp(b)).v > v) return null;
    for (let k = 0; k < 26; k++) { const c = (a + b) / 2; if (W.pt(T, Math.exp(c)).v > v) a = c; else b = c; }
    return { o: W.pt(T, Math.exp((a + b) / 2)), m: false, liq };
  };
  for (let t = 0; t <= 800; t += t < 400 ? 5 : 20) {
    const T = Math.max(273.16, t + K), q = punto(T);
    if (!q) { if (pts.length) break; continue; }
    if (dentro !== null && dentro.m && !q.m && !q.liq) { // vértice en la curva de vapor saturado
      let a = dentro.T, b = T;
      for (let k = 0; k < 24; k++) { const c = (a + b) / 2; if (W.satT(c).V.v >= v) a = c; else b = c; }
      add(W.satT(a).V);
    }
    add(q.o); dentro = { m: q.m, T };
  }
  return pts;
}
const P_VER = [0.001, 0.01, 0.1, 0.5, 1, 2, 5, 10, W.pc, 50, 100];
const H_VER = [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000];
const V_VER = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
function precalcular() {
  const Tg = tGrid();
  D.domo = [];
  const N = 160;
  for (let i = 0; i <= N; i++) { const T = W.Tc - (W.Tc - 273.16) * (1 - i / N) ** 3; const s = W.satT(Math.min(T, W.Tc)); D.domo.push({ T: s.T - K, sL: s.L.s, sV: s.V.s }); }
  D.isob = P_VER.map((p) => ({ p, pts: isobara(p, Tg) }));
  const ps = [W.pc];
  for (let i = 0; i <= 60; i++) ps.push(1e-4 * 10 ** (6 * i / 60));
  ps.sort((a, b) => b - a);
  const fam = ps.map((p) => isobara(p, Tg));
  D.isoh = H_VER.map((h) => ({ c: h, pts: cruces(fam, 'h', h) }));
  D.isov = V_VER.map((v) => ({ c: v, pts: isocora(v) }));
  D.listo = true;
}

// ---------- dibujo ----------
const svg = $('sv');
let geo = null, resueltos = [], pin = null;
const cacheProc = new Map();
function proceso(a, b) {
  const key = [a.p, a.s, a.h, b.p, b.s, b.h].join('|');
  if (cacheProc.has(key)) return cacheProc.get(key);
  let res;
  const N = 48;
  if (Math.abs(a.p - b.p) <= 1e-7 * b.p) {
    const pts = [];
    for (let i = 0; i <= N; i++) { const s = a.s + (b.s - a.s) * i / N, o = W.pY(a.p, 's', s); if (!o.err) pts.push({ s: o.s, T: o.T - K }); }
    res = { pts, dash: false };
  } else if (Math.abs(a.h - b.h) <= 1e-6 * Math.abs(b.h) + 1e-6) {
    const pts = [], l1 = Math.log(a.p), l2 = Math.log(b.p);
    for (let i = 0; i <= N; i++) { const o = W.pY(Math.exp(l1 + (l2 - l1) * i / N), 'h', a.h); if (!o.err) pts.push({ s: o.s, T: o.T - K }); }
    res = { pts, dash: false };
  } else {
    res = { pts: [{ s: a.s, T: a.T - K }, { s: b.s, T: b.T - K }], dash: Math.abs(a.s - b.s) > 2e-3 && Math.abs(a.T - b.T) > 0.05 };
  }
  if (cacheProc.size > 200) cacheProc.clear();
  cacheProc.set(key, res);
  return res;
}
function dibujar() {
  const w = svg.clientWidth || 600, h = Math.round(Math.max(320, Math.min(620, w * 0.72)));
  svg.setAttribute('height', h); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const m = { l: 50, r: 14, t: 26, b: 42 }, Tmax = state.vista === 'camp' ? 400 : 800, smax = 10;
  const X = (s) => m.l + (s / smax) * (w - m.l - m.r), Y = (T) => h - m.b - (T / Tmax) * (h - m.t - m.b);
  geo = { m, w, h, Tmax, smax, X, Y };
  const dentro = (q) => q.s >= 0 && q.s <= smax && q.T >= 0 && q.T <= Tmax;
  const path = (pts) => pts.length ? 'M' + pts.map((q) => X(q.s).toFixed(1) + ' ' + Y(q.T).toFixed(1)).join('L') : '';
  const puestas = [];
  const etiqueta = (pts, txt, color, cls) => {
    let i = pts.length - 1;
    while (i > 0 && !dentro(pts[i])) i--;
    if (i < 1 || !dentro(pts[i])) return '';
    let j = i - 1;
    while (j > 0 && Math.hypot(X(pts[i].s) - X(pts[j].s), Y(pts[i].T) - Y(pts[j].T)) < 12) j--;
    const x = X(pts[i].s), y = Y(pts[i].T);
    if (y > h - m.b - 18) return '';
    if (puestas.some(([a, b]) => Math.abs(a - x) < 18 && Math.abs(b - y) < 40)) return '';
    puestas.push([x, y]);
    let ang = Math.atan2(y - Y(pts[j].T), x - X(pts[j].s)) * 180 / Math.PI;
    let anchor = 'end';
    if (ang > 90 || ang < -90) { ang += 180; anchor = 'start'; }
    return `<text class="${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" dy="-4" text-anchor="${anchor}" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" style="fill:${color};font-size:11px">${esc(txt)}</text>`;
  };
  // Rótulo centrado sobre la línea, en el primer hueco libre a partir de la altura T0
  const huecos = [];
  const rotulo = (pts, txt, color, T0) => {
    const orden = pts.map((q, i) => i).slice(1, -1).sort((a, b) => Math.abs(pts[a].T - T0) - Math.abs(pts[b].T - T0));
    for (const i of orden) {
      const q = pts[i], x = X(q.s), y = Y(q.T);
      if (x < m.l + 14 || x > w - m.r - 14 || y < m.t + 14 || y > h - m.b - 14) continue;
      if (huecos.some(([a, b]) => Math.abs(a - x) < 30 && Math.abs(b - y) < 18)) continue;
      huecos.push([x, y]);
      const a = pts[i - 1], b = pts[i + 1];
      let ang = Math.atan2(Y(b.T) - Y(a.T), X(b.s) - X(a.s)) * 180 / Math.PI;
      if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" dy="4" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" style="fill:${color};font-size:11px;paint-order:stroke;stroke:var(--bg);stroke-width:3px">${esc(txt)}</text>`;
    }
    return '';
  };
  let s = `<defs><clipPath id="cp"><rect x="${m.l}" y="${m.t}" width="${w - m.l - m.r}" height="${h - m.t - m.b}"/></clipPath></defs>`;
  // rejilla
  const dT = Tmax > 400 ? 100 : 50;
  for (let T = 0; T <= Tmax; T += dT) s += `<line x1="${m.l}" x2="${w - m.r}" y1="${Y(T)}" y2="${Y(T)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${Y(T) + 4}" text-anchor="end">${T}</text>`;
  for (let k = 0; k <= smax; k++) s += `<line y1="${m.t}" y2="${h - m.b}" x1="${X(k)}" x2="${X(k)}" stroke="var(--line)"/><text x="${X(k)}" y="${h - m.b + 16}" text-anchor="middle">${k}</text>`;
  s += `<text x="${w - m.r}" y="${h - 6}" text-anchor="end" style="fill:var(--grey)">s (kJ/kg·K)</text><text x="${m.l - 6}" y="${m.t - 12}" text-anchor="start" style="fill:var(--grey)">T (°C)</text>`;
  if (D.listo) {
    const domoL = D.domo.map((q) => ({ s: q.sL, T: q.T })), domoV = D.domo.map((q) => ({ s: q.sV, T: q.T })).reverse();
    s += `<g clip-path="url(#cp)"><path d="${path(domoL.concat(domoV))}Z" fill="var(--dome)" stroke="none"/>`;
    if (state.op.x) for (let k = 1; k <= 9; k++) { const pts = D.domo.map((q) => ({ s: q.sL + k / 10 * (q.sV - q.sL), T: q.T })); s += `<path d="${path(pts)}" fill="none" stroke="var(--grey)" stroke-width="0.8" stroke-dasharray="2 3"/>`; }
    if (state.op.v) for (const l of D.isov) s += `<path d="${path(l.pts)}" fill="none" stroke="var(--teal)" stroke-width="1" stroke-dasharray="6 3"/>`;
    if (state.op.h) for (const l of D.isoh) s += `<path d="${path(l.pts)}" fill="none" stroke="var(--ora)" stroke-width="1.1"/>`;
    if (state.op.p) for (const l of D.isob) s += `<path d="${path(l.pts)}" fill="none" stroke="var(--blue)" stroke-width="${l.p === W.pc ? 1.6 : 1.1}"/>`;
    s += `<path d="${path(domoL.concat(domoV))}" fill="none" stroke="var(--ink)" stroke-width="2.4"/></g>`;
    if (state.op.x) { const T0 = Tmax * 0.04; let q = D.domo.find((d) => d.T >= T0) || D.domo[0]; s += [1, 3, 5, 7, 9].map((k) => `<text x="${X(q.sL + k / 10 * (q.sV - q.sL))}" y="${Y(T0) - 4}" text-anchor="middle" style="fill:var(--grey);font-size:11px">${k === 1 ? 'x = 0,1' : '0,' + k}</text>`).join(''); }
    if (state.op.p) for (const l of D.isob.slice().reverse()) s += etiqueta(l.pts, U() === 'kPa' && l.p >= 1 ? limpio(l.p) + ' MPa' : limpio(pU(l.p)) + ' ' + U(), 'var(--blue)', 'lp');
    for (const [x, y] of puestas) huecos.push([x, y], [x - 6, y + 18], [x - 12, y + 34]);
    for (const { o } of resueltos) if (o) huecos.push([X(o.s), Y(o.T - K)], [X(o.s) + 14, Y(o.T - K) - 12]);
    huecos.push([X(4.41) + 25, Y(374) - 10], [X(4.41) + 55, Y(374) - 10]);
    if (state.op.h) for (const l of D.isoh) s += rotulo(l.pts, String(l.c), 'var(--ora)', l.c < 2700 ? Tmax * 0.2 : 0);
    if (state.op.v) for (const l of D.isov) s += rotulo(l.pts, limpio(l.c), 'var(--teal)', Tmax * 0.68);
    const c = D.domo[D.domo.length - 1];
    if (c.T <= Tmax) s += `<circle cx="${X(c.sL)}" cy="${Y(c.T)}" r="4" fill="var(--ink)"/><text x="${X(c.sL) + 8}" y="${Y(c.T) - 8}" style="font-size:11px">Punto crítico</text>`;
    // procesos
    const ok = resueltos.map((r) => r.o || null);
    if (state.unir !== 'no' && ok.length > 1) {
      const pares = [];
      for (let i = 0; i < ok.length - 1; i++) pares.push([ok[i], ok[i + 1]]);
      if (state.unir === 'ciclo' && ok.length > 2) pares.push([ok[ok.length - 1], ok[0]]);
      s += '<g clip-path="url(#cp)">';
      for (const [a, b] of pares) if (a && b) { const pr = proceso(a, b); s += `<path d="${path(pr.pts)}" fill="none" stroke="var(--red)" stroke-width="2.6"${pr.dash ? ' stroke-dasharray="7 5"' : ''} stroke-linejoin="round"/>`; }
      s += '</g>';
    }
    ok.forEach((o, i) => {
      if (!o) return;
      const x = X(o.s), y = Y(o.T - K);
      if (x < m.l - 1 || x > w - m.r + 1 || y < m.t - 1 || y > h - m.b + 1) return;
      const sel = i === state.ver;
      s += `<circle cx="${x}" cy="${y}" r="${sel ? 7 : 5.5}" fill="var(--red)" stroke="var(--bg)" stroke-width="2"/><text x="${x + 9}" y="${y - 7}" style="font-weight:800;font-size:14px;fill:var(--red);paint-order:stroke;stroke:var(--bg);stroke-width:3px">${i + 1}</text>`;
    });
  }
  s += '<g id="hov" pointer-events="none"></g>';
  svg.innerHTML = s;
  if (pin) marcar(pin.s, pin.T);
}
const ro = new ResizeObserver(() => dibujar());
ro.observe(svg);

// ---------- lectura del diagrama ----------
const lect = $('lect');
function aDatos(ev) {
  if (!geo) return null;
  const r = svg.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, { m, w, h, Tmax, smax } = geo;
  if (x < m.l || x > w - m.r || y < m.t || y > h - m.b) return null;
  return { s: (x - m.l) / (w - m.l - m.r) * smax, T: (h - m.b - y) / (h - m.t - m.b) * Tmax };
}
function marcar(s, T) {
  const g = $('hov'); if (!g || !geo) return;
  const { X, Y, m, w, h } = geo, x = X(s), y = Y(T);
  g.innerHTML = `<line x1="${m.l}" x2="${w - m.r}" y1="${y}" y2="${y}" stroke="var(--ink)" stroke-dasharray="3 3" stroke-width="0.8"/><line x1="${x}" x2="${x}" y1="${m.t}" y2="${h - m.b}" stroke="var(--ink)" stroke-dasharray="3 3" stroke-width="0.8"/><circle cx="${x}" cy="${y}" r="4.5" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
}
function leer(q, fijo) {
  marcar(q.s, q.T);
  const o = W.Ts(Math.max(q.T, 0.01) + K, q.s);
  let html;
  if (o.err) html = `<b>T = ${fmt(q.T, 1)} °C · s = ${fmt(q.s, 3)}</b><br>Fuera del rango (${esc(o.err)}).`;
  else {
    html = `<b>${faseTxt(o)}</b><br>T = ${fmt(o.T - K, 1)} °C<br>p = ${F.p(o.p)} ${U()}<br>s = ${fmt(o.s, 3)} kJ/(kg·K)<br>h = ${fmt(o.h, 1)} kJ/kg<br>v = ${fsig(o.v, 4)} m³/kg` + (o.reg === 4 ? `<br>x = ${fmt(o.x, 3)}` : '');
    if (fijo) html += `<button class="btn" type="button" id="pin-add">Añadir como estado</button>`;
  }
  if (fijo) html += `<button class="x" type="button" id="pin-x" aria-label="Cerrar lectura">×</button>`;
  lect.innerHTML = html; lect.hidden = false; lect.classList.toggle('fijo', !!fijo);
}
let raf = 0, ultimoEv = null;
svg.addEventListener('pointermove', (ev) => {
  if (pin || ev.pointerType === 'touch') return;
  ultimoEv = ev;
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; const q = aDatos(ultimoEv); if (q && D.listo) leer(q, false); else { lect.hidden = true; const g = $('hov'); if (g) g.innerHTML = ''; } });
});
svg.addEventListener('pointerleave', () => { if (!pin) { lect.hidden = true; const g = $('hov'); if (g) g.innerHTML = ''; } });
svg.addEventListener('click', (ev) => {
  const q = aDatos(ev); if (!q || !D.listo) return;
  pin = q; leer(q, true);
});
lect.addEventListener('click', (ev) => {
  if (ev.target.id === 'pin-x') { pin = null; lect.hidden = true; const g = $('hov'); if (g) g.innerHTML = ''; }
  if (ev.target.id === 'pin-add' && pin) {
    state.rows.push({ par: 'Ts', a: pin.T.toFixed(2).replace('.', ','), b: pin.s.toFixed(4).replace('.', ',') });
    state.ver = state.rows.length - 1; pin = null; lect.hidden = true;
    pintarTabla(); calcular();
  }
});

// ---------- tablas ----------
const celRef = (r, i) => `<td><label for="r${i}-b">${r.par === 'pis' ? 'desde estado' : r.par === 'pse' ? 's del estado' : 'h del estado'}</label><select id="r${i}-b" data-i="${i}" data-c="b"><option value="">—</option>${state.rows.map((_, j) => (j === i ? '' : `<option value="${j + 1}"${num(r.b) === j + 1 ? ' selected' : ''}>${j + 1}</option>`)).join('')}</select>${r.par === 'pis' ? `<label for="r${i}-c" style="margin-top:6px">η<sub>s</sub> (%)</label><input id="r${i}-c" data-i="${i}" data-c="c" type="text" inputmode="decimal" value="${esc(r.c || '')}">` : ''}</td>`;
function pintarTabla() {
  const ops = Object.entries(PARES).map(([k, p]) => `<option value="${k}">${p.n}</option>`).join('');
  const cel = (k, i, c, v) => `<td><label for="r${i}-${c}">${k}${unidad(k) ? ' (' + unidad(k) + ')' : ''}</label><input id="r${i}-${c}" data-i="${i}" data-c="${c}" type="text" inputmode="decimal" value="${esc(v)}"></td>`;
  $('ted').innerHTML = '<tr><th>Nº</th><th>Datos</th><th>Dato 1</th><th>Dato 2</th><th><span class="oculto">Quitar</span></th></tr>' + state.rows.map((r, i) => {
    const P = PARES[r.par];
    return `<tr><td>${i + 1}</td><td class="par"><label for="r${i}-par">Par</label><select id="r${i}-par" data-i="${i}" data-c="par">${ops.replace(`value="${r.par}"`, `value="${r.par}" selected`)}</select></td>${cel(P.a, i, 'a', r.a)}${P.base ? celRef(r, i) : cel(P.b, i, 'b', r.b)}<td><button class="del" type="button" data-del="${i}" aria-label="Quitar estado ${i + 1}">×</button></td></tr><tr class="rerr" id="err${i}" hidden><td></td><td colspan="4"></td></tr>`;
  }).join('');
}
function pintarResultados() {
  const cols = ['T', 'p', 'v', 'u', 'h', 's', 'x'];
  $('tres').innerHTML = '<tr><th>Nº</th><th>Fase</th>' + cols.map((k) => `<th>${k}${unidad(k) ? ' (' + unidad(k) + ')' : ''}</th>`).join('') + '</tr>' + resueltos.map((r, i) => {
    if (!r.o) return `<tr data-ver="${i}"${i === state.ver ? ' class="sel"' : ''}><td>${i + 1}</td><td colspan="8" style="text-align:left;color:var(--red)">${esc(r.err)}</td></tr>`;
    const o = r.o;
    return `<tr data-ver="${i}"${i === state.ver ? ' class="sel"' : ''}><td>${i + 1}</td><td>${faseTxt(o)}</td>${cols.map((k) => `<td>${k === 'x' ? (o.reg === 4 ? F.x(o.x) : '—') : F[k](o[k])}</td>`).join('')}</tr>`;
  }).join('');
  resueltos.forEach((r, i) => { const e = $('err' + i); if (e) { e.hidden = !r.err; e.cells[1].textContent = r.err || ''; } });
  $('ver').innerHTML = resueltos.map((r, i) => `<option value="${i}"${i === state.ver ? ' selected' : ''}>Estado ${i + 1}</option>`).join('');
}
function calcular() {
  if (state.ver >= state.rows.length) state.ver = Math.max(0, state.rows.length - 1);
  resueltos = resolverTodo();
  pintarResultados();
  pintarPasos();
  pintarBalance();
  dibujar();
}

// ---------- resolución paso a paso ----------
const PT_TABLA = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10, 12.5, 15, 17.5, 20, 25, 30, 35, 40, 50, 60, 80, 100];
function filasT(p, liquido) {
  const f = [];
  if (p < W.pc) {
    const Ts = W.Tsat(p), sat = W.satP(p);
    if (liquido) {
      f.push({ T: 273.16, o: W.pt(273.16, p) });
      for (let t = 20; t + K < Ts - 1e-6; t += 20) f.push({ T: t + K, o: W.pt(t + K, p) });
      f.push({ T: Ts, o: sat.L, sat: true });
    } else {
      f.push({ T: Ts, o: sat.V, sat: true });
      for (let t = Math.floor((Ts - K) / 50 + 1) * 50; t <= 800; t += 50) if (t + K > Ts + 1e-6) f.push({ T: t + K, o: W.pt(t + K, p) });
    }
  } else {
    f.push({ T: 273.16, o: W.pt(273.16, p) });
    for (let t = 20; t <= 800; t += 20) f.push({ T: t + K, o: W.pt(t + K, p) });
  }
  return f;
}
function filasP(T, liquido) {
  const f = [];
  if (T < W.Tc) {
    const sat = W.satT(T);
    if (liquido) { f.push({ p: sat.p, o: sat.L, sat: true }); for (const p of PT_TABLA) if (p > sat.p * (1 + 1e-9)) f.push({ p, o: W.pt(T, p) }); }
    else { for (const p of PT_TABLA) if (p < sat.p * (1 - 1e-9)) f.push({ p, o: W.pt(T, p) }); f.push({ p: sat.p, o: sat.V, sat: true }); }
  } else for (const p of PT_TABLA) f.push({ p, o: W.pt(T, p) });
  return f;
}
function tramo(filas, get, val) {
  for (let i = 0; i < filas.length; i++) if (Math.abs(get(filas[i]) - val) <= 1e-9 * Math.max(1, Math.abs(val))) return { i, j: i };
  for (let i = 0; i < filas.length - 1; i++) { const a = get(filas[i]), b = get(filas[i + 1]); if ((a - val) * (b - val) <= 0) return { i, j: i + 1 }; }
  return null;
}
const PROPS = ['v', 'u', 'h', 's'];
function tablaFilas(filas, col, lab) {
  const cab = `${col}\\ (${lu(col).replace('\\,', '')}) & v\\ (\\mathrm{m^3/kg}) & u\\ (\\mathrm{kJ/kg}) & h\\ (\\mathrm{kJ/kg}) & s\\ (\\mathrm{kJ/(kg\\,K)})`;
  return `\\begin{array}{r|rrrr}${cab}\\\\ \\hline ${filas.map((f) => `${lab(f)}${f.sat ? '\\ (\\text{sat.})' : ''} & ${PROPS.map((k) => L(k, f.o[k])).join(' & ')}`).join('\\\\ ')}\\end{array}`;
}
function tablaSat(sat) {
  const fila = (n, g) => `${n} & ${PROPS.map((k) => LX(F[k](g(k)))).join(' & ')}`;
  return `\\begin{array}{l|rrrr} & v\\ (\\mathrm{m^3/kg}) & u\\ (\\mathrm{kJ/kg}) & h\\ (\\mathrm{kJ/kg}) & s\\ (\\mathrm{kJ/(kg\\,K)})\\\\ \\hline ${fila('f', (k) => sat.L[k])}\\\\ ${fila('g', (k) => sat.V[k])}\\\\ ${fila('fg', (k) => sat.V[k] - sat.L[k])}\\end{array}`;
}
const sub = { v: 'v', u: 'u', h: 'h', s: 's' };
function mezclaEqs(sat, o, omit) {
  return '\\begin{aligned}' + PROPS.filter((k) => k !== omit).map((k) => `${k} &= ${k}_f + x\\,(${k}_g - ${k}_f) = ${L(k, sat.L[k])} + ${L('x', o.x)}\\cdot(${L(k, sat.V[k])} - ${L(k, sat.L[k])}) = ${LV(k, o[k])}`).join('\\\\ ') + '\\end{aligned}';
}
function errPct(a, b) { return Math.abs(a - b) / Math.abs(b) * 100; }
function comparar(B, interp, o, keys) {
  const e = Math.max(...keys.map((k) => errPct(interp[k], o[k])));
  B.p(`Con la ecuación IAPWS-IF97 directamente: ${keys.map((k) => `$${k} = ${LV(k, o[k])}$`).join(', ')}. ` + (e < 0.05 ? 'La interpolación lineal coincide en las cifras que importan.' : `La interpolación lineal se aleja como mucho un ${fmt(e, e < 1 ? 2 : 1)} %${e > 2 ? ', porque la propiedad no varía de forma lineal entre las filas (pasa cerca de la saturación o del punto crítico)' : ''}.`));
}
function interpT(B, filas, t, o, dado) {
  // dado: 'T' (se conoce T) o 'h'/'s' (se conoce esa propiedad a p constante)
  const a = filas[t.i], b = filas[t.j], labT = (f) => L('T', f.T);
  B.e(tablaFilas(t.i === t.j ? [a] : [a, b], 'T', labT));
  if (t.i === t.j) { B.p('El dato coincide con una fila de la tabla, así que se lee directamente.'); return; }
  const interp = {};
  if (dado === 'T') {
    const f = (o.T - a.T) / (b.T - a.T);
    B.p('Se interpola linealmente entre las dos filas:');
    B.e(`f = \\frac{T - T_1}{T_2 - T_1} = \\frac{${L('T', o.T)} - ${L('T', a.T)}}{${L('T', b.T)} - ${L('T', a.T)}} = ${LX(fmt(f, 4))}`);
    for (const k of PROPS) interp[k] = a.o[k] + f * (b.o[k] - a.o[k]);
    B.e('\\begin{aligned}' + PROPS.map((k) => `${k} &\\approx ${k}_1 + f\\,(${k}_2 - ${k}_1) = ${L(k, a.o[k])} + ${LX(fmt(f, 4))}\\cdot(${L(k, b.o[k])} - ${L(k, a.o[k])}) = ${LV(k, interp[k])}`).join('\\\\ ') + '\\end{aligned}');
    comparar(B, interp, o, ['v', 'h', 's']);
  } else {
    const f = (o[dado] - a.o[dado]) / (b.o[dado] - a.o[dado]);
    B.p(`El valor de ${dado} cae entre estas dos filas. La fracción del intervalo es:`);
    B.e(`f = \\frac{${dado} - ${dado}_1}{${dado}_2 - ${dado}_1} = \\frac{${L(dado, o[dado])} - ${L(dado, a.o[dado])}}{${L(dado, b.o[dado])} - ${L(dado, a.o[dado])}} = ${LX(fmt(f, 4))}`);
    interp.T = a.T + f * (b.T - a.T);
    const otras = PROPS.filter((k) => k !== dado);
    for (const k of otras) interp[k] = a.o[k] + f * (b.o[k] - a.o[k]);
    B.e('\\begin{aligned}' + `T &\\approx T_1 + f\\,(T_2 - T_1) = ${L('T', a.T)} + ${LX(fmt(f, 4))}\\cdot(${L('T', b.T)} - ${L('T', a.T)}) = ${LV('T', interp.T)}\\\\ ` + otras.map((k) => `${k} &\\approx ${k}_1 + f\\,(${k}_2 - ${k}_1) = ${L(k, interp[k])}${lu(k)}`).join('\\\\ ') + '\\end{aligned}');
    const e = Math.abs(interp.T - o.T);
    B.p(`Con la ecuación IAPWS-IF97 (resolviendo sin interpolar): $T = ${LV('T', o.T)}$, ${otras.filter((k) => k !== 'u').map((k) => `$${k} = ${LV(k, o[k])}$`).join(', ')}. ` + (e < 0.05 ? 'La interpolación da prácticamente lo mismo.' : `La interpolación se desvía ${fmt(e, e < 1 ? 2 : 1)} °C en la temperatura.`));
  }
}
function interpP(B, filas, t, o) {
  const a = filas[t.i], b = filas[t.j], labP = (f) => L('p', f.p);
  B.e(tablaFilas(t.i === t.j ? [a] : [a, b], 'p', labP));
  if (t.i === t.j) { B.p('El dato coincide con una de las tablas, así que se lee directamente.'); return; }
  const f = (o.s - a.o.s) / (b.o.s - a.o.s);
  B.p('La presión se obtiene interpolando con la entropía:');
  B.e(`f = \\frac{s - s_1}{s_2 - s_1} = \\frac{${L('s', o.s)} - ${L('s', a.o.s)}}{${L('s', b.o.s)} - ${L('s', a.o.s)}} = ${LX(fmt(f, 4))}`);
  const ip = a.p + f * (b.p - a.p), ih = a.o.h + f * (b.o.h - a.o.h), iv = a.o.v + f * (b.o.v - a.o.v);
  B.e(`\\begin{aligned}p &\\approx p_1 + f\\,(p_2 - p_1) = ${L('p', a.p)} + ${LX(fmt(f, 4))}\\cdot(${L('p', b.p)} - ${L('p', a.p)}) = ${LV('p', ip)}\\\\ h &\\approx ${LV('h', ih)}\\\\ v &\\approx ${LV('v', iv)}\\end{aligned}`);
  const e = errPct(ip, o.p);
  B.p(`Resolviendo con IAPWS-IF97 sin interpolar: $p = ${LV('p', o.p)}$, $h = ${LV('h', o.h)}$, $v = ${LV('v', o.v)}$. ` + (e < 0.1 ? 'La interpolación coincide.' : `La presión interpolada se desvía un ${fmt(e, 1)} %: entre tablas de presión las propiedades no varían linealmente, por eso los libros traen muchas presiones.`));
}
function liquidoAprox(B, o) {
  const sat = W.satT(o.T), vf = sat.L.v, hf = sat.L.h, ps = sat.p;
  const h1 = hf + vf * (o.p - ps) * 1000;
  B.h('Si no tienes tabla de líquido comprimido');
  B.p(`Se aproxima con el líquido saturado a la misma temperatura, $p_{sat}(${LV('T', o.T)}) = ${LV('p', ps)}$:`);
  B.e(`\\begin{aligned}v &\\approx v_f(T) = ${LV('v', vf)}\\\\ h &\\approx h_f(T) + v_f\\,(p - p_{sat}) = ${L('h', hf)} + ${L('v', vf)}\\cdot(${LX(fsig(o.p * 1000, 6))} - ${LX(fsig(ps * 1000, 6))})\\,\\mathrm{kPa} = ${LV('h', h1)}\\\\ s &\\approx s_f(T) = ${LV('s', sat.L.s)}\\end{aligned}`);
  B.p(`Errores frente al valor exacto: ${fmt(errPct(vf, o.v), 2)} % en v, ${fmt(errPct(h1, o.h), 2)} % en h y ${fmt(errPct(sat.L.s, o.s), 2)} % en s. Sin el término $v_f\\,(p - p_{sat})$ el error en h sería del ${fmt(errPct(hf, o.h), 2)} %.`);
}
// Fase, tabla e interpolación según el par de datos conocido
function pasosPar(B, par, o) {
  const P = PARES[par];
  const pcL = `p_c = ${LV('p', W.pc)}`, TcL = `T_c = 373{,}95\\,{}^{\\circ}\\mathrm{C}`;
  if (par === 'px' || par === 'Tx') {
    const sat = par === 'px' ? W.satP(o.p) : W.satT(o.T);
    B.h('Fase');
    B.p(`Al dar el título, el estado está en la campana de saturación (${o.x <= 0 ? 'x = 0: líquido saturado' : o.x >= 1 ? 'x = 1: vapor saturado' : 'mezcla líquido-vapor'}). ` + (par === 'px' ? `La temperatura es la de saturación a esa presión:` : `La presión es la de saturación a esa temperatura:`));
    B.e(par === 'px' ? `T = T_{sat}(${LV('p', o.p)}) = ${LV('T', sat.T)}` : `p = p_{sat}(${LV('T', o.T)}) = ${LV('p', sat.p)}`);
    B.h('Tabla de saturación');
    B.e(tablaSat(sat));
    B.h('Propiedades de la mezcla');
    B.e(mezclaEqs(sat, o));
  } else if (par === 'pT') {
    B.h('Fase');
    if (o.p < W.pc) {
      const Ts = W.Tsat(o.p), liq = o.T < Ts;
      B.p('Se compara la temperatura con la de saturación a esa presión:');
      B.e(`T_{sat}(${LV('p', o.p)}) = ${LV('T', Ts)}`);
      B.p(liq ? `Como $T < T_{sat}$, es <b>líquido comprimido</b> (subenfriado). Se usa la tabla de líquido comprimido a esa presión:` : `Como $T > T_{sat}$, es <b>vapor sobrecalentado</b>. Se usa la tabla de vapor sobrecalentado a esa presión:`);
      const filas = filasT(o.p, liq);
      const t = tramo(filas, (f) => f.T, o.T);
      B.h(liq ? 'Tabla de líquido comprimido' : 'Tabla de vapor sobrecalentado');
      if (t) interpT(B, filas, t, o, 'T');
      if (liq) liquidoAprox(B, o);
    } else {
      B.p(`Como $p \\ge ${pcL}$, no hay cambio de fase: ` + (o.T >= W.Tc ? `con $T \\ge ${TcL}$ el agua es un <b>fluido supercrítico</b>.` : `con $T < ${TcL}$ se comporta como <b>líquido comprimido</b>.`));
      const filas = filasT(o.p, false), t = tramo(filas, (f) => f.T, o.T);
      B.h('Tabla a esa presión');
      if (t) interpT(B, filas, t, o, 'T');
    }
  } else if (par === 'ph' || par === 'ps') {
    const k = P.b, val = o[k];
    B.h('Fase');
    if (o.p < W.pc) {
      const sat = W.satP(o.p);
      B.p(`Se compara ${k} con los valores de saturación a esa presión, $T_{sat} = ${LV('T', sat.T)}$:`);
      B.e(`${k}_f = ${LV(k, sat.L[k])} \\qquad ${k}_g = ${LV(k, sat.V[k])}`);
      if (o.reg === 4) {
        B.p(`Como $${k}_f \\le ${k} \\le ${k}_g$, es una <b>mezcla</b> líquido-vapor a $T = T_{sat}$.`);
        B.h('Tabla de saturación');
        B.e(tablaSat(sat));
        B.h('Título y propiedades');
        B.e(`x = \\frac{${k} - ${k}_f}{${k}_{fg}} = \\frac{${L(k, val)} - ${L(k, sat.L[k])}}{${L(k, sat.V[k] - sat.L[k])}} = ${L('x', o.x)}`);
        B.e(mezclaEqs(sat, o, k));
      } else {
        const liq = val < sat.L[k];
        B.p(liq ? `Como $${k} < ${k}_f$, es <b>líquido comprimido</b>.` : `Como $${k} > ${k}_g$, es <b>vapor sobrecalentado</b>.`);
        const filas = filasT(o.p, liq), t = tramo(filas, (f) => f.o[k], val);
        B.h(liq ? 'Tabla de líquido comprimido' : 'Tabla de vapor sobrecalentado');
        if (t) interpT(B, filas, t, o, k); else B.p('El valor queda fuera de las filas de la tabla.');
      }
    } else {
      B.p(`Como $p \\ge ${pcL}$, no hay cambio de fase y se busca directamente en la tabla a esa presión.`);
      const filas = filasT(o.p, false), t = tramo(filas, (f) => f.o[k], val);
      B.h('Tabla a esa presión');
      if (t) interpT(B, filas, t, o, k);
    }
  } else if (par === 'Ts') {
    B.h('Fase');
    if (o.T < W.Tc) {
      const sat = W.satT(o.T);
      B.p(`Se compara s con los valores de saturación a esa temperatura, $p_{sat} = ${LV('p', sat.p)}$:`);
      B.e(`s_f = ${LV('s', sat.L.s)} \\qquad s_g = ${LV('s', sat.V.s)}`);
      if (o.reg === 4) {
        B.p('Como $s_f \\le s \\le s_g$, es una <b>mezcla</b> líquido-vapor a $p = p_{sat}$.');
        B.h('Tabla de saturación');
        B.e(tablaSat(sat));
        B.h('Título y propiedades');
        B.e(`x = \\frac{s - s_f}{s_{fg}} = \\frac{${L('s', o.s)} - ${L('s', sat.L.s)}}{${L('s', sat.V.s - sat.L.s)}} = ${L('x', o.x)}`);
        B.e(mezclaEqs(sat, o, 's'));
      } else {
        const liq = o.s < sat.L.s;
        B.p(liq ? 'Como $s < s_f$, es <b>líquido comprimido</b>: se busca la presión a la que, a esa T, la entropía vale s.' : 'Como $s > s_g$, es <b>vapor sobrecalentado</b>: se busca la presión a la que, a esa T, la entropía vale s.');
        B.h('Interpolación entre tablas de presión');
        const filas = filasP(o.T, liq), t = tramo(filas, (f) => f.o.s, o.s);
        if (t) interpP(B, filas, t, o); else B.p('El valor queda fuera de las tablas habituales.');
      }
    } else {
      B.p(`Como $T \\ge ${TcL}$, no hay cambio de fase: se busca la presión a la que la entropía vale s.`);
      B.h('Interpolación entre tablas de presión');
      const filas = filasP(o.T, false), t = tramo(filas, (f) => f.o.s, o.s);
      if (t) interpP(B, filas, t, o);
    }
  }
}
function construirPasos(i) {
  const bl = [];
  const B = { h: (s) => bl.push({ t: 'h', s }), p: (s) => bl.push({ t: 'p', s }), e: (s) => bl.push({ t: 'e', s }) };
  const row = state.rows[i], r = resueltos[i];
  if (!row || !r || !r.o) return bl;
  const o = r.o, P = PARES[row.par];
  const dato = (k) => (k === 'p' ? `p = ${LV('p', o.p)}` : k === 'T' ? `T = ${LV('T', o.T)}` : `${k} = ${LV(k, P.base ? o[k] : num(k === P.a ? row.a : row.b))}`);
  B.h(`Estado ${i + 1}: datos`);
  B.p((!r.ref ? `Se conocen $${dato(P.a)}$ y $${dato(P.b)}$.` : r.ref.id ? `Se conocen $${dato('p')}$, el estado de entrada ${r.ref.j + 1} y el rendimiento isoentrópico, $\\eta_s = ${LX(limpio(r.ref.eta * 100))}\\,\\%$.` : `Se conoce $${dato('p')}$ y que ${P.b === 's' ? 'la entropía' : 'la entalpía'} es la misma que en el estado ${r.ref.j + 1} (${P.b === 's' ? 'proceso isoentrópico' : 'estrangulamiento'}):`));
  if (r.ref && !r.ref.id) B.e(`${P.b}_{${i + 1}} = ${P.b}_{${r.ref.j + 1}} = ${LV(P.b, o[P.b])}`);
  if (r.ref && r.ref.id) {
    const { e, id, eta, sube } = r.ref, n = r.ref.j + 1, m = i + 1, lh = (x) => L('h', x), et = LX(fmt(eta, 4).replace(/0+$/, '').replace(/,$/, ''));
    B.h(`Estado ideal ${m}s: misma entropía que el estado ${n}`);
    B.p(`Con rendimiento isoentrópico, primero se calcula la salida ideal: el estado ${m}s, a $p = ${LV('p', o.p)}$ y con la entropía de la entrada.`);
    B.e(`s_{${m}s} = s_{${n}} = ${LV('s', e.s)}`);
    pasosPar(B, 'ps', id);
    B.h('Entalpía real a la salida');
    B.p(sube ? `La presión sube (${n}→${m}), así que es una bomba o un compresor: el trabajo real es mayor que el ideal.` : `La presión baja (${n}→${m}), así que es una turbina: el trabajo real es menor que el ideal.`);
    B.e(sube ? `\\eta_s = \\frac{h_{${m}s} - h_{${n}}}{h_{${m}} - h_{${n}}} \\;\\Rightarrow\\; h_{${m}} = h_{${n}} + \\frac{h_{${m}s} - h_{${n}}}{\\eta_s} = ${lh(e.h)} + \\frac{${lh(id.h)} - ${lh(e.h)}}{${et}} = ${LV('h', o.h)}`
      : `\\eta_s = \\frac{h_{${n}} - h_{${m}}}{h_{${n}} - h_{${m}s}} \\;\\Rightarrow\\; h_{${m}} = h_{${n}} - \\eta_s\\,(h_{${n}} - h_{${m}s}) = ${lh(e.h)} - ${et}\\cdot(${lh(e.h)} - ${lh(id.h)}) = ${LV('h', o.h)}`);
    B.p(`Con $p$ y $h_{${m}}$ se busca el estado real.`);
  }
  pasosPar(B, P.base || row.par, o);
  B.h('Resultado');
  B.e(`\\begin{aligned}T &= ${LV('T', o.T)} & p &= ${LV('p', o.p)}\\\\ v &= ${LV('v', o.v)} & u &= ${LV('u', o.u)}\\\\ h &= ${LV('h', o.h)} & s &= ${LV('s', o.s)}` + (o.reg === 4 ? `\\\\ x &= ${L('x', o.x)}` : '') + '\\end{aligned}');
  B.p(`Comprobación: $u = h - p\\,v = ${L('h', o.h)} - ${LX(fsig(o.p * 1000, 6))}\\cdot ${L('v', o.v)} = ${LV('u', o.u)}$ (con p en kPa). Valores exactos de la región ${o.reg} de IAPWS-IF97.`);
  return bl;
}
const htmlBloques = (bl) => bl.map((b) => b.t === 'h' ? `<h4>${esc(b.s)}</h4>` : b.t === 'p' ? `<p>${inline(b.s)}</p>` : `<div class="eq">${window.katex ? katex.renderToString(b.s, { displayMode: true, throwOnError: false }) : esc(b.s)}</div>`).join('');
let texSrc = '';
const texPar = (x) => x.replace(/<\/?b>/g, '').split('$').map((seg, k) => (k % 2 ? seg : seg.replace(/%/g, '\\%'))).join('$');
function inline(s) {
  return s.split('$').map((seg, k) => (k % 2 ? (window.katex ? katex.renderToString(seg, { throwOnError: false }) : esc(seg)) : seg)).join('');
}
function pintarPasos() {
  const i = state.ver, r = resueltos[i], o = r && r.o;
  $('kpis').innerHTML = o ? [['Fase', faseTxt(o), ''], ['T', F.T(o.T), '°C'], ['p', F.p(o.p), U()], ['h', fmt(o.h, 1), 'kJ/kg'], ['s', fmt(o.s, 4), 'kJ/(kg·K)'], ['v', F.v(o.v), 'm³/kg']].concat(o.reg === 4 ? [['x', F.x(o.x), '']] : []).map(([k, v, u]) => `<div class="kpi"><small>${k}</small><b>${v}${u ? ` <i>${u}</i>` : ''}</b></div>`).join('') : '';
  const bl = construirPasos(i);
  if (!bl.length) { $('pasos').innerHTML = `<p class="hint">${state.rows.length ? 'Este estado no tiene solución: revisa sus datos.' : 'Añade un estado para ver su resolución.'}</p>`; texSrc = ''; return; }
  $('pasos').innerHTML = htmlBloques(bl);
  texSrc = bl.map((b) => b.t === 'h' ? `\\subsection*{${b.s.replace(/→/g, '$\\to$').replace(/η_s/g, '$\\eta_s$')}}` : b.t === 'p' ? texPar(b.s) : `\\[\n${b.s}\n\\]`).join('\n\n');
  $('tex-src').value = texSrc;
}

// ---------- balance del ciclo ----------
const TIPOS = { auto: 'Auto', adiab: 'Turbina o bomba', calor: 'Intercambiador', valv: 'Válvula' };
let texBal = '';
function procesos() {
  const n = resueltos.length, out = [];
  if (state.unir === 'no' || n < 2) return out;
  const m = state.unir === 'ciclo' && n > 2 ? n : n - 1;
  for (let k = 0; k < m; k++) {
    const i = k, j = (k + 1) % n, a = resueltos[i].o, b = resueltos[j].o;
    if (!a || !b) { out.push({ i, j, err: true }); continue; }
    const elegido = state.tipos[k] || 'auto';
    let tipo = elegido;
    if (tipo === 'auto') tipo = Math.abs(a.p - b.p) <= 1e-4 * b.p ? 'calor' : Math.abs(a.h - b.h) < 0.01 ? 'valv' : 'adiab';
    const dh = b.h - a.h;
    let q = 0, w = 0, nombre, etas = null, hs = null;
    if (tipo === 'calor') { q = dh; nombre = q >= 0 ? (faseTxt(a) === 'Vapor sobrecalentado' ? 'Recalentador' : b.reg === 2 || faseTxt(b).startsWith('Vapor') || faseTxt(b) === 'Supercrítico' ? 'Caldera' : 'Calentador') : (b.reg === 4 || faseTxt(b).startsWith('Líquido') ? 'Condensador' : 'Enfriador'); }
    else if (tipo === 'adiab') {
      w = -dh;
      const liq = a.reg === 1 || (a.reg === 4 && a.x === 0) || faseTxt(a) === 'Líquido comprimido';
      nombre = w >= 0 ? 'Turbina' : liq ? 'Bomba' : 'Compresor';
      const id = W.pY(b.p, 's', a.s);
      if (!id.err) {
        hs = id.h;
        etas = Math.abs(b.s - a.s) < 5e-4 ? 1 : w >= 0 ? (a.h - b.h) / (a.h - hs) : (hs - a.h) / (b.h - a.h);
      }
    } else nombre = 'Válvula';
    out.push({ k, i, j, a, b, tipo, elegido, nombre, q, w, dh, etas, hs });
  }
  return out;
}
function pintarBalance() {
  guardar();
  const pr = procesos(), md = num(state.mdot), conM = isFinite(md) && md > 0;
  const ok = pr.filter((p) => !p.err), cerrado = state.unir === 'ciclo' && resueltos.length > 2;
  $('bal-hint').textContent = state.unir === 'no' ? 'Elige «Unir estados: en orden y cerrar ciclo» para tratar los estados como un ciclo, o «en orden» para una serie de procesos.' : `Cada proceso es un equipo en régimen estacionario: q − w = h_salida − h_entrada (kJ/kg). q > 0 entra calor, w > 0 sale trabajo.`;
  const kw = (x) => (Math.abs(x * md) >= 1e4 ? fmt(x * md / 1000, 2) + ' MW' : fmt(x * md, 1) + ' kW');
  if (!pr.length) { $('tbal').innerHTML = ''; $('bal-kpis').innerHTML = ''; $('bal-aviso').textContent = ''; $('pasos-bal').innerHTML = ''; texBal = ''; return; }
  $('tbal').innerHTML = `<tr><th>Proceso</th><th>Tipo</th><th>Equipo</th><th>q (kJ/kg)</th><th>w (kJ/kg)</th>${conM ? '<th>Q̇</th><th>Ẇ</th>' : ''}<th>η<sub>s</sub></th></tr>` + pr.map((p, k) => {
    if (p.err) return `<tr><td>${p.i + 1}→${p.j + 1}</td><td colspan="${conM ? 7 : 5}" style="text-align:left;color:var(--red)">Falta algún estado válido.</td></tr>`;
    const sel = `<select data-k="${k}" aria-label="Tipo del proceso ${p.i + 1} a ${p.j + 1}">${Object.entries(TIPOS).map(([v, l]) => `<option value="${v}"${p.elegido === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const eta = p.etas == null ? '—' : p.etas === 1 ? 'ideal' : fmt(p.etas * 100, 1) + ' %';
    return `<tr><td>${p.i + 1}→${p.j + 1}</td><td>${sel}</td><td>${p.nombre}</td><td>${fmt(p.q, 2)}</td><td>${fmt(p.w, 2)}</td>${conM ? `<td>${p.q ? kw(p.q) : '—'}</td><td>${p.w ? kw(p.w) : '—'}</td>` : ''}<td>${eta}</td></tr>`;
  }).join('');
  const qin = ok.reduce((t, p) => t + Math.max(0, p.q), 0), qout = ok.reduce((t, p) => t + Math.max(0, -p.q), 0);
  const wT = ok.reduce((t, p) => t + Math.max(0, p.w), 0), wB = ok.reduce((t, p) => t + Math.max(0, -p.w), 0);
  const wn = wT - wB, eta = qin > 0 ? wn / qin : NaN, rbw = wT > 0 ? wB / wT : NaN;
  const Ts = resueltos.filter((r) => r.o).map((r) => r.o.T), Tmax = Math.max(...Ts), Tmin = Math.min(...Ts), etaC = 1 - Tmin / Tmax;
  const cierre = (qin - qout) - wn;
  const avisos = [];
  if (pr.some((p) => p.err)) avisos.push('Hay procesos con estados sin resolver: el balance no está completo.');
  if (ok.some((p) => p.tipo === 'valv' && Math.abs(p.dh) > 0.05)) avisos.push('Algún proceso marcado como válvula cambia de entalpía: en una válvula h se conserva, revisa sus estados.');
  if (ok.some((p) => p.etas != null && p.etas > 1.0005)) avisos.push('Algún equipo adiabático tiene η_s > 100 %: su entropía disminuye, lo que es imposible sin quitar calor.');
  if (cerrado && !pr.some((p) => p.err) && Math.abs(cierre) > 0.05) avisos.push(`Σq − Σw = ${fmt(cierre, 2)} kJ/kg: no cierra porque hay válvulas con Δh ≠ 0.`);
  if (!cerrado) avisos.push('Los procesos no forman un ciclo cerrado: se suman q y w, pero el rendimiento solo tiene sentido en un ciclo.');
  $('bal-aviso').textContent = avisos.join(' ');
  const K2 = [];
  if (cerrado && qin > 0) K2.push(['Rendimiento térmico η', fmt(eta * 100, 1), '%', 'ac'], ['η de Carnot', fmt(etaC * 100, 1), '%', '']);
  K2.push(['Trabajo neto', fmt(wn, 1), 'kJ/kg', ''], ['Calor que entra', fmt(qin, 1), 'kJ/kg', ''], ['Calor que sale', fmt(qout, 1), 'kJ/kg', '']);
  if (wT > 0 && wB > 0) K2.push(['Relación de acoplamiento', fmt(rbw * 100, 2), '%', '']);
  if (conM) K2.push(['Potencia neta', kw(wn).split(' ')[0], kw(wn).split(' ')[1], 'ac']);
  $('bal-kpis').innerHTML = K2.map(([k, v, u, c]) => `<div class="kpi ${c}"><small>${k}</small><b>${v} <i>${u}</i></b></div>`).join('');
  // paso a paso
  const bl = [], B = { h: (x) => bl.push({ t: 'h', s: x }), p: (x) => bl.push({ t: 'p', s: x }), e: (x) => bl.push({ t: 'e', s: x }) };
  const lh = (x) => LX(fmt(x, 2)), U1 = '\\,\\mathrm{kJ/kg}';
  B.h('Primer principio en cada equipo');
  B.p('Régimen estacionario, una entrada y una salida, por unidad de masa y despreciando las energías cinética y potencial:');
  B.e('q - w = h_{s} - h_{e}');
  for (const p of ok) {
    const e = p.i + 1, sa = p.j + 1;
    B.h(`Proceso ${e}→${sa}: ${p.nombre.toLowerCase()}`);
    if (p.tipo === 'calor') {
      B.p(`Intercambio de calor a presión constante, sin trabajo de eje ($w = 0$)${p.q >= 0 ? '' : '. El signo negativo indica que el calor sale del agua'}:`);
      B.e(`q_{${e}${sa}} = h_{${sa}} - h_{${e}} = ${lh(p.b.h)} - ${lh(p.a.h)} = ${lh(p.q)}${U1}`);
    } else if (p.tipo === 'adiab') {
      B.p(`Equipo adiabático ($q = 0$)${p.w < 0 ? '. El trabajo es negativo porque se consume' : ''}:`);
      B.e(`w_{${e}${sa}} = h_{${e}} - h_{${sa}} = ${lh(p.a.h)} - ${lh(p.b.h)} = ${lh(p.w)}${U1}`);
      if (p.etas === 1) B.p(`Como $s_{${sa}} = s_{${e}}$, el proceso es isoentrópico (ideal).`);
      else if (p.etas != null) {
        B.p(`La entropía cambia ($s_{${e}} = ${L('s', p.a.s)}$, $s_{${sa}} = ${L('s', p.b.s)}$), así que no es ideal. El estado isoentrópico ${sa}s está a $p_{${sa}}$ con $s = s_{${e}}$, y $h_{${sa}s} = ${lh(p.hs)}${U1}$:`);
        B.e(p.w >= 0 ? `\\eta_s = \\frac{h_{${e}} - h_{${sa}}}{h_{${e}} - h_{${sa}s}} = \\frac{${lh(p.a.h)} - ${lh(p.b.h)}}{${lh(p.a.h)} - ${lh(p.hs)}} = ${LX(fmt(p.etas * 100, 1))}\\,\\%` : `\\eta_s = \\frac{h_{${sa}s} - h_{${e}}}{h_{${sa}} - h_{${e}}} = \\frac{${lh(p.hs)} - ${lh(p.a.h)}}{${lh(p.b.h)} - ${lh(p.a.h)}} = ${LX(fmt(p.etas * 100, 1))}\\,\\%`);
      }
    } else {
      B.p('Estrangulamiento: sin calor ni trabajo, así que la entalpía se conserva:');
      B.e(`h_{${sa}} = h_{${e}} = ${lh(p.a.h)}${U1}, \\qquad q = w = 0`);
    }
    if (conM) B.e(p.tipo === 'calor' ? `\\dot Q_{${e}${sa}} = \\dot m\\,q_{${e}${sa}} = ${LX(fmt(md, 3).replace(/,?0+$/, ''))} \\cdot ${lh(p.q)} = ${LX(kw(p.q)).replace(' ', '\\,\\mathrm{') + '}'}` : p.tipo === 'adiab' ? `\\dot W_{${e}${sa}} = \\dot m\\,w_{${e}${sa}} = ${LX(fmt(md, 3).replace(/,?0+$/, ''))} \\cdot ${lh(p.w)} = ${LX(kw(p.w)).replace(' ', '\\,\\mathrm{') + '}'}` : '\\dot Q = \\dot W = 0');
  }
  B.h('Totales');
  const qs = ok.filter((p) => p.q > 0), qo = ok.filter((p) => p.q < 0), ts = ok.filter((p) => p.w > 0), bs = ok.filter((p) => p.w < 0);
  const suma = (arr, f) => arr.length ? arr.map((p) => lh(Math.abs(f(p)))).join(' + ') : '0';
  B.e(`\\begin{aligned}q_{ent} &= ${suma(qs, (p) => p.q)} = ${lh(qin)}${U1}\\\\ q_{sal} &= ${suma(qo, (p) => p.q)} = ${lh(qout)}${U1}\\\\ w_{turb} &= ${suma(ts, (p) => p.w)} = ${lh(wT)}${U1}\\\\ w_{bomb} &= ${suma(bs, (p) => p.w)} = ${lh(wB)}${U1}\\\\ w_{neto} &= w_{turb} - w_{bomb} = ${lh(wT)} - ${lh(wB)} = ${lh(wn)}${U1}\\end{aligned}`);
  if (cerrado) B.p(`Comprobación: en un ciclo $w_{neto} = q_{ent} - q_{sal} = ${lh(qin)} - ${lh(qout)} = ${lh(qin - qout)}${U1}$.`);
  if (cerrado && qin > 0) {
    B.h('Rendimiento');
    B.e(`\\eta = \\frac{w_{neto}}{q_{ent}} = \\frac{${lh(wn)}}{${lh(qin)}} = ${LX(fmt(eta * 100, 1))}\\,\\%`);
    if (wT > 0 && wB > 0) B.e(`r_{bw} = \\frac{w_{bomb}}{w_{turb}} = \\frac{${lh(wB)}}{${lh(wT)}} = ${LX(fmt(rbw * 100, 2))}\\,\\%`);
    B.p(`Para comparar, un ciclo de Carnot entre la temperatura máxima ($${LV('T', Tmax)}$) y la mínima ($${LV('T', Tmin)}$) del ciclo:`);
    B.e(`\\eta_{Carnot} = 1 - \\frac{T_{min}}{T_{max}} = 1 - \\frac{${LX(fmt(Tmin, 2))}\\,\\mathrm{K}}{${LX(fmt(Tmax, 2))}\\,\\mathrm{K}} = ${LX(fmt(etaC * 100, 1))}\\,\\%`);
    B.p(`El ciclo aprovecha el ${fmt(eta / etaC * 100, 0)} % del rendimiento de Carnot: el calor no entra todo a la temperatura máxima${ok.some((p) => p.etas != null && p.etas < 0.9995) ? ' y hay irreversibilidades en los equipos' : ''}.`);
    if (conM) B.e(`\\dot W_{neto} = \\dot m\\,w_{neto} = ${LX(kw(wn)).replace(' ', '\\,\\mathrm{') + '}'}`);
  }
  $('pasos-bal').innerHTML = htmlBloques(bl);
  texBal = bl.map((b) => b.t === 'h' ? `\\subsection*{${b.s.replace(/→/g, '$\\to$').replace(/η_s/g, '$\\eta_s$')}}` : b.t === 'p' ? texPar(b.s) : `\\[\n${b.s}\n\\]`).join('\n\n');
  $('tex-bal').value = texBal;
}
$('tbal').addEventListener('change', (ev) => { const k = ev.target.dataset.k; if (k == null) return; state.tipos[+k] = ev.target.value; pintarBalance(); });
$('mdot').addEventListener('input', (ev) => { state.mdot = ev.target.value; pintarBalance(); });
$('copiar-bal').addEventListener('click', async (ev) => {
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texBal); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-bal'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});

// ---------- eventos ----------
$('ted').addEventListener('input', (ev) => {
  const t = ev.target, i = +t.dataset.i, c = t.dataset.c;
  if (!state.rows[i] || !c) return;
  const r = state.rows[i], antes = PARES[r.par];
  r[c] = t.value;
  if (c === 'par') {
    const P = PARES[r.par], o = resueltos[i] && resueltos[i].o;
    // al pasar a un par con referencia se propone el estado anterior; al volver, el valor que tenía
    if (P.base && !antes.base) r.b = i > 0 ? String(i) : '';
    if (!P.base && antes.base) r.b = o ? limpio(P.b === 'T' ? o.T - K : P.b === 'x' ? (o.reg === 4 ? o.x : 1) : o[P.b]) : '';
    if (r.par === 'pis') r.c ||= '85'; else delete r.c;
  }
  if (c === 'par') { pintarTabla(); const nx = $(`r${i}-a`); if (nx) nx.focus(); }
  state.ver = i;
  calcular();
});
$('ted').addEventListener('click', (ev) => {
  const d = ev.target.closest('[data-del]'); if (!d) return;
  const q = +d.dataset.del + 1;
  state.rows.splice(q - 1, 1);
  for (const r of state.rows) if (PARES[r.par].base) { const n = num(r.b); if (n === q) r.b = ''; else if (n > q) r.b = String(n - 1); }
  state.tipos = [];
  if (state.ver >= state.rows.length) state.ver = Math.max(0, state.rows.length - 1);
  pintarTabla(); calcular();
});
$('add').addEventListener('click', () => {
  const last = state.rows[state.rows.length - 1];
  state.rows.push(last ? { ...last } : { par: 'pT', a: limpio(pU(0.1)), b: '200' });
  state.ver = state.rows.length - 1; pintarTabla(); calcular();
  const nx = $(`r${state.ver}-a`); if (nx) nx.focus();
});
$('vaciar').addEventListener('click', () => { state.rows = []; state.tipos = []; state.ver = 0; pintarTabla(); calcular(); });
$('tres').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-ver]'); if (!tr) return; state.ver = +tr.dataset.ver; guardar(); pintarResultados(); pintarPasos(); dibujar(); });
$('ver').addEventListener('change', (ev) => { state.ver = +ev.target.value; guardar(); pintarResultados(); pintarPasos(); dibujar(); });
$('up').addEventListener('change', (ev) => {
  const viejo = U(), nuevo = ev.target.value, f = FP[viejo] / FP[nuevo];
  for (const r of state.rows) { const P = PARES[r.par]; if (P.a === 'p') { const v = num(r.a); if (isFinite(v)) r.a = limpio(v * f); } }
  state.unit = nuevo; pintarTabla(); calcular();
});
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; if (!n) return; X.cambiar(() => { cargarEjemplo(n); sincronizar(); pintarTabla(); calcular(); }, true); ev.target.value = ''; });
$('vista').addEventListener('change', (ev) => { state.vista = ev.target.value; guardar(); pin = null; lect.hidden = true; dibujar(); });
$('unir').addEventListener('change', (ev) => { state.unir = ev.target.value; pintarBalance(); dibujar(); });
for (const k of ['p', 'x', 'h', 'v']) $('o-' + k).addEventListener('change', (ev) => { state.op[k] = ev.target.checked; guardar(); dibujar(); });
$('copiar-tex').addEventListener('click', async (ev) => {
  ev.preventDefault(); ev.stopPropagation();
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});
function sincronizar() {
  $('up').value = state.unit; $('vista').value = state.vista; $('unir').value = state.unir;
  for (const k of ['p', 'x', 'h', 'v']) $('o-' + k).checked = !!state.op[k];
  const notas = { rankine: 1, recal: 1, real: 1, valv: 1, frig: 1 };
  $('mdot').value = state.mdot || '';
  $('nota-ej').textContent = state.ej && notas[state.ej] ? ejemplo(state.ej).nota : '';
}

// ---------- informe en PDF, enlace y copia de los datos ----------
function descripcion(r) {
  const P = PARES[r.par], u = (k) => (unidad(k) ? ' ' + unidad(k) : ''), c = (v) => esc(String(v).replace('.', ','));
  const a = `${P.a} = ${c(r.a)}${u(P.a)}`;
  if (r.par === 'pis') return `${a}; desde el estado ${c(r.b)} con η<sub>s</sub> = ${c(r.c)} %`;
  if (P.base) return `${a}; misma ${P.b} que el estado ${c(r.b)}`;
  return `${a}; ${P.b} = ${c(r.b)}${u(P.b)}`;
}
Informe.boton($('acciones'), () => {
  if (!D.listo) return 'Espera a que termine el cálculo.';
  if (!resueltos.some((r) => r.o)) return 'Añade al menos un estado válido antes de exportar.';
  const pasos = document.createElement('div');
  // solo los estados resueltos, uno detrás de otro
  pasos.innerHTML = resueltos.map((_, i) => htmlBloques(construirPasos(i))).join('');
  const md = num(state.mdot), bal = $('pasos-bal').childElementCount > 0;
  return {
    titulo: 'Estados del agua', nombre: 'vapor', pie: 'las tablas de vapor',
    filas: [['Unidad de presión', U() + ' (absoluta)'], ['Estados', state.rows.map((r, i) => `${i + 1}. ${descripcion(r)}`).join('<br>')]].concat(md > 0 ? [['Caudal', `ṁ = ${esc(state.mdot)} kg/s`]] : []),
    figuras: [[svg, 'Diagrama temperatura-entropía']], tituloFiguras: 'Diagrama',
    tablas: [['Propiedades de los estados', $('tres')]].concat(bal ? [['Balance', $('tbal')]] : []),
    kpis: bal ? [$('bal-kpis')] : [$('kpis')],
    pasos: [['Balance paso a paso', $('pasos-bal')], ['Resolución de cada estado', pasos]],
  };
});
const X = Extras.iniciar({
  clave: 'vapor-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => { cacheProc.clear(); pin = null; lect.hidden = true; start(d); },
  huella: (d) => ({ rows: d.rows, unit: d.unit, unir: d.unir, tipos: d.tipos, mdot: d.mdot }), vacio: (d) => !d.rows.length,
});

function start(d) {
  state = DEF();
  if (!d || !Array.isArray(d.rows)) d = guardado();
  // los datos sin «lineas» son de cuando isoentálpicas e isócoras venían apagadas: se encienden una vez
  if (d && Array.isArray(d.rows)) Object.assign(state, d, { lineas: 2, op: { ...state.op, ...(d.op || {}), ...(d.lineas ? {} : { h: true, v: true }) }, tipos: Array.isArray(d.tipos) ? d.tipos : [] });
  else cargarEjemplo('rankine');
  // un ejemplo guardado sin tocar no cuenta como datos propios
  if (state.ej && JSON.stringify(state.rows) === JSON.stringify(filasDe(ejemplo(state.ej)))) X.marcarEjemplo();
  sincronizar(); pintarTabla();
  resueltos = state.rows.map(() => ({ err: '…' }));
  dibujar();
  setTimeout(() => {
    precalcular();
    $('cargando').textContent = '';
    calcular();
  }, 30);
}
window.claude?.hot?.snapshot?.(() => state);
function probarEjemplo() { const e = $('ej'); e.value = 'rankine'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
