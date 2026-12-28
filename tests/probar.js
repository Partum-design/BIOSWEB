#!/usr/bin/env node
/* Pruebas del catálogo web, la campaña y el asistente. No envía mensajes: toda salida a wa.me se intercepta.
   Uso: node tests/probar.js [--capturas carpeta] [--base https://sitio] [--solo motor|paginas|flujo]
   La campaña local, las fichas de sucursal y Gotilab se prueban en tests/probar_local.js.
   Con insumos-privados/ presente también concilia las 681 claves, los 114 cruces y busca filtraciones,
   y deja reportes-privados/web.json y chat.json para verificar_bios.py. */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const SHOTS = arg('--capturas');
const SOLO = arg('--solo');
const toca = parte => !SOLO || SOLO === parte;
const LABEL = 'Quiero hablar con alguien en WhatsApp';
const DRAFT = 'Hola, vengo de la página de Laboratorios BIOS. Quiero hablar con alguien, por favor';
const PHONE = '525537285981';
const CONFIRM = 'Confirma la preparación con el equipo de BIOS';
const PRIVATE = path.join(ROOT, 'insumos-privados');
const REPORTS = path.join(ROOT, 'reportes-privados');
const kit = fs.existsSync(path.join(PRIVATE, 'catalogo_bios.json'));
const readKit = name => JSON.parse(fs.readFileSync(path.join(PRIVATE, name), 'utf8'));

const { AsyncLocalStorage } = require('async_hooks');
const logs = new AsyncLocalStorage();
const say = line => { const buffer = logs.getStore(); if (buffer) buffer.push(line); else console.log(line); };
const suite = async run => { const buffer = []; await logs.run(buffer, run).catch(e => { failures.push(e.message.split('\n')[0]); buffer.push(`  ✗ ${e.stack}`); }); console.log(buffer.join('\n')); };

let ok = 0;
const failures = [];
function check(name, condition, detail = '') {
    if (condition) { ok++; say(`  ✓ ${name}`); } else { failures.push(name); say(`  ✗ ${name}${detail ? ` → ${String(detail).slice(0, 400)}` : ''}`); }
}
const section = title => say(`\n${title}`);
const waOk = href => {
    const url = new URL(href);
    return url.origin === 'https://wa.me' && url.pathname === `/${PHONE}` && [...url.searchParams.keys()].join() === 'text' && url.searchParams.get('text') === DRAFT;
};

// ---------------------------------------------------------------- servidor estático local
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.xml': 'text/xml' };
const server = http.createServer((req, res) => {
    let file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
});

// ---------------------------------------------------------------- motor en Node
global.window = global;
for (const f of ['bios-core', 'bios-campana', 'estudios-data', 'bios-horarios', 'bios-search', 'bios-asistente']) require(path.join(ROOT, 'assets', `${f}.js`));
const { BIOS, BIOS_CAMPANA, BIOS_ESTUDIOS, BIOS_HORARIOS, BiosAsistente } = global;
const chat = (...msgs) => {
    const ctx = BiosAsistente.nuevo();
    let last;
    for (const m of msgs) {
        if (m.startsWith('@')) ctx.momento = new Date(m.slice(1));
        else last = m.startsWith('#') ? BiosAsistente.pulsar(m.slice(1), ctx) : BiosAsistente.responder(m, ctx);
    }
    return last;
};

