#!/usr/bin/env python3
"""Genera las páginas del catálogo BIOS a partir de los datos públicos ya importados.

Entrada:  assets/estudios-data.js y assets/bios-horarios.js (los escribe scripts/importar_catalogo.py)
Salida:
  estudios/index.html         directorio estático de todos los estudios (indexable)
  estudios/<slug>/index.html  una página por estudio (indexable, con datos estructurados)
  sucursales/<sede>/index.html y la franja del inicio (scripts/paginas_sede.py)
  sitemap.xml, robots.txt
  versión ?v= de cada asset propio en todas las páginas (huella del contenido)

Uso:  python3 scripts/build_estudios.py
"""
import hashlib
import html
import json
import re
import shutil
import unicodedata
from datetime import date
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://biosweb.vercel.app'  # cambiar aquí al conectar el dominio propio
SECTION_ORDER = ['Laboratorio clínico', 'Rayos X', 'Ultrasonido', 'Ultrasonido especializado', 'Tomografía',
                 'Estudios especiales', 'Paquetes mixtos', 'Patología', 'Servicios adicionales']


def leer_js(archivo, variable):
    """Lee una asignación «window.X = <JSON>;» de un archivo de datos generado."""
    texto = (ROOT / 'assets' / archivo).read_text(encoding='utf-8')
    return json.loads(re.search(rf'^window\.{variable} = (.*);$', texto, re.M).group(1))


def sucursales():
    """Fichas de las seis sucursales, tal como las usa el sitio."""
    cuerpo = re.search(r'const sucursales = \[(.*?)\n    \];', (ROOT / 'assets' / 'bios-core.js').read_text(encoding='utf-8'), re.S).group(1)
    return [{k: v or n for k, v, n in re.findall(r"(\w+): (?:'([^']*)'|(-?[\d.]+))", fila)} for fila in cuerpo.strip().splitlines()]


def constante(nombre):
    """Lee un valor de assets/bios-core.js para no repetirlo aquí."""
    return re.search(rf"\b{nombre}: '([^']+)'", (ROOT / 'assets' / 'bios-core.js').read_text(encoding='utf-8')).group(1)


def pares_core(nombre):
    cuerpo = re.search(rf'const {nombre} = {{(.*?)}};', (ROOT / 'assets' / 'bios-core.js').read_text(encoding='utf-8'), re.S).group(1)
    return {k.strip("'"): v for k, v in re.findall(r"('[^']+'|\w+): '([^']+)'", cuerpo)}


ETIQUETA = constante('etiqueta')
WA_URL = f"https://wa.me/{constante('telefono')}?text=" + quote(constante('borrador'), safe="!'()*")
BRANCH_NAMES = pares_core('SEDES')
ESTADOS = pares_core('ESTADOS')
HORARIOS = leer_js('bios-horarios.js', 'BIOS_HORARIOS')


def ascii_fold(text):
    return unicodedata.normalize('NFD', text).encode('ascii', 'ignore').decode()


def buscable(text):
    return re.sub(r'[^a-z0-9]+', ' ', ascii_fold(text).lower()).strip()


def leer_celda(sede, c):
    """Misma lectura que describir() en assets/bios-core.js."""
    horario = [f'{h} (por confirmar)' if d == 'Por confirmar' else f'{d} {h}' for d, h in c.get('h', [])]
    notas = list(c.get('n', []))
    if c['e'] == 'sin':
        notas.append('Pregunta el horario antes de acudir')
    if c['e'] == 'otra':
        notas.append(f"Pregunta en {' o '.join(BRANCH_NAMES[r] for r in c['r'])}; confirma allí antes de acudir")
    return BRANCH_NAMES[sede], c['e'], ESTADOS[c['e']], horario, notas


