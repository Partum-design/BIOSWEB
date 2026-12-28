"""Mapeo documentado de cada estudio BIOS a la fila de servicio que define su horario.

La sección del catálogo NO basta para heredar un horario: aquí se declara, por clave o
por familia, qué fila de la matriz aplica. Lo que no está mapeado se publica como
«Por confirmar», nunca como disponible.
"""

# Identificadores de sucursal que ya usa el sitio (window.BIOS_BRANCHES).
SEDES = ['Cantú', 'Haciendas', 'Tepalcapa', 'Tepojaco', 'Joya', 'Tultepec']
ALIAS_SEDE = {'cantu': 'Cantú', 'joya': 'Joya', 'la joya': 'Joya', 'haciendas': 'Haciendas',
              'tepalcapa': 'Tepalcapa', 'tepojaco': 'Tepojaco', 'tultepec': 'Tultepec'}

# Fila de la matriz → (identificador público, nombre visible)
SERVICIOS = {
    'Toma de muestras': ('toma', 'Toma de muestras'),
    'Ultrasonido convencional': ('usg', 'Ultrasonido convencional'),
    'USG especializado': ('usg-esp', 'Ultrasonido especializado'),
    'Rayos X': ('rx', 'Rayos X'),
    'Mastografía': ('masto', 'Mastografía'),
    'Electrocardiograma (EKG)': ('ekg', 'Electrocardiograma'),
    'Tomografía': ('tac', 'Tomografía'),
    'Oftalmología': ('oftalmo', 'Salud visual'),
    'Densitometría': ('densito', 'Densitometría'),
    'Espirometría': ('espiro', 'Espirometría'),
    'Audiometría': ('audio', 'Audiometría'),
    'Ecocardiograma': ('eco', 'Ecocardiograma'),
    'Espermatobioscopía directa': ('esperma', 'Espermatobioscopia directa'),
    'Electroencefalograma (EEG)': ('eeg', 'Electroencefalograma'),
    'Endoscopia': ('endos', 'Endoscopia'),
    'Colonoscopia': ('colonos', 'Colonoscopia'),
    'Campaña de la mujer': ('campana', 'Campaña de la mujer'),
    'Cultivos y Papanicolaou': ('cultivos', 'Cultivos y Papanicolaou'),
    'Medición de miembros pélvicos': ('miembros', 'Medición de miembros pélvicos'),
}

# 1) Claves con fila propia (mandan sobre cualquier familia).
POR_CLAVE = {
    'EKG': 'ekg', 'EKG/CARDIOLO': 'ekg',
    'MASTO': 'masto', 'MASTO Dig': 'masto',
    'SAL-VISU': 'oftalmo', 'AUDIO': 'audio', 'ECO': 'eco',
    'DENCOLCA': 'densito', 'DENCAD': 'densito',
    'ESPIRO': 'espiro', 'ESP/BRONCO': 'espiro',
    'CEFALO': 'eeg', 'EKC-CM': 'eeg',
    'ENDOS': 'endos', 'ENDOS-AG': 'endos', 'COLONOS': 'colonos',
    'ES-DIR': 'esperma', 'MMP-A': 'miembros', 'COLPO': 'campana',
    # Papanicolaou y cultivos ginecológicos.
    'PAPS': 'cultivos', 'C-VAG': 'cultivos', 'CITOLO-VARIO': 'cultivos',
    # Ultrasonidos de la sección USG que se hacen como especializados.
    'USG-MUSC': 'usg-esp', 'USG-TENDON': 'usg-esp', 'USG-BIOF': 'usg-esp',
    # Radiografías que el catálogo clasifica en Laboratorio.
    'CLAV/ADULT': 'rx', 'CRANEO1': 'rx', 'CRA2/ADULT': 'rx', 'MAXI-2': 'rx',
}

# 2) Claves sin fila aplicable: se confirman siempre con BIOS.
SIN_FILA = {
    'COLPO-1', 'COLPO-2', 'COLPO-4', 'COLPO-VAG',               # colposcopia fuera de la campaña vigente
    'PEN', 'CTMA', 'CUM', 'CITO-VARIOS', 'CORTI-UN',            # toma u horario particular
    'VPH-PCR', 'GENO-VPH', 'CLAM-PCR', 'PCR CHALMY', 'NEISS-PCR', 'ITS-7', 'PANEL ITS',
    'ARTRO', 'ELECT-2', 'MAPA', 'HOLTER', 'ANESTESIA', 'PC-3',  # gabinete sin fila, o varios servicios
    'ESOF-3', 'CXE-DC', 'TRAIN', 'FISTUL', 'TX/OS',             # contraste, continuidad o toma en empresa
}

# Ginecología de Haciendas en segunda planta (aplica también a las claves sin fila).
GINECOLOGIA = {'COLPO', 'COLPO-1', 'COLPO-2', 'COLPO-4', 'COLPO-VAG', 'PAPS', 'C-VAG', 'CITOLO-VARIO'}

# Claves cuya ficha pide cita aunque su familia tenga horario abierto.
CON_CITA = {'QUANGTB', 'USG-RINON', 'USG-LIPO', 'TAC-ABDPCC', 'TAC-ANTCONTR', 'TAC-MIEMC'}

# Horario propio de una clave en una sede.
EXCEPCIONES = {
    ('USG-BIOF', 'Tepojaco'): {'e': 'cita', 'h': [['Jue', '16:00']],
                               'n': ['Modalidad estructural', 'Agenda tu cita directamente en la sucursal']},
}


def servicio_de(clave, seccion, horario_ficha):
    """Devuelve el identificador de servicio o None si debe confirmarse."""
    if clave in SIN_FILA:
        return None
    if clave in POR_CLAVE:
        return POR_CLAVE[clave]
    ficha = (horario_ficha or '').lower()
    # 3) Familias: sección + texto de la propia ficha, no la sección sola.
    if seccion == 'Tomografía':
        return 'tac'
    if seccion == 'USG Especial' and 'tultepec refiere a la joya' in ficha:
        return 'usg-esp'
    if seccion == 'USG' and 'tepalcapa: lun–vie 15:00–18:30' in ficha:
        return 'usg'
    if seccion == 'Rayos X' and 'tultepec: lun–vie 07:30–19:00' in ficha:
        return 'rx'
    if seccion == 'Laboratorio' and 'cultivos' in ficha:
        return 'cultivos'
    # Muestras de laboratorio sin restricción en su ficha: horario de toma de muestras.
    if seccion == 'Laboratorio' and not ficha:
        return 'toma'
    return None
