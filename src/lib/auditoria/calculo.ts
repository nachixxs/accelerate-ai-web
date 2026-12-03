// Cálculo de la auditoría: de las respuestas al informe. Corre igual en el navegador y en el Worker
// (sin imports de Astro ni de Node). Los supuestos están todos en SUPUESTOS.
import { ramaDe, respuestaValida, secuencia, textoDe } from './preguntas';
import { ErrorAuditoria } from './tipos';
import type { Cambio, Fila, Informe, Respuestas, Rubro } from './tipos';

/** Cambia cada vez que cambia un número o un texto del cálculo: se guarda con cada lead. */
export const VERSION_CALCULO = '2026-12-03.1';

type Horas = [number, number];

/**
 * SUPUESTOS DEL CÁLCULO. NO ESTÁN VALIDADOS: son los de Colo (18/11/2026) con los arreglos del 03/12
 * y los tienen que validar Nacho y Colo antes de difundir la auditoría. Son estimaciones gruesas
 * (horas por semana, mínimo y máximo), no mediciones. Si cambia un número, subir VERSION_CALCULO.
 */
export const SUPUESTOS = {
	minPorMensaje: 2,
	dias: 6, // días de atención por semana: salen de acá en el cálculo Y en los textos
	semanasPorMes: 4.3,
	redondeoHoras: 0.5, // las horas se redondean a la media hora más cercana
	/** Mensajes de WhatsApp por día [mínimo, máximo]. */
	mensajesPorDia: { menos_10: [2, 9], '10_30': [10, 30], '30_60': [30, 60], mas_60: [60, 90] } as Record<string, Horas>,
	/** Horas por semana de anotar turnos, pedidos o consultas, según dónde los anota. */
	anotar: { papel: [1, 1], excel: [0.5, 0.5], agenda: [0.5, 0.5], no: [1, 1], sistema: [0, 0] } as Record<string, Horas>,
	/** Horas por semana de controlar stock o mercadería. */
	stock: { no: [1, 1], ojo: [1, 1], cuaderno: [1, 1], excel: [0.5, 0.5], sistema: [0, 0], no_vendo: [0, 0] } as Record<string, Horas>,
	/** Minutos por día de cerrar la caja (se multiplican por `dias`). */
	cajaMinutosPorDia: { mano: [15, 20], excel: [5, 10] } as Record<string, Horas>,
	/** Horas por semana de la caja que no se cierra todos los días (juntar varios días cuesta más). */
	cajaSinCierreDiario: [0.5, 1] as Horas,
	vacunas: { uno_por_uno: [1, 2], masivo: [0.5, 0.5], no_avisa: [0, 0], sistema: [0, 0] } as Record<string, Horas>,
	historia: { papel: [0.5, 1], memoria: [0.5, 1], excel: [0.5, 0.5], sistema: [0, 0] } as Record<string, Horas>,
	/** Cantidad de contratos de alquiler [mínimo, máximo] por tramo. */
	alquileres: { menos_30: [10, 30], de_30_a_100: [30, 100], de_100_a_300: [100, 300], mas_300: [300, 400] } as Record<string, Horas>,
	liquidacionMinPorContrato: { mano: 10, excel: 5, sistema: 0 } as Record<string, number>,
	atrasos: { uno_por_uno: [1, 2], planilla: [0.5, 1], no_control: [0, 0], sistema: [0, 0] } as Record<string, Horas>,
	fiado: { cuaderno: [0.5, 1], excel: [0.5, 0.5], sistema: [0, 0], no: [0, 0] } as Record<string, Horas>,
};

const NOTA_SIN_HORAS = 'No lo medimos en horas: lo vemos juntos en el diagnóstico.';

// ---------- formato ----------

const num = (n: number) => String(n).replace('.', ',');

/** "2" si es una sola cifra, "2 a 6" si es un rango; coma decimal ("1,5 a 2"). */
export function textoHoras(h: Horas): string {
	return h[0] === h[1] ? num(h[0]) : `${num(h[0])} a ${num(h[1])}`;
}

