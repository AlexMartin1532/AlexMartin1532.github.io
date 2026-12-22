{
const H = Hidraulica;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s === '' || s == null ? NaN : Number(String(s).trim().replace(',', '.')));
const { fmt } = H;
const NS = 'http://www.w3.org/2000/svg';
const coma = (x) => String(x).replace('.', ',');

const QU = { Ls: [1e-3, 'L/s'], m3h: [1 / 3600, 'm³/h'], m3s: [1, 'm³/s'], Lmin: [1e-3 / 60, 'L/min'], v: [1, 'm/s'] };
const DU = { mm: [1e-3, 'mm'], m: [1, 'm'], in: [0.0254, 'pulgadas'] };
const HU = { m: 1, Pa: 1, kPa: 1e3, bar: 1e5 };
const CAMPOS = ['fluido', 'temp', 'rho', 'visc', 'vu', 'Q', 'qu', 'hu', 'disp', 'D', 'du', 'L', 'serie', 'mat', 'eps', 'dz', 'met'];
const BASE = { fluido: 'agua', temp: '20', rho: '1000', visc: '1', vu: 'mu', Q: '10', qu: 'Ls', hu: 'm', disp: '10', D: '100', du: 'mm', L: '200', serie: 'acero', mat: 'acero', eps: '0,045', dz: '', met: 'colebrook' };
const A = (t, n = 1) => ({ t, n: String(n), k: coma(H.ACCESORIOS[t][1]) });
const EJ = {
  acero: { n: 'Pérdida: agua en tubo de acero', modo: 'h', f: {}, acc: [A('c90r', 2), A('vc')], nota: 'Agua a 20 °C por 200 m de tubo de acero de 100 mm, con dos codos roscados y una válvula de compuerta. Sale una pérdida de 3,48 m, casi toda del tubo recto.' },
  sube: { n: 'Pérdida: agua que sube 15 m en PVC', modo: 'h', f: { Q: '18', qu: 'm3h', D: '67,8', L: '80', mat: 'pvc', eps: '0,0015', dz: '15', temp: '15' }, acc: [A('c90lr', 4), A('vr'), A('vb')], nota: 'La diferencia de presión entre los extremos tiene que vencer el rozamiento y además los 15 m de altura, que son la parte mayor.' },
  aceite: { n: 'Pérdida: aceite en régimen laminar', modo: 'h', f: { fluido: 'aceite', Q: '3', D: '80', L: '40' }, acc: [], nota: 'El aceite es tan viscoso que Re no llega a 200. En régimen laminar f = 64/Re y la rugosidad no cuenta: el punto cae en la recta de la izquierda del diagrama.' },
  aire: { n: 'Pérdida: aire en un conducto', modo: 'h', f: { fluido: 'aire', Q: '0,35', qu: 'm3s', D: '300', L: '40', mat: 'galv', eps: '0,15' }, acc: [A('c90b', 3)], nota: 'Conducto de ventilación. La pérdida en metros es de columna de aire, por eso conviene mirar la caída de presión, de unas decenas de pascales.' },
  depositos: { n: 'Caudal: dos depósitos con 10 m de desnivel', modo: 'q', f: { D: '80,9', L: '300', disp: '10', mat: 'galv', eps: '0,15' }, acc: [A('ent'), A('c90r', 2), A('vg'), A('sal')], nota: 'Entre las superficies de dos depósitos abiertos, toda la diferencia de altura se gasta en pérdidas. Se cuentan la entrada (K = 0,5) y la salida (K = 1).' },
  manometros: { n: 'Caudal: dos manómetros y tubo que sube', modo: 'q', f: { D: '53,1', L: '60', hu: 'bar', disp: '1,2', dz: '4' }, acc: [A('vc')], nota: 'De los 1,2 bar que marcan los manómetros, unos 0,4 se van en subir 4 m. El resto es lo que puede gastar el rozamiento.' },
  dimensionar: { n: 'Diámetro: elegir tubo para 20 L/s', modo: 'd', f: { Q: '20', L: '500', disp: '8', mat: 'pvc', eps: '0,0015', serie: 'pvc' }, acc: [A('c90lb', 4), A('vc', 2)], nota: 'Se busca el diámetro con el que 20 L/s pierden 8 m en 500 m de tubo, y después el PVC comercial igual o mayor.' },
};

