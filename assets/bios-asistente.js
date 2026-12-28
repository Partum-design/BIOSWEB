// Motor del asistente: entiende un mensaje y responde con el mismo buscador, catálogo, horarios y
// campaña que usa el sitio. No tiene respuestas fijas de precios ni llama a servicios externos.
//   const { texto, opciones, humano } = BiosAsistente.responder('¿cuánto cuesta el EGO?', ctx)
// «ctx» guarda sucursal, estudio y tema de la conversación; no se envía a ningún lado.
(() => {
    const B = () => window.BIOS;
    const C = () => window.BIOS_CAMPANA;
    const S = () => window.BiosSearch;

    const SEDES = { cantu: 'Cantú', joya: 'Joya', haciendas: 'Haciendas', tepalcapa: 'Tepalcapa', tepojaco: 'Tepojaco', tultepec: 'Tultepec' };

    // Palabras de la pregunta que no describen al estudio.
    const RELLENO = new Set(('hola buenas buenos dias tardes noches oye disculpa gracias favor porfa por saber info informacion informes sobre acerca puedes puede podrian pueden decir decirme dime '
        + 'cual cuales es son el la los las lo un una unos unas de del al a en y e o u con que se si me mi mis te su sus le para esta este esto eso esa ese ahi alli aqui '
        + 'cuanto cuanta cuestan cuesta costo costos costaria vale valen precio precios sale cobran cotizar cotizacion cotizarme tarda tardan tardaria demora demoran entregar entregan entrega entregas '
        + 'resultado resultados listo listos cuando donde sucursal sucursales sede sedes unidad unidades plaza las horario horarios hora horas abren abierto atienden hay tienen tiene hacen hace hacerme realizan realiza ofrecen manejan '
        + 'incluye incluyen trae contiene incluido incluidos preparacion prepararme preparo ayuno requisito requisitos indicaciones necesito necesita requiere requieren cita quiero quisiera busco estudio estudios examen analisis prueba pruebas '
        + 'paquete agregar agrega informame ver mas otra otras').split(' '));

    const COLOQUIAL = { azucar: 'glucosa', glicemia: 'glucosa', glucemia: 'glucosa' };

    // Cómo nombra la gente cada fila de la matriz de servicios.
    const SERVICIO = [
        ['usg-esp', /^(ultrasonidos?|usg|ecografias?)( convencional)? (especial|especiales|especializado|especializados|doppler)$/],
        ['usg', /^(ultrasonidos?|usg|ecografias?)( convencional| convencionales)?$/],
        ['rx', /^(rayos x|rx|radiografias?|placas?)$/],
        ['tac', /^(tomografias?|tac)$/],
        ['masto', /^(mastografias?|mamografias?)$/],
        ['ekg', /^(electrocardiogramas?|ekg)$/],
        ['densito', /^densitometrias?$/],
        ['espiro', /^espirometrias?$/],
        ['audio', /^audiometrias?$/],
        ['eco', /^ecocardiogramas?$/],
        ['eeg', /^(electroencefalogramas?|eeg)$/],
        ['endos', /^endoscopias?$/],
        ['colonos', /^colonoscopias?$/],
        ['cultivos', /^(cultivos?|cultivos papanicolaou)$/],
        ['toma', /^(tomas? muestras?|muestras?|laboratorio|sangre)$/],
        ['oftalmo', /^(salud visual|vista|oftalmologia)$/],
    ];

    const RX = {
        urgencia: /\b(emergencia|urgencia|no puedo respirar|me desmay|infarto)\b/,
        medicamento: /\b(medicamentos?|medicinas?|pastillas?|tratamientos?|dosis)\b|\b(debo|puedo|deberia|tengo que|hay que|necesito)\b.*\b(dejar|suspender|seguir tomando|tomar|pausar|ajustar)\b/,
        clinico: /\b(interpret(?:a|ar|as|an|arme|en|o)|que significan?|que tengo|es grave|es normal|salio (alto|bajo)|sali (alto|bajo)|sintomas?|me duele|diagnostic\w*)\b/,
        contacto: /\b(asesor\w*|humano|whatsapp|agendar|agendo|agenda|reservar|apartar|sacar cita|hacer cita|quiero (una )?cita)\b|\bhablar con\b|\bcon una persona\b/,
        llegar: /\b(como (llego|llegar|voy)|direccion|ubicacion|mapa|donde (estan?|quedan?))\b/,
        misResultados: /\b(mis|ver|consultar|descargar|recoger|recibir) (los |mis )?resultados\b/,
        saludo: /^(hola|buen[oa]s?( dias| tardes| noches)?|menu|inicio|empezar|ayuda)$/,
        campana: /\b(campanas?|jornadas?)\b/,
        cotizacion: /\b(mi cotizacion|mi lista|cuanto (es|seria) (el )?total|el total)\b/,
        precio: /\b(cuanto (cuestan?|valen?|sale|cobran|es)|precios?|costos?|cotizar)\b/,
        entrega: /\b(tardan?|demoran?|entreg\w+|cuando (esta|estan|tienen))\b/,
        incluye: /\b(incluyen?|trae|contiene|incluid[oa]s?)\b/,
        prep: /\b(prepar\w+|ayun\w+|requisitos?|indicaciones)\b/,
        sedes: /\b(donde|sucursal(es)?|sedes?|horarios?|a que hora|abren|atienden|hay|hacen|realizan|tienen|necesita cita|requiere cita|con cita|sin cita)\b/,
        horario: /\b(horarios?|a que hora|abren|atienden)\b/,
    };

    const contacto = () => ({ id: 'contacto', titulo: B().contacto.etiqueta });
    const corto = sede => B().sucursales.find(s => s.key === sede).corto;
    const respuesta = (texto, opciones = [], extra = {}) => ({ texto, opciones, ...extra });
    const nuevo = () => ({ sede: null, clave: null, tema: null, servicio: null, resultados: [], desde: 0, consulta: '', lista: [], opciones: [], humano: false });

    const detalle = d => [d.horario.length ? d.horario.join(' · ') : '', ...d.notas].filter(Boolean).join('. ');
    const linea = d => `*${d.nombre}*: ${d.e === 'si' ? detalle(d) || d.estado : [d.estado, detalle(d)].filter(Boolean).join('. ')}`;
    const nombre = item => item.n;
    const resumen = item => `${B().precio(item)} · ${item.dl === 'Consultar entrega' ? item.dl : `entrega en ${item.dl.toLowerCase()}`}`;

    // ── Buscar el estudio que pide el mensaje ───────────────────────────
    function depurar(texto) {
        return texto.split(/\s+/).map(p => p.replace(/^[¿¡("'“«]+|[?!)"'”»,;:.]+$/g, '')).filter(p => {
            const n = S().normalize(p);
            return n ? !RELLENO.has(n) && !SEDES[n] : p === '+';
        }).map(p => COLOQUIAL[S().normalize(p)] || p).join(' ').replace(/^\+\s*|\s*\+$/g, '').trim();
    }

    function buscarEstudio(texto) {
        const limpio = texto.replace(/^[¿¡\s]+|[?!.\s]+$/g, '');
        const consulta = depurar(texto);
        // La clave o el nombre completos ganan aunque contengan palabras de relleno.
        const directo = S().exactMatches(limpio).filter(r => r.rank >= 3);
        if (directo.length === 1 && directo[0].rank >= 4) return { uno: directo[0].item, consulta: limpio, hallados: S().searchCatalog(limpio) };
        if (!consulta) return { nada: true, consulta: '' };

        const hallados = S().searchCatalog(consulta);
        const mejores = rango => hallados.filter(r => r.rank === rango).map(r => r.item);
        for (const rango of [5, 4]) {
            const lista = mejores(rango);
            if (lista.length === 1) return { uno: lista[0], consulta, hallados };
            if (lista.length) return { varios: lista, consulta };
        }

        // «química de 6» y «perfil de 6 elementos» son productos distintos: se muestran juntos.
        const plano = S().normalize(consulta);
        const numero = (S().normalize(texto).match(/\b\d+(?= elementos\b)|\b(?:quimica|quimica sanguinea|perfil)(?: de)? \d+\b/) || [''])[0].match(/\d+/)?.[0];
        if (numero) {
            const pares = (window.BIOS_ESTUDIOS || []).filter(i => {
                const n = S().normalize(i.n);
                return new RegExp(`\\b${numero}\\b`).test(n) && /\belementos\b/.test(n);
            });
            if (pares.length > 1) return { varios: pares, consulta, distintos: true };
        }

        const terminos = plano.split(' ');
        const enNombre = item => {
            const partes = S().normalize(`${item.n} ${item.c}`).split(' ');
            return terminos.every(t => partes.some(p => p === t || (t.length >= 4 && p.startsWith(t))));
        };
        const igual = mejores(3);
        if (igual.length === 1) return { uno: igual[0], consulta, hallados };
        const palabras = item => S().normalize(item.n).split(' ').filter(p => !RELLENO.has(p)).sort().join(' ');
        const mismas = hallados.map(r => r.item).filter(i => palabras(i) === [...terminos].sort().join(' '));
        if (mismas.length === 1) return { uno: mismas[0], consulta, hallados };
        const completos = hallados.map(r => r.item).filter(enNombre);
        const alias = mejores(2);
        if (alias.length === 1 && (terminos.length > 1 || completos.length < 2)) return { uno: alias[0], consulta, hallados };
        if (completos.length === 1 && !alias.length) return { uno: completos[0], consulta, hallados };
        const lista = [...new Set([...alias, ...completos])];
        if (lista.length > 1) return { varios: lista, consulta };
        if (!hallados.length) return { nada: true, consulta, sugerencia: S().suggestCatalog(consulta) };
        if (hallados.length === 1 || hallados[0].score - hallados[1].score > 0.3) return { uno: hallados[0].item, consulta, parecido: !hallados[0].exact, hallados };
        return { varios: hallados.map(r => r.item), consulta, parecido: hallados.every(r => !r.exact) };
    }

    // ── Respuestas ──────────────────────────────────────────────────────
    function textoSede(item, sede) {
        const todas = B().disponibilidad(item);
        const d = todas.find(x => x.sede === sede);
        if (d.atiende) return `En ${linea(d)}.`;
        const otras = todas.filter(x => ['si', 'cita', 'campana'].includes(x.e));
        const dudosas = todas.filter(x => ['conf', 'sin'].includes(x.e));
        let t = `En *${d.nombre}*: ${d.estado}.`;
        if (otras.length) t += `\nSe realiza en:\n${otras.map(x => `• ${linea(x)}`).join('\n')}`;
        else if (dudosas.length) t += `\nPregunta en ${B().lista(dudosas.map(x => x.nombre), 'o')}. ${B().CONFIRMA}.`;
        return t;
    }

    function textoSedes(item) {
        const todas = B().disponibilidad(item);
        const no = todas.filter(d => d.e === 'no').map(d => d.nombre);
        return todas.filter(d => d.e !== 'no').map(d => `• ${linea(d)}`).join('\n') + (no.length ? `\nNo disponible en ${B().lista(no, 'ni')}.` : '');
    }

    function textoIncluye(item) {
        if (item.inc) return `Incluye: ${B().lista(item.inc)}.`;
        if (item.incq) return `${item.incq} con el equipo de BIOS.`;
        return item.mod ? `Modalidad: ${item.mod}.` : 'Es un estudio individual.';
    }

    function ficha(ctx, item, pide = {}, extra = '') {
        ctx.clave = item.c;
        ctx.tema = 'estudio';
        const partes = [`*${nombre(item)}* (${item.c})`, `${B().precio(item)} · ${item.dl === 'Consultar entrega' ? item.dl : `Entrega: ${item.dl}`}`];
        if (pide.incluye || item.t === 'Paquete') partes.push(textoIncluye(item));
        if (item.campaign) partes.push(`${C().datos.recepcion}.`);
        if (pide.prep) partes.push(`Preparación: ${item.prep.replace(/\.$/, '')}.`);
        if (pide.sede || (ctx.sede && !pide.sedes)) partes.push(textoSede(item, pide.sede || ctx.sede));
        else if (pide.sedes) partes.push(textoSedes(item));
        if (item.cont) partes.push('Confirma con BIOS si este servicio sigue activo.');
        if (item.ext) partes.push('Confirma precio y disponibilidad con BIOS antes de acudir.');
        if (extra) partes.unshift(extra);
        const opciones = [];
        if (!pide.prep) opciones.push({ id: `prep:${item.c}`, titulo: 'Preparación' });
        if (item.campaign) opciones.push({ id: 'campana-fechas', titulo: 'Fechas de campaña' });
        else if (!pide.sedes) opciones.push({ id: `sedes:${item.c}`, titulo: 'Sucursales y horarios' });
        if (!ctx.lista.includes(item.c)) opciones.push({ id: `sumar:${item.c}`, titulo: 'Agregar a mi cotización' });
        return respuesta(partes.join('\n'), [...opciones, contacto()], { claves: [item.c] });
    }

    const fila = item => ({ id: `estudio:${item.c}`, titulo: nombre(item), desc: `${resumen(item)} · ${item.t}` });

    function variantes(ctx, items, intro) {
        const grupo = items.slice(ctx.desde, ctx.desde + 3);
        const quedan = items.length - ctx.desde - grupo.length;
        ctx.resultados = items.map(i => i.c);
        ctx.tema = 'variantes';
        const texto = `${intro}\n${grupo.map((i, n) => `${n + 1}. *${nombre(i)}* (${i.c}): ${resumen(i)}${i.t === 'Paquete' ? `, paquete${i.inc && i.inc.length <= 4 ? ` con ${B().lista(i.inc)}` : ''}` : ''}`).join('\n')}`;
        const opciones = grupo.map(fila);
        if (quedan > 0) opciones.push({ id: 'mas', titulo: `Ver más opciones (${quedan})` });
        return respuesta(texto, [...opciones, contacto()], { claves: grupo.map(i => i.c) });
    }

    function sinCoincidencia(consulta, sugerencia) {
        const opciones = sugerencia ? [{ id: `buscar:${sugerencia}`, titulo: `Buscar «${sugerencia}»` }] : [];
        return respuesta(`No encontramos «${consulta}» con ese nombre. ¿Quieres que te ayudemos a identificarlo? Prueba con otra palabra o escríbele al equipo de BIOS.`,
            [...opciones, { id: 'menu', titulo: 'Ver menú' }, contacto()]);
    }

    function deServicio(ctx, id, sede) {
        const s = B().servicio(id);
        ctx.servicio = id;
        ctx.clave = null;
        ctx.tema = 'servicio';
        const opciones = [{ id: `buscar:${id === 'toma' ? 'laboratorio' : s.nombre}`, titulo: 'Ver estudios y precios' }, contacto()];
        if (id === 'toma') opciones.shift();
        const elegido = sede && s.sedes.find(d => d.sede === sede);
        if (!elegido) {
            const no = s.sedes.filter(d => d.e === 'no').map(d => d.nombre);
            return respuesta(`*${s.nombre}*\n${s.sedes.filter(d => d.e !== 'no').map(d => `• ${linea(d)}`).join('\n')}${no.length ? `\nNo disponible en ${B().lista(no, 'ni')}.` : ''}`, opciones);
        }
        let texto = `*${s.nombre}* en ${linea(elegido)}.`;
        if (!elegido.atiende) {
            const otras = s.sedes.filter(d => ['si', 'cita'].includes(d.e));
            if (otras.length) texto += `\nSe realiza en:\n${otras.map(d => `• ${linea(d)}`).join('\n')}`;
        }
        return respuesta(texto, opciones);
    }

    function deSede(ctx, sede) {
        const sucursal = B().sucursales.find(x => x.key === sede);
        ctx.tema = 'sede';
        const servicios = B().servicios().map(s => ({ s, d: s.sedes.find(x => x.sede === sede) })).filter(x => x.s.id !== 'campana');
        const abiertos = servicios.filter(x => x.d.atiende && x.d.e !== 'sin');
        const no = servicios.filter(x => !x.d.atiende).map(x => x.s.nombre);
        const sin = servicios.filter(x => x.d.e === 'sin').map(x => x.s.nombre);
        return respuesta(`*${sucursal.name}*\n${sucursal.address}\nTel. ${sucursal.phone}\n\n${abiertos.map(({ s, d }) => `• *${s.nombre}*: ${d.e === 'si' ? detalle(d) : [d.estado, detalle(d)].filter(Boolean).join('. ')}`).join('\n')}`
            + (sin.length ? `\n\nSin horario publicado (pregunta antes de acudir): ${B().lista(sin)}.` : '')
            + (no.length ? `\nNo se realiza aquí: ${B().lista(no)}.` : ''), [{ id: 'menu', titulo: 'Ver menú' }, contacto()]);
    }

    const elegirSede = (texto, prefijo) => respuesta(texto, [...B().sucursales.map(s => ({ id: `${prefijo}:${s.key}`, titulo: s.name })), contacto()]);

    // ── Campaña de la mujer ─────────────────────────────────────────────
    const dias = fechas => B().lista(fechas.map(f => String(Number(f.slice(8)))));

    function campana(ctx, { sede, mes, soloInfo, prep } = {}) {
        const datos = C().datos;
        const item = B().porClave(datos.clave);
        ctx.tema = 'campana';
        ctx.clave = item.c;
        const base = `*${datos.titulo}*\n${B().precio(item)}. Incluye ${B().lista(item.inc)}.\n${datos.recepcion}.`;
        if (prep) return respuesta(`${item.prep}.`, [{ id: 'campana-fechas', titulo: 'Fechas de campaña' }, contacto()]);
        if (soloInfo) return respuesta(base, [{ id: 'campana-fechas', titulo: 'Fechas de campaña' }, contacto()], { claves: [item.c] });
        sede = sede || ctx.sede;
        if (!sede) return elegirSede(`${base}\n¿En qué sucursal te queda bien?`, 'campana-sede');
        ctx.sede = sede;

        const donde = B().SEDES[sede];
        const estado = C().estado({ sede, momento: ctx.momento });
        const otros = [{ id: 'campana-otra', titulo: 'Ver otra sucursal' }, contacto()];
        if (estado.sinFechas) return respuesta(`*${donde}*: ${C().SIN_FECHAS}.`, otros);
        if (estado.agotada) return respuesta(`En *${donde}* ya no quedan fechas de ${datos.periodo}. Pregunta al equipo por las nuevas fechas.`, otros);

        const semanal = datos.sedes[sede].semanal;
        const notas = [];
        if (semanal) notas.push(`Horario: ${semanal.inicio} a ${semanal.fin}. Confirma con la sucursal antes de acudir.`);
        else notas.push('Confirma el horario con la sucursal.');
        const claveMes = mes ? datos.meses.find(m => Number(m.slice(5)) === mes) : '';
        const excepcion = C().sinCampana({ sede, mes: claveMes, momento: ctx.momento });
        if (excepcion) notas.unshift(excepcion);
        const escaleras = B().servicio('campana').sedes.find(d => d.sede === sede).notas;
        notas.push(...escaleras.map(n => `${n}.`));
        const vigente = estado.hoy.length ? `Hoy hay campaña${semanal ? ` hasta las ${semanal.fin}` : ''}.` : `Próxima fecha: ${C().larga(estado.proxima.fecha)}.`;

        if (mes) {
            const clave = claveMes;
            if (!clave) return respuesta(`Todavía no hay fechas publicadas para ${C().MESES[mes - 1]}. El calendario vigente es de ${datos.periodo}.`, otros);
            const eventos = C().eventos({ sede, mes: clave });
            const quedan = eventos.filter(e => C().situacion(e, estado.ahora) !== 'pasada');
            const lista = `${dias(eventos.map(e => e.fecha))} de ${C().nombreMes(clave)}`;
            if (!quedan.length) return respuesta(`En *${donde}* las fechas de ${C().MESES[mes - 1]} ya pasaron. ${vigente}`, otros);
            return respuesta(`Campaña en *${donde}*: ${semanal ? `${semanal.texto.toLowerCase()} de ${C().nombreMes(clave)} (${dias(eventos.map(e => e.fecha))})` : lista}.`
                + `${quedan.length < eventos.length ? ` ${vigente}` : ''}\n${notas.join(' ')}\n${datos.recepcion}.`, otros);
        }
        const meses = datos.meses.map(m => {
            const fechas = C().eventos({ sede, mes: m }).filter(e => C().situacion(e, estado.ahora) !== 'pasada').map(e => e.fecha);
            return fechas.length ? `• ${C().nombreMes(m)}: ${dias(fechas)}` : '';
        }).filter(Boolean).join('\n');
        return respuesta(`Campaña en *${donde}*. ${vigente}\n${semanal ? `${semanal.texto}\n` : ''}${meses}\n${notas.join(' ')}\n${datos.recepcion}.`, otros);
    }

    // ── Cotización y contacto ───────────────────────────────────────────
    function cotizacion(ctx) {
        const items = ctx.lista.map(B().porClave).filter(Boolean);
        if (!items.length) return respuesta('Tu cotización está vacía. Escribe el nombre o la clave de un estudio.', [{ id: 'menu', titulo: 'Ver menú' }, contacto()]);
        const { total, conPrecio, porConsultar } = B().sumar(items);
        const suma = conPrecio ? `*Total${porConsultar ? ' de los estudios con precio' : ''}: $${total.toLocaleString('es-MX')} MXN*` : '';
        const falta = porConsultar ? `${porConsultar} por consultar, sin incluir en el total.` : '';
        return respuesta(`*Tu cotización*\n${items.map(i => `• ${nombre(i)}: ${B().precio(i)}`).join('\n')}\n${[suma, falta].filter(Boolean).join('\n')}`,
            [{ id: 'vaciar', titulo: 'Vaciar cotización' }, { id: 'menu', titulo: 'Buscar otro estudio' }, contacto()]);
    }

    // Atención humana: se queda aquí, sin regresar al menú ni a una agenda.
    function atencion(ctx) {
        const repetido = ctx.humano;
        const { borrador, url } = B().contactoDe(ctx.visita); // solo nombra la sucursal cuya página está viendo
        ctx.humano = true;
        return respuesta(repetido
            ? 'Esta es una simulación: nadie del equipo está leyendo este chat. Para hablar con una persona, abre WhatsApp y envía el mensaje.'
            : `Esta es una simulación: ningún asesor se ha conectado.\nPara hablar con el equipo de BIOS abre WhatsApp. Verás este borrador y tú decides si lo envías:\n_${borrador}_`,
        [{ id: 'abrir-whatsapp', titulo: 'Abrir WhatsApp', href: url }], { humano: true });
    }

    // Bienvenida de Gotilab. Dentro de una página de sucursal (ctx.visita) la nombra y ya no la pregunta.
    function saludo(ctx) {
        ctx.tema = null;
        return respuesta(`Hola, soy Gotilab, el asistente virtual de BIOS.\n¿Qué necesitas para tu visita${ctx.visita ? ` a ${corto(ctx.visita)}` : ''}?`, [
            { id: 'cotizar', titulo: 'Buscar un estudio' },
            { id: 'horarios', titulo: 'Ver horarios' },
            { id: 'llegar', titulo: 'Cómo llegar' },
            contacto(),
        ]);
    }

    function comoLlegar(ctx, sede) {
        if (!sede) return elegirSede('¿A qué sucursal quieres ir?', 'llegar-sede');
        const s = B().sucursales.find(x => x.key === sede);
        ctx.sede = sede;
        return respuesta(`*BIOS ${s.corto}*\n${s.address}, ${s.municipio}\nTel. ${s.phone}`,
            [{ id: 'abrir-mapa', titulo: `Cómo llegar a ${s.corto}`, href: s.maps, llegar: sede }, { id: 'horarios', titulo: 'Ver horarios' }, contacto()]);
    }

    // El horario depende del estudio: primero se pregunta cuál, sin soltar la lista completa.
    function horarios(ctx) {
        if (!ctx.sede) return elegirSede('¿En qué sucursal?', 'horarios-sede');
        const aqui = ['toma', 'usg', 'rx'].map(B().servicio).filter(s => s.sedes.find(d => d.sede === ctx.sede).atiende);
        return respuesta(`Cada estudio tiene su propio horario en ${corto(ctx.sede)}. ¿Cuál te pidieron?`,
            [...aqui.map(s => ({ id: `servicio:${s.id}`, titulo: s.nombre })), { id: `sede:${ctx.sede}`, titulo: 'Ver todos los horarios' }, contacto()]);
    }

    // El portal de resultados se ofrece solo si BIOS tiene uno publicado (BIOS.RESULTADOS).
    function resultados() {
        return B().RESULTADOS
            ? respuesta('¿Vienes por tus resultados? Puedes consultarlos aquí.', [{ id: 'abrir-resultados', titulo: 'Consultar mis resultados', href: B().RESULTADOS }, contacto()])
            : respuesta('Sigue las indicaciones que te dio tu sucursal para recibir tus resultados. Si tienes una duda, escríbele al equipo de BIOS. Por seguridad, no compartas aquí tus datos ni tus resultados.', [contacto()]);
    }

    function menu(ctx, texto) {
        ctx.tema = null;
        return respuesta(texto || '¿Qué necesitas? Escribe el nombre o la clave de un estudio, o elige una opción.', [
            { id: 'cotizar', titulo: 'Precios de estudios', desc: 'Busca por nombre, clave o componente' },
            { id: 'preparacion', titulo: 'Preparación', desc: 'Indicaciones de cada estudio' },
            { id: 'sucursales', titulo: 'Sucursales y horarios', desc: 'Direcciones, teléfonos y servicios' },
            { id: 'campana', titulo: C().datos.titulo, desc: 'Fechas, precio y qué incluye' },
            contacto(),
        ]);
    }

    // ── Entrada por botón ───────────────────────────────────────────────
    function elegir(id, ctx) {
        if (ctx.humano) return atencion(ctx);
        const [accion, ...resto] = id.split(':');
        const valor = resto.join(':');
        const item = () => B().porClave(valor);
        switch (accion) {
            case 'contacto': return atencion(ctx);
            case 'menu': return menu(ctx);
            case 'saludo': return saludo(ctx);
            case 'llegar': return comoLlegar(ctx, ctx.sede);
            case 'llegar-sede': return comoLlegar(ctx, valor);
            case 'horarios': return horarios(ctx);
            case 'horarios-sede': ctx.sede = valor; return horarios(ctx);
            case 'servicio': return deServicio(ctx, valor, ctx.sede);
            case 'cotizar': return respuesta('¿Qué estudio te pidieron? Escribe el nombre o la clave que viene en tu orden.', [contacto()]);
            case 'preparacion': return respuesta('¿De qué estudio quieres la preparación? Escribe el nombre o la clave.', [contacto()], { pide: ctx.espera = 'prep' });
            case 'sucursales': return elegirSede('¿Qué sucursal quieres consultar?', 'sede');
            case 'sede': ctx.sede = valor; return deSede(ctx, valor);
            case 'estudio': return ficha(ctx, item(), { [ctx.espera]: true });
            case 'prep': return ficha(ctx, item(), { prep: true });
            case 'sedes': return ficha(ctx, item(), { sedes: true });
            case 'sumar': if (!ctx.lista.includes(valor)) ctx.lista.push(valor); return cotizacion(ctx);
            case 'vaciar': ctx.lista = []; return cotizacion(ctx);
            case 'mas': ctx.desde += 3; return variantes(ctx, ctx.resultados.map(B().porClave), 'Otras opciones:');
            case 'buscar': return interpretar(valor, ctx, { soloBusqueda: true });
            case 'campana': return campana(ctx, { soloInfo: true });
            case 'campana-fechas': return campana(ctx);
            case 'campana-otra': return elegirSede('¿Qué sucursal quieres consultar?', 'campana-sede');
            case 'campana-sede': return campana(ctx, { sede: valor });
            default: return menu(ctx);
        }
    }

    // ── Entrada por texto ───────────────────────────────────────────────
    function interpretar(texto, ctx, { soloBusqueda = false } = {}) {
        const t = S().normalize(texto);
        const sede = SEDES[Object.keys(SEDES).find(k => new RegExp(`\\b${k}\\b`).test(t))] || null;
        const mes = C().MESES.findIndex(m => new RegExp(`\\b${m}\\b`).test(t)) + 1 || null;
        const pide = { precio: RX.precio.test(t), entrega: RX.entrega.test(t), incluye: RX.incluye.test(t), prep: RX.prep.test(t), sedes: RX.sedes.test(t) && !sede, sede };
        const resto = depurar(texto);
        const exacto = [texto, resto].some(q => S().exactMatches(q).some(r => r.rank >= 3));

        if (!soloBusqueda && !exacto) {
            if (RX.urgencia.test(t)) return respuesta('Si es una urgencia médica, llama al 911 o acude al servicio de urgencias más cercano.', [contacto()]);
            if (RX.medicamento.test(t)) return respuesta('No puedo indicarte cambios en medicamentos o tratamientos. Consúltalo con tu médico y confirma la preparación con el equipo de BIOS.', [contacto()]);
            if (RX.clinico.test(t)) return respuesta('No puedo diagnosticar ni interpretar resultados. Revísalos con tu médico. Sí puedo ayudarte con precios, preparación, sucursales y horarios.', [{ id: 'menu', titulo: 'Ver menú' }, contacto()]);
            if (RX.saludo.test(t)) return menu(ctx);
            if (RX.cotizacion.test(t)) return cotizacion(ctx);
            if (RX.misResultados.test(t) && !pide.entrega) return resultados();
            const sinRuta = S().normalize(resto).split(' ').filter(p => p && !/^(llegar|llego|voy|direccion|ubicacion|mapa|quedan?|estan?|bios|laboratorio)$/.test(p));
            if (RX.llegar.test(t) && !sinRuta.length) return comoLlegar(ctx, sede || ctx.sede);
        }
        if (sede) ctx.sede = sede;

        const sinMes = S().normalize(resto).split(' ').filter(p => p && !C().MESES.includes(p) && !['fecha', 'fechas', 'proxima', 'proximas', 'hoy', 'mes', 'dia'].includes(p)).join(' ');

        // La campaña de $650 es COLPO; con ultrasonido ($880) es otro paquete y no usa este calendario.
        const hablaCampana = RX.campana.test(t) || (/\b(colposcopia|papanicolaou)\b/.test(t) && (mes || /\b(fechas?|cuando)\b/.test(t)));
        if (!soloBusqueda && hablaCampana && !exacto) {
            if (/\b(ultrasonido|880)\b/.test(t) && !/\b650\b/.test(t)) return ficha(ctx, B().porClave('COLPO-4'), pide, 'Este paquete es distinto de la campaña de $650 y no usa su calendario.');
            const info = (pide.incluye || pide.precio) && !mes;
            return campana(ctx, { sede, mes, soloInfo: info, prep: pide.prep });
        }
        if (!soloBusqueda && ctx.tema === 'campana' && !sinMes) {
            if (mes || sede || /\b(fechas?|cuando|proxim\w+|hoy)\b/.test(t)) return campana(ctx, { sede, mes });
            if (pide.prep) return campana(ctx, { prep: true });
            if (pide.incluye || pide.precio) return campana(ctx, { soloInfo: true });
        }

        if (!soloBusqueda && !exacto && RX.contacto.test(t) && !/\b(necesita|requiere|con|sin|previa) (una )?cita\b/.test(t)) return atencion(ctx);

        // Seguimiento sin repetir el estudio: «¿y en Tultepec?», «¿cuánto tarda?».
        if (!resto) {
            if (ctx.clave) return ficha(ctx, B().porClave(ctx.clave), pide);
            if (ctx.servicio && (sede || pide.sedes)) return deServicio(ctx, ctx.servicio, sede);
            if (sede) return deSede(ctx, sede);
            if (RX.horario.test(t) || pide.sedes) return ctx.sede ? deSede(ctx, ctx.sede) : elegirSede('¿De qué sucursal?', 'sede');
            if (pide.precio || pide.entrega || pide.incluye || pide.prep) { ctx.espera = Object.keys(pide).find(k => pide[k]); return respuesta('¿De qué estudio? Escribe el nombre o la clave.', [contacto()]); }
            return menu(ctx);
        }

        // Preguntas por un servicio completo: «¿hacen ultrasonido especializado en Haciendas?».
        const generico = S().normalize(resto);
        const servicio = !soloBusqueda && !pide.precio && !pide.entrega && !pide.prep && SERVICIO.find(([, rx]) => rx.test(generico));
        if (servicio && (sede || pide.sedes || !exacto)) return deServicio(ctx, servicio[0], sede || (pide.sedes ? null : ctx.sede));

        const r = buscarEstudio(texto);
        ctx.desde = 0;
        ctx.consulta = r.consulta;
        if (ctx.espera) { pide[ctx.espera] = true; ctx.espera = null; }
        if (r.nada) return sinCoincidencia(r.consulta || texto.trim(), r.sugerencia);
        if (r.uno) {
            const f = ficha(ctx, r.uno, pide, r.parecido ? `Lo más parecido a «${r.consulta}»:` : '');
            const otros = (r.hallados || []).map(x => x.item).filter(i => i !== r.uno && S().normalize(i.n).split(' ').includes(generico));
            if (otros.length) {
                ctx.resultados = otros.map(i => i.c);
                ctx.desde = -3;
                f.opciones.splice(-1, 0, { id: 'mas', titulo: `Ver otros con «${resto}» (${otros.length})` });
            }
            return f;
        }
        const intro = r.distintos ? 'Son opciones distintas. ¿Cuál necesitas?'
            : r.parecido ? `No hay una coincidencia exacta con «${r.consulta}». ¿Es alguno de estos?`
                : `Hay varias opciones para «${r.consulta}». ¿Cuál necesitas?`;
        return variantes(ctx, r.varios, intro);
    }

    function responder(texto, ctx) {
        if (ctx.humano) return atencion(ctx);
        const numero = /^\d{1,2}$/.test(texto.trim()) && ctx.opciones[Number(texto) - 1];
        const r = numero ? elegir(numero.id, ctx) : interpretar(texto, ctx);
        ctx.opciones = r.opciones;
        return r;
    }

    function pulsar(id, ctx) {
        const r = elegir(id, ctx);
        ctx.opciones = r.opciones;
        return r;
    }

    window.BiosAsistente = { nuevo, responder, pulsar, buscarEstudio };
})();
