// Las cifras del tablero (PanelCifras.astro) en el celular: cuentan por tiempo al verse, no atadas
// al scroll (el rango quedaba a medio camino según el alto de la pantalla). Desde 640 px cuentan
// con el contador de CSS. El mismo espacio duro que texto() en el frontmatter de PanelCifras, para
// que no se corte entre el "$" y el número mientras cuenta.
import { contarAlVer } from './contar';

export function contarCifras() {
	if (!matchMedia('(max-width: 639px)').matches) return;
	const formato = (n: number) => `${n > 999 ? '$ ' : ''}${Math.round(n).toLocaleString('es-AR')}`;
	const cifras = [...document.querySelectorAll<HTMLElement>('.tablero .cifra__texto')];
	// La tarjeta entra con la cascada de la carga (tablero-sube): en un celular alto, donde el
	// tablero ya se ve en la primera pantalla, el conteo esperaba esa entrada antes de arrancar
	// (si no, contaba con la tarjeta todavía invisible).
	const tarjeta = cifras[0]?.closest<HTMLElement>('.cifra');
	// Umbral bajo (10 %): con ventanas de ~790 px la fila de cifras queda justo en el borde de
	// abajo, cortada, y con el 60 % la cifra se veía quieta en su valor de partida.
	contarAlVer(cifras, formato, () => Promise.all(tarjeta?.getAnimations().map((a) => a.finished) ?? []), 0.1);
}
