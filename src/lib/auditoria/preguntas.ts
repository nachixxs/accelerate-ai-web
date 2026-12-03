// Preguntas de la auditoría gratis. Portadas de la versión de Colo (tronco y ramas aprobados el 18/11/2026)
// con `valor` estable sin tildes: lo que se guarda y lo que usa el cálculo es el `valor`, nunca el texto.
// Sin imports de Astro ni de Node: corre en el navegador y en el Worker.
import type { Opcion, Pregunta, Rama, Respuestas, Rubro } from './tipos';

const op = (valor: string, texto: string): Opcion => ({ valor, texto });

export interface InfoRubro {
	valor: Rubro;
	texto: string; // opción de la pregunta
	corto: string; // para el perfil del informe
}

export const RUBROS: InfoRubro[] = [
	{ valor: 'veterinaria', texto: 'Veterinaria', corto: 'Veterinaria' },
	{ valor: 'inmobiliaria', texto: 'Inmobiliaria', corto: 'Inmobiliaria' },
	{ valor: 'comercio', texto: 'Comercio o almacén', corto: 'Comercio' },
	{ valor: 'distribuidora', texto: 'Distribuidora', corto: 'Distribuidora' },
	{ valor: 'gastronomia', texto: 'Gastronomía', corto: 'Gastronomía' },
	{ valor: 'turnos', texto: 'Servicios con turnos (peluquería, consultorio, estética)', corto: 'Servicios con turnos' },
	{ valor: 'otro', texto: 'Otro', corto: 'Otro' },
];

export const VALORES_RUBRO: string[] = RUBROS.map((r) => r.valor);

const OP_ANOTA = [
	op('papel', 'Cuaderno o agenda de papel'),
	op('excel', 'Excel'),
	op('agenda', 'Agenda del celular'),
	op('sistema', 'Un sistema'),
	op('no', 'No los anoto'),
];
const OP_CAJA = [
	op('mano', 'A mano, todos los días'),
	op('excel', 'En Excel'),
	op('sistema', 'Con un sistema'),
	op('no_diaria', 'No la cierro todos los días'),
];