def disponibilidad(item):
    """Misma lectura que BIOS.disponibilidad() en assets/bios-core.js; tests/ comprueba que coincidan."""
    perfil = HORARIOS['perfiles'].get(item.get('hp'))
    return [leer_celda(sede, perfil[sede] if perfil
                       else {'e': 'conf', 'n': ['Confirma la disponibilidad antes de acudir']} if sede in item['branches']
                       else {'e': 'no'}) for sede in HORARIOS['sedes']]


# ---------------------------------------------------------------- HTML
e = lambda text: html.escape(str(text), quote=True)


def money(item):
    return f"${item['price']:,} MXN" if item['price'] is not None else 'Consultar precio'


def head(title, description, canonical, prefix, extra=''):
    return f'''<!DOCTYPE html>
<html lang="es" class="scroll-smooth">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{e(title)}</title>
    <meta name="description" content="{e(description)}">
    <link rel="canonical" href="{e(canonical)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Laboratorios BIOS">
    <meta property="og:locale" content="es_MX">
    <meta property="og:title" content="{e(title)}">
    <meta property="og:description" content="{e(description)}">
    <meta property="og:url" content="{e(canonical)}">
    <link rel="icon" href="{prefix}favicon.ico" sizes="any">
    <link rel="icon" type="image/png" sizes="32x32" href="{prefix}assets/favicon/favicon-32.png">
    <link rel="icon" type="image/png" sizes="192x192" href="{prefix}assets/favicon/favicon-192.png">
    <link rel="apple-touch-icon" href="{prefix}assets/favicon/apple-touch-icon.png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Outfit:wght@600;700;800;900&display=swap" rel="stylesheet">
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://unpkg.com/lucide@latest"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css">
    <link rel="stylesheet" href="{prefix}assets/multipage.css?v=0">
    <link rel="stylesheet" href="{prefix}assets/compact.css?v=0">
    <script>window.BIOS_BASE = '{prefix}';</script>
    <script src="{prefix}assets/bios-core.js?v=0" defer></script>
    <script src="{prefix}assets/bios-campana.js?v=0" defer></script>
    <script src="{prefix}assets/site.js?v=0" defer></script>
    <link rel="stylesheet" href="{prefix}assets/polish.css?v=0">
    <link rel="stylesheet" href="{prefix}assets/estudios.css?v=0">
{extra}</head>
<body>
    <div class="page-shell">
        <header class="site-header"></header>
'''


FOOT = '''    </div>
    <script>document.addEventListener('DOMContentLoaded', () => window.lucide && lucide.createIcons());</script>
</body>
</html>
'''


def nota_confirmar(item):
    if item.get('cont'):
        return 'Confirma con BIOS si este servicio sigue activo antes de acudir.'
    if item.get('ext') or item.get('alt'):
        return 'Confirma precio y disponibilidad con BIOS antes de acudir.'
    return ''


def meta_description(item):
    parts = [f"{item['n']} en Laboratorios BIOS",
             f"precio {money(item)}" if item['price'] is not None else 'consultar precio',
             'consultar entrega' if item['days'] is None else f"entrega en {item['dl'].lower()}"]
    text = ', '.join(parts) + '. ' + item['prep'].rstrip('.') + '. Consulta sucursales y horarios.'
    return text if len(text) <= 158 else text[:155].rsplit(' ', 1)[0] + '…'


def alias(item):
    return item['k'].split('; ')[:5] if item.get('k') else []


