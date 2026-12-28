"""Fichas de sucursal con página propia y franja del inicio. Las publica scripts/build_estudios.py.

Los textos de la campaña viven en assets/bios-local.js, los horarios en assets/bios-horarios.js y
las direcciones en assets/bios-core.js. Aquí solo está la estructura.
"""
import json
import re

from build_estudios import BRANCH_NAMES, ETIQUETA, FOOT, HORARIOS, ROOT, SITE, WA_URL, e, head, leer_celda, sucursales

SEDES = {s['slug']: s for s in sucursales()}
ESCALERAS = 'Segunda planta: es necesario subir escaleras'
CONFIRMA = 'Confirma la disponibilidad antes de acudir'

FICHAS = {
    'haciendas': {
        'titulo': 'Laboratorios BIOS Haciendas | Estudios, horarios y cómo llegar',
        'descripcion': 'Revisa qué estudios hacemos en BIOS Haciendas, cuánto cuestan, en qué horario y cómo llegar. Cuautitlán Izcalli, Estado de México.',
        'antes': 'Conoce nuestra sucursal renovada',
        'h1': 'Así te recibimos en BIOS <em>Haciendas.</em>',
        'intro': '¿Ya tienes tu orden? Busca el estudio que te pidieron y te decimos si lo hacemos aquí, cuánto cuesta, en qué horario y cómo prepararte.',
    },
    'tultepec': {
        'titulo': 'Laboratorios BIOS Tultepec | Ultrasonido, horarios y cómo llegar',
        'descripcion': 'Consulta el horario de ultrasonido y de cada estudio en BIOS Tultepec, el precio y cómo llegar a Plaza Tauro.',
        'antes': 'BIOS Tultepec',
        'h1': '¿Buscas un ultrasonido en <em>Tultepec?</em>',
        'intro': 'Busca el ultrasonido que viene en tu orden y te decimos si lo hacemos aquí, cuánto cuesta, en qué horario y cómo prepararte.',
    },
}


def servicios(key):
    """Una fila por servicio de la sucursal: (id, nombre, estado, etiqueta, horario, notas)."""
    return [(id_, s['n'], *leer_celda(key, s['s'][key])[1:]) for id_, s in HORARIOS['servicios'].items()]


def lista(partes, y='y'):
    if len(partes) < 2:
        return ''.join(partes)
    coma = ',' if len(partes) > 2 and f' {y} ' in partes[-1] else ''  # «…, y cultivos y Papanicolaou»
    return f"{', '.join(partes[:-1])}{coma} {y} {partes[-1]}"


def minuscula(texto):
    return texto[0].lower() + texto[1:]


def horario_de(key, id_):
    return next(' · '.join(h) for i, _, _, _, h, _ in servicios(key) if i == id_)


def con_escaleras(key):
    return [n for _, n, _, _, _, notas in servicios(key) if ESCALERAS in notas]


def wa(texto=ETIQUETA, clase='primary-button bios-contacto'):
    """bios-sede.js cambia el borrador por el de la sucursal que se está consultando."""
    return f'<a class="{clase}" data-contacto target="_blank" rel="noopener" href="{e(WA_URL)}"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> <span>{texto}</span></a>'


def llegar(s, texto=None, clase='primary-button'):
    return f'<a class="{clase}" data-llegar="{s["key"]}" target="_blank" rel="noopener" href="{s["maps"]}"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> <span>{texto or "Cómo llegar a " + s["corto"]}</span></a>'


def tel(s):
    return f'<a href="tel:+52{s["phone"].replace("-", "")}">{s["phone"]}</a>'


def json_ld(s, url):
    clinica = {'@type': 'MedicalClinic', '@id': url + '#sucursal', 'name': f"Laboratorios BIOS {s['corto']}", 'url': url,
               'telephone': '+52-' + s['phone'], 'hasMap': s['maps'],
               'address': {'@type': 'PostalAddress', 'streetAddress': s['address'], 'addressLocality': s['municipio'], 'addressRegion': 'Estado de México', 'addressCountry': 'MX'},
               'geo': {'@type': 'GeoCoordinates', 'latitude': float(s['lat']), 'longitude': float(s['lng'])},
               'parentOrganization': {'@type': 'MedicalOrganization', 'name': 'Laboratorios BIOS', 'url': SITE + '/'}}
    migas = {'@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Inicio', 'item': SITE + '/'},
        {'@type': 'ListItem', 'position': 2, 'name': 'Sucursales', 'item': SITE + '/sucursales/'},
        {'@type': 'ListItem', 'position': 3, 'name': s['corto'], 'item': url}]}
    return '    <script type="application/ld+json">' + json.dumps({'@context': 'https://schema.org', '@graph': [clinica, migas]}, ensure_ascii=False) + '</script>\n'


