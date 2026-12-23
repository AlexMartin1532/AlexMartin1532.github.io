{
const M = Bombas;
const { fmt, F, UNI } = M;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s == null || String(s).trim() === '' ? NaN : Number(String(s).trim().replace('−', '-').replace(',', '.')));
const NS = 'http://www.w3.org/2000/svg';

const SEL = { uq: Object.keys(UNI), modo: ['tabla', 'ec'], ajuste: ['3', '2'], asoc: ['una', 'serie', 'par'], perd: ['cole', 'f', 'k'], fluido: ['agua', 'otro'], pmodo: ['p', 'alt'] };
const NUM = ['A', 'B', 'C', 'D', 'E', 'Fn', 'Gn', 'nb', 'n1', 'n2', 'hg', 'ha', 'p1', 'p2', 'K', 'Ka', 'da', 'la', 'ka', 'fa', 'di', 'li', 'ki', 'fi', 'eps', 'T', 'rho', 'nu', 'pv', 'patm', 'alt', 'margen', 'qd', 'qmin'];
// lo que cambia de una bomba a otra; el resto es de la instalación
const DEBOMBA = ['modo', 'ajuste', 'asoc', 'A', 'B', 'C', 'D', 'E', 'Fn', 'Gn', 'nb', 'n1', 'n2'];
const MAXB = 6;
const COL = ['var(--red)', 'light-dark(#7c3aed,#b794ff)', 'light-dark(#15803d,#5fd38a)', 'light-dark(#92400e,#d9a066)', 'light-dark(#be185d,#ff8ac0)', 'light-dark(#475569,#a9b8cc)'];
const BASE = { uq: 'm3h', modo: 'tabla', ajuste: '3', asoc: 'una', perd: 'cole', fluido: 'agua', pmodo: 'p' };
for (const k of NUM) BASE[k] = '';
Object.assign(BASE, { nb: '2', T: '20', patm: '101,325', alt: '0', margen: '0,5' });
const PTS = [['0', '38', '0', '2'], ['20', '37', '43', '2,2'], ['40', '34', '68', '3'], ['60', '29', '74', '4,2'], ['80', '22', '60', '5,8']];
const TUB = { hg: '20', ha: '3', da: '125', la: '8', ka: '3', di: '100', li: '120', ki: '8', eps: '0,05' };
const ECU = { uq: 'ls', modo: 'ec', perd: 'k', A: '50', C: '-0,02', D: '5,2', E: '-0,1', Fn: '2', Gn: '0,004', hg: '20', ha: '2', K: '0,03', Ka: '0,002' };
const VARIAS = [
  { n: 'Modelo 32', pts: [['0', '18', '0', '1,8'], ['20', '17', '48', '2'], ['40', '14', '66', '2,6'], ['60', '9', '55', '3,6']] },
  { n: 'Modelo 40', pts: PTS },
  { n: 'Modelo 40 plus', pts: [['0', '32', '0', '1,8'], ['20', '31,4', '45', '2'], ['40', '29,6', '70', '2,5'], ['60', '26,6', '78', '3,4'], ['80', '22,4', '67', '4,7']] },
  { n: 'Modelo 50', pts: [['0', '46', '0', '2,5'], ['20', '45,3', '36', '2,8'], ['40', '43', '62', '3,7'], ['60', '39,2', '77', '5,2'], ['80', '33,8', '81', '7,3'], ['100', '27', '75', '10']] },
];
const EJ = {
  elegir: { f: { ...TUB, qmin: '50' }, cat: VARIAS, nota: 'Hacen falta al menos 50 m³/h. El Modelo 32 no da la altura y el 50 cavita. De los dos que valen, el 40 plus tiene mejor rendimiento.' },
  pozo: { f: { ...TUB, n1: '1450', qd: '45' }, pts: PTS, nota: 'Agua a 20 °C hasta un depósito 20 m más alto. Sale Q = 62,9 m³/h y H = 28,1 m, sin cavitar. Además se pide bajar a 45 m³/h: compara la válvula con el cambio de velocidad.' },
  examen: { f: ECU, nota: 'El enunciado da H = 50 − 0,02Q² y las pérdidas 0,03Q², con Q en L/s. Se resuelve en una línea: Q = √(30/0,05) = 24,5 L/s.' },
  cav: { f: { ...TUB, ha: '3,5', T: '60', pmodo: 'alt', alt: '1500' }, pts: PTS, nota: 'La misma bomba con agua a 60 °C y a 1500 m de altitud. Hay menos presión atmosférica y más presión de vapor: el NPSH disponible no llega y la bomba cavita. Prueba a bajar Ha.' },
  par: { f: { ...ECU, asoc: 'par', nb: '2' }, nota: 'Dos bombas en paralelo dan 29,3 L/s y una sola 24,5: solo un 20 % más, porque aquí mandan las pérdidas.' },
  serie: { f: { ...ECU, hg: '60', asoc: 'serie', nb: '2' }, nota: 'El desnivel es de 60 m y cada bomba da como mucho 50 m. Una sola no puede; dos en serie sí. Pon «Una sola» para ver qué pasa.' },
  vel: { f: { ...ECU, n1: '1450', n2: '1750' }, nota: 'La curva está dada a 1450 rpm y la bomba gira a 1750. El caudal sube más que la velocidad (un 33 % frente a un 21 %) porque hay altura estática. A cambio, la bomba pide más NPSH y pasa a cavitar.' },
  caldera: { f: { ...ECU, A: '150', C: '-0,05', D: '7', E: '-0,17', Fn: '1,5', Gn: '0,004', hg: '5', ha: '-6', p1: '19,5', p2: '1000', K: '0,06', Ka: '0,004', fluido: 'otro', rho: '954,7', pv: '120,8' }, nota: 'Agua a 105 °C, casi hirviendo en el desgasificador: la presión del depósito se compensa con la de vapor y el NPSH disponible sale solo de los 6 m que la bomba está por debajo.' },
};

