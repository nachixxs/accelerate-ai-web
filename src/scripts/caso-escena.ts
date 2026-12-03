// Escenas del caso atadas al scroll (los prototipos de #caso). Cada [data-caso-escena] es una pista alta con un escenario
// sticky adentro (caso/Escena.astro): acá se calcula cuánto se recorrió (--avance, de 0 a 1), qué paso toca
// (data-paso) y, para cada pieza con data-ver="n" o "n-m", si su paso todavía no llegó, es ahora o ya pasó
// (data-estado = antes, ahora o despues). El CSS de cada mecánica anima con eso.
// Sin JS no se agrega escena--viva: la pista no se estira y cada mecánica se ve completa y quieta. Con movimiento
// reducido corre igual (es lo que cambia de pantalla), y el CSS deja solo fundidos.
export function escenas() {
	for (const el of document.querySelectorAll<HTMLElement>('[data-caso-escena]')) {
		if (el.classList.contains('escena--viva')) continue;
		const pasos = Number(el.dataset.pasos) || 1;
		const piezas = [...el.querySelectorAll<HTMLElement>('[data-ver]')].map((p) => {
			const [a, b = a] = (p.dataset.ver ?? '0').split('-').map(Number);
			return { p, a, b };
		});
		el.classList.add('escena--viva');

		// Las capas de cada paso están escondidas (fuera de la pantalla o transparentes) y la carga diferida no las pide a
		// tiempo: cuando la escena se acerca, se piden todas de una.
		const cerca = new IntersectionObserver(
			([e]) => {
				if (!e.isIntersecting) return;
				for (const img of el.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')) img.loading = 'eager';
				cerca.disconnect();
			},
			{ rootMargin: '150% 0px' },
		);
		cerca.observe(el);

		let pendiente = false;
		const medir = () => {
			pendiente = false;
			const r = el.getBoundingClientRect();
			const recorrido = r.height - innerHeight;
			const avance = recorrido > 0 ? Math.min(1, Math.max(0, -r.top / recorrido)) : 0;
			el.style.setProperty('--avance', avance.toFixed(4));
			const paso = Math.min(pasos - 1, Math.floor(avance * pasos));
			if (el.dataset.paso === String(paso)) return;
			el.dataset.paso = String(paso);
			for (const { p, a, b } of piezas) p.dataset.estado = paso < a ? 'antes' : paso > b ? 'despues' : 'ahora';
		};
		const pedir = () => {
			if (pendiente) return;
			pendiente = true;
			requestAnimationFrame(medir);
		};
		addEventListener('scroll', pedir, { passive: true });
		addEventListener('resize', pedir);
		medir();
	}
}
