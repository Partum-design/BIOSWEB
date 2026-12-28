#!/usr/bin/env python3
"""Genera en SVG los QR públicos de promociones, uno por sucursal, y comprueba que cada uno abre su dirección.

Solo acepta el dominio definitivo: un QR impreso con una dirección de prueba dejaría de funcionar.

Uso:  pip install segno opencv-python-headless
      python3 scripts/generar_qr.py --dominio https://DOMINIO-DEFINITIVO [--salida qr]

Los QR abren /promociones?sucursal=<sede>&origen=qr. No llevan mes ni datos de personas y nunca apuntan a resultados.
"""
import argparse
import io
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

SEDES = re.findall(r"slug: '([\w-]+)'", (Path(__file__).resolve().parent.parent / 'assets' / 'bios-core.js').read_text(encoding='utf-8'))


def destino(sede):
    """Ruta estable: no cambia con el mes ni con la campaña."""
    return f'/promociones?sucursal={sede}&origen=qr'


def dominio_valido(texto):
    u = urlsplit(texto)
    host = u.hostname or ''
    if u.scheme != 'https' or u.path.strip('/') or u.query or u.fragment:
        raise argparse.ArgumentTypeError('escribe solo https:// y el dominio, sin rutas')
    if host.endswith('.vercel.app') or host in ('localhost', '') or '.' not in host or re.fullmatch(r'[\d.]+', host):
        raise argparse.ArgumentTypeError('es una dirección temporal o de prueba; usa el dominio definitivo de BIOS')
    return f'https://{host}'


def leer(qr):
    import cv2
    import numpy as np
    png = io.BytesIO()
    qr.save(png, kind='png', scale=8, border=4)
    imagen = cv2.imdecode(np.frombuffer(png.getvalue(), np.uint8), cv2.IMREAD_GRAYSCALE)
    return cv2.QRCodeDetector().detectAndDecode(imagen)[0]


def main():
    p = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    p.add_argument('--dominio', required=True, type=dominio_valido)
    p.add_argument('--salida', default='qr', type=Path)
    a = p.parse_args()
    import segno
    a.salida.mkdir(parents=True, exist_ok=True)
    for sede in SEDES:
        url = a.dominio + destino(sede)
        qr = segno.make(url, error='q', micro=False)
        if leer(qr) != url:
            sys.exit(f'El QR de {sede} no se pudo leer de vuelta; no se guardó.')
        qr.save(str(a.salida / f'promociones-{sede}.svg'), scale=10, border=4, dark='#0a1c2e', title=f'Promociones BIOS {sede}')
        print(f'{sede}: {url}')


if __name__ == '__main__':
    main()
