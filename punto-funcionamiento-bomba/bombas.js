// Punto de funcionamiento de una bomba centrífuga y comprobación de cavitación (NPSH).
// Sin DOM: ajusta las curvas, resuelve la instalación y escribe la resolución paso a paso en LaTeX.
// Se puede cargar en Node para probar. El caudal se maneja en la unidad elegida; las alturas, en metros.
(function (g) {
  const X = String.raw;
  const G = 9.81;

  // ---------- formato ----------
  function fmt(x, d) {
    if (!isFinite(x)) return '—';
    let s = x.toFixed(d);
    if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
    return s.replace('.', ',');
  }
  function fsig(x, n) {
    if (!isFinite(x)) return '—';
    const a = Math.abs(x);
    if (a < 1e-12) return '0';
    return fmt(x, Math.min(9, Math.max(0, n - 1 - Math.floor(Math.log10(a)))));
  }
  const F = (x) => (Math.abs(x) < 1e-9 ? '0' : Math.abs(x) < 1 ? fmt(x, 3) : Math.abs(x) < 100 ? fmt(x, 2) : fsig(x, 4));
  const lx = (s) => s.replace(/,/g, '{,}').replace('—', '\\text{—}');
  const L = (x) => lx(F(x));
  const Lp = (x) => (x < 0 ? '(' + L(x) + ')' : L(x));
  // coeficientes: 5 cifras y notación científica si son muy pequeños
  function Lk(x) {
    if (x === 0 || Math.abs(x) >= 1e-3) return lx(String(fsig(x, 5)).replace(/(,\d*?)0+$/, '$1').replace(/,$/, ''));
    const e = Math.floor(Math.log10(Math.abs(x)));
    return lx(fmt(x / 10 ** e, 3)) + ' \\cdot 10^{' + e + '}';
  }
  const Lkp = (x) => (x < 0 ? '(' + Lk(x) + ')' : Lk(x));
  const Lkq = (x) => (x < 0 || Lk(x).includes('^') ? '(' + Lk(x) + ')' : Lk(x)); // para elevar a una potencia
  // polinomio en Q sin los términos nulos: [[coef, 'Q'], …]
  function poli(t) {
    const v = t.filter(([c]) => c !== 0);
    if (!v.length) return '0';
    return v.map(([c, m], i) => (i ? (c < 0 ? ' - ' : ' + ') : c < 0 ? '-' : '') + Lk(Math.abs(c)) + (m ? '\\,' + m : '')).join('');
  }

  const UNI = {
    m3h: { f: 1 / 3600, t: 'm³/h', x: '\\mathrm{m^3/h}' },
    ls: { f: 1e-3, t: 'L/s', x: '\\mathrm{L/s}' },
    lmin: { f: 1 / 60000, t: 'L/min', x: '\\mathrm{L/min}' },
    m3s: { f: 1, t: 'm³/s', x: '\\mathrm{m^3/s}' },
  };

  // ---------- agua líquida ----------
  // Presión de saturación, IAPWS-IF97 región 4 (kPa)
  function pvAgua(T) {
    const n = [1167.0521452767, -724213.16703206, -17.073846940092, 12020.82470247, -3232555.0322333, 14.91510861353, -4823.2657361591, 405113.40542057, -0.23855557567849, 650.17534844798];
    const k = T + 273.15, th = k + n[8] / (k - n[9]);
    const a = th * th + n[0] * th + n[1], b = n[2] * th * th + n[3] * th + n[4], c = n[5] * th * th + n[6] * th + n[7];
    return 1000 * (2 * c / (-b + Math.sqrt(b * b - 4 * a * c))) ** 4;
  }
  // Densidad a presión atmosférica, Kell 1975 (kg/m³)
  const rhoAgua = (T) => (999.83952 + 16.945176 * T - 7.9870401e-3 * T ** 2 - 46.170461e-6 * T ** 3 + 105.56302e-9 * T ** 4 - 280.54253e-12 * T ** 5) / (1 + 16.87985e-3 * T);
  // Viscosidad dinámica a 0,1 MPa, IAPWS 2008 (Pa·s)
  const muAgua = (T) => { const t = (T + 273.15) / 300; return 1e-6 * (280.68 * t ** -1.9 + 511.45 * t ** -7.7 + 61.131 * t ** -19.6 + 0.45903 * t ** -40); };
  const patmAlt = (z) => 101.325 * (1 - 2.25577e-5 * z) ** 5.25588;

  // ---------- rozamiento ----------
  function fDarcy(Re, rr) {
    if (!(Re > 0)) return 0;
    if (Re < 2300) return 64 / Re;
    let x = -2 * Math.log10(rr / 3.7 + 5.74 / Re ** 0.9);
    for (let i = 0; i < 40; i++) { const y = -2 * Math.log10(rr / 3.7 + 2.51 * x / Re); if (Math.abs(y - x) < 1e-13) { x = y; break; } x = y; }
    return 1 / (x * x);
  }

  // ---------- mínimos cuadrados ----------
  function lineal(M, b) { // Gauss con pivote
    const n = b.length, A = M.map((r, i) => [...r, b[i]]);
    for (let i = 0; i < n; i++) {
      let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
      [A[i], A[p]] = [A[p], A[i]];
      if (Math.abs(A[i][i]) < 1e-14) return null;
      for (let k = i + 1; k < n; k++) { const m = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= m * A[i][j]; }
    }
    const x = Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) { x[i] = A[i][n]; for (let j = i + 1; j < n; j++) x[i] -= A[i][j] * x[j]; x[i] /= A[i][i]; }
    return x;
  }
  // Ajusta y = Σ c_k·q^(e_k). Se normaliza q para no perder cifras.
  function ajustar(P, ex) {
    const qm = Math.max(...P.map((p) => p[0])) || 1;
    const M = ex.map((a) => ex.map((b) => P.reduce((s, p) => s + (p[0] / qm) ** (a + b), 0)));
    const v = ex.map((a) => P.reduce((s, p) => s + p[1] * (p[0] / qm) ** a, 0));
    const c = lineal(M, v); if (!c) return null;
    const co = c.map((x, i) => { const y = x / qm ** ex[i]; return Math.abs(x) < 1e-9 * Math.max(...c.map(Math.abs)) ? 0 : y; });
    const med = P.reduce((s, p) => s + p[1], 0) / P.length;
    let se = 0, st = 0, em = 0;
    for (const p of P) { const e = p[1] - co.reduce((s, k, i) => s + k * p[0] ** ex[i], 0); se += e * e; st += (p[1] - med) ** 2; em = Math.max(em, Math.abs(e)); }
    return { c: co, r2: st > 0 ? 1 - se / st : 1, em };
  }

  function secciones() {
    const pasos = [];
    let sec = null;
    return { pasos, P: (t) => { sec = { t, b: [] }; pasos.push(sec); }, p: (s) => sec.b.push({ p: s }), eq: (s) => sec.b.push({ eq: s }) };
  }

  const ok = (x) => typeof x === 'number' && isFinite(x);
  const o = (x, d) => (ok(x) ? x : d);

  // Raíz de fn entre a y b, con signos distintos
  function biseca(fn, a, b) {
    const sa = Math.sign(fn(a));
    for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (Math.sign(fn(m)) === sa) a = m; else b = m; }
    return (a + b) / 2;
  }

  function resolver(c) {
    const un = UNI[c.uq] || UNI.m3h, u = un.f, U = '\\,' + un.x;
    const S = secciones(), avisos = [];
    const err = (e) => ({ err: e });

    // ===== lectura de datos =====
    const pts = [];
    let A, B = 0, C, rend = null, npr = null, aj = {};
    if (c.modo === 'ec') {
      A = c.A; B = o(c.B, 0); C = c.C;
      if (!ok(A) || !ok(C)) return err('Escribe al menos los coeficientes A y C de la curva de la bomba.');
      if (ok(c.D) && ok(c.E)) rend = [c.D, c.E];
      else if (ok(c.D) || ok(c.E)) return err('Para el rendimiento hacen falta los dos coeficientes, D y E.');
      if (ok(c.Fn) || ok(c.Gn)) npr = [o(c.Fn, 0), o(c.Gn, 0)];
    } else {
      for (const p of c.pts || []) {
        if (![p.q, p.h, p.e, p.n].some(ok)) continue;
        if (!ok(p.q)) return err('Hay una fila de la tabla sin caudal.');
        if (p.q < 0) return err('El caudal de la tabla no puede ser negativo.');
        pts.push(p);
      }
      pts.sort((a, b) => a.q - b.q);
      const col = (k) => pts.filter((p) => ok(p[k])).map((p) => [p.q, p[k]]);
      const dist = (P) => new Set(P.map((p) => p[0])).size;
      const ph = col('h'), pe = col('e').filter((p) => p[0] > 0), pn = col('n');
      if (dist(ph) < 2) return err('La tabla necesita al menos dos puntos con caudal y altura distintos.');
      aj.tres = c.ajuste !== '2' && dist(ph) >= 3;
      aj.h = ajustar(ph, aj.tres ? [0, 1, 2] : [0, 2]);
      if (!aj.h) return err('No se puede ajustar una curva a esos puntos.');
      [A, B, C] = aj.tres ? aj.h.c : [aj.h.c[0], 0, aj.h.c[1]];
      aj.ph = ph;
      if (dist(pe) >= 2) { aj.e = ajustar(pe, [1, 2]); if (aj.e) rend = aj.e.c; aj.pe = pe; }
      else if (pe.length) avisos.push('Con un solo punto de rendimiento no se puede trazar la curva η.');
      if (dist(pn) >= 2) { aj.n = ajustar(pn, [0, 2]); if (aj.n) npr = aj.n.c; aj.pn = pn; }
      else if (pn.length) avisos.push('Con un solo punto de NPSH requerido no se puede trazar su curva.');
      const hm = Math.max(...ph.map((p) => p[1]));
      if (aj.h.em > 0.05 * hm) avisos.push(`La curva ajustada se separa hasta ${F(aj.h.em)} m de los puntos: revisa la tabla.`);
    }
    if (!(A > 0)) return err('La altura a caudal nulo de la bomba debe ser positiva.');
    if (!(C < 0 || (B < 0 && C >= 0))) return err('La altura de la bomba debe bajar al aumentar el caudal. Revisa la curva (el coeficiente de Q² suele ser negativo).');

    const a = (ok(c.n1) && ok(c.n2)) ? c.n2 / c.n1 : 1;
    if ((ok(c.n1) && !(c.n1 > 0)) || (ok(c.n2) && !(c.n2 > 0))) return err('Las velocidades de giro deben ser positivas.');
    if (ok(c.n2) && !ok(c.n1)) return err('Para cambiar la velocidad de giro hace falta saber a qué velocidad está dada la curva (n₁).');
    const asoc = ['serie', 'par'].includes(c.asoc) ? c.asoc : 'una';
    const nb = asoc === 'una' ? 1 : c.nb;
    if (!(Number.isInteger(nb) && nb >= 1 && nb <= 20)) return err('El número de bombas debe ser un entero entre 1 y 20.');
    const ns = asoc === 'serie' ? nb : 1, np = asoc === 'par' ? nb : 1;

    if (!ok(c.hg)) return err('Escribe el desnivel geométrico Hg de la instalación.');
    if (!ok(c.ha)) return err('Escribe la altura de aspiración Ha (negativa si la bomba está por debajo del depósito).');

    // fluido
    let rho, nu, pv;
    if (c.fluido === 'otro') {
      rho = c.rho; nu = ok(c.nu) ? c.nu * 1e-6 : NaN; pv = c.pv;
      if (!(rho > 0)) return err('Escribe la densidad del fluido.');
      if (!(pv >= 0)) return err('Escribe la presión de vapor del fluido (absoluta).');
      if (c.perd === 'cole' && !(nu > 0)) return err('Para calcular f hace falta la viscosidad cinemática del fluido.');
    } else {
      if (!(c.T >= 0 && c.T <= 100)) return err('La temperatura del agua debe estar entre 0 y 100 °C.');
      rho = rhoAgua(c.T); pv = pvAgua(c.T); nu = muAgua(c.T) / rho;
    }
    let patm = c.patm;
    if (c.pmodo === 'alt') {
      if (!(c.alt >= -500 && c.alt <= 9000)) return err('La altitud debe estar entre −500 y 9000 m.');
      patm = patmAlt(c.alt);
    }
    if (!(patm > 0)) return err('Escribe la presión atmosférica (absoluta).');
    const p1 = o(c.p1, 0), p2 = o(c.p2, 0);
    if (p1 + patm < 0 || p2 + patm < 0) return err('La presión absoluta de un depósito no puede ser negativa.');
    const gam = rho * G / 1000; // kN/m³ = kPa/m
    const mar = o(c.margen, 0);
    if (mar < 0) return err('El margen de seguridad no puede ser negativo.');

    // pérdidas: K(Q) en m por (unidad de caudal)²
    const perd = ['k', 'f', 'cole'].includes(c.perd) ? c.perd : 'k';
    let tub = null;
    if (perd === 'k') {
      if (!(c.K >= 0)) return err('Escribe el coeficiente K de la instalación (h = K·Q²).');
      if (!(o(c.Ka, 0) >= 0)) return err('El coeficiente Ka de la aspiración no puede ser negativo.');
      if (o(c.Ka, 0) > c.K) return err('Ka es la parte de K que corresponde a la aspiración: no puede ser mayor que K.');
    } else {
      const t = (D, l, k, f, n) => {
        if (!(D > 0)) return `Escribe el diámetro de la tubería de ${n}.`;
        if (!(l >= 0)) return `Escribe la longitud de la tubería de ${n}.`;
        if (!(o(k, 0) >= 0)) return `La suma de coeficientes k de la ${n} no puede ser negativa.`;
        if (perd === 'f' && !(f > 0)) return `Escribe el factor de fricción f de la ${n}.`;
        const d = D / 1000;
        return { D: d, l, k: o(k, 0), f, cv: 4 * u / (Math.PI * d * d), base: 8 * u * u / (Math.PI ** 2 * G * d ** 4) };
      };
      const ta = t(c.da, c.la, c.ka, c.fa, 'aspiración'), ti = t(c.di, c.li, c.ki, c.fi, 'impulsión');
      if (typeof ta === 'string') return err(ta);
      if (typeof ti === 'string') return err(ti);
      const eps = o(c.eps, 0) / 1000;
      if (perd === 'cole' && (eps < 0 || eps / Math.min(ta.D, ti.D) > 0.05)) return err('La rugosidad ε debe estar entre 0 y el 5 % del diámetro.');
      tub = { a: ta, i: ti, eps };
    }
    const fT = (t, Q) => (perd === 'f' ? t.f : fDarcy(t.cv * Q * t.D / nu, tub.eps / t.D));
    const kT = (t, f) => t.base * (f * t.l / t.D + t.k);
    const Kas = (Q) => (tub ? kT(tub.a, fT(tub.a, Q)) : o(c.Ka, 0));
    const Ktot = (Q) => (tub ? kT(tub.a, fT(tub.a, Q)) + kT(tub.i, fT(tub.i, Q)) : c.K);

    // ===== curvas =====
    const Hp = (p2 - p1) / gam, Hs = c.hg + Hp;
    const A1 = a * a * A, B1 = a * B, C1 = C;                       // una bomba a n₂
    const At = ns * A1, Bt = ns * B1 / np, Ct = ns * C1 / (np * np); // conjunto
    const h1 = (q) => A1 + B1 * q + C1 * q * q;
    const h0 = (q) => A + B * q + C * q * q;
    const hb = (Q) => At + Bt * Q + Ct * Q * Q;
    const hi = (Q) => Hs + (Q > 0 ? Ktot(Q) * Q * Q : 0);
    const eta = rend ? (Q) => { const q = Q / np / a; return rend[0] * q + rend[1] * q * q; } : null;
    const nr = npr ? (Q) => { const q = Q / np; return a * a * npr[0] + npr[1] * q * q; } : null;
    const nd0 = (p1 + patm - pv) / gam - c.ha;
    const nd = (Q) => nd0 - (Q > 0 ? Kas(Q) * Q * Q : 0);
    // caudal en que la altura del conjunto se anula (o deja de bajar)
    let Qz;
    if (Ct === 0) Qz = -At / Bt;
    else { const dis = Bt * Bt - 4 * Ct * At; Qz = Ct < 0 ? (-Bt - Math.sqrt(dis)) / (2 * Ct) : dis >= 0 ? (-Bt - Math.sqrt(dis)) / (2 * Ct) : -Bt / (2 * Ct); }

    // ===== punto de funcionamiento =====
    const dif = (Q) => hb(Q) - hi(Q);
    if (dif(Qz) > 0) return err('La curva de la instalación queda por debajo de la de la bomba en todo su rango: la instalación tiene muy poca resistencia o el líquido baja por gravedad. Revisa Hg y las pérdidas.');
    const N = 1500, cortes = [];
    for (let i = N; i > 0; i--) {
      const x1 = Qz * (i - 1) / N, x2 = Qz * i / N;
      if (dif(x2) <= 0 && dif(x1) > 0) cortes.push(biseca(dif, x1, x2)); else if (dif(x2) > 0 && dif(x1) <= 0) cortes.push(biseca(dif, x1, x2));
    }
    const base = { hb, hi, h0, h1, eta, nr, nd, Qz, Hs, A, B, C, At, Bt, Ct, a, ns, np, nb, asoc, pts, un, patm, pv, rho, nu, gam, uq: c.uq, ha: c.ha, hg: c.hg, p1, p2, mar };
    if (!cortes.length || !(cortes[0] > Qz * 1e-6)) {
      const Hm = Bt > 0 && Ct < 0 ? At - Bt * Bt / (4 * Ct) : At;
      return { ...base, cod: 'altura', err: `La bomba no puede mover el líquido: da como máximo ${F(Hm)} m y la instalación pide ${F(Hs)} m solo para vencer el desnivel y la diferencia de presión. ${ns === 1 ? 'Prueba con bombas en serie, más velocidad u otra bomba.' : 'Hace falta más altura.'}` };
    }
    const Q = cortes[0], H = hi(Q), K = Ktot(Q), Ka = Kas(Q);
    if (cortes.length > 1) avisos.push('Las curvas se cortan en dos puntos porque la de la bomba sube al principio. El de menor caudal es inestable; se toma el de mayor caudal.');

    // ----- 1. datos
    S.P('Datos del fluido');
    if (c.fluido === 'otro') S.eq(X`\rho = ${L(rho)}\,\mathrm{kg/m^3}, \qquad p_v = ${L(pv)}\,\mathrm{kPa}${ok(nu) ? X`, \qquad \nu = ${Lk(nu)}\,\mathrm{m^2/s}` : ''}`);
    else {
      S.p(`Propiedades del agua líquida a $${Lk(c.T)}\\,{}^\\circ\\mathrm{C}$, que en un examen se leen en las tablas:`);
      S.eq(X`\rho = ${lx(fmt(rho, 1))}\,\mathrm{kg/m^3}, \qquad p_v = ${L(pv)}\,\mathrm{kPa}, \qquad \nu = ${Lk(nu)}\,\mathrm{m^2/s}`);
    }
    S.eq(X`\gamma = \rho g = \frac{${lx(fmt(rho, 1))} \cdot 9{,}81}{1000} = ${L(gam)}\,\mathrm{kN/m^3}`);
    if (c.pmodo === 'alt') {
      S.p(`La presión atmosférica baja con la altitud. Con la atmósfera estándar a $${Lk(c.alt)}\\,\\mathrm{m}$:`);
      S.eq(X`p_{atm} = 101{,}325\left(1 - 2{,}25577 \cdot 10^{-5}\,z\right)^{5{,}25588} = ${L(patm)}\,\mathrm{kPa}`);
    }

    // ----- 2. curva de la bomba
    const QT = 'Q', polH = (x, y, z) => poli([[x, ''], [y, QT], [z, QT + '^2']]);
    S.P('Curva característica de la bomba');
    if (c.modo === 'ec') S.eq(X`H_B = ${polH(A, B, C)} \qquad (H\ \text{en m},\ Q\ \text{en}${U})`);
    else {
      const ph = aj.ph, n = ph.length, sm = (e, y) => ph.reduce((s, p) => s + p[0] ** e * (y ? p[1] : 1), 0);
      const forma = aj.tres ? 'H_B = A + B\\,Q + C\\,Q^2' : 'H_B = A + C\\,Q^2';
      if (n === (aj.tres ? 3 : 2)) {
        S.p(`Se busca una parábola $${forma}$ que pase por los ${n} puntos de la tabla. Cada punto da una ecuación:`);
        S.eq(X`\left\{\begin{aligned}${ph.map((p) => aj.tres ? X`A + ${Lk(p[0])}\,B + ${Lk(p[0] ** 2)}\,C &= ${Lk(p[1])}` : X`A + ${Lk(p[0] ** 2)}\,C &= ${Lk(p[1])}`).join('\\\\ ')}\end{aligned}\right.`);
      } else {
        S.p(`Se ajusta $${forma}$ a los ${n} puntos por mínimos cuadrados. Las ecuaciones normales salen de sumar potencias de $Q$ y productos con $H$:`);
        const ex = aj.tres ? [0, 1, 2] : [0, 2], vr = aj.tres ? ['A', 'B', 'C'] : ['A', 'C'];
        const sumaT = (e) => (e === 0 ? 'n' : e === 1 ? '\\sum Q' : `\\sum Q^${e}`), sumaH = (e) => (e === 0 ? '\\sum H' : e === 1 ? '\\sum Q H' : '\\sum Q^2 H');
        S.eq(X`\left\{\begin{aligned}${ex.map((r) => ex.map((s, j) => sumaT(r + s) + '\\,' + vr[j]).join(' + ') + ' &= ' + sumaH(r)).join('\\\\ ')}\end{aligned}\right.`);
        S.eq(X`\left\{\begin{aligned}${ex.map((r) => ex.map((s, j) => Lk(sm(r + s)) + '\\,' + vr[j]).join(' + ') + ' &= ' + Lk(sm(r, 1))).join('\\\\ ')}\end{aligned}\right.`);
      }
      S.p('La solución del sistema es:');
      S.eq(X`H_B = ${polH(A, B, C)} \qquad (H\ \text{en m},\ Q\ \text{en}${U})`);
      if (n > (aj.tres ? 3 : 2)) S.p(aj.h.em < 5e-4 ? 'La curva pasa exactamente por todos los puntos.' : `El ajuste tiene $R^2 = ${lx(fmt(aj.h.r2, 4))}$ y se separa como mucho $${L(aj.h.em)}\\,\\mathrm{m}$ de los puntos.`);
    }
    if (rend) {
      S.p(c.modo === 'ec' ? 'Rendimiento de la bomba:' : 'Con el rendimiento se hace lo mismo, con una parábola que pasa por el origen, $\\eta = D\\,Q + E\\,Q^2$ (sin caudal no hay potencia útil):');
      S.eq(X`\eta = ${poli([[rend[0], QT], [rend[1], QT + '^2']])} \qquad (\eta\ \text{en \%})`);
    }
    if (npr) {
      S.p(c.modo === 'ec' ? 'NPSH requerido por la bomba:' : 'Y con el NPSH requerido, $NPSH_r = F + G\\,Q^2$:');
      S.eq(X`NPSH_r = ${poli([[npr[0], ''], [npr[1], QT + '^2']])} \qquad (\text{en m})`);
    }

    // ----- 3. velocidad
    if (a !== 1) {
      S.P('Cambio de velocidad de giro');
      S.p('Leyes de semejanza: al pasar de $n_1$ a $n_2$, el caudal cambia con la relación de velocidades, la altura con su cuadrado y la potencia con su cubo.');
      S.eq(X`\alpha = \frac{n_2}{n_1} = \frac{${Lk(c.n2)}}{${Lk(c.n1)}} = ${lx(fmt(a, 4))}, \qquad \frac{Q_2}{Q_1} = \alpha, \qquad \frac{H_2}{H_1} = \alpha^2`);
      S.p('Al sustituir $Q_1 = Q/\\alpha$ y $H_1 = H/\\alpha^2$ en la curva original, el término independiente queda multiplicado por $\\alpha^2$, el lineal por $\\alpha$ y el cuadrático no cambia:');
      S.eq(X`H_{B,2} = \alpha^2 A + \alpha B\,Q + C\,Q^2 = ${polH(A1, B1, C1)}`);
      if (rend || npr) S.p(`${rend ? 'El rendimiento se conserva entre puntos semejantes: $\\eta_2(Q) = \\eta_1(Q/\\alpha)$. ' : ''}${npr ? 'Para el NPSH requerido se usa la misma ley que para la altura, que es una aproximación.' : ''}`);
    }
    // ----- 4. asociación
    if (nb > 1) {
      S.P(asoc === 'serie' ? `Asociación de ${nb} bombas en serie` : `Asociación de ${nb} bombas en paralelo`);
      if (asoc === 'serie') {
        S.p('En serie, el mismo caudal pasa por todas y las alturas se suman:');
        S.eq(X`H_{B,s} = ${nb}\,H_B(Q) = ${polH(At, Bt, Ct)}`);
      } else {
        S.p(`En paralelo, todas dan la misma altura y los caudales se suman. Cada bomba mueve $Q/${nb}$:`);
        S.eq(X`H_{B,p} = H_B\!\left(\frac{Q}{${nb}}\right) = ${polH(At, Bt, Ct)}`);
      }
    }

    // ----- 5. instalación
    S.P('Curva de la instalación');
    S.p('Bernoulli entre las superficies libres de los dos depósitos (velocidad despreciable) da la altura que tiene que aportar la bomba: el desnivel, la diferencia de presiones y las pérdidas.');
    S.eq(X`H_I = H_g + \frac{p_2 - p_1}{\gamma} + h_{a} + h_{i} = H_{est} + K\,Q^2`);
    if (Hp !== 0) S.eq(X`H_{est} = ${Lk(c.hg)} + \frac{${Lk(p2)} - ${Lkp(p1)}}{${L(gam)}} = ${L(Hs)}\,\mathrm{m}`);
    else S.eq(X`H_{est} = H_g = ${Lk(Hs)}\,\mathrm{m}`);
    let iter = null;
    if (perd === 'k') {
      S.p('Las pérdidas son dato:');
    } else {
      S.p('Pérdidas de cada tramo con Darcy-Weisbach. Se escriben en función del caudal con $v = 4Q/(\\pi D^2)$:');
      S.eq(X`h = \left(f\,\frac{L}{D} + \sum k\right)\frac{v^2}{2g} = \underbrace{\frac{8}{\pi^2 g D^4}\left(f\,\frac{L}{D} + \sum k\right)}_{K}\,Q^2`);
      if (perd === 'cole') {
        S.p('$f$ depende del Reynolds y por tanto del caudal, que aún no se conoce. Se itera: se supone $f$, se calcula $K$, se corta con la curva de la bomba, y con ese caudal se recalcula $f$ con Colebrook (o $f = 64/Re$ si $Re < 2300$):');
        S.eq(X`Re = \frac{v D}{\nu}, \qquad \frac{1}{\sqrt{f}} = -2\log_{10}\left(\frac{\varepsilon/D}{3{,}7} + \frac{2{,}51}{Re\sqrt{f}}\right)`);
        // iteraciones como a mano, empezando con turbulencia completa
        const corta = (k) => { const x = Ct - k, y = Bt, z = At - Hs; if (x === 0) return -z / y; const d = y * y - 4 * x * z; return d < 0 ? NaN : (-y - Math.sqrt(d)) / (2 * x); };
        const f0 = (t) => (tub.eps > 0 ? 1 / (2 * Math.log10(3.7 * t.D / tub.eps)) ** 2 : 0.02);
        let fa = f0(tub.a), fi = f0(tub.i); iter = [];
        for (let i = 0; i < 60; i++) {
          const k = kT(tub.a, fa) + kT(tub.i, fi), q = corta(k);
          if (!(q > 0)) { iter = null; break; }
          const ra = tub.a.cv * q * tub.a.D / nu, ri = tub.i.cv * q * tub.i.D / nu;
          iter.push({ fa, fi, k, q, ra, ri });
          const ga = fDarcy(ra, tub.eps / tub.a.D), gi = fDarcy(ri, tub.eps / tub.i.D);
          if (Math.abs(ga - fa) < 1e-7 && Math.abs(gi - fi) < 1e-7) break;
          fa = ga; fi = gi;
        }
        if (iter && Math.abs(iter[iter.length - 1].q / Q - 1) > 1e-4) iter = null;
        if (iter) {
          // se muestran hasta que el caudal ya no cambia en cuatro cifras
          let m = iter.findIndex((x) => Math.abs(x.q / Q - 1) < 2e-4); m = Math.min(Math.max(m + 1, 2), 6, iter.length);
          const fs = iter.slice(0, m);
          S.p(tub.eps > 0 ? 'La primera $f$ es la de turbulencia completa ($Re \\to \\infty$). El subíndice $a$ es aspiración e $i$ impulsión:' : 'Para empezar se toma $f = 0{,}02$. El subíndice $a$ es aspiración e $i$ impulsión:');
          S.eq(X`\begin{array}{c|cc|c|c|cc} \text{It.} & f_a & f_i & K & Q\ (${un.x}) & Re_a & Re_i \\ \hline ${fs.map((x, i) => [i + 1, lx(fmt(x.fa, 5)), lx(fmt(x.fi, 5)), Lk(x.k), L(x.q), lx(fmt(x.ra, 0)), lx(fmt(x.ri, 0))].join(' & ')).join('\\\\ ')} \end{array}`);
        } else S.p('Aquí la iteración a mano no converge (algún tramo está en la transición de laminar a turbulento), así que el corte se busca por bisección.');
        const re = [tub.a.cv * Q * tub.a.D / nu, tub.i.cv * Q * tub.i.D / nu];
        if (re.some((r) => r >= 2300 && r < 4000)) avisos.push('Algún tramo está en la zona de transición (2300 < Re < 4000): ahí el factor de fricción es poco fiable.');
        S.p('Con los factores de fricción del punto de corte:');
      }
      const tr = (n, t) => { const f = fT(t, Q); return X`K_${n} = \frac{8}{\pi^2 \cdot 9{,}81 \cdot ${Lkq(t.D)}^4}\left(${lx(fmt(f, 5).replace(/0+$/, ''))} \cdot \frac{${Lk(t.l)}}{${Lk(t.D)}} + ${Lk(t.k)}\right)${u === 1 ? '' : X`\cdot\left(${Lk(u)}\right)^2`} = ${Lk(kT(t, f))}`; };
      S.eq(tr('a', tub.a));
      S.eq(tr('i', tub.i));
      if (u !== 1) S.p(`El último factor pasa $Q$ de $${un.x}$ a $\\mathrm{m^3/s}$, para poder usar $${un.x}$ en toda la resolución.`);
      S.eq(X`K = K_a + K_i = ${Lk(Ka)} + ${Lk(K - Ka)} = ${Lk(K)}`);
    }
    S.eq(X`H_I = ${poli([[Hs, ''], [K, QT + '^2']])} \qquad (H\ \text{en m},\ Q\ \text{en}${U})`);

    // ----- 6. corte
    S.P('Punto de funcionamiento');
    S.p('La bomba trabaja donde la altura que da es la que pide la instalación, $H_B = H_I$:');
    S.eq(X`${polH(At, Bt, Ct)} = ${poli([[Hs, ''], [K, QT + '^2']])}`);
    const qa = K - Ct, qb = -Bt, qc = Hs - At;
    if (qb === 0) S.eq(X`Q = \sqrt{\frac{${Lk(At)} - ${Lkp(Hs)}}{${Lk(K)} + ${Lk(-Ct)}}} = ${L(Q)}${U}`);
    else {
      S.eq(X`${poli([[qa, QT + '^2'], [qb, QT], [qc, '']])} = 0`);
      if (qa !== 0) S.eq(X`Q = \frac{${Lk(-qb)} + \sqrt{${Lkq(qb)}^2 - 4 \cdot ${Lkp(qa)} \cdot ${Lkp(qc)}}}{2 \cdot ${Lkp(qa)}} = ${L(Q)}${U}`);
      else S.eq(X`Q = ${L(Q)}${U}`);
    }
    S.eq(X`H = ${Lk(Hs)} + ${Lk(K)} \cdot ${L(Q)}^2 = ${L(H)}\,\mathrm{m}`);
    S.p(`Comprobación con la otra curva: $H_B(${L(Q)}) = ${L(hb(Q))}\\,\\mathrm{m}$.`);
    const q1 = Q / np, Hu = H / ns;
    if (nb > 1) S.p(asoc === 'serie' ? `Cada bomba mueve los $${L(Q)}${U}$ y da $${L(H)}/${nb} = ${L(Hu)}\\,\\mathrm{m}$.` : `Cada bomba mueve $${L(Q)}/${nb} = ${L(q1)}${U}$ y da los $${L(H)}\\,\\mathrm{m}$.`);
    // comparación con una sola bomba
    let sola = null;
    if (nb > 1) {
      const d1 = (x) => h1(x) - hi(x);
      const z = Qz / np;
      if (d1(0) > 0 && d1(z) < 0) sola = biseca(d1, 0, z);
      if (sola) S.p(`Una sola bomba en esta instalación movería $${L(sola)}${U}$. Con ${nb} el caudal es $${lx(fmt(Q / sola, 2))}$ veces mayor, no ${nb}, porque las pérdidas crecen con $Q^2$.`);
      else S.p('Una sola bomba no podría vencer la altura estática de esta instalación.');
    }
    let extra = false;
    if (pts.length) {
      const qs = aj.ph.map((p) => p[0]), q0 = q1 / a;
      if (q0 > Math.max(...qs) * 1.001 || q0 < Math.min(...qs) * 0.999) extra = true;
      if (extra) avisos.push('El punto de funcionamiento cae fuera de los caudales de la tabla: la curva está extrapolada.');
    }

    // ----- 7. potencia
    const Pu = gam * Q * u * H; // kW
    let et = eta ? eta(Q) : NaN, Pe = NaN, qbep = NaN, ebep = NaN;
    if (rend && rend[1] < 0 && rend[0] > 0) { qbep = -rend[0] / (2 * rend[1]) * a * np; ebep = -(rend[0] ** 2) / (4 * rend[1]); }
    if (ok(et) && (et <= 0 || et > 100)) { avisos.push(`La curva de rendimiento da η = ${F(et)} % en el punto de funcionamiento, que no es posible: no se calcula la potencia en el eje.`); et = NaN; }
    S.P(ok(et) ? 'Rendimiento y potencia' : 'Potencia');
    S.p('Potencia hidráulica, la que recibe el líquido:');
    S.eq(X`P_h = \gamma\,Q\,H = ${L(gam)} \cdot ${Lk(+(Q * u).toPrecision(5))} \cdot ${L(H)} = ${L(Pu)}\,\mathrm{kW}`);
    if (ok(et)) {
      Pe = Pu / (et / 100);
      const qe = q1 / a;
      S.p(`Rendimiento en ese punto${np > 1 || a !== 1 ? `, entrando en la curva original con $Q_1 = ${L(qe)}${U}$${np > 1 ? ' (caudal de cada bomba' + (a !== 1 ? ' dividido por $\\alpha$' : '') + ')' : ''}` : ''}:`);
      S.eq(X`\eta = ${Lk(rend[0])} \cdot ${L(qe)} ${rend[1] < 0 ? '-' : '+'} ${Lk(Math.abs(rend[1]))} \cdot ${L(qe)}^2 = ${lx(fmt(et, 1))}\,\%`);
      S.p(nb > 1 ? 'Potencia en el eje, sumando todas las bombas:' : 'Potencia que hay que dar al eje:');
      S.eq(X`P_e = \frac{P_h}{\eta} = \frac{${L(Pu)}}{${lx(fmt(et / 100, 3))}} = ${L(Pe)}\,\mathrm{kW}${nb > 1 ? X` \quad\Rightarrow\quad ${L(Pe / nb)}\,\mathrm{kW}\ \text{por bomba}` : ''}`);
      if (ok(qbep)) {
        S.p(`El rendimiento máximo de la curva es $${lx(fmt(ebep, 1))}\\,\\%$, a $${L(qbep)}${U}$. La bomba trabaja al $${lx(fmt(100 * Q / qbep, 0))}\\,\\%$ de ese caudal.`);
        if (Q / qbep < 0.7 || Q / qbep > 1.2) avisos.push(`La bomba trabaja al ${fmt(100 * Q / qbep, 0)} % de su caudal de máximo rendimiento. Lo habitual es quedarse entre el 70 y el 120 %.`);
      }
    }

    // ----- 8. cavitación
    const ha = Ka * Q * Q, NPd = nd(Q), NPr = nr ? nr(Q) : NaN;
    S.P('Comprobación de cavitación (NPSH)');
    S.p('El líquido cavita si su presión baja hasta la de vapor en la entrada de la bomba. El NPSH disponible es la altura de presión que sobra por encima de $p_v$ en la aspiración, y depende solo de la instalación:');
    S.eq(X`NPSH_d = \frac{p_1 + p_{atm} - p_v}{\gamma} - H_a - h_a`);
    S.p(`$H_a = ${Lk(c.ha)}\\,\\mathrm{m}$ es la altura de la bomba sobre el nivel del depósito de aspiración${c.ha < 0 ? ' (negativa: la bomba está por debajo, en carga)' : ''}, y $h_a$ las pérdidas de la tubería de aspiración:`);
    S.eq(X`h_a = K_a\,Q^2 = ${Lk(Ka)} \cdot ${L(Q)}^2 = ${L(ha)}\,\mathrm{m}`);
    S.eq(X`NPSH_d = \frac{${p1 ? Lk(p1) + ' + ' : ''}${L(patm)} - ${L(pv)}}{${L(gam)}} - ${Lkp(c.ha)} - ${L(ha)} = ${L(NPd)}\,\mathrm{m}`);
    if (np > 1) S.p('Se supone que las bombas en paralelo comparten la tubería de aspiración, así que $h_a$ se calcula con el caudal total.');
    if (ns > 1) S.p('En serie manda la primera bomba, que es la que aspira del depósito.');
    if (perd === 'k' && !ok(c.Ka)) avisos.push('No has dado Ka: el NPSH disponible sale sin pérdidas en la aspiración, del lado inseguro.');
    if (tub) {
      const v = tub.a.cv * Q, pe = (NPd - v * v / (2 * G)) * gam + pv;
      S.p('Presión en la brida de aspiración, la que marcaría un manómetro allí (negativa si hay depresión):');
      S.eq(X`p_e = \left(NPSH_d - \frac{v_a^2}{2g}\right)\gamma + p_v - p_{atm} = \left(${L(NPd)} - \frac{${L(v)}^2}{2 \cdot 9{,}81}\right) \cdot ${L(gam)} + ${L(pv)} - ${L(patm)} = ${L(pe - patm)}\,\mathrm{kPa}`);
    }
    if (NPd < 0) avisos.push('El NPSH disponible es negativo: el líquido herviría antes de llegar a la bomba y esta instalación no puede funcionar así.');
    let estado = 'sin', hmax = NaN, Qlim = NaN;
    if (nr) {
      const q0 = q1;
      S.p(`NPSH requerido por la bomba${a !== 1 ? ' a la nueva velocidad' : ''}${np > 1 ? ', con el caudal de cada una' : ''}:`);
      S.eq(X`NPSH_r = ${poli([[a * a * npr[0], '']])} ${npr[1] < 0 ? '-' : '+'} ${Lk(Math.abs(npr[1]))} \cdot ${L(q0)}^2 = ${L(NPr)}\,\mathrm{m}`);
      const mg = NPd - NPr;
      estado = mg < 0 ? 'cavita' : mg < mar ? 'justo' : 'bien';
      if (estado === 'cavita') { S.eq(X`NPSH_d = ${L(NPd)}\,\mathrm{m} \;<\; NPSH_r = ${L(NPr)}\,\mathrm{m}`); S.p('**La bomba cavita.** El punto de funcionamiento calculado no es real: con cavitación, la altura y el caudal caen y el rodete se daña.'); }
      else if (estado === 'justo') { S.eq(X`NPSH_d - NPSH_r = ${L(NPd)} - ${L(NPr)} = ${L(mg)}\,\mathrm{m} \;<\; ${Lk(mar)}\,\mathrm{m}`); S.p(`No cavita, pero no llega al margen de seguridad de $${Lk(mar)}\\,\\mathrm{m}$.`); }
      else { S.eq(X`NPSH_d - NPSH_r = ${L(NPd)} - ${L(NPr)} = ${L(mg)}\,\mathrm{m} \;\ge\; ${Lk(mar)}\,\mathrm{m} \;\checkmark`); S.p('**La bomba no cavita**, y queda el margen de seguridad pedido.'); }
      hmax = c.ha + mg - mar;
      S.p(`Altura máxima de aspiración con este caudal${mar ? ', dejando el margen' : ''}. Se despeja $H_a$ con $NPSH_d = NPSH_r${mar ? ' + ' + Lk(mar) : ''}$:`);
      S.eq(X`H_{a,\text{máx}} = \frac{p_1 + p_{atm} - p_v}{\gamma} - h_a - NPSH_r${mar ? ' - ' + Lk(mar) : ''} = ${L(hmax)}\,\mathrm{m}`);
      if (hmax < 0) S.p(`Sale negativa: la bomba tiene que estar al menos $${L(-hmax)}\\,\\mathrm{m}$ por debajo del nivel del depósito.`);
      // caudal a partir del cual cavitaría
      const dn = (x) => nd(x) - nr(x);
      if (dn(0) > 0 && dn(Qz) < 0) { Qlim = biseca(dn, 0, Qz); S.p(`Las curvas $NPSH_d$ y $NPSH_r$ se cortan en $${L(Qlim)}${U}$: por encima de ese caudal, la bomba cavita en esta instalación.`); }
    } else S.p('Sin el NPSH requerido de la bomba no se puede saber si cavita: añádelo a los datos (viene en el catálogo).');

    // ----- 9. regulación
    let reg = null;
    if (ok(c.qd)) {
      const qd = c.qd;
      if (!(qd > 0)) avisos.push('El caudal deseado debe ser positivo.');
      else {
        const hI = hi(qd), hB = hb(qd), kd = Ktot(qd);
        reg = { q: qd, hI, hB };
        S.P(`Cómo conseguir ${fsig(qd, 5).replace(/(,\d*?)0+$/, '$1').replace(/,$/, '')} ${un.t}`);
        S.p('Altura que pide la instalación con ese caudal:');
        S.eq(X`H_I = ${Lk(Hs)} + ${Lk(kd)} \cdot ${Lk(qd)}^2 = ${L(hI)}\,\mathrm{m}`);
        // a) válvula
        if (qd <= Q * (1 + 1e-9) && hB - hI >= -1e-9) {
          reg.hv = Math.max(0, hB - hI); reg.kv = reg.hv / qd ** 2;
          S.p('**a) Cerrar una válvula en la impulsión.** La bomba sigue en su curva y la válvula gasta la altura que sobra:');
          S.eq(X`h_v = H_B - H_I = ${L(hB)} - ${L(hI)} = ${L(reg.hv)}\,\mathrm{m} \quad\Rightarrow\quad K_v = \frac{h_v}{Q^2} = ${Lk(reg.kv)}`);
          const e = eta ? eta(qd) : NaN;
          if (e > 0 && e <= 100) { reg.ev = e; reg.pv = gam * qd * u * hB / (e / 100); S.eq(X`\eta = ${lx(fmt(e, 1))}\,\%, \qquad P_e = \frac{\gamma\,Q\,H_B}{\eta} = ${L(reg.pv)}\,\mathrm{kW}`); }
        } else S.p('**a) Con una válvula no se puede:** solo sirve para reducir el caudal, y el pedido es mayor que el del punto de funcionamiento.');
        // b) velocidad: parábola de puntos semejantes
        if (hI > 0) {
          const m = hI / qd ** 2, x = Ct - m;
          const dis = Bt * Bt - 4 * x * At, qh = x === 0 ? -At / Bt : (-Bt - Math.sqrt(dis)) / (2 * x);
          if (qh > 0 && isFinite(qh)) {
            const r = qd / qh; reg.r = r; reg.qh = qh;
            S.p(`**b) Cambiar la velocidad de giro.** Las leyes de semejanza solo relacionan puntos de una misma parábola $H = m\\,Q^2$, así que no se pueden aplicar entre el punto de funcionamiento y el nuevo (error típico cuando hay altura estática). Se traza la parábola que pasa por el punto deseado y se corta con la curva actual:`);
            S.eq(X`m = \frac{${L(hI)}}{${Lk(qd)}^2} = ${Lk(m)} \quad\Rightarrow\quad ${polH(At, Bt, Ct)} = ${Lk(m)}\,Q^2 \quad\Rightarrow\quad Q_h = ${L(qh)}${U}`);
            const nn = ok(c.n2) ? c.n2 : c.n1;
            if (ok(nn)) { reg.n = nn * r; S.eq(X`n' = n\,\frac{Q'}{Q_h} = ${Lk(nn)} \cdot \frac{${Lk(qd)}}{${L(qh)}} = ${lx(fmt(reg.n, 0))}\,\mathrm{rpm}`); }
            else S.eq(X`\frac{n'}{n} = \frac{Q'}{Q_h} = \frac{${Lk(qd)}}{${L(qh)}} = ${lx(fmt(r, 3))}`);
            const e = eta ? eta(qh) : NaN;
            if (e > 0 && e <= 100) { reg.en = e; reg.pn = gam * qd * u * hI / (e / 100); S.p('El rendimiento es el del punto semejante $Q_h$:'); S.eq(X`\eta = ${lx(fmt(e, 1))}\,\%, \qquad P_e = \frac{\gamma\,Q\,H_I}{\eta} = ${L(reg.pn)}\,\mathrm{kW}`); }
            if (ok(reg.pv) && ok(reg.pn) && reg.pv > reg.pn) S.p(`Con la velocidad se gastan $${L(reg.pv - reg.pn)}\\,\\mathrm{kW}$ menos que con la válvula (un $${lx(fmt(100 * (1 - reg.pn / reg.pv), 0))}\\,\\%$).`);
            if (r > 1.2) avisos.push('Para el caudal deseado habría que subir la velocidad más de un 20 %: comprueba que el fabricante lo permite.');
          }
        }
      }
    }

    return { ...base, Q, H, K, Ka, q1, Hu, Pu, Pe, et, qbep, ebep, NPd, NPr, estado, hmax, Qlim, perdidas: K * Q * Q, hasp: ha, sola, reg, iter, tub, extra, pasos: S.pasos, avisos,
      va: tub ? tub.a.cv * Q : NaN, vi: tub ? tub.i.cv * Q : NaN };
  }

  // ---------- elección entre varias bombas ----------
  // lista: [{ n: nombre, sol }]. Descarta las que no valen y, de las demás, toma la de mayor rendimiento.
  function elegir(lista, qmin, uq, mar) {
    const un = UNI[uq] || UNI.m3h, pide = ok(qmin) && qmin > 0;
    const r = lista.map(({ n, sol }) => {
      const m = [];
      if (sol.err) m.push(sol.cod === 'altura' ? 'No da la altura' : 'Datos incompletos');
      else {
        if (pide && sol.Q < qmin * (1 - 1e-9)) m.push('No llega al caudal mínimo');
        if (sol.extra) m.push('Fuera de su curva');
        if (sol.estado === 'cavita') m.push('Cavita');
        else if (sol.estado === 'justo') m.push('Poco margen de NPSH');
        else if (sol.estado === 'sin') m.push('Falta su NPSH');
      }
      return { n, sol, motivos: m, vale: !m.length };
    });
    const val = r.map((x, i) => i).filter((i) => r[i].vale), eta = (i) => (ok(r[i].sol.et) ? r[i].sol.et : -1);
    // a igual rendimiento, la que menos potencia pide
    val.sort((a, b) => (Math.abs(eta(a) - eta(b)) > 0.05 ? eta(b) - eta(a) : (r[a].sol.Pe || 0) - (r[b].sol.Pe || 0)));
    const mejor = val.length ? val[0] : -1, S = secciones();
    S.P('Elección de la bomba');
    S.p('Se calcula el punto de funcionamiento de cada bomba en la misma instalación. Una bomba vale si cumple todo esto:');
    S.p(`1) Vence la altura de la instalación. ${pide ? `2) Mueve al menos $${Lk(qmin)}\\,${un.x}$. 3)` : '2)'} Trabaja dentro de los caudales de su catálogo. ${pide ? '4)' : '3)'} No cavita: $NPSH_d - NPSH_r \\ge ${Lk(mar)}\\,\\mathrm{m}$.`);
    const v = (x, t) => (ok(x) ? t : '\\text{—}');
    S.eq(X`\begin{array}{l|cccc|l} \text{Bomba} & Q\ (${un.x}) & H\ (\text{m}) & \eta\ (\%) & NPSH_d - NPSH_r\ (\text{m}) & \\\\ \hline ${r.map((x) => [`\\text{${x.n}}`, v(x.sol.Q, L(x.sol.Q)), v(x.sol.H, L(x.sol.H)), v(x.sol.et, lx(fmt(x.sol.et, 1))), v(x.sol.NPd - x.sol.NPr, L(x.sol.NPd - x.sol.NPr)), `\\text{${x.vale ? 'Vale' : x.motivos.join(', ')}}`].join(' & ')).join('\\\\ ')} \end{array}`);
    let nota = '';
    if (mejor < 0) S.p('Ninguna cumple todas las condiciones.');
    else {
      const b = r[mejor];
      const solo = val.length === 1;
      S.p(solo ? `Solo vale **${b.n}**.` : ok(b.sol.et) ? `Valen ${val.length}. La de mayor rendimiento en su punto de funcionamiento es **${b.n}**, con $\\eta = ${lx(fmt(b.sol.et, 1))}\\,\\%$.` : `Valen ${val.length}, pero sin sus curvas de rendimiento no se pueden comparar. Se muestra **${b.n}**.`);
      const men = val.filter((i) => ok(r[i].sol.Pe)).sort((a, c) => r[a].sol.Pe - r[c].sol.Pe)[0];
      if (men != null && men !== mejor && ok(b.sol.Pe) && r[men].sol.Pe < b.sol.Pe * 0.995) {
        nota = `${r[men].n} tiene peor rendimiento, pero gasta menos potencia (${F(r[men].sol.Pe)} kW frente a ${F(b.sol.Pe)}) porque trabaja con otro caudal y otra altura.`;
        S.p(nota.replace(/([\d,]+) kW frente a ([\d,]+)/, (_, x, y) => `$${lx(x)}\\,\\mathrm{kW}$ frente a $${lx(y)}\\,\\mathrm{kW}$`));
      }
    }
    return { r, mejor, validas: val, nota, paso: S.pasos[0] };
  }

  // ---------- LaTeX completo para copiar ----------
  function latex(sol, titulo) {
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb}', '\\begin{document}', ''];
    const txt = (s) => s.replace(/³/g, '$^3$').replace(/%/g, '\\%');
    for (const s of sol.pasos) {
      out.push('\\section*{' + txt(s.t) + '}');
      for (const b of s.b) {
        if (b.p) out.push(b.p.split('$').map((t, i) => (i % 2 ? t : t.replace(/%/g, '\\%'))).join('$').replace(/\*\*(.+?)\*\*/g, '\\textbf{$1}') + '\n');
        else out.push('\\[ ' + b.eq + ' \\]\n');
      }
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Bombas = { resolver, elegir, latex, fmt, fsig, F, UNI, pvAgua, rhoAgua, muAgua, patmAlt, fDarcy, ajustar };
})(typeof window !== 'undefined' ? window : globalThis);