let state, sol = null, texSrc = '';
const DEF = () => ({ modo: 'h', f: { ...BASE }, acc: [], ej: '' });
const guardar = () => { try { localStorage.setItem('tuberias-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };
const deEjemplo = (n) => ({ modo: EJ[n].modo, f: { ...BASE, ...EJ[n].f }, acc: EJ[n].acc.map((a) => ({ ...a })), ej: n });

// ---------- formulario ----------
const opciones = (o) => Object.entries(o).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
$('ej').insertAdjacentHTML('beforeend', opciones(Object.fromEntries(Object.entries(EJ).map(([k, e]) => [k, e.n]))));
$('fluido').innerHTML = opciones(Object.fromEntries(Object.entries(H.FLUIDOS).map(([k, x]) => [k, x.n])));
$('mat').innerHTML = opciones(Object.fromEntries(Object.entries(H.MATERIALES).map(([k, x]) => [k, x[0]])));
$('serie').innerHTML = opciones(Object.fromEntries(Object.entries(H.TUBOS).map(([k, x]) => [k, x[0]])));
$('tubo').insertAdjacentHTML('beforeend', Object.entries(H.TUBOS).map(([k, [n, l]]) => `<optgroup label="${esc(n)}">${l.map((t, i) => `<option value="${k}-${i}">${esc(t[0])} · interior ${coma(H.interior(t))} mm</option>`).join('')}</optgroup>`).join(''));

function sincronizar() {
  const f = state.f, m = state.modo, x = H.FLUIDOS[f.fluido];
  document.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === m)));
  if (f.qu === 'v' && m !== 'h') f.qu = 'Ls';
  $('qu').querySelector('[value=v]').disabled = m !== 'h';
  for (const k of CAMPOS) { const e = $(k); if (document.activeElement !== e || e.tagName === 'SELECT') e.value = f[k]; }
  $('c-temp').hidden = !x.t; $('c-otro').hidden = f.fluido !== 'otro';
  $('c-Q').hidden = m === 'q'; $('c-disp').hidden = m === 'h'; $('c-D').hidden = $('c-du').hidden = $('c-tubo').hidden = m === 'd'; $('c-serie').hidden = m !== 'd';
  $('c-Q').querySelector('label').textContent = f.qu === 'v' ? 'Velocidad V' : 'Caudal Q';
  $('l-qu').textContent = m === 'q' ? 'Dar el caudal en' : 'Unidad';
  $('l-disp').textContent = f.hu === 'm' ? 'hL (m)' : `p₁ − p₂ (${f.hu})`;
  $('nota-ej').textContent = EJ[state.ej] ? EJ[state.ej].nota : '';
  pintarAcc();
}
function pintarAcc() {
  const ops = opciones(Object.fromEntries(Object.entries(H.ACCESORIOS).map(([k, x]) => [k, x[0]])));
  $('acc').innerHTML = state.acc.length ? state.acc.map((a, i) => `<div data-i="${i}"><div>${i ? '' : `<label for="a-t${i}">Accesorio</label>`}<select id="a-t${i}" data-c="t" aria-label="Accesorio ${i + 1}">${ops}</select></div><div>${i ? '' : `<label for="a-n${i}">N.º</label>`}<input id="a-n${i}" data-c="n" type="text" inputmode="numeric" aria-label="Número de accesorios ${i + 1}" value="${esc(a.n)}"></div><div>${i ? '' : `<label for="a-k${i}">K</label>`}<input id="a-k${i}" data-c="k" type="text" inputmode="decimal" aria-label="Coeficiente K ${i + 1}" value="${esc(a.k)}"></div><button type="button" data-quitar aria-label="Quitar accesorio ${i + 1}">×</button></div>`).join('') : '<p class="hint" style="margin:0">Sin accesorios: solo cuenta el tubo recto.</p>';
  $('acc').querySelectorAll('select').forEach((s, i) => (s.value = state.acc[i].t));
}
const vacia = (s) => (s === '' ? 0 : num(s));
function calcular() {
  const f = state.f, x = H.FLUIDOS[f.fluido], c = { modo: state.modo, metodo: f.met, serie: f.serie, L: num(f.L), eps: num(f.eps) / 1000, dz: vacia(f.dz) };
  let err = '';
  if (x.t) {
    const t = num(f.temp);
    if (!(t >= x.t[0] && t <= x.t[1])) err = `La temperatura debe estar entre ${x.t[0]} y ${x.t[1]} °C.`; else Object.assign(c, x.f(t));
  } else if (x.rho) Object.assign(c, { rho: x.rho, mu: x.mu });
  else { c.rho = num(f.rho); c.mu = f.vu === 'mu' ? num(f.visc) / 1000 : num(f.visc) * 1e-6 * c.rho; }
  if (c.modo !== 'd') c.D = num(f.D) * DU[f.du][0];
  if (c.modo !== 'q') { if (f.qu === 'v') c.V = num(f.Q); else c.Q = num(f.Q) * QU[f.qu][0]; }
  if (c.modo !== 'h') { if (f.hu === 'm') c.hDato = num(f.disp); else c.dpDato = num(f.disp) * HU[f.hu]; }
  c.acc = state.acc.map((a) => ({ n: num(a.n), k: num(a.k), nom: H.ACCESORIOS[a.t][0] }));
  $('props').textContent = !err && f.fluido !== 'otro' ? `ρ = ${fmt(c.rho)} kg/m³ · μ = ${fmt(c.mu * 1000)} mPa·s · ν = ${fmt(c.mu / c.rho * 1e6)} mm²/s` : '';
  sol = err ? { err } : H.resolver(c);
  if (c.modo === 'h' && f.qu === 'v' && !(c.V > 0) && !err) sol = { err: 'La velocidad debe ser un número mayor que cero.' };
  $('error').hidden = !sol.err; $('error').textContent = sol.err || '';
  if (sol.err) sol = null;
  guardar(); pintar();
}

