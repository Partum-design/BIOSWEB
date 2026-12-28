// Gotilab: conversación guiada dentro del botón flotante que ya existe. Hoy solo se activa en la vista previa
// (BIOS.gotilab). Responde con bios-asistente.js, el mismo motor y datos de la web; no guarda ni envía lo escrito.
(() => {
    const B = window.BIOS;
    const CARA = `<img src="${new URL('img/gotilab-cara.webp', document.currentScript.src)}" width="200" height="264" alt="" decoding="async">`;
    const esc = B.escapar;
    const formato = t => esc(t).replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>').replace(/_([^_\n]+)_/g, '<em>$1</em>').replace(/\n/g, '<br>');
    const visto = () => { try { return sessionStorage.getItem('bios_gotilab') === '1'; } catch (e) { return true; } }; // sin almacenamiento no se insiste
    const marcarVisto = () => { try { sessionStorage.setItem('bios_gotilab', '1'); } catch (e) { /* sin almacenamiento */ } };

    let boton, panel, invitacion, ctx;
    let visita = window.BIOS_SEDE || null; // sucursal de la página; se conserva en toda la conversación

    function montar(flotante) {
        boton = flotante;
        boton.classList.add('gotilab-boton');
        boton.setAttribute('aria-label', 'Abrir Gotilab, el asistente virtual de BIOS');
        boton.title = 'Gotilab, asistente virtual de BIOS';
        boton.setAttribute('role', 'button');
        boton.setAttribute('aria-expanded', 'false');
        boton.innerHTML = CARA;
        boton.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation(); // abre el chat: no cuenta como salida a WhatsApp
            abrir();
        });
        boton.addEventListener('keydown', event => {
            if (event.key !== ' ') return;
            event.preventDefault();
            abrir();
        });
        document.addEventListener('bios:sede', event => {
            if (visita === event.detail.sede) return;
            visita = event.detail.sede;
            if (ctx) ctx.sede = ctx.visita = visita;
            if (panel) actualizarSalida();
        });
        invitar();
    }

    // ── Invitación: una vez por visita, sin sonido y sin tapar nada que se pueda tocar ──
    function invitar() {
        if (visto() || document.querySelector('[data-aviso]')) return; // en el inicio ya saluda la ventana de bienvenida
        const espera = setInterval(() => {
            if (document.querySelector('.bios-preloader')) return;
            clearInterval(espera);
            setTimeout(mostrar, 900);
        }, 300);
        function mostrar() {
            if (panel || visto() || scrollY > 80) return;
            invitacion = document.createElement('div');
            invitacion.className = 'gotilab-invita';
            invitacion.innerHTML = `<button type="button" data-abrir>Hola, soy Gotilab.<br>¿Te ayudo con tu visita${visita ? ` a ${esc(corto(visita))}` : ''}?</button><button type="button" data-cerrar aria-label="Cerrar invitación"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>`;
            document.body.append(invitacion);
            const r = invitacion.getBoundingClientRect();
            const tapa = [...document.querySelectorAll('main :is(a, button, input, select, summary, h1, h2, h3, .sede-buscador, .franja-local-texto, .hero-proof-pills)')].some(el => {
                const c = el.getBoundingClientRect();
                return c.width && c.left < r.right && c.right > r.left && c.top < r.bottom && c.bottom > r.top;
            });
            if (tapa) { invitacion.remove(); invitacion = null; return; }
            invitacion.classList.add('is-open');
            invitacion.querySelector('[data-abrir]').addEventListener('click', abrir);
            invitacion.querySelector('[data-cerrar]').addEventListener('click', () => { quitar(); boton.focus(); });
            addEventListener('scroll', quitar, { passive: true, once: true });
            document.addEventListener('focusin', event => { if (event.target.matches('input, select')) quitar(); });
        }
    }

    function quitar() {
        if (!invitacion) return;
        marcarVisto();
        invitacion.remove();
        invitacion = null;
    }

    const corto = sede => B.sucursales.find(s => s.key === sede).corto;

    // ── Panel ───────────────────────────────────────────────────────────
    function crear() {
        panel = document.createElement('section');
        panel.className = 'gotilab';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', 'Gotilab, asistente virtual de BIOS');
        panel.innerHTML = `
            <header>
                ${CARA}
                <div><strong>Gotilab</strong><span>Asistente virtual de BIOS${B.vistaPrevia ? ' · Vista de prueba' : ''}</span></div>
                <button type="button" data-reiniciar aria-label="Empezar de nuevo"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>
                <button type="button" data-cerrar aria-label="Cerrar Gotilab"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
            </header>
            <div class="gotilab-charla" role="log" aria-live="polite" tabindex="0" aria-label="Conversación"></div>
            <form autocomplete="off">
                <label class="sr-only" for="gotilab-texto">Escribe tu pregunta</label>
                <input id="gotilab-texto" type="text" placeholder="Escribe el nombre del estudio" enterkeyhint="send" maxlength="200">
                <button type="submit" aria-label="Enviar"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button>
            </form>
            <footer>
                <a class="bios-contacto" data-salida target="_blank" rel="noopener"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> <span>${esc(B.contacto.etiqueta)}</span></a>
                <p>${B.vistaPrevia ? 'Transferencia simulada: ningún asesor recibe este chat. ' : ''}WhatsApp se abre con un mensaje listo y tú decides si lo envías.</p>
            </footer>`;
        document.body.append(panel);
        panel.querySelector('[data-cerrar]').addEventListener('click', cerrar);
        panel.querySelector('[data-reiniciar]').addEventListener('click', empezar);
        panel.addEventListener('keydown', event => { if (event.key === 'Escape') cerrar(); });
        panel.querySelector('form').addEventListener('submit', event => {
            event.preventDefault();
            const campo = panel.querySelector('input');
            const texto = campo.value.trim();
            if (!texto || !ctx) return;
            campo.value = '';
            persona(texto);
            bot(window.BiosAsistente.responder(texto, ctx));
        });
        panel.querySelector('.gotilab-charla').addEventListener('click', event => {
            const opcion = event.target.closest('button[data-id]');
            if (opcion) {
                persona(opcion.dataset.titulo);
                bot(window.BiosAsistente.pulsar(opcion.dataset.id, ctx));
            } else if (event.target.closest('[data-reintentar]')) empezar();
        });
    }

    function actualizarSalida() {
        panel.querySelector('[data-salida]').href = B.contactoDe(visita).url;
    }

    const charla = () => panel.querySelector('.gotilab-charla');

    function persona(texto) {
        charla().querySelectorAll('.gotilab-opciones').forEach(o => o.remove());
        charla().insertAdjacentHTML('beforeend', `<p class="gotilab-persona">${esc(texto)}</p>`);
    }

    function bot({ texto, opciones }) {
        // La salida a una persona está siempre abajo: no se repite como opción.
        const lista = opciones.filter(o => o.id !== 'contacto' && o.id !== 'abrir-whatsapp');
        charla().insertAdjacentHTML('beforeend', `<div class="gotilab-bot"><p>${formato(texto)}</p></div>
            ${lista.length ? `<div class="gotilab-opciones">${lista.map(o => o.href
                ? `<a href="${esc(o.href)}" target="_blank" rel="noopener"${o.llegar ? ` data-llegar="${esc(o.llegar)}"` : ''}>${esc(o.titulo)}</a>`
                : `<button type="button" data-id="${esc(o.id)}" data-titulo="${esc(o.titulo)}">${esc(o.titulo)}${o.desc ? `<small>${esc(o.desc)}</small>` : ''}</button>`).join('')}</div>` : ''}`);
        const ultimo = [...charla().querySelectorAll('.gotilab-bot')].pop();
        charla().scrollTop = ultimo.offsetTop - 12;
        actualizarSalida();
    }

    function empezar() {
        ctx = null;
        charla().innerHTML = '';
        actualizarSalida();
        window.BIOS_BRANCHES.asistente().then(listo => {
            if (!listo) {
                charla().innerHTML = '<div class="gotilab-bot"><p>No pudimos cargar los horarios. Puedes intentarlo otra vez o escribirnos.</p></div><div class="gotilab-opciones"><button type="button" data-reintentar>Reintentar</button></div>';
                return;
            }
            ctx = window.BiosAsistente.nuevo();
            const elegida = window.BIOS_BRANCHES.selected();
            ctx.visita = visita;
            ctx.sede = visita || (elegida && elegida.key) || null;
            ctx.momento = B.ahora();
            bot(window.BiosAsistente.pulsar('saludo', ctx));
        });
    }

    function abrir() {
        quitar();
        marcarVisto();
        const nuevo = !panel;
        if (nuevo) crear();
        panel.hidden = false;
        document.body.classList.add('gotilab-abierto');
        boton.setAttribute('aria-expanded', 'true');
        if (nuevo || !ctx) empezar();
        // En pantallas táctiles no se abre el teclado sin que la persona lo pida.
        (matchMedia('(pointer: fine)').matches ? panel.querySelector('input') : panel.querySelector('[data-cerrar]')).focus({ preventScroll: true });
    }

    function cerrar() {
        panel.hidden = true;
        document.body.classList.remove('gotilab-abierto');
        boton.setAttribute('aria-expanded', 'false');
        boton.focus({ preventScroll: true });
    }

    window.BiosGotilab = { montar, abrir };
})();