let state, sol = null, sel = null, iv = 0, texSrc = '', geo = null;
// state.f y state.pts son los datos que se están editando; state.cat guarda todas las bombas y state.act dice cuál se edita.
// state.mira: bomba cuyos resultados se ven (null: la elegida)
const letra = (i) => 'Bomba ' + 'ABCDEF'[i];
const soloBomba = (f) => Object.fromEntries(DEBOMBA.map((k) => [k, f[k]]));
const DEF = () => ({ f: { ...BASE }, pts: PTS.map((p) => [...p]), ej: 'pozo', cat: [], act: 0, mira: null });
function volcar() { state.cat[state.act] = { n: (state.cat[state.act] || {}).n || letra(state.act), f: soloBomba(state.f), pts: state.pts.map((p) => [...p]) }; }
function editar(i) { state.act = i; const b = state.cat[i]; Object.assign(state.f, b.f); state.pts = b.pts.map((p) => [...p]); }
const guardar = () => { volcar(); try { localStorage.setItem('bombas-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };
function deEjemplo(n) {
  const e = EJ[n], f = { ...BASE, ...e.f }, cat = (e.cat || [{ n: letra(0), pts: e.pts || PTS }]).map((b) => ({ n: b.n, f: { ...soloBomba(f), ...(b.f || {}) }, pts: b.pts.map((p) => [...p]) }));
  return { f, pts: cat[0].pts.map((p) => [...p]), ej: n, cat, act: 0, mira: null };
}
const UQ = () => UNI[state.f.uq].t;

// ---------- formulario ----------
// data-si="campo=valor|valor": el bloque solo se ve con esas opciones
const seVe = (e) => { for (let x = e; x; x = x.parentElement) if (x.dataset && x.dataset.si) { const [k, v] = x.dataset.si.split('='); if (!v.split('|').includes(state.f[k])) return false; } return true; };
function visibles() {
  document.querySelectorAll('[data-si]').forEach((e) => { const [k, v] = e.dataset.si.split('='); e.hidden = !v.split('|').includes(state.f[k]); });
  document.querySelectorAll('.uq').forEach((e) => (e.textContent = UQ()));
  document.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === state.f.modo)));
}
function sincronizar() {
  for (const k of [...NUM, ...Object.keys(SEL)]) { const e = $(k); if (e) e.value = state.f[k]; }
  pintarPuntos(); pintarPestanas(); visibles(); nota();
}
function pintarPestanas() {
  const varias = state.cat.length > 1;
  $('pest').innerHTML = state.cat.map((b, i) => `<button type="button" data-b="${i}" aria-pressed="${i === state.act}"><i style="background:${COL[i]}"></i>${esc(b.n)}</button>`).join('')
    + (state.cat.length < MAXB ? '<button type="button" data-nueva>+ Añadir bomba</button>' : '');
  $('de-varias').hidden = !varias;
  if (document.activeElement !== $('nom')) $('nom').value = state.cat[state.act].n;
}
const nota = () => { $('nota-ej').textContent = EJ[state.ej] ? EJ[state.ej].nota : ''; };
function pintarPuntos() {
  const n = ['Caudal', 'Altura', 'Rendimiento', 'NPSH requerido'];
  $('pts').tBodies[0].innerHTML = state.pts.map((p, i) => '<tr>' + p.map((v, j) => `<td><input type="text" inputmode="decimal" data-i="${i}" data-j="${j}" value="${esc(v)}" aria-label="${n[j]}, punto ${i + 1}"></td>`).join('') + `<td><button type="button" data-q="${i}" aria-label="Quitar el punto ${i + 1}">×</button></td></tr>`).join('');
}
function noNumero() {
  for (const k of NUM) { const v = state.f[k]; if (v.trim() !== '' && !isFinite(num(v)) && seVe($(k))) return `«${v}» no es un número (${$(k).previousElementSibling.textContent}).`; }
  if (state.f.modo === 'tabla') for (const p of state.pts) for (const v of p) if (v.trim() !== '' && !isFinite(num(v))) return `«${v}» no es un número (tabla de la bomba).`;
  return '';
}
function leer1(f, pts) {
  const c = {};
  for (const k in SEL) c[k] = f[k];
  for (const k of NUM) c[k] = num(f[k]);
  c.pts = pts.map(([q, h, e, n]) => ({ q: num(q), h: num(h), e: num(e), n: num(n) }));
  return c;
}
function calcular() {
  volcar();
  const mal = noNumero(), qmin = num(state.f.qmin), varias = state.cat.length > 1;
  const sols = mal ? [] : state.cat.map((b) => M.resolver(leer1({ ...state.f, ...b.f }, b.pts)));
  sel = null; iv = varias ? state.act : 0;
  if (mal) sol = { err: mal };
  else {
    // si falta un dato de la instalación, fallan todas por lo mismo y no hay nada que comparar
    const comun = sols.every((s) => s.err && !s.cod && s.err === sols[0].err);
    if (varias && !comun) {
      sel = M.elegir(state.cat.map((b, i) => ({ n: b.n, sol: sols[i] })), qmin, state.f.uq, num(state.f.margen) || 0);
      iv = state.mira != null && state.mira < sols.length ? state.mira : sel.mejor >= 0 ? sel.mejor : state.act;
    }
    sol = sols[iv];
    if (!varias && !sol.err && sol.Q < qmin) sol.avisos.push(`No llega al caudal mínimo pedido, ${T2(qmin)} ${UQ()}.`);
  }
  $('error').textContent = sol.err ? (sel ? state.cat[iv].n + ': ' : '') + sol.err : ''; $('error').hidden = !sol.err;
  guardar();
  pintar();
}
const vale = () => sol && !sol.err;

