/* Propiedades del R134a (1,1,1,2-tetrafluoroetano) con la ecuación de estado de
   Tillner-Roth y Baehr (1994), energía libre de Helmholtz. La misma que usan
   NIST REFPROP y CoolProp.
   Unidades: T en K, p en MPa, v en m³/kg, h y u en kJ/kg, s en kJ/(kg·K). */
(function (root) {
'use strict';
const M = 102.032, R = 8.314471 / M; // kJ/(kg·K)
const Tc = 374.18, rhoc = 508; // K, kg/m³ (reducción de la ecuación)
const Ttr = 169.85, Tmin = 173.15, Tmax = 453.15, pmax = 20;
// gas ideal: ln δ + a1 + a2 τ + c ln τ + Σ n τ^t
const A1 = -1.019535, A2 = 9.047135, C0 = -1.629789, N0 = [-9.723916, -3.92717], T0 = [-0.5, -0.75];
// residual: Σ n δ^d τ^t exp(-δ^l)
const D = [2, 1, 3, 6, 6, 1, 1, 2, 5, 2, 2, 4, 1, 4, 1, 2, 4, 1, 5, 3, 10];
const Lx = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 4];
const N = [0.05586817, 0.498223, 0.02458698, 0.0008570145, 0.0004788584, -1.800808, 0.2671641, -0.04781652, 0.01423987, 0.3324062, -0.007485907, 0.0001017263, -0.5184567, -0.08692288, 0.2057144, -0.005000457, 0.0004603262, -0.003497836, 0.006995038, -0.01452184, -0.0001285458];
const Tt = [-0.5, 0, 0, 0, 1.5, 1.5, 2, 2, 1, 3, 5, 1, 5, 5, 6, 10, 10, 10, 18, 22, 50];

function ar(d, t) {
  let a = 0, ad = 0, add = 0, at = 0, att = 0, adt = 0;
  for (let k = 0; k < 21; k++) {
    const n = N[k], di = D[k], ti = Tt[k], l = Lx[k];
    const dl = l ? d ** l : 0, e = l ? Math.exp(-dl) : 1;
    const base = n * d ** di * t ** ti * e;
    const f = di - l * dl;
    a += base;
    ad += base * f / d;
    add += base * (f * (f - 1) - l * l * dl) / (d * d);
    at += base * ti / t;
    att += base * ti * (ti - 1) / (t * t);
    adt += base * f * ti / (d * t);
  }
  return { a, ad, add, at, att, adt };
}
function a0(d, t) {
  let a = Math.log(d) + A1 + A2 * t + C0 * Math.log(t), at = A2 + C0 / t, att = -C0 / (t * t);
  for (let k = 0; k < 2; k++) { a += N0[k] * t ** T0[k]; at += N0[k] * T0[k] * t ** (T0[k] - 1); att += N0[k] * T0[k] * (T0[k] - 1) * t ** (T0[k] - 2); }
  return { a, at, att };
}
const pRho = (rho, T) => { const d = rho / rhoc, r = ar(d, Tc / T); return rho * R * T * (1 + d * r.ad) / 1000; }; // MPa
const dpdrho = (rho, T) => { const d = rho / rhoc, r = ar(d, Tc / T); return R * T * (1 + 2 * d * r.ad + d * d * r.add) / 1000; };

// desplazamiento del origen de h y s (se fija con setRef)
let H0 = 0, S0 = 0, ref = 'ASHRAE';
function props(rho, T) {
  const d = rho / rhoc, t = Tc / T, r = ar(d, t), i = a0(d, t);
  const p = rho * R * T * (1 + d * r.ad) / 1000;
  const h = R * T * (1 + t * (i.at + r.at) + d * r.ad) + H0;
  const s = R * (t * (i.at + r.at) - i.a - r.a) + S0;
  const cv = -R * t * t * (i.att + r.att);
  const num = 1 + d * r.ad - d * t * r.adt, den = 1 + 2 * d * r.ad + d * d * r.add;
  const cp = cv + R * num * num / den;
  const w = Math.sqrt(Math.max(0, 1000 * R * T * (den - num * num / (t * t * (i.att + r.att)))));
  return { T, p, v: 1 / rho, rho, h, s, u: h - p * 1000 / rho, cp, cv, w };
}

// ---------- saturación ----------
function ancP(T) { // ecuación auxiliar de presión de vapor (CoolProp), para arrancar
  const n = [0.4331478287291047, -9.090302559074352, 2.1476074125217703, -1.557687007603464, -3.5020328972698604, 14.958442337201044];
  const t = [0.845, 0.99, 1.14, 2.651, 4.507, 17.235], Tr = 374.21, th = Math.max(0, 1 - T / Tr);
  let s = 0; for (let k = 0; k < 6; k++) s += n[k] * th ** t[k];
  return 4.05928 * Math.exp(Tr / T * s);
}
function ancRL(T) {
  const n = [18.772731940930015, -51.49939472178225, 40.793536440596085, -1481.6500471538966, 1600.534434298925, -67338.52423732559];
  const t = [0.673, 0.994, 1.257, 5.783, 5.943, 19.94], th = Math.max(0, 1 - T / 374.21);
  let s = 0; for (let k = 0; k < 6; k++) s += n[k] * th ** t[k];
  return 5017.053 * M / 1000 * (1 + s);
}
function ancRV(T) {
  const n = [-5.147386240766544, 5.34618043286371, -7.611015272838434, -28.85436432788653, -9.079306067130748, 64.0];
  const t = [0.476, 0.966, 1.321, 8.491, 13.463, 13.463], th = Math.max(0, 1 - T / 374.21);
  let s = 0; for (let k = 0; k < 6; k++) s += n[k] * th ** t[k];
  return 5017.053 * M / 1000 * Math.exp(374.21 / T * s);
}
const cacheT = new Map();
// Método de Akasaka (2008): igualdad de presión y de energía de Gibbs
function satT(T) {
  if (T >= Tc - 1e-9) { const c = props(rhoc, Tc); return { T: Tc, p: c.p, L: c, V: c }; }
  const key = T.toFixed(9);
  if (cacheT.has(key)) return cacheT.get(key);
  if (T > 373.8) { // muy cerca del punto crítico: ley de escala entre 373,8 K y el punto crítico
    const s0 = satT(373.8), f = ((Tc - T) / (Tc - 373.8)) ** 0.325;
    const L = props(rhoc + (s0.L.rho - rhoc) * f, T), V = props(rhoc + (s0.V.rho - rhoc) * f, T);
    const p = (L.p + V.p) / 2; L.p = p; V.p = p;
    const o = { T, p, L, V }; cacheT.set(key, o); return o;
  }
  const t = Tc / T;
  let dL = ancRL(T) / rhoc, dV = ancRV(T) / rhoc;
  for (let it = 0; it < 100; it++) {
    const rL = ar(dL, t), rV = ar(dV, t);
    const JL = dL * (1 + dL * rL.ad), JV = dV * (1 + dV * rV.ad);
    const KL = dL * rL.ad + rL.a + Math.log(dL), KV = dV * rV.ad + rV.a + Math.log(dV);
    const JdL = 1 + 2 * dL * rL.ad + dL * dL * rL.add, JdV = 1 + 2 * dV * rV.ad + dV * dV * rV.add;
    const KdL = 2 * rL.ad + dL * rL.add + 1 / dL, KdV = 2 * rV.ad + dV * rV.add + 1 / dV;
    const det = JdV * KdL - JdL * KdV;
    let ddL = ((KV - KL) * JdV - (JV - JL) * KdV) / det, ddV = ((KV - KL) * JdL - (JV - JL) * KdL) / det;
    // limitar el paso
    const lim = 0.5;
    if (Math.abs(ddL) > lim * dL) ddL = Math.sign(ddL) * lim * dL;
    if (Math.abs(ddV) > lim * dV) ddV = Math.sign(ddV) * lim * dV;
    dL += ddL; dV += ddV;
    if (Math.abs(ddL / dL) < 1e-13 && Math.abs(ddV / dV) < 1e-13) break;
  }
  const L = props(dL * rhoc, T), V = props(dV * rhoc, T);
  const p = (L.p + V.p) / 2; L.p = p; V.p = p;
  const o = { T, p, L, V };
  if (cacheT.size > 3000) cacheT.clear();
  cacheT.set(key, o);
  return o;
}
const psat = (T) => (T >= Tc ? satT(Tc).p : satT(T).p);
let pc = 0;
function Tsat(p) {
  if (p >= pc) return Tc;
  // Newton sobre ln p con la pendiente de Clausius-Clapeyron
  let T = 300;
  // arranque por bisección sobre la auxiliar
  let a = Ttr, b = Tc;
  for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (ancP(m) < p) a = m; else b = m; }
  T = Math.min((a + b) / 2, Tc - 1e-6);
  for (let it = 0; it < 30; it++) {
    const s = satT(T), f = Math.log(s.p / p);
    const dlnpdT = (s.V.h - s.L.h) / (T * (s.V.v - s.L.v) * s.p * 1000); // Clausius-Clapeyron
    let Tn = T - f / dlnpdT;
    if (Tn >= Tc) Tn = (T + Tc) / 2;
    if (Math.abs(Tn - T) < 1e-10) { T = Tn; break; }
    T = Tn;
  }
  return T;
}
function satP(p) { return satT(Tsat(p)); }
function mezcla(sat, x) {
  const m = (k) => sat.L[k] + x * (sat.V[k] - sat.L[k]);
  return { T: sat.T, p: sat.p, v: m('v'), h: m('h'), s: m('s'), u: m('u'), x, reg: 4 };
}