export const PREGUNTAS: Record<string, Pregunta> = {
	rubro: {
		id: 'rubro',
		titulo: '¿De qué rubro es tu negocio?',
		tipo: 'una',
		opciones: RUBROS.map((r) => op(r.valor, r.texto)),
	},
	personas: {
		id: 'personas',
		titulo: '¿Cuántas personas trabajan en el negocio, contándote a vos?',
		tipo: 'una',
		opciones: [op('solo', 'Solo yo'), op('2_3', '2 o 3'), op('4_10', '4 a 10'), op('mas_10', 'Más de 10')],
	},
	canales: {
		id: 'canales',
		titulo: '¿Por dónde te escriben o te consultan tus clientes?',
		ayuda: 'Podés marcar varias.',
		tipo: 'varias',
		opciones: [
			op('whatsapp', 'WhatsApp'),
			op('telefono', 'Teléfono'),
			op('persona', 'En persona'),
			op('redes', 'Redes sociales'),
			op('web', 'Una web o sistema'),
		],
	},
	mensajes: {
		id: 'mensajes',
		titulo: '¿Cuántos mensajes de WhatsApp contestás por día, más o menos?',
		tipo: 'una',
		opciones: [op('menos_10', 'Menos de 10'), op('10_30', '10 a 30'), op('30_60', '30 a 60'), op('mas_60', 'Más de 60')],
	},
	pesa: {
		id: 'pesa',
		titulo: '¿Qué tarea te saca más tiempo en la semana y te gustaría sacarte de encima?',
		ayuda: 'Contalo con tus palabras. Si no se te ocurre nada, podés dejarla en blanco.',
		tipo: 'texto',
		opcional: true,
		maximo: 500,
	},

	// General (servicios con turnos y otro)
	anota: { id: 'anota', titulo: '¿Dónde anotás los turnos o pedidos?', tipo: 'una', opciones: OP_ANOTA },
	stock: {
		id: 'stock',
		titulo: '¿Cómo controlás el stock?',
		tipo: 'una',
		opciones: [
			op('no', 'No lo controlo'),
			op('ojo', 'A ojo o en cuaderno'),
			op('excel', 'En Excel'),
			op('sistema', 'Con un sistema'),
			op('no_vendo', 'No vendo productos'),
		],
	},
	caja: { id: 'caja', titulo: '¿Cómo cerrás la caja?', tipo: 'una', opciones: OP_CAJA },

	// Veterinaria
	v_turnos: { id: 'v_turnos', titulo: '¿Dónde anotás los turnos?', tipo: 'una', opciones: OP_ANOTA },
	v_vacunas: {
		id: 'v_vacunas',
		titulo: '¿Cómo les avisás a los dueños de las vacunas o controles que vencen?',
		tipo: 'una',
		opciones: [
			op('no_avisa', 'No les aviso'),
			op('uno_por_uno', 'Les escribo uno por uno'),
			op('masivo', 'Les mando un mensaje a todos juntos'),
			op('sistema', 'Lo avisa un sistema'),
		],
	},
	v_historia: {
		id: 'v_historia',
		titulo: '¿Dónde está la historia de cada mascota?',
		tipo: 'una',
		opciones: [op('papel', 'Fichas de papel'), op('excel', 'Excel'), op('sistema', 'Un sistema'), op('memoria', 'La mayoría en la memoria')],
	},
	v_stock: {
		id: 'v_stock',
		titulo: '¿Cómo controlás el stock de alimento, medicamentos o accesorios?',
		tipo: 'una',
		opciones: [
			op('no_vendo', 'No vendo productos'),
			op('ojo', 'A ojo o en cuaderno'),
			op('excel', 'En Excel'),
			op('sistema', 'Con un sistema'),
			op('no', 'No lo controlo'),
		],
	},
	v_caja: { id: 'v_caja', titulo: '¿Cómo cerrás la caja?', tipo: 'una', opciones: OP_CAJA },

	// Inmobiliaria
	i_alquileres: {
		id: 'i_alquileres',
		titulo: '¿Cuántos alquileres administrás?',
		tipo: 'una',
		opciones: [
			op('ninguno', 'Ninguno, solo vendo'),
			op('menos_30', 'Menos de 30'),
			op('de_30_a_100', '30 a 100'),
			op('de_100_a_300', '100 a 300'),
			op('mas_300', 'Más de 300'),
		],
	},
	i_ajustes: {
		id: 'i_ajustes',
		titulo: '¿Cómo calculás los ajustes de los alquileres?',
		tipo: 'una',
		opciones: [op('mano', 'A mano o con calculadora'), op('excel', 'En Excel'), op('sistema', 'Con un sistema')],
	},
	i_liquidacion: {
		id: 'i_liquidacion',
		titulo: '¿Cómo hacés la liquidación a los propietarios?',
		tipo: 'una',
		opciones: [op('mano', 'A mano'), op('excel', 'En Excel'), op('sistema', 'Con un sistema')],
	},
	i_atrasos: {
		id: 'i_atrasos',
		titulo: '¿Cómo seguís a los inquilinos que se atrasan?',
		tipo: 'una',
		opciones: [
			op('no_control', 'No llevo un control'),
			op('uno_por_uno', 'Les escribo uno por uno'),
			op('planilla', 'Con una planilla'),
			op('sistema', 'Con un sistema'),
		],
	},
	i_consultas: {
		id: 'i_consultas',
		titulo: '¿Dónde anotás las consultas de los interesados?',
		tipo: 'una',
		opciones: [
			op('papel', 'Cuaderno'),
			op('excel', 'Excel'),
			op('agenda', 'Agenda del celular'),
			op('sistema', 'Un sistema'),
			op('no', 'No las anoto'),
		],
	},

	// Comercio y distribuidora
	c_pedidos: { id: 'c_pedidos', titulo: '¿Dónde anotás los pedidos?', tipo: 'una', opciones: OP_ANOTA },
	c_stock: {
		id: 'c_stock',
		titulo: '¿Cómo controlás el stock?',
		tipo: 'una',
		opciones: [op('ojo', 'A ojo o en cuaderno'), op('excel', 'En Excel'), op('sistema', 'Con un sistema'), op('no', 'No lo controlo')],
	},
	c_caja: { id: 'c_caja', titulo: '¿Cómo cerrás la caja?', tipo: 'una', opciones: OP_CAJA },
	c_fiado: {
		id: 'c_fiado',
		titulo: '¿Vendés fiado o en cuenta corriente?',
		tipo: 'una',
		opciones: [
			op('no', 'No'),
			op('cuaderno', 'Sí, lo anoto en un cuaderno'),
			op('excel', 'Sí, en Excel'),
			op('sistema', 'Sí, con un sistema'),
		],
	},

	// Gastronomía
	g_delivery: {
		id: 'g_delivery',
		titulo: '¿Tomás pedidos para delivery o para retirar?',
		tipo: 'una',
		opciones: [op('si', 'Sí'), op('no', 'No')],
	},
	g_pedidos: {
		id: 'g_pedidos',
		titulo: '¿Dónde anotás esos pedidos?',
		tipo: 'una',
		opciones: [
			op('papel', 'Cuaderno o comanda de papel'),
			op('excel', 'Excel'),
			op('agenda', 'Agenda del celular'),
			op('sistema', 'Un sistema'),
			op('no', 'No los anoto'),
		],
	},
	g_mercaderia: {
		id: 'g_mercaderia',
		titulo: '¿Cómo controlás la mercadería?',
		tipo: 'una',
		opciones: [
			op('ojo', 'A ojo'),
			op('cuaderno', 'En cuaderno'),
			op('excel', 'En Excel'),
			op('sistema', 'Con un sistema'),
			op('no', 'No la controlo'),
		],
	},
	g_caja: { id: 'g_caja', titulo: '¿Cómo cerrás la caja?', tipo: 'una', opciones: OP_CAJA },
};

