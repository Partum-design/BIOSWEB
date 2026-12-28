#!/usr/bin/env node
/* Pruebas de la campaña local: franja del inicio, fichas de sucursal, directorio, promociones, Gotilab y medición.
   No envía mensajes ni abre mapas: toda salida a wa.me y a Google Maps se intercepta.
   Uso: node tests/probar_local.js [--base https://vista-previa] */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const iBase = process.argv.indexOf('--base');
const BASE = iBase > 0 ? process.argv[iBase + 1].replace(/\/?$/, '/') : null;
const PUBLICO = 'https://biosweb.vercel.app/';
const ETIQUETA = 'Quiero hablar con alguien en WhatsApp';
const GENERAL = 'Hola, vengo de la página de Laboratorios BIOS. Quiero hablar con alguien, por favor';
const borrador = sede => sede ? `Hola, quiero visitar BIOS ${sede}. ¿Me ayudan con una duda?` : GENERAL;
const MAPA = { Haciendas: 'https://maps.app.goo.gl/trQAczGcXq4uPTNL7', Tultepec: 'https://maps.app.goo.gl/NY95gD25q4Ge9czK8', Cantú: 'https://maps.app.goo.gl/GTkULcomJPVmWa1RA' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };

let ok = 0;
const fallas = [];
const check = (nombre, bien, detalle = '') => { if (bien) { ok++; console.log(`  ✓ ${nombre}`); } else { fallas.push(nombre); console.log(`  ✗ ${nombre} → ${String(detalle).slice(0, 500)}`); } };

function archivo(ruta) {
    let f = path.join(ROOT, decodeURIComponent(ruta));
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    return f.startsWith(ROOT) && fs.existsSync(f) ? f : null;
}
const server = http.createServer((req, res) => {
    const f = archivo(req.url.split('?')[0]);
    if (!f) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
});

// Abre una página nueva. «cambios» reescribe archivos al vuelo para simular material o datos que faltan.
async function abrir(browser, base, { ancho = 1366, alto = 900, publico = false, cambios = {}, guardada, abortar, invitar = false, avisos = false } = {}) {
    const movil = ancho < 600;
    const context = await browser.newContext({ viewport: { width: ancho, height: alto }, ignoreHTTPSErrors: true, isMobile: movil, hasTouch: movil, reducedMotion: 'reduce' });
    await context.addInitScript(([g, inv, av]) => {
        sessionStorage.setItem('bios_intro_seen', '1');
        if (!av) sessionStorage.setItem('bios_avisos', 'haciendas,mujer');
        if (!inv) sessionStorage.setItem('bios_gotilab', '1');
        if (g) localStorage.setItem('bios_selected_clinic', g);
        window.__ev = [];
        document.addEventListener('bios:medicion', e => window.__ev.push(e.detail));
        if (navigator.geolocation) navigator.geolocation.getCurrentPosition = () => { window.__geo = true; };
    }, [guardada, invitar, avisos]);
    const origen = publico ? PUBLICO : base;
    if (publico) await context.route(`${PUBLICO}**`, route => {
        const f = archivo(new URL(route.request().url()).pathname);
        return f ? route.fulfill({ contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: '' });
    });
    for (const [nombre, cambiar] of Object.entries(cambios)) {
        await context.route(u => u.pathname.endsWith(`/assets/${nombre}`), route => {
            const original = fs.readFileSync(path.join(ROOT, 'assets', nombre), 'utf8');
            const nuevo = cambiar(original);
            if (nuevo === original) throw new Error(`Simulación sin efecto en ${nombre}`);
            return route.fulfill({ contentType: TYPES['.js'], body: nuevo });
        });
    }
    const estado = { cortar: abortar };
    if (abortar) await context.route(abortar, route => estado.cortar ? route.abort() : route.fallback());
    const salidas = [];
    await context.route(/wa\.me|whatsapp\.com|maps\.app\.goo\.gl|google\.com\/maps/, route => { salidas.push(route.request().url()); return route.fulfill({ contentType: 'text/html', body: 'Salida simulada' }); });
    const page = await context.newPage();
    const errores = [];
    page.on('pageerror', e => errores.push(e.message));
    const ir = async p => { await page.goto(origen + p, { waitUntil: 'load' }); await page.waitForFunction(() => window.BIOS_BRANCHES && document.querySelector('.bios-main-footer')); await page.waitForTimeout(250); };
    const buscar = async texto => { await page.fill('#sede-q', texto); await page.waitForFunction(() => !/Buscando/.test(document.getElementById('sede-ayuda').textContent) && document.getElementById('sede-ayuda').textContent !== 'Escríbelo como aparece en tu orden.'); };
    const elegir = async (texto, nombre) => { await buscar(texto); await page.locator('#sede-opciones li', { has: page.locator('strong', { hasText: nombre }) }).first().click(); return respuesta(); };
    const respuesta = async () => (await page.locator('#sede-respuesta').innerText()).replace(/\s+/g, ' ');
    const eventos = () => page.evaluate(() => window.__ev);
    const salir = async localizador => { const n = salidas.length; const nueva = context.waitForEvent('page'); await localizador.click(); await (await nueva).waitForLoadState(); return salidas.slice(n); };
    return { context, page, ir, buscar, elegir, respuesta, eventos, salir, salidas, errores, estado };
}
const textoWa = url => { const u = new URL(url); return u.origin + u.pathname === 'https://wa.me/525537285981' && [...u.searchParams.keys()].join() === 'text' ? u.searchParams.get('text') : `destino inesperado ${url}`; };
const visible = (page, sel) => page.locator(sel).first().isVisible();