// ---------- resultados ----------
function pintar() {
  pintarEleccion(); pintarKpis(); pintarTablas(); pintarPasos(); dibujar();
  $('avisos').textContent = vale() ? sol.avisos.join(' ') : '';
}
function pintarEleccion() {
  $('elec').hidden = !sel; $('de-quien').hidden = !sel;
  if (!sel) { $('tab-el').innerHTML = ''; return; }
  const { r, mejor, validas } = sel, m = $('mejor');
  m.className = 'ver ' + (mejor < 0 ? 'cavita' : 'bien');
  if (mejor < 0) m.textContent = 'Ninguna de estas bombas vale para la instalación.';
  else {
    const b = r[mejor], e = isFinite(b.sol.et);
    m.textContent = validas.length === 1 ? `Elegida: ${b.n}. Es la única que vale.` : e ? `Elegida: ${b.n}. De las ${validas.length} que valen, es la de mayor rendimiento: ${fmt(b.sol.et, 1)} %.` : `Valen ${validas.length}, pero falta su rendimiento para elegir la mejor. Se muestra ${b.n}.`;
  }
  $('nota-el').textContent = (sel.nota ? sel.nota + ' ' : '') + 'Pulsa una fila para ver los resultados de esa bomba.';
  const c = (x, t) => (isFinite(x) ? t : '—');
  $('tab-el').innerHTML = `<thead><tr><th>Bomba</th><th>Q (${esc(UQ())})</th><th>H (m)</th><th>η (%)</th><th>P eje (kW)</th><th>Sobra NPSH (m)</th></tr></thead><tbody>` + r.map((x, i) => {
    const s = x.sol, d = s.NPd - s.NPr;
    return `<tr data-v="${i}" tabindex="0" class="${i === iv ? 'sel' : ''}"${i === iv ? ' aria-current="true"' : ''}><td><i style="background:${COL[i]}"></i>${esc(x.n)}<br><small class="${i === mejor ? 'si' : x.vale ? '' : 'no'}">${i === mejor ? 'Elegida' : x.vale ? 'Vale' : esc(x.motivos.join(' · '))}</small></td><td>${c(s.Q, F(s.Q))}</td><td>${c(s.H, F(s.H))}</td><td>${c(s.et, fmt(s.et, 1))}</td><td>${c(s.Pe, F(s.Pe))}</td><td>${c(d, F(d))}</td></tr>`;
  }).join('') + '</tbody>';
  $('de-quien').textContent = `Resultados de ${r[iv].n}` + (iv === mejor ? ' (elegida)' : '');
}
function pintarKpis() {
  const v = $('ver');
  if (!vale()) { $('kpis').innerHTML = ''; v.hidden = true; return; }
  const s = sol, k = (x, u, t, cl = '') => `<div class="kpi ${cl}"><b>${x}<i> ${u}</i></b><small>${t}</small></div>`;
  let h = k(F(s.Q), UQ(), 'Caudal Q') + k(F(s.H), 'm', 'Altura H');
  if (isFinite(s.et)) h += k(fmt(s.et, 1), '%', 'Rendimiento η') + k(F(s.Pe), 'kW', 'Potencia en el eje');
  else h += k(F(s.Pu), 'kW', 'Potencia hidráulica');
  h += k(F(s.NPd), 'm', 'NPSH disponible', s.estado === 'cavita' ? 'mal ko' : '');
  if (isFinite(s.NPr)) h += k(F(s.NPr), 'm', 'NPSH requerido');
  $('kpis').innerHTML = h;
  const d = s.NPd - s.NPr;
  v.className = 'ver antes ' + s.estado; v.hidden = false;
  v.textContent = { bien: `No cavita: sobran ${F(d)} m de NPSH.`, justo: `No cavita, pero el margen es de solo ${F(d)} m y pedías ${F(s.mar)} m.`, cavita: `Cavita: faltan ${F(-d)} m de NPSH en la aspiración.`, sin: 'Falta el NPSH requerido de la bomba para saber si cavita.' }[s.estado];
}
function pintarTablas() {
  const t = $('tab'); $('reg').hidden = true;
  if (!vale()) { t.innerHTML = ''; return; }
  const s = sol, u = UQ(), r = [];
  r.push(['Altura estática', F(s.Hs) + ' m'], ['Pérdidas en la aspiración', F(s.hasp) + ' m'], ['Pérdidas en la impulsión', F(s.perdidas - s.hasp) + ' m']);
  if (isFinite(s.va)) r.push(['Velocidad en la aspiración', F(s.va) + ' m/s'], ['Velocidad en la impulsión', F(s.vi) + ' m/s']);
  if (s.nb > 1) { r.push(['Cada bomba', `${F(s.q1)} ${u} · ${F(s.Hu)} m`]); if (s.sola) r.push(['Caudal con una sola bomba', `${F(s.sola)} ${u}`]); }
  r.push(['Potencia hidráulica', F(s.Pu) + ' kW']);
  if (isFinite(s.Pe)) r.push(['Potencia en el eje' + (s.nb > 1 ? ' (total)' : ''), F(s.Pe) + ' kW']);
  if (isFinite(s.qbep)) r.push(['Caudal de máximo rendimiento', `${F(s.qbep)} ${u} (${fmt(s.ebep, 1)} %)`]);
  if (isFinite(s.hmax)) r.push(['Altura máxima de aspiración, con el margen', F(s.hmax) + ' m']);
  if (isFinite(s.Qlim)) r.push(['Caudal a partir del que cavita', `${F(s.Qlim)} ${u}`]);
  t.innerHTML = '<thead><tr><th>Magnitud</th><th>Valor</th></tr></thead><tbody>' + r.map((x) => `<tr><td>${esc(x[0])}</td><td>${esc(x[1])}</td></tr>`).join('') + '</tbody>';
  const g = s.reg; if (!g || (!isFinite(g.hv) && !isFinite(g.r))) return;
  $('reg').hidden = false; $('t-reg').textContent = `Para tener ${F(g.q)} ${u}`;
  const hay = (x, y) => (isFinite(x) ? y : '—');
  const filas = [
    ['Qué hay que hacer', hay(g.hv, `perder ${F(g.hv)} m`), hay(g.r, isFinite(g.n) ? `girar a ${fmt(g.n, 0)} rpm` : `girar al ${fmt(100 * g.r, 1)} %`)],
    ['Altura que da la bomba', hay(g.hv, F(g.hB) + ' m'), hay(g.r, F(g.hI) + ' m')],
  ];
  if (isFinite(g.pv) || isFinite(g.pn)) filas.push(['Rendimiento', hay(g.pv, fmt(g.ev, 1) + ' %'), hay(g.pn, fmt(g.en, 1) + ' %')], ['Potencia en el eje', hay(g.pv, F(g.pv) + ' kW'), hay(g.pn, F(g.pn) + ' kW')]);
  $('tab-reg').innerHTML = '<thead><tr><th><span class="oculto">Magnitud</span></th><th>Con válvula</th><th>Con velocidad</th></tr></thead><tbody>' + filas.map((x) => `<tr>${x.map((y) => `<td>${y}</td>`).join('')}</tr>`).join('') + '</tbody>';
}
function inline(s) {
  return s.split('$').map((g, k) => (k % 2 ? (window.katex ? katex.renderToString(g, { throwOnError: false }) : esc(g)) : esc(g))).join('').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}
