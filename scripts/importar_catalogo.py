#!/usr/bin/env python3
"""Importa el catálogo y los horarios de BIOS a los datos públicos del sitio.

  python3 scripts/importar_catalogo.py                 vista previa (no escribe el sitio)
  python3 scripts/importar_catalogo.py --aplicar       escribe los datos y regenera las páginas

Los insumos son privados y viven fuera de Git: ./insumos-privados o la ruta de --insumos /
BIOS_INSUMOS. Acepta el kit (catalogo_bios.json + horarios_bios.json), el Excel original
(.xlsx con las hojas «Estudios» y «Resumen por sucursal») o ambos, y en ese caso los compara.

Salidas públicas:  assets/estudios-data.js  y  assets/bios-horarios.js
Reporte interno:   ./reportes-privados/importacion.json (o --reporte)
"""
import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import unicodedata
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mapeo_servicios as M  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATOS = ROOT / 'assets' / 'estudios-data.js'
HORARIOS = ROOT / 'assets' / 'bios-horarios.js'

CONFIRMA_PREP = 'Confirma la preparación con el equipo de BIOS'
CONFIRMA_INCLUYE = 'Consulta qué incluye'
CONFIRMA_DISP = 'Confirma la disponibilidad antes de acudir'
ESCALERAS = 'Segunda planta: es necesario subir escaleras'
CONSULTAR = 'Consultar precio'

TIPOS = {'Estudio': 621, 'Paquete': 53, 'Extra': 7}
SECCIONES = {'Laboratorio': 480, 'Rayos X': 73, 'Tomografía': 55, 'Especiales': 20, 'USG': 20,
             'USG Especial': 19, 'Extra': 8, 'Dipatsi': 4, 'Mixto': 2}

# Sección de origen → etiqueta visible, icono y ancla del directorio.
SECCION_VISIBLE = {
    'Laboratorio': ('Laboratorio clínico', 'test-tube-diagonal', 'laboratorio-clinico'),
    'Rayos X': ('Rayos X', 'scan-line', 'rayos-x'),
    'USG': ('Ultrasonido', 'radar', 'ultrasonido'),
    'USG Especial': ('Ultrasonido especializado', 'radar', 'ultrasonido-especializado'),
    'Tomografía': ('Tomografía', 'scan', 'tomografia'),
    'Especiales': ('Estudios especiales', 'sparkles', 'estudios-especiales'),
    'Mixto': ('Paquetes mixtos', 'layers', 'paquetes-mixtos'),
    'Dipatsi': ('Patología', 'microscope', 'patologia'),
    'Extra': ('Servicios adicionales', 'stethoscope', 'servicios-adicionales'),
}

# Preparaciones que no se publican sin validación: medicamentos, dosis y procedimientos.
RX_REVISION = re.compile(r'antibi|antimic|anti[cg]u?[ao][gu]ul|anticuag|medicament|f[aá]rmac|laxan|enema|dosis|'
                         r'tratamient|suspend|insulina|aspirina|sal de uvas|nulytely', re.I)
# Textos ambiguos o que no son una preparación.
PREP_AMBIGUA = {'ENDOS', 'ENDOS-AG', 'REM-LAM', 'FISTUL', 'TRAIN'}

# Contenido de paquete con ruido de captura en el origen: se presenta depurado.
INCLUYE_PRESENTACION = {
    'PCHM2': ['Biometría Hemática', 'Química Sanguínea de 6', 'VDRL', 'Examen General de Orina', 'Grupo y Factor Rh',
              'Coproparasitoscópico (1 muestra)', 'Cuestionario de antecedentes familiares y personales'],
}

