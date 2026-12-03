// Respuestas de ejemplo, una por rama, para los tests del núcleo y del endpoint.
import type { EnvioLead, Respuestas } from '../../src/lib/auditoria/tipos';

export const vete: Respuestas = {
	rubro: 'veterinaria',
	personas: '2_3',
	canales: ['whatsapp', 'persona'],
	mensajes: '10_30',
	v_turnos: 'papel',
	v_vacunas: 'uno_por_uno',
	v_historia: 'papel',
	v_stock: 'ojo',
	v_caja: 'mano',
};

export const inmoConAlquileres: Respuestas = {
	rubro: 'inmobiliaria',
	personas: '2_3',
	canales: ['whatsapp'],
	mensajes: '10_30',
	i_alquileres: 'de_30_a_100',
	i_ajustes: 'mano',
	i_liquidacion: 'mano',
	i_atrasos: 'uno_por_uno',
};

export const inmoSoloVende: Respuestas = {
	rubro: 'inmobiliaria',
	personas: 'solo',
	canales: ['whatsapp', 'telefono'],
	mensajes: 'menos_10',
	i_alquileres: 'ninguno',
	i_consultas: 'papel',
};

export const comercio: Respuestas = {
	rubro: 'comercio',
	personas: '4_10',
	canales: ['whatsapp', 'redes'],
	mensajes: '30_60',
	c_pedidos: 'excel',
	c_stock: 'sistema',
	c_caja: 'sistema',
	c_fiado: 'no',
};

export const distribuidora: Respuestas = {
	rubro: 'distribuidora',
	personas: '2_3',
	canales: ['whatsapp', 'telefono'],
	mensajes: 'mas_60',
	c_pedidos: 'papel',
	c_stock: 'excel',
	c_caja: 'mano',
	c_fiado: 'cuaderno',
};

export const gastroConDelivery: Respuestas = {
	rubro: 'gastronomia',
	personas: '2_3',
	canales: ['whatsapp'],
	mensajes: '10_30',
	g_delivery: 'si',
	g_pedidos: 'papel',
	g_mercaderia: 'ojo',
	g_caja: 'mano',
};

export const gastroSinDelivery: Respuestas = {
	rubro: 'gastronomia',
	personas: 'solo',
	canales: ['persona'],
	mensajes: 'menos_10',
	g_delivery: 'no',
	g_mercaderia: 'excel',
	g_caja: 'excel',
};

export const turnos: Respuestas = {
	rubro: 'turnos',
	personas: 'solo',
	canales: ['persona'],
	mensajes: '10_30',
	anota: 'agenda',
	stock: 'no_vendo',
	caja: 'excel',
};

export const otro: Respuestas = {
	rubro: 'otro',
	personas: '4_10',
	canales: ['telefono'],
	mensajes: '30_60',
	anota: 'no',
	stock: 'no',
	caja: 'no_diaria',
};

export const todoEnSistema: Respuestas = {
	rubro: 'comercio',
	personas: 'solo',
	canales: ['whatsapp'],
	mensajes: 'menos_10',
	c_pedidos: 'sistema',
	c_stock: 'sistema',
	c_caja: 'sistema',
	c_fiado: 'sistema',
};

export const TODAS: Record<string, Respuestas> = {
	vete,
	inmoConAlquileres,
	inmoSoloVende,
	comercio,
	distribuidora,
	gastroConDelivery,
	gastroSinDelivery,
	turnos,
	otro,
	todoEnSistema,
};

export const ID = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b';

/** Un envío válido del navegador (con un `ms` de persona, no de robot). */
export function envio(cambios: Partial<EnvioLead> = {}): EnvioLead {
	return {
		id: ID,
		codigo: 'K7M2Q',
		respuestas: gastroConDelivery,
		contacto: { nombre: 'Ana', negocio: 'Peluquería Sol', whatsapp: '261 722-2711', novedades: false },
		privacidad: '2026-12-03',
		ms: 95_000,
		...cambios,
	};
}
