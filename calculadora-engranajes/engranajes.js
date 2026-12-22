// Engranajes: par cilíndrico recto o helicoidal, trenes ordinarios y trenes planetarios.
// Sin DOM: calcula geometría, cinemática, fuerzas y resistencia, con la resolución en LaTeX.
// Se puede cargar en Node para probar. Longitudes en mm, fuerzas en N, pares en N·m, tensiones en MPa.
(function (g) {
  const X = String.raw;
  const RAD = Math.PI / 180, PI = Math.PI;

  // ---------- formato ----------
  function fmt(x, d) {
    if (!isFinite(x)) return '—';
    const s = x.toFixed(d);
    return (/^-0(\.0*)?$/.test(s) ? s.slice(1) : s).replace('.', ',');
  }
  // hasta d decimales, sin ceros de relleno
  const N = (x, d = 3) => { const s = fmt(x, d); return s.includes(',') ? s.replace(/,?0+$/, '') : s; };
  // fuerzas, pares y tensiones: decimales según el tamaño
  const F = (x) => { const a = Math.abs(x); return N(x, a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? 2 : 4); };
  const lx = (s) => s.replace(/,/g, '{,}');
  const L = (x, d) => lx(N(x, d));
  const Lp = (x, d) => (x < 0 && N(x, d) !== '0' ? '(' + L(x, d) + ')' : L(x, d));
  const LF = (x) => lx(F(x));
  const LFp = (x) => (x < 0 ? '(' + LF(x) + ')' : LF(x));
  const La = (rad, d = 3) => L(rad / RAD, d) + '^\\circ';

  const inv = (a) => Math.tan(a) - a;
  function invInversa(v) { // ángulo cuya involuta vale v
    let a = Math.min(1.2, Math.cbrt(3 * v));
    for (let i = 0; i < 60; i++) { const t = Math.tan(a), d = (t - a - v) / (t * t); a -= d; if (Math.abs(d) < 1e-14) break; }
    return a;
  }
  const entero = (x) => Number.isInteger(x);

  // Límites σHlim y σFlim: rectas A·dureza + B de ISO 6336-5, calidad MQ, para la dureza indicada
  const MAT = {
    c45n: { n: 'C45 normalizado (190 HB)', sh: 380, sf: 155, E: 206000 },
    c45t: { n: 'C45 bonificado (210 HV)', sh: 554, sf: 213, E: 206000 },
    cr300: { n: '42CrMo4 bonificado (300 HV)', sh: 767, sf: 314, E: 206000 },
    cr560: { n: '42CrMo4 temple por inducción (560 HV)', sh: 1185, sf: 367, E: 206000 },
    cem: { n: '20MnCr5 cementado (60 HRC)', sh: 1500, sf: 425, E: 206000 },
    gjs: { n: 'Fundición nodular (250 HB)', sh: 570, sf: 206, E: 173000 },
    gjl: { n: 'Fundición gris (200 HB)', sh: 339, sf: 59, E: 118000 },
  };
  const MODULOS = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25];

  // Factor de velocidad: función de la velocidad tangencial en m/s según el acabado del diente
  const KV = {
    fund: { n: 'Fundido', f: (v) => (3.05 + v) / 3.05, t: ['\\frac{3{,}05 + v}{3{,}05}', (v) => `\\frac{3{,}05 + ${v}}{3{,}05}`] },
    fresa: { n: 'Tallado o fresado', f: (v) => (6.1 + v) / 6.1, t: ['\\frac{6{,}1 + v}{6{,}1}', (v) => `\\frac{6{,}1 + ${v}}{6{,}1}`] },
    madre: { n: 'Fresa madre o mortajado', f: (v) => (3.56 + Math.sqrt(v)) / 3.56, t: ['\\frac{3{,}56 + \\sqrt{v}}{3{,}56}', (v) => `\\frac{3{,}56 + \\sqrt{${v}}}{3{,}56}`] },
    rect: { n: 'Afeitado o rectificado', f: (v) => Math.sqrt((5.56 + Math.sqrt(v)) / 5.56), t: ['\\sqrt{\\frac{5{,}56 + \\sqrt{v}}{5{,}56}}', (v) => `\\sqrt{\\frac{5{,}56 + \\sqrt{${v}}}{5{,}56}}`] },
  };

  // Factor de forma de Lewis Y (α = 20°, altura completa)
  const LEWIS = [[12, .245], [13, .261], [14, .277], [15, .290], [16, .296], [17, .303], [18, .309], [19, .314], [20, .322], [21, .328], [22, .331], [24, .337], [26, .346], [28, .353], [30, .359], [34, .371], [38, .384], [43, .397], [50, .409], [60, .422], [75, .435], [100, .447], [150, .460], [300, .472]];
  function yLewis(z) {
    if (z < 12) return NaN;
    if (z >= 300) return 0.472 + (0.485 - 0.472) * (1 - 300 / z);
    const i = LEWIS.findIndex((p) => p[0] > z), [a, ya] = LEWIS[i - 1], [b, yb] = LEWIS[i];
    return ya + (yb - ya) * (z - a) / (b - a);
  }

  // Factores de forma YFa y de concentración de tensiones YSa con la carga en la cabeza (método C de ISO 6336-3).
  // Cremallera de referencia ISO 53 A: hfP = 1,25·m y ρfP = 0,38·m. zn, dan: diente recto equivalente; todo dividido entre mn.
  function formaISO(zn, x, an, dan) {
    const hf = 1.25, rf = 0.38, c = Math.cos(an);
    const E = PI / 4 - hf * Math.tan(an) - (1 - Math.sin(an)) * rf / c;
    const G = rf - hf + x, H = 2 / zn * (PI / 2 - E) - PI / 3;
    let th = PI / 6;
    for (let i = 0; i < 100; i++) { const s = Math.tan(th), d = (2 * G / zn * s - H - th) / (2 * G / zn * (1 + s * s) - 1); th -= d; if (Math.abs(d) < 1e-13) break; }
    const sF = zn * Math.sin(PI / 3 - th) + Math.sqrt(3) * (G / Math.cos(th) - rf);
    const rF = rf + 2 * G * G / (Math.cos(th) * (zn * Math.cos(th) ** 2 - 2 * G));
    const aa = Math.acos(zn * c / dan);
    const ga = (PI / 2 + 2 * x * Math.tan(an)) / zn + inv(an) - inv(aa), aF = aa - ga;
    const hF = 0.5 * ((Math.cos(ga) - Math.sin(ga) * Math.tan(aF)) * dan - zn * Math.cos(PI / 3 - th) - G / Math.cos(th) + rf);
    const YF = 6 * hF * Math.cos(aF) / (sF * sF * c);
    const La = sF / hF, qs = sF / (2 * rF);
    return { YF, YS: (1.2 + 0.13 * La) * Math.pow(qs, 1 / (1.21 + 2.3 / La)), sF, hF, rF, qs };
  }

  function secciones() {
    const pasos = [];
    let sec = null;
    return { pasos, P: (t) => { sec = { t, b: [] }; pasos.push(sec); }, p: (s) => sec.b.push({ p: s }), eq: (s) => sec.b.push({ eq: s }) };
  }

  // ---------- par de engranajes: números ----------
  function nucleo(c) {
    const { m, z1, z2 } = c, an = c.alfa * RAD, be = c.beta * RAD, x = [c.x1, c.x2], z = [z1, z2];
    const cb = Math.cos(be), mt = m / cb, at = Math.atan(Math.tan(an) / cb), bb = Math.atan(Math.tan(be) * Math.cos(at));
    const d = z.map((k) => k * mt), db = d.map((k) => k * Math.cos(at)), a = (d[0] + d[1]) / 2;
    const sx = x[0] + x[1], iv = inv(at) + 2 * sx / (z1 + z2) * Math.tan(an);
    if (iv <= 0) return { err: 'La suma de desplazamientos x₁ + x₂ es demasiado negativa: los dientes no engranan.' };
    const aw = Math.abs(sx) < 1e-12 ? at : invInversa(iv);
    const A = a * Math.cos(at) / Math.cos(aw), y = (A - a) / m, k = Math.abs(sx) < 1e-12 ? 0 : sx - y;
    const dw = db.map((q) => q / Math.cos(aw));
    const da = d.map((q, i) => q + 2 * m * (1 + x[i] - k)), df = d.map((q, i) => q - 2 * m * (1.25 - x[i]));
    if (df[0] <= 0 || df[1] <= 0 || da[0] <= db[0] || da[1] <= db[1]) return { err: 'Con ese número de dientes y ese desplazamiento no queda diente útil. Sube z o x.' };
    const psi = z.map((q, i) => (PI / 2 + 2 * x[i] * Math.tan(an)) / q); // semiángulo del diente en el diámetro primitivo
    const sa = da.map((q, i) => q * (psi[i] + inv(at) - inv(Math.acos(db[i] / q)))); // espesor en la cabeza
    if (sa[0] <= 0 || sa[1] <= 0) return { err: `Los dientes ${sa[0] <= 0 ? 'del piñón' : 'de la rueda'} salen apuntados (espesor nulo en la cabeza). Baja el desplazamiento x.` };
    const pbt = PI * mt * Math.cos(at), T12 = A * Math.sin(aw);
    const ga = da.map((q, i) => Math.sqrt((q * q - db[i] * db[i]) / 4)); // de T a la cabeza, sobre la línea de engrane
    const interf = [ga[1] > T12 + 1e-9, ga[0] > T12 + 1e-9]; // [pie del piñón, pie de la rueda]
    const gan = ga.map((q) => Math.min(q, T12)), gal = gan[0] + gan[1] - T12, ea = gal / pbt;
    const zmin = 2 * cb / Math.sin(at) ** 2, xmin = z.map((q) => 1 - q / zmin), soc = z.map((q, i) => x[i] < xmin[i] - 0.02);
    const r = { m, z, x, an, be, cb, mt, at, bb, d, db, a, sx, iv, aw, A, y, k, dw, da, df, psi, sa, pbt, T12, ga, interf, gan, gal, ea, zmin, xmin, soc, u: z2 / z1 };
    if (!(ea > 0)) return { err: 'Con esos datos los dientes no llegan a tocarse (recubrimiento nulo).' };
    const b = c.b;
    if (!(b > 0)) return r;
    r.b = b; r.eb = b * Math.sin(be) / (PI * m);
    if (!(c.n1 > 0) || !(c.pot > 0)) return r;
    const w1 = c.n1 * 2 * PI / 60;
    r.n = [c.n1, c.n1 / r.u]; r.w = [w1, w1 / r.u];
    r.T1 = c.modoP === 'T' ? c.pot : c.pot * 1000 / w1; r.P1 = r.T1 * w1; r.eta = c.eta;
    r.T2 = r.T1 * r.u * c.eta; r.P2 = r.P1 * c.eta;
    r.v = PI * dw[0] * c.n1 / 60000;
    r.Ft = 2000 * r.T1 / dw[0]; r.Fr = r.Ft * Math.tan(aw); r.Ft0 = 2000 * r.T1 / d[0]; r.Fa = r.Ft0 * Math.tan(be);
    r.Fn = Math.hypot(r.Ft, r.Fr, r.Fa);
    // resistencia
    r.Kv = c.kv === 'manual' ? c.kvn : KV[c.kv].f(r.v);
    r.K = c.ka * r.Kv * c.kb;
    r.met = c.met;
    const zv = z.map((q) => (c.met === 'lewis' ? q / cb ** 3 : q / (Math.cos(bb) ** 2 * cb)));
    r.zv = zv;
    if (c.met === 'lewis') {
      r.Y = zv.map(yLewis);
      r.sF = r.Y.map((Y) => r.K * r.Ft0 / (b * m * Y));
      r.lF = c.mat.map((q) => q.sf);
    } else {
      r.ean = ea / Math.cos(bb) ** 2; r.Ye = 0.25 + 0.75 / Math.max(1, r.ean);
      r.Yb = 1 - Math.min(1, r.eb) * Math.min(30, c.beta) / 120;
      r.form = zv.map((q, i) => formaISO(q, x[i], an, q + (da[i] - d[i]) / m));
      r.sF = r.form.map((f) => r.K * r.Ft0 / (b * m) * f.YF * f.YS * r.Ye * r.Yb);
      r.lF = c.mat.map((q) => 2 * q.sf);
    }
    r.SF = r.sF.map((s, i) => r.lF[i] / s);
    const nu = 0.3;
    r.ZE = Math.sqrt(1 / (PI * ((1 - nu * nu) / c.mat[0].E + (1 - nu * nu) / c.mat[1].E)));
    r.ZH = Math.sqrt(2 * Math.cos(bb) * Math.cos(aw) / (Math.cos(at) ** 2 * Math.sin(aw)));
    const q = Math.min(1, r.eb);
    r.Ze = c.met === 'lewis' ? 1 : Math.sqrt(Math.max(1 / 3, (4 - ea) / 3) * (1 - q) + q / ea);
    r.Zb = c.met === 'lewis' ? 1 : 1 / Math.sqrt(cb);
    r.sH = r.ZE * r.ZH * r.Ze * r.Zb * Math.sqrt(r.K * r.Ft0 / (b * d[0]) * (r.u + 1) / r.u);
    r.SH = c.mat.map((k2) => k2.sh / r.sH);
    r.ok = Math.min(...r.SF) >= c.sfm && Math.min(...r.SH) >= c.shm;
    return r;
  }

  // ---------- par de engranajes: comprobaciones y paso a paso ----------
  function par(c) {
    if (!(c.m > 0) || c.m > 100) return { err: 'El módulo debe ser un número entre 0 y 100 mm.' };
    if (![c.z1, c.z2].every((q) => entero(q) && q >= 5 && q <= 400)) return { err: 'Los números de dientes deben ser enteros entre 5 y 400.' };
    if (!(c.alfa >= 10 && c.alfa <= 30)) return { err: 'El ángulo de presión debe estar entre 10° y 30°. Lo normal es 20°.' };
    if (!(c.beta >= 0 && c.beta <= 45)) return { err: 'El ángulo de hélice debe estar entre 0° (dientes rectos) y 45°.' };
    if (![c.x1, c.x2].every((q) => Math.abs(q) <= 1.5)) return { err: 'Los coeficientes de desplazamiento x deben estar entre −1,5 y 1,5.' };
    if (!(c.b > 0)) return { err: 'El ancho de diente b debe ser mayor que cero.' };
    const res = Number.isFinite(c.pot) && c.pot !== 0 || Number.isFinite(c.n1) && c.n1 !== 0;
    if (res) {
      if (!(c.n1 > 0) || !(c.pot > 0)) return { err: 'Para las fuerzas hacen falta la velocidad n₁ y la potencia o el par, los dos mayores que cero. Deja ambos vacíos si solo quieres la geometría.' };
      if (!(c.eta > 0 && c.eta <= 1)) return { err: 'El rendimiento debe estar entre 0 y 1 (por ejemplo 0,98).' };
      if (!(c.ka >= 1) || !(c.kb >= 1) || (c.kv === 'manual' && !(c.kvn >= 1))) return { err: 'Los factores K deben ser números iguales o mayores que 1.' };
      if (!c.mat.every((q) => q.sf > 0 && q.sh > 0 && q.E > 0)) return { err: 'Completa σFlim, σHlim y E del material personalizado.' };
      if (!(c.sfm > 0) || !(c.shm > 0)) return { err: 'Los coeficientes de seguridad mínimos deben ser mayores que cero.' };
      if (c.met === 'lewis' && (c.alfa !== 20 || c.x1 !== 0 || c.x2 !== 0)) return { err: 'La tabla de Lewis es para α = 20° y dientes sin desplazamiento (x = 0). Con otros valores usa el método ISO 6336 simplificado.' };
      if (c.met === 'lewis' && Math.min(c.z1, c.z2) / Math.cos(c.beta * RAD) ** 3 < 12) return { err: 'La tabla de Lewis empieza en 12 dientes. Con menos usa el método ISO 6336 simplificado.' };
    }
    const r = nucleo(c);
    if (r.err) return r;
    const S = secciones(), av = [], hel = c.beta > 0, corr = Math.abs(c.x1) + Math.abs(c.x2) > 0, { z, x, m } = r;
    const [z1, z2] = z, mm = '\\,\\mathrm{mm}', sub = hel ? 't' : '';
    const dos = (f) => S.eq(X`\begin{aligned}${f(0, 1)}\\ ${f(1, 2)}\end{aligned}`);

    S.P('Datos y relación de transmisión');
    S.eq(X`m${hel ? '_n' : ''} = ${L(m)}${mm}, \qquad z_1 = ${z1}, \qquad z_2 = ${z2}, \qquad \alpha${hel ? '_n' : ''} = ${L(c.alfa)}^\circ${hel ? X`, \qquad \beta = ${L(c.beta)}^\circ` : ''}, \qquad b = ${L(c.b)}${mm}`);
    S.p('El piñón (1) es el motor y la rueda (2) la conducida. Los dos deben tener el mismo módulo y el mismo ángulo de presión para poder engranar.');
    S.eq(X`i = \frac{n_1}{n_2} = \frac{z_2}{z_1} = \frac{${z2}}{${z1}} = ${L(r.u)}`);
    S.p(r.u > 1 ? 'Como $i > 1$, el par es reductor: la rueda gira más despacio, con más par y en sentido contrario al piñón.' : r.u < 1 ? 'Como $i < 1$, el par es multiplicador: la rueda gira más deprisa, con menos par y en sentido contrario.' : 'Con $i = 1$ solo se invierte el sentido de giro.');

    if (hel) {
      S.P('Del plano normal al plano transversal');
      S.p('En un diente helicoidal la herramienta fija el módulo y el ángulo de presión en el plano normal al diente. Los diámetros se calculan en el plano transversal, perpendicular al eje.');
      S.eq(X`m_t = \frac{m_n}{\cos\beta} = \frac{${L(m)}}{\cos ${L(c.beta)}^\circ} = ${L(r.mt, 4)}${mm}`);
      S.eq(X`\tan\alpha_t = \frac{\tan\alpha_n}{\cos\beta} = \frac{\tan ${L(c.alfa)}^\circ}{\cos ${L(c.beta)}^\circ} = ${L(Math.tan(r.at), 4)} \;\Rightarrow\; \alpha_t = ${La(r.at)}`);
      S.eq(X`\tan\beta_b = \tan\beta\,\cos\alpha_t \;\Rightarrow\; \beta_b = ${La(r.bb)}`);
    }

    S.P('Diámetros primitivos, de base y paso');
    dos((i, n) => X`d_${n} &= m${hel ? '_t' : ''}\, z_${n} = ${L(r.mt, 4)} \cdot ${z[i]} = ${L(r.d[i])}${mm}`);
    S.p('El perfil del diente es la evolvente de la circunferencia de base:');
    dos((i, n) => X`d_{b${n}} &= d_${n}\cos\alpha${hel ? '_t' : ''} = ${L(r.d[i])} \cdot \cos ${La(r.at)} = ${L(r.db[i])}${mm}`);
    S.eq(X`p${hel ? '_t' : ''} = \pi m${hel ? '_t' : ''} = ${L(PI * r.mt)}${mm}, \qquad p_{b${sub}} = p${hel ? '_t' : ''}\cos\alpha${hel ? '_t' : ''} = ${L(r.pbt)}${mm}`);

    S.P('Distancia entre ejes');
    S.eq(X`a = \frac{d_1 + d_2}{2} = \frac{${L(r.d[0])} + ${L(r.d[1])}}{2} = ${L(r.a)}${mm}`);
    const w = hel ? 'wt' : 'w';
    if (corr && Math.abs(r.sx) < 1e-12) S.p(`Los desplazamientos son iguales y opuestos ($x_1 + x_2 = 0$), así que la distancia entre ejes y el ángulo de presión no cambian.`);
    else if (corr) {
      S.p(`Los dientes están corregidos: la herramienta se ha desplazado $x_1 m = ${L(x[0] * m)}$ mm y $x_2 m = ${L(x[1] * m)}$ mm. Para engranar sin juego, el ángulo de presión de funcionamiento cumple:`);
      S.eq(X`\operatorname{inv}\alpha_{${w}} = \operatorname{inv}\alpha${hel ? '_t' : ''} + 2\,\frac{x_1 + x_2}{z_1 + z_2}\tan\alpha${hel ? '_n' : ''} = ${L(inv(r.at), 6)} + 2 \cdot \frac{${L(r.sx)}}{${z1 + z2}} \cdot ${L(Math.tan(r.an), 4)} = ${L(r.iv, 6)}`);
      S.p(`con $\\operatorname{inv}\\alpha = \\tan\\alpha - \\alpha$ (en radianes). Se resuelve por tanteo o con tabla: $\\alpha_{${w}} = ${La(r.aw)}$.`);
      S.eq(X`a_w = a\,\frac{\cos\alpha${hel ? '_t' : ''}}{\cos\alpha_{${w}}} = ${L(r.a)} \cdot \frac{\cos ${La(r.at)}}{\cos ${La(r.aw)}} = ${L(r.A)}${mm}`);
      dos((i, n) => X`d_{w${n}} &= \frac{d_{b${n}}}{\cos\alpha_{${w}}} = ${L(r.dw[i])}${mm}`);
    }

    S.P('Cabeza, pie y altura del diente');
    if (corr && Math.abs(r.sx) > 1e-12) {
      S.p('Para conservar el juego en el fondo se recorta un poco la cabeza:');
      S.eq(X`k = x_1 + x_2 - \frac{a_w - a}{m${hel ? '_n' : ''}} = ${L(r.sx)} - \frac{${L(r.A)} - ${L(r.a)}}{${L(m)}} = ${L(r.k, 4)}`);
    }
    const M = hel ? 'm_n' : 'm';
    const kk = Math.abs(r.k) > 1e-12;
    dos((i, n) => corr ? X`d_{a${n}} &= d_${n} + 2${M}(1 + x_${n}${kk ? ' - k' : ''}) = ${L(r.d[i])} + 2 \cdot ${L(m)} \cdot (1 + ${Lp(x[i])}${kk ? ' - ' + Lp(r.k, 4) : ''}) = ${L(r.da[i])}${mm}`
      : X`d_{a${n}} &= d_${n} + 2${M} = ${L(r.d[i])} + 2 \cdot ${L(m)} = ${L(r.da[i])}${mm}`);
    dos((i, n) => corr ? X`d_{f${n}} &= d_${n} - 2${M}(1{,}25 - x_${n}) = ${L(r.d[i])} - 2 \cdot ${L(m)} \cdot (1{,}25 - ${Lp(x[i])}) = ${L(r.df[i])}${mm}`
      : X`d_{f${n}} &= d_${n} - 2{,}5${M} = ${L(r.d[i])} - 2{,}5 \cdot ${L(m)} = ${L(r.df[i])}${mm}`);
    S.eq(X`h = \frac{d_{a1} - d_{f1}}{2} = ${L((r.da[0] - r.df[0]) / 2)}${mm}`);

    S.P('Socavado e interferencia');
    S.p('Con menos dientes que el mínimo, la herramienta de cremallera se come el pie del diente (socavado) y lo debilita:');
    S.eq(X`z_{\text{mín}} = \frac{2${hel ? '\\cos\\beta' : ''}}{\sin^2\alpha${hel ? '_t' : ''}} = \frac{2${hel ? X` \cdot \cos ${L(c.beta)}^\circ` : ''}}{\sin^2 ${La(r.at)}} = ${L(r.zmin, 2)}`);
    if (r.soc[0] || r.soc[1] || corr) dos((i, n) => X`x_{\text{mín},${n}} &= 1 - \frac{z_${n}}{z_{\text{mín}}} = 1 - \frac{${z[i]}}{${L(r.zmin, 2)}} = ${L(r.xmin[i])} ${x[i] >= r.xmin[i] ? '\\le' : '>'} x_${n} = ${L(x[i])}`);
    const quien = ['del piñón', 'de la rueda'].filter((_, i) => r.soc[i]);
    S.p(quien.length ? `Hay socavado en los dientes ${quien.join(' y ')}. Se evita con más dientes o con un desplazamiento $x \\geq x_{\\text{mín}}$.` : 'Ninguna de las dos ruedas tiene socavado (se admite un diente menos que el mínimo teórico).');
    S.p(`Hay interferencia de funcionamiento si la cabeza de una rueda llega más allá del punto donde la línea de engrane toca la base de la otra. El límite es $T_1T_2 = a${corr ? '_w' : ''}\\sin\\alpha${hel || corr ? `_{${corr ? w : 't'}}` : ''} = ${L(r.T12)}$ mm:`);
    dos((i, n) => X`\sqrt{r_{a${n}}^2 - r_{b${n}}^2} &= ${L(r.ga[i])}${mm} ${r.ga[i] <= r.T12 + 1e-9 ? '\\le' : '>'} ${L(r.T12)}${mm}`);
    if (r.interf[0] || r.interf[1]) S.p(`Hay interferencia: la cabeza ${r.interf[0] ? 'de la rueda choca con el pie del piñón' : 'del piñón choca con el pie de la rueda'}.`);

    S.P('Coeficiente de recubrimiento');
    S.p('Es el número medio de parejas de dientes en contacto. Debe ser mayor que 1 para que el giro sea continuo, y se recomienda al menos 1,2.');
    S.eq(X`g_\alpha = \sqrt{r_{a1}^2 - r_{b1}^2} + \sqrt{r_{a2}^2 - r_{b2}^2} - T_1T_2 = ${L(r.gan[0])} + ${L(r.gan[1])} - ${L(r.T12)} = ${L(r.gal)}${mm}`);
    if (r.interf[0] || r.interf[1]) S.p('Por la interferencia, la raíz que se pasa se limita a $T_1T_2$.');
    S.eq(X`\varepsilon_\alpha = \frac{g_\alpha}{p_{b${sub}}} = \frac{${L(r.gal)}}{${L(r.pbt)}} = ${L(r.ea)}`);
    if (hel) S.eq(X`\varepsilon_\beta = \frac{b\sin\beta}{\pi m_n} = \frac{${L(c.b)} \cdot \sin ${L(c.beta)}^\circ}{\pi \cdot ${L(m)}} = ${L(r.eb)}, \qquad \varepsilon_\gamma = \varepsilon_\alpha + \varepsilon_\beta = ${L(r.ea + r.eb)}`);

    if (r.soc[0] || r.soc[1]) av.push(`Hay socavado en ${r.soc[0] && r.soc[1] ? 'las dos ruedas' : r.soc[0] ? 'el piñón' : 'la rueda'}: usa x ≥ ${fmt(Math.ceil(100 * Math.max(...r.xmin.map((q, i) => (r.soc[i] ? q : -9)))) / 100, 2)} o más dientes.`);
    if (r.interf[0] || r.interf[1]) av.push('Hay interferencia entre la cabeza de una rueda y el pie de la otra.');
    if (r.ea < 1.2 && !(hel && r.ea + r.eb >= 1.2)) av.push(r.ea < 1 ? 'El recubrimiento es menor que 1: el giro no sería continuo.' : 'El recubrimiento es menor que 1,2: el engrane puede ser ruidoso.');
    r.sa.forEach((q, i) => { if (q * r.cb < 0.2 * m) av.push(`La cabeza ${i ? 'de la rueda' : 'del piñón'} es muy fina (${N(q)} mm): baja x${i ? '₂' : '₁'}.`); });
    if (c.b / m < 6 || c.b / m > 16) av.push(`El ancho es ${N(c.b / m, 1)} veces el módulo. Lo habitual es entre 8 y 14 veces.`);

    if (r.T1) {
      S.P('Velocidades, par y potencia');
      S.eq(X`n_2 = \frac{n_1}{i} = \frac{${L(r.n[0])}}{${L(r.u)}} = ${L(r.n[1], 2)}\,\mathrm{rpm}, \qquad \omega_1 = \frac{2\pi n_1}{60} = ${L(r.w[0], 2)}\,\mathrm{rad/s}`);
      S.eq(c.modoP === 'T' ? X`P_1 = T_1\,\omega_1 = ${LF(r.T1)} \cdot ${L(r.w[0], 2)} = ${LF(r.P1)}\,\mathrm{W} = ${L(r.P1 / 1000)}\,\mathrm{kW}` : X`T_1 = \frac{P_1}{\omega_1} = \frac{${LF(r.P1)}}{${L(r.w[0], 2)}} = ${LF(r.T1)}\,\mathrm{N\,m}`);
      S.eq(X`T_2 = T_1\, i\,\eta = ${LF(r.T1)} \cdot ${L(r.u)} \cdot ${L(c.eta)} = ${LF(r.T2)}\,\mathrm{N\,m}`);
      const dd = corr ? 'd_{w1}' : 'd_1';
      S.eq(X`v = \frac{\pi\, ${dd}\, n_1}{60\,000} = \frac{\pi \cdot ${L(r.dw[0])} \cdot ${L(r.n[0])}}{60\,000} = ${L(r.v)}\,\mathrm{m/s}`);

      S.P('Fuerzas en el diente');
      S.p('Se calculan en el punto primitivo. La tangencial transmite el par, la radial tiende a separar los ejes' + (hel ? ' y la axial la tienen que aguantar los rodamientos.' : '. En dientes rectos no hay fuerza axial.'));
      S.eq(X`F_t = \frac{2T_1}{${dd}} = \frac{2 \cdot ${LF(r.T1)} \cdot 1000}{${L(r.dw[0])}} = ${LF(r.Ft)}\,\mathrm{N}`);
      const aa = hel ? (corr ? '_{wt}' : '_t') : corr ? '_w' : '';
      S.eq(X`F_r = F_t\tan\alpha${aa} = ${LF(r.Ft)} \cdot \tan ${La(r.aw)} = ${LF(r.Fr)}\,\mathrm{N}`);
      if (hel) S.eq(corr ? X`F_a = \frac{2T_1}{d_1}\tan\beta = ${LF(r.Ft0)} \cdot \tan ${L(c.beta)}^\circ = ${LF(r.Fa)}\,\mathrm{N}` : X`F_a = F_t\tan\beta = ${LF(r.Ft)} \cdot \tan ${L(c.beta)}^\circ = ${LF(r.Fa)}\,\mathrm{N}`);
      S.eq(X`F_n = \sqrt{F_t^2 + F_r^2${hel ? ' + F_a^2' : ''}} = ${LF(r.Fn)}\,\mathrm{N}`);
      S.p('La rueda recibe las mismas fuerzas con sentido contrario.');

      S.P('Factores de carga');
      if (c.kv === 'manual') S.p(`El factor de velocidad lo has dado tú: $K_v = ${L(r.Kv)}$.`);
      else {
        S.p(`El factor de velocidad tiene en cuenta los choques entre dientes. Con el acabado «${KV[c.kv].n.toLowerCase()}» y $v$ en m/s:`);
        S.eq(X`K_v = ${KV[c.kv].t[0]} = ${KV[c.kv].t[1](L(r.v))} = ${L(r.Kv)}`);
      }
      S.eq(X`K = K_A\,K_v\,K_\beta = ${L(c.ka)} \cdot ${L(r.Kv)} \cdot ${L(c.kb)} = ${L(r.K)}`);
      S.p('$K_A$ es el factor de servicio (choques del motor y de la máquina) y $K_\\beta$ el reparto desigual de la carga a lo ancho del diente.');

      const Fr0 = corr ? "F_t'" : 'F_t';
      const notaF = corr ? ` Con dientes corregidos la norma usa la fuerza en el diámetro primitivo de tallado, $F_t' = 2T_1/d_1 = ${LF(r.Ft0)}$ N.` : '';
      if (c.met === 'lewis') {
        S.P('Flexión en el pie: ecuación de Lewis');
        S.p('El diente se trata como una viga en voladizo de igual resistencia. $Y$ es el factor de forma de Lewis para $\\alpha = 20^\\circ$ y altura completa, interpolado en la tabla.' + (hel ? ' En dientes helicoidales se entra con el número virtual de dientes $z_v = z/\\cos^3\\beta$.' : ''));
        if (hel) dos((i, n) => X`z_{v${n}} &= \frac{${z[i]}}{\cos^3 ${L(c.beta)}^\circ} = ${L(r.zv[i], 2)}`);
        S.eq(X`Y_1 = ${L(r.Y[0], 4)}, \qquad Y_2 = ${L(r.Y[1], 4)}`);
        dos((i, n) => X`\sigma_{F${n}} &= \frac{K\,F_t}{b\,${M}\,Y_${n}} = \frac{${L(r.K)} \cdot ${LF(r.Ft0)}}{${L(c.b)} \cdot ${L(m)} \cdot ${L(r.Y[i], 4)}} = ${LF(r.sF[i])}\,\mathrm{MPa}`);
        dos((i, n) => X`S_{F${n}} &= \frac{\sigma_{F\text{lim}${n}}}{\sigma_{F${n}}} = \frac{${LF(r.lF[i])}}{${LF(r.sF[i])}} = ${L(r.SF[i], 2)} ${r.SF[i] >= c.sfm ? '\\ge' : '<'} ${L(c.sfm)}`);
      } else {
        S.P('Flexión en el pie: ISO 6336 simplificado');
        S.p('Se supone la carga en la cabeza del diente. $Y_{Fa}$ depende de la forma del diente, $Y_{Sa}$ de la concentración de tensiones en el pie, $Y_\\varepsilon$ del recubrimiento' + (hel ? ' e $Y_\\beta$ de la hélice.' : '.') + notaF);
        if (hel) dos((i, n) => X`z_{n${n}} &= \frac{z_${n}}{\cos^2\beta_b\,\cos\beta} = ${L(r.zv[i], 2)}`);
        dos((i, n) => X`Y_{Fa${n}} &= ${L(r.form[i].YF)}, \quad Y_{Sa${n}} = ${L(r.form[i].YS)}`);
        S.eq(hel ? X`Y_\varepsilon = 0{,}25 + \frac{0{,}75\cos^2\beta_b}{\varepsilon_\alpha} = ${L(r.Ye)}, \qquad Y_\beta = 1 - \varepsilon_\beta\,\frac{\beta}{120^\circ} = ${L(r.Yb)}` : X`Y_\varepsilon = 0{,}25 + \frac{0{,}75}{\varepsilon_\alpha} = 0{,}25 + \frac{0{,}75}{${L(r.ea)}} = ${L(r.Ye)}`);
        if (hel && (r.eb > 1 || c.beta > 30)) S.p('En $Y_\\beta$ se toma como mucho $\\varepsilon_\\beta = 1$ y $\\beta = 30^\\circ$.');
        const yb = hel ? 'Y_\\beta' : '', ybn = hel ? ' \\cdot ' + L(r.Yb) : '';
        dos((i, n) => X`\sigma_{F${n}} &= \frac{K\,${Fr0}}{b\,${M}}\,Y_{Fa${n}}Y_{Sa${n}}Y_{\varepsilon}${yb} = \frac{${L(r.K)} \cdot ${LF(r.Ft0)}}{${L(c.b)} \cdot ${L(m)}} \cdot ${L(r.form[i].YF)} \cdot ${L(r.form[i].YS)} \cdot ${L(r.Ye)}${ybn} = ${LF(r.sF[i])}\,\mathrm{MPa}`);
        S.p('El límite del material se multiplica por $Y_{ST} = 2$, porque la norma lo mide en engranajes de ensayo que ya tienen concentración de tensiones:');
        dos((i, n) => X`S_{F${n}} &= \frac{2\,\sigma_{F\text{lim}${n}}}{\sigma_{F${n}}} = \frac{2 \cdot ${LF(c.mat[i].sf)}}{${LF(r.sF[i])}} = ${L(r.SF[i], 2)} ${r.SF[i] >= c.sfm ? '\\ge' : '<'} ${L(c.sfm)}`);
      }

      S.P('Presión superficial (Hertz)');
      S.p('Los flancos se tocan como dos cilindros. Si la presión es excesiva aparecen picaduras. La tensión es la misma en las dos ruedas.' + (c.met === 'iso' ? '' : ' Aquí se calcula en el punto primitivo.'));
      const iguales = c.mat[0].E === c.mat[1].E;
      S.eq(X`Z_E = \sqrt{\frac{1}{\pi\left(\frac{1-\nu^2}{E_1} + \frac{1-\nu^2}{E_2}\right)}} = ${L(r.ZE, 1)}\,\sqrt{\mathrm{MPa}}`);
      S.p(iguales ? `con $E_1 = E_2 = ${L(c.mat[0].E / 1000)}$ GPa y $\\nu = 0{,}3$.` : `con $E_1 = ${L(c.mat[0].E / 1000)}$ GPa, $E_2 = ${L(c.mat[1].E / 1000)}$ GPa y $\\nu = 0{,}3$.`);
      S.eq(hel ? X`Z_H = \sqrt{\frac{2\cos\beta_b\cos\alpha_{wt}}{\cos^2\alpha_t\,\sin\alpha_{wt}}} = ${L(r.ZH)}` : corr ? X`Z_H = \sqrt{\frac{2\cos\alpha_w}{\cos^2\alpha\,\sin\alpha_w}} = ${L(r.ZH)}` : X`Z_H = \sqrt{\frac{2}{\sin\alpha\,\cos\alpha}} = ${L(r.ZH)}`);
      let extra = '', extran = '';
      if (c.met === 'iso') {
        extra = 'Z_{\\varepsilon}' + (hel ? 'Z_\\beta' : ''); extran = ` \\cdot ${L(r.Ze)}` + (hel ? ` \\cdot ${L(r.Zb)}` : '');
        S.eq(!hel ? X`Z_\varepsilon = \sqrt{\frac{4 - \varepsilon_\alpha}{3}} = ${L(r.Ze)}` : (r.eb < 1 ? X`Z_\varepsilon = \sqrt{\frac{4 - \varepsilon_\alpha}{3}(1 - \varepsilon_\beta) + \frac{\varepsilon_\beta}{\varepsilon_\alpha}} = ${L(r.Ze)}` : X`Z_\varepsilon = \sqrt{\frac{1}{\varepsilon_\alpha}} = ${L(r.Ze)}`) + X`, \qquad Z_\beta = \frac{1}{\sqrt{\cos\beta}} = ${L(r.Zb)}`);
      }
      S.eq(X`\sigma_H = Z_E Z_H ${extra}\sqrt{\frac{K\,${Fr0}}{b\,d_1}\cdot\frac{i+1}{i}} = ${L(r.ZE, 1)} \cdot ${L(r.ZH)}${extran} \cdot \sqrt{\frac{${L(r.K)} \cdot ${LF(r.Ft0)}}{${L(c.b)} \cdot ${L(r.d[0])}}\cdot\frac{${L(r.u)}+1}{${L(r.u)}}} = ${LF(r.sH)}\,\mathrm{MPa}`);
      dos((i, n) => X`S_{H${n}} &= \frac{\sigma_{H\text{lim}${n}}}{\sigma_H} = \frac{${LF(c.mat[i].sh)}}{${LF(r.sH)}} = ${L(r.SH[i], 2)} ${r.SH[i] >= c.shm ? '\\ge' : '<'} ${L(c.shm)}`);
      const mF = Math.min(...r.SF) / c.sfm, mH = Math.min(...r.SH) / c.shm;
      S.p(r.ok ? 'El par cumple a flexión y a presión superficial.' : `El par no cumple a ${mF < 1 && mH < 1 ? 'flexión ni a presión superficial' : mF < 1 ? 'flexión' : 'presión superficial'}. Mira la tabla de módulos, o cambia el ancho o el material.`);

      // módulos normalizados con la misma proporción b/m
      const psi = c.b / m;
      const filas = MODULOS.map((q) => { const s = nucleo({ ...c, m: q, b: psi * q }); return { m: q, b: psi * q, d1: s.d[0], a: s.A, SF: Math.min(...s.SF), SH: Math.min(...s.SH), ok: s.ok }; });
      const k = filas.findIndex((q) => q.ok);
      r.mrec = k < 0 ? null : filas[k];
      const centro = k < 0 ? filas.length - 1 : k, ini = Math.max(0, Math.min(centro - 2, filas.length - 5));
      r.modulos = filas.slice(ini, ini + 5);
      S.P('Módulo necesario');
      S.p(`Se repite el cálculo con los módulos normalizados, manteniendo los dientes, el par, las velocidades y la proporción $b/${M} = ${L(psi, 2)}$.`);
      if (k > 0) S.p(`Con $${M} = ${L(filas[k - 1].m)}$ mm sale $S_F = ${L(filas[k - 1].SF, 2)}$ y $S_H = ${L(filas[k - 1].SH, 2)}$: no cumple.`);
      S.p(k < 0 ? 'Ningún módulo hasta 25 mm cumple. Hace falta otro material u otra relación.' : `Con $${M} = ${L(filas[k].m)}$ mm sale $S_F = ${L(filas[k].SF, 2)}$ y $S_H = ${L(filas[k].SH, 2)}$: es el menor módulo que cumple $S_F \\geq ${L(c.sfm)}$ y $S_H \\geq ${L(c.shm)}$.`);
      if (r.v > 20) av.push(`La velocidad tangencial (${N(r.v, 1)} m/s) es muy alta para este cálculo simplificado.`);
    }
    return Object.assign(r, { tipo: 'par', pasos: S.pasos, avisos: av, c });
  }

  // ---------- tren ordinario ----------
  function tren(c) {
    const E = c.et;
    if (!E.length) return { err: 'Añade al menos una etapa.' };
    for (let j = 0; j < E.length; j++) {
      const e = E[j];
      if (![e.a, e.b].every((q) => entero(q) && q >= 5 && q <= 400)) return { err: `Etapa ${j + 1}: los dientes deben ser enteros entre 5 y 400.` };
      if (!(e.m > 0) || e.m > 100) return { err: `Etapa ${j + 1}: el módulo debe ser mayor que cero.` };
      if (e.int && e.b < e.a + 8) return { err: `Etapa ${j + 1}: la corona interior necesita al menos 8 dientes más que el piñón.` };
    }
    if (!Number.isFinite(c.n1) || c.n1 === 0) return { err: 'Escribe la velocidad de entrada n₁ (distinta de cero).' };
    if (!(c.eta > 0 && c.eta <= 1)) return { err: 'El rendimiento por etapa debe estar entre 0 y 1.' };
    const conP = Number.isFinite(c.pot) && c.pot !== 0;
    if (conP && !(c.pot > 0)) return { err: 'La potencia o el par deben ser mayores que cero.' };
    const S = secciones(), av = [];
    const w1 = Math.abs(c.n1) * 2 * PI / 60, T1 = conP ? (c.modoP === 'T' ? c.pot : c.pot * 1000 / w1) : NaN;
    const ejes = [{ n: c.n1, T: T1, P: T1 * w1 }];
    let it = 1;
    const et = E.map((e, j) => {
      const s = e.int ? 1 : -1, i = s * e.b / e.a, p = ejes[j];
      it *= i;
      ejes.push({ n: p.n / i, T: p.T * Math.abs(i) * c.eta, P: p.P * c.eta });
      const loca = j > 0 && !e.int && !E[j - 1].int && E[j - 1].b === e.a && E[j - 1].m === e.m;
      return { ...e, i, loca, da: e.m * e.a, db: e.m * e.b, dist: e.m * (e.int ? e.b - e.a : e.a + e.b) / 2 };
    });
    const ne = et.length;

    S.P('Planteamiento');
    S.p('Los ejes son fijos y cada etapa es un par de engranajes. La conducida de una etapa y la motriz de la siguiente van en el mismo eje, así que giran a la misma velocidad. En cada engrane exterior cambia el sentido de giro (signo $-$); en uno interior se conserva (signo $+$).');
    S.p('Datos: ' + et.map((e, j) => `etapa ${j + 1}, $z_{${2 * j + 1}} = ${e.a}$ y $z_{${2 * j + 2}} = ${e.b}$${e.int ? ' (corona interior)' : ''}`).join('; ') + '.');
    S.P('Relación de transmisión de cada etapa');
    S.eq(X`\begin{aligned}${et.map((e, j) => X`i_${j + 1} &= ${e.int ? '+' : '-'}\frac{z_{${2 * j + 2}}}{z_{${2 * j + 1}}} = ${e.int ? '' : '-'}\frac{${e.b}}{${e.a}} = ${L(e.i, 4)}`).join('\\\\ ')}\end{aligned}`);
    et.forEach((e, j) => { if (e.loca) S.p(`La rueda conducida de la etapa ${j} es también la motriz de la ${j + 1} (${e.a} dientes en las dos): es una rueda loca. Sus dientes se simplifican al multiplicar, así que no cambia el valor de la relación total, solo el sentido de giro.`); });
    S.P('Relación total y velocidad de salida');
    if (ne > 1) S.eq(X`i = \frac{n_{\text{ent}}}{n_{\text{sal}}} = ${et.map((_, j) => 'i_' + (j + 1)).join('\\, ')} = ${et.map((e) => Lp(e.i, 4)).join(' \\cdot ')} = ${L(it, 4)}`);
    else S.eq(X`i = \frac{n_{\text{ent}}}{n_{\text{sal}}} = i_1 = ${L(it, 4)}`);
    S.eq(X`\begin{aligned}${ejes.slice(1).map((e, j) => X`n_{${j + 2}} &= \frac{n_{${j + 1}}}{i_${j + 1}} = \frac{${L(ejes[j].n, 2)}}{${Lp(et[j].i, 4)}} = ${L(e.n, 2)}\,\mathrm{rpm}`).join('\\\\ ')}\end{aligned}`);
    S.p(`Aquí $n_k$ es la velocidad del eje $k$. La salida gira en ${it > 0 ? 'el mismo sentido que' : 'sentido contrario a'} la entrada.`);
    if (conP) {
      S.P('Par y potencia en cada eje');
      S.eq(c.modoP === 'T' ? X`P_1 = T_1\,\omega_1 = ${LF(T1)} \cdot ${L(w1, 2)} = ${LF(T1 * w1)}\,\mathrm{W}` : X`T_1 = \frac{P_1}{\omega_1} = \frac{${LF(T1 * w1)}}{${L(w1, 2)}} = ${LF(T1)}\,\mathrm{N\,m}`);
      S.eq(X`\begin{aligned}${ejes.slice(1).map((e, j) => X`T_{${j + 2}} &= T_{${j + 1}}\,|i_${j + 1}|\,\eta = ${LF(ejes[j].T)} \cdot ${L(Math.abs(et[j].i), 4)} \cdot ${L(c.eta)} = ${LF(e.T)}\,\mathrm{N\,m}`).join('\\\\ ')}\end{aligned}`);
      S.eq(X`P_{\text{sal}} = P_1\,\eta^{${ne}} = ${LF(ejes[0].P)} \cdot ${L(c.eta)}^{${ne}} = ${LF(ejes[ne].P)}\,\mathrm{W}`);
      et.forEach((e, j) => { e.Ft = 2000 * ejes[j].T / e.da; e.Fr = e.Ft * Math.tan(20 * RAD); });
      S.p('Fuerza tangencial en cada engrane, con dientes rectos:');
      S.eq(X`\begin{aligned}${et.map((e, j) => X`F_{t,${j + 1}} &= \frac{2T_{${j + 1}}}{m\,z_{${2 * j + 1}}} = \frac{2 \cdot ${LF(ejes[j].T)} \cdot 1000}{${L(e.m)} \cdot ${e.a}} = ${LF(e.Ft)}\,\mathrm{N}`).join('\\\\ ')}\end{aligned}`);
    }
    S.P('Distancias entre ejes');
    S.eq(X`\begin{aligned}${et.map((e, j) => X`a_${j + 1} &= \frac{m\,(z_{${2 * j + 2}} ${e.int ? '-' : '+'} z_{${2 * j + 1}})}{2} = \frac{${L(e.m)} \cdot (${e.b} ${e.int ? '-' : '+'} ${e.a})}{2} = ${L(e.dist)}\,\mathrm{mm}`).join('\\\\ ')}\end{aligned}`);
    et.forEach((e, j) => {
      if (Math.max(e.b / e.a, e.a / e.b) > 8) av.push(`Etapa ${j + 1}: una relación de ${N(Math.max(e.b / e.a, e.a / e.b), 1)} en una sola etapa es muy grande. Lo normal es no pasar de 6 u 8.`);
      if (Math.min(e.a, e.b) < 17) av.push(`Etapa ${j + 1}: con ${Math.min(e.a, e.b)} dientes habría socavado sin corregir el dentado.`);
    });
    return { tipo: 'tren', et, ejes, i: it, conP, pasos: S.pasos, avisos: av, c };
  }

  // ---------- tren planetario ----------
  const MIEM = { s: 'Sol', r: 'Corona', c: 'Portasatélites' }, ART = { s: 'el sol', r: 'la corona', c: 'el portasatélites' };
  function plan(c) {
    const { zs, zr, N: np } = c;
    if (![zs, zr].every((q) => entero(q) && q >= 5 && q <= 400)) return { err: 'Los dientes del sol y de la corona deben ser enteros entre 5 y 400.' };
    const zp = (zr - zs) / 2;
    if (!(zp >= 5)) return { err: 'La corona debe tener al menos 10 dientes más que el sol para que quepan los satélites.' };
    if (!entero(zp)) return { err: `Con z del sol = ${zs} y z de la corona = ${zr}, el satélite tendría ${fmt(zp, 1)} dientes. La diferencia debe ser par.` };
    if (!(entero(np) && np >= 1 && np <= 8)) return { err: 'El número de satélites debe ser un entero entre 1 y 8.' };
    if (!(c.m > 0)) return { err: 'El módulo debe ser mayor que cero.' };
    const con = ['s', 'r', 'c'].filter((k) => k !== c.inc), n = {};
    for (const k of con) { n[k] = c.n[k]; if (!Number.isFinite(n[k])) return { err: `Escribe la velocidad ${('de ' + ART[k]).replace('de el', 'del')} (0 si está parado).` }; }
    if (con.every((k) => n[k] === 0)) return { err: 'Las dos velocidades conocidas son cero: el tren está parado.' };
    const R = zr / zs, S = secciones(), av = [];
    if (c.inc === 's') n.s = n.c * (1 + R) - R * n.r; else if (c.inc === 'r') n.r = (n.c * (1 + R) - n.s) / R; else n.c = (n.s + R * n.r) / (1 + R);
    for (const k in n) if (Math.abs(n[k]) < 1e-9) n[k] = 0;
    n.p = n.c - (n.s - n.c) * zs / zp;
    const V = { s: 'n_s', r: 'n_r', c: 'n_c' }, U = '\\,\\mathrm{rpm}';

    S.P('Geometría y condiciones de montaje');
    S.p('El sol, los satélites y la corona tienen el mismo módulo. Como el sol y la corona son coaxiales, $z_r = z_s + 2z_p$:');
    S.eq(X`z_p = \frac{z_r - z_s}{2} = \frac{${zr} - ${zs}}{2} = ${zp}`);
    const mont = (zs + zr) / np, okM = entero(mont);
    S.p(`Para montar ${np} satélites repartidos por igual, $(z_s + z_r)/N$ debe ser entero:`);
    S.eq(X`\frac{z_s + z_r}{N} = \frac{${zs} + ${zr}}{${np}} = ${L(mont)}`);
    S.p(okM ? 'Es entero: se pueden montar equidistantes.' : 'No es entero: con ese número de satélites no encajan a la misma distancia unos de otros.');
    let okV = true;
    if (np > 1) {
      const izq = (zs + zp) * Math.sin(PI / np); okV = izq > zp + 2;
      S.p('Para que dos satélites vecinos no se toquen:');
      S.eq(X`(z_s + z_p)\sin\frac{180^\circ}{N} = ${zs + zp} \cdot \sin\frac{180^\circ}{${np}} = ${L(izq, 2)} ${okV ? '>' : '\\le'} z_p + 2 = ${zp + 2}`);
    }
    if (!okM) av.push(`Con ${np} satélites no se pueden montar equidistantes: (zs + zr)/N debe ser entero.`);
    if (!okV) av.push('Los satélites vecinos chocan entre sí. Pon menos satélites o más dientes en el sol.');
    if (Math.min(zs, zp) < 17) av.push(`Con ${Math.min(zs, zp)} dientes habría socavado sin corregir el dentado.`);

    S.P('Ecuación de Willis');
    S.p('Un observador que gira con el portasatélites ve un tren ordinario: el sol mueve al satélite y el satélite a la corona. En ese sistema las velocidades son relativas a $n_c$:');
    S.eq(X`\frac{n_s - n_c}{n_r - n_c} = \left(-\frac{z_p}{z_s}\right)\left(+\frac{z_r}{z_p}\right) = -\frac{z_r}{z_s} = -\frac{${zr}}{${zs}} = ${L(-R, 4)}`);
    S.p('Los dientes del satélite se simplifican. Quitando denominadores:');
    S.eq(X`z_s\,n_s + z_r\,n_r = (z_s + z_r)\,n_c`);
    S.P('Velocidades');
    S.p('Datos: ' + con.map((k) => `$${V[k]} = ${L(n[k])}$ rpm${n[k] === 0 ? (k === 'r' ? ' (parada)' : ' (parado)') : ''}`).join(' y ') + '.');
    if (c.inc === 's') S.eq(X`n_s = \frac{(z_s + z_r)\,n_c - z_r\,n_r}{z_s} = \frac{${zs + zr} \cdot ${Lp(n.c)} - ${zr} \cdot ${Lp(n.r)}}{${zs}} = ${L(n.s)}${U}`);
    if (c.inc === 'r') S.eq(X`n_r = \frac{(z_s + z_r)\,n_c - z_s\,n_s}{z_r} = \frac{${zs + zr} \cdot ${Lp(n.c)} - ${zs} \cdot ${Lp(n.s)}}{${zr}} = ${L(n.r)}${U}`);
    if (c.inc === 'c') S.eq(X`n_c = \frac{z_s\,n_s + z_r\,n_r}{z_s + z_r} = \frac{${zs} \cdot ${Lp(n.s)} + ${zr} \cdot ${Lp(n.r)}}{${zs + zr}} = ${L(n.c)}${U}`);
    S.p('Velocidad absoluta de los satélites, con el engrane entre sol y satélite:');
    S.eq(X`n_p = n_c - (n_s - n_c)\,\frac{z_s}{z_p} = ${L(n.c)} - (${L(n.s)} - ${Lp(n.c)}) \cdot \frac{${zs}}{${zp}} = ${L(n.p)}${U}`);
    const fijo = con.find((k) => n[k] === 0), ent = con.find((k) => n[k] !== 0);
    let i = NaN;
    if (fijo && n[c.inc] !== 0) {
      i = n[ent] / n[c.inc];
      S.P('Relación de transmisión');
      S.p(`Entra por ${ART[ent]}, sale por ${ART[c.inc]} y ${ART[fijo]} está ${fijo === 'r' ? 'parada' : 'parado'}:`);
      S.eq(X`i = \frac{${V[ent]}}{${V[c.inc]}} = \frac{${L(n[ent])}}{${L(n[c.inc])}} = ${L(i, 4)}`);
      S.p(`${Math.abs(i) > 1 ? 'Reduce' : 'Multiplica'} la velocidad y la salida gira en ${i > 0 ? 'el mismo sentido que' : 'sentido contrario a'} la entrada.`);
    }
    let T = null, P = null;
    if (Number.isFinite(c.T) && c.T !== 0) {
      // sin pérdidas: Ts : Tr : Tc = 1 : R : −(1 + R)
      const base = { s: 1, r: R, c: -(1 + R) }, k = c.T / base[c.mt];
      T = { s: k, r: k * R, c: -k * (1 + R) }; P = {};
      for (const q in T) P[q] = T[q] * n[q] * 2 * PI / 60;
      S.P('Pares sin pérdidas');
      S.p('El satélite está en equilibrio, así que recibe la misma fuerza tangencial del sol y de la corona. Los pares exteriores son proporcionales a los dientes y suman cero:');
      S.eq(X`\frac{T_s}{z_s} = \frac{T_r}{z_r} = -\frac{T_c}{z_s + z_r}`);
      S.eq(X`T_s = ${LF(T.s)}\,\mathrm{N\,m}, \qquad T_r = ${LF(T.r)}\,\mathrm{N\,m}, \qquad T_c = ${LF(T.c)}\,\mathrm{N\,m}`);
      S.p(`Potencias $P = T\\,\\omega$: ${['s', 'r', 'c'].map((q) => `$P_${q} = ${LF(P[q])}$ W`).join(', ')}. Una potencia positiva entra en el tren y una negativa sale; la suma es cero.`);
    }
    return { tipo: 'plan', zs, zr, zp, N: np, m: c.m, n, i, T, P, okM, okV, fijo, ent, inc: c.inc, d: { s: c.m * zs, p: c.m * zp, r: c.m * zr }, pasos: S.pasos, avisos: av, c };
  }

  // ---------- contorno del diente (para dibujar) ----------
  // Puntos [r, ángulo] de medio diente, del pie a la cabeza, con el diente centrado en ángulo 0
  function perfil(o) {
    const { ra, rf, rb, psi, at } = o, h = (r) => psi + inv(at) - (r > rb ? inv(Math.acos(rb / r)) : 0);
    const r0 = Math.max(rb, rf), p = [], n = 7;
    if (rf < rb) p.push([rf, h(rb)]);
    for (let i = 0; i <= n; i++) { const r = r0 + (ra - r0) * (i / n) ** 1.4; p.push([r, Math.max(0, h(r))]); }
    return p;
  }
  // Contorno completo como lista de puntos cartesianos (y hacia arriba)
  function contorno(z, o, desde = 0, hasta = z) {
    const p = perfil(o), out = [], paso = 2 * PI / z, pt = (r, a) => out.push([r * Math.cos(a), r * Math.sin(a)]);
    for (let k = desde; k < hasta; k++) {
      const c = k * paso;
      for (const [r, h] of p) pt(r, c - h);
      pt(o.ra, c);
      for (let i = p.length - 1; i >= 0; i--) pt(p[i][0], c + p[i][1]);
      pt(o.rf, c + paso / 2);
    }
    return out;
  }
  const estandar = (z, m, interior) => ({ at: 20 * RAD, rb: z * m * Math.cos(20 * RAD) / 2, psi: PI / 2 / z, ra: z * m / 2 + (interior ? 1.25 : 1) * m, rf: z * m / 2 - (interior ? 1 : 1.25) * m });

  // ---------- LaTeX completo para copiar ----------
  function latex(sol, titulo) {
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb}', '\\begin{document}', ''];
    for (const s of sol.pasos) {
      out.push('\\section*{' + s.t + '}');
      for (const b of s.b) out.push(b.p ? b.p.split('$').map((t, i) => (i % 2 ? t : t.replace(/(^|[^\\])%/g, '$1\\%'))).join('$') + '\n' : '\\[ ' + b.eq + ' \\]\n');
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Engranajes = { par, tren, plan, nucleo, formaISO, yLewis, inv, invInversa, contorno, estandar, latex, fmt, N, F, MAT, KV, MODULOS, MIEM };
})(typeof window !== 'undefined' ? window : globalThis);