def json_ld(item, url):
    test = {'@type': 'MedicalTest', 'name': item['n'], 'alternateName': [item['c']] + alias(item),
            'description': item['prep'], 'url': url}
    service = {
        '@type': 'Service', 'name': item['n'], 'serviceType': item['catLabel'], 'url': url,
        'provider': {'@type': 'MedicalClinic', 'name': 'Laboratorios BIOS', 'url': SITE + '/',
                     'address': {'@type': 'PostalAddress', 'addressLocality': 'Cuautitlán Izcalli',
                                 'addressRegion': 'Estado de México', 'addressCountry': 'MX'}},
        'areaServed': ['Cuautitlán', 'Cuautitlán Izcalli', 'Tultepec', 'Tepojaco', 'Estado de México'],
    }
    if item['price'] is not None:
        service['offers'] = {'@type': 'Offer', 'price': item['price'], 'priceCurrency': 'MXN', 'url': url}
    crumbs = {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Inicio', 'item': SITE + '/'},
        {'@type': 'ListItem', 'position': 2, 'name': 'Estudios', 'item': SITE + '/estudios/'},
        {'@type': 'ListItem', 'position': 3, 'name': item['catLabel'], 'item': f"{SITE}/estudios/#{item['cs']}"},
        {'@type': 'ListItem', 'position': 4, 'name': item['n'], 'item': url},
    ]}
    data = {'@context': 'https://schema.org', '@graph': [test, service, crumbs]}
    return '    <script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace('</', '<\\/') + '</script>\n'


def bloque_incluye(item):
    if item.get('inc'):
        return '<section class="panel estudio-block"><h2>Qué incluye</h2><ul class="estudio-list">' + \
               ''.join(f'<li><i data-lucide="check" class="w-4 h-4"></i>{e(x)}</li>' for x in item['inc']) + '</ul></section>'
    if item.get('incq'):
        return f'<section class="panel estudio-block"><h2>Qué incluye</h2><p>{e(item["incq"])} con el equipo de BIOS.</p></section>'
    if item.get('mod'):
        return f'<section class="panel estudio-block"><h2>Modalidad</h2><p>{e(item["mod"])}</p></section>'
    return ''


def bloque_sedes(item, p):
    filas = ''
    for nombre, clave, estado, horario, notas in disponibilidad(item):
        detalle = ''.join(f'<span>{e(h)}</span>' for h in horario) + ''.join(f'<small>{e(n)}</small>' for n in notas)
        if clave == 'campana':
            detalle = f'<a href="{p}mujer/#calendario">Ver fechas de la campaña</a>' + detalle
        filas += f'<li class="sede-fila" data-estado="{clave}"><strong>{e(nombre)}</strong><em>{e(estado)}</em><div>{detalle}</div></li>'
    return filas


# Gotilab cambia según el tipo de estudio: (archivo, ancho, alto).
GOTILAB = {'Laboratorio clínico': ('tubos', 413, 678), 'Rayos X': ('radiografia', 393, 677)}
GOTILAB_GENERAL = ('telefono', 427, 683)


def gotilab(item, p):
    pose, ancho, alto = GOTILAB.get(item['catLabel'], GOTILAB_GENERAL)
    return f'<img src="{p}assets/img/gotilab-{pose}.webp" width="{ancho}" height="{alto}" alt="" loading="lazy" decoding="async">'


