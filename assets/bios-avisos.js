// Ventanas de bienvenida del inicio, una después de la otra y una vez por visita.
// Para quitar una, bórrala de AVISOS; para cambiar cuál sale primero, cambia el orden.
(() => {
    const AVISOS = {
        // Se retira el mismo día que la franja de Haciendas (LOCAL.hasta en bios-local.js).
        haciendas: () => window.BIOS_LOCAL.vigente(),
        // Solo mientras queden fechas por venir en bios-campana.js.
        mujer: () => { const { hoy, proximas } = window.BIOS_CAMPANA.estado({ momento: window.BIOS.ahora() }); return hoy.length + proximas.length > 0; },
    };
    const CLAVE = 'bios_avisos';
    const vistos = () => { try { return (sessionStorage.getItem(CLAVE) || '').split(','); } catch (e) { return Object.keys(AVISOS); } }; // sin almacenamiento no se insiste
    const marcar = id => { try { sessionStorage.setItem(CLAVE, [...vistos(), id].filter(Boolean).join()); } catch (e) { /* sin almacenamiento */ } };

    async function abrir(cola) {
        const id = cola.shift();
        if (!id) return;
        const ventana = document.querySelector(`[data-aviso="${id}"]`);
        // La ventana aparece con su imagen lista; si la imagen tarda o falla, aparece de todos modos.
        await Promise.race([ventana.querySelector('img').decode().catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
        marcar(id);
        ventana.addEventListener('close', () => {
            document.body.classList.remove('bios-scroll-lock');
            setTimeout(abrir, 250, cola);
        }, { once: true });
        ventana.addEventListener('click', event => {
            if (event.target === ventana || event.target.closest('[data-cerrar]')) ventana.close(); // el fondo cuenta como la ventana
        });
        document.body.classList.add('bios-scroll-lock');
        ventana.showModal();
    }

    document.addEventListener('DOMContentLoaded', () => {
        const cola = Object.keys(AVISOS).filter(id => !vistos().includes(id) && AVISOS[id]());
        if (!cola.length) return;
        const espera = setInterval(() => {
            if (document.querySelector('.bios-preloader')) return;
            clearInterval(espera);
            setTimeout(abrir, 500, cola);
        }, 200);
    });
})();
