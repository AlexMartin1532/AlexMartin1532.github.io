// Pinta con KaTeX las fórmulas de la teoría, la guía de uso y el glosario (el texto plano queda si KaTeX no carga).
// <div class="ec" data-tex="…"> va en su propia línea; <span data-tex="…">, dentro del texto.
(function () {
  // Una fórmula corta dentro del texto no se parte entre líneas ni se separa de su paréntesis o su coma
  function enTexto(e) {
    e.classList.add('tx');
    if (e.querySelector('.katex-html').textContent.length > 24) return;
    e.classList.add('corta');
    var a = e.previousSibling, d = e.nextSibling, m;
    if (a && a.nodeType === 3 && /\($/.test(a.data)) { a.data = a.data.slice(0, -1); e.prepend('('); }
    if (d && d.nodeType === 3 && (m = /^[).,;:]+/.exec(d.data))) { d.data = d.data.slice(m[0].length); e.append(m[0]); }
  }
  function pintar() {
    if (!window.katex) return;
    document.querySelectorAll('.teoria [data-tex]:not([data-ok]),#uso [data-tex],#guia [data-tex]').forEach(function (e) {
      var tex = e.getAttribute('data-tex');
      if (e.closest('dt')) tex = '\\boldsymbol{' + tex + '}';
      try { katex.render(tex, e, { displayMode: e.classList.contains('ec'), throwOnError: false, strict: false }); e.removeAttribute('data-tex'); if (!e.classList.contains('ec')) enTexto(e); } catch (_) {}
    });
  }
  pintar();
  window.addEventListener('katex-listo', pintar);
  if (document.readyState !== 'complete') window.addEventListener('load', pintar);
})();