def study_page(item, related, catalogo):
    url = f"{SITE}/estudios/{item['s']}/"
    p = '../../'
    title = f"{item['n']} — precio y preparación | Laboratorios BIOS"
    nota = nota_confirmar(item)
    nota = f'<p class="estudio-note"><i data-lucide="info" class="w-4 h-4"></i> {e(nota)}</p>' if nota else ''
    if item.get('alt'):
        enlaces = ''.join(f'<li><a class="estudio-link" href="../{e(catalogo[c]["s"])}/">{e(catalogo[c]["n"])} · {e(money(catalogo[c]))}</a></li>' for c in item['alt'])
        nota += f'<section class="panel estudio-block"><h2>Versión vigente en el catálogo</h2><ul class="estudio-list">{enlaces}</ul></section>'
    campana = f'<p class="estudio-campana"><strong>Agenda en recepción con $100</strong><a class="estudio-link" href="{p}mujer/#calendario">Ver calendario de la campaña</a></p>' if item.get('campaign') else ''
    kw = ''
    if alias(item):
        kw = '<section class="panel estudio-block"><h2>También se busca como</h2><p class="estudio-tags">' + \
             ''.join(f'<span>{e(x)}</span>' for x in alias(item)) + '</p></section>'
    rel = ''.join(f'<li><a href="../{e(r["s"])}/"><span>{e(r["n"])}</span><b>{e(money(r))}</b></a></li>' for r in related)
    return head(title, meta_description(item), url, p, json_ld(item, url)) + f'''
        <main class="page-enter estudio-page">
            <nav class="estudio-crumbs" aria-label="Migas de pan">
                <a id="volver-busqueda" href="{p}servicios/" hidden>← Volver a tu búsqueda</a>
                <a href="{p}">Inicio</a><span>/</span><a href="../">Estudios</a><span>/</span><a href="../#{item['cs']}">{e(item['catLabel'])}</a>
            </nav>
            <div class="estudio-grid">
                <article class="dark-panel estudio-hero">
                    <span class="section-kicker !bg-white/10 !border-white/15 !text-cyan-100"><i data-lucide="{item['icon']}" class="w-4 h-4"></i> {e(item['catLabel'])}{' · Paquete' if item['t'] == 'Paquete' else ''}</span>
                    <h1 class="brand-type">{e(item['n'])}</h1>
                    <p class="estudio-code">Clave {e(item['c'])}</p>
                    <div class="estudio-facts">
                        <div><small>Precio</small><strong>{e(money(item))}</strong></div>
                        <div><small>Entrega de resultados</small><strong>{e(item['dl'])}</strong></div>
                    </div>
                    {campana}
                </article>
                <div class="estudio-side">
                    {nota}
                    {bloque_incluye(item)}
                    <section class="panel estudio-block">
                        <h2>Preparación</h2>
                        <p>{e(item['prep'])}</p>
                    </section>
                    <section class="panel estudio-block">
                        <h2>Sucursales y horarios</h2>
                        <ul class="sede-lista">{bloque_sedes(item, p)}</ul>
                        <a class="estudio-link" href="{p}sucursales/">Ver ubicación y teléfonos <i data-lucide="arrow-right" class="w-4 h-4"></i></a>
                    </section>
                    {kw}
                </div>
                <section class="acompana es-clara estudio-contacto"><div class="acompana-dentro">
                    <div class="acompana-goti">{gotilab(item, p)}</div>
                    <h2>¿Tienes dudas?</h2>
                    <div class="acompana-texto"><p>Abre WhatsApp y escribe al equipo de BIOS. Tú decides si envías el mensaje.</p></div>
                    <div class="acompana-accion"><a class="primary-button bios-contacto" target="_blank" rel="noopener" href="{e(WA_URL)}"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> <span>{ETIQUETA}</span></a></div>
                </div></section>
            </div>
            <section class="panel estudio-block estudio-related">
                <h2>Otros estudios de {e(item['catLabel'].lower())}</h2>
                <ul>{rel}</ul>
                <a class="estudio-link" href="../">Ver los {TOTAL} estudios <i data-lucide="arrow-right" class="w-4 h-4"></i></a>
            </section>
        </main>
        <script>
            // Regresa al catálogo con la misma búsqueda y filtros con los que llegó.
            try {{
                const origen = new URL(document.referrer);
                if (origen.origin === location.origin && /\\/servicios\\/$/.test(origen.pathname)) {{
                    const volver = document.getElementById('volver-busqueda');
                    volver.href = origen.href;
                    volver.hidden = false;
                }}
            }} catch (error) {{ /* sin página de origen */ }}
        </script>
''' + FOOT


