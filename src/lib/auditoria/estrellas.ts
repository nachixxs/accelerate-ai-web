// Estrellas de prioridad: ordenan a quién se le escribe primero, nunca a quién se atiende (se atiende a todos).
// El servidor las calcula siempre; lo que mande el navegador se ignora. Supuestos a validar con Colo y Nacho.
import type { Estrellas, Respuestas } from './tipos';
import { ramaDe, usadas } from './preguntas';

const PUNTOS_MENSAJES: Record<string, number> = { menos_10: 0, '10_30': 1, '30_60': 2, mas_60: 2 };

/** Puntos por cantidad de contratos de alquiler. */
const PUNTOS_ALQUILERES: Record<string, number> = { menos_30: 0, de_30_a_100: 1, de_100_a_300: 2, mas_300: 2 };

/**
 * "A mano" = lo que hoy no tiene ni planilla ni sistema: papel, memoria, a ojo, "no lo controlo" o "no lo anoto",
 * y la caja a mano o que no se cierra todos los días. Excel, agenda del celular y sistema NO cuentan
 * (el bug de la versión de Colo era contarlos: `filas.length - 1 >= 2` sumaba cualquier fila con horas).
 */
const A_MANO: Record<string, string[]> = {
	// anotar turnos, pedidos o consultas
	v_turnos: ['papel', 'no'],
	c_pedidos: ['papel', 'no'],
	g_pedidos: ['papel', 'no'],
	i_consultas: ['papel', 'no'],
	anota: ['papel', 'no'],
	// stock o mercadería
	v_stock: ['ojo', 'no'],
	c_stock: ['ojo', 'no'],
	g_mercaderia: ['ojo', 'cuaderno', 'no'],
	stock: ['ojo', 'no'],
	// caja
	v_caja: ['mano', 'no_diaria'],
	c_caja: ['mano', 'no_diaria'],
	g_caja: ['mano', 'no_diaria'],
	caja: ['mano', 'no_diaria'],
};

/** Cuántas de las tres tareas (anotar, stock, caja) de la rama se hacen a mano. */
export function tareasAMano(respuestas: Respuestas): number {
	const r = usadas(respuestas);
	return Object.entries(A_MANO).filter(([id, manuales]) => typeof r[id] === 'string' && manuales.includes(r[id] as string)).length;
}

/**
 * Regla (de 1 a 5):
 *  - 1 de base.
 *  - +1 si no trabaja solo.
 *  - Inmobiliaria CON alquileres: +0 a +2 por la cantidad de contratos (menos de 30: 0; 30 a 100: 1; más de 100: 2)
 *    y +1 si la liquidación o los ajustes se hacen a mano. No mira los mensajes: ahí el trabajo pesado son los contratos.
 *  - Todas las demás (incluida la inmobiliaria que solo vende): +0 a +2 por los mensajes por día
 *    (menos de 10: 0; 10 a 30: 1; más de 30: 2) y +1 si hace a mano 2 o más de anotar, stock y caja.
 *  - Tope 5.
 */
export function estrellas(respuestas: Respuestas): Estrellas {
	const r = usadas(respuestas); // las respuestas de otra rama (si cambió el rubro) no cuentan
	let est = 1;
	if (['2_3', '4_10', 'mas_10'].includes(r.personas as string)) est += 1;
	if (ramaDe(r.rubro) === 'inmo' && r.i_alquileres !== 'ninguno') {
		est += PUNTOS_ALQUILERES[r.i_alquileres as string] ?? 0;
		if (r.i_liquidacion === 'mano' || r.i_ajustes === 'mano') est += 1;
	} else {
		est += PUNTOS_MENSAJES[r.mensajes as string] ?? 0;
		if (tareasAMano(r) >= 2) est += 1;
	}
	return Math.min(5, est) as Estrellas;
}
