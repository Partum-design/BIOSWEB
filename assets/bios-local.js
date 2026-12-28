// Campaña «Así te recibimos en BIOS Haciendas». Para actualizarla solo se edita LOCAL; guía en docs/HACIENDAS.md.
// Un texto semanal o una foto se muestran únicamente cuando BIOS los aprueba (aprobada / autorizada: true).
(() => {
    const LOCAL = {
        sede: 'Haciendas',
        activa: true,        // false retira la campaña; la página de la sucursal y sus enlaces siguen funcionando
        hasta: '2027-01-31', // último día con los mensajes temporales
        general: {
            antes: 'Conoce nuestra sucursal renovada',
            titulo: 'Así te recibimos en BIOS Haciendas',
            texto: '¿Ya tienes tu orden? Antes de salir de casa, te ayudamos a revisar qué estudios hacemos aquí, cuánto cuestan y a qué hora puedes venir.',
            accion: 'Ver estudios en Haciendas',
            ir: 'estudio',
        },
        // Una semana reemplaza a la versión general cuando está aprobada y existe el material que nombra.
        semanas: [
            { desde: '2027-01-01', material: 'fachada', aprobada: false, titulo: '¿Dónde está la entrada?', texto: 'Mira la fachada y el camino de la calle a la recepción antes de salir de casa.', accion: 'Cómo llegar a Haciendas', ir: 'como-llegar' },
            { desde: '2027-01-11', material: 'rayosx', aprobada: false, titulo: '¿Hacen aquí mi radiografía?', texto: 'Dinos qué radiografía viene en tu orden y te ayudamos a confirmar si la hacemos en Haciendas y en qué horario.', accion: 'Consultar mi radiografía', ir: 'rayos-x' },
            { desde: '2027-01-18', material: 'recepcion', aprobada: false, titulo: '¿A qué hora me pueden atender?', texto: 'Cada estudio tiene su propio horario. Busca el tuyo antes de venir.', accion: 'Ver horarios por estudio', ir: 'estudio' },
            { desde: '2027-01-25', material: 'equipo', aprobada: false, titulo: '¿Con quién puedo resolver una duda?', texto: 'Escríbele al equipo de BIOS. Te ayudamos a revisar tu orden antes de que salgas.', accion: 'Hablar con el equipo', ir: 'contacto' },
        ],
        // { src: 'assets/img/haciendas-recepcion.webp', alt: '…', ancho: 1200, alto: 900, autorizada: true }
        fotos: {
            Haciendas: { recepcion: null, fachada: null, rayosx: null, equipo: null },
            Tultepec: { fachada: null },
        },
        // { src: 'assets/video/….mp4', portada: 'assets/img/….webp', subtitulos: 'assets/video/….vtt', titulo: '…', autorizada: true }
        recorrido: { Haciendas: null, Tultepec: null },
    };

    const C = () => window.BIOS_CAMPANA;
    const hoy = momento => C().ahoraMx(momento || window.BIOS.ahora()).fecha;
    const foto = (sede, cual) => { const f = (LOCAL.fotos[sede] || {})[cual]; return f && f.autorizada ? f : null; };
    const recorrido = sede => { const v = LOCAL.recorrido[sede]; return v && v.autorizada ? v : null; };
    const vigente = momento => LOCAL.activa && hoy(momento) <= LOCAL.hasta;

    // Lo que se destaca hoy: la última semana aprobada que ya empezó o, si no hay, la versión general.
    // «?revisar=1» a «?revisar=4» enseña un borrador, solo en la vista previa. null: la campaña terminó.
    function destacado(momento) {
        if (!vigente(momento)) return null;
        const revisar = window.BIOS.vistaPrevia && LOCAL.semanas[Number(window.BIOS.parametro('revisar')) - 1];
        if (revisar) return { ...LOCAL.general, ...revisar, antes: 'BIOS Haciendas', borrador: true };
        const semana = LOCAL.semanas.filter(s => s.aprobada && s.desde <= hoy(momento) && foto(LOCAL.sede, s.material)).pop();
        return semana ? { ...LOCAL.general, ...semana, antes: 'BIOS Haciendas' } : LOCAL.general;
    }

    // Promociones que se pueden enseñar hoy en una sucursal. Lo vencido nunca sale de aquí.
    // Hoy la única con fechas publicadas es la Campaña de la Mujer; su calendario vive en bios-campana.js.
    function promociones(sede, momento) {
        const m = momento || window.BIOS.ahora();
        const estado = C().estado({ sede, momento: m });
        if (estado.sinFechas || estado.agotada) return [];
        const mesActual = estado.ahora.fecha.slice(0, 7);
        const quedan = mes => C().eventos({ sede, mes }).filter(e => C().situacion(e, estado.ahora) !== 'pasada');
        const esteMes = quedan(mesActual).length > 0;
        const mes = esteMes ? mesActual : estado.proxima.fecha.slice(0, 7);
        const semanal = C().datos.sedes[sede].semanal || null;
        return [{ id: 'mujer', titulo: C().datos.titulo, clave: C().datos.clave, recepcion: C().datos.recepcion, esteMes, mes, fechas: quedan(mes), semanal, aviso: C().sinCampana({ sede, mes, momento: m }) }];
    }

    // Tarjeta compartida por la página de la sucursal y /promociones.
    function tarjeta(p, base) {
        const B = window.BIOS;
        const dias = p.fechas.map(f => Number(f.fecha.slice(8)));
        const cuando = `${p.semanal ? `${p.semanal.texto} de ${C().nombreMes(p.mes)}` : `${B.lista(dias.map(String))} de ${C().nombreMes(p.mes)}`}`;
        return `<article class="promo">
            <p class="promo-fechas">${cuando}</p>
            <div>
                <h3>${B.escapar(p.titulo)}</h3>
                <p>${p.semanal ? `De ${p.semanal.inicio} a ${p.semanal.fin}. ` : 'Confirma el horario con la sucursal. '}${p.aviso ? `${p.aviso} ` : ''}${B.escapar(p.recepcion)}.</p>
                <a class="sede-enlace" href="${base}mujer/">Ver qué incluye, precio y preparación</a>
            </div>
        </article>`;
    }

    // Franja del inicio. El texto general ya viene en la página; aquí se cambia por la semana aprobada,
    // se muestra la de Tultepec a quien eligió esa sucursal y se retira al terminar la campaña.
    function franja() {
        const B = window.BIOS;
        const todas = [...document.querySelectorAll('[data-franja]')];
        if (!todas.length) return;
        const local = todas.find(f => f.dataset.franja === LOCAL.sede);
        const d = destacado();
        if (d && d !== LOCAL.general) {
            ['antes', 'titulo', 'texto', 'accion'].forEach(k => { local.querySelector(`[data-local="${k}"]`).textContent = d[k]; });
            local.querySelector('[data-local="accion"]').hash = d.ir;
            if (d.borrador) local.querySelector('[data-local="antes"]').textContent += ' · Borrador sin aprobar';
        }
        const f = d && foto(LOCAL.sede, d.material || 'recepcion');
        if (f) {
            const gotilab = local.querySelector('[data-local="gotilab"]');
            const figura = Object.assign(document.createElement('div'), { className: 'franja-local-foto' });
            const img = Object.assign(new Image(f.ancho, f.alto), { alt: f.alt, loading: 'lazy', decoding: 'async', src: f.src });
            img.addEventListener('error', () => figura.replaceWith(gotilab), { once: true });
            figura.append(img);
            gotilab.replaceWith(figura);
        }
        const mostrar = () => {
            const elegida = window.BIOS_BRANCHES.selected();
            const sede = !d ? null : elegida && todas.some(x => x.dataset.franja === elegida.key) ? elegida.key : LOCAL.sede;
            todas.forEach(x => { x.hidden = x.dataset.franja !== sede; });
        };
        mostrar();
        document.addEventListener('bios:branchchange', mostrar);
        if (!('IntersectionObserver' in window)) return;
        const io = new IntersectionObserver(entradas => entradas.forEach(x => {
            if (!x.isIntersecting) return;
            io.unobserve(x.target);
            B.medir('modulo_visible', x.target.dataset.franja);
        }), { threshold: 0.5 });
        todas.forEach(x => io.observe(x));
    }

    if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', franja);

    window.BIOS_LOCAL = { datos: LOCAL, foto, recorrido, vigente, destacado, promociones, tarjeta };
})();