def directory_page(items):
    p = '../'
    by_cat = {label: [i for i in items if i['catLabel'] == label] for label in SECTION_ORDER}
    nav = ''.join(f'<a class="chip" href="#{v[0]["cs"]}">{e(k)} <span class="chip-count">{len(v)}</span></a>' for k, v in by_cat.items() if v)
    sections = ''
    for label, group in by_cat.items():
        if not group:
            continue
        group = sorted(group, key=lambda i: ascii_fold(i['n']).lower())
        rows = ''.join(
            f'<li data-q="{e(buscable(" ".join([i["n"], i["c"], i.get("k", "")] + i.get("inc", []))))}"><a href="{e(i["s"])}/"><span>{e(i["n"])}<small>{e(i["c"])} · {e(i["dl"])}</small></span><b>{e(money(i))}</b></a></li>'
            for i in group)
        sections += f'<section class="panel estudio-block estudio-dir" id="{group[0]["cs"]}"><h2><i data-lucide="{group[0]["icon"]}" class="w-5 h-5"></i> {e(label)} <span>{len(group)}</span></h2><ul>{rows}</ul></section>\n'
    ld = {'@context': 'https://schema.org', '@type': 'ItemList', 'name': 'Estudios de Laboratorios BIOS',
          'numberOfItems': len(items),
          'itemListElement': [{'@type': 'ListItem', 'position': n + 1, 'url': f"{SITE}/estudios/{i['s']}/", 'name': i['n']} for n, i in enumerate(items)]}
    extra = '    <script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace('</', '<\\/') + '</script>\n'
    desc = f'Directorio completo de los {len(items)} estudios de Laboratorios BIOS: laboratorio clínico, rayos X, ultrasonido, tomografía, patología y estudios especiales con precio y preparación.'
    return head(f'Todos los estudios ({len(items)}) | Laboratorios BIOS', desc, f'{SITE}/estudios/', p, extra) + f'''
        <main class="page-enter estudio-page">
            <div class="dark-panel estudio-hero estudio-dir-hero">
                <span class="section-kicker !bg-white/10 !border-white/15 !text-cyan-100"><i data-lucide="microscope" class="w-4 h-4"></i> Directorio BIOS</span>
                <h1 class="brand-type">Todos nuestros estudios</h1>
                <p>{len(items)} estudios y paquetes con precio, tiempo de entrega y preparación. Toca cualquiera para ver sucursales, horarios y preparación.</p>
                <div class="estudio-actions">
                    <a class="primary-button" href="{p}servicios/"><i data-lucide="sliders-horizontal" class="w-5 h-5"></i> Filtrar por sucursal y precio</a>
                    <a class="primary-button bios-contacto" target="_blank" rel="noopener" href="{e(WA_URL)}"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> <span>{ETIQUETA}</span></a>
                </div>
                <img class="gotilab-directorio" src="{p}assets/img/gotilab-tubos.webp" width="413" height="678" alt="" decoding="async">
            </div>
            <div class="estudio-dir-tools">
                <input id="dir-search" class="field" type="search" placeholder="Filtrar la lista: tiroides, orina, tórax..." aria-label="Filtrar estudios">
                <nav class="flex flex-wrap gap-2">{nav}</nav>
            </div>
            {sections}
            <p id="dir-empty" class="hidden panel estudio-block text-center">No hay estudios con ese nombre. Prueba el <a class="estudio-link" href="{p}servicios/">buscador inteligente</a>.</p>
        </main>
    <script>
        (() => {{
            const input = document.getElementById('dir-search');
            const fold = t => t.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ');
            input.addEventListener('input', () => {{
                const words = fold(input.value).split(/\\s+/).filter(Boolean);
                let shown = 0;
                document.querySelectorAll('.estudio-dir').forEach(section => {{
                    let count = 0;
                    section.querySelectorAll('li').forEach(li => {{
                        const ok = words.every(w => li.dataset.q.includes(w));
                        li.hidden = !ok;
                        if (ok) count++;
                    }});
                    section.hidden = count === 0;
                    shown += count;
                }});
                document.getElementById('dir-empty').classList.toggle('hidden', shown > 0);
            }});
        }})();
    </script>
''' + FOOT


STATIC_PAGES = ['', 'servicios/', 'estudios/', 'sucursales/', 'mujer/', 'conocenos/', 'empresas/', 'medicos/',
                'facturacion/', 'unete/', 'promociones/', 'aviso-privacidad/', 'terminos-uso/']


def sin_version(texto):
    return re.sub(r'\?v=[0-9a-f]+', '?v=', texto)


