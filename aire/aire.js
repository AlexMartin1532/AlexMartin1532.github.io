// Propiedades del aire como gas ideal. Sin DOM: también se carga en Node.
// Modelo "var": cp(T) de la mezcla N2/O2/Ar con polinomios NASA de 7 coeficientes
// (GRI-Mech 3.0), referido como la tabla A-17 del Çengel (h = 300,19 kJ/kg y
// s° = 1,70203 kJ/(kg·K) a 300 K). Modelo "const": aire estándar frío con k fijo.
(function (g) {
  const Ru = 8.314462618, M = 28.97, R = Ru / M; // R = 0,28700 kJ/(kg·K)
  const N2L = [3.298677, 1.4082404e-3, -3.963222e-6, 5.641515e-9, -2.444854e-12, -1020.8999, 3.950372];
  const N2H = [2.92664, 1.4879768e-3, -5.68476e-7, 1.0097038e-10, -6.753351e-15, -922.7977, 5.980528];
  const O2L = [3.78245636, -2.99673416e-3, 9.84730201e-6, -9.68129509e-9, 3.24372837e-12, -1063.94356, 3.65767573];
  const O2H = [3.28253784, 1.48308754e-3, -7.57966669e-7, 2.09470555e-10, -2.16717794e-14, -1088.45772, 5.45323129];
  const AR = [2.5, 0, 0, 0, 0, -745.375, 4.366];
  const MIX = [[0.7812, N2L, N2H], [0.2096, O2L, O2H], [0.0092, AR, AR]];
  const fH = (a, T) => a[0] * T + a[1] * T * T / 2 + a[2] * T ** 3 / 3 + a[3] * T ** 4 / 4 + a[4] * T ** 5 / 5 + a[5];
  const fS = (a, T) => a[0] * Math.log(T) + a[1] * T + a[2] * T * T / 2 + a[3] * T ** 3 / 3 + a[4] * T ** 4 / 4 + a[6];
  const fC = (a, T) => a[0] + a[1] * T + a[2] * T * T + a[3] * T ** 3 + a[4] * T ** 4;
  const mix = (f, T) => MIX.reduce((acc, [x, lo, hi]) => acc + x * f(T < 1000 ? lo : hi, T), 0) * R;
  const dh = 300.19 - mix(fH, 300), ds = 1.70203 - mix(fS, 300);
  const T0 = 298.15, P0 = 101.325; // referencia de la entropía mostrada

  function biseccion(f, y, lo, hi) {
    let flo = f(lo) - y, fhi = f(hi) - y;
    if (flo * fhi > 0) return NaN;
    for (let i = 0; i < 100; i++) {
      const m = 0.5 * (lo + hi), fm = f(m) - y;
      if (fm === 0 || hi - lo < 1e-10) return m;
      if (fm * flo < 0) { hi = m; fhi = fm; } else { lo = m; flo = fm; }
    }
    return 0.5 * (lo + hi);
  }

  function variable() {
    const h = (T) => mix(fH, T) + dh;
    const s0 = (T) => mix(fS, T) + ds;
    const s300 = s0(300);
    const m = {
      tipo: 'var', R, Tmin: 200, Tmax: 3000,
      cp: (T) => mix(fC, T), cv: (T) => mix(fC, T) - R, k: (T) => mix(fC, T) / (mix(fC, T) - R),
      h, u: (T) => h(T) - R * T, s0,
      Pr: (T) => 1.386 * Math.exp((s0(T) - s300) / R),
      vr: (T) => 621.2 * (T / 300) / Math.exp((s0(T) - s300) / R),
    };
    return completar(m);
  }
  function constante(k) {
    const cp = R * k / (k - 1), cv = R / (k - 1);
    const m = {
      tipo: 'const', R, Tmin: 1, Tmax: 1e5, kc: k, cpc: cp, cvc: cv,
      cp: () => cp, cv: () => cv, k: () => k,
      h: (T) => cp * T, u: (T) => cv * T, s0: (T) => cp * Math.log(T / T0),
      Pr: (T) => Math.pow(T, k / (k - 1)), vr: (T) => Math.pow(T, -1 / (k - 1)),
    };
    return completar(m);
  }
  function completar(m) {
    const lo = m.Tmin, hi = m.Tmax;
    const inv = (f) => (y) => biseccion(f, y, lo, hi);
    m.T_h = inv(m.h); m.T_u = inv(m.u); m.T_s0 = inv(m.s0); m.T_Pr = inv(m.Pr);
    m.T_vr = (y) => biseccion((T) => -m.vr(T), -y, lo, hi);
    m.s0ref = m.s0(T0);
    // entropía del estado, referida a 25 °C y 1 atm
    m.s = (T, p) => m.s0(T) - m.s0ref - R * Math.log(p / P0);
    m.estado = (T, p) => {
      const v = R * T / p;
      return { T, p, v, u: m.u(T), h: m.h(T), s: m.s(T, p) };
    };
    return m;
  }

  // Filas de la tabla de aire (tipo A-17) que rodean a T, para la interpolación a mano
  function paso(T) { return T < 600 ? 10 : T < 1300 ? 20 : T < 2300 ? 50 : 100; }
  function filas(T) {
    let a = 200;
    while (a + paso(a) <= T + 1e-9 && a < 3000) a += paso(a);
    const b = a + paso(a);
    return [a, b];
  }

  g.Aire = { R, M, T0, P0, variable, constante, filas, paso, biseccion };
})(typeof window !== 'undefined' ? window : globalThis);