const PRUEBAS = {
    async 'Inicio → Haciendas → estudio → salida, sin volver a elegir sede'(b, base) {
        const t = await abrir(b, base, { ancho: 390, alto: 844 });
        await t.ir('');
        check('Inicio: una sola franja, de Haciendas', await t.page.locator('.franja-local:visible').count() === 1 && /Así te recibimos en BIOS Haciendas/.test(await t.page.locator('#franja-local').innerText()));
        check('Inicio: no pide ubicación al entrar', !(await t.page.evaluate(() => window.__geo)));
        check('Inicio: la franja va después de las acciones y antes del catálogo', await t.page.evaluate(() => { const y = s => document.querySelector(s).getBoundingClientRect().top; return y('#inicio') < y('#franja-local') && y('#franja-local') < y('#servicios'); }));
        const mapa = await t.salir(t.page.locator('#franja-local [data-llegar]'));
        check('Inicio: «Cómo llegar» abre la ubicación oficial', mapa.length === 1 && mapa[0] === MAPA.Haciendas, mapa);
        await t.page.locator('#franja-local [data-local="accion"]').click();
        await t.page.waitForURL(/sucursales\/haciendas\//);
        await t.page.waitForFunction(() => document.getElementById('sede-vivo'));
        check('Ficha: llega con Haciendas elegida', await t.page.inputValue('#sede-select') === 'Haciendas');
        const r = await t.elegir('biometria hematica', 'Biometría Hemática');
        check('Biometría hemática: disponible, precio, horario y preparación', /Sí, lo hacemos en Haciendas/.test(r) && /\$135 MXN/.test(r) && /Lun–sáb 07:00–11:00/.test(r) && /Preparación/.test(r), r);
        const wa = await t.salir(t.page.locator('#sede-respuesta [data-contacto]'));
        check('WhatsApp: texto exacto, borrador de Haciendas y una sola salida por clic', wa.length === 1 && textoWa(wa[0]) === borrador('Haciendas') && (await t.page.locator('#sede-respuesta [data-contacto]').innerText()).replace(/\s+/g, ' ').trim() === ETIQUETA, wa);
        const ruta = await t.salir(t.page.locator('#sede-respuesta [data-llegar]'));
        check('Ruta: abre el mapa oficial de Haciendas', ruta.length === 1 && ruta[0] === MAPA.Haciendas, ruta);
        const ev = await t.eventos();
        check('Medición: un evento por acción, con origen inicio', ['ficha_abierta', 'consulta_disponibilidad', 'salida_whatsapp', 'como_llegar'].every(n => ev.filter(e => e.evento === n).length === 1) && ev.every(e => e.origen === 'inicio'), JSON.stringify(ev));
        const plano = JSON.stringify(ev).toLowerCase();
        check('Medición: sin estudio, búsqueda ni datos personales', ev.every(e => Object.keys(e).sort().join() === 'evento,origen,primera,sede') && !/biometr|hem|bhc|135/.test(plano), plano);
        check('La dirección de la página no guarda el estudio', !/biometr|bhc/i.test(t.page.url()), t.page.url());
        await t.page.selectOption('#sede-select', 'Tultepec');
        const r2 = await t.respuesta();
        const href = await t.page.getAttribute('#sede-respuesta [data-contacto]', 'href');
        check('Cambio a Tultepec: conserva el estudio y cambian contenido, ruta y contacto', /Biometría Hemática/.test(r2) && /en Tultepec/.test(r2) && textoWa(href) === borrador('Tultepec') && await t.page.getAttribute('#sede-respuesta [data-llegar]', 'href') === MAPA.Tultepec && !/Haciendas/.test(r2), r2);
        check('Cambio a Tultepec: no toca la sucursal guardada del sitio', await t.page.evaluate(() => localStorage.getItem('bios_selected_clinic')) === null);
        check('Sin errores', !t.errores.length, t.errores);
        await t.context.close();
    },

    async 'Ventanas de bienvenida: Haciendas y después Mujer'(b, base) {
        const abierta = t => t.page.waitForSelector('dialog[open]').then(d => d.getAttribute('data-aviso'));
        const ninguna = async t => { await t.page.waitForTimeout(1600); return !(await t.page.locator('dialog[open]').count()); };
        await Promise.all([[360, 640], [390, 844], [768, 1024], [1440, 900]].map(async ([ancho, alto]) => {
            const t = await abrir(b, base, { ancho, alto, avisos: true, invitar: true });
            await t.ir('');
            const vistas = [];
            for (const cual of ['haciendas', 'mujer']) {
                vistas.push(await abierta(t)); await t.page.waitForTimeout(450);
                const r = await t.page.evaluate(() => {
                    const d = document.querySelector('dialog[open]'); const c = d.getBoundingClientRect(); const x = d.querySelector('.aviso-cerrar').getBoundingClientRect();
                    const lum = s => { const v = s.match(/[\d.]+/g).slice(0, 3).map(n => { n /= 255; return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
                    const fondo = el => { for (let n = el; n; n = n.parentElement) { const b = getComputedStyle(n).backgroundColor; if (!/, 0\)$/.test(b)) return b; } };
                    const malos = [...d.querySelectorAll('.aviso-texto *')].filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).filter(el => { const [a, z] = [lum(getComputedStyle(el).color), lum(fondo(el))].sort((p, q) => q - p); return (a + 0.05) / (z + 0.05) < 4.5; }).map(el => el.textContent.trim());
                    return { cabe: c.left >= 0 && c.right <= innerWidth && c.top >= 0 && c.bottom <= innerHeight, cerrar: x.width >= 44 && x.top >= c.top && x.right <= c.right, malos, imagen: d.querySelector('img').naturalWidth > 0, foco: d.contains(document.activeElement), sobra: d.querySelector('.aviso-dentro').scrollWidth - d.clientWidth };
                });
                check(`${ancho} px, ventana ${cual}: cabe, se puede cerrar, contraste, imagen y foco`, r.cabe && r.cerrar && !r.malos.length && r.imagen && r.foco && r.sobra <= 0, JSON.stringify(r));
                if (cual === 'haciendas') await t.page.keyboard.press('Escape'); else await t.page.click('dialog[open] [data-cerrar]');
            }
            check(`${ancho} px: primero Haciendas, luego Mujer, y ninguna más (tampoco la invitación de Gotilab)`, vistas.join() === 'haciendas,mujer' && await ninguna(t) && !(await t.page.locator('.gotilab-invita').count()), vistas);
            check(`${ancho} px: al cerrar, la página se puede desplazar`, await t.page.evaluate(() => !document.body.classList.contains('bios-scroll-lock')));
            await t.page.reload({ waitUntil: 'load' });
            check(`${ancho} px: no se repiten en la visita`, await ninguna(t));
            await t.context.close();
        }));

        let t = await abrir(b, base, { avisos: true });
        await t.ir('');
        await abierta(t);
        const mapa = await t.salir(t.page.locator('dialog[open] [data-llegar]'));
        check('Haciendas: «Cómo llegar» abre el mapa oficial', mapa.length === 1 && mapa[0] === MAPA.Haciendas, mapa);
        await t.page.click('dialog[open] .aviso-boton >> nth=0');
        await t.page.waitForURL(/sucursales\/haciendas\//);
        check('Haciendas: «Buscar mi estudio» abre la ficha, sin otra ventana encima', await ninguna(t) && await visible(t.page, '#sede-q'));
        await t.ir('');
        check('De regreso al inicio: solo queda la de Mujer', await abierta(t) === 'mujer');
        const wa = await t.salir(t.page.locator('dialog[open] [data-contacto], dialog[open] .bios-contacto').first());
        check('Mujer: WhatsApp con el borrador general', wa.length === 1 && textoWa(wa[0]) === GENERAL, wa);
        await t.page.mouse.click(5, 400);
        check('Tocar fuera cierra la ventana', !(await t.page.locator('dialog[open]').count()));
        check('Sin errores', !t.errores.length, t.errores);
        await t.context.close();

        t = await abrir(b, base, { avisos: true });
        await t.ir('?fecha=2027-02-01');
        check('Febrero: Haciendas ya se retiró y sale solo Mujer', await abierta(t) === 'mujer' && !/ene/.test(await t.page.innerText('dialog[open]')));
        await t.context.close();
        t = await abrir(b, base, { avisos: true });
        await t.ir('?fecha=2027-04-10');
        check('Abril: sin campañas vigentes no se abre ninguna', await ninguna(t));
        await t.context.close();
        t = await abrir(b, base, { avisos: true, publico: true });
        await t.ir('');
        check('Sitio público: también saluda con Haciendas', await abierta(t) === 'haciendas');
        await t.context.close();
    },

    async 'Disponibilidad por estudio en Haciendas'(b, base) {
        const t = await abrir(b, base);
        await t.ir('sucursales/haciendas/');
        let r = await t.elegir('tomografia de craneo simple', 'Tomografía de Cráneo Simple');
        check('Tomografía: no en Haciendas, orienta a Cantú y ofrece «Ver Cantú»', /No hacemos este estudio en Haciendas/.test(r) && /Este estudio se realiza en Cantú\. ¿Te mostramos cómo llegar\?/.test(r) && await visible(t.page, '[data-ver-sede="Cantú"]') && !/Horario de este estudio/.test(r), r);
        check('Tomografía: la sede no cambia a escondidas', await t.page.inputValue('#sede-select') === 'Haciendas');
        await t.page.click('[data-ver-sede="Cantú"]');
        r = await t.respuesta();
        check('«Ver Cantú»: horario, ruta y contacto de Cantú', /en Cantú/.test(r) && /Horario de este estudio/.test(r) && await t.page.getAttribute('#sede-respuesta [data-llegar]', 'href') === MAPA.Cantú && textoWa(await t.page.getAttribute('#sede-respuesta [data-contacto]', 'href')) === borrador('Cantú'), r);
        await t.page.selectOption('#sede-select', 'Haciendas');

        const esp = await t.page.evaluate(() => window.BIOS_ESTUDIOS.find(i => i.catLabel === 'Ultrasonido especializado' && /doppler/i.test(i.n)).c);
        await t.buscar(esp); await t.page.keyboard.press('Enter');
        r = await t.respuesta();
        check('Ultrasonido especializado: no hereda 09:30–11:30 del convencional', /No hacemos este estudio en Haciendas/.test(r) && !/09:30/.test(r), r);

        const usg = await t.page.evaluate(() => window.BIOS_ESTUDIOS.find(i => i.catLabel === 'Ultrasonido' && i.hp === 'usg').c);
        await t.buscar(usg); await t.page.keyboard.press('Enter');
        r = await t.respuesta();
        check('Ultrasonido convencional: horario propio, escaleras y confirmar antes de venir', /Lun \/ mié \/ vie 09:30–11:30/.test(r) && /subir escaleras/.test(r) && /Confírmalo antes de venir/.test(r), r);

        await t.buscar('ultrasonido'); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(200);
        check('Varias modalidades: pide elegir antes de dar precio', await t.page.locator('#sede-opciones li').count() > 1 && !(await visible(t.page, '#sede-respuesta')) && !/\$/.test(await t.page.locator('#sede-opciones').innerText()) && /Elige la que viene en tu orden/.test(await t.page.innerText('#sede-ayuda')));

        await t.buscar('medicion de miembros pelvicos'); await t.page.keyboard.press('Enter');
        r = await t.respuesta();
        check('Medición de miembros pélvicos: no se ofrece en Haciendas', /No hacemos este estudio en Haciendas/.test(r), r);

        await t.buscar('xqzwv');
        check('Sin coincidencias: ayuda a identificarlo y deja WhatsApp a la vista', /No encontramos ese nombre\. ¿Quieres que te ayudemos a identificarlo\?/.test(await t.page.innerText('#sede-ayuda')) && await visible(t.page, '#sede-duda [data-contacto]'));

        const pend = await t.page.evaluate(() => window.BIOS_ESTUDIOS.find(i => i.price == null).c);
        await t.buscar(pend); await t.page.keyboard.press('Enter');
        r = await t.respuesta();
        check('Precio pendiente: «Queremos darte el precio correcto», nunca $0', /Queremos darte el precio correcto\. ¿Lo revisamos contigo\?/.test(r) && !/\$0/.test(r), r);

        await t.page.click('[data-buscar-rx]');
        await t.buscar('torax');
        const cats = await t.page.locator('#sede-opciones small').allInnerTexts();
        check('«Consultar mi radiografía»: busca solo en rayos X', cats.length > 1 && cats.every(c => /^Rayos X/.test(c)), cats);
        await t.page.locator('#sede-opciones li').first().click();
        r = await t.respuesta();
        check('Radiografía: pide confirmar, no afirma que ya se atiende', /Confírmalo antes de venir/.test(r) && !/Sí, lo hacemos/.test(r) && /te ayudamos a confirmar el horario/.test(r), r);
        const pagina = await t.page.locator('main').innerText();
        check('Rayos X: sin promesas ni ventajas clínicas', !/(equipo nuevo|sin espera|inmediat|mejor calidad|última generación|ya atend)/i.test(pagina));
        check('Antes de venir: separa horario de sucursal, toma de muestras y estudio', /abierta no significa que tu estudio/.test(pagina) && /Horario de la sucursal/.test(pagina) && /Toma de muestras/.test(pagina) && /Horario de cada estudio/.test(pagina));
        check('Escaleras: se avisan antes de salir', /Hay estudios que requieren subir escaleras/.test(pagina));
        check('Sin errores', !t.errores.length, t.errores);
        await t.context.close();
    },

    async 'Teclado y foco en la ficha'(b, base) {
        const t = await abrir(b, base);
        await t.ir('sucursales/haciendas/');
        await t.page.focus('#sede-q');
        await t.buscar('glucosa');
        await t.page.keyboard.press('ArrowDown');
        check('Flechas: marca la opción activa', await t.page.getAttribute('#sede-q', 'aria-activedescendant') === 'sede-op-0' && await t.page.getAttribute('#sede-op-0', 'aria-selected') === 'true');
        await t.page.keyboard.press('Escape');
        check('Escape: cierra la lista', !(await visible(t.page, '#sede-opciones')) && await t.page.getAttribute('#sede-q', 'aria-expanded') === 'false');
        await t.buscar('glucos'); await t.page.keyboard.press('ArrowDown'); await t.page.keyboard.press('Enter');
        check('Enter: muestra la respuesta y le pasa el foco', await visible(t.page, '#sede-respuesta') && await t.page.evaluate(() => document.activeElement.id) === 'sede-respuesta');
        await t.page.keyboard.press('Tab');
        check('Tab: sigue la acción de WhatsApp con foco visible', await t.page.evaluate(() => { const a = document.activeElement; return a.matches('#sede-respuesta [data-contacto]') && getComputedStyle(a).outlineStyle === 'solid'; }));
        await t.context.close();
    },

    async 'Contraste, desbordes y saltos en los cuatro anchos'(b, base) {
        await Promise.all([[360, 760], [390, 844], [768, 1024], [1440, 900]].map(async ([ancho, alto]) => {
            const t = await abrir(b, base, { ancho, alto });
            await t.context.addInitScript(() => { window.__cls = 0; new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); });
            for (const p of ['', 'sucursales/haciendas/', 'sucursales/tultepec/', 'sucursales/', 'promociones/?sucursal=haciendas']) {
                await t.ir(p);
                const r = await t.page.evaluate(async () => {
                    const lum = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
                    const rgba = s => (s.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number);
                    const fondo = el => { for (let n = el; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c.length < 4 || c[3] > 0.95) return c; } return [255, 255, 255]; };
                    const malos = [...document.querySelectorAll('.franja-local *, main.sede-page *, .unidad-ficha, .branch-ficha')].filter(el => el.offsetParent && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !el.closest('.sede-mapa')).map(el => {
                        const s = getComputedStyle(el); const [a, c] = [lum(rgba(s.color)), lum(fondo(el))].sort((x, y) => y - x); const px = parseFloat(s.fontSize);
                        return { t: el.textContent.trim().slice(0, 30), r: (a + 0.05) / (c + 0.05), min: px >= 24 || (px >= 18.7 && s.fontWeight >= 700) ? 3 : 4.5 };
                    }).filter(x => x.r < x.min);
                    const chicos = [...document.querySelectorAll('.franja-local a, main.sede-page :is(button, input, select, summary, .primary-button, .sede-enlace)')].filter(el => el.offsetParent && el.getBoundingClientRect().height < 32).map(el => el.textContent.trim());
                    return { malos, chicos, sobra: document.documentElement.scrollWidth - innerWidth, vacias: [...document.querySelectorAll('main img, main [data-foto]')].filter(i => i.offsetParent && (i.tagName === 'IMG' ? i.complete && !i.naturalWidth : !i.children.length)).length };
                });
                await t.page.waitForTimeout(300);
                const cls = await t.page.evaluate(() => window.__cls);
                check(`${ancho} px /${p}: contraste, tamaño táctil, sin desborde ni recuadros vacíos, CLS ${cls.toFixed(3)}`, !r.malos.length && !r.chicos.length && r.sobra <= 0 && !r.vacias && cls < 0.1, JSON.stringify(r) + cls);
            }
            await t.ir('sucursales/haciendas/');
            const tapa = await t.page.evaluate(() => { const f = document.querySelector('.bios-whatsapp-float'); if (getComputedStyle(f).visibility === 'hidden') return false; const a = f.getBoundingClientRect(); const c = document.querySelector('.sede-buscador').getBoundingClientRect(); return a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top; });
            check(`${ancho} px: el botón flotante no tapa el buscador`, !tapa);
            check(`${ancho} px: sin errores`, !t.errores.length, t.errores);
            await t.context.close();
        }));
    },

    async 'Sucursal elegida, directorio y Tultepec'(b, base) {
        let t = await abrir(b, base, { guardada: 'Tultepec' });
        await t.ir('');
        check('Quien eligió Tultepec ve su propia franja', /¿Buscas un ultrasonido en Tultepec\?/.test(await t.page.locator('.franja-local:visible').innerText()) && await t.page.locator('.franja-local:visible').count() === 1);
        await t.ir('sucursales/');
        check('Directorio: con sede elegida no se altera el orden', !/Haciendas/.test(await t.page.locator('.branch-card h3').first().innerText()));
        await t.ir('sucursales/haciendas/');
        check('Ficha de Haciendas: avisa que hay otra sede guardada y no la cambia', /Tu sucursal elegida es Tultepec/.test(await t.page.innerText('#sede-aviso-otra')) && await t.page.evaluate(() => localStorage.getItem('bios_selected_clinic')) === 'Tultepec' && await t.page.inputValue('#sede-select') === 'Haciendas');
        await t.context.close();

        t = await abrir(b, base);
        await t.ir('sucursales/');
        const primera = t.page.locator('.branch-card').first();
        check('Directorio: Haciendas primero, con «Conoce la sucursal renovada»', /Haciendas/.test(await primera.innerText()) && /Conoce la sucursal renovada/.test(await primera.innerText()));
        await t.page.fill('#branch-search', 'tepojaco');
        check('Directorio: el filtro se respeta', await t.page.locator('.branch-card').count() === 1 && /Tepojaco/.test(await t.page.locator('.branch-card').innerText()));
        await t.page.fill('#branch-search', '');
        await primera.locator('.branch-ficha').click();
        await t.page.waitForURL(/sucursales\/haciendas\//);
        check('Directorio: el enlace abre la ficha', true);
        await t.page.evaluate(() => window.BIOS_BRANCHES.set('Tultepec'));
        check('Elegir otra sede en el encabezado cambia la consulta y el contacto', await t.page.inputValue('#sede-select') === 'Tultepec' && textoWa(await t.page.getAttribute('.bios-appointment-button', 'href')) === borrador('Tultepec'));
        await t.ir('sucursales/tultepec/');
        const tul = await t.page.locator('main').innerText();
        check('Tultepec: horario por modalidad y sin «todos los días»', /Lun \/ mié \/ vie 16:00–19:00/.test(tul) && /Ultrasonido especializado/.test(tul) && !/todos los días|diario/i.test(tul));
        await t.context.close();
    },

    async 'Promociones: vigencia, sede y QR'(b, base) {
        const t = await abrir(b, base);
        const ver = async q => { await t.ir(`promociones/${q}`); return (await t.page.locator('main').innerText()).replace(/\s+/g, ' '); };
        let r = await ver('?sucursal=haciendas&fecha=2027-01-10');
        check('10 ene: solo queda el 20 de enero en Haciendas', /Este mes en Haciendas/.test(r) && /20 de enero de 2027/.test(r) && !/7 y 20/.test(r), r);
        r = await ver('?sucursal=haciendas&fecha=2027-01-05');
        check('5 ene: Haciendas 7 y 20 de enero', /7 y 20 de enero de 2027/.test(r), r);
        r = await ver('?sucursal=haciendas&fecha=2027-02-10&origen=qr');
        check('QR impreso en enero y leído en febrero: muestra febrero', /13 de febrero de 2027/.test(r) && !/enero/.test(r), r);
        const ev = await t.eventos();
        check('Entrada por QR: un evento, con sede y origen', ev.filter(e => e.evento === 'entrada_qr').length === 1 && ev[0].sede === 'haciendas' && ev[0].origen === 'qr', JSON.stringify(ev));
        r = await ver('?sucursal=haciendas&fecha=2027-04-10');
        check('Campaña vencida: sin fechas viejas y con estudios, ruta y contacto', /Hoy no hay promociones/.test(r) && !/2027/.test(r) && /Cómo llegar a Haciendas/.test(r) && /Ver estudios en Haciendas/.test(r) && r.includes(ETIQUETA), r);
        r = await ver('?sucursal=tepojaco');
        check('Sede sin fechas: salida útil', /Hoy no hay promociones/.test(r) && /Cómo llegar a Tepojaco/.test(r), r);
        r = await ver('?sucursal=polanco<b>');
        check('Sede desconocida: abre el selector', /No encontramos esa sucursal/.test(r) && await t.page.locator('#promos-sedes a').count() === 6 && !(await visible(t.page, '#promos-sede')), r);
        await t.page.click('#promos-sedes a[href="?sucursal=tultepec"]');
        await t.page.waitForURL(/tultepec/);
        r = (await t.page.locator('main').innerText()).replace(/\s+/g, ' ');
        check('Cambiar de sede: Tultepec y su contacto', /viernes/i.test(r) && textoWa(await t.page.getAttribute('main [data-contacto]', 'href')) === borrador('Tultepec'), r);
        check('Tultepec: solo promociones autorizadas', !/gratis/i.test(r));
        await t.ir('sucursales/haciendas/?fecha=2027-04-10');
        check('Ficha con campaña vencida: «Este mes» desaparece y lo demás sigue', !(await visible(t.page, '#este-mes')) && await visible(t.page, '#como-llegar') && await visible(t.page, '#contacto'));
        check('Sin errores', !t.errores.length, t.errores);
        await t.context.close();
    },

    async 'Calendario de enero y retiro de la campaña'(b, base) {
        const aprobar = js => js.replace(/material: 'fachada', aprobada: false/, "material: 'fachada', aprobada: true").replace(/material: 'recepcion', aprobada: false/, "material: 'recepcion', aprobada: true")
            .replace('Haciendas: { recepcion: null, fachada: null', "Haciendas: { recepcion: null, fachada: { src: 'assets/img/lab-hero.webp', alt: 'Prueba', ancho: 1200, alto: 800, autorizada: true }");
        let t = await abrir(b, base, { cambios: { 'bios-local.js': aprobar } });
        const titulo = async f => { await t.ir(`?fecha=${f}`); return (await t.page.locator('.franja-local:visible h2').allInnerTexts()).join(); };
        check('Semana 1 aprobada y con foto: se publica', await titulo('2027-01-05') === '¿Dónde está la entrada?' && await visible(t.page, '.franja-local-foto img') && /#como-llegar$/.test(await t.page.getAttribute('[data-local="accion"]', 'href')));
        check('Semana 2 sin aprobar: conserva la última válida', await titulo('2027-01-13') === '¿Dónde está la entrada?');
        check('Semana 3 aprobada pero sin foto: conserva la última válida', await titulo('2027-01-20') === '¿Dónde está la entrada?');
        check('1 de febrero: la franja se retira', await titulo('2027-02-01') === '');
        await t.ir('sucursales/?fecha=2027-02-01');
        const tarjeta = await t.page.locator('.branch-card', { hasText: 'Haciendas' }).innerText();
        check('1 de febrero: el directorio conserva el enlace, sin el mensaje temporal', /Ver la sucursal/.test(tarjeta) && !/renovada/.test(tarjeta));
        await t.ir('sucursales/haciendas/?fecha=2027-02-01');
        check('1 de febrero: la ficha y su buscador siguen activos', await visible(t.page, '#sede-form') && await visible(t.page, '#como-llegar .primary-button'));
        check('Con fachada autorizada: «Así se ve la entrada»', /Así se ve la entrada/.test(await t.page.innerText('#como-llegar h2')) && /¿Es tu primera visita\?/.test(await t.page.innerText('#como-llegar')) && await visible(t.page, '[data-foto="fachada"] img'));
        await t.context.close();

        t = await abrir(b, base, { cambios: { 'bios-local.js': js => aprobar(js).replace('lab-hero.webp', 'no-existe.webp') } });
        await t.ir('sucursales/haciendas/'); await t.page.locator('#como-llegar').scrollIntoViewIfNeeded(); await t.page.waitForTimeout(500);
        check('Foto que no carga: sin hueco, vuelve «Cómo llegar a Haciendas»', !(await visible(t.page, '[data-foto="fachada"]')) && /Cómo llegar a Haciendas/.test(await t.page.innerText('#como-llegar h2')));
        await t.context.close();

        t = await abrir(b, base);
        await t.ir('?revisar=2');
        check('?revisar=2 en vista previa: borrador rotulado', /Borrador sin aprobar/.test(await t.page.innerText('#franja-local')) && /¿Hacen aquí mi radiografía\?/.test(await t.page.innerText('#franja-local h2')));
        await t.context.close();
    },

    async 'Fallas de carga: siempre hay un siguiente paso'(b, base) {
        const t = await abrir(b, base, { abortar: /assets\/(bios-horarios|estudios-data)\.js/ });
        await t.ir('sucursales/haciendas/');
        await t.page.fill('#sede-q', 'glucosa');
        await t.page.waitForSelector('[data-reintentar]');
        check('Sin horarios: mensaje, Reintentar y contacto', /No pudimos cargar los horarios\. Puedes intentarlo otra vez o escribirnos\./.test(await t.page.innerText('#sede-ayuda')) && await visible(t.page, '#sede-duda [data-contacto]') && await visible(t.page, '#como-llegar .primary-button'));
        await t.page.click('.bios-whatsapp-float');
        await t.page.waitForSelector('.gotilab [data-reintentar]');
        check('Gotilab sin datos: lo dice y deja la salida a WhatsApp', await visible(t.page, '.gotilab [data-salida]') && textoWa(await t.page.getAttribute('.gotilab [data-salida]', 'href')) === borrador('Haciendas'));
        await t.page.click('.gotilab [data-cerrar]');
        t.estado.cortar = false;
        await t.page.click('#sede-ayuda [data-reintentar]');
        await t.page.waitForSelector('#sede-opciones li');
        check('Reintentar: recupera la búsqueda', await t.page.locator('#sede-opciones li').count() > 1);
        await t.context.close();

        const s = await abrir(b, base, { abortar: /assets\/bios-gotilab\.js/ });
        await s.ir('sucursales/haciendas/');
        await s.page.evaluate(() => scrollTo(0, 700));
        const wa = await s.salir(s.page.locator('.bios-whatsapp-float'));
        check('Sin Gotilab: el botón flotante abre WhatsApp', wa.length === 1 && textoWa(wa[0]) === borrador('Haciendas'), wa);
        const ev = (await s.eventos()).filter(e => e.evento === 'salida_whatsapp');
        check('…y cuenta una sola salida', ev.length === 1, JSON.stringify(ev));
        await s.context.close();
    },

    async 'Gotilab en la vista previa'(b, base) {
        const t = await abrir(b, base, { invitar: true });
        await t.ir('sucursales/haciendas/');
        await t.page.waitForSelector('.gotilab-invita.is-open');
        check('Invitación: discreta y no tapa controles', await t.page.evaluate(() => { const r = document.querySelector('.gotilab-invita').getBoundingClientRect(); const c = document.querySelector('.sede-buscador').getBoundingClientRect(); return !(r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top); }));
        await t.page.click('.gotilab-invita [data-cerrar]');
        await t.ir('sucursales/haciendas/'); await t.page.waitForTimeout(1500);
        check('Invitación: al cerrarla no vuelve en la visita', !(await t.page.locator('.gotilab-invita').count()));
        const boton = t.page.locator('.bios-whatsapp-float');
        check('Un solo botón flotante', await boton.count() === 1);
        await boton.focus(); await t.page.keyboard.press('Enter');
        await t.page.waitForSelector('.gotilab-opciones button');
        const saludo = (await t.page.locator('.gotilab-bot').innerText()).trim();
        check('Bienvenida exacta en Haciendas', saludo === 'Hola, soy Gotilab, el asistente virtual de BIOS.\n¿Qué necesitas para tu visita a Haciendas?', saludo);
        const ops = await t.page.locator('.gotilab-opciones button').allInnerTexts();
        check('Opciones y salida humana exactas', ops.join('|') === 'Buscar un estudio|Ver horarios|Cómo llegar' && (await t.page.innerText('.gotilab [data-salida]')).trim() === ETIQUETA, ops);
        check('La transferencia se rotula como simulada', /Transferencia simulada/.test(await t.page.innerText('.gotilab footer')) && /Vista de prueba/.test(await t.page.innerText('.gotilab header')));
        const ultimo = async () => { await t.page.waitForTimeout(60); return (await t.page.locator('.gotilab-bot').last().innerText()); };
        const escribir = async x => { await t.page.fill('#gotilab-texto', x); await t.page.keyboard.press('Enter'); return ultimo(); };
        await t.page.click('.gotilab [data-id="llegar"]');
        check('Cómo llegar: Haciendas sin volver a preguntar, con mapa oficial', /Huehuetoca/.test(await ultimo()) && await t.page.getAttribute('.gotilab-opciones [data-llegar]', 'href') === MAPA.Haciendas);
        await t.page.click('.gotilab [data-id="horarios"]');
        check('Ver horarios: pregunta el estudio', /¿Cuál te pidieron\?/.test(await ultimo()));
        await t.page.click('.gotilab [data-id="servicio:usg"]');
        check('Horario de ultrasonido convencional con escaleras', /09:30–11:30/.test(await ultimo()) && /escaleras/.test(await ultimo()));
        let r = await escribir('¿Hacen tomografía de cráneo simple?');
        check('Chat: tomografía orienta a Cantú', /Cantú/.test(r), r);
        r = await escribir('quiero ver mis resultados');
        check('Chat: resultados sin inventar portal', /indicaciones que te dio tu sucursal/.test(r), r);
        r = await escribir('¿qué significa mi resultado de glucosa alto?');
        check('Chat: no interpreta', /No puedo diagnosticar ni interpretar/.test(r), r);
        const wa = await t.salir(t.page.locator('.gotilab [data-salida]'));
        check('Persona en un toque: borrador de Haciendas sin lo escrito', wa.length === 1 && textoWa(wa[0]) === borrador('Haciendas'), wa);
        const ev = await t.eventos();
        check('Medición: el chat no registra lo escrito', !/tomog|glucosa|resultado/i.test(JSON.stringify(ev)), JSON.stringify(ev));
        await t.page.keyboard.press('Escape');
        await t.page.focus('.bios-whatsapp-float');
        check('Sin errores', !t.errores.length, t.errores);
        await t.context.close();

        const m = await abrir(b, base, { ancho: 360, alto: 760 });
        await m.ir(''); await m.page.waitForTimeout(300); await m.page.click('.bios-whatsapp-float'); await m.page.waitForSelector('.gotilab-opciones button');
        const caja = await m.page.locator('.gotilab').boundingBox();
        check('360 px: el panel cabe y no tapa el encabezado', caja.x >= 0 && caja.width <= 360 && caja.y >= 64, JSON.stringify(caja));
        check('Inicio: bienvenida general', /¿Qué necesitas para tu visita\?/.test(await m.page.innerText('.gotilab-bot')) && textoWa(await m.page.getAttribute('.gotilab [data-salida]', 'href')) === GENERAL);
        await m.page.click('.gotilab [data-cerrar]');
        check('Cerrar devuelve el foco al botón', await m.page.evaluate(() => document.activeElement.classList.contains('bios-whatsapp-float')));
        await m.context.close();
    },

    async 'Sitio público: sin pruebas ni borradores'(b, base) {
        if (BASE) return console.log('  (se omite: necesita la copia local)');
        const t = await abrir(b, base, { publico: true, invitar: true });
        await t.ir('?revisar=2&fecha=2027-03-01'); await t.page.waitForTimeout(1500);
        check('Ignora ?revisar y ?fecha', /Así te recibimos en BIOS Haciendas/.test(await t.page.innerText('#franja-local h2')));
        check('Sin Gotilab: el botón flotante es WhatsApp directo', !(await t.page.locator('.gotilab-boton, .gotilab-invita').count()) && await t.page.getAttribute('.bios-whatsapp-float', 'aria-label') === ETIQUETA);
        const externos = [];
        t.page.on('request', q => { if (/vercel-insights|analytics|collect|_vercel/.test(q.url())) externos.push(q.url()); });
        await t.ir('sucursales/haciendas/');
        check('Medición apagada: nada sale del navegador', !externos.length, externos);
        for (const p of ['', 'sucursales/', 'sucursales/haciendas/', 'sucursales/tultepec/', 'promociones/?sucursal=tultepec']) {
            const html = await (await t.context.request.get(base + p)).text();
            check(`/${p}: sin ofertas ni avisos de prueba`, !/gratis|sin aprobar|Vista de prueba/i.test(html));
        }
        await t.context.close();
    },

    async 'Datos únicos: enlaces de mapa, textos y rutas'(b, base) {
        const leer = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
        const t = await abrir(b, base);
        await t.ir('');
        const sedes = await t.page.evaluate(() => window.BIOS.sucursales);
        const general = await t.page.evaluate(() => window.BIOS_LOCAL.datos.general);
        for (const f of ['index.html', 'sucursales/index.html']) {
            const enlaces = [...leer(f).matchAll(/mapsUrl: ['"](https:\/\/maps\.app\.goo\.gl\/\w+)/g)].map(m => m[1]).sort();
            check(`${f}: los seis mapas coinciden con bios-core.js`, enlaces.join() === sedes.map(s => s.maps).sort().join(), enlaces);
        }
        check('La franja publicada coincide con bios-local.js', Object.entries({ antes: 1, titulo: 1, texto: 1, accion: 1 }).every(([k]) => leer('index.html').includes(`data-local="${k}"`) && leer('index.html').includes(general[k])));
        for (const s of ['haciendas', 'tultepec']) {
            const html = leer(`sucursales/${s}/index.html`);
            check(`${s}: una canónica y datos estructurados sin horario inventado`, (html.match(/rel="canonical"/g) || []).length === 1 && !/openingHours/.test(html) && JSON.parse(html.match(/ld\+json">(.*?)<\/script>/)[1])['@graph'].length === 2);
        }
        check('Sitemap: fichas y promociones', ['sucursales/haciendas/', 'sucursales/tultepec/', 'promociones/'].every(u => leer('sitemap.xml').includes(`${PUBLICO}${u}<`)));
        const dias = await t.page.evaluate(() => window.BIOS_CAMPANA.datos.sedes.Haciendas.fechas.slice(0, 2).join());
        check('Campaña de la Mujer: Haciendas conserva 7 y 20 de enero', dias === '2027-01-07,2027-01-20', dias);
        await t.page.goto(`${base}prueba-asistente-7k3q9x/?sede=haciendas`); // esta página no usa el encabezado del sitio
        await t.page.waitForSelector('.msg.in');
        check('Simulador de WhatsApp con ?sede=haciendas: misma bienvenida', /¿Qué necesitas para tu visita a Haciendas\?/.test(await t.page.locator('.msg.in').first().innerText()));
        await t.context.close();
    },
};

(async () => {
    let base = BASE;
    if (!base) { await new Promise(r => server.listen(0, r)); base = `http://localhost:${server.address().port}/`; }
    const browser = await chromium.launch();
    // Tres recorridos a la vez: rápido sin saturar el equipo.
    const cola = Object.entries(PRUEBAS);
    await Promise.all([0, 1, 2].map(async () => {
        while (cola.length) {
            const [nombre, probar] = cola.shift();
            await probar(browser, base).catch(e => { fallas.push(`${nombre}: ${e.message.split('\n')[0]}`); console.log(`  ✗ ${nombre} → ${e.stack.slice(0, 600)}`); });
        }
    }));
    await browser.close();
    server.close();
    console.log(`\n${ok} pruebas correctas, ${fallas.length} con error`);
    fallas.forEach(f => console.log(` - ${f}`));
    process.exit(fallas.length ? 1 : 0);
})();