# Ortografía de presentación. El nombre de origen se conserva aparte cuando cambia.
ORTOGRAFIA = {
    'biometria': 'biometría', 'hematica': 'hemática', 'quimica': 'química', 'sanguinea': 'sanguínea', 'riñon': 'riñón',
    'proyeccion': 'proyección', 'posicion': 'posición', 'ginecologica': 'ginecológica', 'osea': 'ósea', 'oseo': 'óseo',
    'femur': 'fémur', 'pelvica': 'pélvica', 'pelvico': 'pélvico', 'pelvicos': 'pélvicos', 'medicion': 'medición',
    'higado': 'hígado', 'dinamica': 'dinámica', 'glandulas': 'glándulas', 'pancreas': 'páncreas', 'orbita': 'órbita',
    'oido': 'oído', 'pulmon': 'pulmón', 'antigeno': 'antígeno', 'interpretacion': 'interpretación',
    'impresion': 'impresión', 'remision': 'remisión', 'depuracion': 'depuración', 'secrecion': 'secreción',
    'captacion': 'captación', 'fijacion': 'fijación', 'especifico': 'específico', 'especifica': 'específica',
    'medico': 'médico', 'renopelvico': 'renopélvico', 'transito': 'tránsito', 'prostatico': 'prostático',
    'prostatica': 'prostática', 'cardiologica': 'cardiológica', 'urografia': 'urografía', 'fistulografia': 'fistulografía',
    'sialografia': 'sialografía', 'urotomografia': 'urotomografía', 'artrografia': 'artrografía',
    'electromiografia': 'electromiografía', 'expectoracion': 'expectoración', 'coproparasitoscopico': 'coproparasitoscópico',
    'citoquimico': 'citoquímico', 'busqueda': 'búsqueda', 'deteccion': 'detección', 'papanicolau': 'papanicolaou',
    'acido': 'ácido', 'urico': 'úrico', 'folico': 'fólico', 'proteina': 'proteína', 'proteinas': 'proteínas',
    'serico': 'sérico', 'lipidos': 'lípidos', 'trigliceridos': 'triglicéridos', 'recoleccion': 'recolección',
    'miccion': 'micción', 'órden': 'orden', 'liquidos': 'líquidos', 'restriccion': 'restricción',
    'minimo': 'mínimo', 'refrigeracion': 'refrigeración', 'higienico': 'higiénico', 'transmision': 'transmisión',
    'hepaticas': 'hepáticas', 'hepatico': 'hepático', 'hipertension': 'hipertensión', 'androgenos': 'andrógenos',
    'pancreatico': 'pancreático', 'reumatico': 'reumático', 'toxemico': 'toxémico', 'diabetico': 'diabético',
    'fraccion': 'fracción', 'acida': 'ácida', 'ttotal': 'total',
    'vanilmandelico': 'vanilmandélico', 'ciclico': 'cíclico', 'lupico': 'lúpico', 'barbituricos': 'barbitúricos',
    'fibrinogeno': 'fibrinógeno', 'basico': 'básico', 'plasmaticas': 'plasmáticas', 'plasmatica': 'plasmática',
    'plasmatico': 'plasmático', 'cinetica': 'cinética', 'hemolitico': 'hemolítico', 'otico': 'ótico',
    'lactica': 'láctica', 'sericos': 'séricos', 'coagulacion': 'coagulación', 'osmotica': 'osmótica',
    'adrenocorticotrofica': 'adrenocorticotrófica', 'antidiuretica': 'antidiurética', 'aterogenico': 'aterogénico', 'inmunofijacion': 'inmunofijación',
    'inmunotipificacion': 'inmunotipificación', 'cronica': 'crónica', 'fisico': 'físico', 'presion': 'presión',
    'nitrogeno': 'nitrógeno', 'natriuretico': 'natriurético', 'piruvica': 'pirúvica', 'piruvico': 'pirúvico',
    'oxalacetica': 'oxalacética', 'oxalacetico': 'oxalacético', 'oxalecetica': 'oxalacética', 'relacion': 'relación',
    'cuantificacion': 'cuantificación', 'tecnica': 'técnica', 'metastasica': 'metastásica', 'subpoblacion': 'subpoblación',
    'metabolico': 'metabólico', 'glutamico': 'glutámico', 'biofisico': 'biofísico', 'esplenico': 'esplénico',
    'liposuccion': 'liposucción', 'sedimentacion': 'sedimentación',
    'genotipificacion': 'genotipificación', 'citologia': 'citología',
    'calculo': 'cálculo', 'determinacion': 'determinación', 'cocaina': 'cocaína', 'sanguineo': 'sanguíneo',
}

avisos = []


def limpio(texto):
    return re.sub(r'\s+', ' ', str(texto or '')).strip()


