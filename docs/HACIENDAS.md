# Campaña «Así te recibimos en BIOS Haciendas»

Guía para el equipo: qué se edita, cómo se retira y qué falta. Después de cualquier cambio:

```bash
python3 scripts/build_estudios.py
```

```bash
node tests/probar_local.js
```

## Qué hay y dónde

| Pieza | Dirección | Archivo |
|---|---|---|
| Franja del inicio | `/#franja-local` | texto en `assets/bios-local.js`; estructura en `scripts/paginas_sede.py` |
| Ficha de Haciendas | `/sucursales/haciendas/` | `scripts/paginas_sede.py`, `assets/bios-sede.js` |
| Ficha de Tultepec | `/sucursales/tultepec/` | los mismos |
| Promociones | `/promociones?sucursal=haciendas` | `promociones/index.html` |
| Gotilab (solo vista previa) | botón flotante | `assets/bios-gotilab.js`, `assets/bios-asistente.js` |
| Estilos | | `assets/sedes.css` |

Las fichas tienen una sola dirección canónica. Se puede enlazar directo a `#estudio`, `#como-llegar`, `#rayos-x`, `#antes-de-venir`, `#horarios`, `#este-mes` y `#contacto`. Para redes usa `?origen=redes`.

Precios, horarios, teléfonos y mapas **no se escriben en estas páginas**: salen de `estudios-data.js`, `bios-horarios.js` y `bios-core.js`. Las fechas de la Campaña de la Mujer salen de `bios-campana.js`.

## Cambiar el destacado de la semana

Todo está en `assets/bios-local.js`.

1. Guarda la foto en `assets/img/` y descríbela en `fotos.Haciendas`:
   `{ src: 'assets/img/haciendas-fachada.webp', alt: 'Fachada de BIOS Haciendas vista desde la calle', ancho: 1200, alto: 900, autorizada: true }`
2. En `semanas`, pon `aprobada: true` en la que corresponda.
3. Corre los dos comandos de arriba.

| Desde | Pregunta | Material que necesita | Lleva a |
|---|---|---|---|
| 1 de enero | ¿Dónde está la entrada? | `fachada` | `#como-llegar` |
| 11 de enero | ¿Hacen aquí mi radiografía? | `rayosx` | `#rayos-x` |
| 18 de enero | ¿A qué hora me pueden atender? | `recepcion` | `#estudio` |
| 25 de enero | ¿Con quién puedo resolver una duda? | `equipo` | `#contacto` |

Si falta la aprobación o la foto, se queda la última semana válida o la versión general. Para revisar un borrador en la vista previa: `/?revisar=1` a `/?revisar=4`. Para ver otro día: `/?fecha=2027-01-20`. El sitio público ignora ambos.

## Retirar la campaña

- Se retira sola al terminar el 31 de enero de 2027 (`hasta`). Para quitarla antes: `activa: false`.
- Se van la franja y el enlace «Conoce la sucursal renovada» del directorio, que pasa a «Ver la sucursal».
- La ficha, sus enlaces, el buscador y las promociones siguen activos. El título de la ficha se cambia en `FICHAS`, en `scripts/paginas_sede.py`.

## Ventanas de bienvenida

Al entrar al inicio se abre la de Haciendas y, al cerrarla, la de la Campaña de la Mujer. Cada una sale una vez por visita.

- Haciendas se retira sola con la campaña (`hasta` o `activa: false` en `bios-local.js`). Su texto está en `aviso()`, en `scripts/paginas_sede.py`.
- Mujer deja de salir cuando ya no quedan fechas en `bios-campana.js`. Su texto está en `index.html`.
- Para quitar una o cambiar el orden: `AVISOS`, en `assets/bios-avisos.js`.

## Gotilab, la mascota

Poses originales con fondo transparente, en `assets/img/`. Cada una va donde su gesto dice algo:

| Imagen | Dónde |
|---|---|
| `gotilab-recibe.webp` | Franja de Haciendas en el inicio |
| `gotilab-ubicacion.webp` | Ventana de Haciendas y encabezado de Sucursales |
| `gotilab-enfermera.webp` | Ventana de Mujer y ayuda de la página Mujer |
| `gotilab-saluda.webp` | Encabezado de Promociones |
| `gotilab-lupa.webp` | Servicios: junto al buscador y cuando no hay resultados |
| `gotilab-tubos.webp` | Directorio, fichas de laboratorio y panel de tecnología del inicio |
| `gotilab-radiografia.webp` | Fichas de Rayos X |
| `gotilab-telefono.webp` | Contacto de las sucursales y demás fichas |
| `gotilab-mundo.webp` | Conócenos |
| `gotilab-bata.webp` | Empresas |
| `gotilab-medico.webp` | Médicos |
| `gotilab-presenta.webp` | Encabezado de Únete |
| `gotilab-aprueba.webp` | Bolsa de talento, facturación y Empresas |
| `gotilab-cara.webp` | Botón y encabezado del chat |

**Cómo ponerlo sin dejar huecos.** Usa el componente `.acompana` (`assets/polish.css`): decide según el ancho de su propio contenedor, no de la pantalla. En angosto, Gotilab va junto al título y el texto y el botón ocupan todo el ancho; con más espacio pasa a una columna lateral. Variantes: `.es-clara` y `.es-rosa`. En encabezados, `.hero-goti`; en paneles, `.panel-goti`. No lo coloques en una columna fija junto a un párrafo: eso partía el texto cada dos palabras.

La pose con radiografía no se usa en la ficha de Haciendas mientras BIOS no confirme que el área ya atiende. Las de cirujano y paramédico no se usan: sugieren servicios que el sitio no ofrece. Una foto autorizada de recepción o del equipo ocupa el lugar de Gotilab en su sección.

