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
| `vigas/`, `celosias/`, `vapor/`, `r134a/`, `aire/` | Redirecciones de las direcciones antiguas (no borrar) |
| `comun/` | Barra superior, pie y favicon comunes (`sitio.css`, `favicon.svg`) |
| `404.html`, `sitemap.xml`, `robots.txt` | Página de error y archivos para buscadores |

## Añadir una calculadora nueva

1. Crear la carpeta `nombre/` con su `index.html` y sus scripts.
2. En su `<head>`, enlazar `../comun/sitio.css` y `../comun/favicon.svg`, y poner `description` y `og:*`.
3. Copiar la barra superior (`.sitebar`) y el pie (`.sitepie`) de otra calculadora.
4. Añadir su tarjeta en `index.html`, su enlace en la barra de todas las páginas y su URL en `sitemap.xml`.

Todo es HTML, CSS y JavaScript estático: no hace falta compilar nada.