function pintarPasos() {
  if (!vale()) { $('pasos').innerHTML = ''; texSrc = ''; $('tex-src').value = ''; return; }
  const K = window.katex;
  const pasos = sel ? [sel.paso, ...sol.pasos] : sol.pasos;
  $('pasos').innerHTML = pasos.map((s) => `<h4>${esc(s.t)}</h4>` + s.b.map((b) => b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false, strict: false }) : esc(b.eq)}</div>`).join('')).join('');
  texSrc = M.latex({ pasos }, 'Punto de funcionamiento de una bomba y cavitación');
  $('tex-src').value = texSrc;
}

// ---------- SVG ----------
function el(tag, at, txt) {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, at[k]);
  if (txt != null) e.textContent = txt;
  return e;
}
function ticks(lo, hi, n) {
  const span = hi - lo || 1, p = 10 ** Math.floor(Math.log10(span / n));
  const st = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => span / s <= n) || 10 * p;
  const out = []; for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + 1e-9 * st; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
  return out;
}
const T2 = (v) => String(parseFloat(v.toPrecision(6))).replace('.', ',');
function texto(g, x, y, s, at = {}) { const t = el('text', { x, y, ...at }, s); g.append(t); return t; }
const etiqueta = (g, x, y, s, at = {}) => texto(g, x, y, s, { 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4, 'stroke-linejoin': 'round', ...at });
function flecha(g, x1, y1, x2, y2, col, w = 1.5) {
  const l = Math.hypot(x2 - x1, y2 - y1); if (l < 3) return;
  const ux = (x2 - x1) / l, uy = (y2 - y1) / l, a = Math.min(8, l * 0.45);
  g.append(el('line', { x1, y1, x2: x2 - ux * a * 0.6, y2: y2 - uy * a * 0.6, stroke: col, 'stroke-width': w }));
  g.append(el('path', { d: `M${x2},${y2} L${x2 - ux * a - uy * a * 0.4},${y2 - uy * a + ux * a * 0.4} L${x2 - ux * a + uy * a * 0.4},${y2 - uy * a - ux * a * 0.4} Z`, fill: col }));
}
function dibujar() { dibujarCurvas(); dibujarEsquema(); }

function dibujarCurvas() {
  const svg = $('sv-cur'); svg.innerHTML = ''; geo = null; $('lect').hidden = true;
  const s = sol;
  if (!s || !s.hb) { svg.setAttribute('height', 0); svg.setAttribute('viewBox', '0 0 600 0'); return; }
  const W = Math.max(280, svg.clientWidth || 600), hay = !s.err;
  const mI = 44, mD = 14, est = W < 460;
  // eje de caudales común
  let xm = s.Qz * 1.04;
  if (hay && s.Q < 0.45 * s.Qz) xm = Math.min(xm, s.Q * 2.4);
  if (hay && s.reg) xm = Math.max(xm, s.reg.q * 1.08);
  // las demás bombas, si se comparan varias
  const otras = sel ? sel.r.map((x, i) => ({ ...x, i, col: COL[i] })).filter((x) => x.i !== iv && x.sol.hb) : [];
  const col = COL[iv];
  for (const x of otras) xm = Math.max(xm, x.sol.err ? 0 : Math.min(x.sol.Qz * 1.04, x.sol.Q * 1.5));
  if (sel && isFinite(num(state.f.qmin))) xm = Math.max(xm, num(state.f.qmin) * 1.1);
  const X = (q) => mI + (W - mI - mD) * q / xm;
  const pan = [{ t: 'H (m)', h: est ? 230 : 290 }];
  const hayEta = s.eta || otras.some((x) => x.sol.eta);
  if (hayEta) pan.push({ t: 'η (%)', h: est ? 110 : 120 });
  pan.push({ t: 'NPSH (m)', h: est ? 140 : 150 });
  let y = 8; for (const p of pan) { p.y0 = y + 18; p.y1 = p.y0 + p.h; y = p.y1 + 8; }
  const H = y + 30;
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const g = el('g', {}), defs = el('defs', {}); svg.append(defs, g);
  const tx = ticks(0, xm, Math.max(3, Math.floor(W / 75)));
  const gris = 'fill:var(--grey);font-size:11px';
  pan.forEach((p, i) => { const cp = el('clipPath', { id: 'cp' + i }); cp.append(el('rect', { x: mI, y: p.y0, width: W - mI - mD, height: p.h })); defs.append(cp); });
  const panel = (p, lo, hi) => {
    p.Y = (v) => p.y1 - (p.y1 - p.y0) * (v - lo) / (hi - lo);
    for (const v of tx) g.append(el('line', { x1: X(v), x2: X(v), y1: p.y0, y2: p.y1, stroke: 'var(--line)' }));
    for (const v of ticks(lo, hi, Math.max(3, Math.floor(p.h / 38)))) { g.append(el('line', { x1: mI, x2: W - mD, y1: p.Y(v), y2: p.Y(v), stroke: v === 0 ? 'var(--grey)' : 'var(--line)' })); texto(g, mI - 6, p.Y(v) + 4, T2(v), { 'text-anchor': 'end', style: gris }); }
    g.append(el('line', { x1: mI, x2: mI, y1: p.y0, y2: p.y1, stroke: 'var(--grey)' }));
    texto(g, 4, p.y0 - 7, p.t, { style: 'font-weight:700' });
  };
  const curva = (i, fn, a, b, at) => {
    const n = 160; let d = '';
    for (let k = 0; k <= n; k++) { const q = a + (b - a) * k / n, v = fn(q); if (isFinite(v)) d += (d ? 'L' : 'M') + X(q).toFixed(1) + ',' + Math.max(-3000, Math.min(4000, pan[i].Y(v))).toFixed(1); }
    g.append(el('path', { d, fill: 'none', 'stroke-width': 2.4, 'clip-path': `url(#cp${i})`, ...at }));
  };
  const punto = (q, py, col, r = 5) => g.append(el('circle', { cx: X(q), cy: py, r, fill: col, stroke: 'var(--bg)', 'stroke-width': 1.5 }));
  // rótulo junto a una curva, dentro de su panel
  const rot = (i, q, v, t, col, dy = -8, anc = 'middle') => { const p = pan[i]; etiqueta(g, X(q), Math.max(p.y0 + 12, Math.min(p.y1 - 5, p.Y(v) + dy)), t, { 'text-anchor': anc, style: `fill:${col};font-weight:700` }); };

  // --- alturas
  const lo = Math.min(0, s.Hs), Hmax = Math.max(...[0, 0.25, 0.5].map((k) => s.hb(s.Qz * k)), hay ? s.H : s.Hs, s.pts.length && s.a === 1 && s.nb === 1 ? Math.max(...s.pts.map((p) => p.h || 0)) : 0);
  const Hm2 = Math.max(Hmax, ...otras.map((x) => Math.max(x.sol.hb(0), x.sol.hb(x.sol.Qz * 0.25))));
  panel(pan[0], lo * 1.1, Hm2 * (sel ? 1.18 : 1.12));
  const cambia = s.nb > 1 || s.a !== 1;
  if (cambia && !sel) { curva(0, s.h0, 0, xm, { stroke: 'var(--grey)', 'stroke-width': 1.6, 'stroke-dasharray': '5 4' }); const q = Math.min(s.Qz, xm) * (s.np > 1 ? 0.3 : 0.5); if (s.h0(q) > 0) rot(0, q, s.h0(q), s.a !== 1 ? (s.nb > 1 ? 'una, a n₁' : 'a n₁') : 'una sola', 'var(--grey)', 16); }
  if (sel && num(state.f.qmin) > 0) { // caudal mínimo pedido
    const x = X(num(state.f.qmin));
    g.append(el('line', { x1: x, x2: x, y1: pan[0].y0, y2: pan[0].y1, stroke: 'var(--grey)', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }));
    etiqueta(g, x - 5, pan[0].y1 - 8, 'Q mín.', { 'text-anchor': 'end', style: 'fill:var(--grey);font-weight:700' });
  }
  for (const x of otras) curva(0, x.sol.hb, 0, Math.min(xm, x.sol.Qz), { stroke: x.col, 'stroke-width': 1.5 });
  curva(0, s.hi, 0, xm, { stroke: 'var(--blue)' });
  curva(0, s.hb, 0, Math.min(xm, s.Qz), { stroke: col, ...(sel ? { 'stroke-width': 3.2 } : {}) });
  if (!cambia) for (const p of s.pts) if (isFinite(p.h) && p.q <= xm) g.append(el('circle', { cx: X(p.q), cy: pan[0].Y(p.h), r: 3.5, fill: 'var(--bg)', stroke: col, 'stroke-width': 1.6 }));
  if (sel) rotulos(); else { const q = xm * 0.13; rot(0, q, s.hb(q), 'Bomba', 'var(--red)', s.hb(q) > s.hi(q) ? -9 : 18); rot(0, q, s.hi(q), 'Instalación', 'var(--blue)', s.hb(q) > s.hi(q) ? 18 : -9); }

  // con varias bombas, cada nombre va donde no pise otro rótulo ni otra curva
  function rotulos() {
    const p = pan[0], todas = [{ n: state.cat[iv].n, sol: s, col }, ...otras], cajas = [];
    if (hay) cajas.push([X(s.Q) - 44, p.Y(s.H) - 50, X(s.Q) + 44, p.Y(s.H) + 10]);
    for (const x of otras) if (!x.sol.err) cajas.push([X(x.sol.Q) - 7, p.Y(x.sol.H) - 7, X(x.sol.Q) + 7, p.Y(x.sol.H) + 7]);
    const fns = [...todas.map((x) => x.sol.hb), s.hi];
    const poner = (n, fn, fin, c, propia) => {
      const w = n.length * 7 + 6; let mejor = null;
      for (let k = 0; k <= 30; k++) for (const dy of [-8, 17]) {
        const q = fin * (0.04 + 0.92 * k / 30), x = X(q), y = p.Y(fn(q)) + dy;
        if (x - w / 2 < mI + 2 || x + w / 2 > W - mD || y - 12 < p.y0 || y > p.y1 - 4) continue;
        const cj = [x - w / 2, y - 12, x + w / 2, y + 3];
        let mal = 0;
        for (const b of cajas) if (cj[0] < b[2] && cj[2] > b[0] && cj[1] < b[3] && cj[3] > b[1]) mal += 50;
        fns.forEach((h) => { for (let t = 0; t <= 6; t++) { const xx = cj[0] + w * t / 6, yy = p.Y(h((xx - mI) / (W - mI - mD) * xm)); if (yy > cj[1] && yy < cj[3]) mal += h === propia ? 1 : 5; } });
        if (!mejor || mal < mejor.mal) mejor = { mal, x, y, cj };
      }
      if (!mejor) return;
      cajas.push(mejor.cj);
      etiqueta(g, mejor.x, mejor.y, n, { 'text-anchor': 'middle', style: `fill:${c};font-weight:700` });
    };
    for (const x of todas) poner(x.n, x.sol.hb, Math.min(xm, x.sol.Qz), x.col, x.sol.hb);
    poner('Instalación', s.hi, xm, 'var(--blue)', s.hi);
    for (const x of otras) if (!x.sol.err) g.append(el('circle', { cx: X(x.sol.Q), cy: p.Y(x.sol.H), r: 4.5, fill: x.vale ? x.col : 'var(--bg)', stroke: x.vale ? 'var(--bg)' : x.col, 'stroke-width': x.vale ? 1.5 : 2 }));
  }

  // --- rendimiento
  let i = 1;
  if (hayEta) {
    const etas = [s, ...otras.map((x) => x.sol)].filter((x) => x.eta);
    const top = Math.max(10, ...etas.flatMap((x) => Array.from({ length: 50 }, (_, k) => x.eta(xm * k / 49))));
    panel(pan[1], 0, Math.min(110, top * 1.18));
    for (const x of otras) if (x.sol.eta) { curva(1, x.sol.eta, 0, xm, { stroke: x.col, 'stroke-width': 1.5 }); if (isFinite(x.sol.et)) g.append(el('circle', { cx: X(x.sol.Q), cy: pan[1].Y(x.sol.et), r: 3.5, fill: x.vale ? x.col : 'var(--bg)', stroke: x.col, 'stroke-width': 1.5 })); }
    if (s.eta) curva(1, s.eta, 0, xm, sel ? { stroke: col, 'stroke-width': 3.2 } : { stroke: 'var(--ink)' });
    if (s.eta && !cambia) for (const p of s.pts) if (isFinite(p.e) && p.q <= xm) g.append(el('circle', { cx: X(p.q), cy: pan[1].Y(p.e), r: 3, fill: 'var(--bg)', stroke: sel ? col : 'var(--ink)', 'stroke-width': 1.5 }));
    i = 2;
  }
  // --- NPSH
  const pn = pan[i], nm = Math.max(1, s.nd(0), hay && isFinite(s.NPr) ? s.NPr * 1.25 : 0, s.nr ? Math.min(s.nr(xm), 2.5 * Math.max(1, s.nd(0))) : 0);
  panel(pn, Math.min(0, hay ? s.NPd * 1.2 : 0), nm * 1.15);
  if (s.nr) { // zona de cavitación
    const q0 = isFinite(s.Qlim) ? s.Qlim : s.nd(0) <= s.nr(0) ? 0 : NaN;
    if (q0 < xm) {
      const r = el('rect', { x: X(q0), y: pn.y0, width: X(xm) - X(q0), height: pn.h, fill: 'var(--dome)' });
      g.insertBefore(r, g.firstChild);
      if (X(xm) - X(q0) > 62) texto(g, X(xm) - 6, pn.y1 - 8, 'Cavita', { 'text-anchor': 'end', style: 'fill:var(--red);font-weight:700' });
    }
    curva(i, s.nr, 0, xm, { stroke: 'var(--ora)' });
    if (!cambia) for (const p of s.pts) if (isFinite(p.n) && p.q <= xm) g.append(el('circle', { cx: X(p.q), cy: pn.Y(p.n), r: 3, fill: 'var(--bg)', stroke: 'var(--ora)', 'stroke-width': 1.5 }));
  }
  curva(i, s.nd, 0, xm, { stroke: 'var(--teal)' });
  { const q = xm * 0.16, a = s.nr ? s.nr(q) : -1e9, arriba = s.nd(q) >= a; rot(i, q, s.nd(q), 'Disponible', 'var(--teal)', arriba ? -8 : 17); if (s.nr) rot(i, q, a, 'Requerido', 'var(--ora)', arriba ? 17 : -8); }

  // --- caudales
  for (const v of tx) texto(g, X(v), H - 20, T2(v), { 'text-anchor': 'middle', style: gris });
  texto(g, W - mD, H - 4, `Q (${UQ()})`, { 'text-anchor': 'end', style: 'font-weight:700' });

  if (hay) {
    g.append(el('line', { x1: X(s.Q), x2: X(s.Q), y1: pan[0].Y(s.H), y2: pn.y1, stroke: 'var(--ink)', 'stroke-dasharray': '3 3' }));
    if (s.reg && isFinite(s.reg.hv) && s.reg.hv > 0) { // caudal deseado: lo que tiene que gastar la válvula
      const x = X(s.reg.q), ya = pan[0].Y(s.reg.hI), yb = pan[0].Y(s.reg.hB);
      g.append(el('line', { x1: x, x2: x, y1: ya, y2: yb, stroke: 'var(--ora)', 'stroke-width': 2.5 }));
      if (ya - yb > 24) etiqueta(g, x - 7, (ya + yb) / 2 + 4, `válvula ${F(s.reg.hv)} m`, { 'text-anchor': 'end', style: 'fill:var(--ora);font-weight:700' });
      punto(s.reg.q, ya, 'var(--ora)', 4); punto(s.reg.q, yb, 'var(--ora)', 4);
    }
    if (s.eta && isFinite(s.et)) { punto(s.Q, pan[1].Y(s.et), 'var(--ink)'); rot(1, s.Q, s.et, `${fmt(s.et, 1)} %`, 'var(--ink)', 18, X(s.Q) > W - 70 ? 'end' : 'middle'); }
    if (s.nr) punto(s.Q, pn.Y(s.NPr), 'var(--ora)');
    punto(s.Q, pn.Y(s.NPd), 'var(--teal)');
    punto(s.Q, pan[0].Y(s.H), col, 7);
    const xq = Math.max(mI + 40, Math.min(W - 48, X(s.Q))), yq = pan[0].Y(s.H);
    etiqueta(g, xq, yq - 34, `${F(s.Q)} ${UQ()}`, { 'text-anchor': 'middle', style: 'font-weight:700;font-size:13px' });
    etiqueta(g, xq, yq - 18, `${F(s.H)} m`, { 'text-anchor': 'middle', style: 'font-weight:700;font-size:13px' });
  }
  g.append(el('g', { id: 'hov' }));
  geo = { X, W, H, xm, mI, mD, pan, i, otras, col };
}