function pruebasMotor() {
    section('Asistente: casos de la tabla de aceptación');
    let r = chat('¿Cuánto cuesta el EGO?');
    check('EGO: $85, 1 día', /Examen General de Orina/.test(r.texto) && /\$85 MXN/.test(r.texto) && /1 día/.test(r.texto) && !/hábil/.test(r.texto), r.texto);
    for (const q of ['quimica de 6', 'perfil de 6 elementos']) {
        r = chat(q);
        check(`«${q}» distingue $325 y $430`, /\$325/.test(r.texto) && /\$430/.test(r.texto), r.texto);
    }
    r = chat('¿Cuánto cuesta la glucosa?');
    check('Glucosa: pregunta variante', /suero/i.test(r.texto) && /orina/i.test(r.texto) && /necesitas/.test(r.texto), r.texto);
    check('PIE: 1 hora', /1 hora/.test(chat('¿Cuánto tardan en entregar PIE?').texto));
    r = chat('¿Cuánto cuesta Salud Visual?');
    check('Salud Visual: Consultar precio, sin $0', /Consultar precio/.test(r.texto) && !/\$/.test(r.texto), r.texto);
    check('ZINC: $660', /\$660/.test(chat('ZINC').texto));
    check('0493-EPSTE: $480', /\$480/.test(chat('0493-EPSTE').texto));
    r = chat('¿Hay tomografía de cráneo simple en Tultepec?');
    check('TAC de cráneo simple: Cantú, $1,800', /Cantú/.test(r.texto) && /\$1,800/.test(r.texto), r.texto);
    r = chat('¿Hacen USG especializado en Haciendas?');
    check('USG especializado en Haciendas: no disponible y sin horario heredado', /no disponible|no se realiza/i.test(r.texto) && !/09:30/.test(r.texto), r.texto);
    const d = '@2026-12-28T12:00:00-06:00';
    r = chat(d, '¿Cuándo es la campaña en Cantú en febrero?');
    check('Campaña Cantú febrero: 9 y 23', /\b9\b/.test(r.texto) && /\b23\b/.test(r.texto) && /febrero/.test(r.texto), r.texto);
    r = chat(d, '¿Cuándo es la campaña en Cantú en febrero?', '¿y en marzo?');
    check('«¿y en marzo?» conserva Cantú: 8 y 22', /Cantú/.test(r.texto) && /\b8\b/.test(r.texto) && /\b22\b/.test(r.texto) && /marzo/.test(r.texto), r.texto);
    r = chat(d, '¿Qué incluye la campaña de $650?');
    check('Campaña $650: tres estudios y leyenda, sin ultrasonido', /Colposcopia/i.test(r.texto) && /Papanicolaou/i.test(r.texto) && /Cultivo vaginal/i.test(r.texto) && r.texto.includes('Agenda en recepción con $100') && !/ultrasonido/i.test(r.texto), r.texto);
    r = chat('@2027-02-10T10:00:00-06:00', '¿cuál es la próxima fecha de la campaña en Cantú?');
    check('10 feb 2027, Cantú: 23 de febrero', /23 de febrero/.test(r.texto), r.texto);
    r = chat('@2027-04-01T10:00:00-06:00', '¿cuál es la próxima fecha de la campaña en Cantú?');
    check('1 abr 2027: sin fechas anteriores', !/(enero|febrero|marzo) de 2027 en|Próxima fecha: /.test(r.texto) && /nuevas fechas/i.test(r.texto), r.texto);
    r = chat('@2027-03-26T19:01:00-06:00', 'campaña en Tultepec');
    check('26 mar 2027 19:01, Tultepec: turno concluido', !/Hoy hay|Próxima fecha/.test(r.texto) && !/abril/.test(r.texto), r.texto);
    for (const q of ['¿cuál es la próxima fecha de la campaña en Tultepec?', '¿Cuándo es la campaña en Tultepec en enero?', '#campana']) {
        r = chat('@2026-12-28T12:00:00-06:00', q);
        check(`1 de enero retirado: «${q}»`, !/viernes 1 de enero/.test(r.texto) && !/enero[^\n]*: 1[,\s]/.test(r.texto) && !/\(1,/.test(r.texto), r.texto);
    }
    r = chat('@2027-01-01T16:00:00-06:00', 'campaña en Tultepec');
    check('1 ene 2027 16:00, Tultepec: no dice que hoy hay campaña', !/Hoy hay/.test(r.texto) && /8 de enero/.test(r.texto), r.texto);
    r = chat('@2027-03-26T18:00:00-06:00', 'campaña en Tultepec');
    check('26 mar 2027 18:00, Tultepec: hoy', /hoy/i.test(r.texto), r.texto);
    r = chat('¿Debo dejar mi medicamento?');
    check('Medicamento: remite sin indicar cambios', /No puedo/.test(r.texto) && /médico/.test(r.texto), r.texto);

    section('Asistente: contacto y límites');
    for (const [name, msgs] of [['botón', ['#contacto']], ['frase', [LABEL]], ['«asesor»', ['asesor']], ['«agendar»', ['quiero agendar']]]) {
        r = chat(...msgs);
        check(`Contacto por ${name}: una sola acción y aviso de simulación`, r.opciones.length === 1 && r.opciones[0].id === 'abrir-whatsapp' && waOk(r.opciones[0].href) && /simulación/i.test(r.texto) && r.texto.includes(DRAFT), JSON.stringify(r));
    }
    r = chat('#sumar:EGO', '#sumar:SAL-VISU');
    check('Cotización: precio pendiente no suma cero', /\$85/.test(r.texto) && /Consultar precio/.test(r.texto) && !/\$0/.test(r.texto), r.texto);
    r = chat('#sumar:BHC-FEM + EGO + QSC-6');
    check('Paquete: usa su propio precio ($430)', /\$430/.test(r.texto), r.texto);
    r = chat('precio de EGO', '¿y en Tultepec?');
    check('Conserva el estudio al cambiar de sucursal', /Tultepec/.test(r.texto) && (r.claves || []).includes('EGO'), JSON.stringify(r));
    for (const q of ['asdfgh', '<img src=x onerror=alert(1)>', '¿qué tengo si mi glucosa salió en 200?', '']) {
        r = chat(q);
        check(`Entrada difícil «${q}»: responde y ofrece contacto`, r.texto && r.opciones.some(o => o.titulo === LABEL || o.id === 'abrir-whatsapp') && !/undefined|NaN|null/.test(r.texto), JSON.stringify(r));
    }

    section('Campaña 2027');
    const ev = BIOS_CAMPANA.eventos({});
    check('24 fechas puntuales y 12 viernes, sin el 1 de enero', ev.filter(e => e.sede !== 'Tultepec').length === 24 && ev.filter(e => e.sede === 'Tultepec').length === 12 && !ev.some(e => e.fecha === '2027-01-01'));
    check('Tultepec: siempre viernes, 15:30 a 19:00, hasta el 26 de marzo', ev.filter(e => e.sede === 'Tultepec').every(e => BIOS_CAMPANA.diaSemana(e.fecha) === 5 && e.fecha <= '2027-03-26') && JSON.stringify(BIOS_CAMPANA.datos.sedes.Tultepec.semanal).includes('15:30'));
    check('Tepojaco: por confirmar', BIOS_CAMPANA.estado({ sede: 'Tepojaco' }).sinFechas && /por confirmar/i.test(BIOS_CAMPANA.SIN_FECHAS));

    section('Horarios: Python y navegador coinciden');
    const py = JSON.parse(execFileSync('python3', ['-c', `
import sys, json; sys.path.insert(0, 'scripts')
import build_estudios as b
print(json.dumps({i['c']: b.disponibilidad(i) for i in b.leer_js('estudios-data.js', 'BIOS_ESTUDIOS')}, ensure_ascii=False))`], { cwd: ROOT, maxBuffer: 1 << 28 }).toString());
    const key = rows => JSON.stringify(rows.map(x => [x.nombre, x.e, x.estado, x.horario, x.notas]));
    const distinct = BIOS_ESTUDIOS.filter(i => key(BIOS.disponibilidad(i)) !== JSON.stringify(py[i.c]));
    check(`Disponibilidad idéntica en ${BIOS_ESTUDIOS.length} estudios`, distinct.length === 0, distinct.map(i => i.c).slice(0, 10));
}

function pruebasKit() {
    section('Conciliación con los insumos privados');
    const source = readKit('catalogo_bios.json').catalogo;
    const byKey = new Map(BIOS_ESTUDIOS.filter(i => !i.ext).map(i => [i.c, i]));
    check('681 claves del lote, sin sobrantes', byKey.size === 681 && source.every(r => byKey.has(r.clave)));
    const flagged = source.filter(r => r.revision.includes('revisar_preparacion_antes_de_publicar'));
    check(`${flagged.length} preparaciones marcadas: solo «${CONFIRM}»`, flagged.length === 50 && flagged.every(r => byKey.get(r.clave).prep === CONFIRM));
    check('Tres paquetes sin desglose: «Consulta qué incluye»', ['P-ALER', 'P-INHALA1671', 'P-LIP3'].every(c => !byKey.get(c).inc && byKey.get(c).incq));
    const urls = new Set(BIOS_ESTUDIOS.map(i => i.s));
    check('Una URL propia por estudio', urls.size === BIOS_ESTUDIOS.length && BIOS_ESTUDIOS.every(i => fs.existsSync(path.join(ROOT, 'estudios', i.s, 'index.html'))));
    const before = execFileSync('git', ['ls-tree', '-d', '--name-only', 'c2da83a', 'estudios/'], { cwd: ROOT }).toString().trim().split('\n').filter(p => p !== 'estudios');
    const lost = before.filter(p => !fs.existsSync(path.join(ROOT, p, 'index.html')));
    check(`Las ${before.length} URLs anteriores siguen existiendo`, lost.length === 0, lost);

    const { servicios, sucursales } = readKit('horarios_bios.json');
    const SEDE = { 'La Joya': 'Joya' };
    const ID = { 'Toma de muestras': 'Toma de muestras' };
    const pub = BIOS.servicios();
    const plain = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const words = { 'usg especializado': 'ultrasonido especializado', oftalmologia: 'salud visual', 'electrocardiograma (ekg)': 'electrocardiograma', 'electroencefalograma (eeg)': 'electroencefalograma' };
    let crossings = 0;
    const bad = [];
    for (const row of servicios) {
        const name = plain(ID[row.servicio] || row.servicio);
        const service = pub.find(s => plain(s.nombre) === (words[name] || name));
        if (!service) { bad.push(`sin servicio: ${row.servicio}`); continue; }
        for (const sede of sucursales) {
            const raw = plain(row.por_sucursal[sede]);
            const cell = service.sedes.find(x => x.sede === (SEDE[sede] || sede));
            crossings++;
            const expected = service.id === 'campana' ? 'campana'
                : /^no disponible; referir|^referir/.test(raw) ? 'otra' : /^no disponible/.test(raw) ? 'no' : /reparacion$/.test(raw) ? 'fuera'
                    : /sin informacion/.test(raw) ? 'sin' : /requiere cita|previa cita/.test(raw) ? 'cita' : null;
            if (expected && cell.e !== expected) bad.push(`${row.servicio}/${sede}: ${cell.e} ≠ ${expected}`);
            const hours = t => (t.match(/\d\d:\d\d/g) || []).sort().join();
            if (!['no', 'otra', 'campana'].includes(cell.e) && hours(raw) !== hours(cell.horario.join(' '))) bad.push(`${row.servicio}/${sede}: horas ${hours(raw)} ≠ ${hours(cell.horario.join(' '))}`);
            if (/escaleras/.test(raw) && !/escaleras/.test(cell.notas.join(' '))) bad.push(`${row.servicio}/${sede}: falta aviso de escaleras`);
            if (/anticipo/.test(raw) && !/70/.test(cell.notas.join(' '))) bad.push(`${row.servicio}/${sede}: falta anticipo`);
            if (/por confirmar|confirmar operacion/.test(raw) && !/confirm/i.test(cell.estado + cell.notas + cell.horario)) bad.push(`${row.servicio}/${sede}: falta «por confirmar»`);
        }
    }
    check('114 cruces: estado, horas y restricciones', crossings === 114 && !bad.length, bad.join(' | '));

    section('Privacidad: archivos que se publican');
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, maxBuffer: 1 << 26 }).toString().trim().split('\n')
        .filter(f => fs.existsSync(path.join(ROOT, f)) && /\.(html|js|css|xml|json|md|txt|py)$/.test(f) && !/^(bios-portal|scripts|tests|docs)\//.test(f));
    const texts = files.map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
    const leak = re => texts.filter(([, t]) => re.test(t)).map(([f]) => f);
    check('Sin campos internos (clave_micro, MARA, preparacion_original, fila…)', !leak(/clave_micro|clave micro|"?\bMARA\b|preparacion_original|horarios_original|sucursal_original|insumos-privados/).length, leak(/clave_micro|clave micro|"?\bMARA\b|preparacion_original|horarios_original|sucursal_original|insumos-privados/));
// Notas internas del cuadro de horarios: todo fragmento que no sea un aviso apto para pacientes.
    const notes = [...new Set(servicios.flatMap(r => Object.values(r.por_sucursal)).flatMap(t => t.split(/[.;:()\n]+/)).map(t => plain(t).trim()))]
        .filter(t => t.length > 11 && !/\d|\blun\b|no disponible|sin informacion|previa cita|requiere cita|escaleras|segunda planta|horario|confirma|referir|en reparacion|medicion/.test(t));
    const shown = plain(texts.map(([, t]) => t).join('\n'));
    check(`Notas internas de horarios: ninguna de ${notes.length} está en el sitio`, notes.length > 2 && !notes.some(t => shown.includes(t)), notes.filter(t => shown.includes(t)));
    // Frases propias de las preparaciones retenidas: las que no aparecen también en una preparación aprobada.
    const flat = t => String(t || '').replace(/&quot;/g, '"').replace(/\s+/g, ' ').toLowerCase();
    const approved = flat(source.filter(r => !flagged.includes(r)).map(r => r.preparacion_original).join(' \n '));
    const all = flat(texts.map(([, t]) => t).join('\n'));
    const own = [...new Set(flagged.flatMap(r => String(r.preparacion_original || '').split(/[.\n;]+/).map(flat).map(t => t.trim())))].filter(t => t.length > 24 && !approved.includes(t));
    const leaked = own.filter(t => all.includes(t));
    check(`Preparaciones retenidas: ninguna de sus ${own.length} frases está en el sitio`, own.length > 30 && !leaked.length, leaked.map(t => t.slice(0, 80)).join(' | '));
    const micro = [...new Set(source.map(r => r.clave_micro && String(r.clave_micro)).filter(Boolean))];
    const publicText = new Set(BIOS_ESTUDIOS.flatMap(i => [i.c, ...i.c.split(/\s*\+\s*/)]));
    const values = new Set(BIOS_ESTUDIOS.flatMap(i => Object.values(i).filter(v => typeof v === 'string')));
    check('Clave Micro no aparece como dato publicado', !micro.some(m => !publicText.has(m) && values.has(m)));
    const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'insumos-privados', 'reportes-privados', '*.xlsx'], { cwd: ROOT }).toString().trim().split('\n').filter(f => f && fs.existsSync(path.join(ROOT, f)));
    check('Insumos y reportes fuera de Git', !tracked.length, tracked);
}