export function ramaDe(rubro: unknown): Rama {
	switch (rubro) {
		case 'veterinaria':
			return 'vete';
		case 'inmobiliaria':
			return 'inmo';
		case 'comercio':
		case 'distribuidora':
			return 'comercio';
		case 'gastronomia':
			return 'gastro';
		default:
			return 'general';
	}
}

/** Rubro que se asume mientras todavía no eligió uno: así el "Pregunta 3 de N" no salta al elegirlo (el comercio es la rama más común). */
const RAMA_SIN_RUBRO: Rama = 'comercio';

const TRONCO = ['rubro', 'personas', 'canales', 'mensajes'];

/** Ids de las preguntas que corresponden a estas respuestas. Se recalcula con cada respuesta: así funcionan los saltos. */
export function idsSecuencia(r: Respuestas): string[] {
	const rama = VALORES_RUBRO.includes(r.rubro as string) ? ramaDe(r.rubro) : RAMA_SIN_RUBRO;
	const s = [...TRONCO];
	if (rama === 'vete') s.push('v_turnos', 'v_vacunas', 'v_historia', 'v_stock', 'v_caja');
	else if (rama === 'inmo') {
		s.push('i_alquileres');
		if (r.i_alquileres === 'ninguno') s.push('i_consultas');
		else s.push('i_ajustes', 'i_liquidacion', 'i_atrasos');
	} else if (rama === 'comercio') s.push('c_pedidos', 'c_stock', 'c_caja', 'c_fiado');
	else if (rama === 'gastro') {
		s.push('g_delivery');
		if (r.g_delivery !== 'no') s.push('g_pedidos');
		s.push('g_mercaderia', 'g_caja');
	} else s.push('anota', 'stock', 'caja');
	s.push('pesa');
	return s;
}

export function secuencia(r: Respuestas): Pregunta[] {
	return idsSecuencia(r).map((id) => PREGUNTAS[id]);
}

/** Solo las respuestas de la secuencia actual (si cambió el rubro, las de otra rama se ignoran). */
export function usadas(r: Respuestas): Respuestas {
	const salida: Respuestas = {};
	for (const id of idsSecuencia(r)) if (r[id] !== undefined) salida[id] = r[id];
	return salida;
}

/** ¿El valor sirve para esta pregunta? Una 'texto' opcional vacía sirve. */
export function respuestaValida(p: Pregunta, v: unknown): boolean {
	if (p.tipo === 'texto') {
		if (v === undefined || v === '') return !!p.opcional;
		return typeof v === 'string' && v.trim().length <= (p.maximo ?? 500) && (!!p.opcional || v.trim().length > 0);
	}
	const validos = (p.opciones ?? []).map((o) => o.valor);
	if (p.tipo === 'una') return typeof v === 'string' && validos.includes(v);
	return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && validos.includes(x)) && new Set(v).size === v.length;
}

/** ¿Están contestadas, con valores válidos, todas las preguntas de la secuencia? */
export function completas(r: Respuestas): boolean {
	return secuencia(r).every((p) => respuestaValida(p, r[p.id]));
}

/** Texto que ve la persona para el valor guardado de una pregunta de opciones ('papel' → 'Cuaderno o agenda de papel'). */
export function textoDe(id: string, valor: string): string {
	return PREGUNTAS[id]?.opciones?.find((o) => o.valor === valor)?.texto ?? valor;
}