function dibujarEsquema() {
  const svg = $('sv-inst'); svg.innerHTML = '';
  const s = sol;
  if (!s || !s.hb) { svg.setAttribute('height', 0); svg.setAttribute('viewBox', '0 0 600 0'); return; }
  const W = Math.max(280, svg.clientWidth || 600), hay = !s.err;
  // cotas a escala libre: solo se respeta el orden
  const z = [...new Set([0, s.ha, s.hg])].sort((a, b) => b - a), sep = 88;
  const Yz = (v) => 58 + z.indexOf(v) * sep;
  const H = 58 + (z.length - 1) * sep + 92;
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const g = el('g', {}); svg.append(g);
  const y1 = Yz(0), y2 = Yz(s.hg), yb = Yz(s.ha), aw = Math.min(110, W * 0.24), x1 = 12, x2 = W - 12 - aw, xb = W * 0.44, hd = 48;
  const tinta = 'var(--ink)', agua = 'light-dark(#d6e6ff,#173056)';
  const dep = (x, y, n, p) => {
    g.append(el('rect', { x, y, width: aw, height: hd, fill: agua }));
    g.append(el('path', { d: `M${x},${y - 14} V${y + hd} H${x + aw} V${y - 14}`, fill: 'none', stroke: tinta, 'stroke-width': 2 }));
    g.append(el('line', { x1: x, x2: x + aw, y1: y, y2: y, stroke: 'var(--blue)', 'stroke-width': 1.5 }));
    if (p) { g.append(el('line', { x1: x, x2: x + aw, y1: y - 14, y2: y - 14, stroke: tinta, 'stroke-width': 2 })); }
    texto(g, x + (p ? aw / 2 : aw * 0.3), y - 20, p ? `${n} = ${F(p)} kPa` : 'Abierto', { 'text-anchor': 'middle', style: 'fill:var(--grey);font-size:11px' });
  };
  dep(x1, y1, 'p₁', s.p1); dep(x2, y2, 'p₂', s.p2);
  const tubo = (d) => { g.append(el('path', { d, fill: 'none', stroke: tinta, 'stroke-width': 6, 'stroke-linejoin': 'round' })); g.append(el('path', { d, fill: 'none', stroke: agua, 'stroke-width': 3, 'stroke-linejoin': 'round' })); };
  const xa = x1 + aw * 0.7, xi = x2 + aw * 0.35;
  tubo(yb > y1 + hd ? `M${xa},${y1 + hd} V${yb} H${xb}` : `M${xa},${y1 + 32} V${yb} H${xb}`);
  tubo(yb > y2 + hd ? `M${xb},${yb} H${xi} V${y2 + hd}` : `M${xb},${yb} H${xi} V${y2 + 24}`);
  g.append(el('circle', { cx: xb, cy: yb, r: 15, fill: 'var(--bg)', stroke: COL[iv], 'stroke-width': 3 }));
  g.append(el('path', { d: `M${xb - 7},${yb - 10} L${xb + 13},${yb} L${xb - 7},${yb + 10} Z`, fill: COL[iv] }));
  etiqueta(g, xb - 14, yb + 32, s.nb > 1 ? `${s.nb} en ${s.asoc === 'par' ? 'paralelo' : 'serie'}` : sel ? state.cat[iv].n : 'Bomba', { style: 'font-weight:700' });
  if (hay) etiqueta(g, xb - 14, yb + 48, `${F(s.Q)} ${UQ()}`, { style: 'fill:var(--red);font-weight:700' });
  // cotas
  const cota = (x, ya, yc, t, anc, yt) => {
    if (Math.abs(ya - yc) < 4) { return; }
    const m = (ya + yc) / 2;
    flecha(g, x, m, x, ya, 'var(--teal)'); flecha(g, x, m, x, yc, 'var(--teal)');
    etiqueta(g, x + (anc === 'end' ? -6 : 6), yt, t, { 'text-anchor': anc, style: 'fill:var(--teal);font-weight:700' });
  };
  const ref = (xa1, xb1, y) => g.append(el('line', { x1: xa1, x2: xb1, y1: y, y2: y, stroke: 'var(--grey)', 'stroke-dasharray': '4 3' }));
  const xha = x1 + aw + 14, xhg = x2 - 14;
  const v = (x) => String(+x.toFixed(3)).replace('.', ',').replace('-', '−');
  ref(x1 + aw, xhg + 8, y1); if (s.hg !== 0) ref(xhg - 8, x2, y2);
  cota(xha, y1, yb, `Ha = ${v(s.ha)} m`, 'start', s.ha > 0 ? y1 - 12 : (y1 + yb) / 2 + 4);
  cota(xhg, y1, y2, `Hg = ${v(s.hg)} m`, 'end', y2 + (y1 > y2 ? 26 : -20));
}

