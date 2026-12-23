# Calculadoras de ingeniería paso a paso

Hice varias calculadoras con Claude para ayudarme a resolver varios tipos de problemas en ingeniería mecánica. Creo que quedaron bien así que los subo por si le vienen bien a alguien.
Web de calculadoras de ingeniería en español que explican la resolución paso a paso.
Publicada con GitHub Pages en https://calculadorasingenieria.com/

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `index.html` | Portada con una tarjeta por calculadora |
| `calculadora-vigas/` | Calculadora de vigas (`index.html`, `engine.js`, `secciones.js`) |
| `calculadora-celosias/` | Calculadora de celosías (`index.html`, `truss.js`) |
| `tablas-vapor-agua/` | Tablas de vapor de agua, IAPWS-IF97 (`index.html`, `if97.js`, `app.js`) |
| `ciclo-refrigeracion-r134a/` | Refrigerante R134a (`index.html`, `r134a.js`, `app.js`) |
| `ciclos-otto-diesel-brayton/` | Ciclos de aire Otto, Diesel y Brayton (`index.html`, `aire.js`, `ciclos.js`, `app.js`) |
| `circulo-de-mohr/` | Círculo de Mohr en 2D y 3D (`index.html`, `mohr.js`, `app.js`) |
| `propiedades-de-secciones/` | Secciones compuestas (`index.html`, `compuesta.js`, `app.js`; usa `calculadora-vigas/secciones.js`) |
| `calculadora-engranajes/` | Engranajes rectos y helicoidales (`index.html`, `engranajes.js`, `app.js`) |
| `trenes-de-engranajes/` | Trenes ordinarios y planetarios (`index.html`, `trenes.js`, `app.js`) |
| `vibraciones-un-grado-de-libertad/` | Vibraciones (`index.html`, `vibra.js`, `app.js`) |
| `ciclo-rankine/` | Ciclo Rankine (`index.html`, `rankine.js`, `app.js`) |
| `perdidas-de-carga-tuberias/` | Pérdidas de carga y Moody (`index.html`, `hidraulica.js`, `app.js`) |
| `punto-funcionamiento-bomba/` | Bombas y NPSH (`index.html`, `bombas.js`, `app.js`) |
| `vigas/`, `celosias/`, `vapor/`, `r134a/`, `aire/` | Redirecciones de las direcciones antiguas (no borrar) |
| `comun/` | Estilos de barra y pie (`sitio.css`), modo oscuro (`tema.js`), accesibilidad (`accesible.js`), enlace y deshacer (`extras.js`), PDF (`informe.js`), fórmulas (`teoria.js`, `ecuaciones.js`), fuentes y KaTeX |
| `404.html`, `sitemap.xml`, `robots.txt` | Página de error y archivos para buscadores |

## Añadir una calculadora nueva

1. Crear la carpeta `nombre/` con su `index.html` y sus scripts.
2. En su `<head>`, enlazar `../comun/sitio.css` y `../comun/favicon.svg`, y poner `description` y `og:*`.
3. Copiar la barra superior (`.sitebar`) y el pie (`.sitepie`) de otra calculadora.
4. Añadir su tarjeta en `index.html`, su enlace en el menú de todas las páginas (dentro de su materia) y su URL en `sitemap.xml`.
5. Añadir su clave de `localStorage` a la tabla y al botón de borrar de `legal/index.html`.

Todo es HTML, CSS y JavaScript estático: no hace falta compilar nada.