def huella(ruta):
    return hashlib.sha256(ruta.read_bytes()).hexdigest()[:10]


def sellar(texto):
    """Pone en cada asset propio la huella de su contenido, para no servir datos viejos en caché."""
    def cambia(m):
        ruta = ROOT / 'assets' / m.group(1)
        return f'assets/{m.group(1)}?v={huella(ruta)}' if ruta.exists() else m.group(0)
    return re.sub(r'assets/([\w.-]+\.(?:js|css))\?v=[0-9a-f]+', cambia, texto)


def main():
    global TOTAL
    import paginas_sede  # usa head(), FOOT y la lectura de horarios de este archivo
    items = leer_js('estudios-data.js', 'BIOS_ESTUDIOS')
    apartados = leer_js('estudios-data.js', 'BIOS_ESTUDIOS_CONFLICTO')
    catalogo = {i['c']: i for i in items}
    TOTAL = len(items)

    # site.js carga el catálogo bajo demanda: se sella primero porque su propia huella depende de ello.
    sitio = ROOT / 'assets' / 'site.js'
    sitio.write_text(sellar(sitio.read_text(encoding='utf-8')), encoding='utf-8')

    mapa = ROOT / 'sitemap.xml'
    fechas = dict(re.findall(r'<loc>(.*?)</loc><lastmod>(.*?)</lastmod>', mapa.read_text(encoding='utf-8'))) if mapa.exists() else {}
    hoy = date.today().isoformat()
    urls = []

    def publicar(ruta, texto, url=None):
        texto = sellar(texto)
        previo = ruta.read_text(encoding='utf-8') if ruta.exists() else ''
        if previo != texto:
            ruta.parent.mkdir(parents=True, exist_ok=True)
            ruta.write_text(texto, encoding='utf-8')
        if url:
            igual = sin_version(previo) == sin_version(texto)
            urls.append((url, fechas.get(url, hoy) if igual else hoy))

    salida = ROOT / 'estudios'
    vigentes = {i['s'] for i in items + apartados}
    for hijo in salida.iterdir():
        if hijo.is_dir() and hijo.name not in vigentes:
            shutil.rmtree(hijo)
    publicar(salida / 'index.html', directory_page(items), f'{SITE}/estudios/')
    for item in items + apartados:
        same = [i for i in items if i['catLabel'] == item['catLabel'] and i is not item]
        same.sort(key=lambda i: (not i.get('top'), not i.get('alta'), abs((i['price'] or 0) - (item['price'] or 0))))
        # Una versión en conflicto conserva su URL, pero no muestra un precio en duda ni entra al sitemap.
        vista = {**item, 'price': None} if item.get('alt') else item
        publicar(salida / item['s'] / 'index.html', study_page(vista, same[:8], catalogo),
                 None if item.get('alt') else f"{SITE}/estudios/{item['s']}/")

    for pagina in [ROOT / 'index.html'] + sorted(ROOT.glob('*/index.html')):
        if pagina.parent.name not in ('estudios', 'bios-portal'):
            texto = pagina.read_text(encoding='utf-8')
            publicar(pagina, paginas_sede.franjas(texto) if pagina.parent == ROOT else texto)

    for sede in paginas_sede.FICHAS:
        publicar(ROOT / 'sucursales' / sede / 'index.html', paginas_sede.ficha(sede), f'{SITE}/sucursales/{sede}/')

    lineas = [f'  <url><loc>{SITE}/{p}</loc></url>' for p in STATIC_PAGES if p != 'estudios/']
    lineas += [f'  <url><loc>{e(u)}</loc><lastmod>{f}</lastmod></url>' for u, f in urls]
    mapa.write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                    + '\n'.join(lineas) + '\n</urlset>\n', encoding='utf-8')
    (ROOT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n', encoding='utf-8')
    print(f'{len(items)} estudios publicados · {len(apartados)} en conflicto con página propia')


TOTAL = 0
if __name__ == '__main__':
    main()