// ---------- lectura de las curvas ----------
const svC = $('sv-cur');
function leer(ev) {
  if (!geo || !sol || !sol.hb) return;
  const r = svC.getBoundingClientRect(), q = ((ev.clientX - r.left) * geo.W / r.width - geo.mI) / (geo.W - geo.mI - geo.mD) * geo.xm;
  const hov = $('hov'), l = $('lect'); if (!hov) return;
  hov.innerHTML = '';
  if (q < 0 || q > geo.xm) { l.hidden = true; return; }
  const s = sol, x = geo.X(q), pan = geo.pan, hB = s.hb(q);
  hov.append(el('line', { x1: x, x2: x, y1: pan[0].y0, y2: pan[pan.length - 1].y1, stroke: 'var(--grey)' }));
  const p = (i, v, col) => { const y = pan[i].Y(v); if (y >= pan[i].y0 - 1 && y <= pan[i].y1 + 1) hov.append(el('circle', { cx: x, cy: y, r: 4, fill: col })); };
  p(0, s.hi(q), 'var(--blue)'); if (hB >= 0) p(0, hB, geo.col);
  p(geo.i, s.nd(q), 'var(--teal)');
  let t = `<b>Q = ${F(q)} ${esc(UQ())}</b><br>${sel ? esc(state.cat[iv].n) : 'Bomba'}: ${hB >= 0 ? F(hB) + ' m' : '—'}<br>${geo.otras.map((x) => { const h = x.sol.hb(q); if (h >= 0) p(0, h, x.col); return `${esc(x.n)}: ${h >= 0 ? F(h) + ' m' : '—'}<br>`; }).join('')}Instalación: ${F(s.hi(q))} m`;
  if (s.eta) { const e = s.eta(q); if (e >= 0) { p(1, e, 'var(--ink)'); t += `<br>η = ${fmt(e, 1)} %`; } }
  t += `<br>NPSH disp.: ${F(s.nd(q))} m`;
  if (s.nr) { p(geo.i, s.nr(q), 'var(--ora)'); t += `<br>NPSH req.: ${F(s.nr(q))} m`; }
  l.innerHTML = t; l.hidden = false;
  const izq = x > geo.W / 2; l.style.left = izq ? '52px' : 'auto'; l.style.right = izq ? 'auto' : '18px';
}
const fuera = () => { $('lect').hidden = true; const h = $('hov'); if (h) h.innerHTML = ''; };
svC.addEventListener('pointermove', leer); svC.addEventListener('pointerdown', leer);
svC.addEventListener('pointerleave', fuera); svC.addEventListener('pointercancel', fuera);

