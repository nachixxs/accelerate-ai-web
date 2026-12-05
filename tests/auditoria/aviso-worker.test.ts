import { describe, expect, it, vi } from 'vitest';

vi.mock('cloudflare:email', () => ({
	EmailMessage: class {
		constructor(
			public from: string,
			public to: string,
			public raw: string,
		) {}
	},
}));

import { atender } from '../../workers/aviso-lead/index';
import type { Env } from '../../workers/aviso-lead/index';
import { armarAsunto, armarCuerpo, armarMime, codificarAsunto, validarAviso } from '../../workers/aviso-lead/mail';

const datos = { codigo: 'K7M2Q', rubro: 'gastronomia', horasMin: 5.5, horasMax: 10, estrellas: 4 };
const fecha = new Date('2026-12-03T23:57:00Z'); // 20:57 en Argentina

const decodificar = (campo: string) =>
	campo
		.split(/\r\n /)
		.map((p) => /^=\?UTF-8\?B\?(.+)\?=$/.exec(p)?.[1] ?? '')
		.map((b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))))
		.join('');

describe('validarAviso', () => {
	it('acepta los 5 campos y descarta lo demás', () => {
		expect(validarAviso({ ...datos, nombre: 'Ana', whatsapp: '2617222711' })).toEqual(datos);
	});
	const malos: [string, unknown][] = [
		['no es objeto', [1]],
		['código con 0', { ...datos, codigo: 'K0M2Q' }],
		['código largo', { ...datos, codigo: 'K7M2QQ' }],
		['rubro con mayúsculas', { ...datos, rubro: 'Gastro' }],
		['rubro enorme', { ...datos, rubro: 'a'.repeat(40) }],
		['horas texto', { ...datos, horasMin: '5' }],
		['horas NaN', { ...datos, horasMax: Number.NaN }],
		['min mayor que max', { ...datos, horasMin: 11 }],
		['estrellas 0', { ...datos, estrellas: 0 }],
		['estrellas 6', { ...datos, estrellas: 6 }],
		['estrellas decimal', { ...datos, estrellas: 3.5 }],
		['falta un campo', { codigo: 'K7M2Q' }],
	];
	for (const [n, x] of malos) it(`rechaza: ${n}`, () => expect(validarAviso(x)).toBeNull());
});

describe('asunto', () => {
	it('lleva el código y con acento se codifica RFC 2047 y decodifica igual', () => {
		const a = armarAsunto(datos);
		expect(a).toBe('Nuevo lead de la auditoría: K7M2Q');
		const cod = codificarAsunto(a);
		expect(cod).toMatch(/^=\?UTF-8\?B\?/);
		expect(cod).not.toMatch(/[^\x20-\x7e\r\n]/);
		expect(decodificar(cod)).toBe(a);
	});
	it('un asunto largo con acentos se parte en palabras de menos de 75 caracteres y no corta letras', () => {
		const largo = 'Auditoría ñandú '.repeat(8);
		const cod = codificarAsunto(largo);
		for (const linea of cod.split('\r\n')) expect(linea.trim().length).toBeLessThanOrEqual(75);
		expect(decodificar(cod)).toBe(largo);
	});
	it('un asunto ASCII queda como está', () => expect(codificarAsunto('hola')).toBe('hola'));
});

describe('cuerpo', () => {
	const cuerpo = armarCuerpo(datos, fecha);
	it('trae código, rubro, horas, estrellas, la hora de Argentina y el comando para ver el lead', () => {
		expect(cuerpo).toContain('Código: K7M2Q');
		expect(cuerpo).toContain('Rubro: gastronomia');
		expect(cuerpo).toContain('Horas por semana: 5,5 a 10');
		expect(cuerpo).toContain('Estrellas: 4 de 5');
		expect(cuerpo).toContain('2026-12-03 20:57 (Argentina)');
		expect(cuerpo).toContain(`npx wrangler d1 execute accelerate-leads --remote --command "SELECT * FROM leads WHERE codigo = 'K7M2Q'"`);
	});
	it('no trae nombre, negocio ni WhatsApp', () => {
		expect(cuerpo).not.toMatch(/nombre|negocio|whatsapp|\bAna\b|Peluquer|\d{10}/i);
	});
});