def buscador(s):
    opciones = ''.join(f'<option value="{x["key"]}"{" selected" if x is s else ""}>{x["name"]}</option>' for x in SEDES.values())
    return f'''<div class="sede-buscador" id="estudio">
                    <h2>¿Me puedo hacer este estudio en <span data-sede-corto>{s['corto']}</span>?</h2>
                    <form id="sede-form" role="search" autocomplete="off">
                        <div class="sede-campo">
                            <label for="sede-q">Nombre o clave del estudio</label>
                            <input id="sede-q" type="search" role="combobox" aria-expanded="false" aria-controls="sede-opciones" aria-autocomplete="list" aria-describedby="sede-ayuda" placeholder="Biometría hemática" enterkeyhint="search">
                        </div>
                        <button type="submit" class="primary-button">Consultar</button>
                        <p id="sede-filtro" class="sede-filtro" hidden>Buscando solo en rayos X. <button type="button">Buscar en todos los estudios</button></p>
                        <p id="sede-ayuda" class="sede-ayuda" role="status">Escríbelo como aparece en tu orden.</p>
                        <ul id="sede-opciones" role="listbox" aria-label="Estudios que coinciden" hidden></ul>
                        <div class="sede-campo sede-campo-sede">
                            <label for="sede-select">Sucursal</label>
                            <select id="sede-select">{opciones}</select>
                        </div>
                    </form>
                    <div id="sede-respuesta" class="sede-respuesta" tabindex="-1" aria-live="polite" hidden></div>
                    <div id="sede-duda" class="sede-duda">
                        <p>¿Tienes duda con tu orden? Te ayudamos a revisarla.</p>
                        {wa()}
                    </div>
                </div>'''


def seccion_llegar(s):
    return f'''<section class="sede-seccion sede-llegar" id="como-llegar">
                <div class="sede-llegar-texto">
                    <h2 data-foto-titulo="Así se ve la entrada">Cómo llegar a {s['corto']}</h2>
                    <p data-foto-texto hidden>¿Es tu primera visita? Así se ve la entrada.</p>
                    <address>{e(s['address'])}<br>{e(s['municipio'])}, Estado de México</address>
                    <p>Teléfono de la sucursal: {tel(s)}</p>
                    {llegar(s)}
                </div>
                <div class="sede-foto" data-foto="fachada" hidden></div>
                <div class="sede-video" data-recorrido hidden></div>
                <div class="sede-mapa" id="sede-mapa" data-lat="{s['lat']}" data-lng="{s['lng']}" hidden></div>
            </section>'''


def seccion_rx(s):
    rx = next(x for x in servicios(s['key']) if x[0] == 'rx')
    return f'''<section class="sede-seccion sede-rx" id="rayos-x">
                <div class="sede-rx-texto">
                    <h2>Conoce el área de rayos X</h2>
                    <p>Renovamos el área de rayos X en {s['corto']}. Si ya sabes qué radiografía te pidieron, te ayudamos a confirmar si la hacemos aquí y en qué horario.</p>
                    <p class="sede-rx-nota">Horario publicado para rayos X: {e(lista(rx[4]))}. {CONFIRMA.replace('acudir', 'venir')}.</p>
                    <a class="primary-button" href="#estudio" data-buscar-rx>Consultar mi radiografía</a>
                </div>
                <div class="sede-foto" data-foto="rayosx" hidden></div>
            </section>'''