// ---------- densidad a partir de T y p ----------
function rhoTP(T, p, fase) {
  // fase: 'L' líquido, 'V' vapor, o nada
  let rho;
  if (T < Tc) {
    const ps = psat(T);
    if (!fase) fase = p > ps ? 'L' : 'V';
    rho = fase === 'L' ? Math.max(ancRL(T), 1.02 * satT(T).L.rho) : Math.min(p * 1000 / (R * T), 0.98 * satT(T).V.rho);
  } else {
    rho = p * 1000 / (R * T);
    if (p > 4) rho = Math.max(rho, 600);
  }
  for (let it = 0; it < 60; it++) {
    const f = pRho(rho, T) - p, df = dpdrho(rho, T);
    if (!(df > 0)) break;
    let rn = rho - f / df;
    if (rn <= 0) rn = rho / 2;
    if (rn > 1800) rn = (rho + 1800) / 2;
    if (Math.abs(rn - rho) < 1e-11 * rho) return rn;
    rho = rn;
  }
  // respaldo: bisección en una zona donde p crece con ρ
  let lo = 1e-6, hi = 1800;
  if (T < Tc) { const s = satT(T); if (fase === 'L') lo = s.L.rho; else hi = s.V.rho; }
  for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (pRho(m, T) < p) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
function pt(T, p) {
  const o = props(rhoTP(T, p), T);
  o.p = p;
  o.reg = T < Tc && p < pc ? (p > psat(T) ? 1 : 2) : (T >= Tc && p >= pc ? 3 : p >= pc ? 1 : 2);
  return o;
}

// ---------- estado a partir de p y otra propiedad (h o s) ----------
function resolverT(p, k, val, a, b) {
  let fa = pt(a, p)[k] - val, fb = pt(b, p)[k] - val;
  if (fa > 0) return { err: 'por debajo de ' + Math.round(a - 273.15) + ' °C' };
  if (fb < 0) return { err: 'por encima de ' + Math.round(b - 273.15) + ' °C' };
  // Illinois (regula falsi modificada)
  let side = 0, o;
  for (let it = 0; it < 100; it++) {
    const c = (a * fb - b * fa) / (fb - fa);
    o = pt(c, p);
    const fc = o[k] - val;
    if (Math.abs(fc) < 1e-9 * Math.max(1, Math.abs(val)) || Math.abs(b - a) < 1e-10) break;
    if (fc * fb > 0) { b = c; fb = fc; if (side === -1) fa /= 2; side = -1; }
    else { a = c; fa = fc; if (side === 1) fb /= 2; side = 1; }
  }
  return o;
}
function pY(p, k, val) {
  if (!(p > 0 && p <= pmax)) return { err: 'p fuera de rango' };
  if (p < pc) {
    if (p < psat(Tmin)) return { err: 'p demasiado baja' };
    const sat = satP(p), yL = sat.L[k], yV = sat.V[k];
    if (val >= yL && val <= yV) return mezcla(sat, (val - yL) / (yV - yL));
    if (val < yL) return resolverT(p, k, val, Tmin, sat.T - 1e-9);
    return resolverT(p, k, val, sat.T + 1e-9, Tmax);
  }
  return resolverT(p, k, val, Tmin, Tmax);
}
// estado a partir de T y s
function Ts(T, s) {
  if (!(T >= Tmin && T <= Tmax)) return { err: 'T fuera de rango' };
  if (T < Tc) {
    const sat = satT(T);
    if (s >= sat.L.s && s <= sat.V.s) return mezcla(sat, (s - sat.L.s) / (sat.V.s - sat.L.s));
  }
  // s disminuye al subir p a T constante: bisección en ln p
  let lo = Math.log(1e-4), hi = Math.log(pmax);
  if (T < Tc) { const ps = satT(T).p; if (s > satT(T).V.s) hi = Math.log(ps * (1 - 1e-9)); else lo = Math.log(ps * (1 + 1e-9)); }
  const f = (lp) => pt(T, Math.exp(lp)).s - s;
  if (f(lo) < 0) return { err: 'entropía demasiado alta para esa T' };
  if (f(hi) > 0) return { err: 'entropía demasiado baja para esa T (haría falta más de 20 MPa)' };
  for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; }
  return pt(T, Math.exp((lo + hi) / 2));
}

// ---------- estado de referencia ----------
// ASHRAE: h = 0 y s = 0 del líquido saturado a −40 °C (tablas de Çengel).
// IIR: h = 200 kJ/kg y s = 1 kJ/(kg·K) del líquido saturado a 0 °C (diagramas p-h de fabricantes).
function setRef(r) {
  H0 = 0; S0 = 0; cacheT.clear();
  const T = r === 'IIR' ? 273.15 : 233.15, L = satT(T).L;
  H0 = (r === 'IIR' ? 200 : 0) - L.h; S0 = (r === 'IIR' ? 1 : 0) - L.s;
  ref = r; cacheT.clear();
}
setRef('ASHRAE');
pc = satT(Tc).p; // presión crítica de la ecuación (≈ 4,0593 MPa)

root.R134a = { R, M, Tc, rhoc, get pc() { return pc; }, Ttr, Tmin, Tmax, pmax, get ref() { return ref; }, setRef, psat, Tsat, satT, satP, mezcla, pt, pY, Ts, props };
})(typeof window !== 'undefined' ? window : globalThis);
