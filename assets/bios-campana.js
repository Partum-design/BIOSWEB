// Campaña de la Mujer. Para publicar el siguiente periodo solo se edita CAMPANA:
// fechas locales AAAA-MM-DD por sucursal y, si aplica, una regla semanal con inicio y fin.
(() => {
    const CAMPANA = {
        clave: 'COLPO', // precio e incluidos salen de este paquete del catálogo
        titulo: 'Campaña de la Mujer 2027',
        periodo: 'enero a marzo de 2027',
        recepcion: 'Agenda en recepción con $100',
        meses: ['2027-01', '2027-02', '2027-03'],
        sedes: {
            'Cantú': { fechas: ['2027-01-11', '2027-01-25', '2027-02-09', '2027-02-23', '2027-03-08', '2027-03-22'] },
            'Joya': { fechas: ['2027-01-08', '2027-01-22', '2027-02-04', '2027-02-19', '2027-03-05', '2027-03-19'] },
            'Haciendas': { fechas: ['2027-01-07', '2027-01-20', '2027-02-03', '2027-02-13', '2027-03-03', '2027-03-17'] },
            'Tepalcapa': { fechas: ['2027-01-05', '2027-01-18', '2027-02-02', '2027-02-16', '2027-03-02', '2027-03-16'] },
            // dia: 0 domingo … 5 viernes. La regla vale solo entre «desde» y «hasta»; «excepto» quita días sueltos.
            'Tultepec': { semanal: { dia: 5, texto: 'Todos los viernes', desde: '2027-01-01', hasta: '2027-03-31', inicio: '15:30', fin: '19:00', excepto: ['2027-01-01'] } },
            'Tepojaco': {},
        },
    };

    const ZONA = 'America/Mexico_City';
    const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    const SIN_FECHAS = 'Fechas por confirmar con la sucursal';

    // Las fechas son locales de México; se operan como texto para que no las mueva la zona del visitante.
    const utc = fecha => new Date(`${fecha}T00:00:00Z`);
    const diaSemana = fecha => utc(fecha).getUTCDay();

    function ahoraMx(momento = new Date()) {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
            timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        }).formatToParts(momento).map(x => [x.type, x.value]));
        return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
    }

    function fechasDe(sede) {
        const datos = CAMPANA.sedes[sede] || {};
        const eventos = (datos.fechas || []).map(fecha => ({ sede, fecha }));
        if (datos.semanal) {
            const r = datos.semanal;
            for (let d = utc(r.desde); d <= utc(r.hasta); d.setUTCDate(d.getUTCDate() + 1)) {
                const fecha = d.toISOString().slice(0, 10);
                if (d.getUTCDay() === r.dia && !(r.excepto || []).includes(fecha)) eventos.push({ sede, fecha, inicio: r.inicio, fin: r.fin });
            }
        }
        return eventos;
    }

    function eventos({ sede, mes } = {}) {
        return (sede ? [sede] : Object.keys(CAMPANA.sedes)).flatMap(fechasDe)
            .filter(e => !mes || e.fecha.startsWith(mes))
            .sort((a, b) => a.fecha.localeCompare(b.fecha));
    }

    // Aviso de los días que la regla semanal se salta y que aún no pasan: «Sin campaña el 1 de enero.»
    function sinCampana({ sede, mes, momento } = {}) {
        const semanal = (CAMPANA.sedes[sede] || {}).semanal;
        const dias = ((semanal && semanal.excepto) || []).filter(f => f >= ahoraMx(momento).fecha && (!mes || f.startsWith(mes)));
        return dias.length ? `Sin campaña el ${window.BIOS.lista(dias.map(f => `${Number(f.slice(8))} de ${MESES[Number(f.slice(5, 7)) - 1]}`))}.` : '';
    }

    // 'hoy' | 'proxima' (futura) | 'pasada'. Un turno con hora de cierre deja de ofrecerse al terminar.
    function situacion(evento, ahora) {
        if (evento.fecha > ahora.fecha) return 'proxima';
        if (evento.fecha < ahora.fecha) return 'pasada';
        return evento.fin && ahora.hora >= evento.fin ? 'pasada' : 'hoy';
    }

    function estado({ sede, momento } = {}) {
        const ahora = ahoraMx(momento);
        const todos = eventos({ sede });
        const hoy = todos.filter(e => situacion(e, ahora) === 'hoy');
        const futuros = todos.filter(e => situacion(e, ahora) === 'proxima');
        const proximas = futuros.filter(e => e.fecha === futuros[0].fecha);
        return { ahora, hoy, proximas, proxima: proximas[0] || null, agotada: !hoy.length && !futuros.length, sinFechas: !todos.length };
    }

    const corta = fecha => `${Number(fecha.slice(8))} ${MESES[Number(fecha.slice(5, 7)) - 1].slice(0, 3)}`;
    const larga = fecha => `${DIAS[diaSemana(fecha)]} ${Number(fecha.slice(8))} de ${MESES[Number(fecha.slice(5, 7)) - 1]} de ${fecha.slice(0, 4)}`;
    const nombreMes = mes => `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`;

    window.BIOS_CAMPANA = { datos: CAMPANA, SIN_FECHAS, MESES, ahoraMx, eventos, situacion, estado, sinCampana, corta, larga, nombreMes, diaSemana };
})();
