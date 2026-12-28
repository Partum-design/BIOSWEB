# Catálogo, horarios, campaña y asistente

Guía de operación. Los insumos y los reportes son privados: viven en `insumos-privados/` y `reportes-privados/`, que Git y Vercel ignoran. Este repositorio es público, así que no copies aquí datos de esos archivos.

## De dónde sale cada dato

| Dato | Archivo público | Quién lo escribe |
|---|---|---|
| Estudios, precios, entrega y preparación | `assets/estudios-data.js` | `scripts/importar_catalogo.py` |
| 19 servicios por 6 sucursales | `assets/bios-horarios.js` | `scripts/importar_catalogo.py` |
| Fechas de la campaña | `assets/bios-campana.js` | Se edita a mano |
| Texto del botón, borrador y teléfono de WhatsApp; domicilios | `assets/bios-core.js` | Se edita a mano |
| Fichas, directorio y `sitemap.xml` | `estudios/`, `sitemap.xml` | `scripts/build_estudios.py` |

El catálogo web, las fichas y el simulador leen esos mismos archivos. El simulador (`prueba-asistente-7k3q9x/`) solo dibuja el chat; las respuestas las arma `assets/bios-asistente.js`.

## Importar un catálogo nuevo

1. Coloca `catalogo_bios.json` y `horarios_bios.json` en `insumos-privados/`.
2. Mira la vista previa. No escribe en el sitio:

   ```bash
   python3 scripts/importar_catalogo.py
   ```

3. Revisa altas, cambios de precio y conflictos en `reportes-privados/importacion.json`.
4. Aplica. También regenera las fichas y el mapa del sitio:

   ```bash
   python3 scripts/importar_catalogo.py --aplicar
   ```

Repetir la importación con el mismo insumo da cero altas y cero actualizaciones. El cruce es por clave, como texto. Las URL existentes se conservan. Un registro anterior que coincide con más de una clave se aparta como conflicto: su página sigue en línea, dice «Consultar precio» y enlaza a la versión vigente.

Qué servicio del cuadro de horarios corresponde a cada estudio se define en `scripts/mapeo_servicios.py`.

Las preparaciones marcadas para revisión se publican como «Confirma la preparación con el equipo de BIOS». Para publicar una, BIOS debe aprobar el texto y quitar la marca en el insumo.

## Actualizar el calendario de la campaña

Edita `CAMPANA`, al inicio de `assets/bios-campana.js`: periodo, meses, fechas por sucursal y regla semanal. Para quitar un día suelto de la regla semanal, por ejemplo un festivo, agrégalo a `excepto`. Después sella las versiones de los archivos:

```bash
python3 scripts/build_estudios.py
```

La página de la campaña, el aviso flotante, la ventana de inicio y el asistente toman las fechas de ahí. Precio, contenido y preparación salen del paquete `COLPO` del catálogo.

## Botones nativos de WhatsApp

La web y el simulador muestran completa la frase «Quiero hablar con alguien en WhatsApp» (37 caracteres). Los botones de respuesta rápida de la API de WhatsApp admiten 20. Cuando el asistente se conecte al canal real, la frase completa debe ir en el cuerpo del mensaje y el botón puede decir «Hablar con alguien» (18), con la misma acción `contacto`.

## Probar

```bash
node tests/probar.js
```

Requiere Playwright. Intercepta toda salida a WhatsApp: no envía mensajes. Con los insumos presentes también concilia las 681 claves, los 114 cruces y busca filtraciones, y deja `web.json` y `chat.json` en `reportes-privados/` para el verificador del kit:

```bash
python3 verificar_bios.py --web reportes-privados/web.json --chat reportes-privados/chat.json
```

## Revertir

Cada importación queda en un commit. Para volver atrás, revierte ese commit y súbelo a `main`; Vercel publica la versión anterior:

```bash
git revert <commit>
```
