{
const R = Rankine, W = IF97, C0 = 273.15;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s === '' || s == null ? NaN : Number(String(s).trim().replace(',', '.')));
const { fmt, fsig, KP } = R;
const limpio = (x) => String(parseFloat(x.toPrecision(5))).replace('.', ',');

const CAMPOS = ['up', 'tu', 'pcal', 'ent', 'Tcal', 'mcon', 'vcon', 'etat', 'etab', 'conv', 'pr', 'Tr', 'mpot', 'vpot', 'dTw'];
const OPC = { up: ['MPa', 'bar', 'kPa'], tu: ['C', 'K'], ent: ['T', 'sat'], mcon: ['p', 'T'], conv: ['ent', 'tramo'], mpot: ['m', 'W'] };
const BASE = { up: 'MPa', tu: 'C', pcal: '15', ent: 'T', Tcal: '600', mcon: 'p', vcon: '0,01', etat: '100', etab: '100', conv: 'ent', pr: '4', Tr: '600', mpot: 'm', vpot: '', dTw: '' };
const LINEAS = ['p', 'x', 'h', 'v']; // isóbaras, título, isoentálpicas e isócoras
const ab = (p) => ({ p, t: 'ab', d: '0' });
const EJ = {
  regen: { ciclo: 'regen', f: {}, cal: [ab('1,2')], nota: 'Regeneración con un calentador abierto: caldera a 15 MPa y 600 °C, condensador a 10 kPa y extracción a 1,2 MPa. Se extrae el 22,7 % del vapor y η sube del 43,0 % al 46,3 %.' },
  simple: { ciclo: 'simple', f: { pcal: '3', Tcal: '350' }, nota: 'El ciclo más sencillo: vapor a 3 MPa y 350 °C y condensador a 10 kPa. η = 33,4 %.' },
  real: { ciclo: 'simple', f: { pcal: '8', ent: 'sat', vcon: '0,008', etat: '85', etab: '85', mpot: 'W', vpot: '100000', dTw: '20' }, nota: 'Vapor saturado a 8 MPa, condensador a 8 kPa y rendimiento del 85 % en la turbina y en la bomba. Para dar 100 MW netos se calculan el caudal de vapor y el de agua de refrigeración.' },
  recal: { ciclo: 'recal', f: {}, nota: 'Recalentamiento a 4 MPa hasta 600 °C, con caldera a 15 MPa y 600 °C y condensador a 10 kPa. El título a la salida de la turbina sube de 0,804 a 0,896.' },
  ambos: { ciclo: 'ambos', f: {}, cal: [{ p: '4', t: 'cb', d: '0' }, ab('0,5')], nota: 'Recalentamiento a 4 MPa y dos calentadores: uno cerrado a 4 MPa, con el drenaje bombeado a la línea de agua, y otro abierto a 0,5 MPa.' },
  cascada: { ciclo: 'ambos', f: { pcal: '8', Tcal: '480', vcon: '0,008', pr: '0,7', Tr: '440', mpot: 'W', vpot: '100000' }, cal: [{ p: '2', t: 'cv', d: '7,4' }, ab('0,3')], nota: 'Recalentamiento y dos calentadores: el cerrado, a 2 MPa, descarga su drenaje por una válvula en el abierto, a 0,3 MPa. Potencia neta de 100 MW.' },
};
const hayRecal = () => state.ciclo === 'recal' || state.ciclo === 'ambos', hayRegen = () => state.ciclo === 'regen' || state.ciclo === 'ambos';