def plano(texto):
    return unicodedata.normalize('NFD', str(texto)).encode('ascii', 'ignore').decode().lower()


def compacto(texto):
    return re.sub(r'[^a-z0-9]', '', plano(texto))


def slugify(texto):
    return re.sub(r'[^a-z0-9]+', '-', plano(texto)).strip('-')[:70].strip('-')


def ortografia(texto):
    def cambia(m):
        w = m.group(0)
        r = ORTOGRAFIA.get(w.lower())
        if not r:
            return w
        return r.upper() if w.isupper() and len(w) > 1 else r[0].upper() + r[1:] if w[0].isupper() else r
    return re.sub(r'[^\W\d_]+', cambia, texto)


# ------------------------------------------------------------------ lectura
def leer_kit(carpeta):
    cat = json.loads((carpeta / 'catalogo_bios.json').read_text(encoding='utf-8-sig'))['catalogo']
    hor = json.loads((carpeta / 'horarios_bios.json').read_text(encoding='utf-8-sig'))
    return cat, hor


def leer_excel(ruta):
    import openpyxl  # solo hace falta para el Excel
    libro = openpyxl.load_workbook(ruta, read_only=True, data_only=True)
    filas = list(libro['Estudios'].iter_rows(values_only=True))
    cab = [limpio(x) for x in filas[0]]
    campo = {'tipo': 'Tipo', 'seccion': 'Sección', 'clave': 'Clave o componentes', 'nombre': 'Nombre',
             'incluye_o_modalidad': 'Paquete Estudios incluidos', 'clave_micro': 'Clave Micro',
             'entrega_original': 'Entrega (días)', 'descripcion': 'Descripción', 'precio_original': 'Precio',
             'preparacion_original': 'Preparación para el paciente', 'sucursal_original': 'Sucursal',
             'horarios_original': 'Horarios'}
    col = {k: cab.index(v) for k, v in campo.items()}
    cat = []
    for n, f in enumerate(filas[1:], start=2):
        if f[col['clave']] is None:
            continue
        x = {'fila': n, **{k: f[c] for k, c in col.items()}}
        x['clave'] = str(x['clave'])
        for k in ('precio_original', 'entrega_original'):
            if isinstance(x[k], float) and x[k].is_integer():
                x[k] = int(x[k])
        x['revision'] = ['revisar_preparacion_antes_de_publicar'] if RX_REVISION.search(str(x['preparacion_original'] or '')) else []
        cat.append(x)
    hoja = list(libro['Resumen por sucursal'].iter_rows(min_row=4, max_row=23, max_col=7, values_only=True))
    sedes = [limpio(x) for x in hoja[0][1:7]]
    corte = next((m.group(0) for f in libro['Resumen por sucursal'].iter_rows(max_row=3, values_only=True) for v in f
                  if (m := re.search(r'\d{2}/\d{2}/\d{4}', str(v or '')))), None)
    hor = {'corte': '-'.join(reversed(corte.split('/'))) if corte else None, 'sucursales': sedes,
           'servicios': [{'servicio': limpio(f[0]), 'por_sucursal': dict(zip(sedes, [str(v or 'Sin información') for v in f[1:7]]))}
                         for f in hoja[1:] if f[0]]}
    return cat, hor


def leer_fuente(carpeta):
    kit = (carpeta / 'catalogo_bios.json').exists()
    excel = sorted(carpeta.glob('*.xlsx'))
    if not kit and not excel:
        sys.exit(f'No hay insumos en {carpeta}. Hace falta catalogo_bios.json y horarios_bios.json, o el Excel original.')
    if excel:
        cat, hor = leer_excel(excel[0])
        if kit:
            cat_kit, hor_kit = leer_kit(carpeta)
            comparables = ['tipo', 'seccion', 'nombre', 'incluye_o_modalidad', 'entrega_original', 'descripcion',
                           'precio_original', 'preparacion_original', 'sucursal_original', 'horarios_original']
            por_clave = {x['clave']: x for x in cat_kit}
            dif = [f"{x['clave']}: {c}" for x in cat for c in comparables if (por_clave.get(x['clave']) or {}).get(c) != x[c]]
            dif += [f'{k}: solo en JSON' for k in por_clave.keys() - {x['clave'] for x in cat}]
            for d in dif:
                avisos.append('Excel y JSON difieren · ' + d)
            señales = {k: v['revision'] for k, v in por_clave.items()}
            for x in cat:
                x['revision'] = sorted(set(x['revision']) | set(señales.get(x['clave'], [])))
        return cat, hor
    return leer_kit(carpeta)