// ---------- eventos ----------
const tocado = () => { state.ej = ''; nota(); };
document.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { state.f.modo = b.dataset.modo; tocado(); visibles(); calcular(); }));
for (const k of Object.keys(SEL)) if ($(k)) $(k).addEventListener('change', (ev) => { state.f[k] = ev.target.value; tocado(); visibles(); calcular(); });
for (const k of NUM) $(k).addEventListener('input', (ev) => { state.f[k] = ev.target.value; tocado(); calcular(); });
$('pts').addEventListener('input', (ev) => { const { i, j } = ev.target.dataset; if (i == null) return; state.pts[i][j] = ev.target.value; tocado(); calcular(); });
$('pts').addEventListener('click', (ev) => { const b = ev.target.closest('button[data-q]'); if (!b) return; state.pts.splice(+b.dataset.q, 1); if (!state.pts.length) state.pts.push(['', '', '', '']); tocado(); pintarPuntos(); calcular(); });
const limpiaNombre = (t) => t.replace(/[<>&"'`\\{}$%#_^~*]/g, '').slice(0, 20);
$('pest').addEventListener('click', (ev) => {
  const b = ev.target.closest('button'); if (!b) return;
  volcar();
  if (b.dataset.b != null) editar(+b.dataset.b);
  else {
    const usados = state.cat.map((x) => x.n); let k = 0; while (usados.includes(letra(k)) && k < MAXB - 1) k++;
    state.cat.push({ n: letra(k), f: soloBomba({ ...BASE, modo: state.f.modo, ajuste: state.f.ajuste }), pts: Array.from({ length: 4 }, () => ['', '', '', '']) });
    editar(state.cat.length - 1); tocado();
  }
  sincronizar(); calcular();
});
$('nom').addEventListener('input', (ev) => {
  const t = limpiaNombre(ev.target.value); if (t !== ev.target.value) ev.target.value = t;
  state.cat[state.act].n = t.trim() || letra(state.act); tocado(); pintarPestanas(); calcular();
});
$('nom').addEventListener('blur', () => { $('nom').value = state.cat[state.act].n; });
$('quitar').addEventListener('click', () => {
  if (state.cat.length < 2) return;
  state.cat.splice(state.act, 1); state.mira = null; editar(Math.min(state.act, state.cat.length - 1)); tocado(); sincronizar(); calcular();
});
const mirar = (tr) => { if (!tr) return; const i = +tr.dataset.v; state.mira = sel && i === sel.mejor ? null : i; calcular(); };
$('tab-el').addEventListener('click', (ev) => mirar(ev.target.closest('tr[data-v]')));
$('tab-el').addEventListener('keydown', (ev) => { if (ev.key !== 'Enter' && ev.key !== ' ') return; const tr = ev.target.closest('tr[data-v]'); if (!tr) return; ev.preventDefault(); const i = tr.dataset.v; mirar(tr); $('tab-el').querySelector(`tr[data-v="${i}"]`).focus(); });
$('mas').addEventListener('click', () => { if (state.pts.length >= 30) return; state.pts.push(['', '', '', '']); pintarPuntos(); guardar(); $('pts').tBodies[0].lastElementChild.querySelector('input').focus(); });
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; if (!EJ[n]) return; X.cambiar(() => { state = deEjemplo(n); sincronizar(); calcular(); }, true); ev.target.value = ''; });
$('copiar-tex').addEventListener('click', async (ev) => {
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});
let ancho = 0;
const ro = new ResizeObserver(() => { const w = svC.clientWidth; if (w !== ancho) { ancho = w; dibujar(); } });
ro.observe(svC);

