// La tarjeta fija de "Cómo trabajamos" (escritorio, con movimiento y con scroll-timeline) apila
// las cuatro pantallas en la misma celda: sin esto el mouse siempre cae sobre la última del DOM.
// Acá se marca cuál está a media pantalla (pantalla--activa); el CSS le da el pointer-events.
// Donde no hay tarjeta fija, cada pantalla ya está sola junto a su paso y no hace falta nada.
// También estampa el sello "Aprobada" de la propuesta. Lo usa ComoTrabajamos.
import { movimientoReducido } from './contar';

export function procesoFijo() {
	const pasos = [...document.querySelectorAll<HTMLElement>('.proceso .paso__texto')];
	const pantallas = [...document.querySelectorAll<HTMLElement>('.proceso .pantalla')];
	const anchoFijo = matchMedia('(min-width: 1024px)');
	const conTarjetaFija = () =>
		!movimientoReducido() &&
		anchoFijo.matches &&
		CSS.supports('(animation-timeline: view()) and (timeline-scope: none)');

	let observador: IntersectionObserver | null = null;
	const enBanda = new Set<HTMLElement>();

	// El sello "Aprobada" (pantalla 2) entra con un fundido por tiempo, una sola vez. Con la card
	// fija se estampa cuando esa pantalla pasa a activa, no por su propio observador (con el
	// observador se estampaba con la pantalla todavía en opacidad 0). Donde el sello está junto a
	// su paso (celular, tablet, sin soporte) lo dispara un observador propio al verse. Con
	// reducción o sin JS no se agrega ninguna clase y el CSS lo deja en su estado final.
	const sello = document.querySelector<HTMLElement>('.propuesta__sello');
	let selloEstampado = false;
	function estamparSello() {
		if (selloEstampado || !sello) return;
		selloEstampado = true;
		sello.classList.remove('proceso-sello-espera');
		sello.classList.add('proceso-sello-entra');
	}

	// En la franja del medio puede haber dos pasos a la vez (la transición entre uno y otro):
	// se activa el que tiene el centro más cerca del centro de la pantalla, nunca dos juntos.
	// Si ninguno está en la franja (antes del paso 1 o después del 4), se queda con el extremo
	// que corresponde: nunca se vacía la tarjeta fija (B2).
	function elegirActiva() {
		pantallas.forEach((p) => p.classList.remove('pantalla--activa'));
		let elegido: HTMLElement | null = null;
		let distancia = Infinity;
		for (const paso of enBanda) {
			const r = paso.getBoundingClientRect();
			const d = Math.abs((r.top + r.bottom) / 2 - innerHeight / 2);
			if (d < distancia) { distancia = d; elegido = paso; }
		}
		if (!elegido && pasos.length) {
			elegido = pasos[0].getBoundingClientRect().top > innerHeight / 2 ? pasos[0] : pasos[pasos.length - 1];
		}
		if (!elegido) return;
		const activa = pantallas[pasos.indexOf(elegido)];
		activa?.classList.add('pantalla--activa');
		if (activa?.classList.contains('pantalla--2')) estamparSello();
	}

	function activar() {
		if (observador || !conTarjetaFija()) return;
		observador = new IntersectionObserver(
			(entradas) => {
				for (const { target, isIntersecting } of entradas) {
					if (isIntersecting) enBanda.add(target as HTMLElement);
					else enBanda.delete(target as HTMLElement);
				}
				elegirActiva();
			},
			{ rootMargin: '-45% 0px -45% 0px' },
		);
		pasos.forEach((paso) => observador!.observe(paso));
	}

	function desactivar() {
		observador?.disconnect();
		observador = null;
		enBanda.clear();
		pantallas.forEach((p) => p.classList.remove('pantalla--activa'));
	}

	// Observador del sello para cuando no hay card fija; se prende y se apaga con el ancho.
	const observadorSello = new IntersectionObserver(
		(entradas) => entradas[0].isIntersecting && estamparSello(),
		{ threshold: 0.6 },
	);

	function ajustar() {
		if (conTarjetaFija()) {
			activar();
			if (sello) observadorSello.unobserve(sello);
		} else {
			desactivar();
			if (sello && !movimientoReducido()) observadorSello.observe(sello);
		}
	}

	if (sello && !movimientoReducido()) sello.classList.add('proceso-sello-espera');
	anchoFijo.addEventListener('change', ajustar);
	ajustar();
}