def validar(cat, hor):
    errores = []
    claves = Counter(x['clave'] for x in cat)
    errores += [f'clave repetida: {k}' for k, n in claves.items() if n > 1 or not k.strip()]
    if len(cat) != 681:
        errores.append(f'{len(cat)} filas; esta entrega tiene 681')
    for campo, esperado in (('tipo', TIPOS), ('seccion', SECCIONES)):
        real = dict(Counter(x[campo] for x in cat))
        if real != esperado:
            errores.append(f'conteo por {campo}: {real}')
    if len(hor['servicios']) != 19 or sum(len(s['por_sucursal']) for s in hor['servicios']) != 114:
        errores.append('la matriz de horarios no tiene 19 × 6 cruces')
    errores += [f"servicio sin mapeo: {s['servicio']}" for s in hor['servicios'] if s['servicio'] not in M.SERVICIOS]
    return errores


# ------------------------------------------------------------------ horarios
RX_HORA = r'\d{2}:\d{2}(?:–\d{2}:\d{2})?'
RX_DIA = r'(?:Lun|Mar|Mié|Jue|Vie|Sáb|Dom)(?:(?:–| / )(?:lun|mar|mié|jue|vie|sáb|dom))*'


def sede_id(nombre):
    return M.ALIAS_SEDE[plano(limpio(nombre))]


def leer_celda(texto):
    """Convierte una celda interna en {e: estado, h: [[días, horas]], n: [notas], r: [sedes]}.

    Solo salen valores de este vocabulario; las notas internas se descartan. Si queda
    texto sin interpretar se devuelve también, para el reporte privado.
    """
    crudo = limpio(texto)
    bajo = plano(crudo)
    refs = [s for s in M.SEDES if re.search(r'\breferir a\b.*\b' + plano(s), bajo)]
    if refs:
        return {'e': 'otra', 'r': refs}, ''
    if bajo.startswith('no disponible'):
        return {'e': 'no'}, ''
    if bajo.startswith('sin informacion'):
        return {'e': 'sin'}, ''
    if bajo.startswith('en reparacion'):
        return {'e': 'fuera'}, ''
    notas = []
    horas = []
    for dias, hora, duda in re.findall(rf'({RX_DIA}):?\s*({RX_HORA})(\s*\(por confirmar\))?', re.sub(r';\s*sáb', '; Sáb', crudo)):
        horas.append([dias, hora + (' (por confirmar)' if duda else '')])
    if 'subir escaleras' in bajo:
        notas.append(ESCALERAS)
    if '70% de anticipo' in bajo:
        notas.append('Requiere 70 % de anticipo')
    cita = 'previa cita' in bajo or 'requiere cita' in bajo
    calendario = 'horario especifico' in bajo or 'campanas por mes' in bajo
    confirma = 'confirmar' in bajo and not (horas and '(por confirmar)' in bajo)
    if confirma:
        notas.insert(0, CONFIRMA_DISP)
    if cita:
        estado = 'cita'
    elif calendario:
        estado = 'campana'
    elif horas:
        estado = 'si'
    elif 'confirmar' in bajo:
        estado = 'conf'
        horas = [['Por confirmar', h] for h in re.findall(RX_HORA, crudo)]
    else:
        estado = 'sin'
    resto = re.sub(rf'{RX_DIA}:?\s*{RX_HORA}|{RX_HORA}|por confirmar|\(|\)', '', crudo, flags=re.I)
    resto = limpio(re.sub(r'[;:.,]+', ' ', resto))
    celda = {'e': estado}
    if horas:
        celda['h'] = horas
    if notas:
        celda['n'] = notas
    return celda, resto