describe('armarMime', () => {
	const mime = armarMime({ desde: 'avisos@accelerate.com.ar', para: 'yo@gmail.com', asunto: armarAsunto(datos), cuerpo: armarCuerpo(datos, fecha), fecha, idMensaje: 'abc-123' });
	const [cabeza, ...resto] = mime.split('\r\n\r\n');
	it('tiene las cabeceras obligatorias, con CRLF', () => {
		for (const h of ['From: avisos@accelerate.com.ar', 'To: yo@gmail.com', 'Subject: =?UTF-8?B?', 'Date: Thu, 03 Dec 2026 23:57:00 +0000', 'Message-ID: <abc-123@accelerate.com.ar>', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit']) {
			expect(cabeza).toContain(h);
		}
		expect(mime).not.toMatch(/(?<!\r)\n/);
	});
	it('separa cabecera y cuerpo con una línea vacía', () => {
		expect(resto.join('\r\n\r\n')).toContain('Código: K7M2Q');
	});
	it('rechaza saltos de línea en las cabeceras (inyección)', () => {
		expect(() => armarMime({ desde: 'a@accelerate.com.ar', para: 'x@y.com\r\nBcc: z@z.com', asunto: 's', cuerpo: 'c', fecha, idMensaje: 'i' })).toThrow();
	});
});

describe('handler', () => {
	const pedido = (cuerpo: unknown, metodo = 'POST') =>
		new Request('https://aviso-lead/', { method: metodo, body: metodo === 'POST' ? (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) : undefined });
	const entorno = (send = vi.fn(async (_m: unknown) => {})) => ({ AVISO_MAIL: { send } as unknown as Env['AVISO_MAIL'], AVISO_DESDE: 'avisos@accelerate.com.ar', AVISO_PARA: 'yo@gmail.com', send });

	it('204 y manda un mail con el MIME armado', async () => {
		const env = entorno();
		const res = await atender(pedido(datos), env, fecha);
		expect(res.status).toBe(204);
		expect(env.send).toHaveBeenCalledTimes(1);
		const msg = env.send.mock.calls[0][0] as { from: string; to: string; raw: string };
		expect(msg.from).toBe('avisos@accelerate.com.ar');
		expect(msg.to).toBe('yo@gmail.com');
		expect(msg.raw).toContain('Código: K7M2Q');
	});
	it('400 con cuerpo inválido, JSON roto o demasiado grande, sin mandar nada', async () => {
		const env = entorno();
		expect((await atender(pedido({ codigo: 'x' }), env)).status).toBe(400);
		expect((await atender(pedido('{ roto'), env)).status).toBe(400);
		expect((await atender(pedido({ ...datos, extra: 'x'.repeat(2000) }), env)).status).toBe(400);
		expect(env.send).not.toHaveBeenCalled();
	});
	it('503 sin el secreto AVISO_PARA: no manda nada y avisa sin datos', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const env = { ...entorno(), AVISO_PARA: undefined };
		expect((await atender(pedido(datos), env)).status).toBe(503);
		expect(env.send).not.toHaveBeenCalled();
		expect(JSON.stringify(warn.mock.calls)).toContain('AVISO_PARA');
		expect(JSON.stringify(warn.mock.calls)).not.toContain('K7M2Q');
		warn.mockRestore();
	});
	it('405 si no es POST', async () => {
		expect((await atender(pedido(null, 'GET'), entorno())).status).toBe(405);
	});
	it('502 si el envío falla, con log sin datos', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const env = entorno(
			vi.fn(async () => {
				throw new Error('destination address not verified');
			}),
		);
		expect((await atender(pedido(datos), env)).status).toBe(502);
		const log = JSON.stringify(warn.mock.calls);
		expect(log).toContain('not verified');
		expect(log).not.toContain('K7M2Q');
		warn.mockRestore();
	});
});