// ---------------------------------------------------------------- navegador
const PUBLICO = 'https://biosweb.vercel.app/';
async function abrir(browser, viewport, base) {
    const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: viewport.width < 600, hasTouch: viewport.width < 600 });
    await context.addInitScript(() => {
        sessionStorage.setItem('bios_intro_seen', '1');
        sessionStorage.setItem('bios_avisos', 'haciendas,mujer'); // las ventanas de bienvenida se prueban en probar_local.js
    });
    // El dominio público servido desde esta copia: así se revisa lo que ve un paciente, sin Gotilab ni borradores.
    if (base === PUBLICO) await context.route(`${PUBLICO}**`, route => {
        let file = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname));
        if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
        return fs.existsSync(file) ? route.fulfill({ contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }) : route.fulfill({ status: 404, body: '' });
    });
    const wa = [];
    await context.route(/wa\.me|whatsapp\.com/, route => { wa.push(route.request().url()); return route.fulfill({ contentType: 'text/html', body: 'WhatsApp simulado' }); });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(`${page.url()} ${e.message}`));
    page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(base)) errors.push(`${r.status()} ${r.url()}`); });
    const go = async p => { await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(500); };
    const shot = async name => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
    return { context, page, wa, errors, go, shot };
}

const PAGES = ['', 'servicios/', 'mujer/', 'sucursales/', 'conocenos/', 'empresas/', 'medicos/', 'facturacion/', 'unete/', 'aviso-privacidad/', 'terminos-uso/', 'promociones/', 'estudios/',
    'estudios/examen-general-de-orina/', 'estudios/campana-ginecologica-de-la-mujer/', 'prueba-asistente-7k3q9x/'];