function unir(l: string[]): string {
	return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`;
}

/** Redondea a la media hora más cercana: sin falsa precisión. */
function redondear(h: Horas): Horas {
	const p = SUPUESTOS.redondeoHoras;
	return [Math.round(h[0] / p) * p, Math.round(h[1] / p) * p];
}

// ---------- validación ----------

function uno(r: Respuestas, id: string): string {
	return r[id] as string;
}

function validar(r: Respuestas): void {
	if (typeof r !== 'object' || r === null) throw new ErrorAuditoria('Las respuestas tienen que ser un objeto.');
	for (const p of secuencia(r)) {
		if (!respuestaValida(p, r[p.id])) throw new ErrorAuditoria(`Falta la respuesta "${p.id}" o no es válida.`);
	}
}

// ---------- cálculo ----------

interface Candidato {
	cambio: Cambio;
}

type Sustantivo = { x: 'turnos' | 'pedidos' | 'consultas'; art: 'Los' | 'Las' };

const ANOTAR_TEXTOS: Record<string, { tarea: (x: string) => string; cuenta: (x: string) => string; hoy: string }> = {
	papel: { tarea: (x) => `Anotar ${x} en papel`, cuenta: () => 'Pasar y buscar datos dos veces', hoy: 'se anotan en papel' },
	excel: { tarea: (x) => `Pasar ${x} a un Excel`, cuenta: () => 'Copiar del chat a la planilla', hoy: 'se pasan a un Excel' },
	agenda: { tarea: (x) => `Anotar ${x} en el celular`, cuenta: () => 'Copiar del chat a la agenda', hoy: 'se anotan en la agenda del celular' },
	no: {
		tarea: (x) => `Recordar ${x} de memoria`,
		cuenta: (x) => `Buscar en el chat lo que se ${x === 'consultas' ? 'consultó' : x === 'turnos' ? 'agendó' : 'pidió'}`,
		hoy: 'se manejan de memoria',
	},
};

const CANALES: Record<string, string> = { whatsapp: 'WhatsApp', telefono: 'teléfono', redes: 'redes', web: 'una web' };

function porCanal(canales: string[]): string {
	const otros = canales.filter((c) => c !== 'persona').map((c) => CANALES[c] ?? c);
	const persona = canales.includes('persona');
	if (!otros.length) return 'llegan en persona';
	return `llegan por ${unir(otros)}${persona ? ' y en persona' : ''}`;
}

export function calcular(r: Respuestas): Informe {
	validar(r);
	const rubro = uno(r, 'rubro') as Rubro;
	const rama = ramaDe(rubro);
	const canales = r.canales as string[];
	const llegan = porCanal(canales);
	const sust: Sustantivo =
		rama === 'vete' || rubro === 'turnos' ? { x: 'turnos', art: 'Los' } : rama === 'inmo' ? { x: 'consultas', art: 'Las' } : { x: 'pedidos', art: 'Los' };

	const filas: Fila[] = [];
	const cand: Candidato[] = [];
	const yaEnSistema: string[] = [];

	/** Suma una fila al informe (si tiene horas) y devuelve las horas redondeadas de esa tarea. */
	const fila = (tarea: string, cuenta: string, dijo: string, h: Horas): Horas => {
		const hr = redondear(h);
		if (hr[1] > 0) filas.push({ tarea, cuenta, horas: hr, dijo });
		return hr;
	};
	/**
	 * Propone un cambio. `horas` son las de ESA tarea hoy (no las de otra, no un ahorro): el orden de los
	 * cambios sale solo de ahí. Los que no suman horas (avisos de vacunas, ajustes, atrasos sin control)
	 * quedan después de los que sí, y se muestran con la nota "no lo medimos en horas".
	 */
	const proponer = (horas: Horas, titulo: string, hoy: string, conSistema: string) => {
		const nota = horas[1] > 0 ? `Horas estimadas que hoy se te van en esta tarea: ${textoHoras(horas)} por semana.` : NOTA_SIN_HORAS;
		cand.push({ cambio: { titulo, hoy, conSistema, horas, nota } });
	};

	// Mensajes: la fila que está en todas las ramas. Es atender clientes, no un ahorro: solo se cuenta como horas que hoy se van.
	const [mMin, mMax] = SUPUESTOS.mensajesPorDia[uno(r, 'mensajes')];
	fila(
		'Contestar mensajes de WhatsApp',
		`${textoHoras([mMin, mMax])} por día, ${SUPUESTOS.minPorMensaje} min cada uno, ${SUPUESTOS.dias} días`,
		`${textoDe('mensajes', uno(r, 'mensajes'))} por día`,
		[(mMin * SUPUESTOS.minPorMensaje * SUPUESTOS.dias) / 60, (mMax * SUPUESTOS.minPorMensaje * SUPUESTOS.dias) / 60],
	);

	// --- piezas reutilizables ---
	function anotar(id: string, titulo: string, conSistema: string) {
		const v = uno(r, id);
		if (v === 'sistema') {
			yaEnSistema.push(`${sust.art} ${sust.x} ya ${sust.art === 'Los' ? 'los' : 'las'} cargás en un sistema.`);
			return;
		}
		const t = ANOTAR_TEXTOS[v];
		const hr = fila(t.tarea(sust.x), t.cuenta(sust.x), textoDe(id, v), SUPUESTOS.anotar[v]);
		proponer(hr, titulo, `${sust.art} ${sust.x} ${llegan} y ${t.hoy}.`, conSistema);
	}

	function stock(id: string, nombre: 'stock' | 'mercadería') {
		const v = uno(r, id);
		const esStock = nombre === 'stock';
		if (v === 'sistema') {
			yaEnSistema.push(esStock ? 'El stock ya lo controlás con un sistema.' : 'La mercadería ya la controlás con un sistema.');
			return;
		}
		if (v === 'no_vendo') return;
		const Nombre = esStock ? 'El stock' : 'La mercadería';
		const cuenta = v === 'excel' ? 'Actualizar la planilla a mano' : v === 'no' ? 'Contar y reponer cuando ya falta' : 'Contar y reponer una vez por semana';
		const hr = fila(esStock ? 'Controlar el stock' : 'Controlar la mercadería', cuenta, textoDe(id, v), SUPUESTOS.stock[v]);
		const hoy =
			v === 'excel'
				? `${Nombre} está en un Excel que se actualiza a mano.`
				: v === 'no'
					? `${Nombre} no se controla y te enterás de que falta algo cuando ya no está.`
					: v === 'cuaderno'
						? `${Nombre} se anota en un cuaderno y te enterás de que falta algo cuando ya no está.`
						: `${Nombre} se controla a ojo y te enterás de que falta algo cuando ya no está.`;
		proponer(
			hr,
			esStock ? 'Stock a la vista' : 'Mercadería a la vista',
			hoy,
			esStock
				? 'Cada producto tiene su cantidad cargada y ves de un vistazo lo que queda poco, sin contar a mano.'
				: 'Cada insumo tiene su cantidad cargada y ves de un vistazo lo que queda poco, sin contar a mano.',
		);
	}

	function caja(id: string) {
		const v = uno(r, id);
		if (v === 'sistema') {
			yaEnSistema.push('La caja ya la cerrás con un sistema.');
			return;
		}
		const dias = SUPUESTOS.dias;
		let hr: Horas;
		if (v === 'no_diaria') {
			hr = fila('Cerrar la caja', 'Sumar varios días juntos cuesta más', textoDe(id, v), SUPUESTOS.cajaSinCierreDiario);
		} else {
			const [a, b] = SUPUESTOS.cajaMinutosPorDia[v];
			hr = fila('Cerrar la caja', `${a} a ${b} minutos por día, ${dias} días`, textoDe(id, v), [(a * dias) / 60, (b * dias) / 60]);
		}
		const hoy =
			v === 'mano'
				? 'Al final del día sumás a mano lo que entró y lo que salió.'
				: v === 'excel'
					? 'Al final del día pasás a un Excel lo que entró y lo que salió.'
					: 'La caja se cierra cada tanto, juntando varios días.';
		proponer(hr, 'Caja del día con el total a la vista', hoy, 'Cada venta queda registrada y, al cerrar, ves el total del día ya sumado.');
	}

	// Cada rama puede reemplazar el fallback (ficha de clientes) por uno más propio.
	let fallback: Cambio = {
		titulo: 'Fichas de clientes con historial',
		hoy: 'Lo que sabés de cada cliente está repartido entre el chat, los papeles y la memoria.',
		conSistema: 'Cada cliente tiene su ficha con lo que compró o lo que se le hizo, y lo encontrás sin buscar en el chat.',
		horas: [0, 0],
		nota: NOTA_SIN_HORAS,
	};

	// --- ramas ---
	if (rama === 'vete') {
		anotar('v_turnos', 'Turnos en una agenda compartida', 'Cada turno queda anotado con día, hora y mascota, y ves la agenda del día en una sola pantalla.');

		const va = uno(r, 'v_vacunas');
		if (va === 'sistema') yaEnSistema.push('Los avisos de vacunas y controles ya los hacés con un sistema.');
		else {
			const cuenta = va === 'uno_por_uno' ? 'Buscar quién vence y escribirle a cada uno' : va === 'masivo' ? 'Armar la lista y mandar el mensaje' : '';
			const hr = fila('Avisar vacunas y controles', cuenta, textoDe('v_vacunas', va), SUPUESTOS.vacunas[va]);
			const hoy =
				va === 'uno_por_uno'
					? 'Les escribís a los dueños uno por uno cuando vence algo.'
					: va === 'masivo'
						? 'Mandás un mensaje general a todos, venza o no.'
						: 'No se avisa: el dueño tiene que acordarse solo.';
			proponer(
				hr,
				'Vacunas y controles con la fecha de vencimiento a la vista',
				hoy,
				'Cada mascota tiene sus fechas cargadas y ves qué vacunas y controles vencen esta semana, para avisarle al dueño a tiempo.',
			);
		}

		const hi = uno(r, 'v_historia');
		if (hi === 'sistema') yaEnSistema.push('La historia de cada mascota ya está en un sistema.');
		else {
			const cuenta = hi === 'papel' ? 'Buscar la ficha en cada consulta' : hi === 'memoria' ? 'Reconstruir qué se le hizo antes' : 'Buscar y actualizar la planilla';
			const hr = fila('Buscar la historia de cada mascota', cuenta, textoDe('v_historia', hi), SUPUESTOS.historia[hi]);
			const hoy = hi === 'papel' ? 'La historia está en fichas de papel.' : hi === 'memoria' ? 'La historia está, más que nada, en la memoria.' : 'La historia está en un Excel.';
			proponer(hr, 'Historia de cada mascota en una ficha', hoy, 'Cada mascota tiene su ficha con consultas, vacunas y tratamientos, y la encontrás sin buscar.');
		}
		stock('v_stock', 'stock');
		caja('v_caja');
	} else if (rama === 'inmo') {
		if (uno(r, 'i_alquileres') === 'ninguno') {
			anotar('i_consultas', 'Consultas de interesados en un solo lugar', 'Cada consulta queda registrada con lo que busca el interesado, y no se pierde en el chat.');
		} else {
			const [cMin, cMax] = SUPUESTOS.alquileres[uno(r, 'i_alquileres')];
			const liq = uno(r, 'i_liquidacion');
			const minC = SUPUESTOS.liquidacionMinPorContrato[liq];
			if (minC === 0) yaEnSistema.push('La liquidación a propietarios ya la hacés con un sistema.');
			else {
				const sem = SUPUESTOS.semanasPorMes;
				const hr = fila(
					'Liquidar a los propietarios',
					`${minC} minutos por contrato, una vez por mes`,
					`${textoDe('i_liquidacion', liq)}, ${textoDe('i_alquileres', uno(r, 'i_alquileres')).toLowerCase()} alquileres`,
					[(cMin * minC) / 60 / sem, (cMax * minC) / 60 / sem],
				);
				proponer(
					hr,
					'Liquidación con lo cobrado y los gastos en un solo lugar',
					liq === 'mano' ? 'Cada mes la liquidación a los propietarios se arma a mano.' : 'Cada mes la liquidación a los propietarios se arma en un Excel.',
					'Lo cobrado, la comisión y los gastos de cada propietario quedan registrados juntos, y armás la liquidación desde ahí.',
				);
			}

			const aj = uno(r, 'i_ajustes');
			if (aj === 'sistema') yaEnSistema.push('Los ajustes de los alquileres ya los llevás con un sistema.');
			else {
				// No suma horas en el cálculo (el valor está en no equivocarse con el monto): sin fila.
				proponer(
					[0, 0],
					'Ajustes con el índice y la fecha cargados en cada contrato',
					aj === 'excel' ? 'Los ajustes se calculan en un Excel, contrato por contrato.' : 'Los ajustes se calculan a mano o con calculadora.',
					'Cada contrato tiene su índice y su frecuencia de ajuste cargados, y ves qué contratos ajustan este mes.',
				);
			}

			const at = uno(r, 'i_atrasos');
			if (at === 'sistema') yaEnSistema.push('El seguimiento de atrasos ya lo llevás con un sistema.');
			else {
				const cuenta = at === 'uno_por_uno' ? 'Revisar quién no pagó y escribirle' : at === 'planilla' ? 'Cruzar pagos con la planilla' : '';
				const hr = fila('Seguir a los inquilinos atrasados', cuenta, textoDe('i_atrasos', at), SUPUESTOS.atrasos[at]);
				const hoy =
					at === 'uno_por_uno'
						? 'Revisás quién no pagó y les escribís uno por uno.'
						: at === 'planilla'
							? 'Los atrasos se siguen en una planilla que se actualiza a mano.'
							: 'Los atrasos no se siguen: te enterás cuando el propietario reclama.';
				proponer(hr, 'Seguimiento de atrasos', hoy, 'Ves en un lugar quién pagó y quién no, y cada atraso queda con su seguimiento.');
			}
			fallback = {
				titulo: 'Fichas de propietarios e inquilinos',
				hoy: 'Los datos de cada propietario e inquilino están repartidos entre contratos, planillas y el chat.',
				conSistema: 'Cada uno tiene su ficha con su contrato, sus pagos y sus mensajes, en un solo lugar.',
				horas: [0, 0],
				nota: NOTA_SIN_HORAS,
			};
		}
	} else if (rama === 'comercio') {
		const esDistri = rubro === 'distribuidora';
		anotar('c_pedidos', 'Pedidos en un solo lugar', 'Cada pedido queda registrado en un solo lugar, con su estado, y no hay que buscarlo en el chat.');
		stock('c_stock', 'stock');
		caja('c_caja');
		const fi = uno(r, 'c_fiado');
		if (fi === 'sistema') yaEnSistema.push(esDistri ? 'Las cuentas corrientes ya las llevás con un sistema.' : 'El fiado ya lo llevás con un sistema.');
		else if (fi !== 'no') {
			const nombre = esDistri ? 'La cuenta corriente' : 'El fiado';
			const hr = fila(
				esDistri ? 'Llevar las cuentas corrientes' : 'Llevar el fiado',
				fi === 'cuaderno' ? 'Sumar lo que debe cada uno y cobrar' : 'Actualizar la planilla a mano',
				textoDe('c_fiado', fi),
				SUPUESTOS.fiado[fi],
			);
			proponer(
				hr,
				'Cuentas corrientes de cada cliente',
				fi === 'cuaderno' ? `${nombre} se anota en un cuaderno.` : `${nombre} se lleva en un Excel.`,
				'Cada cliente tiene su cuenta con lo que debe y lo que pagó, y la ves en el momento de cobrar.',
			);
		}
	} else if (rama === 'gastro') {
		if (r.g_delivery !== 'no') {
			anotar('g_pedidos', 'Pedidos de delivery en un solo lugar', 'Cada pedido de delivery o para retirar queda registrado, con su estado, y no hay que buscarlo en el chat.');
		}
		stock('g_mercaderia', 'mercadería');
		caja('g_caja');
	} else {
		anotar(
			'anota',
			sust.x === 'turnos' ? 'Turnos en una agenda compartida' : 'Pedidos en un solo lugar',
			sust.x === 'turnos'
				? 'Cada turno queda anotado con día, hora y cliente, y ves la agenda del día en una sola pantalla.'
				: 'Cada pedido queda registrado en un solo lugar, con su estado, y no hay que buscarlo en el chat.',
		);
		stock('stock', 'stock');
		caja('caja');
	}

	// Total: la suma de las filas ya redondeadas (así la tabla suma a la vista).
	const total: Horas = [filas.reduce((s, f) => s + f.horas[0], 0), filas.reduce((s, f) => s + f.horas[1], 0)];

	// Orden: por las horas de esa tarea, de más a menos; a igual máximo, por el mínimo; el resto, en el orden en que se armaron.
	const cambios = cand
		.map((c) => c.cambio)
		.sort((a, b) => b.horas[1] - a.horas[1] || b.horas[0] - a.horas[0])
		.slice(0, 3);
	// El fallback solo completa cuando hay algo para cambiar; si no hace falta cambiar nada, no se inventa.
	if (cambios.length > 0 && cambios.length < 3) cambios.push(fallback);

	const sinCambiar = [...yaEnSistema];
	if (!sinCambiar.length) {
		sinCambiar.push(
			canales.includes('whatsapp')
				? 'Que tus clientes te escriban por WhatsApp: ya lo usan y les queda cómodo. Lo que conviene ordenar es lo que pasa después.'
				: 'La forma en que tus clientes te contactan. Lo que conviene ordenar es lo que pasa después.',
		);
	}
	if (!cambios.length) sinCambiar.unshift('Con lo que contaste no vemos nada que haga falta cambiar ahora.');

	const pesa = typeof r.pesa === 'string' ? r.pesa.trim() : '';
	return { rubro, rama, filas, total, cambios, sinCambiar, ...(pesa ? { pesa } : {}), version: VERSION_CALCULO };
}