def leer_matriz(hor):
    matriz, internas = {}, []
    for s in hor['servicios']:
        sid, nombre = M.SERVICIOS[s['servicio']]
        fila = {}
        for sede, texto in s['por_sucursal'].items():
            celda, resto = leer_celda(texto)
            fila[sede_id(sede)] = celda
            if resto:
                internas.append(f"{s['servicio']} · {sede}: {resto}")
        matriz[sid] = {'n': nombre, 's': {k: fila[k] for k in M.SEDES}}
    return matriz, internas


def leer_sucursal(texto):
    """Sucursales listadas en la ficha y si piden confirmar modalidad u operación."""
    t = plano(limpio(texto))
    confirma = 'confirmar' in t
    t = re.sub(r'\(.*?\)', '', t)
    halladas = [s for s in M.SEDES if re.search(r'\b' + plano(s) + r'\b', t)]
    if t.startswith('todas'):
        return [s for s in M.SEDES if not ('excepto' in t and s in halladas)], confirma
    return halladas, confirma


NO_ATIENDE = ('no', 'otra', 'fuera')


def disponibilidad(x, matriz):
    """Una sola regla para web y chat: primero la ficha, después la fila de servicio."""
    clave = x['clave']
    listadas, confirma = leer_sucursal(x['sucursal_original'])
    servicio = M.servicio_de(clave, x['seccion'], x['horarios_original'])
    sin_continuidad = 'confirmar_continuidad_del_servicio' in x['revision']
    salida = {}
    for sede in M.SEDES:
        fila = matriz[servicio]['s'][sede] if servicio else None
        excepcion = M.EXCEPCIONES.get((clave, sede))
        if excepcion:
            celda = json.loads(json.dumps(excepcion))
        elif sede not in listadas:
            celda = dict(fila) if fila and fila['e'] in NO_ATIENDE + ('sin',) else {'e': 'no'}
            if fila and fila['e'] not in NO_ATIENDE + ('sin',):
                avisos.append(f'{clave} · {sede}: la matriz tiene horario pero la ficha no incluye la sede; manda la ficha')
        elif sin_continuidad:
            celda = {'e': 'conf', 'n': ['Confirma con BIOS si este servicio sigue activo']}
        elif fila is None:
            celda = {'e': 'conf', 'n': [CONFIRMA_DISP]}
        else:
            celda = json.loads(json.dumps(fila))
            if celda['e'] in NO_ATIENDE:
                avisos.append(f'{clave} · {sede}: la ficha incluye la sede pero la matriz no; no se promete atención')
            elif servicio == 'cultivos' and clave not in M.GINECOLOGIA:
                celda.pop('n', None)  # la nota de Haciendas es solo de ginecología
            if clave in M.CON_CITA and celda['e'] == 'si':
                celda = {'e': 'cita', 'n': ['Agenda tu cita con la sucursal'] + celda.get('n', [])}
            if confirma and celda['e'] not in NO_ATIENDE:
                celda['n'] = ['Confirma la modalidad antes de acudir'] + [n for n in celda.get('n', []) if n != CONFIRMA_DISP]
        if sede == 'Haciendas' and clave in M.GINECOLOGIA and celda['e'] not in NO_ATIENDE and ESCALERAS not in celda.get('n', []):
            celda['n'] = celda.get('n', []) + [ESCALERAS]
        salida[sede] = celda
    return servicio, salida


# ------------------------------------------------------------------ presentación
def terminos(descripcion, nombre, clave, incluye):
    """Sinónimos útiles, sin repeticiones ni frases de relleno."""
    vistos, salida = {compacto(nombre), compacto(clave)}, []
    base = compacto(nombre)
    for parte in re.split(r'[;\n]', str(descripcion or '')):
        t = limpio(parte).strip('. ')
        c = compacto(t)
        if not c or c in vistos:
            continue
        if re.match(r'^(prueba|estudio|panel|paquete|placa|radiografia|ultrasonido|ecografia|analisis|rx|usg|tac|tc)( de)? ', plano(t)):
            resto = compacto(re.sub(r'^\w+( de)? ', '', plano(t)))
            if resto and (resto == base or resto in vistos):
                continue
        vistos.add(c)
        salida.append(t)
    if clave == 'COLPO-4':  # el alias de origen menciona componentes que el paquete no declara
        salida = []
    return salida