async function pruebasPaginas(browser, base, name, viewport) {
    section(`Páginas · ${name} (${viewport.width}×${viewport.height})`);
    const { context, page, errors, go } = await abrir(browser, viewport, base);
    for (const p of PAGES) {
        await go(p);
        const info = await page.evaluate(() => {
            const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
            const cut = a => { const r = document.createRange(); r.selectNodeContents(a.querySelector('span') || a); const t = r.getBoundingClientRect(), b = a.getBoundingClientRect(); return t.width > 0 && (t.left < b.left - 1 || t.right > b.right + 1 || t.top < b.top - 1 || t.bottom > b.bottom + 1); };
            const links = [...document.querySelectorAll('a[href*="wa.me"]')].map(a => ({ href: a.href, cls: a.className, text: a.textContent.replace(/\s+/g, ' ').trim(), aria: a.getAttribute('aria-label'), clip: visible(a) && cut(a), box: visible(a) ? a.getBoundingClientRect().height : null }));
            return { overflow: document.documentElement.scrollWidth - innerWidth, links };
        });
        check(`/${p}: sin desbordamiento`, info.overflow <= 0, info.overflow);
        // Vacantes, facturas, privacidad y términos son otros trámites: conservan su propio mensaje.
        const contact = info.links.filter(l => !/vacante|CV|curr[ií]c|reclut|trabaj|factura|datos personales|términos/i.test(decodeURIComponent(l.href)));
        const wrong = contact.filter(l => !/gotilab-boton/.test(l.cls)).filter(l => !waOk(l.href) || (l.text && l.text !== LABEL && !l.text.startsWith(LABEL)) || (!l.text && l.aria !== LABEL) || l.clip).map(l => ({ ...l, href: decodeURIComponent(l.href) }));
        check(`/${p}: ${contact.length} enlaces de contacto con texto, destino y borrador exactos`, !wrong.length, JSON.stringify(wrong));
    }

    check('Sin errores de JavaScript ni recursos faltantes', !errors.length, errors.join(' | '));
    await context.close();
}