def seccion_antes(s):
    key = s['key']
    todos = servicios(key)
    aqui = [x for x in todos if x[2] in ('si', 'cita', 'conf') and x[0] != 'toma']
    if key == 'Tultepec':
        aqui.sort(key=lambda x: x[0] != 'usg')
    preguntar = [x for x in todos if x[2] == 'sin']
    otra = [x for x in todos if x[2] in ('no', 'otra', 'fuera')]
    filas = ''
    for _, nombre, estado, etiqueta, horario, notas in aqui:
        breves = []
        if estado == 'cita':
            breves.append('Con cita')
        if CONFIRMA in notas or estado == 'conf':
            breves.append('Confírmalo antes de venir')
        if ESCALERAS in notas:
            breves.append('En la segunda planta, con escaleras')
        horas = '<br>'.join(e(h) for h in horario) or 'Pregunta por el horario al hacer tu cita'
        filas += f'<div><dt>{e(nombre)}</dt><dd><strong>{horas}</strong>{"<span>" + e(". ".join(breves)) + ".</span>" if breves else ""}</dd></div>'
    escaleras = [minuscula(n) for n in con_escaleras(key)]
    escalera = f'''<div class="sede-aviso">
                        <h3>Hay estudios que requieren subir escaleras</h3>
                        <p>Se hacen en la segunda planta: {e(lista(escaleras))}. Si subir escaleras se te dificulta, escríbenos antes de venir y revisamos contigo dónde te conviene más.</p>
                    </div>''' if escaleras else ''
    pregunta = f'<p>Pregúntanos el horario antes de venir para: {e(lista([minuscula(x[1]) for x in preguntar]))}.</p>' if preguntar else ''
    return f'''<section class="sede-seccion sede-antes" id="antes-de-venir">
                <div class="sede-antes-texto">
                    <h2>Antes de venir</h2>
                    <p>Que la sucursal esté abierta no significa que tu estudio se haga a esa hora. Revisa el horario del tuyo.</p>
                    <dl class="sede-horas">
                        <div><dt>Horario de la sucursal</dt><dd><span>Te lo confirman por teléfono en el {tel(s)}.</span></dd></div>
                        <div><dt>Toma de muestras de laboratorio</dt><dd><strong>{e(horario_de(key, 'toma'))}</strong></dd></div>
                    </dl>
                    {escalera}
                </div>
                <div class="sede-antes-lista" id="horarios">
                    <h3>Horario de cada estudio</h3>
                    <dl class="sede-horas">{filas}</dl>
                    {pregunta}
                    <details class="sede-otras">
                        <summary>Estudios que no hacemos en {s['corto']}</summary>
                        <p>{e(lista([x[1] if n == 0 else minuscula(x[1]) for n, x in enumerate(otra)]))}. Búscalos arriba y te decimos en qué sucursal sí.</p>
                    </details>
                </div>
            </section>'''


