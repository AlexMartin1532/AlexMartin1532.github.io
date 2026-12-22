// Círculo de Mohr: tensión plana y estado triaxial (3D).
// Sin DOM: resuelve tensiones principales, cortantes máximos, giros, criterios de fallo
// y la resolución paso a paso en LaTeX. Se puede cargar en Node para probar.
(function (g) {
  const X = String.raw;
  const RAD = Math.PI / 180;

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
    return fmt(x, Math.min(8, Math.max(0, n - 1 - Math.floor(Math.log10(a)))));
  }
  // tensión: 2 decimales hasta 10 000, luego enteros con 5 cifras significativas
  const F = (x) => (Math.abs(x) >= 1e5 ? fsig(x, 5) : Math.abs(x) < 0.1 && Math.abs(x) > 1e-9 ? fsig(x, 3) : fmt(x, 2));
  const Fa = (x) => fmt(x, 2); // ángulos
  const Fc = (x) => fmt(x, 4); // cosenos y adimensionales
  const lx = (s) => s.replace(/,/g, '{,}');
  const L = (x) => lx(F(x));
  const Lp = (x) => (x < 0 && F(x) !== '0,00' ? '(' + L(x) + ')' : L(x)); // con paréntesis si es negativo
  const La = (x) => lx(Fa(x)) + '^\\circ';
  const Lap = (x) => (x < 0 ? '(' + La(x) + ')' : La(x));
  const Lc = (x) => lx(Fc(x));
  const Lcp = (x) => (x < 0 ? '(' + Lc(x) + ')' : Lc(x));

  const UNI = { MPa: 'MPa', kPa: 'kPa', GPa: 'GPa', ksi: 'ksi', psi: 'psi', kgcm: 'kgf/cm²' };
  const UNI_TEX = { MPa: '\\mathrm{MPa}', kPa: '\\mathrm{kPa}', GPa: '\\mathrm{GPa}', ksi: '\\mathrm{ksi}', psi: '\\mathrm{psi}', kgcm: '\\mathrm{kgf/cm^2}' };

  // giro de 2θ normalizado a (-90°, 90°]
  const n90 = (t) => { let r = ((t + 90) % 180 + 180) % 180 - 90; if (r <= -90 + 1e-12) r += 180; return Math.abs(r) < 1e-12 ? 0 : r; };

  // ---------- transformación en el plano ----------
  function girar(sx, sy, txy, th) {
    const c = Math.cos(2 * th * RAD), s = Math.sin(2 * th * RAD), m = (sx + sy) / 2, a = (sx - sy) / 2;
    return { sx: m + a * c + txy * s, sy: m - a * c - txy * s, txy: -a * s + txy * c };
  }

  function secciones() {
    const pasos = [];
    let sec = null;
    return {
      pasos,
      P: (t) => { sec = { t, b: [] }; pasos.push(sec); },
      p: (s) => sec.b.push({ p: s }),
      eq: (s) => sec.b.push({ eq: s }),
    };
  }

  function criterios(S, pr, c, U, extraVM) {
    const [s1, s2, s3] = pr;
    const vm = Math.sqrt(((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2) / 2);
    const tr = s1 - s3;
    S.P('Criterios de fallo: Tresca y von Mises');
    S.p('Comparan el estado de tensiones con el ensayo de tracción. Tresca (cortante máximo) dice que el material plastifica cuando $\\tau_{\\text{máx,abs}}$ llega a $f_y/2$, es decir, cuando $\\sigma_{\\text{máx}} - \\sigma_{\\text{mín}} = f_y$. Von Mises (energía de distorsión) usa la tensión equivalente $\\sigma_{VM}$. Para materiales dúctiles von Mises se ajusta mejor a los ensayos; Tresca es algo más conservador.');
    S.eq(X`\sigma_{\text{Tresca}} = \sigma_{\text{máx}} - \sigma_{\text{mín}} = ${L(s1)} - ${Lp(s3)} = ${L(tr)}\,${U}`);
    S.eq(X`\sigma_{VM} = \sqrt{\tfrac{1}{2}\left[(\sigma_1 - \sigma_2)^2 + (\sigma_2 - \sigma_3)^2 + (\sigma_3 - \sigma_1)^2\right]} = \sqrt{\tfrac{1}{2}\left[(${L(s1)} - ${Lp(s2)})^2 + (${L(s2)} - ${Lp(s3)})^2 + (${L(s3)} - ${Lp(s1)})^2\right]} = ${L(vm)}\,${U}`);
    if (extraVM) S.eq(extraVM(vm));
    let nvm = NaN, ntr = NaN;
    if (c.fy > 0) {
      nvm = c.fy / vm; ntr = c.fy / tr;
      S.p(`Con el límite elástico $f_y = ${L(c.fy)}\\,${U}$, el coeficiente de seguridad frente a la plastificación es $n = f_y/\\sigma_{\\text{eq}}$ (cumple si $n \\geq 1$, o si supera el que pida tu norma):`);
      S.eq(X`n_{\text{Tresca}} = \frac{f_y}{\sigma_{\text{Tresca}}} = \frac{${L(c.fy)}}{${L(tr)}} = ${isFinite(ntr) ? lx(fmt(ntr, 3)) : '\\infty'}, \qquad n_{VM} = \frac{f_y}{\sigma_{VM}} = \frac{${L(c.fy)}}{${L(vm)}} = ${isFinite(nvm) ? lx(fmt(nvm, 3)) : '\\infty'}`);
      S.p(nvm >= 1 && ntr >= 1 ? 'Los dos criterios dicen que el punto trabaja en régimen elástico.' : nvm >= 1 ? 'Von Mises dice que aguanta, pero Tresca, más conservador, no.' : 'El punto plastifica según los dos criterios.');
    }
    return { vm, tr, nvm, ntr };
  }

  // ---------- tensión plana ----------
  function plano(c) {
    const { sx, sy, txy } = c;
    const th = isFinite(c.th) ? c.th : 0;
    if (![sx, sy, txy].every(isFinite)) return { err: 'Escribe σx, σy y τxy como números.' };
    const U = UNI_TEX[c.u] || UNI_TEX.MPa;
    const abajo = c.conv !== 'arriba';
    const S = secciones(), avisos = [];
    const m = (sx + sy) / 2, a = (sx - sy) / 2, R = Math.hypot(a, txy);
    const esc = Math.max(1e-9, Math.abs(sx), Math.abs(sy), Math.abs(txy));
    const hid = R <= 1e-10 * esc;
    const s1 = m + R, s2 = m - R;
    const tp1 = hid ? 0 : n90(0.5 * Math.atan2(txy, a) / RAD);
    const tp2 = n90(tp1 + 90);
    const ts1 = n90(tp1 - 45), ts2 = n90(ts1 + 90);
    const rot = girar(sx, sy, txy, th);

    // --- 1. datos
    S.P('Datos y convenio de signos');
    S.p('$\\sigma > 0$ es tracción y $\\sigma < 0$ compresión. $\\tau_{xy} > 0$ si en la cara de normal $+x$ actúa hacia $+y$ (y en la cara $+y$ hacia $+x$). Los ángulos $\\theta$ se miden desde el eje $x$, positivos en sentido antihorario.');
    S.eq(X`\sigma_x = ${L(sx)}\,${U}, \qquad \sigma_y = ${L(sy)}\,${U}, \qquad \tau_{xy} = ${L(txy)}\,${U}`);

    // --- 2. centro y radio
    S.P('Centro y radio del círculo');
    S.eq(X`C = \sigma_{\text{med}} = \frac{\sigma_x + \sigma_y}{2} = \frac{${L(sx)} + ${Lp(sy)}}{2} = ${L(m)}\,${U}`);
    S.eq(X`R = \sqrt{\left(\frac{\sigma_x - \sigma_y}{2}\right)^2 + \tau_{xy}^2} = \sqrt{\left(\frac{${L(sx)} - ${Lp(sy)}}{2}\right)^2 + ${Lp(txy)}^2} = \sqrt{${Lp(a)}^2 + ${Lp(txy)}^2} = ${L(R)}\,${U}`);
    S.p(`El círculo pasa por el punto $X(\\sigma_x,\\ \\tau_{xy}) = (${L(sx)},\\ ${L(txy)})$, que representa la cara $x$, y por $Y(\\sigma_y,\\ -\\tau_{xy}) = (${L(sy)},\\ ${L(-txy)})$, la cara $y$. Están en los extremos de un diámetro porque las caras $x$ e $y$ forman $90^\\circ$ y en el círculo los ángulos se duplican.`);
    S.p(abajo
      ? 'El eje $\\tau$ se dibuja positivo hacia abajo (convenio de Hibbeler, Gere y Beer): así, girar el elemento un ángulo $\\theta$ antihorario equivale a girar el radio $2\\theta$ también en sentido antihorario.'
      : 'El eje $\\tau$ se dibuja positivo hacia arriba: con este convenio, girar el elemento un ángulo $\\theta$ antihorario equivale a girar el radio $2\\theta$ en sentido horario.');

    // --- 3. principales
    S.P('Tensiones principales');
    if (hid) {
      S.p('$R = 0$: el círculo se reduce a un punto. Es un estado hidrostático en el plano: todas las direcciones son principales y no hay cortante en ningún plano.');
      S.eq(X`\sigma_1 = \sigma_2 = C = ${L(m)}\,${U}`);
    } else {
      S.p('Son los puntos donde el círculo corta al eje $\\sigma$ ($\\tau = 0$):');
      S.eq(X`\sigma_{1,2} = C \pm R = ${L(m)} \pm ${L(R)} \quad\Rightarrow\quad \sigma_1 = ${L(s1)}\,${U}, \qquad \sigma_2 = ${L(s2)}\,${U}`);
      if (Math.abs(a) < 1e-12 * esc) S.eq(X`\tan 2\theta_p = \frac{2\tau_{xy}}{\sigma_x - \sigma_y} = \frac{2 \cdot ${Lp(txy)}}{0} \;\Rightarrow\; 2\theta_p = \pm 90^\circ`);
      else S.eq(X`\tan 2\theta_p = \frac{2\tau_{xy}}{\sigma_x - \sigma_y} = \frac{2 \cdot ${Lp(txy)}}{${L(sx)} - ${Lp(sy)}} = ${lx(fsig(txy / a, 5))}`);
      S.p(`La tangente sola no dice a qué tensión principal lleva cada ángulo. Mirando los signos del numerador (${txy >= 0 ? 'positivo' : 'negativo'}) y del denominador (${a >= 0 ? 'positivo' : 'negativo'}), como hace $\\operatorname{atan2}$, el ángulo que lleva la cara $x$ hasta $\\sigma_1$ es:`);
      S.eq(X`2\theta_{p1} = ${La(2 * tp1)} \quad\Rightarrow\quad \theta_{p1} = ${La(tp1)}, \qquad \theta_{p2} = \theta_{p1} ${tp2 > tp1 ? '+' : '-'} 90^\circ = ${La(tp2)}`);
      S.p(`En el círculo, el radio $CX$ forma $2\\theta_{p1} = ${La(Math.abs(2 * tp1))}$ con el eje $\\sigma$ positivo. Comprobación con la ecuación de transformación:`);
      const c2 = Math.cos(2 * tp1 * RAD), s2t = Math.sin(2 * tp1 * RAD);
      S.eq(X`\sigma_{x'}(\theta_{p1}) = \frac{\sigma_x + \sigma_y}{2} + \frac{\sigma_x - \sigma_y}{2}\cos 2\theta + \tau_{xy}\sin 2\theta = ${L(m)} + ${Lp(a)} \cdot ${Lcp(c2)} + ${Lp(txy)} \cdot ${Lcp(s2t)} = ${L(s1)}\,${U} = \sigma_1 \;\checkmark`);
      S.p('En los planos principales el cortante es nulo.');
    }
    S.eq(X`\text{Invariante: } \sigma_x + \sigma_y = ${L(sx + sy)} = \sigma_1 + \sigma_2 = ${L(s1 + s2)}\,${U}`);

    // --- 4. cortante máximo en el plano
    S.P('Cortante máximo en el plano');
    S.p('Son los puntos más alto y más bajo del círculo: el cortante vale $\\pm R$ y la tensión normal vale $C$.');
    S.eq(X`\tau_{\text{máx}} = R = ${L(R)}\,${U}, \qquad \sigma' = C = ${L(m)}\,${U}`);
    if (!hid) {
      S.p('Los planos de cortante máximo forman $45^\\circ$ con los principales (en el círculo, $90^\\circ$):');
      S.eq(X`\theta_{s} = \theta_{p1} - 45^\circ = ${La(n90(tp1 - 45))} \;(\tau_{x'y'} = +R), \qquad \theta_{s} + 90^\circ = ${La(ts2)} \;(\tau_{x'y'} = -R)`);
    }

    // --- 5. giro θ
    if (Math.abs(th) > 1e-12) {
      const c2 = Math.cos(2 * th * RAD), s2t = Math.sin(2 * th * RAD);
      S.P(X`Elemento girado θ = ${Fa(th)}°`);
      S.p(`Ecuaciones de transformación con $\\theta = ${La(th)}$, $2\\theta = ${La(2 * th)}$, $\\cos 2\\theta = ${Lc(c2)}$ y $\\sin 2\\theta = ${Lc(s2t)}$:`);
      S.eq(X`\sigma_{x'} = \frac{\sigma_x + \sigma_y}{2} + \frac{\sigma_x - \sigma_y}{2}\cos 2\theta + \tau_{xy}\sin 2\theta = ${L(m)} + ${Lp(a)} \cdot ${Lcp(c2)} + ${Lp(txy)} \cdot ${Lcp(s2t)} = ${L(rot.sx)}\,${U}`);
      S.eq(X`\sigma_{y'} = \frac{\sigma_x + \sigma_y}{2} - \frac{\sigma_x - \sigma_y}{2}\cos 2\theta - \tau_{xy}\sin 2\theta = ${L(m)} - ${Lp(a)} \cdot ${Lcp(c2)} - ${Lp(txy)} \cdot ${Lcp(s2t)} = ${L(rot.sy)}\,${U}`);
      S.eq(X`\tau_{x'y'} = -\frac{\sigma_x - \sigma_y}{2}\sin 2\theta + \tau_{xy}\cos 2\theta = -${Lp(a)} \cdot ${Lcp(s2t)} + ${Lp(txy)} \cdot ${Lcp(c2)} = ${L(rot.txy)}\,${U}`);
      if (!hid) {
        const d = 2 * (th - tp1);
        S.p(`Con el círculo: se gira el radio $CX$ un ángulo $2\\theta = ${La(Math.abs(2 * th))}$ en sentido ${(th > 0) === abajo ? 'antihorario' : 'horario'} y se llega a $X'$. Como $X$ estaba a $2\\theta_{p1}$ de $\\sigma_1$, el radio $CX'$ queda a $2(\\theta - \\theta_{p1}) = ${La(d)}$ de $\\sigma_1$:`);
        S.eq(X`\sigma_{x'} = C + R\cos 2(\theta - \theta_{p1}) = ${L(m)} + ${L(R)} \cdot ${Lcp(Math.cos(d * RAD))} = ${L(rot.sx)}, \qquad \tau_{x'y'} = -R\sin 2(\theta - \theta_{p1}) = -${L(R)} \cdot ${Lcp(Math.sin(d * RAD))} = ${L(rot.txy)}`);
      }
      S.p(`El punto $Y'$, diametralmente opuesto, da la cara $y'$: $(${L(rot.sy)},\\ ${L(-rot.txy)})$. Comprobación: $\\sigma_{x'} + \\sigma_{y'} = ${L(rot.sx + rot.sy)} = \\sigma_x + \\sigma_y$.`);
    }

    // --- 6. cortante máximo absoluto
    const pr = [s1, s2, 0].sort((u, v) => v - u);
    const tabs = (pr[0] - pr[2]) / 2;
    S.P('Cortante máximo absoluto (3D)');
    S.p('En tensión plana $\\sigma_z = 0$ también es una tensión principal. Hay que tenerla en cuenta: si $\\sigma_1$ y $\\sigma_2$ tienen el mismo signo, el cortante máximo absoluto no está en el plano $xy$ sino en un plano a $45^\\circ$ del eje $z$. Ordenando las tres:');
    S.eq(X`\sigma_{\text{máx}} = ${L(pr[0])}, \quad \sigma_{\text{int}} = ${L(pr[1])}, \quad \sigma_{\text{mín}} = ${L(pr[2])}\,${U}`);
    S.eq(X`\tau_{\text{máx,abs}} = \frac{\sigma_{\text{máx}} - \sigma_{\text{mín}}}{2} = \frac{${L(pr[0])} - ${Lp(pr[2])}}{2} = ${L(tabs)}\,${U}`);
    const fuera = tabs > R * (1 + 1e-9) + 1e-12;
    S.p(fuera
      ? `Es mayor que el cortante máximo en el plano ($${L(R)}\\,${U}$): manda el círculo grande, que pasa por $\\sigma_z = 0$.`
      : 'Coincide con el cortante máximo en el plano, porque $\\sigma_1$ y $\\sigma_2$ tienen signos contrarios (o uno es nulo).');
    if (fuera) avisos.push('El cortante máximo absoluto está fuera del plano xy (σ1 y σ2 tienen el mismo signo y σz = 0 es la principal menor o mayor).');

    // --- 7. criterios
    const cr = criterios(S, pr, c, U, () => X`\text{En tensión plana también: } \sigma_{VM} = \sqrt{\sigma_x^2 - \sigma_x\sigma_y + \sigma_y^2 + 3\tau_{xy}^2} = \sqrt{${Lp(sx)}^2 - ${Lp(sx)} \cdot ${Lp(sy)} + ${Lp(sy)}^2 + 3 \cdot ${Lp(txy)}^2}`);

    return {
      tipo: '2d', sx, sy, txy, th, m, a, R, s1, s2, tp1, tp2, ts1, ts2, rot, hid, pr, tabs, fuera,
      vm: cr.vm, tr: cr.tr, nvm: cr.nvm, ntr: cr.ntr, pasos: S.pasos, avisos,
    };
  }

  // ---------- autovalores (Jacobi) ----------
  function jacobi(A0) {
    const a = A0.map((r) => r.slice());
    const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const esc = Math.max(1e-300, ...a.flat().map(Math.abs));
    for (let it = 0; it < 60; it++) {
      const off = a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2;
      if (off <= (1e-30 * esc) ** 2 * 1e10 || off === 0) break;
      for (let p = 0; p < 2; p++) for (let q = p + 1; q < 3; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const t0 = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = (t0 >= 0 ? 1 : -1) / (Math.abs(t0) + Math.sqrt(t0 * t0 + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < 3; k++) { const kp = a[k][p], kq = a[k][q]; a[k][p] = c * kp - s * kq; a[k][q] = s * kp + c * kq; }
        for (let k = 0; k < 3; k++) { const pk = a[p][k], qk = a[q][k]; a[p][k] = c * pk - s * qk; a[q][k] = s * pk + c * qk; }
        for (let k = 0; k < 3; k++) { const kp = V[k][p], kq = V[k][q]; V[k][p] = c * kp - s * kq; V[k][q] = s * kp + c * kq; }
      }
    }
    const r = [0, 1, 2].map((i) => ({ v: a[i][i], n: [V[0][i], V[1][i], V[2][i]] }));
    r.sort((u, w) => w.v - u.v);
    for (const e of r) { // signo: la mayor componente positiva
      let k = 0; for (let j = 1; j < 3; j++) if (Math.abs(e.n[j]) > Math.abs(e.n[k]) + 1e-9) k = j;
      if (e.n[k] < 0) e.n = e.n.map((x) => -x);
      e.n = e.n.map((x) => (Math.abs(x) < 1e-12 ? 0 : x));
    }
    return r;
  }

  // ---------- estado triaxial ----------
  function triaxial(c) {
    const { sx, sy, sz, txy, tyz, txz } = c;
    if (![sx, sy, sz, txy, tyz, txz].every(isFinite)) return { err: 'Escribe las seis componentes del tensor como números.' };
    const U = UNI_TEX[c.u] || UNI_TEX.MPa;
    const S = secciones(), avisos = [];
    const T = [[sx, txy, txz], [txy, sy, tyz], [txz, tyz, sz]];
    const esc = Math.max(1e-9, ...T.flat().map(Math.abs));
    const I1 = sx + sy + sz;
    const I2 = sx * sy + sy * sz + sz * sx - txy * txy - tyz * tyz - txz * txz;
    const I3 = sx * sy * sz + 2 * txy * tyz * txz - sx * tyz * tyz - sy * txz * txz - sz * txy * txy;
    const eig = jacobi(T);
    const pr = eig.map((e) => e.v);
    const [s1, s2, s3] = pr;

    S.P('Datos y convenio de signos');
    S.p('$\\sigma > 0$ es tracción. $\\tau_{ij} > 0$ si en la cara de normal $+i$ actúa hacia $+j$. El tensor de tensiones es simétrico ($\\tau_{xy} = \\tau_{yx}$, etc.):');
    S.eq(X`[\sigma] = \begin{pmatrix} \sigma_x & \tau_{xy} & \tau_{xz} \\ \tau_{xy} & \sigma_y & \tau_{yz} \\ \tau_{xz} & \tau_{yz} & \sigma_z \end{pmatrix} = \begin{pmatrix} ${L(sx)} & ${L(txy)} & ${L(txz)} \\ ${L(txy)} & ${L(sy)} & ${L(tyz)} \\ ${L(txz)} & ${L(tyz)} & ${L(sz)} \end{pmatrix}\,${U}`);

    S.P('Invariantes');
    S.p('Las tensiones principales son los autovalores del tensor: los valores de $\\sigma$ para los que existe una dirección $\\mathbf{n}$ con $[\\sigma]\\,\\mathbf{n} = \\sigma\\,\\mathbf{n}$ (solo tensión normal, sin cortante). Salen de $\\det([\\sigma] - \\sigma I) = 0$, que se escribe con los tres invariantes:');
    S.eq(X`I_1 = \sigma_x + \sigma_y + \sigma_z = ${L(sx)} + ${Lp(sy)} + ${Lp(sz)} = ${L(I1)}\,${U}`);
    S.eq(X`I_2 = \sigma_x\sigma_y + \sigma_y\sigma_z + \sigma_z\sigma_x - \tau_{xy}^2 - \tau_{yz}^2 - \tau_{xz}^2 = ${lx(fsig(I2, 6))}\,${U}^2`);
    S.eq(X`I_3 = \det[\sigma] = \sigma_x\sigma_y\sigma_z + 2\tau_{xy}\tau_{yz}\tau_{xz} - \sigma_x\tau_{yz}^2 - \sigma_y\tau_{xz}^2 - \sigma_z\tau_{xy}^2 = ${lx(fsig(I3, 6))}\,${U}^3`);

    S.P('Ecuación característica y tensiones principales');
    S.eq(X`\sigma^3 - I_1\,\sigma^2 + I_2\,\sigma - I_3 = 0 \quad\Rightarrow\quad \sigma^3 - ${Lp(I1)}\,\sigma^2 + ${lx(fsig(I2, 6)).replace(/^-(.*)$/, '($&)')}\,\sigma - ${lx(fsig(I3, 6)).replace(/^-(.*)$/, '($&)')} = 0`);
    const J2 = (I1 * I1 - 3 * I2) / 3;
    const J3 = (2 * I1 ** 3 - 9 * I1 * I2 + 27 * I3) / 27;
    const hid = J2 <= 1e-12 * esc * esc;
    if (hid) {
      S.p('$J_2 = 0$: estado hidrostático. Las tres raíces son iguales, todas las direcciones son principales y no hay cortante en ningún plano.');
      S.eq(X`\sigma_1 = \sigma_2 = \sigma_3 = \frac{I_1}{3} = ${L(I1 / 3)}\,${U}`);
    } else {
      const k3 = Math.max(-1, Math.min(1, (3 * Math.sqrt(3) / 2) * J3 / J2 ** 1.5));
      const al = Math.acos(k3) / 3;
      const rr = 2 * Math.sqrt(J2 / 3);
      S.p('Las tres raíces son reales (el tensor es simétrico). Se pueden sacar con la calculadora o con el método trigonométrico, que evita tantear:');
      S.eq(X`\sigma_m = \frac{I_1}{3} = ${L(I1 / 3)}, \qquad J_2 = \frac{I_1^2 - 3I_2}{3} = ${lx(fsig(J2, 6))}, \qquad J_3 = \frac{2I_1^3 - 9I_1 I_2 + 27 I_3}{27} = ${lx(fsig(J3, 6))}`);
      S.eq(X`\cos 3\alpha = \frac{3\sqrt{3}}{2}\,\frac{J_3}{J_2^{3/2}} = ${Lc(k3)} \quad\Rightarrow\quad \alpha = ${La(al / RAD)}, \qquad 2\sqrt{J_2/3} = ${L(rr)}`);
      S.eq(X`\sigma_1 = \sigma_m + 2\sqrt{J_2/3}\,\cos\alpha = ${L(I1 / 3)} + ${L(rr)} \cdot ${Lc(Math.cos(al))} = ${L(s1)}\,${U}`);
      S.eq(X`\sigma_2 = \sigma_m + 2\sqrt{J_2/3}\,\cos(\alpha - 120^\circ) = ${L(s2)}\,${U}, \qquad \sigma_3 = \sigma_m + 2\sqrt{J_2/3}\,\cos(\alpha + 120^\circ) = ${L(s3)}\,${U}`);
    }
    S.eq(X`\text{Comprobación: } \sigma_1 + \sigma_2 + \sigma_3 = ${L(s1 + s2 + s3)} = I_1 \;\checkmark`);

    // direcciones
    S.P('Direcciones principales');
    const igual = (u, v) => Math.abs(u - v) <= 1e-7 * esc;
    if (hid) S.p('Cualquier dirección es principal.');
    else {
      S.p('Para cada $\\sigma_i$ se resuelve $([\\sigma] - \\sigma_i I)\\,\\mathbf{n}_i = 0$ con $l^2 + m^2 + n^2 = 1$. Las tres ecuaciones no son independientes: basta con dos de ellas y la condición de módulo unidad. $l$, $m$ y $n$ son los cosenos directores (cosenos de los ángulos con $x$, $y$ y $z$).');
      eig.forEach((e, i) => {
        const rep = eig.some((o, j) => j !== i && igual(o.v, e.v));
        const M = T.map((r, k) => r.map((x, j) => (k === j ? x - e.v : x)));
        S.eq(X`\sigma_${i + 1} = ${L(e.v)}: \quad \begin{pmatrix} ${M.map((r) => r.map(L).join(' & ')).join(' \\\\ ')} \end{pmatrix}\begin{pmatrix} l \\ m \\ n \end{pmatrix} = 0 \;\Rightarrow\; \mathbf{n}_${i + 1} = \pm(${e.n.map(Lc).join(',\\ ')})`);
        const ang = e.n.map((x) => Math.acos(Math.max(-1, Math.min(1, x))) / RAD);
        S.p(`Ángulos de $\\mathbf{n}_${i + 1}$ con los ejes: $${ang.map((x, j) => ['x', 'y', 'z'][j] + ':\\ ' + La(x)).join(',\\quad ')}$.` + (rep ? ' Esta tensión principal está repetida: cualquier dirección del plano que forman las direcciones repetidas también es principal.' : ''));
      });
    }

    // círculos
    const C = [[s1, s2], [s2, s3], [s1, s3]].map(([u, v]) => ({ c: (u + v) / 2, r: (u - v) / 2 }));
    const tabs = (s1 - s3) / 2;
    S.P('Círculos de Mohr y cortante máximo absoluto');
    S.p('Cada pareja de tensiones principales define un círculo. Cualquier plano que pase por el punto tiene su par $(\\sigma_n, \\tau_n)$ dentro del círculo grande y fuera de los dos pequeños (zona sombreada).');
    S.eq(X`C_{12} = \frac{\sigma_1 + \sigma_2}{2} = ${L(C[0].c)},\ R_{12} = \frac{\sigma_1 - \sigma_2}{2} = ${L(C[0].r)} \qquad C_{23} = ${L(C[1].c)},\ R_{23} = ${L(C[1].r)} \qquad C_{13} = ${L(C[2].c)},\ R_{13} = ${L(C[2].r)}`);
    S.eq(X`\tau_{\text{máx,abs}} = R_{13} = \frac{\sigma_1 - \sigma_3}{2} = \frac{${L(s1)} - ${Lp(s3)}}{2} = ${L(tabs)}\,${U}`);
    let nTau = null;
    if (!hid) {
      const n1 = eig[0].n, n3 = eig[2].n;
      nTau = [0, 1, 2].map((k) => (n1[k] + n3[k]) / Math.SQRT2);
      S.p(`Actúa en los planos que forman $45^\\circ$ con las direcciones de $\\sigma_1$ y $\\sigma_3$: normal $\\mathbf{n} = (\\mathbf{n}_1 \\pm \\mathbf{n}_3)/\\sqrt{2}$, por ejemplo $(${nTau.map(Lc).join(',\\ ')})$. En ellos la tensión normal es $C_{13} = ${L(C[2].c)}\\,${U}$.`);
    }

    // plano oblicuo
    let pl = null;
    if (c.n && c.n.every(isFinite) && Math.hypot(...c.n) > 0) {
      const nn = Math.hypot(...c.n), n = c.n.map((x) => x / nn);
      const t = T.map((r) => r[0] * n[0] + r[1] * n[1] + r[2] * n[2]);
      const sn = t[0] * n[0] + t[1] * n[1] + t[2] * n[2];
      const tt = Math.hypot(...t), tn = Math.sqrt(Math.max(0, tt * tt - sn * sn));
      pl = { n, t, sn, tn, tt };
      S.P('Tensiones en el plano de normal n');
      S.eq(X`\mathbf{n} = \frac{(${c.n.map((x) => lx(fsig(x, 5))).join(',\\ ')})}{${lx(fsig(nn, 5))}} = (${n.map(Lc).join(',\\ ')})`);
      S.eq(X`\mathbf{t} = [\sigma]\,\mathbf{n} = (${t.map(L).join(',\\ ')})\,${U}, \qquad |\mathbf{t}| = ${L(tt)}\,${U}`);
      S.eq(X`\sigma_n = \mathbf{t}\cdot\mathbf{n} = ${t.map((x, k) => Lp(x) + ' \\cdot ' + Lcp(n[k])).join(' + ')} = ${L(sn)}\,${U}`);
      S.eq(X`\tau_n = \sqrt{|\mathbf{t}|^2 - \sigma_n^2} = \sqrt{${L(tt)}^2 - ${Lp(sn)}^2} = ${L(tn)}\,${U}`);
      S.p('El punto $(\\sigma_n, \\tau_n)$ cae dentro de la zona sombreada del diagrama.');
    }

    const cr = criterios(S, pr, c, U, () => X`\text{Con las componentes: } \sigma_{VM} = \sqrt{\tfrac{1}{2}\left[(\sigma_x - \sigma_y)^2 + (\sigma_y - \sigma_z)^2 + (\sigma_z - \sigma_x)^2\right] + 3\left(\tau_{xy}^2 + \tau_{yz}^2 + \tau_{xz}^2\right)}`);

    // caras x, y, z como puntos del diagrama
    const caras = [0, 1, 2].map((i) => ({ s: T[i][i], t: Math.hypot(...T[i].filter((_, j) => j !== i)) }));
    return { tipo: '3d', T, I1, I2, I3, pr, eig, s1, s2, s3, C, tabs, nTau, hid, pl, caras, vm: cr.vm, tr: cr.tr, nvm: cr.nvm, ntr: cr.ntr, pasos: S.pasos, avisos };
  }

  // ---------- LaTeX completo para copiar ----------
  function latex(sol, titulo) {
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb}', '\\begin{document}', ''];
    const txt = (s) => s.replace(/θ/g, '$\\theta$').replace(/→/g, '$\\to$');
    for (const s of sol.pasos) {
      out.push('\\section*{' + txt(s.t) + '}');
      for (const b of s.b) {
        if (b.p) out.push(b.p.split('$').map((t, i) => (i % 2 ? t : t.replace(/(^|[^\\])%/g, '$1\\%'))).join('$') + '\n');
        else out.push('\\[ ' + b.eq + ' \\]\n');
      }
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Mohr = { plano, triaxial, girar, jacobi, latex, fmt, fsig, F, n90, UNI };
})(typeof window !== 'undefined' ? window : globalThis);