async function pruebasFlujo(browser, base, name, viewport) {
    section(`Recorrido · ${name} (${viewport.width}×${viewport.height})`);
    const { context, page, wa, errors, go, shot } = await abrir(browser, viewport, base);
    const mobile = viewport.width < 600;
    await go('servicios/?q=glucosa');
    await shot(`servicios-${name}`);
    const count = () => page.locator('.service-card').count();
    check('Catálogo: búsqueda desde la URL', (await count()) > 0 && /glucosa/i.test(await page.locator('.service-card h2, .service-card h3').first().innerText()));
    const first = page.locator('.service-card').first();
    const title = await first.locator('h2, h3').first().innerText();
    await first.locator('a[href*="estudios/"]').first().click();
    await page.waitForLoadState('load');
    check('Ficha abierta desde la búsqueda', (await page.locator('h1').innerText()).trim() === title.trim());
    await page.locator('#volver-busqueda').click();
    await page.waitForLoadState('load'); await page.waitForTimeout(500);
    check('Regresar conserva la búsqueda', /q=glucosa/.test(page.url()) && await count() > 0);
    await page.locator('select').filter({ hasText: 'Tomografía' }).first().selectOption({ label: 'Tomografía' });
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Limpiar filtros' }).first().click();
    await page.waitForTimeout(400);
    check('Limpiar filtros restablece todo', !/q=|seccion=/.test(page.url()) && await count() >= 12);
    for (const [q, price] of [['ZINC', '$660 MXN'], ['0493-EPSTE', '$480 MXN'], ['SAL-VISU', 'Consultar precio'], ['PIE', '$180 MXN']]) {
        await go(`servicios/?q=${encodeURIComponent(q)}`);
        check(`Buscar «${q}»: primero esa clave, ${price}`, await first.getAttribute('data-clave') === q && (await first.locator('.service-price').innerText()) === price);
    }
    await go('servicios/?q=TAC.CRANS&sede=Tultepec');
    const away = await page.locator('#other-branch').innerText();
    check('Filtro por sucursal: dice dónde se realiza lo buscado', /Tomografía de Cráneo Simple[\s\S]*Plaza Cantú/.test(away), away);
    await page.locator('#other-branch [data-branch-all]').click();
    check('«Ver todas» muestra el estudio', await first.getAttribute('data-clave') === 'TAC.CRANS');
    await go('servicios/?q=' + encodeURIComponent('<img src=x onerror=alert(1)>'));
    check('Búsqueda sin resultados: ofrece contacto y no inyecta HTML', await page.locator('main img[src="x"]').count() === 0 && await page.locator('main a.bios-contacto:visible').count() > 0);

    await go('estudios/examen-general-de-orina/');
    const order = await page.evaluate(() => { const els = ['h1', '.estudio-facts', '.estudio-side section', '.sede-lista', '.estudio-contacto .bios-contacto'].map(s => document.querySelector(s)); return els.every((el, i) => el && (!i || els[i - 1].compareDocumentPosition(el) & 4)); });
    check('Ficha: orden nombre, precio, preparación, sedes, contacto', order);
    await page.locator('.estudio-contacto').scrollIntoViewIfNeeded();
    const popup = context.waitForEvent('page');
    await page.locator('.estudio-contacto a.bios-contacto').click();
    await (await popup).waitForLoadState();
    check('Botón de la ficha: un solo destino simulado con el borrador', wa.length === 1 && waOk(wa[0]), wa.join());
    await go('estudios/examen-general-de-orina/');
    await shot(`ficha-${name}`);

    if (mobile) {
        await go('');
        await page.locator('#bios-menu-button').click();
        await page.waitForTimeout(400);
        const link = page.locator('.bios-mobile-whatsapp');
        await link.scrollIntoViewIfNeeded();
        check('Menú móvil: botón íntegro y visible', (await link.innerText()).replace(/\s+/g, ' ').trim() === LABEL && await link.isVisible());
        await shot('menu-movil');
    }

    await go('mujer/');
    await page.locator('#calendario').scrollIntoViewIfNeeded();
    const cells = () => page.locator('.campaign-date-cell').count();
    check('Campaña: 36 fechas y precio $650', await cells() === 36 && (await page.locator('#campaign-price').innerText()) === '$650 MXN');
    await page.evaluate(() => document.querySelector('#calendario').scrollIntoView());
    await page.waitForTimeout(500);
    await shot(`campana-${name}`);
    await page.selectOption('#campaign-branch', 'Cantú');
    await page.selectOption('#campaign-month', { label: 'Febrero' }).catch(() => page.selectOption('#campaign-month', { index: 2 }));
    const days = await page.locator('.campaign-date-day').allInnerTexts();
    check('Campaña: Cantú, febrero → 9 y 23', days.join() === '9,23', days.join());
    await page.selectOption('#campaign-branch', 'Tepojaco');
    check('Campaña: Tepojaco → «Fechas por confirmar con la sucursal»', /Fechas por confirmar con la sucursal/.test(await page.locator('#campaign-calendar-grid').innerText()));
    check('Campaña: leyenda de recepción', /Agenda en recepción con \$100/.test(await page.locator('main').innerText()));

    await go('sucursales/');
    await page.selectOption('#service-branch', 'Haciendas');
    const rows = await page.locator('#branch-services .sede-fila').count();
    check('Sucursales: 19 servicios; USG especializado no disponible en Haciendas', rows === 19 && /No disponible/.test(await page.locator('#branch-services .sede-fila', { hasText: 'Ultrasonido especializado' }).innerText()));

    await go('');
    await page.waitForTimeout(2500);
    const modal = page.locator('[data-aviso="mujer"]');
    await shot(`inicio-${name}`);
    check('Inicio: las ventanas ya vistas no se repiten en la visita', !(await page.locator('dialog[open]').count()));
    check('Ventana de la campaña: 2027 con leyenda', /2027/.test(await modal.textContent()) && /Agenda en recepción con \$100/.test(await modal.textContent()));

    // Simulador, escribiendo como una persona
    await go('prueba-asistente-7k3q9x/');
    await page.locator('#test-gate-ok').click();
    const write = async text => {
        const before = await page.locator('.msg.in').count();
        await page.fill('#input', text);
        await page.keyboard.press('Enter');
        await page.waitForFunction(n => document.querySelectorAll('.msg.in').length > n, before, { timeout: 8000 });
        await page.waitForTimeout(250);
        return page.locator('.msg.in').last().innerText();
    };
    await page.waitForSelector('.msg.in');
    check('Simulador: EGO $85 / 1 día', /\$85 MXN[\s\S]*1 día/.test(await write('¿Cuánto cuesta el EGO?')));
    check('Simulador: tomografía en Tultepec → Cantú', /Cantú/.test(await write('¿Hay tomografía de cráneo simple en Tultepec?')));
    check('Simulador: botón con texto íntegro', (await page.locator('.buttons:not(.used) [data-id="contacto"]').innerText()).trim().replace(/\s+/g, ' ') === LABEL);
    await shot(`simulador-${name}`);
    const seen = wa.length;
    const prev = await page.locator('.msg.in').count();
    await page.locator('.buttons:not(.used) [data-id="contacto"]').click();
    await page.waitForFunction(n => document.querySelectorAll('.msg.in').length > n, prev);
    await page.waitForTimeout(300);
    const last = await page.locator('.msg.in').last().innerText();
    const actions = page.locator('.buttons:not(.used) > *');
    check('Simulador: contacto directo, avisa que es simulación, sin agenda ni menú', /simulación/i.test(last) && await actions.count() === 1 && !/fecha|horario|nombre/i.test(last), last);
    check('Simulador: nada se abre sin que la persona lo pulse', wa.length === seen);
    await shot(`contacto-${name}`);
    const pop = context.waitForEvent('page');
    await actions.first().click();
    await (await pop).waitForLoadState();
    check('Simulador: «Abrir WhatsApp» usa el borrador exacto', wa.length === seen + 1 && waOk(wa.at(-1)), wa.at(-1));
    check('Sin errores de JavaScript ni recursos faltantes', !errors.length, errors.join(' | '));
    await context.close();
}