def ficha(slug):
    s, f = SEDES[slug], FICHAS[slug]
    url = f'{SITE}/sucursales/{slug}/'
    p = '../../'
    # En Tultepec el motivo principal de visita es el ultrasonido: su horario va primero.
    usg = ''
    if slug == 'tultepec':
        esp = next(x for x in servicios(s['key']) if x[0] == 'usg-esp')
        usg = f'''<dl class="sede-horas sede-usg">
                        <div><dt>Ultrasonido convencional</dt><dd><strong>{e(horario_de(s['key'], 'usg'))}</strong></dd></div>
                        <div><dt>Ultrasonido especializado</dt><dd><span>{e(esp[5][0].replace('acudir', 'ir'))}.</span></dd></div>
                    </dl>'''
    extra = json_ld(s, url) + f'''    <link rel="stylesheet" href="{p}assets/sedes.css?v=0">
    <script>window.BIOS_SEDE = '{s['key']}';</script>
    <script src="{p}assets/bios-horarios.js?v=0" defer></script>
    <script src="{p}assets/bios-local.js?v=0" defer></script>
    <script src="{p}assets/bios-sede.js?v=0" defer></script>
'''
    return head(f['titulo'], f['descripcion'], url, p, extra) + f'''
        <main class="page-enter sede-page" data-sede="{s['key']}">
            <nav class="estudio-crumbs" aria-label="Migas de pan">
                <a href="{p}">Inicio</a><span>/</span><a href="{p}sucursales/">Sucursales</a><span>/</span><span aria-current="page">{s['corto']}</span>
            </nav>
            <p id="sede-aviso-otra" class="sede-otra-elegida" hidden></p>
            <section class="sede-hero">
                <div class="sede-hero-texto">
                    <p class="sede-antes-titulo">{f['antes']}</p>
                    <h1>{f['h1']}</h1>
                    <p class="sede-intro">{f['intro']}</p>
                    {usg}
                    <div class="sede-foto" data-foto="recepcion" hidden></div>
                    <div class="sede-direccion">
                        <address>{e(s['address'])}, {e(s['municipio'])}</address>
                        <p>{llegar(s, 'Cómo llegar', 'sede-enlace')} {tel(s).replace('<a ', '<a class="sede-enlace" ').replace('>' + s['phone'], '><i class="fa-solid fa-phone" aria-hidden="true"></i> ' + s['phone'])}</p>
                    </div>
                </div>
                {buscador(s)}
            </section>
            {seccion_llegar(s)}
            {seccion_rx(s) if slug == 'haciendas' else ''}
            {seccion_antes(s)}
            <section class="sede-seccion sede-mes" id="este-mes" hidden></section>
            <section class="sede-seccion sede-contacto acompana" id="contacto"><div class="acompana-dentro">
                <div class="sede-foto" data-foto="equipo" hidden></div>
                <div class="acompana-goti"><img src="{p}assets/img/gotilab-telefono.webp" width="427" height="683" alt="" loading="lazy" decoding="async"></div>
                <h2>¿Te quedó una duda?</h2>
                <div class="acompana-texto">
                    <p>Escríbele al equipo de BIOS o llama a la sucursal. Abrimos WhatsApp con un mensaje listo y tú decides si lo envías.</p>
                    <p class="sede-resultados" data-resultados hidden></p>
                </div>
                <div class="acompana-accion">
                    {wa()}
                    <a class="secondary-button" href="tel:+52{s['phone'].replace('-', '')}"><i class="fa-solid fa-phone" aria-hidden="true"></i> Llamar al {s['phone']}</a>
                </div></div>
            </section>
        </main>
''' + FOOT


# ---------------------------------------------------------------- franja del inicio
def general():
    """Textos de la versión general, leídos de assets/bios-local.js."""
    cuerpo = re.search(r'general: \{(.*?)\n        \}', (ROOT / 'assets' / 'bios-local.js').read_text(encoding='utf-8'), re.S).group(1)
    return dict(re.findall(r"(\w+): '([^']*)'", cuerpo))


GOTILAB = '<div class="franja-local-gotilab" data-local="gotilab"><img src="assets/img/gotilab-recibe.webp" width="482" height="656" alt="" loading="lazy" decoding="async"></div>'


def aviso(g, h):
    """Ventana de Haciendas. Termina el mismo día que la franja (LOCAL.hasta)."""
    return f'''
    <dialog class="aviso" data-aviso="haciendas" aria-labelledby="aviso-haciendas-titulo">
        <div class="aviso-dentro">
            <div class="aviso-imagen"><img src="assets/img/gotilab-ubicacion.webp" width="430" height="680" alt="Gotilab, la mascota de BIOS, señalando un punto de mapa" decoding="async"></div>
            <div class="aviso-texto">
                <p class="aviso-antes">{g['antes']}</p>
                <h2 id="aviso-haciendas-titulo" tabindex="-1" autofocus>{g['titulo']}</h2>
                <p>¿Ya tienes tu orden? Busca el estudio que te pidieron y te decimos si lo hacemos aquí, cuánto cuesta y a qué hora puedes venir.</p>
                <ul class="aviso-datos">
                    <li><i class="fa-solid fa-location-dot" aria-hidden="true"></i> <span>{e(h['address'].split(', C.P.')[0])}</span></li>
                    <li><i class="fa-solid fa-clock" aria-hidden="true"></i> <span>Toma de muestras: <b>{e(horario_de('Haciendas', 'toma'))}</b></span></li>
                </ul>
                <div class="aviso-acciones">
                    <a class="aviso-boton" href="sucursales/haciendas/?origen=inicio#estudio">Buscar mi estudio</a>
                    <a class="aviso-boton aviso-boton-claro" data-llegar="Haciendas" target="_blank" rel="noopener" href="{h['maps']}"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> <span>Cómo llegar</span></a>
                </div>
            </div>
        </div>
        <button type="button" class="aviso-cerrar" data-cerrar aria-label="Cerrar aviso"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    </dialog>
    '''