// ---------- informe en PDF, enlace y copia de los datos ----------
const puntosOk = (P) => Array.isArray(P) && P.length > 0 && P.length <= 30 && P.every((p) => Array.isArray(p) && p.length === 4 && p.every((v) => typeof v === 'string'));
const valida = (d) => !!(d && d.f && typeof d.f === 'object' && !Array.isArray(d.f)
  && NUM.every((k) => d.f[k] === undefined || typeof d.f[k] === 'string')
  && Object.keys(SEL).every((k) => d.f[k] === undefined || SEL[k].includes(d.f[k]))
  && puntosOk(d.pts)
  && (d.cat === undefined || (Array.isArray(d.cat) && d.cat.length <= MAXB && d.cat.every((b) => b && typeof b.n === 'string' && b.f && typeof b.f === 'object' && puntosOk(b.pts)
    && DEBOMBA.every((k) => (SEL[k] ? SEL[k].includes(b.f[k]) : typeof b.f[k] === 'string')))))
  && (d.act === undefined || (Number.isInteger(d.act) && d.act >= 0 && d.act < Math.max(1, (d.cat || []).length)))
  && (d.mira == null || (Number.isInteger(d.mira) && d.mira >= 0)));
Informe.boton($('acciones'), () => {
  if (!vale()) return 'Corrige los datos antes de exportar.';
  const f = { ...state.f, ...state.cat[iv].f }, v = (k, d = '0') => esc((f[k] || d).replace('.', ',')), u = esc(UQ());
  const filas = [];
  if (sel) filas.push(['Se comparan', esc(state.cat.map((b) => b.n).join(', ')) + (num(f.qmin) > 0 ? ` · caudal mínimo ${v('qmin')} ${u}` : '')], ['Resultados de', esc(state.cat[iv].n) + (iv === sel.mejor ? ' (elegida)' : '')]);
  if (f.modo === 'ec') filas.push(['Bomba', `H = A + BQ + CQ²: A = ${v('A')} m, B = ${v('B')}, C = ${v('C')} (Q en ${u})`]);
  else filas.push(['Bomba', `Puntos (Q en ${u}; H en m): ` + sol.pts.map((p) => `(${T2(p.q)}; ${isFinite(p.h) ? T2(p.h) : '—'})`).join(', ')]);
  if (sol.nb > 1) filas.push(['Asociación', `${sol.nb} bombas iguales en ${sol.asoc === 'par' ? 'paralelo' : 'serie'}`]);
  if (sol.a !== 1) filas.push(['Velocidad', `curva a ${v('n1')} rpm, gira a ${v('n2')} rpm`]);
  filas.push(['Alturas', `H<sub>g</sub> = ${v('hg')} m · H<sub>a</sub> = ${v('ha')} m`]);
  if (sol.p1 || sol.p2) filas.push(['Presiones', `p<sub>1</sub> = ${v('p1')} kPa · p<sub>2</sub> = ${v('p2')} kPa (manométricas)`]);
  if (f.perd === 'k') filas.push(['Pérdidas', `K = ${v('K')} · K<sub>a</sub> = ${v('Ka')} (Q en ${u})`]);
  else {
    const t = (a) => `D = ${v('d' + a)} mm, L = ${v('l' + a)} m, Σk = ${v('k' + a)}` + (f.perd === 'f' ? `, f = ${v('f' + a)}` : '');
    filas.push(['Aspiración', t('a')], ['Impulsión', t('i')]);
    if (f.perd === 'cole') filas.push(['Rugosidad', `ε = ${v('eps')} mm`]);
  }
  filas.push(['Líquido', f.fluido === 'agua' ? `Agua a ${v('T')} °C` : `ρ = ${v('rho')} kg/m³ · p<sub>v</sub> = ${v('pv')} kPa`], ['Presión atmosférica', `${F(sol.patm)} kPa` + (f.pmodo === 'alt' ? ` (a ${v('alt')} m)` : '')]);
  return {
    titulo: 'Punto de funcionamiento y cavitación de una bomba', nombre: 'bomba', pie: 'la calculadora de bombas', filas,
    kpis: [$('kpis')], tablas: [...(sel ? [['Comparación de bombas', $('tab-el')]] : []), ['Resumen', $('tab')], [$('t-reg').textContent, $('tab-reg')]],
    figuras: [[svC, 'Curvas de la bomba y de la instalación', 600], [$('sv-inst'), 'Esquema de la instalación (sin escala)', 560]],
    pasos: [['Resolución paso a paso', $('pasos')]],
  };
});
const X = Extras.iniciar({ clave: 'bombas-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => start(d), huella: (d) => ({ f: d.f, pts: d.pts, cat: d.cat }) });

function start(d) {
  if (!valida(d)) { try { d = JSON.parse(localStorage.getItem('bombas-v1') || 'null'); } catch (e) { d = null; } if (!valida(d)) d = null; }
  if (d) { state = DEF(); for (const k of [...NUM, ...Object.keys(SEL)]) if (d.f[k] !== undefined) state.f[k] = d.f[k]; state.pts = d.pts.map((p) => [...p]); state.ej = EJ[d.ej] ? d.ej : '';
    state.act = d.act || 0; state.mira = d.mira ?? null;
    state.cat = (d.cat || []).map((b, i) => ({ n: limpiaNombre(b.n).trim() || letra(i), f: soloBomba(b.f), pts: b.pts.map((p) => [...p]) })); volcar(); }
  else state = deEjemplo('pozo');
  // un ejemplo guardado sin tocar no cuenta como datos propios
  if (state.ej && JSON.stringify(deEjemplo(state.ej)) === JSON.stringify(state)) X.marcarEjemplo();
  sincronizar(); calcular();
}
// fórmulas de las ayudas del formulario (comun/teoria.js pinta la guía, el glosario y la teoría)
if (window.katex) document.querySelectorAll('.calc [data-tex]').forEach((e) => { katex.render(e.dataset.tex, e, { throwOnError: false }); e.removeAttribute('data-tex'); });
window.claude?.hot?.snapshot?.(() => state);
function probarEjemplo() { const e = $('ej'); e.value = 'pozo'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
