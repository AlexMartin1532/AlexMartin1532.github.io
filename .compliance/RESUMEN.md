# Auditoría de cumplimiento · Calculadoras de ingeniería paso a paso

Fecha: 2026-12-20 · Primera corrida (no hay estado anterior) · Herramienta: compliance-es

> No constituye asesoramiento jurídico ni garantiza el cumplimiento. Es un borrador fundado en la
> normativa española y de la UE; la interpretación de autoridades y tribunales puede diferir.

## Situación
Web estática en GitHub Pages con dominio propio calculadorasingenieria.com (registrado en Cloudflare, DNS sin proxy), hecha por una persona física, gratuita, sin registro, formularios,
analítica ni publicidad. Sin actividad económica hoy; se quiere monetizar más adelante.

## Marcos evaluados
| Marco | ¿Aplica hoy? | Postura tras este cambio |
|---|---|---|
| RGPD + LOPDGDD | Sí, en mínimo: la web hace que el navegador del visitante contacte con terceros (IP). Una web pública no entra en la excepción doméstica (art. 2.2.c RGPD). | Cumple: política de privacidad (art. 13) y sin transferencias a CDN de terceros. |
| LSSI-CE | Dudoso hoy (sin actividad económica, Anexo a) LSSI). Sí en cuanto haya anuncios o ingresos. | Aviso legal con titular y correo. Faltará NIF y domicilio al monetizar (art. 10.1.a). |
| Cookies (art. 22.2 LSSI) | Sí. | Sin cookies. `localStorage` solo de preferencias y estado pedido por el usuario: exento; informado en /legal/. Sin banner. |
| Compliance penal (art. 31 bis CP) | No: solo personas jurídicas. | — |
| Veri*Factu | No: no emite facturas. | — |
| Accesibilidad (Ley 11/2023) | No: no es comercio electrónico con consumidores y sería microempresa (exenta). | Buena práctica, no obligación. |
| Data Act / AI Act / NIS2 | No: no es servicio de tratamiento de datos, no hay IA en el producto, tamaño fuera de NIS2. | — |

## Hallazgos y cambios hechos
1. **Google Fonts por CDN** (fonts.googleapis.com) en las 6 páginas: enviaba la IP de cada visitante a Google (EE. UU.) sin informar. → Tipografía Archivo alojada en `comun/fuentes/` (licencia OFL incluida).
2. **KaTeX por cdnjs (Cloudflare)** en 5 calculadoras, y **html2pdf.js por jsDelivr/cdnjs** en vigas. → Alojados en `comun/katex/` y `comun/html2pdf/` con sus licencias MIT. Ninguna página hace ya peticiones fuera del dominio (comprobado con Playwright).
3. **Sin aviso legal ni política de privacidad.** → Nueva página `/legal/` (aviso legal, privacidad, almacenamiento local con botón para borrarlo), enlazada desde el pie de todas las páginas.
4. **Alojamiento GitHub Pages**: GitHub registra la IP de los visitantes por seguridad y declara acogerse al EU-U.S. DPF y a cláusulas tipo. Informado en la política; no requiere contrato propio.
5. **Descargo de responsabilidad** del pie ya existía; ampliado en el aviso legal.

## Registro de actividades (art. 30 RGPD), en mínimo
| Tratamiento | Responsable | Datos | Base | Destinatario | Transferencia | Conservación |
|---|---|---|---|---|---|---|
| Servir la web | Alejandro Martín | IP y datos técnicos de la petición | Art. 6.1.f | GitHub, Inc. | EE. UU. (DPF / SCC) | La de GitHub |
| Responder correos | Alejandro Martín | Correo y contenido del mensaje | Art. 6.1.f | Google (Gmail) | EE. UU. (DPF) | Mientras dure la conversación |

DPO: no obligatorio (arts. 37 RGPD y 34 LOPDGDD). EIPD: no aplica (art. 35).

## Pendiente
- Al recopiar calculadoras desde los artifacts (script de parcheo), reaplicar el cambio de CDN a `../comun/` o volverán las peticiones a terceros.

## Antes de monetizar (checklist)
- Aviso legal: añadir **NIF** y **domicilio** (art. 10.1.a LSSI).
- Publicidad o analítica (AdSense, Google Analytics…): **banner de consentimiento previo** con Aceptar y Rechazar al mismo nivel (art. 22.2 LSSI y Guía de cookies AEPD 2023); Google exige además una CMP certificada en el EEE. Actualizar la política de cookies con el inventario real.
- Actualizar la política de privacidad con cada nuevo proveedor.
- Fuera de este marco, pero necesario: declarar los ingresos en el IRPF y valorar el alta como autónomo si la actividad es habitual.

## Revisión 2026-12-20 (dominio propio)
- Dominio calculadorasingenieria.com en Cloudflare con DNS sin proxy: Cloudflare no recibe el tráfico ni la IP de los visitantes. Informado en /legal/.
- **Si se activa el proxy de Cloudflare (nube naranja)**, Cloudflare pasa a recibir las IP y puede poner cookies propias (p. ej. `__cf_bm`) o el script de Web Analytics: habría que añadir Cloudflare a la privacidad y revisar las cookies antes de activarlo.
- Añadido a la privacidad el tratamiento de los correos que se reciben (Gmail).
- El registro del dominio no añade obligaciones en el aviso legal: el art. 10 LSSI no pide datos del dominio.