def preparacion(x):
    p = limpio(x['preparacion_original'])
    if 'revisar_preparacion_antes_de_publicar' in x['revision']:
        return None, 'marcada en el insumo'
    if RX_REVISION.search(p):
        return None, 'filtro propio: menciona medicamento o tratamiento'
    if x['clave'] in PREP_AMBIGUA or not p:
        return None, 'texto ambiguo'
    p = re.sub(r'preparación especial (?=[A-ZN])', 'preparación especial. ', p)
    p = re.sub(r'(horas|noche) (?=(No|Refrigerar) )', r'\1. ', p)
    p = ortografia(p)
    p = p[0].upper() + p[1:]
    return re.sub(r'\.\.+', '.', p if p.endswith('.') else p + '.'), None


def entrega(v):
    if isinstance(v, (int, float)):
        return int(v), '1 día' if v == 1 else f'{int(v)} días'
    if limpio(v) == '1 hora':
        return 0, '1 hora'
    return None, 'Consultar entrega'


def lista_incluye(x):
    valor = str(x['incluye_o_modalidad'] or '')
    if x['clave'] in INCLUYE_PRESENTACION:
        return INCLUYE_PRESENTACION[x['clave']]
    partes = re.split(r'\n', valor) if '\n' in valor.strip() else re.split(r',', valor)
    salida = []
    for p in partes:
        p = ortografia(limpio(p).strip(' ,:;'))
        titulo = len(p) > 40 and compacto(p) in compacto(x['nombre'])  # la primera línea repite el nombre del paquete
        if p and not titulo and compacto(p) not in map(compacto, salida):
            salida.append(p)
    return salida


MODALIDAD = {'Simple': 'Simple', 'Contrastada': 'Contrastada', 'Ambos': 'Simple y contrastada'}


def publico(x, matriz, previo, internos):
    """Campos permitidos para web y chat. Nada más sale de la fila original."""
    nombre_origen = x['nombre']
    nombre = ortografia(limpio(nombre_origen))
    etiqueta, icono, ancla = SECCION_VISIBLE[x['seccion']]
    precio = x['precio_original'] if isinstance(x['precio_original'], (int, float)) else None
    dias, dl = entrega(x['entrega_original'])
    prep, motivo = preparacion(x)
    if motivo:
        internos['preparaciones_por_validar'].append({'fila': x['fila'], 'clave': x['clave'], 'motivo': motivo})
    servicio, sedes = disponibilidad(x, matriz)
    item = {'c': x['clave'], 'n': nombre, 't': x['tipo'], 'sec': x['seccion'], 'catLabel': etiqueta, 'icon': icono,
            'cs': ancla, 'price': precio, 'days': dias, 'dl': dl, 'prep': prep or CONFIRMA_PREP,
            'branches': [s for s in M.SEDES if sedes[s]['e'] not in NO_ATIENDE + (('sin',) if s not in leer_sucursal(x['sucursal_original'])[0] else ())],
            's': previo.get('s'), '_sedes': sedes}
    if nombre != nombre_origen:
        item['no'] = nombre_origen
    if precio is None:
        item['priceLabel'] = CONSULTAR
    if prep is None:
        item['pc'] = True
    if servicio:
        item['sv'] = servicio
    mod = limpio(x['incluye_o_modalidad'])
    if mod in MODALIDAD:
        item['mod'] = MODALIDAD[mod]
    elif mod:
        item['inc'] = lista_incluye(x)
    elif x['tipo'] == 'Paquete':
        item['incq'] = CONFIRMA_INCLUYE
    k = terminos(x['descripcion'], nombre_origen, x['clave'], item.get('inc'))
    if k:
        item['k'] = '; '.join(k)
    if 'confirmar_continuidad_del_servicio' in x['revision']:
        item['cont'] = True
    for bandera in ('top', 'alta'):
        if previo.get(bandera):
            item[bandera] = True
    if x['clave'] == 'COLPO':
        item['campaign'] = True
    return item