def franjas(pagina):
    """Escribe la franja entre las marcas «franja-local» de index.html, con los datos vigentes."""
    g, h, t = general(), SEDES['haciendas'], SEDES['tultepec']
    escaleras = [minuscula(n) for n in con_escaleras('Haciendas')]
    preguntas = [
        ('¿Dónde está?', h['address'].split(', C.P.')[0], '#como-llegar'),
        ('¿A qué hora toman muestras?', horario_de('Haciendas', 'toma'), '#antes-de-venir'),
        ('¿Hay que subir escaleras?', f'Para {lista(escaleras[:2])}, sí.', '#antes-de-venir'),
        ('¿Hacen aquí mi radiografía?', 'Dinos cuál te pidieron y lo confirmamos contigo.', '#rayos-x'),
    ]
    filas = ''.join(f'<li><a href="sucursales/haciendas/?origen=inicio{ancla}"><strong>{q}</strong><span>{e(r)}</span></a></li>' for q, r, ancla in preguntas)
    esp = next(x for x in servicios('Tultepec') if x[0] == 'usg-esp')
    html = f'''
        <section class="franja-local" id="franja-local" aria-labelledby="franja-titulo" data-franja="Haciendas">
            <div class="franja-local-dentro">
                <div class="franja-local-panel"><div class="franja-local-texto">
                    <p class="franja-local-antes" data-local="antes">{g['antes']}</p>
                    <h2 id="franja-titulo" data-local="titulo">{g['titulo']}</h2>
                    <p class="franja-local-cuerpo" data-local="texto">{g['texto']}</p>
                    <div class="franja-local-acciones">
                        <a class="franja-local-boton" data-local="accion" href="sucursales/haciendas/?origen=inicio#{g['ir']}">{g['accion']}</a>
                        <a class="franja-local-enlace" data-llegar="Haciendas" target="_blank" rel="noopener" href="{h['maps']}">Cómo llegar</a>
                    </div>
                </div>
                {GOTILAB}</div>
                <ul class="franja-local-lista" data-local="lista">{filas}</ul>
            </div>
        </section>
        <section class="franja-local" aria-labelledby="franja-titulo-tultepec" data-franja="Tultepec" hidden>
            <div class="franja-local-dentro">
                <div class="franja-local-panel"><div class="franja-local-texto">
                    <p class="franja-local-antes">BIOS Tultepec</p>
                    <h2 id="franja-titulo-tultepec">¿Buscas un ultrasonido en Tultepec?</h2>
                    <p class="franja-local-cuerpo">Antes de salir de casa, revisa si hacemos aquí el que viene en tu orden, cuánto cuesta y a qué hora puedes venir.</p>
                    <div class="franja-local-acciones">
                        <a class="franja-local-boton" href="sucursales/tultepec/?origen=inicio#estudio">Ver estudios en Tultepec</a>
                        <a class="franja-local-enlace" data-llegar="Tultepec" target="_blank" rel="noopener" href="{t['maps']}">Cómo llegar</a>
                    </div>
                </div>
                {GOTILAB}</div>
                <ul class="franja-local-lista">
                    <li><a href="sucursales/tultepec/?origen=inicio#antes-de-venir"><strong>Ultrasonido convencional</strong><span>{e(horario_de('Tultepec', 'usg'))}</span></a></li>
                    <li><a href="sucursales/tultepec/?origen=inicio#antes-de-venir"><strong>Ultrasonido especializado</strong><span>{e(esp[5][0].split(';')[0])}.</span></a></li>
                    <li><a href="sucursales/tultepec/?origen=inicio#antes-de-venir"><strong>¿A qué hora toman muestras?</strong><span>{e(horario_de('Tultepec', 'toma'))}</span></a></li>
                </ul>
            </div>
        </section>
        '''
    pagina = re.sub(r'(<!-- aviso-haciendas -->).*?(<!-- /aviso-haciendas -->)', lambda m: m.group(1) + aviso(g, h) + m.group(2), pagina, flags=re.S)
    return re.sub(r'(<!-- franja-local -->).*?(<!-- /franja-local -->)', lambda m: m.group(1) + html + m.group(2), pagina, flags=re.S)
