// Lo que identifica y valida a un lead: código, id, WhatsApp y la validación del envío.
// Sin imports de Astro ni de Node: corre en el navegador y en el Worker (usa `crypto` global).
import { PRIVACIDAD_VERSION } from './privacidad';
import { PREGUNTAS, VALORES_RUBRO, idsSecuencia, respuestaValida } from './preguntas';
import type { EnvioLead, Respuestas, ResultadoValidacion } from './tipos';

// ---------- código e id ----------

/** Sin O/0, I/1 ni L: el código se dicta y se escribe por WhatsApp. 31 caracteres. */
export const ALFABETO_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODIGO_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Código de 5 caracteres, con `crypto.getRandomValues` (descartando los valores que sesgarían el reparto). */
export function nuevoCodigo(): string {
	const n = ALFABETO_CODIGO.length;
	const tope = 256 - (256 % n);
	let codigo = '';
	while (codigo.length < 5) {
		const bytes = crypto.getRandomValues(new Uint8Array(8));
		for (const b of bytes) {
			if (b < tope && codigo.length < 5) codigo += ALFABETO_CODIGO[b % n];
		}
	}
	return codigo;
}

export function nuevoId(): string {
	return crypto.randomUUID();
}

/**
 * Firma de lo que la persona cargó (respuestas, contacto y permiso de novedades). Si al volver a mandar la
 * firma cambió, el lead es otro dato: hace falta id y código nuevos, porque el endpoint trata el mismo id como un
 * repetido y no actualiza nada. Las claves van ordenadas para que el orden de carga no cambie la firma.
 */
export function firmaEnvio(respuestas: Respuestas, contacto: { nombre: string; negocio: string; whatsapp: string; novedades: boolean }): string {
	const ordenado = (o: object) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
	return JSON.stringify([ordenado(respuestas), ordenado(contacto)]);
}

// ---------- WhatsApp ----------

/**
 * Normaliza un WhatsApp argentino a E.164 sin '+': '549' + 10 dígitos (característica sin 0 + número sin 15).
 * Acepta '261 722-2711', '0261 15 722-2711', '+54 9 261 7222711', '2617222711', '11 2345 6789'.
 * Un número extranjero (con '+' o '00' y otro código de país) se acepta tal cual si tiene de 8 a 15 dígitos.
 * Cualquier otra cosa devuelve null.
 */
export function normalizarWhatsApp(entrada: string): string | null {
	if (typeof entrada !== 'string') return null;
	const t = entrada.trim();
	if (t.length > 40 || !/^[+\d\s().-]+$/.test(t)) return null;
	let d = t.replace(/\D/g, '');
	let internacional = t.startsWith('+');
	if (d.startsWith('00')) {
		d = d.slice(2);
		internacional = true;
	}
	if (internacional && !d.startsWith('54')) {
		return d.length >= 8 && d.length <= 15 && !d.startsWith('0') ? d : null;
	}
	// Argentina: se le sacan el 54, el 9 de celular, el 0 inicial y el 15 de después de la característica.
	if (d.startsWith('54') && (internacional || d.length > 10)) d = d.slice(2);
	if (d.startsWith('9') && d.length === 11) d = d.slice(1);
	if (d.startsWith('0')) d = d.slice(1);
	if (d.length === 12) {
		// Con el 15 (característica de 2, 3 o 4 dígitos + 15 + abonado): queda en 10.
		if (d.startsWith('11') && d.slice(2, 4) === '15') d = d.slice(0, 2) + d.slice(4);
		else if (d.slice(3, 5) === '15') d = d.slice(0, 3) + d.slice(5);
		else if (d.slice(4, 6) === '15') d = d.slice(0, 4) + d.slice(6);
	}
	// Una característica argentina empieza con 11 (Buenos Aires), 2 o 3.
	if (d.length !== 10 || !/^(11|[23])/.test(d)) return null;
	return '549' + d;
}

// ---------- validación del envío ----------

