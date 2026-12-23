// Vibraciones de un grado de libertad: libres, amortiguadas y forzadas.
// Sin DOM: calcula la respuesta x(t) y las curvas en frecuencia, y escribe la resolución
// paso a paso en LaTeX. Todo se calcula en SI. Se puede cargar en Node para probar.
(function (g) {
  const X = String.raw;
  const PI = Math.PI, RAD = PI / 180;

  // ---------- formato ----------
  // n cifras significativas, sin ceros de relleno; notación científica si es muy grande o muy pequeño
  function partes(x, n) {
    const a = Math.abs(x);
    if (a < 1e-12) return ['0', 0];
    if (a >= 1e6 || a < 1e-3) {
      const [m, e] = x.toExponential(n - 1).split('e');
      return [String(parseFloat(m)), +e];
    }
    const d = Math.max(0, n - 1 - Math.floor(Math.log10(a)));
    const s = x.toFixed(d);
    return [d ? s.replace(/\.?0+$/, '') : s, 0];
  }
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function N(x, n = 4) {
    if (!isFinite(x)) return x > 0 ? '∞' : '—';
    const [m, e] = partes(x, n);
    return m.replace('.', ',').replace('-', '−') + (e ? '·10' + String(e).split('').map((c) => SUP[c]).join('') : '');
  }
  function L(x, n = 4) {
    if (!isFinite(x)) return '\\infty';
    const [m, e] = partes(x, n);
    return m.replace('.', '{,}') + (e ? `\\cdot 10^{${e}}` : '');
  }
  const Lp = (x) => (x < 0 && L(x) !== '0' ? `(${L(x)})` : L(x)); // con paréntesis si es negativo
  const mas = (x) => (x < 0 ? '- ' : '+ ') + L(Math.abs(x)); // segundo sumando, con su signo
  const ang = (a) => X`${L(a)}\ \mathrm{rad} = ${L(a / RAD)}^\circ`;

  const LU = { mm: 1e-3, cm: 1e-2, m: 1 };
  const KU = { 'N/m': 1, 'kN/m': 1e3, 'N/mm': 1e3 };
  const WU = { 'rad/s': 1, Hz: 2 * PI, rpm: PI / 30 };
  const TXK = { 'N/m': '\\mathrm{N/m}', 'kN/m': '\\mathrm{kN/m}', 'N/mm': '\\mathrm{N/mm}' };
  const REG = { sin: 'Sin amortiguar', sub: 'Subamortiguado', crit: 'Crítico', sobre: 'Sobreamortiguado' };

  // ---------- cálculo ----------
  function regimen(z) { return z < 1e-12 ? 'sin' : Math.abs(z - 1) < 1e-6 ? 'crit' : z < 1 ? 'sub' : 'sobre'; }

  // Solución de m·x¨ + c·x˙ + k·x = 0 con x(0) = x0 y x˙(0) = v0. f(t) da [x, v]
  function homogenea(wn, z, x0, v0) {
    const tipo = regimen(z);
    if (tipo === 'crit') {
      const A = x0, B = v0 + wn * x0;
      return { tipo, A, B, f: (t) => { const e = Math.exp(-wn * t), p = A + B * t; return [p * e, (B - wn * p) * e]; } };
    }
    if (tipo === 'sobre') {
      const q = Math.sqrt(z * z - 1), s1 = -wn / (z + q), s2 = -wn * (z + q);
      const A = (v0 - s2 * x0) / (s1 - s2), B = x0 - A;
      return { tipo, A, B, s1, s2, f: (t) => { const a = A * Math.exp(s1 * t), b = B * Math.exp(s2 * t); return [a + b, s1 * a + s2 * b]; } };
    }
    const sg = z * wn, wd = wn * Math.sqrt(1 - z * z), S = (v0 + sg * x0) / wd;
    const A = Math.hypot(x0, S), ph = A < 1e-300 ? 0 : Math.atan2(S, x0);
    return { tipo, A, S, ph, wd, sg, f: (t) => { const e = A * Math.exp(-sg * t), th = wd * t - ph; return [e * Math.cos(th), e * (-sg * Math.cos(th) - wd * Math.sin(th))]; } };
  }

  // Curvas en frecuencia. M: X/δst · R: MX/(m0·e) o Z/Y · T: transmisibilidad o X/Y
  function curva(tipo, r, z) {
    const D = Math.hypot(1 - r * r, 2 * z * r);
    return (tipo === 'M' ? 1 : tipo === 'R' ? r * r : Math.hypot(1, 2 * z * r)) / D;
  }
  function pico(tipo, z) {
    if (z < 1e-12) return { r: 1, v: Infinity };
    let r;
    if (tipo === 'T') r = Math.sqrt(Math.sqrt(1 + 8 * z * z) - 1) / (2 * z);
    else { if (2 * z * z >= 1) return null; r = Math.sqrt(1 - 2 * z * z); if (tipo === 'R') r = 1 / r; }
    return { r, v: curva(tipo, r, z) };
  }
  const desfase = (r, z, base) => (base ? Math.atan2(2 * z * r ** 3, 1 - r * r + (2 * z * r) ** 2) : Math.atan2(2 * z * r, 1 - r * r));

  function secciones() {
    const pasos = [];
    let sec = null;
    return { pasos, P: (t) => { sec = { t, b: [] }; pasos.push(sec); }, p: (s) => sec.b.push({ p: s }), eq: (s) => sec.b.push({ eq: s }) };
  }

  // ---------- rigidez y amortiguamiento a partir de lo que se conozca ----------
  function rigidez(c, S) {
    const kN = KU[c.ku], uk = TXK[c.ku], pos = (...v) => v.every((x) => isFinite(x) && x > 0);
    let k, dst = NaN;
    if (c.kt === 'k') { if (!pos(c.k)) return { err: 'La rigidez k debe ser un número mayor que cero.' }; k = c.k * kN; }
    else if (c.kt === 'dst') { if (!pos(c.dst)) return { err: 'La deflexión estática debe ser mayor que cero.' }; dst = c.dst * LU[c.lu]; k = c.m * 9.81 / dst; }
    else if (c.kt === 'par' || c.kt === 'ser') {
      const ks = [c.k1, c.k2]; if (!Number.isNaN(c.k3)) ks.push(c.k3);
      if (!pos(...ks)) return { err: 'Escribe al menos k₁ y k₂, mayores que cero.' };
      k = (c.kt === 'par' ? ks.reduce((a, b) => a + b, 0) : 1 / ks.reduce((a, b) => a + 1 / b, 0)) * kN;
      c.ks = ks;
    } else { if (!pos(c.E, c.I, c.L)) return { err: 'E, I y L de la viga deben ser mayores que cero.' }; k = (c.kt === 'vol' ? 3 : 48) * c.E * 1e9 * c.I * 1e-8 / c.L ** 3; }
    const escribir = () => {
      if (c.kt === 'k') { if (kN !== 1) S.eq(X`k = ${L(c.k)}\,${uk} = ${L(k)}\,\mathrm{N/m}`); return; }
      S.P('Rigidez equivalente');
      if (c.kt === 'dst') {
        S.p('En reposo, el muelle aguanta el peso con una deflexión $\\delta_{st}$, así que $k\\,\\delta_{st} = m\\,g$:');
        S.eq(X`k = \frac{m\,g}{\delta_{st}} = \frac{${L(c.m)} \cdot 9{,}81}{${L(dst)}} = ${L(k)}\,\mathrm{N/m}`);
      } else if (c.kt === 'par') {
        S.p('Muelles en paralelo: todos se deforman lo mismo y las fuerzas se suman.');
        S.eq(X`k_{eq} = ${c.ks.map((_, i) => `k_${i + 1}`).join(' + ')} = ${c.ks.map((x) => L(x)).join(' + ')} = ${L(k / kN)}\,${uk}` + (kN !== 1 ? X` = ${L(k)}\,\mathrm{N/m}` : ''));
      } else if (c.kt === 'ser') {
        S.p('Muelles en serie: por todos pasa la misma fuerza y las deformaciones se suman.');
        S.eq(X`\frac{1}{k_{eq}} = ${c.ks.map((_, i) => X`\frac{1}{k_${i + 1}}`).join(' + ')} = ${c.ks.map((x) => X`\frac{1}{${L(x)}}`).join(' + ')} \quad\Rightarrow\quad k_{eq} = ${L(k / kN)}\,${uk}` + (kN !== 1 ? X` = ${L(k)}\,\mathrm{N/m}` : ''));
      } else {
        const n = c.kt === 'vol' ? 3 : 48;
        S.p(c.kt === 'vol' ? 'Masa en el extremo de una viga en voladizo. La flecha en el extremo es $\\delta = \\dfrac{F L^3}{3EI}$ y la rigidez es $k = F/\\delta$ (se desprecia la masa de la viga):' : 'Masa en el centro de una viga biapoyada. La flecha en el centro es $\\delta = \\dfrac{F L^3}{48EI}$ y la rigidez es $k = F/\\delta$ (se desprecia la masa de la viga):');
        S.eq(X`k = \frac{${n}\,E\,I}{L^3} = \frac{${n} \cdot ${L(c.E)}\cdot 10^{9} \cdot ${L(c.I)}\cdot 10^{-8}}{${L(c.L)}^3} = ${L(k)}\,\mathrm{N/m}`);
      }
    };
    return { k, escribir };
  }
  function amortiguamiento(c, k, wn) {
    const cc = 2 * Math.sqrt(k * c.m);
    if (c.modo === 'lib') return { c: 0, z: 0, cc };
    if (c.ct === 'c') { if (!(c.c >= 0) || !isFinite(c.c)) return { err: 'El amortiguamiento c debe ser un número mayor o igual que cero.' }; return { c: c.c, z: c.c / cc, cc }; }
    if (c.ct === 'z') { if (!(c.z >= 0) || !isFinite(c.z)) return { err: 'El factor ζ debe ser un número mayor o igual que cero (0,05 es un 5 %).' }; return { c: c.z * cc, z: c.z, cc }; }
    if (!(c.x1 > 0 && c.xn > 0 && c.x1 > c.xn) || !isFinite(c.x1)) return { err: 'Las amplitudes medidas deben ser positivas y la primera, mayor que la última.' };
    if (!(Number.isInteger(c.n) && c.n > 0)) return { err: 'El número de ciclos n debe ser un entero mayor que cero.' };
    const d = Math.log(c.x1 / c.xn) / c.n, z = d / Math.sqrt(4 * PI * PI + d * d);
    return { c: z * cc, z, cc, d };
  }

  // ---------- resolución ----------
  function resolver(c) {
    const forz = c.modo === 'for', S = secciones(), avisos = [];
    const lu = LU[c.lu], u = `\\mathrm{${c.lu}}`, uv = `\\mathrm{${c.lu}/s}`, ua = `\\mathrm{${c.lu}/s^2}`;
    const Q = (x) => L(x / lu), Qp = (x) => Lp(x / lu); // longitudes en la unidad elegida
    if (!(c.m > 0) || !isFinite(c.m)) return { err: 'La masa m debe ser un número mayor que cero.' };
    if (!isFinite(c.x0) || !isFinite(c.v0)) return { err: 'El desplazamiento y la velocidad iniciales deben ser números.' };
    if (!Number.isNaN(c.t) && !(c.t >= 0 && isFinite(c.t))) return { err: 'El instante t debe ser un número mayor o igual que cero.' };
    if (!Number.isNaN(c.tf) && !(c.tf > 0 && isFinite(c.tf))) return { err: 'El tiempo de la gráfica debe ser mayor que cero.' };
    const m = c.m, x0 = c.x0 * lu, v0 = c.v0 * lu;
    const R = rigidez(c, S); if (R.err) return R;
    const k = R.k, wn = Math.sqrt(k / m), fn = wn / (2 * PI), T = 1 / fn;
    const A = amortiguamiento(c, k, wn); if (A.err) return A;
    const z = A.z, cv = A.c, reg = regimen(z);
    const s = { modo: c.modo, exc: forz ? c.exc : '', m, k, c: cv, z, cc: A.cc, wn, fn, T, reg, regTxt: REG[reg], lu, x0, v0, avisos, pasos: S.pasos };

    // excitación
    let w = NaN, r = NaN, Feq = 0;
    const cos = c.fn !== 'sin', TF = cos ? '\\cos' : '\\sin';
    if (forz) {
      if (!(c.w > 0) || !isFinite(c.w)) return { err: 'La frecuencia de la excitación debe ser mayor que cero.' };
      w = c.w * WU[c.wu]; r = w / wn;
      if (Math.abs(r - 1) < 1e-9) { r = 1; w = wn; }
      if (c.exc === 'f') { if (!isFinite(c.F0) || c.F0 < 0) return { err: 'La fuerza F₀ debe ser un número mayor o igual que cero.' }; Feq = c.F0; }
      else if (c.exc === 'd') {
        if (!(c.m0 > 0 && c.e > 0 && isFinite(c.m0) && isFinite(c.e))) return { err: 'La masa desequilibrada m₀ y la excentricidad e deben ser mayores que cero.' };
        if (c.m0 >= m) return { err: 'La masa desequilibrada m₀ forma parte de la masa total m, así que debe ser menor.' };
        Feq = c.m0 * c.e * 1e-3 * w * w;
      } else { if (!isFinite(c.Y) || c.Y < 0) return { err: 'La amplitud Y de la base debe ser un número mayor o igual que cero.' }; s.Y = c.Y * lu; Feq = s.Y * Math.hypot(k, cv * w); }
      if (!Number.isNaN(c.tr) && !(c.tr > 0 && c.tr < 100)) return { err: 'La transmisibilidad deseada debe estar entre 0 y 100 %.' };
    }
    const reso = forz && r === 1 && reg === 'sin';

    // --- datos y ecuación del movimiento
    S.P('Datos y ecuación del movimiento');
    S.p('$x$ se mide desde la posición de equilibrio estático, así que el peso no aparece en la ecuación. Con la segunda ley de Newton sobre la masa:');
    S.eq(!forz ? (reg === 'sin' ? X`m\,\ddot{x} + k\,x = 0` : X`m\,\ddot{x} + c\,\dot{x} + k\,x = 0`)
      : c.exc === 'f' ? X`m\,\ddot{x} + c\,\dot{x} + k\,x = F_0 ${TF} \omega t`
        : c.exc === 'd' ? X`m\,\ddot{x} + c\,\dot{x} + k\,x = m_0\,e\,\omega^2 ${TF} \omega t`
          : X`m\,\ddot{x} + c\,(\dot{x} - \dot{y}) + k\,(x - y) = 0, \qquad y = Y ${TF} \omega t`);
    S.eq(X`m = ${L(m)}\,\mathrm{kg}, \qquad x_0 = ${Q(x0)}\,${u}, \qquad \dot{x}_0 = ${Q(v0)}\,${uv}`);
    R.escribir();

    // --- frecuencia natural
    S.P('Frecuencia natural');
    S.eq(X`\omega_n = \sqrt{\frac{k}{m}} = \sqrt{\frac{${L(k)}}{${L(m)}}} = ${L(wn)}\,\mathrm{rad/s}`);
    S.eq(X`f_n = \frac{\omega_n}{2\pi} = ${L(fn)}\,\mathrm{Hz}, \qquad T_n = \frac{1}{f_n} = ${L(T)}\,\mathrm{s}`);

    // --- amortiguamiento
    if (c.modo !== 'lib') {
      S.P('Factor de amortiguamiento');
      if (c.ct === 'd') {
        S.p(`De la medida, la amplitud baja de $${L(c.x1)}$ a $${L(c.xn)}\\,${u}$ en $n = ${c.n}$ ciclos. El decremento logarítmico es:`);
        S.eq(X`\delta = \frac{1}{n}\ln\frac{x_1}{x_{n+1}} = \frac{1}{${c.n}}\ln\frac{${L(c.x1)}}{${L(c.xn)}} = ${L(A.d)}`);
        S.eq(X`\zeta = \frac{\delta}{\sqrt{4\pi^2 + \delta^2}} = \frac{${L(A.d)}}{\sqrt{4\pi^2 + ${L(A.d)}^2}} = ${L(z)}`);
      }
      S.eq(X`c_c = 2\sqrt{k\,m} = 2\,m\,\omega_n = 2 \cdot ${L(m)} \cdot ${L(wn)} = ${L(A.cc)}\,\mathrm{N\,s/m}`);
      S.eq(c.ct === 'c' ? X`\zeta = \frac{c}{c_c} = \frac{${L(cv)}}{${L(A.cc)}} = ${L(z)}` : X`c = \zeta\,c_c = ${L(z)} \cdot ${L(A.cc)} = ${L(cv)}\,\mathrm{N\,s/m}`);
      S.p({
        sin: '$\\zeta = 0$: no hay amortiguamiento y la vibración libre no se apaga.',
        sub: '$\\zeta < 1$: sistema subamortiguado. Oscila y la amplitud va bajando.',
        crit: '$\\zeta = 1$: amortiguamiento crítico. Es la vuelta al equilibrio más rápida sin oscilar.',
        sobre: '$\\zeta > 1$: sistema sobreamortiguado. Vuelve al equilibrio sin oscilar, más despacio que con el amortiguamiento crítico.',
      }[reg]);
      if (reg === 'sub') {
        s.wd = wn * Math.sqrt(1 - z * z); s.Td = 2 * PI / s.wd; s.dl = 2 * PI * z / Math.sqrt(1 - z * z);
        S.eq(X`\omega_d = \omega_n\sqrt{1 - \zeta^2} = ${L(wn)}\sqrt{1 - ${L(z)}^2} = ${L(s.wd)}\,\mathrm{rad/s}, \qquad T_d = \frac{2\pi}{\omega_d} = ${L(s.Td)}\,\mathrm{s}`);
      }
    }

    // --- solución
    let xp = () => [0, 0], H;
    if (!forz) {
      H = homogenea(wn, z, x0, v0);
      escribirLibre();
    } else escribirForzada();
    s.H = H; s.w = w; s.r = r; s.reso = reso; s.cos = cos; s.Feq = Feq;
    s.perm = (t) => xp(t); s.trans = (t) => H.f(t);
    const base = (t) => (forz && c.exc === 'b' ? [s.Y * (cos ? Math.cos(w * t) : Math.sin(w * t)), s.Y * w * (cos ? -Math.sin(w * t) : Math.cos(w * t))] : [0, 0]);
    s.base = base;
    s.fuerza = (t) => (forz && c.exc !== 'b' ? Feq * (cos ? Math.cos(w * t) : Math.sin(w * t)) : 0);
    s.f = (t) => {
      const h = H.f(t), p = xp(t), y = base(t), x = h[0] + p[0], v = h[1] + p[1];
      return [x, v, (s.fuerza(t) - cv * (v - y[1]) - k * (x - y[0])) / m];
    };

    // --- instante pedido
    if (!Number.isNaN(c.t)) {
      const [x, v, a] = s.f(c.t);
      s.inst = { t: c.t, x, v, a };
      S.P(`Posición, velocidad y aceleración en t = ${N(c.t)} s`);
      S.p('Se sustituye $t$ en $x(t)$ y en sus derivadas. Los argumentos del seno y del coseno van en radianes.');
      S.eq(X`x(${L(c.t)}) = ${Q(x)}\,${u}, \qquad \dot{x}(${L(c.t)}) = ${Q(v)}\,${uv}, \qquad \ddot{x}(${L(c.t)}) = ${Q(a)}\,${ua}`);
    }

    // --- ventana de tiempo de la gráfica
    const wmax = Math.max(wn, forz ? w : 0), Tl = 2 * PI / (forz ? Math.min(w, wn) : wn);
    let tf;
    if (!Number.isNaN(c.tf)) { tf = c.tf; if (tf * wmax > 400 * PI) { tf = 400 * PI / wmax; avisos.push('La gráfica se corta a 200 ciclos para que se pueda leer.'); } }
    else {
      const lento = H.tipo === 'sobre' ? -H.s1 : z * wn;
      if (reso) tf = 10 * T;
      else if (reg === 'sin') tf = forz ? Math.max(6 * Tl, Math.min(4 * PI / Math.abs(w - wn), 40 * 2 * PI / wmax)) : 4 * T;
      else tf = Math.max((forz ? 6 : reg === 'sub' ? 4 : 1) * Tl, Math.min((forz ? 5 : 4) / lento, (forz ? 40 : 15) * Tl));
      if (!isNaN(c.t)) tf = Math.max(tf, Math.min(c.t * 1.1, 200 * PI / wmax));
    }
    s.tf = tf; s.muestras = Math.round(Math.min(6000, Math.max(500, tf * wmax / (2 * PI) * 40)));
    s.wmax = wmax;
    return s;

    // x(t) de la parte libre, en LaTeX
    function texH(h) {
      if (h.tipo === 'crit') return X`\left(${Q(h.A)} ${mas(h.B / lu)}\,t\right) e^{-${L(wn)}\,t}`;
      if (h.tipo === 'sobre') return X`${Q(h.A)}\,e^{${L(h.s1)}\,t} ${mas(h.B / lu)}\,e^{${L(h.s2)}\,t}`;
      const e = h.sg > 0 ? X`\,e^{-${L(h.sg)}\,t}` : '';
      return X`${Q(h.A)}${e}\cos(${L(h.wd)}\,t ${mas(-h.ph)})`;
    }
    // constantes de la parte libre a partir de a = x(0) y b = x˙(0)
    function constantes(a, b, na, nb) {
      if (H.tipo === 'crit') {
        S.eq(X`A = ${na} = ${Q(a)}\,${u}, \qquad B = ${nb} + \omega_n\,${na} = ${Q(b)} + ${L(wn)} \cdot ${Qp(a)} = ${Q(H.B)}\,${uv}`);
      } else if (H.tipo === 'sobre') {
        S.eq(X`s_{1,2} = -\zeta\omega_n \pm \omega_n\sqrt{\zeta^2 - 1} \quad\Rightarrow\quad s_1 = ${L(H.s1)}\,\mathrm{s^{-1}}, \qquad s_2 = ${L(H.s2)}\,\mathrm{s^{-1}}`);
        S.eq(X`A = \frac{${nb} - s_2\,${na}}{s_1 - s_2} = \frac{${Q(b)} - ${Lp(H.s2)} \cdot ${Qp(a)}}{${L(H.s1)} - ${Lp(H.s2)}} = ${Q(H.A)}\,${u}, \qquad B = ${na} - A = ${Q(H.B)}\,${u}`);
      } else {
        const sub = H.tipo === 'sub', n = sub ? X`\frac{${nb} + \zeta\omega_n\,${na}}{\omega_d}` : X`\frac{${nb}}{\omega_n}`;
        S.eq(X`S = ${n} = ` + (sub ? X`\frac{${Q(b)} + ${L(H.sg)} \cdot ${Qp(a)}}{${L(H.wd)}}` : X`\frac{${Q(b)}}{${L(wn)}}`) + X` = ${Q(H.S)}\,${u}`);
        const am = forz ? 'A' : 'X', fi = forz ? '\\theta' : '\\varphi';
        S.eq(X`${am} = \sqrt{${na}^2 + S^2} = \sqrt{${Qp(a)}^2 + ${Qp(H.S)}^2} = ${Q(H.A)}\,${u}`);
        S.p('La función $\\operatorname{atan2}(p,\\ q)$ es el arcotangente de $p/q$ en el cuadrante que toca según los signos de $p$ y $q$:');
        S.eq(X`${fi} = \operatorname{atan2}(S,\ ${na}) = \operatorname{atan2}(${Q(H.S)},\ ${Q(a)}) = ${ang(H.ph)}`);
        if (a < 0) S.p(`Como $${na} < 0$, el ángulo está en el segundo o en el tercer cuadrante: la función arctan de la calculadora daría un ángulo equivocado en $180^\\circ$.`);
      }
    }

    function escribirLibre() {
      S.P('Respuesta libre');
      if (x0 === 0 && v0 === 0) avisos.push('Con desplazamiento y velocidad iniciales nulos, la masa no se mueve.');
      S.p({
        sin: 'Sin amortiguamiento, el movimiento es armónico. La amplitud y la fase salen de las condiciones iniciales:',
        sub: 'La solución es un coseno de frecuencia $\\omega_d$ dentro de una envolvente que decrece. $X$ y $\\varphi$ salen de las condiciones iniciales:',
        crit: 'Las dos raíces de la ecuación característica coinciden, así que la solución lleva un término en $t$:',
        sobre: 'La ecuación característica tiene dos raíces reales y negativas, y la solución suma dos exponenciales:',
      }[reg]);
      S.eq({
        sin: X`x(t) = X\cos(\omega_n t - \varphi)`, sub: X`x(t) = X\,e^{-\zeta\omega_n t}\cos(\omega_d t - \varphi)`,
        crit: X`x(t) = (A + B\,t)\,e^{-\omega_n t}`, sobre: X`x(t) = A\,e^{s_1 t} + B\,e^{s_2 t}`,
      }[reg]);
      constantes(x0, v0, 'x_0', '\\dot{x}_0');
      S.eq(X`x(t) = ${texH(H)}\ \ ${u}`);
      if (reg === 'sin') {
        s.vm = H.A * wn; s.am = s.vm * wn; s.En = 0.5 * k * H.A ** 2;
        S.P('Velocidad, aceleración y energía');
        S.eq(X`\dot{x}_{\text{máx}} = X\,\omega_n = ${Q(H.A)} \cdot ${L(wn)} = ${Q(s.vm)}\,${uv}, \qquad \ddot{x}_{\text{máx}} = X\,\omega_n^2 = ${Q(s.am)}\,${ua}`);
        S.p('La velocidad es máxima al pasar por el equilibrio y la aceleración, en los extremos. La energía se conserva:');
        S.eq(X`E = \tfrac{1}{2}\,k\,X^2 = \tfrac{1}{2} \cdot ${L(k)} \cdot (${L(H.A)}\,\mathrm{m})^2 = ${L(s.En)}\,\mathrm{J}`);
      }
      if (reg === 'sub') {
        s.t5 = Math.log(20) / (z * wn);
        S.P('Cómo se apaga la vibración');
        S.p('El decremento logarítmico es el logaritmo del cociente entre dos máximos seguidos. No depende de las condiciones iniciales:');
        S.eq(X`\delta = \ln\frac{x_1}{x_2} = \frac{2\pi\zeta}{\sqrt{1 - \zeta^2}} = ${L(s.dl)} \quad\Rightarrow\quad \frac{x_2}{x_1} = e^{-\delta} = ${L(Math.exp(-s.dl))}`);
        S.p(`Cada ciclo conserva el $${L(100 * Math.exp(-s.dl), 3)}\\,\\%$ de la amplitud anterior. La envolvente baja al 5 % de su valor inicial cuando $e^{-\\zeta\\omega_n t} = 0{,}05$:`);
        S.eq(X`t_{5\%} = \frac{\ln 20}{\zeta\,\omega_n} = \frac{2{,}996}{${L(z * wn)}} = ${L(s.t5)}\,\mathrm{s} \approx ${L(s.t5 / s.Td, 3)}\ \text{ciclos}`);
        s.picos = [];
        if (H.A > 0) {
          const t0 = (H.ph - Math.asin(z)) / H.wd;
          for (let i = Math.ceil(-t0 / s.Td - 1e-12); s.picos.length < 6; i++) { const t = Math.max(0, t0 + i * s.Td); s.picos.push({ t, x: H.f(t)[0] }); }
        }
      }
      if (reg === 'crit' || reg === 'sobre') {
        // cambio de signo: como mucho pasa una vez por el equilibrio
        const tc = reg === 'crit' ? -H.A / H.B : Math.log(-H.B / H.A) / (H.s1 - H.s2);
        if (isFinite(tc) && tc > 1e-9) { s.tc = tc; S.p(`Con esta velocidad inicial, la masa cruza una vez el equilibrio, en $t = ${L(tc)}\\,\\mathrm{s}$, y después vuelve sin oscilar.`); }
      }
    }

    function escribirForzada() {
      const cs = TF, d2 = 2 * z * r, D = Math.hypot(1 - r * r, d2), t1 = curva('T', r, z), b = c.exc === 'b';
      S.P('Frecuencia de la excitación');
      if (c.wu !== 'rad/s') S.eq(c.wu === 'rpm' ? X`\omega = \frac{2\pi\,n}{60} = \frac{2\pi \cdot ${L(c.w)}}{60} = ${L(w)}\,\mathrm{rad/s}` : X`\omega = 2\pi f = 2\pi \cdot ${L(c.w)} = ${L(w)}\,\mathrm{rad/s}`);
      S.eq(X`r = \frac{\omega}{\omega_n} = \frac{${L(w)}}{${L(wn)}} = ${L(r)}`);
      S.p(r === 1 ? '$r = 1$: la excitación coincide con la frecuencia natural (resonancia).' : r < 1 ? '$r < 1$: la excitación va por debajo de la frecuencia natural.' : '$r > 1$: la excitación va por encima de la frecuencia natural.');
      if (c.exc === 'd') {
        S.P('Fuerza del desequilibrio');
        S.p('La masa $m_0$ gira a una distancia $e$ del eje. Su fuerza centrífuga, proyectada en la dirección de $x$, es una fuerza armónica de amplitud:');
        S.eq(X`F_0 = m_0\,e\,\omega^2 = ${L(c.m0)} \cdot ${L(c.e * 1e-3)} \cdot ${L(w)}^2 = ${L(Feq)}\,\mathrm{N}`);
      }
      if (reso) {
        const G = Feq / (2 * m * wn); s.G = G; s.X = Infinity; s.TR = Infinity; s.FT = Infinity;
        S.P('Resonancia sin amortiguamiento');
        S.p('Con $r = 1$ y $\\zeta = 0$ no hay régimen permanente: la amplitud crece de forma lineal con el tiempo hasta que el sistema rompe o deja de ser lineal.' + (b ? ' La base equivale a una fuerza de amplitud $F_0 = k\\,Y$.' : ''));
        S.eq(X`x_p(t) = ${cos ? '' : '-'}\frac{F_0}{2\,m\,\omega_n}\,t\,${cos ? '\\sin' : '\\cos'}\,\omega_n t, \qquad \frac{F_0}{2\,m\,\omega_n} = \frac{${L(Feq)}}{2 \cdot ${L(m)} \cdot ${L(wn)}} = ${L(G)}\,\mathrm{m/s} = ${Q(G)}\,${uv}`);
        S.p(`En cada ciclo la amplitud aumenta $\\pi F_0/k = ${Q(PI * Feq / k)}\\,${u}$.`);
        xp = cos ? (t) => [G * t * Math.sin(wn * t), G * (Math.sin(wn * t) + wn * t * Math.cos(wn * t))]
          : (t) => [-G * t * Math.cos(wn * t), G * (wn * t * Math.sin(wn * t) - Math.cos(wn * t))];
        avisos.push('Resonancia sin amortiguamiento: la amplitud crece sin límite.');
      } else {
        const f1 = Math.atan2(d2, 1 - r * r), fi = b ? desfase(r, z, true) : f1, Xs = Feq / k / D;
        s.X = Xs; s.fi = fi; s.TR = t1;
        S.P('Régimen permanente: amplitud y desfase');
        const den = X`\sqrt{(1 - r^2)^2 + (2\zeta r)^2}`, denN = X`\sqrt{(1 - ${L(r)}^2)^2 + (2 \cdot ${L(z)} \cdot ${L(r)})^2}`;
        if (c.exc === 'f') {
          s.dst = Feq / k; s.M = 1 / D;
          S.p('Cuando se apaga la parte transitoria, la masa vibra con la frecuencia de la fuerza. Primero, la deformación que daría $F_0$ aplicada despacio:');
          S.eq(X`\delta_0 = \frac{F_0}{k} = \frac{${L(Feq)}}{${L(k)}} = ${L(s.dst)}\,\mathrm{m} = ${Q(s.dst)}\,${u}`);
          S.p('El factor de amplificación dice cuántas veces mayor es la amplitud dinámica:');
          S.eq(X`\frac{X}{\delta_0} = \frac{1}{${den}} = \frac{1}{${denN}} = ${L(s.M)}`);
          S.eq(X`X = ${Q(s.dst)} \cdot ${L(s.M)} = ${Q(Xs)}\,${u}`);
        } else if (c.exc === 'd') {
          s.dst = c.m0 * c.e * 1e-3 / m; s.M = r * r / D;
          S.p('Cuando se apaga la parte transitoria, la masa vibra con la frecuencia de giro:');
          S.eq(X`\frac{m\,X}{m_0\,e} = \frac{r^2}{${den}} = \frac{${L(r)}^2}{${denN}} = ${L(s.M)}`);
          S.eq(X`X = \frac{m_0\,e}{m} \cdot ${L(s.M)} = \frac{${L(c.m0)} \cdot ${L(c.e * 1e-3 / lu)}}{${L(m)}} \cdot ${L(s.M)} = ${Q(Xs)}\,${u}`);
          S.p(`A velocidades muy altas, $X$ tiende a $m_0 e/m = ${Q(s.dst)}\\,${u}$.`);
        } else {
          s.M = t1; s.Z = s.Y * r * r / D;
          S.p('Cuando se apaga la parte transitoria, la masa vibra con la frecuencia de la base. El cociente entre las dos amplitudes es la transmisibilidad de desplazamiento:');
          S.eq(X`\frac{X}{Y} = \sqrt{\frac{1 + (2\zeta r)^2}{(1 - r^2)^2 + (2\zeta r)^2}} = \sqrt{\frac{1 + ${L(d2)}^2}{(1 - ${L(r)}^2)^2 + ${L(d2)}^2}} = ${L(t1)}`);
          S.eq(X`X = ${L(t1)} \cdot ${Q(s.Y)} = ${Q(Xs)}\,${u}`);
        }
        S.eq(b ? X`\varphi = \operatorname{atan2}\left(2\zeta r^3,\ 1 - r^2 + (2\zeta r)^2\right) = \operatorname{atan2}(${L(2 * z * r ** 3)},\ ${L(1 - r * r + d2 * d2)}) = ${ang(fi)}`
          : X`\varphi = \operatorname{atan2}(2\zeta r,\ 1 - r^2) = \operatorname{atan2}(${L(d2)},\ ${L(1 - r * r)}) = ${ang(fi)}`);
        S.p(`La masa va retrasada $${L(fi / RAD)}^\\circ$ respecto a ${b ? 'la base' : 'la fuerza'}.` + (!b && r > 1 ? ' Como $1 - r^2 < 0$, el desfase pasa de $90^\\circ$; la función arctan de la calculadora daría un ángulo negativo y hay que sumarle $180^\\circ$.' : ''));
        S.eq(X`x_p(t) = ${Q(Xs)}\,${cs}(${L(w)}\,t ${mas(-fi)})\ \ ${u}`);
        xp = cos ? (t) => [Xs * Math.cos(w * t - fi), -Xs * w * Math.sin(w * t - fi)] : (t) => [Xs * Math.sin(w * t - fi), Xs * w * Math.cos(w * t - fi)];

        if (b) {
          s.FT = m * w * w * Xs;
          S.P('Movimiento relativo y fuerza sobre la masa');
          S.p('El muelle se deforma $z = x - y$. Es lo que hay que comparar con el recorrido de la suspensión:');
          S.eq(X`\frac{Z}{Y} = \frac{r^2}{${den}} = ${L(r * r / D)} \quad\Rightarrow\quad Z = ${Q(s.Z)}\,${u}`);
          S.p('La fuerza que recibe la masa es la que le da su aceleración:');
          S.eq(X`F_T = m\,\omega^2 X = ${L(m)} \cdot ${L(w)}^2 \cdot ${L(Xs)} = ${L(s.FT)}\,\mathrm{N}`);
        } else {
          s.FT = t1 * Feq;
          S.P('Fuerza transmitida al suelo');
          S.p('Al suelo llegan la fuerza del muelle y la del amortiguador, desfasadas $90^\\circ$. La transmisibilidad es el cociente entre la fuerza transmitida y la aplicada:');
          S.eq(X`T_R = \frac{F_T}{F_0} = \sqrt{\frac{1 + (2\zeta r)^2}{(1 - r^2)^2 + (2\zeta r)^2}} = \sqrt{\frac{1 + ${L(d2)}^2}{(1 - ${L(r)}^2)^2 + ${L(d2)}^2}} = ${L(t1)}`);
          S.eq(X`F_T = T_R\,F_0 = ${L(t1)} \cdot ${L(Feq)} = ${L(s.FT)}\,\mathrm{N}`);
        }
        S.p(r > Math.SQRT2 ? 'Como $r > \\sqrt{2}$, el montaje aísla: $T_R < 1$. En esta zona, más amortiguamiento transmite más.' : 'Como $r < \\sqrt{2}$, el montaje no aísla: $T_R \\ge 1$. Para aislar hay que bajar la rigidez o subir la masa hasta que $r > \\sqrt{2}$.');
        if (r > 0.8 && r < 1.2) avisos.push(`Estás cerca de la resonancia (r = ${N(r)}). La amplitud depende mucho del amortiguamiento.`);
        if (reg === 'sin') avisos.push('Sin amortiguamiento, la parte transitoria no se apaga nunca: el movimiento real es la suma de las dos.');
      }
      // respuesta total
      const [p0, q0] = xp(0), a = x0 - p0, bb = v0 - q0;
      H = homogenea(wn, z, a, bb);
      S.P('Respuesta total: transitorio más permanente');
      S.p('La solución completa suma la parte libre y la permanente: $x(t) = x_h(t) + x_p(t)$. Las constantes de $x_h$ se sacan imponiendo las condiciones iniciales a la suma, no a $x_h$ sola:');
      S.eq(X`a = x_0 - x_p(0) = ${Q(x0)} - ${Qp(p0)} = ${Q(a)}\,${u}, \qquad b = \dot{x}_0 - \dot{x}_p(0) = ${Q(v0)} - ${Qp(q0)} = ${Q(bb)}\,${uv}`);
      S.eq({
        sin: X`x_h(t) = A\cos(\omega_n t - \theta)`, sub: X`x_h(t) = A\,e^{-\zeta\omega_n t}\cos(\omega_d t - \theta)`,
        crit: X`x_h(t) = (A + B\,t)\,e^{-\omega_n t}`, sobre: X`x_h(t) = A\,e^{s_1 t} + B\,e^{s_2 t}`,
      }[reg]);
      constantes(a, bb, 'a', 'b');
      S.eq(X`x_h(t) = ${texH(H)}\ \ ${u}`);
      if (reg === 'sub') S.p(`El transitorio se queda en el 5 % a los $\\ln 20/(\\zeta\\omega_n) = ${L(Math.log(20) / (z * wn))}\\,\\mathrm{s}$. A partir de ahí manda el régimen permanente.`);
      if (reg === 'sin' && !reso && Math.abs(r - 1) < 0.25) {
        s.Tb = 2 * PI / Math.abs(w - wn);
        S.p('Las dos frecuencias están muy próximas, así que se ven pulsaciones (batimiento): la amplitud sube y baja con un periodo');
        S.eq(X`T_b = \frac{2\pi}{|\omega - \omega_n|} = ${L(s.Tb)}\,\mathrm{s}`);
      }
      // pico de la curva
      if (reg !== 'sin') {
        const tp = c.exc === 'f' ? 'M' : c.exc === 'd' ? 'R' : 'T', pk = pico(tp, z);
        S.P('Amplitud máxima posible (resonancia)');
        if (pk) {
          s.pk = pk; s.wpk = pk.r * wn; s.Xpk = pk.v * (c.exc === 'b' ? s.Y : s.dst);
          S.p(c.exc === 'f' ? 'Con la misma $F_0$, el máximo de la curva está algo por debajo de $r = 1$:' : c.exc === 'd' ? 'Con el mismo desequilibrio, el máximo de la curva está algo por encima de $r = 1$:' : 'Con la misma $Y$, el máximo de la curva está algo por debajo de $r = 1$:');
          S.eq(X`r_{\text{máx}} = ${c.exc === 'f' ? X`\sqrt{1 - 2\zeta^2}` : c.exc === 'd' ? X`\frac{1}{\sqrt{1 - 2\zeta^2}}` : X`\frac{1}{2\zeta}\sqrt{\sqrt{1 + 8\zeta^2} - 1}`} = ${L(pk.r)} \quad\Rightarrow\quad \omega = ${L(s.wpk)}\,\mathrm{rad/s} = ${L(s.wpk * 30 / PI)}\,\mathrm{rpm}`);
          S.eq(X`X_{\text{máx}} = ${L(pk.v)} \cdot ${Q(c.exc === 'b' ? s.Y : s.dst)} = ${Q(s.Xpk)}\,${u}`);
        } else S.p('Con $\\zeta \\ge 1/\\sqrt{2}$ la curva no tiene pico: ninguna frecuencia da una amplitud mayor que ' + (c.exc === 'f' ? 'la deformación estática $\\delta_0$.' : '$m_0 e/m$.'));
      }
      // aislamiento
      if (!Number.isNaN(c.tr)) {
        const Tq = c.tr / 100, B2 = -2 * Tq * Tq + 4 * z * z * (Tq * Tq - 1), U = (-B2 + Math.sqrt(B2 * B2 - 4 * Tq * Tq * (Tq * Tq - 1))) / (2 * Tq * Tq);
        s.ais = { T: Tq, r: Math.sqrt(U), k: m * w * w / U }; s.ais.dst = m * 9.81 / s.ais.k;
        S.P(`Rigidez para transmitir solo el ${N(c.tr)} %`);
        S.p('Se mantiene $\\zeta$ y se busca $r$. Al elevar $T_R$ al cuadrado queda una ecuación de segundo grado en $r^2$:');
        S.eq(X`T_R^2\,r^4 - \left[2T_R^2 + 4\zeta^2(1 - T_R^2)\right] r^2 - (1 - T_R^2) = 0`);
        S.eq(X`r^2 = ${L(U)} \quad\Rightarrow\quad r = ${L(s.ais.r)}`);
        S.eq(X`k = \frac{m\,\omega^2}{r^2} = \frac{${L(m)} \cdot ${L(w)}^2}{${L(U)}} = ${L(s.ais.k)}\,\mathrm{N/m}`);
        S.p(`Los apoyos deben tener en total esa rigidez o menos. Con ella, la deflexión estática bajo el peso es $m g/k = ${Q(s.ais.dst)}\\,${u}$ y $c = 2\\zeta\\sqrt{k m} = ${L(2 * z * Math.sqrt(s.ais.k * m))}\\,\\mathrm{N\\,s/m}$.`);
      }
    }
  }

  function latex(sol, titulo) {
    const out = ['\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb}', '\\begin{document}', '\\title{' + titulo + '}', '\\date{}', '\\maketitle', ''];
    for (const s of sol.pasos) {
      out.push('\\section*{' + s.t.replace(/%/g, '\\%') + '}');
      for (const b of s.b) {
        if (b.p) out.push(b.p.split('$').map((t, i) => (i % 2 ? t : t.replace(/(^|[^\\])%/g, '$1\\%'))).join('$') + '\n');
        else out.push('\\[ ' + b.eq + ' \\]\n');
      }
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Vibra = { resolver, homogenea, curva, pico, desfase, latex, N, L, LU, KU, WU, REG };
})(typeof window !== 'undefined' ? window : globalThis);
