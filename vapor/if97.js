/* Propiedades del agua según IAPWS-IF97 (regiones 1, 2, 3 y 4).
   Unidades: T en K, p en MPa, v en m³/kg, h y u en kJ/kg, s en kJ/(kg·K). */
(function (root) {
'use strict';
const R = 0.461526, Tc = 647.096, pc = 22.064, rhoc = 322;
const I1 = [0,0,0,0,0,0,0,0,1,1,1,1,1,1,2,2,2,2,2,3,3,3,4,4,4,5,8,8,21,23,29,30,31,32], J1 = [-2,-1,0,1,2,3,4,5,-9,-7,-1,0,1,3,-3,0,1,3,17,-4,0,6,-5,-2,10,-8,-11,-6,-29,-31,-38,-39,-40,-41], N1 = [0.14632971213167,-0.84548187169114,-3.756360367204,3.3855169168385,-0.95791963387872,0.15772038513228,-0.016616417199501,0.00081214629983568,0.00028319080123804,-0.00060706301565874,-0.018990068218419,-0.032529748770505,-0.021841717175414,-5.283835796993e-05,-0.00047184321073267,-0.00030001780793026,4.7661393906987e-05,-4.4141845330846e-06,-7.2694996297594e-16,-3.1679644845054e-05,-2.8270797985312e-06,-8.5205128120103e-10,-2.2425281908e-06,-6.5171222895601e-07,-1.4341729937924e-13,-4.0516996860117e-07,-1.2734301741641e-09,-1.7424871230634e-10,-6.8762131295531e-19,1.4478307828521e-20,2.6335781662795e-23,-1.1947622640071e-23,1.8228094581404e-24,-9.3537087292458e-26];
const I2 = [1,1,1,1,1,2,2,2,2,2,3,3,3,3,3,4,4,4,5,6,6,6,7,7,7,8,8,9,10,10,10,16,16,18,20,20,20,21,22,23,24,24,24], J2 = [0,1,2,3,6,1,2,4,7,36,0,1,3,6,35,1,2,3,7,3,16,35,0,11,25,8,36,13,4,10,14,29,50,57,20,35,48,21,53,39,26,40,58], N2 = [-0.0017731742473213,-0.017834862292358,-0.045996013696365,-0.057581259083432,-0.05032527872793,-3.3032641670203e-05,-0.00018948987516315,-0.0039392777243355,-0.043797295650573,-2.6674547914087e-05,2.0481737692309e-08,4.3870667284435e-07,-3.227767723857e-05,-0.0015033924542148,-0.040668253562649,-7.8847309559367e-10,1.2790717852285e-08,4.8225372718507e-07,2.2922076337661e-06,-1.6714766451061e-11,-0.0021171472321355,-23.895741934104,-5.905956432427e-18,-1.2621808899101e-06,-0.038946842435739,1.1256211360459e-11,-8.2311340897998,1.9809712802088e-08,1.0406965210174e-19,-1.0234747095929e-13,-1.0018179379511e-09,-8.0882908646985e-11,0.10693031879409,-0.33662250574171,8.9185845355421e-25,3.0629316876232e-13,-4.2002467698208e-06,-5.9056029685639e-26,3.7826947613457e-06,-1.2768608934681e-15,7.3087610595061e-29,5.5414715350778e-17,-9.436970724121e-07];
const J0 = [0,1,-5,-4,-3,-2,-1,2,3], N0 = [-9.6927686500217,10.086655968018,-0.005608791128302,0.071452738081455,-0.40710498223928,1.4240819171444,-4.383951131945,-0.28408632460772,0.021268463753307];
const I3 = [0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,2,2,3,3,3,3,3,4,4,4,4,5,5,5,6,6,6,7,8,9,9,10,10,11], J3 = [0,1,2,7,10,12,23,2,6,15,17,0,2,6,7,22,26,0,2,4,16,26,0,2,4,26,1,3,26,0,2,26,2,26,2,26,0,1,26], N3 = [-15.732845290239,20.944396974307,-7.6867707878716,2.6185947787954,-2.808078114862,1.2053369696517,-0.0084566812812502,-1.2654315477714,-1.1524407806681,0.88521043984318,-0.64207765181607,0.38493460186671,-0.85214708824206,4.8972281541877,-3.0502617256965,0.039420536879154,0.12558408424308,-0.2799932969871,1.389979956946,-2.018991502357,-0.0082147637173963,-0.47596035734923,0.0439840744735,-0.44476435428739,0.90572070719733,0.70522450087967,0.10770512626332,-0.32913623258954,-0.50871062041158,-0.022175400873096,0.094260751665092,0.16436278447961,-0.013503372241348,-0.014834345352472,0.00057922953628084,0.0032308904703711,8.0964802996215e-05,-0.00016557679795037,-4.4923899061815e-05];
const NS = [0, 0.11670521452767e4, -0.72421316703206e6, -0.17073846940092e2, 0.12020824702470e5, -0.32325550322333e7, 0.14915108613530e2, -0.48232657361591e4, 0.40511340542057e6, -0.23855557567849, 0.65017534844798e3];
const T1min = 273.15, Tmax = 1073.15, pmax = 100, pmin = 1e-5;

function psat(T) {
  if (T >= Tc) return pc;
  const n = NS, th = T + n[9] / (T - n[10]);
  const A = th * th + n[1] * th + n[2], B = n[3] * th * th + n[4] * th + n[5], C = n[6] * th * th + n[7] * th + n[8];
  return (2 * C / (-B + Math.sqrt(B * B - 4 * A * C))) ** 4;
}
function Tsat(p) {
  if (p >= pc) return Tc;
  const n = NS, b = p ** 0.25;
  const E = b * b + n[3] * b + n[6], F = n[1] * b * b + n[4] * b + n[7], G = n[2] * b * b + n[5] * b + n[8];
  const D = 2 * G / (-F - Math.sqrt(F * F - 4 * E * G));
  return (n[10] + D - Math.sqrt((n[10] + D) ** 2 - 4 * (n[9] + n[10] * D))) / 2;
}
function p23(T) { return 0.34805185628969e3 - 0.11671859879975e1 * T + 0.10192970039326e-2 * T * T; }
function T23(p) { return 0.57254459862746e3 + Math.sqrt((p - 0.13918839778870e2) / 0.10192970039326e-2); }

function out(T, p, v, h, s, cp, cv, w, reg) { return { T, p, v, h, s, u: h - p * 1000 * v, cp, cv, w, reg }; }

function r1(T, p) {
  const tau = 1386 / T, pi = p / 16.53, a = 7.1 - pi, b = tau - 1.222;
  let g = 0, gp = 0, gpp = 0, gt = 0, gtt = 0, gpt = 0;
  for (let k = 0; k < 34; k++) {
    const I = I1[k], J = J1[k], n = N1[k], aI = a ** I, bJ = b ** J;
    g += n * aI * bJ;
    gp -= n * I * aI / a * bJ;
    gpp += n * I * (I - 1) * aI / a / a * bJ;
    gt += n * J * aI * bJ / b;
    gtt += n * J * (J - 1) * aI * bJ / b / b;
    gpt -= n * I * J * aI / a * bJ / b;
  }
  const v = pi * gp * R * T / p / 1000, h = tau * gt * R * T, s = R * (tau * gt - g);
  const cp = -R * tau * tau * gtt, cv = R * (-tau * tau * gtt + (gp - tau * gpt) ** 2 / gpp);
  const w = Math.sqrt(R * T * 1000 * gp * gp / ((gp - tau * gpt) ** 2 / (tau * tau * gtt) - gpp));
  return out(T, p, v, h, s, cp, cv, w, 1);
}
function r2(T, p) {
  const tau = 540 / T, pi = p, b = tau - 0.5;
  let g0 = Math.log(pi), g0t = 0, g0tt = 0;
  for (let k = 0; k < 9; k++) { const J = J0[k], n = N0[k]; g0 += n * tau ** J; g0t += n * J * tau ** (J - 1); g0tt += n * J * (J - 1) * tau ** (J - 2); }
  let gr = 0, grp = 0, grpp = 0, grt = 0, grtt = 0, grpt = 0;
  for (let k = 0; k < 43; k++) {
    const I = I2[k], J = J2[k], n = N2[k], pI = pi ** I, bJ = b ** J;
    gr += n * pI * bJ;
    grp += n * I * pI / pi * bJ;
    grpp += n * I * (I - 1) * pI / pi / pi * bJ;
    grt += n * J * pI * bJ / b;
    grtt += n * J * (J - 1) * pI * bJ / b / b;
    grpt += n * I * J * pI / pi * bJ / b;
  }
  const v = pi * (1 / pi + grp) * R * T / p / 1000, h = tau * (g0t + grt) * R * T, s = R * (tau * (g0t + grt) - (g0 + gr));
  const cp = -R * tau * tau * (g0tt + grtt);
  const cv = R * (-tau * tau * (g0tt + grtt) - (1 + pi * grp - tau * pi * grpt) ** 2 / (1 - pi * pi * grpp));
  const w = Math.sqrt(R * T * 1000 * (1 + 2 * pi * grp + pi * pi * grp * grp) / (1 - pi * pi * grpp + (1 + pi * grp - tau * pi * grpt) ** 2 / (tau * tau * (g0tt + grtt))));
  return out(T, p, v, h, s, cp, cv, w, 2);
}
function p3(rho, T) {
  const d = rho / rhoc, tau = Tc / T;
  let fd = 1.0658070028513 / d;
  for (let k = 0; k < 39; k++) { const I = I3[k]; if (I) fd += N3[k] * I * d ** (I - 1) * tau ** J3[k]; }
  return d * fd * R * T * rho / 1000;
}
function r3(rho, T) {
  const d = rho / rhoc, tau = Tc / T, n0 = 1.0658070028513;
  let f = n0 * Math.log(d), fd = n0 / d, fdd = -n0 / d / d, ft = 0, ftt = 0, fdt = 0;
  for (let k = 0; k < 39; k++) {
    const I = I3[k], J = J3[k], n = N3[k], dI = d ** I, tJ = tau ** J;
    f += n * dI * tJ;
    fd += n * I * dI / d * tJ;
    fdd += n * I * (I - 1) * dI / d / d * tJ;
    ft += n * J * dI * tJ / tau;
    ftt += n * J * (J - 1) * dI * tJ / tau / tau;
    fdt += n * I * J * dI / d * tJ / tau;
  }
  const p = d * fd * R * T * rho / 1000, h = R * T * (tau * ft + d * fd), s = R * (tau * ft - f);
  const cv = -R * tau * tau * ftt, cp = R * (-tau * tau * ftt + (d * fd - d * tau * fdt) ** 2 / (2 * d * fd + d * d * fdd));
  const w = Math.sqrt(R * T * 1000 * (2 * d * fd + d * d * fdd - (d * fd - d * tau * fdt) ** 2 / (tau * tau * ftt)));
  return out(T, p, 1 / rho, h, s, cp, cv, w, 3);
}
function bisect(f, a, b, it = 80) {
  let fa = f(a);
  for (let k = 0; k < it; k++) {
    const m = (a + b) / 2, fm = f(m);
    if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m;
    if (Math.abs(b - a) < 1e-12 * Math.max(1, Math.abs(m))) break;
  }
  return (a + b) / 2;
}
// Raíces de p3(ρ,T) = p en [lo, hi], buscando cambios de signo.
function roots3(p, T, lo, hi) {
  const r = [], f = (x) => p3(x, T) - p;
  let x0 = lo, f0 = f(x0);
  while (x0 < hi) {
    const st = Math.abs(x0 - rhoc) < 60 ? 0.25 : 2, x1 = Math.min(hi, x0 + st), f1 = f(x1);
    if (f0 === 0) r.push(x0); else if ((f0 > 0) !== (f1 > 0)) r.push(bisect(f, x0, x1, 60));
    x0 = x1; f0 = f1;
  }
  return r;
}
const satCache = new Map();
// Densidades de saturación en la región 3 (623,15 K < T < Tc)
function sat3(T) {
  const key = T.toFixed(9);
  if (satCache.has(key)) return satCache.get(key);
  const ps = psat(T), r = roots3(ps, T, 80, 760);
  const res = r.length >= 2 ? { L: r[r.length - 1], V: r[0] } : { L: rhoc, V: rhoc };
  if (satCache.size > 5000) satCache.clear();
  satCache.set(key, res);
  return res;
}
function rho3(p, T) {
  const f = (x) => p3(x, T) - p;
  let lo, hi;
  if (T < Tc) {
    const s3 = sat3(T);
    if (p >= psat(T)) { lo = s3.L; hi = 800; } else { lo = 20; hi = s3.V; }
  } else { lo = 20; hi = 800; }
  if ((f(lo) > 0) === (f(hi) > 0)) {
    const r = roots3(p, T, 20, 800);
    if (!r.length) return NaN;
    return p >= psat(Math.min(T, Tc)) ? r[r.length - 1] : r[0];
  }
  return bisect(f, lo, hi, 100);
}
// Región de IF97 para (T, p) fuera de la campana
function region(T, p) {
  if (T < T1min - 1e-9 || T > Tmax + 1e-9 || p <= 0 || p > pmax + 1e-9) return 0;
  if (T <= 623.15) return p >= psat(T) ? 1 : 2;
  if (T <= 863.15 && p > p23(T)) return 3;
  return 2;
}
function pt(T, p) {
  const r = region(T, p);
  if (r === 1) return r1(T, p);
  if (r === 2) return r2(T, p);
  if (r === 3) { const o = r3(rho3(p, T), T); o.p = p; o.u = o.h - p * 1000 * o.v; return o; }
  return null;
}
// Líquido y vapor saturados a T (K)
function satT(T) {
  if (T < T1min || T > Tc) return null;
  const p = psat(T);
  if (T <= 623.15) return { T, p, L: r1(T, p), V: r2(T, p) };
  if (T >= Tc - 1e-6) { const c = r3(rhoc, Tc); c.p = pc; return { T: Tc, p: pc, L: c, V: c }; }
  const d = sat3(T), L = r3(d.L, T), V = r3(d.V, T);
  L.p = V.p = p; L.u = L.h - p * 1000 * L.v; V.u = V.h - p * 1000 * V.v;
  return { T, p, L, V };
}
function satP(p) { if (p < psat(T1min) || p > pc) return null; return satT(Tsat(p)); }
function mezcla(sat, x) {
  const L = sat.L, V = sat.V, m = (k) => L[k] + x * (V[k] - L[k]);
  return { T: sat.T, p: sat.p, v: m('v'), h: m('h'), s: m('s'), u: m('u'), x, reg: 4 };
}
function fase(o) {
  if (o.reg === 4) return 'mezcla';
  if (o.T >= Tc && o.p >= pc) return 'supercrítico';
  if (o.T >= Tc) return 'gas';
  if (o.p >= pc) return 'líquido';
  return o.T < Tsat(o.p) ? 'líquido' : 'vapor';
}
// Estado a partir de (p, y) con y = 'h' o 's'
function pY(p, y, val) {
  if (!(p > 0 && p <= pmax)) return { err: 'p fuera de rango' };
  const f = (T) => pt(T, p)[y] - val;
  if (p < pc) {
    const sat = satP(p);
    if (sat) {
      if (val >= sat.L[y] && val <= sat.V[y]) return mezcla(sat, (val - sat.L[y]) / (sat.V[y] - sat.L[y]));
      if (val < sat.L[y]) {
        if (f(T1min) > 0) return { err: 'por debajo de 0 °C' };
        return pt(bisect(f, T1min, sat.T - 1e-9), p);
      }
      if (f(Tmax) < 0) return { err: 'por encima de 800 °C' };
      return pt(bisect(f, sat.T + 1e-9, Tmax), p);
    }
  }
  if (f(T1min) > 0) return { err: 'por debajo de 0 °C' };
  if (f(Tmax) < 0) return { err: 'por encima de 800 °C' };
  return pt(bisect(f, T1min, Tmax), p);
}
// Estado a partir de (T, s)
function Ts(T, s) {
  if (!(T >= T1min && T <= Tmax)) return { err: 'T fuera de rango' };
  let a = Math.log(pmin), b = Math.log(pmax);
  if (T < Tc) {
    const sat = satT(T);
    if (s >= sat.L.s && s <= sat.V.s) return mezcla(sat, (s - sat.L.s) / (sat.V.s - sat.L.s));
    if (s < sat.L.s) a = Math.log(sat.p * (1 + 1e-12)); else b = Math.log(sat.p * (1 - 1e-12));
  }
  const f = (lp) => pt(T, Math.exp(lp)).s - s;
  if (f(a) < 0) return { err: 'entropía demasiado alta para esa T' };
  if (f(b) > 0) return { err: 'entropía demasiado baja (más de 100 MPa)' };
  return pt(T, Math.exp(bisect(f, a, b, 70)));
}
const W = { R, Tc, pc, rhoc, T1min, Tmax, pmax, pmin, psat, Tsat, p23, T23, r1, r2, r3, rho3, region, pt, satT, satP, mezcla, fase, pY, Ts };
if (typeof module !== 'undefined' && module.exports) module.exports = W; else root.IF97 = W;
})(typeof self !== 'undefined' ? self : this);