const MAX = { nombre: 60, negocio: 80, whatsapp: 40, origen: 60 };

/** Saca caracteres de control, junta los espacios y recorta. */
function limpiar(s: string): string {
	return s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}

function esObjeto(x: unknown): x is Record<string, unknown> {
	return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/**
 * Valida y limpia lo que manda el navegador. No calcula nada: las horas y las estrellas las pone el servidor.
 * - Cada respuesta tiene que ser válida para su pregunta; un id que no existe es un error.
 * - Las respuestas de preguntas que no están en la secuencia (otra rama) se descartan, no son error.
 * - `origen` se recorta a 60 caracteres (es lo único que no se rechaza por largo: no vale perder un lead por un utm largo).
 */
export function validarEnvio(x: unknown): ResultadoValidacion {
	const no = (motivo: string): ResultadoValidacion => ({ ok: false, motivo });
	if (!esObjeto(x)) return no('El envío tiene que ser un objeto.');

	if (typeof x.id !== 'string' || !UUID_RE.test(x.id.toLowerCase())) return no('id');
	const codigo = typeof x.codigo === 'string' ? x.codigo.trim().toUpperCase() : '';
	if (!CODIGO_RE.test(codigo)) return no('codigo');

	// Respuestas
	if (!esObjeto(x.respuestas)) return no('respuestas');
	const crudas = x.respuestas as Respuestas;
	for (const id of Object.keys(crudas)) if (!Object.hasOwn(PREGUNTAS, id)) return no(`respuestas.${id}`);
	if (typeof crudas.rubro !== 'string' || !VALORES_RUBRO.includes(crudas.rubro)) return no('respuestas.rubro');
	const respuestas: Respuestas = {};
	for (const id of idsSecuencia(crudas)) {
		const p = PREGUNTAS[id];
		const v = crudas[id];
		if (!respuestaValida(p, v)) return no(`respuestas.${id}`);
		if (v === undefined) continue; // solo puede ser la pregunta opcional
		if (p.tipo === 'texto') {
			const t = limpiar(v as string);
			if (t) respuestas[id] = t;
		} else respuestas[id] = v as string | string[];
	}

	// Contacto
	if (!esObjeto(x.contacto)) return no('contacto');
	const c = x.contacto;
	if (typeof c.nombre !== 'string' || typeof c.negocio !== 'string' || typeof c.whatsapp !== 'string') return no('contacto');
	const nombre = limpiar(c.nombre);
	const negocio = limpiar(c.negocio);
	const whatsapp = limpiar(c.whatsapp);
	if (!nombre || nombre.length > MAX.nombre) return no('contacto.nombre');
	if (!negocio || negocio.length > MAX.negocio) return no('contacto.negocio');
	if (whatsapp.length > MAX.whatsapp || normalizarWhatsApp(whatsapp) === null) return no('contacto.whatsapp');
	if (c.novedades !== undefined && typeof c.novedades !== 'boolean') return no('contacto.novedades');

	// Resto
	const privacidad = typeof x.privacidad === 'string' ? limpiar(x.privacidad) : '';
	if (privacidad !== PRIVACIDAD_VERSION) return no('privacidad');
	if (typeof x.ms !== 'number' || !Number.isFinite(x.ms) || x.ms < 0) return no('ms');
	if (x.web !== undefined && typeof x.web !== 'string') return no('web');
	if (x.origen !== undefined && typeof x.origen !== 'string') return no('origen');
	const origen = typeof x.origen === 'string' ? limpiar(x.origen).slice(0, MAX.origen) : '';

	const envio: EnvioLead = {
		id: x.id.toLowerCase(),
		codigo,
		respuestas,
		contacto: { nombre, negocio, whatsapp, novedades: c.novedades === true },
		privacidad,
		ms: x.ms,
		...(typeof x.web === 'string' ? { web: x.web } : {}),
		...(origen ? { origen } : {}),
	};
	return { ok: true, envio };
}
