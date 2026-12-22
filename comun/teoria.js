// Pinta con KaTeX las fórmulas de la sección de teoría (el texto plano queda si KaTeX no carga).
(function () {
  function pintar() {
    if (!window.katex) return;
    document.querySelectorAll('.teoria [data-tex]:not([data-ok])').forEach(function (e) {
      try { katex.render(e.getAttribute('data-tex'), e, { displayMode: true, throwOnError: false }); e.removeAttribute('data-tex'); } catch (_) {}
    });
  }
  pintar();
  window.addEventListener('katex-listo', pintar);
  if (document.readyState !== 'complete') window.addEventListener('load', pintar);
})();
