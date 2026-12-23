// Informe en PDF común a todas las calculadoras. Se genera en el navegador con html2pdf (alojado aquí).
(function () {
  var RAIZ = document.currentScript.src.replace(/informe\.js.*$/, '');
  var ALTO = 1024; // px de contenido por página: 186 × 271 mm = 703 × 1024 px
  var PROPS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linejoin', 'stroke-linecap', 'stroke-opacity', 'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline', 'paint-order', 'display', 'visibility'];
  var CSS = '.informe{width:702px;background:#fff;color:#111;font:14px/1.5 Archivo,Arial,sans-serif;color-scheme:light;position:relative}' +
    '.informe *{box-sizing:border-box}' +
    '.informe h1{font-size:30px;line-height:1.15;margin:0;color:#111;border-top:8px solid #111;padding-top:12px}.informe h1 span{color:#e4002b}' +
    '.informe .meta{color:#666;margin:4px 0 6px}' +
    '.informe h2{font-size:18px;color:#111;border-top:3px solid #111;padding-top:6px;margin:18px 0 8px}' +
    '.informe .f{display:flow-root}' +
    '.informe h3{font-size:13px;margin:10px 0 4px}' +
    '.informe h4{color:#e4002b;margin:14px 0 4px;font-size:15px}' +
    '.informe p{margin:4px 0;color:#111}' +
    '.informe table{border-collapse:collapse;width:100%;margin:0 0 8px;font-size:12px}.informe th{text-align:left;vertical-align:top;padding:4px 8px 4px 0;color:#666;font-weight:600;border-bottom:1px solid #e3e3e3;background:none;position:static}.informe td{text-align:left;padding:4px 8px 4px 0;border-bottom:1px solid #e3e3e3;color:#111;background:none;position:static}' +
    '.informe table.datos{font-size:14px}.informe table.datos th{width:130px;border:0}' +
    '.informe .kp{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 14px}' +
    '.informe .k small{display:block;color:#666;font-size:12px}.informe .k b{display:block;font-size:20px;font-weight:800;line-height:1.15;color:#111}.informe .k b i{font-style:normal;font-size:13px}.informe .k.ko b{color:#e4002b}' +
    '.informe .eq{overflow:visible;margin:4px 0 8px;padding:0;background:none}.informe .eq .katex-display{margin:0;text-align:left}.informe .eq .katex-display>.katex{text-align:left}' +
    '.informe .katex{color:#111}' +
    '.informe .pie{color:#666;font-size:12px;border-top:1px solid #e3e3e3;margin-top:18px;padding-top:6px}';
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function cargar() {
    if (window.html2pdf) return Promise.resolve();
    return new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = RAIZ + 'html2pdf/html2pdf.bundle.min.js'; s.onload = ok; s.onerror = function () { ko(new Error('no se pudo cargar el generador de PDF')); };
      document.head.appendChild(s);
    });
  }
  // El dibujo tal como se ve, con sus colores del modo claro, como imagen independiente
  function dibujo(sv, max) {
    var r = document.documentElement, tema = r.dataset.theme;
    r.dataset.theme = 'light'; // también si se llama suelto, con la página en modo oscuro
    try { return copiaSvg(sv, max); } finally { r.dataset.theme = tema; }
  }
  function copiaSvg(sv, max) {
    if (!sv || sv.closest('[hidden]') || !sv.childNodes.length) return '';
    var vb = sv.getAttribute('viewBox'), caja = sv.getBoundingClientRect();
    var d = vb ? vb.trim().split(/[\s,]+/).map(Number) : [0, 0, caja.width || 600, caja.height || +sv.getAttribute('height') || 150];
    try { // lo que en pantalla asoma fuera del recuadro (cotas, rótulos) no debe cortarse
      var bb = sv.getBBox(), mx = d[2] * 0.15, my = d[3] * 0.15, x1 = Math.max(d[0] + d[2], Math.min(bb.x + bb.width + 2, d[0] + d[2] + mx)), y1 = Math.max(d[1] + d[3], Math.min(bb.y + bb.height + 2, d[1] + d[3] + my));
      var x0 = Math.min(d[0], Math.max(bb.x - 2, d[0] - mx)), y0 = Math.min(d[1], Math.max(bb.y - 2, d[1] - my));
      d = [x0, y0, x1 - x0, y1 - y0];
    } catch (_) { /* sin medidas: se usa el recuadro */ }
    var w = d[2], h = d[3], dw = Math.min(max || 700, vb && w < 400 ? w : 700), dh = Math.round(h * dw / w);
    var c = sv.cloneNode(true), a = sv.querySelectorAll('*'), b = c.querySelectorAll('*');
    for (var i = 0; i < a.length; i++) {
      if (/^(defs|marker|clipPath|title|style)$/.test(a[i].tagName)) continue;
      var cs = getComputedStyle(a[i]), st = '';
      PROPS.forEach(function (p) { var v = cs.getPropertyValue(p); if (v) st += p + ':' + v.replace(/"/g, "'") + ';'; });
      b[i].setAttribute('style', st); b[i].removeAttribute('class');
    }
    c.querySelectorAll('#hov,[data-no-informe]').forEach(function (e) { e.remove(); });
    c.removeAttribute('class'); c.removeAttribute('style'); c.removeAttribute('id');
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', dw); c.setAttribute('height', dh);
    c.setAttribute('viewBox', d.join(' ')); c.setAttribute('overflow', 'visible');
    return '<img alt="" src="data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c)) + '" width="' + dw + '" height="' + dh + '" style="display:block;margin:0 auto;max-width:none">';
  }
  // KaTeX dibuja las raíces y los paréntesis grandes con SVG que html2canvas no sabe recortar: se cambian por imágenes de su tamaño
  function trazos(caja) {
    [].forEach.call(caja.querySelectorAll('.katex svg'), function (s) {
      var r = s.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var c = s.cloneNode(true), i = document.createElement('img'), cs = getComputedStyle(s), izq = cs.left, arr = cs.top;
      c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', r.width); c.setAttribute('height', r.height); c.setAttribute('fill', '#111'); c.removeAttribute('style');
      i.alt = ''; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c));
      i.style.cssText = 'position:absolute;left:' + izq + ';top:' + arr + ';width:' + r.width + 'px;height:' + r.height + 'px;max-width:none';
      s.replaceWith(i);
    });
    // html2canvas apoya el texto 0,2 em por debajo de su línea base; las fuentes de KaTeX con más descenso (sumatorios, paréntesis) saldrían caídas
    var x = document.createElement('canvas').getContext('2d'), bajo = {};
    [].forEach.call(caja.querySelectorAll('.katex-html span'), function (e) {
      if (e.childElementCount || !e.textContent.trim()) return;
      var cs = getComputedStyle(e), f = cs.fontFamily.split(',')[0], t = parseFloat(cs.fontSize), rel = cs.position === 'relative';
      if (!(f in bajo)) { x.font = '100px ' + f; bajo[f] = (x.measureText('x').fontBoundingBoxDescent || 20) / 100 - 0.2; }
      if (cs.position !== 'static' && !rel) return;
      e.style.top = (rel ? parseFloat(cs.top) || 0 : 0) - bajo[f] * t + 'px'; e.style.position = 'relative';
    });
    return imagenes(caja);
  }
  function imagenes(caja) { return Promise.all([].map.call(caja.querySelectorAll('img'), function (i) { return i.decode().catch(function () {}); })); }
  // Tabla sin controles: los desplegables y campos se cambian por su texto
  function tabla(t) {
    if (!t || !t.rows.length || t.closest('[hidden]')) return '';
    var c = t.cloneNode(true), so = t.querySelectorAll('select,input'), sc = c.querySelectorAll('select,input');
    for (var i = 0; i < so.length; i++) sc[i].replaceWith(so[i].tagName === 'SELECT' ? (so[i].selectedOptions[0] || {}).text || '' : so[i].value);
    c.querySelectorAll('[hidden],button,.oculto').forEach(function (e) { e.remove(); });
    c.querySelectorAll('[style],[class],[id]').forEach(function (e) { e.removeAttribute('class'); e.removeAttribute('id'); });
    return '<table>' + c.innerHTML + '</table>';
  }
  function html(d) {
    var r = document.documentElement, tema = r.dataset.theme, figs, kp, bloque = function (t, c) { return c ? '<div class="f">' + (t ? '<h3>' + t + '</h3>' : '') + c + '</div>' : ''; };
    r.dataset.theme = 'light'; // los dibujos se leen en claro; se restaura antes de pintar la pantalla
    try {
      figs = (d.figuras || []).map(function (f) { return bloque(f[1], typeof f[0] === 'function' ? f[0]() : dibujo(f[0], f[2])); }).filter(Boolean);
      if (figs.length) figs[0] = figs[0].replace('<div class="f">', '<div class="f"><h2>' + (d.tituloFiguras || 'Diagramas') + '</h2>');
    } finally { r.dataset.theme = tema; }
    kp = (d.kpis || []).map(function (el) { return el && el.children.length ? '<div class="kp">' + [].map.call(el.children, function (k) { return '<div class="k' + (k.classList.contains('ko') ? ' ko' : '') + '">' + k.innerHTML + '</div>'; }).join('') + '</div>' : ''; }).join('');
    return '<div class="informe"><h1>' + esc(d.titulo) + ' <span>paso a paso</span></h1>' +
      '<p class="meta">' + new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) + '</p>' +
      (d.filas && d.filas.length ? '<h2>Datos</h2><table class="datos">' + d.filas.map(function (f) { return '<tr><th>' + f[0] + '</th><td>' + f[1] + '</td></tr>'; }).join('') + '</table>' : '') +
      (d.extra || '') +
      (kp ? '<h2>Resultados</h2>' + kp : '') +
      (d.tablas || []).map(function (t) { var x = tabla(t[1]); return x ? '<h3>' + t[0] + '</h3>' + x : ''; }).join('') +
      figs.join('') +
      (d.pasos || []).map(function (p) { return p[1] && p[1].childElementCount ? '<h2>' + p[0] + '</h2>' + p[1].innerHTML : ''; }).join('') +
      '<p class="pie">Generado con ' + esc(d.pie) + ' de calculadorasingenieria.com. Comprueba siempre los resultados con tus apuntes.</p></div>';
  }
  // Empuja a la página siguiente lo que quedaría partido y agrupa las páginas de tres en tres
  function paginar(inf) {
    var piezas = [], y0 = inf.getBoundingClientRect().top, ini = 0, paginas = [];
    [].forEach.call(inf.children, function (e) { if (e.tagName === 'TABLE') piezas.push.apply(piezas, e.rows); else if (e.className === 'kp') piezas.push.apply(piezas, e.children); else piezas.push(e); });
    for (var i = 0; i < piezas.length; i++) {
      var r = piezas[i].getBoundingClientRect(), k = i;
      if (r.bottom - y0 - ini <= ALTO - 2 || r.top - y0 - ini < 60) continue;
      while (k > 1 && /^H[234]$/.test(piezas[k - 1].tagName) && piezas[k - 1].getBoundingClientRect().top - y0 - ini > 60) k--; // un título no se queda solo
      var p = piezas[k], hueco = document.createElement(p.tagName === 'TR' ? 'tr' : 'div'), falta = function () { return ini + ALTO - (p.getBoundingClientRect().top - y0); };
      if (p.parentNode.className === 'kp') { while (k > 0 && Math.abs(piezas[k - 1].getBoundingClientRect().top - p.getBoundingClientRect().top) < 2) p = piezas[--k]; hueco.style.gridColumn = '1/-1'; }
      if (p.tagName === 'TR') hueco.innerHTML = '<td colspan="20" style="border:0;padding:0"></td>';
      p.before(hueco);
      var alt = 0;
      for (var it = 0; it < 4; it++) { alt += falta(); (hueco.cells ? hueco.cells[0] : hueco).style.height = Math.max(1, alt) + 'px'; hueco.style.marginTop = Math.min(0, alt - 1) + 'px'; if (Math.abs(falta()) < 0.5) break; }
      ini += ALTO;
      if (p.parentNode === inf) paginas.push(p);
      i = k; // la pieza movida puede ser más alta que una página: se sigue desde la siguiente
    }
    var grupos = [], g = null, desde = 0;
    [].slice.call(inf.children).forEach(function (e) {
      if (!g || (paginas.indexOf(e) >= 0 && e.getBoundingClientRect().top - y0 - desde > ALTO * 2.5)) {
        if (g) desde = e.getBoundingClientRect().top - y0;
        g = { ini: desde, els: [] }; grupos.push(g);
      }
      g.els.push(e);
    });
    var fin = inf.lastElementChild.getBoundingClientRect().bottom - y0;
    grupos.forEach(function (x, j) { x.alto = (grupos[j + 1] ? Math.round((grupos[j + 1].ini - x.ini) / ALTO) : Math.ceil((fin - x.ini - 2) / ALTO)) * ALTO; });
    grupos.forEach(function (x) {
      var d = document.createElement('div');
      d.className = 'informe'; d.style.cssText = 'height:' + (x.alto - 5) + 'px;overflow:hidden';
      x.els[0].style.marginTop = '0';
      x.els.forEach(function (e) { d.appendChild(e); });
      x.div = d; inf.parentNode.appendChild(d);
    });
    inf.remove();
    return grupos.map(function (x) { return x.div; });
  }
  async function exportar(d, msg) {
    var caja = document.createElement('div');
    caja.style.cssText = 'position:absolute;left:-10000px;top:0;color-scheme:light';
    caja.innerHTML = '<style>' + CSS + '</style>' + html(d);
    document.body.appendChild(caja);
    try {
      await cargar();
      // En el móvil las ecuaciones están partidas; en el papel caben enteras
      caja.querySelectorAll('.eq[data-tex]').forEach(function (e) { try { e.innerHTML = katex.renderToString(e.dataset.tex, { displayMode: true, strict: false }); } catch (_) { /* se queda partida */ } });
      await imagenes(caja);
      caja.querySelectorAll('.eq').forEach(function (e) {
        // muy larga también para el papel: mejor en varias líneas que diminuta
        if (window.Ecuaciones && e.scrollWidth > e.clientWidth * 1.25) Ecuaciones.encajar(e);
        if (e.scrollWidth > e.clientWidth + 1) e.style.fontSize = Math.max(50, Math.floor(e.clientWidth / e.scrollWidth * 100)) + '%'; });
      await trazos(caja);
      var hojas = paginar(caja.querySelector('.informe')), t = null;
      for (var i = 0; i < hojas.length; i++) {
        if (hojas.length > 1) msg('Generando PDF… ' + Math.round(i / hojas.length * 100) + ' %');
        if (!t) {
          t = window.html2pdf().set({
            margin: [12, 12, 14, 12], image: { type: 'jpeg', quality: 0.95 },
            html2canvas: { scale: 2, scrollX: 0, scrollY: 0, backgroundColor: '#ffffff', logging: false },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, pagebreak: { mode: [] },
          }).from(hojas[i]).toPdf();
        } else {
          t = t.get('pdf').then(function (pdf) { pdf.addPage(); }).from(hojas[i]).toContainer().toCanvas().toPdf();
        }
        await t;
      }
      var blob = await t.outputPdf('blob'), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = d.nombre + '-' + new Date().toLocaleDateString('sv') + '.pdf';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    } finally { caja.remove(); }
  }
  // Crea el botón «Descargar PDF» en la barra; datos() devuelve el contenido o un texto con el motivo por el que no se puede
  function boton(barra, datos) {
    var m = document.createElement('span'), b = document.createElement('button');
    m.setAttribute('role', 'status'); b.type = 'button'; b.id = 'pdf'; b.className = 'btn-pri'; b.textContent = 'Descargar PDF';
    barra.append(m, b);
    b.addEventListener('click', async function () {
      var d = datos(), msg = function (t) { m.textContent = t; };
      if (typeof d === 'string') { msg(d); return; }
      b.disabled = true; msg('Generando PDF…');
      await new Promise(function (ok) { setTimeout(ok, 30); });
      try { await exportar(d, msg); msg('PDF descargado.'); }
      catch (e) { msg('No se pudo generar el PDF: ' + (e && e.message ? e.message : 'error desconocido') + '.'); }
      b.disabled = false;
    });
    return b;
  }
  window.Informe = { boton: boton, dibujo: dibujo };
})();