// ---------- resultados ----------
const REG = { lam: 'laminar', tra: 'transición', tur: 'turbulento' };
const qUni = () => QU[state.f.qu === 'v' ? 'Ls' : state.f.qu];
const pasaQ = (q) => fmt(q / qUni()[0]);
const conU = (s) => { const i = s.lastIndexOf(' '); return s.slice(0, i) + `<i> ${s.slice(i + 1)}</i>`; };
function pintar() {
  if (!sol) { for (const k of ['kpis', 'avisos', 'tab', 'tabf', 'pasos']) $(k).innerHTML = ''; texSrc = ''; $('tex-src').value = ''; dibujarTodo(); return; }
  const s = sol, k = (v, t, u) => `<div class="kpi"><b>${v}${u ? `<i> ${u}</i>` : ''}</b><small>${t}</small></div>`, [w, wu] = H.pot(s.P);
  const kh = k(fmt(s.h), 'Pérdida de carga h<sub>L</sub>', 'm'), kq = k(pasaQ(s.Q), 'Caudal Q', qUni()[1]), kd = k(fmt(s.D * 1000), 'Diámetro interior necesario', 'mm');
  $('kpis').innerHTML = (s.modo === 'h' ? kh : s.modo === 'q' ? kq : kd + (s.com ? k(esc(s.com.n), `Tubo comercial (interior ${fmt(s.com.di)} mm)`) : ''))
    + k(conU(H.presion(s.dpL)), 'Δp por rozamiento') + (s.c.dz ? k(conU(H.presion(s.dp)), 'p<sub>1</sub> − p<sub>2</sub>, con el desnivel') : '')
    + k(fmt(s.V), 'Velocidad V', 'm/s') + k(fmt(s.Re), `Reynolds, ${REG[s.reg]}`) + k(fmt(s.f), 'Factor de fricción f') + (s.modo === 'h' ? '' : kh) + k(fmt(w, 3), 'Potencia perdida', wu);
  $('avisos').innerHTML = s.avisos.map((a) => `<p>${esc(a)}</p>`).join('');
  const fila = (n, K, h, cl = '') => `<tr class="${cl}"><td>${esc(n)}</td><td>${K}</td><td>${fmt(h, 3)}</td><td>${H.presion(s.c.rho * H.G * h)}</td><td>${fmt(100 * h / s.h, h / s.h < 0.1 ? 2 : 3)} %</td></tr>`;
  $('tab').innerHTML = '<thead><tr><th>Tramo</th><th>K</th><th>h (m)</th><th>Δp</th><th>Parte</th></tr></thead><tbody>'
    + fila(`Tubo recto, ${fmt(s.c.L)} m (K = f·L/D)`, fmt(s.f * s.c.L / s.D, 3), s.hf)
    + s.c.acc.map((a) => fila((a.n > 1 ? a.n + ' × ' : '') + a.nom, fmt(a.n * a.k, 3), a.n * a.k * s.hv)).join('') + fila('Total', fmt(s.f * s.c.L / s.D + s.K, 3), s.h, 'tot') + '</tbody>';
  const ref = s.comp[0][1];
  $('tabf').innerHTML = '<thead><tr><th>Fórmula</th><th>f</th><th>Diferencia</th></tr></thead><tbody>' + s.comp.map(([n, f], i) => `<tr><td>${esc(n)}</td><td>${fmt(f)}</td><td>${i ? (f >= ref ? '+' : '−') + fmt(Math.abs(100 * (f / ref - 1)), 2) + ' %' : '—'}</td></tr>`).join('') + '</tbody>';
  const K = window.katex, inline = (t) => t.split('$').map((g, i) => (i % 2 && K ? K.renderToString(g, { throwOnError: false }) : esc(g))).join('');
  $('pasos').innerHTML = s.pasos.map((p) => `<h4>${esc(p.t)}</h4>` + p.b.map((b) => (b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false }) : esc(b.eq)}</div>`)).join('')).join('');
  texSrc = H.latex(s, 'Pérdidas de carga en tuberías'); $('tex-src').value = texSrc;
  dibujarTodo();
}

// ---------- SVG ----------
function el(tag, at, txt) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; }
const linea = (g, x1, y1, x2, y2, at) => g.append(el('line', { x1, y1, x2, y2, ...at }));
const rotulo = (g, x, y, s, st = '', at = {}) => g.append(el('text', { x, y, 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4, 'stroke-linejoin': 'round', style: st, ...at }, s));
const camino = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
let gM = null, gC = null; // geometría de cada dibujo, para leer el puntero
function dibujarTodo() { dibujarMoody(); dibujarCurva(); }
const RUG = [0.05, 0.03, 0.02, 0.01, 0.005, 0.002, 0.001, 5e-4, 2e-4, 1e-4, 5e-5, 1e-5, 1e-6];

function dibujarMoody() {
  const svg = $('sv-moody'); svg.innerHTML = ''; gM = null; $('lect').hidden = true;
  if (!sol) { svg.setAttribute('height', 0); return; }
  const s = sol, W = Math.max(280, svg.clientWidth || 700), Ht = Math.round(Math.max(330, Math.min(540, W * 0.68))), chico = W < 520;
  svg.setAttribute('height', Ht); svg.setAttribute('viewBox', `0 0 ${W} ${Ht}`);
  const l = 46, r = W - (chico ? 52 : 66), t = 14, b = Ht - 42;
  const R0 = 10 ** Math.min(Math.log10(600), Math.floor(Math.log10(s.Re))), R1 = 10 ** Math.max(8, Math.ceil(Math.log10(s.Re) + 0.05));
  const f1 = Math.max(0.1, 1.7 * s.f, s.rr > 0.05 ? 1.2 * H.friccion(4000, s.rr) : 0), f0 = Math.min(0.0055, 0.9 * s.f);
  const lx = Math.log(R1 / R0), ly = Math.log(f1 / f0);
  const X = (Re) => l + (r - l) * Math.log(Re / R0) / lx, Y = (f) => b - (b - t) * Math.log(f / f0) / ly;
  gM = { X, Y, l, r, t, b, W, H: Ht, Re: (x) => R0 * Math.exp((x - l) / (r - l) * lx), f: (y) => f0 * Math.exp((b - y) / (b - t) * ly) };
  const id = 'rec-moody', defs = el('defs', {}), cp = el('clipPath', { id }); cp.append(el('rect', { x: l, y: t, width: r - l, height: b - t })); defs.append(cp); svg.append(defs);
  const g = el('g', {}), z = el('g', { 'clip-path': `url(#${id})` }); svg.append(g);
  // zona de transición
  if (X(4000) > l) g.append(el('rect', { x: Math.max(l, X(2300)), y: t, width: X(4000) - Math.max(l, X(2300)), height: b - t, fill: 'var(--soft)' }));
  // rejilla logarítmica
  for (let d = Math.floor(Math.log10(R0)); d <= Math.log10(R1) + 1e-9; d++) for (let m = 1; m < 10; m++) {
    const v = m * 10 ** d; if (v < R0 * 0.999 || v > R1 * 1.001) continue;
    linea(g, X(v), t, X(v), b, { stroke: 'var(--line)', 'stroke-width': m === 1 ? 1.4 : 0.5 });
    if (m === 1) g.append(el('text', { x: X(v), y: b + 16, 'text-anchor': 'middle', style: 'fill:var(--grey);font-size:11px' }, '10' + String(d).replace(/[-\d]/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c] || '⁻')));
  }
  let yAnt = 1e9;
  for (let d = Math.floor(Math.log10(f0)); d <= Math.log10(f1) + 1e-9; d++) for (let m = 1; m < 10; m++) {
    const v = m * 10 ** d; if (v < f0 * 0.999 || v > f1 * 1.001) continue;
    linea(g, l, Y(v), r, Y(v), { stroke: 'var(--line)', 'stroke-width': m === 1 ? 1.4 : 0.5 });
    if ([1, 2, 3, 4, 5, 6, 8].includes(m) && yAnt - Y(v) > 13) { yAnt = Y(v); g.append(el('text', { x: l - 5, y: Y(v) + 4, 'text-anchor': 'end', style: 'fill:var(--grey);font-size:11px' }, coma(+v.toPrecision(2)))); }
  }
  g.append(z);
  const curva = (rr, a = 4000) => { const p = []; for (let i = 0; i <= 120; i++) { const Re = a * (R1 / a) ** (i / 120); p.push([X(Re), Y(H.colebrook(Re, rr))]); } return camino(p); };
  // frontera de turbulencia completamente desarrollada: Re·√f·(ε/D) = 200
  const fr = []; for (let i = 0; i <= 60; i++) { const rr = 0.06 * (2e-6 / 0.06) ** (i / 60), f = H.rugoso(rr); fr.push([X(200 / (rr * Math.sqrt(f))), Y(f)]); }
  z.append(el('path', { d: camino(fr), fill: 'none', stroke: 'var(--grey)', 'stroke-width': 1.2, 'stroke-dasharray': '6 5' }));
  // curvas de ε/D, con su valor a la derecha
  let yL = Y(H.colebrook(R1, 0)); const yMia = s.reg === 'lam' ? -99 : Y(H.colebrook(R1, s.rr));
  z.append(el('path', { d: curva(0), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.2 }));
  if (Math.abs(yL - yMia) > 12) g.append(el('text', { x: r + 5, y: yL + 4, style: 'font-size:11px' }, 'liso'));
  for (const rr of [...RUG].reverse()) {
    const y = Y(H.colebrook(R1, rr));
    z.append(el('path', { d: curva(rr), fill: 'none', stroke: 'var(--grey)', 'stroke-width': 0.9 }));
    if (y > t && yL - y > 12 && Math.abs(y - yMia) > 12) { yL = y; g.append(el('text', { x: r + 5, y: y + 4, style: 'fill:var(--grey);font-size:11px' }, fmt(rr))); }
  }
  // recta laminar, a trazos dentro de la transición
  z.append(el('path', { d: camino([[X(R0), Y(64 / R0)], [X(2300), Y(64 / 2300)]]), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.8 }));
  z.append(el('path', { d: camino([[X(2300), Y(64 / 2300)], [X(4000), Y(64 / 4000)]]), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }));
  // tu tubería
  const px = X(s.Re), py = Y(s.f);
  if (s.reg !== 'lam') {
    z.append(el('path', { d: curva(s.rr, 2300), fill: 'none', stroke: 'var(--red)', 'stroke-width': 2.4 }));
    if (yMia > t) g.append(el('text', { x: r + 5, y: yMia + 4, style: 'fill:var(--red);font-weight:700;font-size:11px' }, s.rr > 0 ? fmt(s.rr, 2) : 'liso'));
  }
  linea(g, px, py, px, b, { stroke: 'var(--red)', 'stroke-dasharray': '4 3' }); linea(g, l, py, px, py, { stroke: 'var(--red)', 'stroke-dasharray': '4 3' });
  g.append(el('rect', { x: l, y: t, width: r - l, height: b - t, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.2 }));
  // nombres de zonas y ejes
  const st = 'fill:var(--grey);font-size:12px';
  if (X(2300) - l > 70) rotulo(g, Math.max(l + 6, X(2300) - 8), b - 10, 'Laminar', st, { 'text-anchor': X(2300) - l > 70 ? 'end' : 'start' });
  if (!chico) rotulo(g, X(3030), b - 10, 'Transición', st, { transform: `rotate(-90 ${X(3030)} ${b - 10})`, dy: 4 });
  if (!chico) rotulo(g, X(R1) - 12, Y(0.085) + 4, 'Turbulento rugoso: f ya no depende de Re', st, { 'text-anchor': 'end' });
  g.append(el('text', { x: (l + r) / 2, y: Ht - 6, 'text-anchor': 'middle', style: 'font-weight:700' }, 'Número de Reynolds, Re'));
  g.append(el('text', { x: 11, y: (t + b) / 2, 'text-anchor': 'middle', transform: `rotate(-90 11 ${(t + b) / 2})`, style: 'font-weight:700' }, 'Factor de fricción, f'));
  g.append(el('text', { x: W - 6, y: (t + b) / 2, 'text-anchor': 'middle', transform: `rotate(90 ${W - 6} ${(t + b) / 2})`, dy: 2, style: 'font-weight:700' }, 'Rugosidad relativa, ε/D'));
  g.append(el('circle', { cx: px, cy: py, r: 6, fill: 'var(--red)', stroke: 'var(--bg)', 'stroke-width': 2 }));
  const izq = px > (l + r) / 2;
  rotulo(g, px + (izq ? -10 : 10), py - 12, `${chico ? '' : `Re = ${fmt(s.Re)}; `}f = ${fmt(s.f)}`, 'fill:var(--red);font-weight:700;font-size:13px', { 'text-anchor': izq ? 'end' : 'start' });
  svg.append(el('g', { class: 'hov', 'data-no-informe': '' }));
}