## Fotos y videos pendientes

Fotos propias, con autorización firmada de quien aparece. Sin pacientes, expedientes, monitores ni etiquetas legibles. WebP de 1200 a 1600 px de ancho, menos de 200 KB.

| Toma | Clave | Encuadre | También sirve para |
|---|---|---|---|
| Recepción renovada (principal) | `recepcion` | Cámara a la altura de quien entra; una persona del equipo levanta la vista para recibir. Luz natural y aire para recorte vertical | Reels y sala de espera |
| Fachada desde la calle | `fachada` | Que se lea el letrero y se vea la entrada, de día | Reels |
| Área de rayos X | `rayosx` | El espacio renovado, sin pacientes ni pantallas | Reels y sala de espera |
| Alguien del equipo | `equipo` | Retrato en su lugar de trabajo, con nombre y autorización | Reels |
| Fachada de Tultepec | `fachada` en `Tultepec` | Plaza Tauro y la entrada | Reels |

Clips de 15 a 30 segundos, verticales 9:16, con subtítulos y sin depender del audio:

1. De la calle a la recepción, empezando en un punto de referencia que BIOS confirme. Va en `recorrido.Haciendas`. Reels y sala de espera.
2. Alguien del equipo explica dónde preguntar por una radiografía. Reels.
3. Recepción muestra cómo consultar el horario de cada estudio. Reels y sala de espera.
4. Presentación breve de alguien del equipo. Reels.

El video se publica con `{ src, portada, subtitulos, titulo, autorizada: true }`; solo carga cuando la persona pulsa reproducir.

## Promociones y QR

El enlace impreso no cambia con el mes: el contenido lo decide la fecha en `America/Mexico_City`.

| Sucursal | Ruta |
|---|---|
| Cantú | `/promociones?sucursal=cantu` |
| La Joya | `/promociones?sucursal=la-joya` |
| Haciendas | `/promociones?sucursal=haciendas` |
| Tepalcapa | `/promociones?sucursal=tepalcapa` |
| Tepojaco | `/promociones?sucursal=tepojaco` |
| Tultepec | `/promociones?sucursal=tultepec` |

Los SVG se generan cuando exista el dominio definitivo. El generador rechaza direcciones temporales y lee cada QR de vuelta antes de guardarlo; agrega `&origen=qr` para distinguir esas entradas.

```bash
python3 scripts/generar_qr.py --dominio https://DOMINIO-DEFINITIVO
```

Estos QR son públicos. Nunca se usan para resultados.

## Medición

Hoy el sitio no tiene analítica ni aviso de consentimiento, así que **nada sale del navegador**. Los eventos ya se emiten y se pueden revisar en la vista previa (`bios:medicion`). Para encenderlos: elegir proveedor, revisar el aviso de privacidad y poner `MEDICION = true` en `bios-core.js`. Si la persona activó «No rastrear», no se envían.

| Evento | Cuándo |
|---|---|
| `modulo_visible` | La mitad de la franja estuvo en pantalla |
| `ficha_abierta` | Se abrió una ficha de sucursal |
| `consulta_disponibilidad` | Se mostró la respuesta de un estudio |
| `como_llegar` | Clic a la ruta oficial |
| `salida_whatsapp` | Clic a WhatsApp |
| `entrada_qr` | Se abrió `/promociones` desde un QR |

Cada evento lleva solo sucursal, origen (`inicio`, `directorio`, `promociones`, `redes`, `qr` o `directo`) y si es el primero de la sesión. Nunca el estudio, la búsqueda ni la conversación.

**Comparación propuesta.** Primeros 28 días desde la publicación contra los 28 anteriores, solo Haciendas, con sesiones únicas arriba y abajo de la división:

- Cómo llegar = sesiones de la ficha con `como_llegar` ÷ sesiones de la ficha.
- WhatsApp = sesiones de la ficha con `salida_whatsapp` ÷ sesiones de la ficha.

No hay datos anteriores ni existía la ficha. Los primeros 28 días serán la línea base, y la primera comparación será con los 28 siguientes. Los clics indican intención: para hablar de visitas hace falta que recepción lleve un conteo diario sin nombres.

## Integraciones pendientes

**CyberLab.** No hay conector en el repositorio: la web y el asistente leen los archivos generados del último lote importado. Pedir al proveedor: contrato de datos y ejemplos, identificador estable por estudio y su relación con la clave BIOS, reglas de precio y disponibilidad por sucursal, vigencias, frecuencia y mecanismo de cambios (consulta o aviso), límites, ambiente de pruebas y credenciales de solo lectura. Primera validación: una clave, su precio y su vigencia, sin tocar producción. Si un dato vence, la web debe pedir confirmación en vez de mostrarlo como vigente.

**Resultados por WhatsApp o QR.** El sitio público no tiene portal activo: `/portal/` y `/seguimiento/` regresan al inicio. Cuando exista, su dirección va en `RESULTADOS` (`bios-core.js`) y aparece «¿Vienes por tus resultados? Puedes consultarlos aquí.» en las fichas y en Gotilab. Para un envío futuro: aviso autorizado por la persona, entrada por el portal oficial, validación de identidad y permisos antes de mostrar algo, enlaces que caducan y se pueden revocar, y registro de accesos. Ningún mensaje, enlace o QR lleva datos de pacientes.

**Gotilab e IA.** Es una conversación guiada con el mismo catálogo y horarios de la web; no usa IA ni guarda lo que se escribe. Para publicarlo: `GOTILAB_PUBLICO = true` en `bios-core.js`. Si se conecta IA, que solo elija entre las respuestas de `bios-asistente.js`, sin inventar precios u horarios, y que tratamientos e interpretación de resultados sigan saliendo al médico o al equipo. La llave va en un servicio propio, nunca en el navegador.