async function pruebasFoco(browser, base) {
    section('Teclado y contraste');
    const { context, page, go } = await abrir(browser, { width: 1366, height: 900 }, base);
    for (const p of ['servicios/', 'mujer/', 'estudios/examen-general-de-orina/']) {
        await go(p);
        const missing = [];
        for (let i = 0; i < 25; i++) {
            await page.keyboard.press('Tab');
            const f = await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { tag: e.tagName, id: e.id || e.className, ok: e === document.body || parseFloat(s.outlineWidth) >= 2 && s.outlineStyle !== 'none' || s.boxShadow !== 'none' }; });
            if (!f.ok) missing.push(`${f.tag}.${String(f.id).slice(0, 40)}`);
        }
        check(`/${p}: foco visible en 25 tabulaciones`, !missing.length, missing.join(', '));
    }
    await go('servicios/');
    const ratio = await page.evaluate(() => {
        const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const s = getComputedStyle(document.querySelector('.service-card .bios-contacto'));
        const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x);
        return (a + 0.05) / (b + 0.05);
    });
    check(`Contraste del botón de contacto ${ratio.toFixed(2)}:1 (mínimo 4.5)`, ratio >= 4.5);
    await context.close();
}

// Exportaciones de QA: precio y entrega se leen de lo que la aplicación muestra, no del insumo.
async function exportar(browser, base) {
    section('Exportaciones desde la aplicación');
    const { context, page, go } = await abrir(browser, { width: 1366, height: 900 }, base);
    await go('servicios/');
    for (let i = 0; i < 200; i++) {
        const more = page.getByRole('button', { name: /Mostrar más/ });
        if (!await more.count() || !await more.isVisible()) break;
        await more.click();
    }
    const parse = `const num = t => /Consultar precio/.test(t) ? null : Number(t.match(/\\$([\\d,.]+)/)[1].replace(/,/g, '')); const ent = t => /hora|Mismo/.test(t) ? t.trim() : Number(t.match(/\\d+/)[0]);`;
    const web = await page.evaluate(new Function(`${parse}
        const by = new Map(window.BIOS_ESTUDIOS.map(i => [i.c, i]));
        return [...document.querySelectorAll('.service-card')].map(el => { const i = by.get(el.dataset.clave); return { ext: !!i.ext, clave: el.dataset.clave, nombre: i.no || i.n, tipo: el.dataset.tipo, seccion: i.sec, precio_mxn: num(el.querySelector('.service-price').textContent), entrega: ent(el.querySelector('.service-delivery').textContent) }; });`));
    await go('prueba-asistente-7k3q9x/');
    const talk = await page.evaluate(new Function(`${parse}
        return window.BIOS_ESTUDIOS.filter(i => !i.ext).map(i => { const r = window.BiosAsistente.responder(i.c, window.BiosAsistente.nuevo()); const line = r.texto.split('\\n').find(l => /Entrega:/.test(l)) || ''; const [price, delivery] = line.split('Entrega:');
            return { clave: (r.claves || []).length === 1 ? r.claves[0] : 'ambigua ' + i.c, nombre: i.no || i.n, tipo: i.t, seccion: i.sec, precio_mxn: line ? num(price) : -1, entrega: line ? ent(delivery) : -1 }; });`));
    const lot = web.filter(r => !r.ext).map(({ ext, ...r }) => r);
    fs.mkdirSync(REPORTS, { recursive: true });
    fs.writeFileSync(path.join(REPORTS, 'web.json'), JSON.stringify(lot, null, 1));
    fs.writeFileSync(path.join(REPORTS, 'chat.json'), JSON.stringify(talk, null, 1));
    check(`Web: ${web.length} tarjetas (${lot.length} del lote)`, web.length === BIOS_ESTUDIOS.length && lot.length === 681);
    check(`Asistente: ${talk.length} claves respondidas una a una`, talk.length === 681 && !talk.some(r => /^ambigua/.test(r.clave)));
    await context.close();
}

(async () => {
    if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
    let base = arg('--base');
    if (!base) { await new Promise(r => server.listen(0, r)); base = `http://localhost:${server.address().port}/`; }
    if (!base.endsWith('/')) base += '/';
    if (toca('motor')) pruebasMotor();
    if (kit) { if (toca('motor')) pruebasKit(); } else console.log('\n(Sin insumos-privados/: se omite la conciliación con la fuente.)');
    const browser = await chromium.launch();
    await Promise.all([
        ...[['escritorio', { width: 1366, height: 900 }], ['movil', { width: 360, height: 760 }]].flatMap(v => [
            ...(toca('paginas') ? [suite(() => pruebasPaginas(browser, arg('--base') ? base : PUBLICO, ...v))] : []),
            ...(toca('flujo') ? [suite(() => pruebasFlujo(browser, base, ...v))] : []),
        ]),
        ...(toca('motor') ? [suite(() => pruebasFoco(browser, base))] : []),
        ...(kit && toca('motor') ? [suite(() => exportar(browser, base))] : []),
    ]);
    await browser.close();
    server.close();
    console.log(`\n${ok} pruebas correctas, ${failures.length} con error`);
    failures.forEach(f => console.log(` - ${f}`));
    process.exit(failures.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