function ticks(hi, n) {
  const raw = hi / n, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => hi / v <= n) || 10 * p, o = [];
  for (let i = 0; i * st <= hi * 1.0001; i++) o.push(i * st); return o;
}
function dibujarCurva() {
  const svg = $('sv-curva'); svg.innerHTML = ''; gC = null; $('lect2').hidden = true;
  if (!sol) { svg.setAttribute('height', 0); return; }
  const s = sol, W = Math.max(280, svg.clientWidth || 700), Ht = Math.round(Math.max(240, Math.min(340, W * 0.45)));
  svg.setAttribute('height', Ht); svg.setAttribute('viewBox', `0 0 ${W} ${Ht}`);
  const l = 56, r = W - 14, t = 16, b = Ht - 40, [ku, un] = qUni(), qm = s.Q * 1.6 / ku, E = (q) => H.estado(s.c, Math.max(q, qm * 1e-6) * ku, s.D), hm = E(qm).h * 1.04;
  const X = (q) => l + (r - l) * q / qm, Y = (h) => b - (b - t) * h / hm, g = el('g', {}); svg.append(g);
  gC = { X, Y, l, r, qm, E, un, W };
  for (const v of ticks(qm, Math.max(3, Math.floor((r - l) / 80)))) { linea(g, X(v), t, X(v), b, { stroke: 'var(--line)' }); g.append(el('text', { x: X(v), y: b + 16, 'text-anchor': 'middle', style: 'fill:var(--grey);font-size:11px' }, fmt(v))); }
  for (const v of ticks(hm, 5)) { linea(g, l, Y(v), r, Y(v), { stroke: 'var(--line)' }); g.append(el('text', { x: l - 5, y: Y(v) + 4, 'text-anchor': 'end', style: 'fill:var(--grey);font-size:11px' }, fmt(v))); }
  linea(g, l, b, r, b, { stroke: 'var(--ink)' }); linea(g, l, t, l, b, { stroke: 'var(--ink)' });
  const pts = Array.from({ length: 161 }, (_, i) => { const q = qm * i / 160; return [q, E(q)]; });
  g.append(el('path', { d: camino(pts.map(([q, e]) => [X(q), Y(e.hs)])), fill: 'none', stroke: 'var(--blue)', 'stroke-width': 2 }));
  g.append(el('path', { d: camino(pts.map(([q, e]) => [X(q), Y(e.h)])), fill: 'none', stroke: 'var(--red)', 'stroke-width': 2.4 }));
  const q = s.Q / ku, x = X(q), y = Y(s.h);
  linea(g, x, y, x, b, { stroke: 'var(--red)', 'stroke-dasharray': '4 3' }); linea(g, l, y, x, y, { stroke: 'var(--red)', 'stroke-dasharray': '4 3' });
  g.append(el('circle', { cx: x, cy: y, r: 6, fill: 'var(--red)', stroke: 'var(--bg)', 'stroke-width': 2 }));
  rotulo(g, x - 10, y - 10, `${fmt(q)} ${un}; ${fmt(s.h)} m`, 'fill:var(--red);font-weight:700;font-size:13px', { 'text-anchor': 'end' });
  g.append(el('text', { x: (l + r) / 2, y: Ht - 6, 'text-anchor': 'middle', style: 'font-weight:700' }, `Caudal Q (${un})`));
  g.append(el('text', { x: 12, y: (t + b) / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${(t + b) / 2})`, style: 'font-weight:700' }, 'h (m)'));
  svg.append(el('g', { class: 'hov', 'data-no-informe': '' }));
}

// ---------- lectura con el puntero ----------
function lector(svg, lect, fn) {
  const quitar = () => { lect.hidden = true; const h = svg.querySelector('.hov'); if (h) h.innerHTML = ''; };
  const leer = (ev) => { const r = svg.getBoundingClientRect(), h = svg.querySelector('.hov'); if (!h) return; h.innerHTML = ''; const t = fn((ev.clientX - r.left), (ev.clientY - r.top), h); if (t) { lect.innerHTML = t; lect.hidden = false; } else quitar(); };
  svg.addEventListener('pointermove', leer); svg.addEventListener('pointerdown', leer); svg.addEventListener('pointerleave', (ev) => { if (ev.pointerType !== 'touch') quitar(); });
  document.addEventListener('pointerdown', (ev) => { if (!svg.contains(ev.target)) quitar(); });
}
lector($('sv-moody'), $('lect'), (x, y, h) => {
  const g = gM; if (!g || x < g.l || x > g.r || y < g.t || y > g.b) return '';
  const Re = g.Re(x), f = g.f(y), rr = H.rugDe(Re, f), mia = H.friccion(Re, sol.rr);
  linea(h, x, g.t, x, g.b, { stroke: 'var(--ora)', 'stroke-dasharray': '3 3' }); linea(h, g.l, y, g.r, y, { stroke: 'var(--ora)', 'stroke-dasharray': '3 3' });
  h.append(el('circle', { cx: x, cy: g.Y(mia), r: 5, fill: 'var(--ora)', stroke: 'var(--bg)', 'stroke-width': 2 }));
  $('lect').style.cssText = x > g.W / 2 ? 'right:auto;left:54px' : `right:${g.W - g.r + 8}px`;
  return `<b>Re = ${fmt(Re, 3)}</b><br>f en el cursor: ${fmt(f, 3)}<br>${Re < 2300 ? 'Laminar: f = 64/Re' : `ε/D en el cursor: ${rr > 0 ? fmt(rr, 2) : 'bajo la curva lisa'}`}<br><span style="color:var(--ora)">●</span> Tu tubería: f = ${fmt(mia, 3)}`;
});
lector($('sv-curva'), $('lect2'), (x, y, h) => {
  const g = gC; if (!g || x < g.l || x > g.r) return '';
  const q = (x - g.l) / (g.r - g.l) * g.qm, e = g.E(q);
  for (const [v, c] of [[e.hs, 'var(--blue)'], [e.h, 'var(--red)']]) h.append(el('circle', { cx: x, cy: g.Y(v), r: 5, fill: c, stroke: 'var(--bg)', 'stroke-width': 2 }));
  return `<b>Q = ${fmt(q, 3)} ${esc(g.un)}</b><br>h<sub>L</sub> = ${fmt(e.h, 3)} m<br>h<sub>s</sub> = ${fmt(e.hs, 3)} m<br>V = ${fmt(e.V, 3)} m/s`;
});

// ---------- eventos ----------
document.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { if (state.modo === b.dataset.modo) return; state.modo = b.dataset.modo; state.ej = ''; sincronizar(); calcular(); }));
for (const k of CAMPOS) {
  const e = $(k);
  e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', () => {
    state.f[k] = e.value; state.ej = '';
    if (k === 'mat' && H.MATERIALES[e.value][1] !== null) state.f.eps = coma(H.MATERIALES[e.value][1]);
    if (k === 'eps') { const m = Object.entries(H.MATERIALES).find(([, x]) => x[1] === num(e.value)); if (!m || H.MATERIALES[state.f.mat][1] !== num(e.value)) state.f.mat = m ? m[0] : 'otro'; $('mat').value = state.f.mat; }
    if (e.tagName === 'SELECT') sincronizar(); else $('nota-ej').textContent = '';
    calcular();
  });
}
$('tubo').addEventListener('change', (ev) => {
  const [k, i] = ev.target.value.split('-'); if (!i) return;
  Object.assign(state.f, { D: coma(H.interior(H.TUBOS[k][1][+i])), du: 'mm', mat: k, eps: coma(H.MATERIALES[k][1]) }); state.ej = ''; ev.target.value = '';
  sincronizar(); calcular();
});
$('acc').addEventListener('input', (ev) => {
  const c = ev.target.dataset.c, i = +ev.target.closest('[data-i]').dataset.i, a = state.acc[i];
  a[c] = ev.target.value; state.ej = ''; $('nota-ej').textContent = '';
  if (c === 't' && H.ACCESORIOS[a.t][1] !== null) { a.k = coma(H.ACCESORIOS[a.t][1]); $('a-k' + i).value = a.k; }
  calcular();
});
$('acc').addEventListener('click', (ev) => { if (!ev.target.closest('[data-quitar]')) return; state.acc.splice(+ev.target.closest('[data-i]').dataset.i, 1); state.ej = ''; sincronizar(); calcular(); $('mas').focus({ preventScroll: true }); });
$('mas').addEventListener('click', () => { if (state.acc.length >= 30) return; state.acc.push(A('c90r')); state.ej = ''; sincronizar(); calcular(); $('a-t' + (state.acc.length - 1)).focus(); });
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; if (!n) return; X.cambiar(() => { state = deEjemplo(n); sincronizar(); calcular(); }, true); ev.target.value = ''; });
$('copiar-tex').addEventListener('click', async (ev) => {
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});
let ancho = 0;
const ro = new ResizeObserver(() => { const w = $('sv-moody').clientWidth; if (w !== ancho) { ancho = w; dibujarTodo(); } });
ro.observe($('sv-moody'));

// ---------- informe en PDF, enlace y copia de los datos ----------
const de = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const LISTAS = { fluido: H.FLUIDOS, mat: H.MATERIALES, serie: H.TUBOS, met: H.METODOS, qu: QU, du: DU, hu: HU, vu: { mu: 1, nu: 1 } };
const valida = (d) => !!(d && d.f && typeof d.f === 'object' && ['h', 'q', 'd'].includes(d.modo) && CAMPOS.every((k) => d.f[k] === undefined || (typeof d.f[k] === 'string' && (!LISTAS[k] || de(LISTAS[k], d.f[k]))))
  && Array.isArray(d.acc) && d.acc.length <= 30 && d.acc.every((a) => a && de(H.ACCESORIOS, a.t) && typeof a.n === 'string' && typeof a.k === 'string'));
Informe.boton($('acciones'), () => {
  if (!sol) return 'Corrige los datos antes de exportar.';
  const f = state.f, s = sol, m = s.modo, v = (k) => esc(coma(f[k]));
  const filas = [['Se calcula', { h: 'La pérdida de carga', q: 'El caudal', d: 'El diámetro' }[m]],
    ['Fluido', `${esc(H.FLUIDOS[f.fluido].n)}${H.FLUIDOS[f.fluido].t ? ` a ${v('temp')} °C` : ''}: ρ = ${fmt(s.c.rho)} kg/m³, μ = ${fmt(s.c.mu * 1000)} mPa·s`],
    ['Tubería', `L = ${v('L')} m${m === 'd' ? '' : `, D = ${v('D')} ${DU[f.du][1]}`}, ε = ${v('eps')} mm (${esc(H.MATERIALES[f.mat][0])})`]];
  if (m !== 'q') filas.push(f.qu === 'v' ? ['Velocidad', `V = ${v('Q')} m/s`] : ['Caudal', `Q = ${v('Q')} ${QU[f.qu][1]}`]);
  if (m !== 'h') filas.push(['Disponible', f.hu === 'm' ? `h<sub>L</sub> = ${v('disp')} m` : `p<sub>1</sub> − p<sub>2</sub> = ${v('disp')} ${f.hu}`]);
  if (s.c.dz) filas.push(['Desnivel', `z<sub>2</sub> − z<sub>1</sub> = ${v('dz')} m`]);
  if (s.c.acc.length) filas.push(['Accesorios', `<span style="white-space:normal">${s.c.acc.map((a) => `${a.n} × ${esc(a.nom)} (K = ${fmt(a.k)})`).join('; ')}</span>`]);
  return {
    titulo: 'Pérdidas de carga en tuberías', nombre: 'perdidas-de-carga', pie: 'la calculadora de pérdidas de carga', filas, kpis: [$('kpis')],
    tablas: [['Reparto de la pérdida', $('tab')], ['Factor de fricción según cada fórmula', $('tabf')]],
    figuras: [[$('sv-moody'), 'Diagrama de Moody', 680], [$('sv-curva'), 'Curva de la instalación (rojo: total; azul: accesorios)', 620]], tituloFiguras: 'Diagramas',
    pasos: [['Resolución paso a paso', $('pasos')]],
  };
});
const X = Extras.iniciar({ clave: 'tuberias-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => start(d), huella: (d) => ({ modo: d.modo, f: d.f, acc: d.acc }) });

function start(d) {
  if (!valida(d)) { try { d = JSON.parse(localStorage.getItem('tuberias-v1') || 'null'); } catch (e) { d = null; } }
  state = valida(d) ? { ...DEF(), modo: d.modo, f: { ...BASE, ...d.f }, acc: d.acc.map(({ t, n, k }) => ({ t, n, k })), ej: typeof d.ej === 'string' && de(EJ, d.ej) ? d.ej : '' } : deEjemplo('acero');
  // un ejemplo guardado sin tocar no cuenta como datos propios
  if (state.ej && JSON.stringify(state) === JSON.stringify(deEjemplo(state.ej))) X.marcarEjemplo(); else state.ej = '';
  sincronizar(); calcular();
}
window.claude?.hot?.snapshot?.(() => state);
function probarEjemplo() { const e = $('ej'); e.value = 'acero'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('main').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