# ------------------------------------------------------------------ cruce con lo publicado
def cargar_publicado():
    if not DATOS.exists():
        return [], []
    texto = DATOS.read_text(encoding='utf-8')
    def arreglo(nombre):
        m = re.search(rf'window\.{nombre} = (\[.*?\]);\n', texto + '\n', re.S)
        return json.loads(m.group(1)) if m else []
    return arreglo('BIOS_ESTUDIOS'), arreglo('BIOS_ESTUDIOS_CONFLICTO')


def previo_ajeno(o):
    """Servicio publicado antes que no viene en el lote: se conserva, sin prometerlo."""
    o = {k: v for k, v in o.items() if k not in ('cat', 'chk', 'hp', 'unconfirmed')}
    if o.get('sec'):
        return o  # ya convertido en una importación anterior
    seccion = {'Laboratorio clínico': 'Laboratorio', 'Rayos X': 'Rayos X', 'Ultrasonido': 'USG', 'Tomografía': 'Tomografía',
               'Estudios especiales': 'Especiales', 'Patología': 'Dipatsi', 'Servicios adicionales': 'Extra'}[o['catLabel']]
    etiqueta, icono, ancla = SECCION_VISIBLE[seccion]
    d = o['days']
    o.update(sec=seccion, catLabel=etiqueta, icon=icono, cs=ancla, ext=True,
             dl='Consultar entrega' if d is None else 'Mismo día' if d == 0 else '1 día' if d == 1 else f'{d} días')
    if RX_REVISION.search(o['prep']):
        o.update(prep=CONFIRMA_PREP, pc=True)
    for b in ('top', 'alta', 'campaign'):
        if not o.get(b):
            o.pop(b, None)
    o['branches'] = [s for s in M.SEDES if s in o['branches']]
    return o


def cruzar(cat, publicados, apartados):
    """Empareja por clave. Un cambio de escritura solo se acepta si nombre, clave y precio coinciden."""
    antes = {o['c']: o for o in publicados + apartados}
    en_lote = {x['clave'] for x in cat}
    libres = [o for k, o in antes.items() if k not in en_lote]
    pares, renombres, conflictos = {}, [], {}
    for x in cat:
        if x['clave'] in antes:
            pares[x['clave']] = antes[x['clave']]
            continue
        cand = [o for o in libres if compacto(o['c']) == compacto(x['clave']) and compacto(o['n']) == compacto(x['nombre'])
                and o['price'] == x['precio_original']]
        if len(cand) == 1:
            pares[x['clave']] = cand[0]
            renombres.append((cand[0]['c'], x['clave']))
    usados = {a for a, _ in renombres}
    for o in libres:
        if o['c'] in usados:
            continue
        nombre = plano(limpio(o['n']))
        for x in cat:
            igual = compacto(o['n']) == compacto(x['nombre'])
            prefijo = plano(x['clave']).startswith(plano(o['c']) + ' ')
            if igual or (prefijo and difflib.SequenceMatcher(None, nombre, plano(limpio(x['nombre']))).ratio() > .7):
                conflictos.setdefault(o['c'], []).append(x['clave'])
    return pares, renombres, conflictos, [o for o in libres if o['c'] not in usados]


def perfiles(items):
    """Agrupa las disponibilidades idénticas para no repetirlas en 681 fichas."""
    vistos, salida = {}, {}
    for i in items:
        sedes = i.pop('_sedes')
        firma = json.dumps(sedes, ensure_ascii=False)
        if firma not in vistos:
            base = i.get('sv') or 'confirmar'
            nombre, n = base, 2
            while nombre in salida:
                nombre, n = f'{base}-{n}', n + 1
            vistos[firma] = nombre
            salida[nombre] = sedes
        i['hp'] = vistos[firma]
    return salida