let state, sol = null, texSrc = '', selN = null;
const DEF = () => ({ ciclo: 'regen', f: { ...BASE }, cal: [ab('1,2')], op: { p: true, x: true, h: true, v: true }, ej: 'regen' });
function cargarEjemplo(n) {
  const e = EJ[n];
  Object.assign(state, { ciclo: e.ciclo, f: { ...BASE, ...e.f }, cal: (e.cal || [ab('1,2')]).map((k) => ({ ...k })), ej: n });
}
const guardar = () => { try { localStorage.setItem('rankine-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };

// ---------- unidades ----------
const tC = () => state.f.tu === 'C', TU = () => (tC() ? '°C' : 'K');
const Fp = (p) => limpio(p * KP[state.f.up]), Ft = (T, d = 1) => fmt(tC() ? T - C0 : T, d);
const leerP = (s) => num(s) / KP[state.f.up], leerT = (s) => num(s) + (tC() ? C0 : 0);
function config() {
  const f = state.f, c = { up: f.up, tu: f.tu, pcal: leerP(f.pcal), sat: f.ent === 'sat', Tcal: leerT(f.Tcal), etat: num(f.etat) / 100, etab: num(f.etab) / 100, porTramos: f.conv === 'tramo', dTw: num(f.dTw) };
  if (f.mcon === 'T') { const T = leerT(f.vcon); c.condT = true; c.pcond = T >= C0 + 1 && T < W.Tc ? W.psat(T) : NaN; } else c.pcond = leerP(f.vcon);
  c.recal = hayRecal() ? { p: leerP(f.pr), T: leerT(f.Tr) } : null;
  c.cal = hayRegen() ? state.cal.map((k) => ({ p: leerP(k.p), tipo: k.t, dtt: k.t === 'ab' ? 0 : num(k.d) })) : [];
  if (f.mpot === 'W') c.Wn = num(f.vpot); else c.mdot = num(f.vpot);
  return c;
}

// ---------- formulario ----------
function pintarCal() {
  $('cals').innerHTML = state.cal.map((k, i) => `<div class="cal"><div class="row">
    <div><label for="cp${i}">p de extracción (${state.f.up})</label><input id="cp${i}" data-i="${i}" data-k="p" type="text" inputmode="decimal" value="${esc(k.p)}"></div>
    ${k.t === 'ab' ? '' : `<div><label for="cd${i}">Dif. terminal (°C)</label><input id="cd${i}" data-i="${i}" data-k="d" type="text" inputmode="decimal" value="${esc(k.d)}"></div>`}</div>
    <div class="fila"><div><label for="ct${i}">Tipo de calentador</label><select id="ct${i}" data-i="${i}" data-k="t">${Object.entries({ ab: 'Abierto (de mezcla)', cv: 'Cerrado, drenaje en cascada', cb: 'Cerrado, drenaje bombeado' }).map(([v, t]) => `<option value="${v}"${v === k.t ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
    ${state.cal.length > 1 ? `<button type="button" class="del" data-del="${i}" aria-label="Quitar este calentador">×</button>` : ''}</div></div>`).join('');
  $('mas-cal').hidden = state.cal.length >= 3;
}
function sincronizar() {
  const f = state.f;
  for (const k of CAMPOS) { const el = $(k); if (el.value !== f[k]) el.value = f[k]; }
  document.querySelectorAll('[data-ciclo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ciclo === state.ciclo)));
  $('l-pcal').textContent = `p de la caldera (${f.up})`;
  $('l-Tcal').textContent = `T de entrada (${TU()})`;
  $('l-vcon').textContent = f.mcon === 'p' ? `Presión (${f.up})` : `Temperatura (${TU()})`;
  $('l-pr').textContent = `p de recalentamiento (${f.up})`; $('l-Tr').textContent = `T de salida (${TU()})`;
  $('l-vpot').textContent = f.mpot === 'm' ? 'Caudal ṁ (kg/s)' : 'Potencia neta (kW)';
  $('c-Tcal').hidden = f.ent === 'sat';
  $('c-recal').hidden = !hayRecal(); $('c-regen').hidden = !hayRegen();
  pintarConv(); pintarCal();
  for (const k of LINEAS) $('o-' + k).checked = !!state.op[k];
  $('nota-ej').textContent = EJ[state.ej] ? EJ[state.ej].nota : '';
}
function pintarConv() { $('c-conv').hidden = !(hayRegen() && num(state.f.etat) < 100); }
function convertirP(viejo, nuevo) {
  const f = state.f, fac = KP[nuevo] / KP[viejo], cv = (s) => { const v = num(s); return isFinite(v) ? limpio(v * fac) : s; };
  f.pcal = cv(f.pcal); f.pr = cv(f.pr); if (f.mcon === 'p') f.vcon = cv(f.vcon);
  for (const k of state.cal) k.p = cv(k.p);
}
function convertirT(viejo, nuevo) {
  const f = state.f, d = viejo === nuevo ? 0 : nuevo === 'K' ? C0 : -C0, cv = (s) => { const v = num(s); return isFinite(v) ? limpio(v + d) : s; };
  f.Tcal = cv(f.Tcal); f.Tr = cv(f.Tr); if (f.mcon === 'T') f.vcon = cv(f.vcon);
}

// ---------- cálculo y resultados ----------
function calcular() {
  let s, comp = [];
  const c = config();
  try { s = R.resolver(c); if (!s.err) comp = R.comparar(c); } catch (e) { s = { err: 'No se pudo calcular con estos datos.' }; }
  sol = s.err ? null : s;
  $('error').textContent = s.err || s.grave || ''; $('error').hidden = !$('error').textContent;
  pintarKpis(); pintarTablas(comp); pintarPasos(); dibujarEsquema(); dibujar();
  guardar();
}
const pot = (kW) => (Math.abs(kW) >= 1e4 ? [fsig(kW / 1000, 4), 'MW'] : [fsig(kW, 4), 'kW']);
function pintarKpis() {
  if (!sol) { $('kpis').innerHTML = ''; return; }
  const r = sol.res, K = [['Rendimiento η', fmt(r.eta * 100, 1), '%', 'ac'], ['Trabajo neto', fmt(r.wnet, 1), 'kJ/kg'], ['Calor que entra', fmt(r.qin, 1), 'kJ/kg'], ['Calor que sale', fmt(r.qout, 1), 'kJ/kg']];
  for (const k of sol.cal.slice().reverse()) K.push([`Extracción y<sub>${k.ext.n}</sub>`, fmt(k.y * 100, 1), '%']);
  if (r.x > 0 && r.x < 1) K.push(['Título a la salida', fmt(r.x, 3), '']);
  if (r.wnet > 0) K.push(['Consumo específico', fmt(r.xe, 2), 'kg/kWh']);
  K.push(['Bombas / turbina', fmt(r.rbw * 100, 2), '%'], ['η de Carnot', fmt(r.etaC * 100, 1), '%']);
  if (r.mdot) { K.push(['Potencia neta', ...pot(r.Wn), 'ac'], ['Caudal de vapor', fsig(r.mdot, 4), 'kg/s'], ['Potencia térmica', ...pot(r.Qin)]); if (r.mw) K.push(['Agua de refrigeración', fsig(r.mw, 4), 'kg/s']); }
  $('kpis').innerHTML = K.map(([k, v, u, c]) => `<div class="kpi ${c || ''}"><small>${k}</small><b>${v} <i>${u}</i></b></div>`).join('');
}
function pintarTablas(comp) {
  $('sec-comp').hidden = comp.length < 2;
  if (!sol) { for (const k of ['test', 'tproc', 'tcomp']) $(k).innerHTML = ''; $('avisos').textContent = ''; return; }
  const reg = sol.cal.length > 0;
  const fila = (e, cls) => `<tr class="${cls || ''}" data-n="${e.n}"><td>${e.n}</td><td>${esc(e.desc)}</td><td>${Fp(e.p)}</td><td>${Ft(e.T, 2)}</td><td>${fmt(e.h, 2)}</td><td>${fmt(e.s, 4)}</td><td>${fsig(e.v, 4)}</td><td>${e.x >= 0 && e.x <= 1 ? fmt(e.x, 4) : '—'}</td>${reg ? `<td>${e.m ? fmt(e.m, 4) : '—'}</td>` : ''}</tr>`;
  $('test').innerHTML = `<tr><th>Estado</th><th>Punto</th><th>p (${state.f.up})</th><th>T (${TU()})</th><th>h (kJ/kg)</th><th>s (kJ/(kg·K))</th><th>v (m³/kg)</th><th>x</th>${reg ? '<th>Caudal (kg/kg)</th>' : ''}</tr>` + sol.est.map((e) => fila(e)).join('') + sol.ideales.map((e) => fila(e, 'ideal')).join('');
  let q = 0, w = 0;
  $('tproc').innerHTML = `<tr><th>Proceso</th><th>Equipo</th>${reg ? '<th>Caudal (kg/kg)</th>' : ''}<th>q (kJ/kg)</th><th>w (kJ/kg)</th></tr>` + sol.proc.map((p) => { q += p.q; w += p.w; return `<tr><td>${p.a.n}→${p.b.n}</td><td>${p.nom}</td>${reg ? `<td>${fmt(p.m, 4)}</td>` : ''}<td>${fmt(p.q, 2)}</td><td>${fmt(p.w, 2)}</td></tr>`; }).join('') + `<tr class="tot"><td>Ciclo</td><td>Suma</td>${reg ? '<td></td>' : ''}<td>${fmt(q, 2)}</td><td>${fmt(w, 2)}</td></tr>`;
  $('tcomp').innerHTML = '<tr><th><span class="oculto">Nº</span></th><th>Ciclo</th><th>η (%)</th><th>w neto (kJ/kg)</th><th>q entra (kJ/kg)</th><th>Título a la salida</th></tr>' + comp.map((r, i) => `<tr class="${i === comp.length - 1 ? 'tot' : ''}"><td></td><td>${r.n}</td><td>${fmt(r.eta * 100, 2)}</td><td>${fmt(r.wnet, 1)}</td><td>${fmt(r.qin, 1)}</td><td>${r.x > 0 && r.x < 1 ? fmt(r.x, 3) : 'sobrecalentado'}</td></tr>`).join('');
  const av = sol.avisos.slice(), sin = comp.length > 1 && reg ? (comp.length === 4 ? comp[1] : comp[0]) : null;
  if (sin && sin.eta > sol.res.eta) av.push('Con estos datos la regeneración baja el rendimiento: el drenaje del calentador cerrado pierde mucha energía útil en la válvula. Prueba con una presión de extracción menor o con el drenaje bombeado.');
  $('avisos').textContent = av.join(' ');
}
function inline(s) { return s.split('$').map((seg, k) => (k % 2 ? (window.katex ? katex.renderToString(seg, { throwOnError: false }) : esc(seg)) : seg)).join(''); }
function pintarPasos() {
  if (!sol) { $('pasos').innerHTML = ''; texSrc = ''; return; }
  const K = window.katex;
  $('pasos').innerHTML = sol.pasos.map((s) => `<h4>${esc(s.t)}</h4>` + s.b.map((b) => (b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false }) : esc(b.eq)}</div>`)).join('')).join('');
  texSrc = R.latex(sol, 'Ciclo ' + R.NOMBRES[state.ciclo]);
  $('tex-src').value = texSrc;
}

// ---------- esquema de la instalación ----------
function dibujarEsquema() {
  const svg = $('sv-esq');
  if (!sol) { svg.innerHTML = ''; return; }
  const { cal, bombas, rIn, rOut, eT, eC, eCal } = sol;
  const PASO = 142, YT = 336, Y0 = 84, desc = cal.slice().reverse(); // de izquierda a derecha, de más a menos presión
  const alta = rIn ? desc.filter((k) => k.ext === rIn || k.p > rIn.p) : [], baja = desc.filter((k) => !alta.includes(k));
  // columnas de los calentadores y turbinas
  let x = 168;
  const tur = [];
  const poner = (ks) => { const a = x; let b = a; ks.forEach((k, i) => { k.x = a + 48 + i * PASO; b = k.x; }); tur.push([a, Math.max(b + 40, a + 100)]); };
  if (rIn) {
    const m = alta[alta.length - 1];
    poner(alta);
    x = Math.max(tur[0][1] + 62, alta.length ? m.x + PASO - 48 : 0);
  }
  const a2 = x;
  baja.forEach((k, i) => { k.x = a2 + 48 + i * PASO; });
  const xc = Math.max(a2 + 126, baja.length ? baja[baja.length - 1].x + 126 : 0, alta.length ? alta[alta.length - 1].x + 126 : 0);
  tur.push([a2, xc + 16]);
  const WW = xc + 92, HH = desc.some((k) => k.agua) ? 436 : 388;
  let s = '';
  const L = (d, col = 'var(--ink)', extra = '') => { s += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"${extra}/>`; };
  const fl = (px, py, dir) => { s += `<path d="M-5 -4.5L5 0L-5 4.5Z" fill="var(--ink)" transform="translate(${px} ${py}) rotate(${{ r: 0, d: 90, l: 180, u: 270 }[dir]})"/>`; };
  const nE = (e, px, py) => { s += `<circle cx="${px}" cy="${py}" r="10" fill="var(--bg)" stroke="var(--red)" stroke-width="${e.n === selN ? 3.5 : 1.5}"/><text x="${px}" y="${py + 4.5}" text-anchor="middle" style="font-weight:800;font-size:12.5px;fill:var(--red)">${e.n}</text>`; };
  const tx = (t, px, py, o = '') => { s += `<text x="${px}" y="${py}" text-anchor="middle" style="font-size:12.5px;${o}">${t}</text>`; };
  const bomba = (px, py, nom, arriba) => { s += `<circle cx="${px}" cy="${py}" r="12" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.2"/><path d="M${px - 11} ${py}L${px + 6} ${py - 9}V${py + 9}Z" fill="var(--ink)"/>`; tx(nom, px, arriba ? py - 18 : py + 27, 'fill:var(--grey)'); };
  // vapor principal y recalentamiento
  L(`M96 ${Y0 + 60}H116V${Y0}H${tur[0][0]}`); fl(140, Y0, 'r'); nE(eT, 132, Y0 - 17);
  if (rIn) {
    const xo = tur[0][1] - 8, xi = tur[1][0] + 8;
    L(`M${xo} ${Y0}V40H78V130`); fl(Math.min(150, xo - 30), 40, 'l'); nE(rIn, xo + 20, 30);
    L(`M42 130V16H${xi}V${Y0}`); fl(xi, 46, 'd'); nE(rOut, xi + 18, 34);
  }
  // condensador y línea de agua
  L(`M${xc} ${Y0}V212`); fl(xc, 186, 'd'); nE(eC, xc + 18, 158);
  L(`M${xc} 250V${YT}H60V290`);
  // calentadores
  for (const k of desc) {
    L(`M${k.x} ${Y0}V${YT - 30}`); fl(k.x, 226, 'd');
    if (k.ext !== rIn) nE(k.ext, k.x + 17, 160);
    tx(`y = ${fmt(k.y, 3)}`, k.x + 8, 196, 'text-anchor:start;fill:var(--grey)');
  }
  desc.forEach((k, j) => {
    const sig = desc[j + 1]; // el siguiente a la derecha, de menor presión
    if (k.valv) {
      const yv = YT + 76, xd = sig ? sig.x + (sig.bom ? 16 : -16) : xc + 54;
      L(`M${k.x + 16} ${YT + 28}V${yv}H${xd}V${sig ? YT + 28 : 231}${sig ? '' : `H${xc + 36}`}`);
      const xv = k.x + 62;
      s += `<path d="M${xv - 9} ${yv - 7}V${yv + 7}L${xv + 9} ${yv - 7}V${yv + 7}Z" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>`;
      nE(k.dren, k.x + 32, yv - 17); nE(k.valv, k.x + 88, yv - 17);
    }
    if (k.bom) {
      const yb = YT + 56, xj = k.x - 62;
      L(`M${k.x - 16} ${YT + 28}V${yb}H${xj}V${YT}`); fl(xj, YT + 20, 'u');
      bomba(k.x - 40, yb, bombas.find((b) => b.b === k.bom).nom, false);
      nE(k.dren, k.x + 1, yb); nE(k.bom, xj - 14, yb - 8);
    }
    s += `<rect x="${k.x - 26}" y="${YT - 30}" width="52" height="60" fill="var(--soft)" stroke="var(--ink)" stroke-width="2.2"/>`;
    if (k.agua) s += `<path d="M${k.x + 26} ${YT}H${k.x + 17}l-6 -13l-8 26l-8 -26l-8 26l-6 -13H${k.x - 26}" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
    else tx('mezcla', k.x, YT + 4, 'font-size:12px');
    if (cal.length > 1) tx(`C${k.i + 1}`, k.x - 14, YT - 36, 'fill:var(--grey)');
  });
  // bombas de la línea de agua y números de estado
  const linea = bombas.filter((b) => !b.a.desc.startsWith('Drenaje'));
  for (const b of linea) {
    const k = cal.find((q) => q.sal === b.a), px = k ? k.x - 62 : xc - 34;
    bomba(px, YT, b.nom, true);
    if (k) nE(b.a, px + 24, YT + 17); else nE(b.a, xc + 17, 292);
    if (b.b !== eCal) nE(b.b, px - 24, YT + 17);
  }
  for (const k of cal) if (k.agua && k.agua !== eCal) nE(k.agua, k.x - 42, YT - 16);
  for (const k of cal) if (k.mez && k.mez !== eCal) nE(k.mez, k.x - 82, YT - 16);
  nE(eCal, 82, YT - 16); fl(60, 306, 'u');
  // caldera, turbinas, condensador
  s += `<rect x="24" y="118" width="72" height="172" fill="var(--soft)" stroke="var(--ink)" stroke-width="2.4"/><path d="M60 290V262l-16 -10l32 -14l-32 -14l32 -14l-32 -14l16 -10V${Y0 + 60}H96" fill="none" stroke="var(--red)" stroke-width="2.4"/>`;
  if (rIn) s += `<path d="M78 118V130H42V118" fill="none" stroke="var(--red)" stroke-width="2.4"/>`;
  tx('Caldera', 60, 281, 'font-weight:700;paint-order:stroke;stroke:var(--soft);stroke-width:4px');
  tur.forEach(([a, b], i) => {
    s += `<path d="M${a} ${Y0 - 22}L${b} ${Y0 - 42}V${Y0 + 42}L${a} ${Y0 + 22}Z" fill="var(--soft)" stroke="var(--ink)" stroke-width="2.4" stroke-linejoin="round"/>`;
    tx(tur.length > 1 ? (i ? 'Turbina baja' : 'Turbina alta') : 'Turbina', (a + b) / 2, Y0 + 5, 'font-weight:700');
  });
  L(`M${tur[tur.length - 1][1]} ${Y0}H${WW - 24}`); fl(WW - 26, Y0, 'r'); tx('Ẇ', WW - 38, Y0 - 10, 'font-weight:700');
  if (rIn) L(`M${tur[0][1]} ${Y0}H${tur[1][0]}`, 'var(--grey)', ' stroke-dasharray="3 3"');
  s += `<ellipse cx="${xc}" cy="231" rx="36" ry="21" fill="var(--soft)" stroke="var(--ink)" stroke-width="2.4"/><path d="M${xc + 24} 224H${xc - 6}l-8 14H${xc + 24}" fill="none" stroke="var(--blue)" stroke-width="2.2"/>`;
  tx('Condensador', xc - 9, 271, 'text-anchor:end;font-weight:700;paint-order:stroke;stroke:var(--bg);stroke-width:4px');
  svg.setAttribute('viewBox', `0 0 ${WW} ${HH}`); svg.setAttribute('width', WW); svg.setAttribute('height', HH);
  svg.style.minWidth = Math.round(WW * 0.8) + 'px'; svg.style.maxWidth = Math.round(WW * 1.15) + 'px';
  svg.innerHTML = s;
}

// ---------- diagrama T-s ----------
const SV = $('sv-ts'), LECT = $('lect-ts');
let geo = null, campana = null, lineasListas = false; // las líneas de fondo se calculan tras el primer dibujo
function ticks(lo, hi, n) {
  const p0 = (hi - lo) / n, e = Math.pow(10, Math.floor(Math.log10(p0))), r = p0 / e, paso = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * e, out = [];
  for (let t = Math.ceil(lo / paso) * paso; t <= hi + 1e-9 * paso; t += paso) out.push(+t.toPrecision(12));
  return out;
}
function curvas() { // campana de saturación y líneas de título
  if (campana) return campana;
  const Ts = []; for (let i = 0; i <= 90; i++) Ts.push(W.Tc - (W.Tc - C0) * (1 - i / 90) ** 2.2);
  Ts[0] = C0;
  const S = Ts.map((T) => W.satT(T));
  campana = { L: S.map((o) => ({ T: o.T, s: o.L.s })), V: S.map((o) => ({ T: o.T, s: o.V.s })), x: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => k / 10).map((x) => ({ x, l: S.map((o) => ({ T: o.T, s: o.L.s + x * (o.V.s - o.L.s) })) })) };
  return campana;
}
function dibujar() {
  const w = SV.clientWidth || 640, h = Math.round(Math.max(330, Math.min(540, w * 0.68)));
  SV.setAttribute('height', h); SV.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (!sol) { SV.innerHTML = ''; geo = null; return; }
  const tray = sol.proc.map((q) => R.trayectoria(q)), inter = sol.interno.map((q) => R.trayectoria(q)), pts = tray.flat().concat(sol.ideales);
  const x0 = 0, x1 = Math.max(10, Math.max(...pts.map((q) => q.s)) + 0.7), y0 = C0, y1 = Math.max(W.Tc + 40, Math.max(...pts.map((q) => q.T)) + 55);
  const M = { l: 52, r: 14, t: 24, b: 40 };
  const PX = (s) => M.l + (s - x0) / (x1 - x0) * (w - M.l - M.r), PY = (T) => h - M.b - (T - y0) / (y1 - y0) * (h - M.t - M.b);
  geo = { M, w, h, s: (px) => x0 + (px - M.l) / (w - M.l - M.r) * (x1 - x0), T: (py) => y0 + (h - M.b - py) / (h - M.t - M.b) * (y1 - y0) };
  const P = (a) => 'M' + a.map((q) => PX(q.s).toFixed(1) + ' ' + PY(q.T).toFixed(1)).join('L');
  const cu = curvas(), off = tC() ? C0 : 0;
  let s = `<defs><clipPath id="cp-ts"><rect x="${M.l}" y="${M.t}" width="${w - M.l - M.r}" height="${h - M.t - M.b}"/></clipPath></defs>`;
  for (const t of ticks(y0 - off, y1 - off, 7)) s += `<line x1="${M.l}" x2="${w - M.r}" y1="${PY(t + off)}" y2="${PY(t + off)}" stroke="var(--line)"/><text x="${M.l - 6}" y="${PY(t + off) + 4}" text-anchor="end">${limpio(t)}</text>`;
  for (const t of ticks(x0, x1, w < 480 ? 5 : 9)) s += `<line y1="${M.t}" y2="${h - M.b}" x1="${PX(t)}" x2="${PX(t)}" stroke="var(--line)"/><text x="${PX(t)}" y="${h - M.b + 16}" text-anchor="middle">${limpio(t)}</text>`;
  s += `<text x="${w - M.r}" y="${h - 6}" text-anchor="end" style="fill:var(--grey)">s (kJ/(kg·K))</text><text x="8" y="${M.t - 9}" style="fill:var(--grey)">T (${TU()})</text><g clip-path="url(#cp-ts)">`;
  const dentro = (q) => q.s >= x0 && q.s <= x1 && q.T >= y0 && q.T <= y1, op = state.op;
  s += `<path d="${P(cu.L.concat(cu.V.slice().reverse()))}" fill="var(--dome)"/>`;
  // líneas de fondo: las de las tablas de vapor y, más marcadas, las isóbaras del ciclo
  const isoP = [], fondo = [], linea = (pts, est) => { fondo.push(`<path d="${P(pts)}" fill="none" ${est}/>`); };
  const F = lineasListas ? R.lineas() : { p: [], h: [], v: [] };
  if (op.p) {
    for (const e of sol.est) if (!isoP.some((l) => Math.abs(l.c - e.p) < 1e-6 * e.p)) isoP.push({ c: e.p, pts: R.isobaraEntera(e.p), ciclo: true });
    const prop = isoP.slice();
    for (const l of F.p) if (!prop.some((q) => Math.max(q.c / l.c, l.c / q.c) < 1.4)) isoP.push(l);
  }
  if (op.x) for (const l of cu.x) linea(l.l, 'stroke="var(--grey)" stroke-width="0.8" stroke-dasharray="2 3" opacity=".8"');
  if (op.v) for (const l of F.v) linea(l.pts, 'stroke="var(--teal)" stroke-width="1" stroke-dasharray="6 3" opacity=".75"');
  if (op.h) for (const l of F.h) linea(l.pts, 'stroke="var(--ora)" stroke-width="1" opacity=".8"');
  if (op.p) for (const l of isoP) linea(l.pts, `stroke="var(--blue)" stroke-width="${l.ciclo ? 1.5 : 1}" opacity="${l.ciclo ? 0.9 : 0.6}"`);
  s += fondo.join('') + `<path d="${P(cu.L.concat(cu.V.slice().reverse()))}" fill="none" stroke="var(--ink)" stroke-width="1.8"/>`;
  const cajas = []; // rectángulos ocupados por textos y puntos
  const libre = (a) => a[0] > M.l && a[2] < w - M.r && a[1] > M.t && a[3] < h - M.b && !cajas.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
  const todos = sol.est.concat(sol.ideales);
  for (const e of todos) { const x = PX(e.s), y = PY(e.T); cajas.push([x - 6, y - 6, x + 6, y + 6]); }
  // borde claro bajo las líneas del ciclo, para que destaquen sobre las de fondo
  s += tray.concat(inter).map((a) => `<path d="${P(a)}" fill="none" stroke="var(--bg)" stroke-width="6" stroke-linejoin="round" opacity=".8"/>`).join('');
  sol.interno.forEach((q, i) => { s += `<path d="${P(inter[i])}" fill="none" stroke="var(--vio)" stroke-width="2.4" stroke-linejoin="round"${q.linea === 'valv' ? ' stroke-dasharray="3 4"' : ''}/>`; });
  sol.proc.forEach((p, i) => {
    const arr = tray[i], col = `var(--${p.col})`, xy = arr.map((q) => [PX(q.s), PY(q.T)]);
    s += `<path d="${P(arr)}" fill="none" stroke="${col}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"${p.linea === 'real' ? ' stroke-dasharray="7 5"' : ''}/>`;
    const seg = xy.slice(1).map((b, j) => Math.hypot(b[0] - xy[j][0], b[1] - xy[j][1])), Lg = seg.reduce((a, b) => a + b, 0);
    if (Lg > 36) {
      let d = Lg / 2, j = 0; while (d > seg[j] && j < seg.length - 1) d -= seg[j++];
      const [ax, ay] = xy[j], [bx, by] = xy[j + 1], f = d / seg[j];
      s += `<path d="M-6 -5L6 0L-6 5Z" fill="${col}" transform="translate(${(ax + f * (bx - ax)).toFixed(1)} ${(ay + f * (by - ay)).toFixed(1)}) rotate(${(Math.atan2(by - ay, bx - ax) * 180 / Math.PI).toFixed(1)})"/>`;
    }
  });
  s += '</g>';
  for (const e of sol.ideales) s += `<circle cx="${PX(e.s)}" cy="${PY(e.T)}" r="4" fill="var(--bg)" stroke="var(--grey)" stroke-width="2"/>`;
  for (const e of sol.est) s += `<circle cx="${PX(e.s)}" cy="${PY(e.T)}" r="${e.n === selN ? 7 : 4.8}" fill="var(--red)" stroke="var(--bg)" stroke-width="1.5"/>`;
  // números: se prueba alrededor de cada punto hasta encontrar sitio
  const cx = PX(5), cy = PY(y0 + (y1 - y0) * 0.4);
  for (const e of todos) {
    const x = PX(e.s), y = PY(e.T), an = e.n.length * 8.5, base = Math.atan2(y - cy, x - cx);
    let el = null;
    for (const r of [15, 21, 28, 36, 46]) { for (const g of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) { const lx = x + r * Math.cos(base + g), ly = y + r * Math.sin(base + g), c = [lx - an / 2 - 1, ly - 7, lx + an / 2 + 1, ly + 7]; if (libre(c)) { el = [lx, ly, c, r]; break; } } if (el) break; }
    if (!el) el = [x + 14, y - 12, [0, 0, 0, 0], 15];
    cajas.push(el[2]);
    const id = e.n.endsWith('s');
    if (el[3] > 21) s += `<line x1="${x}" y1="${y}" x2="${el[0]}" y2="${el[1]}" stroke="var(--grey)" stroke-width="0.8"/>`;
    s += `<text x="${el[0].toFixed(1)}" y="${(el[1] + 5).toFixed(1)}" text-anchor="middle" style="font-weight:800;font-size:${id ? 12 : 14}px;fill:var(--${id ? 'grey' : 'red'});paint-order:stroke;stroke:var(--bg);stroke-width:3px">${e.n}</text>`;
  }
  // los valores de las líneas de fondo no deben pisar las del ciclo
  for (const a of tray.concat(inter)) for (let i = 1; i < a.length; i++) {
    const ax = PX(a[i - 1].s), ay = PY(a[i - 1].T), bx = PX(a[i].s), by = PY(a[i].T), n = Math.ceil(Math.hypot(bx - ax, by - ay) / 8);
    for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / (n || 1), y = ay + (by - ay) * k / (n || 1); cajas.push([x - 2, y - 2, x + 2, y + 2]); }
  }
  // valor de una línea: junto al borde por el que sale o, si no cabe, en el primer hueco a lo largo de ella
  const etiqueta = (pts, t, col, fuerte) => {
    let i = pts.length - 1; while (i > 0 && !dentro(pts[i])) i--;
    if (i < 1) return;
    let q = pts[i]; const f = pts[i + 1];
    if (f) { let k = 1; if (f.T > y1) k = Math.min(k, (y1 - q.T) / (f.T - q.T)); if (f.s > x1) k = Math.min(k, (x1 - q.s) / (f.s - q.s)); if (f.T < y0) k = 0; q = { s: q.s + k * (f.s - q.s), T: q.T + k * (f.T - q.T) }; }
    const xy = [q, ...pts.slice(0, i + 1).reverse()].map((q) => [PX(q.s), PY(q.T)]), an = t.length * 5.8 + 4;
    const probar = (x, y, j) => { // x, y: final del texto; j: siguiente punto de la línea hacia atrás
      while (j < xy.length - 1 && Math.hypot(xy[j][0] - x, xy[j][1] - y) < an * 0.6) j++;
      let g = Math.atan2(y - xy[j][1], x - xy[j][0]);
      const giro = Math.abs(g) > Math.PI / 2, sg = giro ? -1 : 1, cs = [];
      for (let k = 5; k < an; k += 7) { const bx = x - k * Math.cos(g) + 8 * Math.sin(g) * sg, by = y - k * Math.sin(g) - 8 * Math.cos(g) * sg; cs.push([bx - 6, by - 6, bx + 6, by + 6]); }
      if (cs.some((a) => a[0] < M.l || a[2] > w - M.r + 8 || a[1] < M.t - 8 || a[3] > h - M.b || cajas.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]))) return false;
      cajas.push(...cs);
      if (giro) g += Math.PI;
      s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" dx="${giro ? 4 : -4}" dy="-4" text-anchor="${giro ? 'start' : 'end'}" transform="rotate(${(g * 180 / Math.PI).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" style="fill:var(--${col});font-size:11px;${fuerte ? 'font-weight:700;' : ''}paint-order:stroke;stroke:var(--bg);stroke-width:2.5px">${t}</text>`;
      return true;
    };
    let falta = 0;
    for (let j = 1; j < xy.length; j++) {
      const [ax, ay] = xy[j - 1], [bx, by] = xy[j], L = Math.hypot(bx - ax, by - ay);
      for (; falta <= L; falta += 12) if (probar(ax + (bx - ax) * falta / (L || 1), ay + (by - ay) * falta / (L || 1), j)) return;
      falta -= L;
    }
  };
  if (op.x) { const T0 = y0 + (y1 - y0) * 0.035; for (const l of cu.x) if (Math.round(l.x * 10) % 2) { const q = l.l.find((q) => q.T >= T0), x = PX(q.s), y = PY(T0) - 3, c = [x - 9, y - 9, x + 9, y + 1]; if (libre(c)) { cajas.push(c); s += `<text x="${x}" y="${y}" text-anchor="middle" style="fill:var(--grey);font-size:11px;paint-order:stroke;stroke:var(--dome);stroke-width:2.5px">${l.x === 0.1 ? 'x = 0,1' : fmt(l.x, 1)}</text>`; } } }
  for (const l of isoP) etiqueta(l.pts, `${Fp(l.c)} ${state.f.up}`, 'blue', l.ciclo);
  for (const l of F.h) if (op.h) etiqueta(l.pts, String(l.c), 'ora');
  for (const l of F.v) if (op.v) etiqueta(l.pts.slice().reverse(), limpio(l.c), 'teal');
  SV.innerHTML = s + '<g class="hov" pointer-events="none"></g>';
}
new ResizeObserver(() => dibujar()).observe(SV);

function ocultar() { LECT.hidden = true; const h = SV.querySelector('.hov'); if (h) h.innerHTML = ''; }
function leer(ev) {
  const g = geo, hov = SV.querySelector('.hov');
  if (!g || !hov) return;
  const r = SV.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
  if (px < g.M.l || px > g.w - g.M.r || py < g.M.t || py > g.h - g.M.b) { ocultar(); return; }
  const T = g.T(py), o = W.Ts(T, g.s(px));
  hov.innerHTML = `<path d="M${g.M.l} ${py}H${g.w - g.M.r}M${px} ${g.M.t}V${g.h - g.M.b}" stroke="var(--ink)" stroke-dasharray="3 3" stroke-width="0.8"/><circle cx="${px}" cy="${py}" r="4.5" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
  LECT.innerHTML = o.err ? '<b>Fuera de las tablas</b>' : `<b>T = ${Ft(T)} ${TU()}</b><br>p = ${Fp(o.p)} ${state.f.up}<br>s = ${fmt(o.s, 4)} kJ/(kg·K)<br>h = ${fmt(o.h, 1)} kJ/kg<br>v = ${fsig(o.v, 4)} m³/kg${o.x >= 0 ? `<br>x = ${fmt(o.x, 3)}` : ''}`;
  LECT.hidden = false;
  const izq = px > g.w * 0.55;
  LECT.style.right = izq ? 'auto' : '8px'; LECT.style.left = izq ? (g.M.l + 8) + 'px' : 'auto';
}
{ let raf = 0, ult = null;
  SV.addEventListener('pointermove', (ev) => { ult = ev; if (!raf) raf = requestAnimationFrame(() => { raf = 0; leer(ult); }); });
  SV.addEventListener('pointerdown', (ev) => { if (ev.pointerType !== 'mouse') leer(ev); });
  SV.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') ocultar(); }); }

// ---------- eventos ----------
document.querySelectorAll('[data-ciclo]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.ciclo === state.ciclo) return;
  state.ciclo = b.dataset.ciclo; state.ej = ''; selN = null;
  sincronizar(); calcular();
}));
for (const k of CAMPOS) {
  const el = $(k), sel = el.tagName === 'SELECT';
  el.addEventListener(sel ? 'change' : 'input', () => {
    const f = state.f, viejo = f[k];
    f[k] = el.value; state.ej = ''; $('nota-ej').textContent = '';
    if (k === 'up') convertirP(viejo, el.value);
    if (k === 'tu') convertirT(viejo, el.value);
    if (k === 'mcon') { // conserva el mismo condensador al cambiar de dato
      const v = num(f.vcon);
      if (el.value === 'T') { const p = v / KP[f.up]; f.vcon = p > 0.0007 && p < W.pc ? limpio(W.Tsat(p) - (tC() ? C0 : 0)) : '45'; }
      else { const T = v + (tC() ? C0 : 0); f.vcon = limpio((T > C0 + 1 && T < W.Tc ? W.psat(T) : 0.01) * KP[f.up]); }
    }
    if (k === 'mpot') f.vpot = '';
    if (sel) sincronizar(); else pintarConv();
    calcular();
  });
}
const cambioCal = (ev) => {
  const { i, k } = ev.target.dataset; if (i === undefined) return;
  if (ev.type === 'input' && k === 't') return;
  state.cal[+i][k] = ev.target.value; state.ej = ''; $('nota-ej').textContent = '';
  if (k === 't') { pintarCal(); $('ct' + i).focus(); }
  calcular();
};
$('cals').addEventListener('input', cambioCal);
$('cals').addEventListener('change', (ev) => { if (ev.target.dataset.k === 't') cambioCal(ev); });
$('cals').addEventListener('click', (ev) => { const i = ev.target.dataset.del; if (i === undefined) return; state.cal.splice(+i, 1); state.ej = ''; selN = null; sincronizar(); calcular(); });
$('mas-cal').addEventListener('click', () => {
  // propone una presión libre: la media geométrica del hueco más grande
  const c = config(), ps = [c.pcond, ...state.cal.map((k) => leerP(k.p)), c.pcal].filter((p) => p > 0).sort((a, b) => a - b);
  let m = [1, 1.2]; for (let i = 1; i < ps.length; i++) if (ps[i] / ps[i - 1] > m[0]) m = [ps[i] / ps[i - 1], Math.sqrt(ps[i] * ps[i - 1])];
  state.cal.push(ab(limpio(+(m[1] * KP[state.f.up]).toPrecision(2)))); state.ej = '';
  sincronizar(); calcular();
});
$('ej').addEventListener('change', (ev) => { const n = ev.target.value; if (!n) return; X.cambiar(() => { selN = null; cargarEjemplo(n); sincronizar(); calcular(); }, true); ev.target.value = ''; });
for (const k of LINEAS) $('o-' + k).addEventListener('change', (ev) => { state.op[k] = ev.target.checked; guardar(); dibujar(); });
$('test').addEventListener('click', (ev) => { const tr = ev.target.closest('tr[data-n]'); if (!tr) return; selN = selN === tr.dataset.n ? null : tr.dataset.n; document.querySelectorAll('#test tr').forEach((t) => t.classList.toggle('sel', t.dataset.n === selN)); dibujar(); dibujarEsquema(); });
$('copiar-tex').addEventListener('click', async (ev) => {
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});

// ---------- informe en PDF, enlace y copia de los datos ----------
const valida = (d) => !!(d && R.NOMBRES[d.ciclo] && d.f && typeof d.f === 'object' && CAMPOS.every((k) => d.f[k] === undefined || (typeof d.f[k] === 'string' && (!OPC[k] || OPC[k].includes(d.f[k]))))
  && Array.isArray(d.cal) && d.cal.length >= 1 && d.cal.length <= 3 && d.cal.every((k) => k && typeof k.p === 'string' && typeof k.d === 'string' && Object.keys(R.TIPOS).includes(k.t)));
Informe.boton($('acciones'), () => {
  if (!sol) return 'Corrige los datos antes de exportar.';
  const f = state.f, filas = [['Ciclo', R.NOMBRES[state.ciclo]]], t = (id) => $(id).textContent, v = (s) => esc(s.replace('.', ','));
  filas.push([t('l-pcal'), v(f.pcal)], ['Entrada a la turbina', f.ent === 'sat' ? 'Vapor saturado' : `${v(f.Tcal)} ${TU()}`], ['Condensador', `${v(f.vcon)} ${f.mcon === 'p' ? f.up : TU()}`], ['η turbina / η bomba', `${v(f.etat)} % / ${v(f.etab)} %`]);
  if (hayRecal()) filas.push(['Recalentamiento', `${v(f.pr)} ${f.up}, hasta ${v(f.Tr)} ${TU()}`]);
  if (hayRegen()) state.cal.forEach((k) => filas.push(['Extracción', `${v(k.p)} ${f.up}, calentador ${R.TIPOS[k.t]}${k.t !== 'ab' && num(k.d) ? `, dif. terminal ${v(k.d)} °C` : ''}`]));
  if (num(f.vpot) > 0) { filas.push([t('l-vpot'), v(f.vpot)]); if (num(f.dTw) > 0) filas.push(['Calentamiento del agua de refrigeración', `${v(f.dTw)} °C`]); }
  return {
    titulo: `Ciclo ${R.NOMBRES[state.ciclo]}`, nombre: 'ciclo-rankine', pie: 'la calculadora del ciclo Rankine', filas,
    kpis: [$('kpis')], tablas: [['Estados', $('test')], ['Equipos', $('tproc')]].concat($('sec-comp').hidden ? [] : [['Comparación', $('tcomp')]]),
    figuras: [[$('sv-esq'), 'Esquema de la instalación', 720], [SV, 'Diagrama T-s', 640]],
    pasos: [['Resolución paso a paso', $('pasos')]],
  };
});
const huella = (d) => ({ ciclo: d.ciclo, f: d.f, cal: d.cal });
const X = Extras.iniciar({ clave: 'rankine-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => start(d), huella });

function start(d) {
  state = DEF(); selN = null;
  if (!valida(d)) { try { d = JSON.parse(localStorage.getItem('rankine-v1') || 'null'); } catch (e) { d = null; } }
  if (valida(d)) Object.assign(state, { ciclo: d.ciclo, f: { ...BASE, ...d.f }, cal: d.cal.map((k) => ({ p: k.p, t: k.t, d: k.d })), op: { ...state.op, ...(d.op || {}) }, ej: EJ[d.ej] ? d.ej : '' });
  else cargarEjemplo('regen');
  if (state.ej) { // un ejemplo guardado sin tocar no cuenta como datos propios
    const h = JSON.stringify(huella(state)), e = EJ[state.ej];
    if (h === JSON.stringify({ ciclo: e.ciclo, f: { ...BASE, ...e.f }, cal: e.cal || [ab('1,2')] })) X.marcarEjemplo(); else state.ej = '';
  }
  sincronizar(); calcular();
}
function probarEjemplo() { const e = $('ej'); e.value = 'regen'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
start();
setTimeout(() => { R.lineas(); lineasListas = true; dibujar(); }, 30);
}
