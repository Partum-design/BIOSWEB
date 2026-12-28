// Ficha de sucursal (sucursales/<sede>/): «¿Me puedo hacer este estudio aquí?», fotos, mapa y promociones del mes.
// Disponibilidad, precio y horario salen de bios-core.js; el buscador es el mismo del resto del sitio.
(() => {
    const B = window.BIOS;
    const L = window.BIOS_LOCAL;
    const PAGINA = window.BIOS_SEDE;
    const base = window.BIOS_BASE || './';
    const esc = B.escapar;
    const $ = id => document.getElementById(id);
    const corto = key => B.sucursales.find(s => s.key === key).corto;
    const ESCALERAS = /escaleras/i;

    let sede = PAGINA; // la que se está consultando; puede cambiarse sin salir de la página
    let elegido = null;
    let soloRx = false;
    let opciones = [];
    let activa = -1;

    // ── Contacto: una sola acción de WhatsApp con el texto aprobado ─────
    const boton = () => `<a class="primary-button bios-contacto" data-contacto target="_blank" rel="noopener" href="${esc(B.contactoDe(sede).url)}"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> <span>${esc(B.contacto.etiqueta)}</span></a>`;
    const ruta = key => `<a class="sede-enlace" data-llegar="${key}" target="_blank" rel="noopener" href="${B.sucursales.find(s => s.key === key).maps}"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> Cómo llegar a ${corto(key)}</a>`;

    function anunciar(texto) { $('sede-vivo').textContent = texto; }

    // ── Respuesta para un estudio en la sucursal elegida ────────────────
    const enMinuscula = t => t.charAt(0).toLowerCase() + t.slice(1);

    function veredicto(d) {
        const aqui = corto(d.sede);
        const confirma = d.notas.includes(B.CONFIRMA);
        if (d.e === 'si') return confirma ? `Tenemos horario para este estudio en ${aqui}. Confírmalo antes de venir.` : `Sí, lo hacemos en ${aqui}.`;
        if (d.e === 'cita') return `Lo hacemos en ${aqui} con cita.`;
        if (d.e === 'conf') return `Pregúntanos antes de venir a ${aqui}: este estudio está por confirmar.`;
        if (d.e === 'sin') return `Pregúntanos por este estudio antes de venir a ${aqui}.`;
        if (d.e === 'campana') return `Lo hacemos en ${aqui} en las fechas de la campaña.`;
        return d.e === 'fuera' ? `Por ahora no hacemos este estudio en ${aqui}.` : `No hacemos este estudio en ${aqui}.`;
    }

    function alternativas(todas, d) {
        const firmes = todas.filter(x => x.sede !== sede && ['si', 'cita', 'campana'].includes(x.e));
        const sugeridas = d.refiere.length ? firmes.filter(x => d.refiere.includes(x.sede)) : [];
        const otras = sugeridas.length ? sugeridas : firmes;
        const lista = otras.length ? otras : todas.filter(x => x.sede !== sede && ['conf', 'sin'].includes(x.e));
        if (!lista.length) return `<p>Te ayudamos a encontrar dónde hacerlo.</p>`;
        const nombres = lista.map(x => corto(x.sede));
        const pregunta = !otras.length ? `Pregunta en ${B.lista(nombres, 'o')} antes de ir.`
            : lista.length === 1 ? `Este estudio se realiza en ${nombres[0]}. ¿Te mostramos cómo llegar?`
                : `Este estudio se realiza en ${B.lista(nombres)}. ¿Cuál te queda mejor?`;
        return `<p>${pregunta}</p><div class="sede-otras-sedes">${lista.map(x => `<button type="button" class="secondary-button" data-ver-sede="${x.sede}">Ver ${corto(x.sede)}</button>`).join('')}</div>`;
    }

    function responder({ enfocar = false } = {}) {
        const caja = $('sede-respuesta');
        $('sede-duda').hidden = !!elegido;
        caja.hidden = !elegido;
        if (!elegido) { caja.innerHTML = ''; return; }
        const item = elegido;
        const todas = B.disponibilidad(item);
        const d = todas.find(x => x.sede === sede);
        const texto = veredicto(d);
        const escaleras = d.notas.some(n => ESCALERAS.test(n));
        const otras = d.notas.filter(n => n !== B.CONFIRMA && !ESCALERAS.test(n) && d.e !== 'otra' && d.e !== 'sin');
        const faltaHora = d.atiende && d.e !== 'campana' && !d.horario.length;
        const porConfirmar = faltaHora || d.notas.includes(B.CONFIRMA) || ['conf', 'sin'].includes(d.e);
        const datos = [['Precio', item.price == null ? 'Por confirmar' : B.precio(item)]];
        if (d.atiende) {
            if (d.e === 'campana') datos.push(['Fechas', `<a href="${base}mujer/#calendario">Ver fechas de la campaña</a>`, true]);
            else datos.push(['Horario de este estudio', d.horario.length ? d.horario.join('. ') : 'Por confirmar']);
            if (escaleras) datos.push(['Acceso', 'Se hace en la segunda planta y hay que subir escaleras. Si se te dificulta, escríbenos y revisamos opciones contigo.']);
            otras.forEach(n => datos.push(['Ten en cuenta', n]));
            datos.push(['Preparación', item.prep]);
            datos.push(['Resultados', item.dl === 'Consultar entrega' ? 'Pregunta cuándo se entregan' : `Entrega: ${enMinuscula(item.dl)}`]);
        }
        const ayuda = item.price == null ? 'Queremos darte el precio correcto. ¿Lo revisamos contigo?'
            : d.atiende && porConfirmar ? 'Antes de que vengas, te ayudamos a confirmar el horario de este estudio.'
                : item.cont || item.ext ? 'Confirma precio y disponibilidad con BIOS antes de venir.'
                    : '¿Tienes otra duda? Escríbele al equipo de BIOS.';
        caja.innerHTML = `
            <h3>${esc(item.n)}</h3>
            <p class="sede-clave">${esc(item.catLabel)} · Clave ${esc(item.c)}</p>
            <p class="sede-veredicto" data-estado="${d.atiende ? (porConfirmar ? 'confirmar' : 'si') : 'no'}">${esc(texto)}</p>
            ${d.atiende ? '' : alternativas(todas, d)}
            <dl>${datos.map(([t, v, html]) => `<div><dt>${t}</dt><dd>${html ? v : esc(v)}</dd></div>`).join('')}</dl>
            <p class="sede-ayuda-contacto">${ayuda}</p>
            <div class="sede-acciones">
                ${boton()}
                ${d.atiende ? ruta(sede) : ''}
                <a class="sede-enlace" href="${base}estudios/${item.s}/">Ver todo sobre este estudio</a>
            </div>`;
        B.medir('consulta_disponibilidad', sede);
        anunciar(`${item.n}. ${texto}`);
        if (enfocar) {
            caja.focus({ preventScroll: true });
            const r = caja.getBoundingClientRect();
            if (r.top < 130 || r.top > innerHeight * 0.6) scrollTo({ top: scrollY + r.top - 150, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        }
    }

    // ── Cambio de sucursal: explícito y conservando el estudio ──────────
    function cambiarSede(key, opts) {
        if (!B.SEDES[key]) return;
        sede = key;
        $('sede-select').value = key;
        document.querySelector('[data-sede-corto]').textContent = corto(key);
        document.dispatchEvent(new CustomEvent('bios:sede', { detail: { sede } }));
        if (elegido) responder(opts);
        else anunciar(`Consultas en ${corto(key)}.`);
    }

    // ── Buscador ────────────────────────────────────────────────────────
    const cargar = () => window.BIOS_BRANCHES.catalogo({ horarios: true }).then(() => !!(window.BIOS_ESTUDIOS && window.BiosSearch && window.BIOS_HORARIOS));
    const hallar = q => window.BiosSearch.searchCatalog(q).filter(r => !soloRx || r.item.catLabel === 'Rayos X');

    function ayuda(html) { $('sede-ayuda').innerHTML = html; }

    function cerrar() {
        opciones = [];
        activa = -1;
        $('sede-opciones').hidden = true;
        $('sede-opciones').innerHTML = '';
        $('sede-q').setAttribute('aria-expanded', 'false');
        $('sede-q').removeAttribute('aria-activedescendant');
    }

    function falloCarga() {
        cerrar();
        ayuda('No pudimos cargar los horarios. Puedes intentarlo otra vez o escribirnos. <button type="button" data-reintentar>Reintentar</button>');
    }

    function mostrarOpciones(resultados, q) {
        opciones = resultados.slice(0, 8).map(r => r.item);
        activa = -1;
        $('sede-opciones').innerHTML = opciones.map((i, n) => `<li role="option" id="sede-op-${n}" data-n="${n}" aria-selected="false"><strong>${esc(i.n)}</strong><small>${esc(i.catLabel)}${i.t === 'Paquete' ? ', paquete' : ''} · ${esc(i.c)}</small></li>`).join('');
        $('sede-opciones').hidden = !opciones.length;
        $('sede-q').setAttribute('aria-expanded', String(!!opciones.length));
        $('sede-q').removeAttribute('aria-activedescendant');
        if (opciones.length) {
            ayuda(resultados.length === 1 ? 'Elige el estudio para ver los detalles.'
                : `Hay ${resultados.length} opciones. Elige la que viene en tu orden${resultados.length > 8 ? ' o escribe más del nombre' : ''}.`);
        } else {
            const s = window.BiosSearch.suggestCatalog(q);
            ayuda(`No encontramos ese nombre. ¿Quieres que te ayudemos a identificarlo?${s ? ` <button type="button" data-sugerencia="${esc(s)}">Buscar «${esc(s)}»</button>` : ''}`);
        }
    }

    let turno = 0;
    async function buscar({ enviar = false } = {}) {
        const mio = ++turno;
        const q = $('sede-q').value.trim();
        if (elegido) { elegido = null; responder(); }
        if (!q) { cerrar(); ayuda(soloRx ? 'Escribe la parte del cuerpo. Por ejemplo, tórax o rodilla.' : 'Escríbelo como aparece en tu orden.'); return; }
        if (!window.BIOS_ESTUDIOS) ayuda('Buscando…');
        const listo = await cargar();
        if (mio !== turno) return;
        if (!listo) return falloCarga();
        const exactos = window.BiosSearch.exactMatches(q).filter(r => r.rank >= 4 && (!soloRx || r.item.catLabel === 'Rayos X'));
        // Con una sola coincidencia exacta se responde; si hay modalidades distintas, elige la persona.
        if (enviar && exactos.length === 1) return elegir(exactos[0].item);
        const r = hallar(q);
        if (enviar && r.length === 1) return elegir(r[0].item);
        mostrarOpciones(r, q);
    }

    function elegir(item) {
        turno++;
        elegido = item;
        $('sede-q').value = item.n;
        cerrar();
        ayuda('');
        responder({ enfocar: true });
    }

    function filtrarRx(si) {
        soloRx = si;
        $('sede-filtro').hidden = !si;
        $('sede-q').placeholder = si ? 'Tórax, rodilla, columna' : 'Biometría hemática';
    }

    function conectar() {
        const q = $('sede-q');
        const lista = $('sede-opciones');
        const vivo = Object.assign(document.createElement('p'), { id: 'sede-vivo', className: 'sr-only' });
        vivo.setAttribute('role', 'status');
        $('sede-form').after(vivo);

        q.addEventListener('focus', () => cargar(), { once: true });
        q.addEventListener('input', () => buscar());
        q.addEventListener('keydown', ev => {
            if (ev.key === 'Escape') return cerrar();
            if (!opciones.length || !['ArrowDown', 'ArrowUp'].includes(ev.key)) return;
            ev.preventDefault();
            activa = (activa + (ev.key === 'ArrowDown' ? 1 : activa < 0 ? 0 : -1) + opciones.length) % opciones.length;
            [...lista.children].forEach((li, n) => li.setAttribute('aria-selected', String(n === activa)));
            lista.children[activa].scrollIntoView({ block: 'nearest' });
            q.setAttribute('aria-activedescendant', `sede-op-${activa}`);
        });
        lista.addEventListener('mousedown', ev => ev.preventDefault());
        lista.addEventListener('click', ev => {
            const li = ev.target.closest('[data-n]');
            if (li) elegir(opciones[Number(li.dataset.n)]);
        });
        $('sede-form').addEventListener('submit', ev => {
            ev.preventDefault();
            if (activa >= 0) elegir(opciones[activa]);
            else buscar({ enviar: true });
        });
        $('sede-ayuda').addEventListener('click', ev => {
            const s = ev.target.closest('[data-sugerencia]');
            if (s) { q.value = s.dataset.sugerencia; q.focus(); buscar(); }
            if (ev.target.closest('[data-reintentar]')) { q.focus(); buscar({ enviar: true }); }
        });
        $('sede-select').addEventListener('change', ev => cambiarSede(ev.target.value));
        $('sede-respuesta').addEventListener('click', ev => {
            const b = ev.target.closest('[data-ver-sede]');
            if (b) cambiarSede(b.dataset.verSede, { enfocar: true });
        });
        $('sede-filtro').querySelector('button').addEventListener('click', () => { filtrarRx(false); q.focus(); buscar(); });
        document.querySelector('[data-buscar-rx]')?.addEventListener('click', ev => {
            ev.preventDefault();
            filtrarRx(true);
            q.value = '';
            buscar();
            $('estudio').scrollIntoView({ block: 'start' });
            q.focus({ preventScroll: true });
        });
    }

    // ── Sucursal guardada en el sitio: se avisa, nunca se cambia sola ───
    function avisoOtra() {
        const aviso = $('sede-aviso-otra');
        const guardada = window.BIOS_BRANCHES.selected();
        aviso.hidden = !guardada || guardada.key === PAGINA;
        if (aviso.hidden) return;
        const propia = { Haciendas: 1, Tultepec: 1 }[guardada.key];
        aviso.innerHTML = `Tu sucursal elegida es ${esc(guardada.corto)}. Aquí ves la información de ${esc(corto(PAGINA))}. ${propia ? `<a href="${base}sucursales/${guardada.slug}/">Ir a ${esc(guardada.corto)}</a>` : `<a href="${base}sucursales/">Ver todas las sucursales</a>`}`;
    }

    // ── Material autorizado: si falta o no carga, el espacio no existe ──
    function material() {
        document.querySelectorAll('[data-foto]').forEach(hueco => {
            const f = L.foto(PAGINA, hueco.dataset.foto);
            if (!f) return;
            const img = new Image(f.ancho, f.alto);
            img.alt = f.alt;
            img.decoding = 'async';
            if (hueco.dataset.foto !== 'recepcion') img.loading = 'lazy';
            const zona = hueco.closest('section');
            const conFoto = si => {
                hueco.hidden = !si;
                zona.classList.toggle('con-foto', si);
                const titulo = zona.querySelector('[data-foto-titulo]');
                if (titulo) {
                    titulo.dataset.original ||= titulo.textContent;
                    titulo.textContent = si ? titulo.dataset.fotoTitulo : titulo.dataset.original;
                    zona.querySelector('[data-foto-texto]').hidden = !si;
                }
            };
            img.addEventListener('error', () => { img.remove(); conFoto(false); }, { once: true });
            conFoto(true);
            hueco.append(img);
            img.src = base + f.src;
        });
        const v = L.recorrido(PAGINA);
        const hueco = document.querySelector('[data-recorrido]');
        if (v && hueco) {
            hueco.innerHTML = `<p>${esc(v.titulo)}</p><video controls playsinline preload="none" poster="${esc(base + v.portada)}"><source src="${esc(base + v.src)}" type="video/mp4"><track kind="captions" srclang="es" label="Español" src="${esc(base + v.subtitulos)}" default></video>`;
            hueco.hidden = false;
            hueco.querySelector('source').addEventListener('error', () => { hueco.hidden = true; });
        }
    }

    // El mapa es un apoyo en pantallas amplias; el botón «Cómo llegar» no depende de él.
    function mapa() {
        const caja = $('sede-mapa');
        if (L.foto(PAGINA, 'fachada') || !matchMedia('(min-width: 900px)').matches || !('IntersectionObserver' in window)) return;
        const io = new IntersectionObserver(e => {
            if (!e.some(x => x.isIntersecting)) return;
            io.disconnect();
            const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css' });
            const js = Object.assign(document.createElement('script'), { src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js' });
            js.onload = () => {
                caja.hidden = false;
                const punto = [Number(caja.dataset.lat), Number(caja.dataset.lng)];
                const m = window.L.map(caja, { scrollWheelZoom: false, dragging: false, zoomControl: false, doubleClickZoom: false, keyboard: false }).setView(punto, 15);
                const URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_';
                window.L.tileLayer(`${URL}Base/MapServer/tile/{z}/{y}/{x}`, { attribution: 'Tiles &copy; Esri', maxZoom: 16 }).on('tileload', () => caja.classList.add('listo')).addTo(m);
                window.L.tileLayer(`${URL}Reference/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 16 }).addTo(m);
                window.L.marker(punto, { interactive: false, keyboard: false, icon: window.L.divIcon({ className: 'sede-pin', html: '<i class="fa-solid fa-location-dot"></i>', iconSize: [34, 42], iconAnchor: [17, 40] }) }).addTo(m);
            };
            document.head.append(css, js);
        }, { rootMargin: '400px' });
        io.observe($('como-llegar'));
    }

    function esteMes() {
        const promos = L.promociones(PAGINA);
        const zona = $('este-mes');
        zona.hidden = !promos.length;
        if (!promos.length) return;
        zona.innerHTML = `<h2>${promos.some(p => p.esteMes) ? 'Este mes' : 'Próximamente'} en ${esc(corto(PAGINA))}</h2>${promos.map(p => L.tarjeta(p, base)).join('')}`;
    }

    document.addEventListener('DOMContentLoaded', () => {
        conectar();
        cambiarSede(PAGINA);
        anunciar('');
        avisoOtra();
        material();
        mapa();
        esteMes();
        if (B.RESULTADOS) {
            const r = document.querySelector('[data-resultados]');
            r.innerHTML = `¿Vienes por tus resultados? <a href="${esc(B.RESULTADOS)}">Puedes consultarlos aquí.</a>`;
            r.hidden = false;
        }
        // Quien elige otra sucursal en el encabezado la ve también aquí.
        document.addEventListener('bios:branchchange', ev => { avisoOtra(); if (ev.detail.branch) cambiarSede(ev.detail.branch.key); });
        B.medir('ficha_abierta', PAGINA);
        if (location.hash) document.querySelector(CSS.escape ? `#${CSS.escape(location.hash.slice(1))}` : location.hash)?.scrollIntoView();
    });
})();