def js(x):
    return json.dumps(x, ensure_ascii=False, separators=(',', ':'))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--insumos', type=Path, default=Path(os.environ.get('BIOS_INSUMOS', ROOT / 'insumos-privados')))
    ap.add_argument('--reporte', type=Path, default=Path(os.environ.get('BIOS_REPORTES', ROOT / 'reportes-privados')) / 'importacion.json')
    ap.add_argument('--aplicar', action='store_true', help='escribe los datos públicos y regenera las páginas')
    args = ap.parse_args()

    cat, hor = leer_fuente(args.insumos)
    errores = validar(cat, hor)
    if errores:
        sys.exit('Importación detenida:\n - ' + '\n - '.join(errores))

    matriz, internas = leer_matriz(hor)
    publicados, apartados = cargar_publicado()
    pares, renombres, conflictos, ajenos = cruzar(cat, publicados, apartados)
    internos = {'preparaciones_por_validar': []}
    slugs = {o['s'] for o in publicados + apartados}
    items, altas, cambios, iguales = [], [], [], []
    for x in cat:
        previo = pares.get(x['clave'], {})
        item = publico(x, matriz, previo, internos)
        if not item['s']:
            slug = slugify(item['n']) or slugify(item['c'])
            if slug in slugs:
                slug = f"{slug}-{slugify(item['c'])}"
            item['s'] = slug
            slugs.add(slug)
        items.append(item)
    tabla = perfiles(items)
    for x, item in zip(cat, items):
        previo = pares.get(x['clave'])
        if not previo:
            altas.append({'fila': x['fila'], 'clave': x['clave'], 'nombre': item['n'], 'precio': item['price']})
            continue
        dif = {k: [previo.get(k), item.get(k)] for k in sorted(previo.keys() | item.keys()) if previo.get(k) != item.get(k)}
        (cambios if dif else iguales).append({'fila': x['fila'], 'clave': x['clave'], 'campos': dif})
    restantes = [previo_ajeno(o) for o in ajenos]
    extra = [o for o in restantes if o['c'] not in conflictos]
    aparte = [{**o, 'alt': conflictos[o['c']]} for o in restantes if o['c'] in conflictos]
    tabla['previo'] = None

    datos = (f'// Catálogo BIOS: {len(items)} registros del lote vigente y {len(extra)} servicios previos. '
             'Generado por scripts/importar_catalogo.py. No editar a mano.\n'
             f'window.BIOS_ESTUDIOS = {js(items + extra)};\n'
             f'window.BIOS_ESTUDIOS_CONFLICTO = {js(aparte)};\n')
    tabla.pop('previo')
    horarios = ('// Servicios por sucursal y disponibilidad por estudio. Generado por scripts/importar_catalogo.py. No editar a mano.\n'
                f'window.BIOS_HORARIOS = {js({"corte": hor["corte"], "sedes": M.SEDES, "servicios": matriz, "perfiles": tabla})};\n')

    precios = [c for c in cambios if 'price' in c['campos']]
    reporte = {'resumen': {'lote': len(items), 'altas': len(altas), 'actualizaciones': len(cambios), 'sin_cambios': len(iguales),
                           'cambios_de_clave': len(renombres), 'conflictos': len(conflictos), 'previos_conservados': len(extra),
                           'precios_modificados': len(precios), 'preparaciones_por_validar': len(internos['preparaciones_por_validar'])},
               'altas': altas, 'cambios': cambios, 'cambios_de_clave': renombres, 'conflictos': conflictos,
               'previos_conservados': [o['c'] for o in extra], 'preparaciones_por_validar': internos['preparaciones_por_validar'],
               'mapeo_servicio': {i['c']: i.get('sv') for i in items}, 'texto_interno_no_publicado': internas, 'avisos': avisos}
    args.reporte.parent.mkdir(parents=True, exist_ok=True)
    args.reporte.write_text(json.dumps(reporte, ensure_ascii=False, indent=1), encoding='utf-8')

    for k, v in reporte['resumen'].items():
        print(f'{k:28}{v}')
    print('altas:', ', '.join(a['clave'] for a in altas) or '—')
    print('cambios de clave:', ', '.join(f'{a} → {b}' for a, b in renombres) or '—')
    print('conflictos:', '; '.join(f'{a} ≈ {", ".join(b)}' for a, b in conflictos.items()) or '—')
    print(f'avisos: {len(avisos)} · reporte privado: {args.reporte}')

    if not args.aplicar:
        print('\nVista previa: no se escribió el sitio. Usa --aplicar para publicar los datos.')
        return
    DATOS.write_text(datos, encoding='utf-8')
    HORARIOS.write_text(horarios, encoding='utf-8')
    subprocess.run([sys.executable, str(ROOT / 'scripts' / 'build_estudios.py')], check=True)


if __name__ == '__main__':
    main()
