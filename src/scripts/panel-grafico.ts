// El gráfico del tablero (PanelGrafico.astro) sigue al cursor (o al dedo): la guía y el punto van
// al día más cercano y la etiqueta dice cuánto se vendió. Al salir vuelve al pico de la semana.
export function seguirCursor(grafico: HTMLElement) {
	const dias: { dia: string; monto: string; x: number; y: number }[] = JSON.parse(grafico.dataset.dias!);
	const pico = Number(grafico.dataset.pico);
	const lienzo = grafico.querySelector('.grafico__lienzo')!;
	const guia = grafico.querySelector<HTMLElement>('.grafico__guia')!;
	const marcador = grafico.querySelector<HTMLElement>('.grafico__marcador')!;
	const etiqueta = grafico.querySelector('.grafico__etiqueta')!;
	const rotulos = grafico.querySelectorAll('.grafico__dias span');
	let actual = pico;
	let volver = 0;

	const marcar = (i: number) => {
		if (i === actual) return;
		actual = i;
		const { dia, monto, x, y } = dias[i];
		marcador.style.transform = `translate(${x}%, ${y}%)`;
		guia.style.transform = `translateX(${x}%)`;
		etiqueta.textContent = `${dia} ${monto}`;
		marcador.classList.toggle('grafico__marcador--derecha', i < 3);
		rotulos.forEach((rotulo, j) => rotulo.classList.toggle('grafico__dia--marcado', j === i));
	};

	const marcarDesde = (clientX: number) => {
		const { left, width } = lienzo.getBoundingClientRect();
		const i = Math.floor(((clientX - left) / width) * dias.length);
		marcar(Math.min(dias.length - 1, Math.max(0, i)));
		grafico.classList.add('grafico--activo');
	};

	const soltar = () => {
		grafico.classList.remove('grafico--activo');
		marcar(pico);
	};

	// Con el mouse marca ya al bajar el botón. Con el dedo, recién a los 4px horizontales:
	// si el gesto es más vertical que horizontal es para bajar la página, no para marcar (así
	// no salta el marcador cuando el dedo arranca a scrollear sobre el gráfico). Un toque sin
	// arrastre marca al soltar.
	let inicio: { x: number; y: number } | null = null;
	let arrastrando = false;

	grafico.addEventListener('pointerdown', (evento) => {
		clearTimeout(volver);
		if (evento.pointerType === 'mouse') {
			marcarDesde(evento.clientX);
			return;
		}
		inicio = { x: evento.clientX, y: evento.clientY };
		arrastrando = false;
	});

	grafico.addEventListener('pointermove', (evento) => {
		if (evento.pointerType === 'mouse') {
			marcarDesde(evento.clientX);
			return;
		}
		if (!inicio) return;
		const dx = evento.clientX - inicio.x;
		const dy = evento.clientY - inicio.y;
		if (!arrastrando) {
			if (Math.abs(dy) > Math.abs(dx)) {
				inicio = null; // gesto vertical: es para bajar la página, no para marcar
				return;
			}
			if (Math.abs(dx) < 4) return;
			arrastrando = true;
			grafico.setPointerCapture(evento.pointerId);
		}
		marcarDesde(evento.clientX);
	});

	grafico.addEventListener('pointerup', (evento) => {
		if (evento.pointerType !== 'mouse' && !arrastrando && inicio) marcarDesde(evento.clientX);
		inicio = null;
		arrastrando = false;
	});

	grafico.addEventListener('pointercancel', () => {
		inicio = null;
		arrastrando = false;
	});

	// Con el mouse vuelve al salir; con el dedo, un rato después de soltar.
	grafico.addEventListener('pointerleave', (evento) => {
		if (evento.pointerType === 'mouse') soltar();
		else volver = window.setTimeout(soltar, 1500);
	});
}
