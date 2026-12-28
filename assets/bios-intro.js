// Presentación del logo en la primera visita: el globo del emblema se dibuja, late y cae en la «O» del logo.
// En la portada se carga al abrir el <body>, para que la página no se asome antes.
(() => {
    if (window.BIOS_INTRO) return;
    window.BIOS_INTRO = true;
    try {
        if (sessionStorage.getItem('bios_intro_seen')) return;
        sessionStorage.setItem('bios_intro_seen', '1');
    } catch (e) { /* sessionStorage no disponible: mostrar normalmente */ }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const raiz = new URL('../', document.currentScript.src).href;
    const intro = document.createElement('div');
    intro.className = 'bios-preloader';
    intro.setAttribute('aria-hidden', 'true');
    intro.innerHTML = `
        <div class="bios-preloader-marca">
            <img src="${raiz}logos/bios-logo-white.png" alt="">
            <svg viewBox="0 0 200 200" fill="none" stroke="currentColor"><g stroke-width="6.7"><path pathLength="1" d="M8.3 84.7A93 93 0 0 1 191.7 84.7"/><path pathLength="1" d="M7.8 112.2A93 93 0 0 0 192.2 112.2"/><path pathLength="1" d="M47.8 84.7Q54 38 89 10"/><path pathLength="1" d="M152.2 84.7Q146 38 111 10"/><path pathLength="1" d="M47.5 112.2Q54 160 89 190"/><path pathLength="1" d="M152.5 112.2Q146 160 111 190"/><path pathLength="1" d="M100 8V66"/><path pathLength="1" d="M100 192V130"/><path pathLength="1" d="M34 40.5Q100 77.5 166 40.5"/><path pathLength="1" d="M33 158.3Q100 119 167 158.3"/></g><path class="bios-preloader-latido" pathLength="1" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round" d="M-11 97.7H78.3L82.9 88.7 89.6 104 95.9 73 102.9 118.6 111.6 87.5 117 98H210.8"/></svg>
        </div>`;
    document.body.insertBefore(intro, document.body.firstChild);
    document.body.classList.add('bios-scroll-lock');

    const espera = ms => new Promise(r => setTimeout(r, ms));
    let cerrado = false;
    const cerrar = () => {
        if (cerrado) return;
        cerrado = true;
        intro.classList.add('exiting');
        document.body.classList.remove('bios-scroll-lock');
        setTimeout(() => intro.remove(), 750);
    };
    intro.addEventListener('click', cerrar);

    // Espera al logo y a que la página esté armada, pero nunca más de tres segundos y medio.
    const lista = new Promise(r => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r, { once: true }) : r());
    const logo = intro.querySelector('img');
    Promise.all([logo.decode(), espera(950)]).then(() => {
        intro.classList.add('con-logo');
        return Promise.all([espera(1000), lista]);
    }).then(cerrar, cerrar);
    setTimeout(cerrar, 3500);
})();
