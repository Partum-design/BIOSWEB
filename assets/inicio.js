// Portada del inicio: saludo según la hora, buscador con resultados y fotos del equipo que avanzan solas.
// Los precios y las sucursales salen del catálogo y de los horarios; aquí no se escribe ninguno a mano.
document.addEventListener('DOMContentLoaded', () => {
    const portada = document.getElementById('inicio');
    if (!portada || !window.BIOS) return;
    const B = window.BIOS;
    const $ = s => portada.querySelector(s);
    const quieto = matchMedia('(prefers-reduced-motion: reduce)');

    const hora = Number(window.BIOS_CAMPANA.ahoraMx(B.ahora()).hora.slice(0, 2));
    $('[data-saludo]').textContent = `${hora < 5 || hora >= 19 ? 'Buenas noches' : hora < 12 ? 'Buenos días' : 'Buenas tardes'}, te damos la bienvenida a BIOS`;

    // ── Buscador ────────────────────────────────────────────────────────
    const campo = $('input');
    const caja = $('.portada-resultados');
    const cerrar = () => { caja.hidden = true; };
    const liga = q => `servicios/?q=${encodeURIComponent(q)}`;

    function buscar() {
        const q = campo.value.trim();
        if (q.length < 2 || !window.BiosSearch || !window.BIOS_ESTUDIOS) return cerrar();
        const todos = window.BiosSearch.searchCatalog(q);
        const aqui = todos.filter(r => window.BIOS_BRANCHES.offers(r.item));
        const sugerencia = window.BiosSearch.suggestCatalog(q);
        caja.innerHTML = aqui.length
            ? aqui.slice(0, 4).map(({ item }) => `<a href="estudios/${item.s}/"><span><strong>${B.escapar(item.n)}</strong><small>${B.escapar(item.catLabel)}</small></span><b>${B.precio(item).replace(' MXN', '')}</b></a>`).join('')
                + `<a class="es-todo" href="${liga(q)}">${aqui.length === 1 ? 'Ver en el catálogo' : `Ver los ${aqui.length} resultados`}</a>`
            : todos.length
                ? `<p>Ese estudio lo hacemos en otra sucursal.</p><a class="es-todo" href="${liga(q)}">Ver dónde</a>`
                : `<p>No encontramos ese nombre. Revisa cómo viene en tu orden o escríbenos por WhatsApp.</p>${sugerencia ? `<a class="es-todo" href="${liga(sugerencia)}">Buscar «${B.escapar(sugerencia)}»</a>` : ''}`;
        caja.hidden = false;
    }
    campo.addEventListener('input', buscar);
    campo.addEventListener('focus', buscar);
    document.addEventListener('bios:branchchange', () => { if (!caja.hidden) buscar(); });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.portada-buscar')) cerrar(); });
    $('.portada-buscar').addEventListener('focusout', e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) cerrar(); });
    $('.portada-buscar').addEventListener('keydown', e => { if (e.key === 'Escape' && !caja.hidden) { e.preventDefault(); campo.focus(); cerrar(); } });

    // ── Fotos ───────────────────────────────────────────────────────────
    const fotos = $('.portada-fotos');
    const imagenes = [...fotos.querySelectorAll('.foto')];
    const pasos = [...fotos.querySelectorAll('.portada-paso')];
    const ficha = $('.portada-ficha');
    const pausa = $('.portada-pausa');
    let actual = 0;

    // «En 6 sucursales · desde $…»: solo cuenta las que hoy aparecen como disponibles.
    function detalle({ servicio, estudios }) {
        const sedes = B.servicio(servicio);
        const cuantas = sedes ? sedes.sedes.filter(s => s.e === 'si').length : 0;
        const precios = estudios ? (window.BIOS_ESTUDIOS || []).filter(i => i.cs === estudios || i.sv === estudios).map(i => i.price).filter(p => p > 0) : [];
        return [cuantas && `En ${cuantas} ${cuantas === 1 ? 'sucursal' : 'sucursales'}`, precios.length && `desde $${Math.min(...precios).toLocaleString('es-MX')}`].filter(Boolean).join(' · ');
    }

    function mostrar(n) {
        const antes = actual;
        actual = (n + pasos.length) % pasos.length;
        // La foto anterior se queda debajo mientras la nueva entra barriendo con el arco.
        if (antes !== actual) imagenes.forEach((x, i) => x.classList.toggle('es-antes', i === antes));
        const d = pasos[actual].dataset;
        imagenes.forEach((x, i) => { x.classList.toggle('es-actual', i === actual); });
        pasos.forEach((x, i) => x.setAttribute('aria-pressed', String(i === actual)));
        ficha.href = d.href;
        ficha.querySelector('strong').textContent = d.titulo;
        ficha.querySelector('small').textContent = detalle(d) || 'Ver precio y preparación';
    }

    function auto(si) {
        fotos.classList.toggle('es-auto', si);
        pausa.setAttribute('aria-label', si ? 'Pausar las fotos' : 'Reproducir las fotos');
        pausa.firstElementChild.className = `fa-solid ${si ? 'fa-pause' : 'fa-play'}`;
    }

    // El avance de la barra marca el tiempo: al terminar entra la siguiente foto.
    fotos.addEventListener('animationend', e => { if (e.animationName === 'portada-avance') mostrar(actual + 1); });
    pasos.forEach((p, i) => p.addEventListener('click', () => { auto(false); mostrar(i); }));
    pausa.addEventListener('click', () => auto(!fotos.classList.contains('es-auto')));

    // Se espera mientras alguien la mira de cerca o si la portada salió de la pantalla.
    const espera = { cerca: false, foco: false, fuera: false };
    const esperar = (causa, si) => { espera[causa] = si; fotos.classList.toggle('es-espera', Object.values(espera).some(Boolean)); };
    fotos.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') esperar('cerca', true); });
    fotos.addEventListener('pointerleave', () => esperar('cerca', false));
    ficha.addEventListener('focus', () => esperar('foco', ficha.matches(':focus-visible')));
    ficha.addEventListener('blur', () => esperar('foco', false));
    if ('IntersectionObserver' in window) new IntersectionObserver(([x]) => esperar('fuera', !x.isIntersecting)).observe(fotos);

    // Con ratón, la foto y la tarjeta se mueven apenas a distinta distancia y dan profundidad.
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
        portada.addEventListener('pointermove', e => {
            if (quieto.matches) return;
            fotos.style.setProperty('--px', (e.clientX / innerWidth - .5).toFixed(3));
            fotos.style.setProperty('--py', (e.clientY / innerHeight - .5).toFixed(3));
        }, { passive: true });
    }

    auto(!quieto.matches);
    mostrar(0);
    quieto.addEventListener('change', () => auto(!quieto.matches));
});
