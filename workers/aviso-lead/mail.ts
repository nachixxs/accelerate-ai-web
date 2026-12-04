// Lógica pura del aviso por mail: validar el pedido, armar asunto, cuerpo y MIME. Sin `cloudflare:email` ni Node:
// se importa igual desde vitest. El envío en sí está en index.ts.
import { textoHoras } from '../../src/lib/auditoria/calculo';
import { CODIGO_RE } from '../../src/lib/auditoria/lead';

export interface DatosAviso {
	codigo: string;
	rubro: string;
	horasMin: number;
	horasMax: number;
	estrellas: number;
}

export const MAX_PEDIDO = 1024;
const RUBRO_RE = /^[a-z_]{1,32}$/;

/** `null` si algo no cierra. Solo mira los 5 campos; cualquier otro (nombre, WhatsApp...) se descarta acá. */
export function validarAviso(x: unknown): DatosAviso | null {
	if (typeof x !== 'object' || x === null || Array.isArray(x)) return null;
	const { codigo, rubro, horasMin, horasMax, estrellas } = x as Record<string, unknown>;
	if (typeof codigo !== 'string' || !CODIGO_RE.test(codigo)) return null;
	if (typeof rubro !== 'string' || !RUBRO_RE.test(rubro)) return null;
	const horaOk = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1000;
	if (!horaOk(horasMin) || !horaOk(horasMax) || horasMin > horasMax) return null;
	if (typeof estrellas !== 'number' || !Number.isInteger(estrellas) || estrellas < 1 || estrellas > 5) return null;
	return { codigo, rubro, horasMin, horasMax, estrellas };
}

export const armarAsunto = (d: DatosAviso): string => `Nuevo lead de la auditoría: ${d.codigo}`;

/** "2026-12-03 20:57" en hora de Argentina. */
export function horaArgentina(fecha: Date): string {
	return new Intl.DateTimeFormat('sv-SE', {
		timeZone: 'America/Argentina/Buenos_Aires',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
	}).format(fecha);
}

/**
 * Cuerpo del mail (texto plano). Una sola función: para sumar un dato después, una línea más en `lineas`.
 * Sin datos personales: en /legal no figura ningún proveedor de mail.
 */
export function armarCuerpo(d: DatosAviso, fecha: Date): string {
	const lineas = [
		'Llegó un lead nuevo de la auditoría gratis.',
		'',
		`Código: ${d.codigo}`,
		`Rubro: ${d.rubro}`,
		`Horas por semana: ${textoHoras([d.horasMin, d.horasMax])}`,
		`Estrellas: ${d.estrellas} de 5`,
		`Hora: ${horaArgentina(fecha)} (Argentina)`,
		'',
		'Para ver el lead completo:',
		`npx wrangler d1 execute accelerate-leads --remote --command "SELECT * FROM leads WHERE codigo = '${d.codigo}'"`,
	];
	return lineas.join('\r\n') + '\r\n';
}

/** RFC 2047: `=?UTF-8?B?...?=`, partido en palabras de hasta 45 bytes (sin cortar un carácter) para no pasar los 75 caracteres. */
export function codificarAsunto(asunto: string): string {
	if (/^[\x20-\x7e]*$/.test(asunto)) return asunto;
	const enc = new TextEncoder();
	const trozos: string[] = [];
	let actual = '';
	for (const c of asunto) {
		if (enc.encode(actual + c).length > 45) {
			trozos.push(actual);
			actual = '';
		}
		actual += c;
	}
	if (actual) trozos.push(actual);
	return trozos.map((t) => `=?UTF-8?B?${base64(enc.encode(t))}?=`).join('\r\n ');
}

function base64(bytes: Uint8Array): string {
	let s = '';
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s);
}

const sinSaltos = (s: string): string => {
	if (/[\r\n]/.test(s)) throw new Error('cabecera con salto de línea');
	return s;
};

export interface ParamsMime {
	desde: string;
	para: string;
	asunto: string;
	cuerpo: string;
	fecha: Date;
	/** Parte local del Message-ID (por ejemplo un UUID). */
	idMensaje: string;
}

/** Mensaje crudo (RFC 5322) con CRLF, listo para `new EmailMessage(desde, para, crudo)`. */
export function armarMime(p: ParamsMime): string {
	const dominio = sinSaltos(p.desde).split('@')[1] ?? 'accelerate.com.ar';
	const cabeceras = [
		`From: ${p.desde}`,
		`To: ${sinSaltos(p.para)}`,
		`Subject: ${codificarAsunto(sinSaltos(p.asunto))}`,
		`Date: ${p.fecha.toUTCString().replace('GMT', '+0000')}`,
		`Message-ID: <${sinSaltos(p.idMensaje)}@${dominio}>`,
		'MIME-Version: 1.0',
		'Content-Type: text/plain; charset=UTF-8',
		'Content-Transfer-Encoding: 8bit',
	];
	return `${cabeceras.join('\r\n')}\r\n\r\n${p.cuerpo.replace(/\r?\n/g, '\r\n')}`;
}
