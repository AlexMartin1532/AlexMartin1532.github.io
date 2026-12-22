// Ecuaciones en pantallas estrechas: las que no caben se parten en varias líneas por sus
// signos (⇒, =, +, −). Las que aun así no caben (tablas) se deslizan, con una sombra que lo avisa.
(function () {
  // Ancho aproximado de un trozo de LaTeX, en em
  function ancho(s) {
    var i = 0, w = 0;
    function grupo() {
      while (s[i] === ' ') i++;
      if (s[i] !== '{') { if (s[i] === '\\') { var m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i)); i += m[0].length; return 0.6; } i++; return 0.5; }
      var n = 0, a = i;
      for (; i < s.length; i++) { if (s[i] === '{') n++; else if (s[i] === '}' && !--n) break; }
      i++;
      return ancho(s.slice(a + 1, i - 1));
    }
    while (i < s.length) {
      var c = s[i];
      if (c === '\\') {
        var m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i)), k = m[1]; i += m[0].length;
        if (k === 'frac' || k === 'dfrac') w += Math.max(grupo(), grupo()) + 0.3;
        else if (k === 'tfrac') w += Math.max(grupo(), grupo()) * 0.75 + 0.2;
        else if (k === 'qquad') w += 2; else if (k === 'quad') w += 1;
        else if (k === ',') w += 0.17; else if (k === ';') w += 0.28; else if (k === '\\') w += 0;
        else if (k === 'Rightarrow') w += 1.5; else if (k === 'Longrightarrow') w += 2.1; else if (k === 'cdot') w += 0.75; else if (k === 'sum') w += 1.3;
        else if (/^(le|ge|approx|pm|iint)$/.test(k)) w += 1.3;
        else if (/^(text|textbf|mathbf|mathrm|operatorname|left|right|textstyle|displaystyle|begin|end)$/.test(k)) w += 0;
        else w += 0.6;
      } else if (c === '^' || c === '_') { i++; w += grupo() * 0.7; }
      else { w += c === '{' || c === '}' || c === '&' ? 0 : c === ' ' ? 0 : c === '=' || c === '>' || c === '<' ? 1.35 : c === '+' || c === '-' ? 1.2 : c === ',' || c === '.' ? 0.28 : /[mwMW]/.test(c) ? 0.85 : 0.5; i++; }
    }
    return w;
  }
  // Posiciones de s a nivel superior (fuera de llaves, \left…\right y entornos)
  function cortar(s, re, par) { // par: tampoco dentro de paréntesis
    var n = 0, r = [], a = 0, i = 0;
    while (i < s.length) {
      var c = s[i], resto = s.slice(i), m;
      if (!n && i > a && (m = re.exec(resto)) && m.index === 0) {
        r.push(s.slice(a, i)); a = i; i += m[0].length; continue;
      }
      if (c === '{' || (par && c === '(')) n++; else if (c === '}' || (par && c === ')')) n--;
      else if (c === '\\') {
        m = /^\\([a-zA-Z]+|.)/.exec(resto);
        if (m[1] === 'left' || m[1] === 'begin') n++; else if (m[1] === 'right' || m[1] === 'end') n--;
        i += m[0].length; continue;
      }
      i++;
    }
    r.push(s.slice(a));
    return r;
  }
  var FUERTE = /^(\\qquad|,\\quad|\\quad\\text|(\\;)?\\(Rightarrow|Longrightarrow))/, IGUAL = /^ ?(=|\\approx|\\le |>) /, SUMA = /^ ?[+-] /;
  // Reparte s en líneas de ancho máximo w: primero por ⇒, luego por =, luego por + y −
  function lineas(s, w) {
    var sal = [];
    var unir = function (tz, w2) {
      var l = [];
      tz.forEach(function (t) { var u = l.length - 1; if (l.length && ancho(l[u] + t) <= (l.length === 1 ? w : w2)) l[u] += t; else l.push(t); });
      return l;
    };
    if (ancho(s) <= w) return [s];
    cortar(s, FUERTE).forEach(function (a) {
      var w2 = w - 1;
      var ig = cortar(a, IGUAL);
      // un primer miembro corto no se queda solo en su línea
      if (ig.length > 1 && ancho(ig[0]) < 5 && (ancho(ig[0] + ig[1]) <= w2 || cortar(ig[1], SUMA).length > 1)) ig.splice(0, 2, ig[0] + ig[1]);
      unir(ig, w2).forEach(function (b) {
        if (ancho(b) <= (sal.length ? w2 : w)) sal.push(b); else unir(cortar(b, SUMA, true), w2).forEach(function (t) { sal = sal.concat(ancho(t) <= w2 ? [t] : unir(cortar(t, SUMA), w2)); });
      });
    });
    return sal.map(function (x) { return x.trim().replace(/^(,\\quad|\\qquad)\s*/, '').replace(/^\\quad(?=\\text)/, ''); }).filter(Boolean);
  }
  function partir(tex, w) {
    var m = /^\s*\\begin\{(aligned|gathered)\}([\s\S]*)\\end\{\1\}\s*$/.exec(tex), filas;
    if (m && m[2].indexOf('\\begin{') < 0) {
      filas = cortar(m[2], /^\\\\/).map(function (f) { return f.replace(/^\\\\/, '').trim(); });
    } else if (/\\begin\{/.test(tex)) return null; else filas = [tex];
    var celdas = filas.map(function (f) {
      var vacia = f[0] === '&'; // «&\\quad …»: fila sin primer miembro
      var c = cortar(vacia ? f.slice(1) : f, /^&/).map(function (x, i) { return i ? x.slice(1) : x; });
      return vacia ? [''].concat(c) : c;
    });
    var col = Math.max.apply(0, celdas.map(function (c) { return c.length > 1 ? ancho(c[0]) : 0; }));
    if (col > w * 0.55) col = w; // primer miembro demasiado largo: el segundo va debajo
    var out = [];
    celdas.forEach(function (c) {
      if (c.length === 1) { lineas(c[0], w).forEach(function (l, i) { out.push('&' + (i ? '\\quad ' : '') + l); }); return; }
      if (col === w) {
        lineas(c[0] + ' ' + c[1], w).forEach(function (l, i) { out.push('&' + (i ? '\\quad ' : '') + l); });
      } else lineas(c[1], w - col).forEach(function (l, i) { out.push((i ? '' : c[0]) + '&' + (i ? '\\quad ' : '') + l); });
      if (c.length > 2) lineas(c.slice(2).join(' ').replace(/^\s*\\quad/, ''), w - (col === w ? 1 : col + 1)).forEach(function (l) { out.push('&\\quad ' + l); });
    });
    return '\\begin{aligned}' + out.join('\\\\ ') + '\\end{aligned}';
  }

  var pend = false, ult = 0;
  function pinta(e, tex) { try { e.innerHTML = katex.renderToString(tex, { displayMode: true, throwOnError: true, strict: false }); return true; } catch (_) { return false; } }
  // Parte la ecuación de e hasta que quepa en w px (real: lo que ocupa ahora)
  function encajar(e, w, real) {
    w = w || e.clientWidth; real = real || e.scrollWidth;
    var tex = e.dataset.tex || e.querySelector('annotation').textContent, orig = e.innerHTML;
    var tot = /\\begin\{/.test(tex) ? 0 : ancho(tex), em = parseFloat(getComputedStyle(e.querySelector('.katex')).fontSize);
    if (tot) em = Math.min(em * 1.15, Math.max(em * 0.8, real / tot));
    for (var f = 1; f > 0.55; f -= 0.15) {
      var p = partir(tex, (w / em) * f);
      if (!p || !pinta(e, p)) { e.innerHTML = orig; break; }
      e.dataset.tex = tex;
      if (e.scrollWidth <= e.clientWidth + 1) break;
    }
  }
  function ajustar() {
    pend = false;
    if (!window.katex) return;
    var nuevas = [].filter.call(document.querySelectorAll('main .eq:not([data-ok]),.teoria .ec:not([data-ok])'), function (e) { return e.clientWidth && e.querySelector('annotation'); });
    var anchas = nuevas.filter(function (e) { return e.scrollWidth > e.clientWidth + 1; }).map(function (e) { return [e, e.clientWidth, e.scrollWidth]; });
    nuevas.forEach(function (e) { e.dataset.ok = '1'; });
    anchas.forEach(function (x) { encajar(x[0], x[1], x[2]); });
    nuevas.forEach(function (e) { e.toggleAttribute('data-desliza', e.scrollWidth > e.clientWidth + 1); });
  }
  function pedir() { if (!pend) { pend = true; requestAnimationFrame(ajustar); } }
  function rehacer() {
    if (Math.abs(innerWidth - ult) < 8) return;
    ult = innerWidth;
    document.querySelectorAll('main .eq[data-ok],.teoria .ec[data-ok]').forEach(function (e) { delete e.dataset.ok; if (e.dataset.tex) pinta(e, e.dataset.tex); });
    pedir();
  }
  ult = innerWidth;
  new MutationObserver(pedir).observe(document.querySelector('main'), { childList: true, subtree: true });
  document.querySelectorAll('.teoria').forEach(function (t) { new MutationObserver(pedir).observe(t, { childList: true, subtree: true }); });
  addEventListener('resize', rehacer);
  document.addEventListener('toggle', pedir, true); // al abrir un desplegable
  addEventListener('katex-listo', pedir);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(pedir);
  // las letras de KaTeX llegan después y son más anchas: se revisan las que ya no quepan
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () {
    document.querySelectorAll('main .eq[data-ok],.teoria .ec[data-ok]').forEach(function (e) { if (e.scrollWidth > e.clientWidth + 1) { delete e.dataset.ok; if (e.dataset.tex) pinta(e, e.dataset.tex); } });
    pedir();
  });
  pedir();
  window.Ecuaciones = { encajar: encajar, partir: partir, ancho: ancho };
})();
