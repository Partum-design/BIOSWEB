// Datos y reglas comunes del sitio y del asistente: contacto, precios y disponibilidad por sucursal.
// Todo lo que diga «cuánto cuesta», «dónde» o «a qué hora» debe pasar por aquí.
(() => {
    // Único contacto por WhatsApp del sitio. El borrador es fijo: nunca lleva estudios, nombres ni búsquedas.
    const contacto = {
        telefono: '525537285981',
        etiqueta: 'Quiero hablar con alguien en WhatsApp',
        borrador: 'Hola, vengo de la página de Laboratorios BIOS. Quiero hablar con alguien, por favor',
    };
    contacto.url = `https://wa.me/${contacto.telefono}?text=${encodeURIComponent(contacto.borrador)}`;

    const SEDES = { 'Cantú': 'Plaza Cantú', 'Joya': 'Plaza La Joya', 'Haciendas': 'Las Haciendas', 'Tepalcapa': 'Tepalcapa', 'Tepojaco': 'Tepojaco', 'Tultepec': 'Tultepec' };
    const sucursales = [
        { key: 'Cantú', name: 'Plaza Cantú', address: 'Av. Dr. Jiménez Cantú S/N, Centro Urbano, C.P. 54700', phone: '55-1113-2754', lat: 19.6695138, lng: -99.2095527 },
        { key: 'Joya', name: 'Plaza La Joya', address: 'Melchor Ocampo 31, Villas de Cuautitlán, C.P. 54857', phone: '55-5872-9277', lat: 19.6722043, lng: -99.1661641 },
        { key: 'Haciendas', name: 'Las Haciendas', address: 'Av. Huehuetoca S/N, Ex Hacienda de San Miguel, C.P. 54715', phone: '55-5817-3401', lat: 19.6866634, lng: -99.2099739 },
        { key: 'Tepalcapa', name: 'Tepalcapa', address: 'Av. Morelos 9, Luis Echeverría, C.P. 54753', phone: '55-2602-0764', lat: 19.6205274, lng: -99.2067493 },
        { key: 'Tepojaco', name: 'Tepojaco', address: 'Av. San Sebastián 56, Ejido de San Francisco Tepojaco, C.P. 54745', phone: '55-5391-8066', lat: 19.6481325, lng: -99.2585366 },
        { key: 'Tultepec', name: 'Tultepec', address: 'Plaza Tauro, Av. Joaquín Montenegro 95, C.P. 54960', phone: '55-9413-2041', lat: 19.6736413, lng: -99.1283153, isNew: true },
    ];
    const CONFIRMA = 'Confirma la disponibilidad antes de acudir';

    const ESTADOS = {
        si: 'Disponible',
        sin: 'Sin información',
        no: 'No disponible',
        fuera: 'Temporalmente fuera de servicio',
        cita: 'Previa cita',
        conf: 'Por confirmar',
        otra: 'Te atendemos en otra sucursal',
        campana: 'Con fechas de campaña',
    };
    const NO_ATIENDE = ['no', 'fuera', 'otra'];

    const escapar = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // «Consultar precio» nunca equivale a $0.
    const precio = item => item.price == null ? 'Consultar precio' : `$${item.price.toLocaleString('es-MX')} MXN`;

    function sumar(items) {
        const conPrecio = items.filter(i => i.price != null);
        return { total: conPrecio.reduce((s, i) => s + i.price, 0), conPrecio: conPrecio.length, porConsultar: items.length - conPrecio.length };
    }

    const lista = (partes, y = 'y') => partes.length < 2 ? partes.join('') : `${partes.slice(0, -1).join(', ')} ${y} ${partes[partes.length - 1]}`;

    function describir(sede, celda) {
        const horario = (celda.h || []).map(([dias, horas]) => dias === 'Por confirmar' ? `${horas} (por confirmar)` : `${dias} ${horas}`);
        const notas = [...(celda.n || [])];
        if (celda.e === 'sin') notas.push('Pregunta el horario antes de acudir');
        if (celda.e === 'otra') notas.push(`Pregunta en ${lista(celda.r.map(k => SEDES[k]), 'o')}; confirma allí antes de acudir`);
        return { sede, nombre: SEDES[sede], e: celda.e, estado: ESTADOS[celda.e], horario, notas, refiere: celda.r || [], atiende: !NO_ATIENDE.includes(celda.e) };
    }

    const horarios = () => window.BIOS_HORARIOS || { sedes: Object.keys(SEDES), servicios: {}, perfiles: {} };

    // Disponibilidad de un estudio en las seis sucursales. La ficha ya mandó sobre la matriz al importar.
    function disponibilidad(item) {
        const perfil = item.hp && horarios().perfiles[item.hp];
        return horarios().sedes.map(sede => {
            if (perfil) return describir(sede, perfil[sede]);
            // Servicio previo al lote vigente: solo se sabe dónde se ofrecía.
            return describir(sede, item.branches.includes(sede) ? { e: 'conf', n: [CONFIRMA] } : { e: 'no' });
        });
    }

    function servicio(id) {
        const fila = horarios().servicios[id];
        return fila && { id, nombre: fila.n, sedes: horarios().sedes.map(sede => describir(sede, fila.s[sede])) };
    }

    const servicios = () => Object.keys(horarios().servicios).map(servicio);
    const porClave = clave => (window.BIOS_ESTUDIOS || []).find(i => i.c === clave) || null;
    const corte = () => {
        const [a, m, d] = (horarios().corte || '').split('-').map(Number);
        const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        return a ? `${d} de ${meses[m - 1]} de ${a}` : '';
    };

    window.BIOS = { contacto, sucursales, SEDES, ESTADOS, CONFIRMA, escapar, precio, sumar, lista, disponibilidad, servicio, servicios, porClave, corte };
})();
