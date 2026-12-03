import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITE_GLOBAL, LIMITE_POR_IP, MAX_CUERPO, hashIp, onRequest, onRequestPost } from '../../functions/api/auditoria';
import type { Env } from '../../functions/api/auditoria';
import { calcular } from '../../src/lib/auditoria/calculo';
import { baseFalsa } from './d1-falso';
import type { BaseFalsa } from './d1-falso';
import * as ej from './ejemplos';

let db: BaseFalsa;

beforeEach(() => {
	db = baseFalsa();
});
afterEach(() => {
	db.cerrar();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

let contador = 0;
/** Un UUID distinto por llamada (el único campo que tiene que cambiar entre dos leads). */
const uuid = () => `00000000-0000-4000-8000-${String(++contador).padStart(12, '0')}`;

function pedido(cuerpo: unknown, opciones: { ip?: string; tipo?: string | null; metodo?: string; crudo?: string } = {}): Request {
	const headers: Record<string, string> = {};
	if (opciones.tipo !== null) headers['Content-Type'] = opciones.tipo ?? 'application/json';
	if (opciones.ip) headers['CF-Connecting-IP'] = opciones.ip;
	return new Request('https://accelerate.ar/api/auditoria', {
		method: opciones.metodo ?? 'POST',
		headers,
		body: opciones.metodo === 'GET' || opciones.metodo === 'DELETE' ? undefined : (opciones.crudo ?? JSON.stringify(cuerpo)),
	});
}

const enviar = (cuerpo: unknown, opciones: Parameters<typeof pedido>[1] = {}, env: Env = { LEADS_DB: db }) =>
	onRequestPost({ request: pedido(cuerpo, opciones), env });

describe('POST /api/auditoria', () => {
	it('alta ok: 200 con el código, headers de JSON sin caché y la fila completa', async () => {
		const res = await enviar(ej.envio({ id: uuid(), origen: 'instagram' }), { ip: '200.1.1.1' });
		expect(res.status).toBe(200);
		expect(res.headers.get('Content-Type')).toContain('application/json');
		expect(res.headers.get('Cache-Control')).toBe('no-store');
		expect(await res.json()).toEqual({ ok: true, codigo: 'K7M2Q' });

		const [fila] = db.filas();
		const informe = calcular(ej.gastroConDelivery);
		expect(fila).toMatchObject({
			codigo: 'K7M2Q',
			origen: 'instagram',
			rubro: 'gastronomia',
			rama: 'gastro',
			version_calculo: informe.version,
			horas_min: 5.5,
			horas_max: 10,
			estrellas: 4,
			negocio: 'Peluquería Sol',
			nombre: 'Ana',
			whatsapp_e164: '5492617222711',
			novedades: 0,
			privacidad_version: '2026-12-03',
			sospechoso: 0,
			estado: 'nuevo',
			baja_solicitada: 0,
			eliminado_en: null,
			notas: null,
		});
		expect(JSON.parse(fila.respuestas_json as string)).toEqual(ej.gastroConDelivery);
		expect(fila.creado as string).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
	});

	it('guarda novedades = 1 cuando aceptó', async () => {
		const e = ej.envio({ id: uuid() });
		e.contacto.novedades = true;
		await enviar(e);
		expect(db.filas()[0].novedades).toBe(1);
	});

	it('la IP no se guarda cruda: solo un hash de 16 hex', async () => {
		await enviar(ej.envio({ id: uuid() }), { ip: '200.45.67.89' });
		const guardado = JSON.stringify(db.filas());
		expect(guardado).not.toContain('200.45.67.89');
		expect(db.filas()[0].ip_hash).toMatch(/^[0-9a-f]{16}$/);
	});

	it('el hash de la IP cambia de un día a otro y con la sal', async () => {
		const a = await hashIp('1.2.3.4', '2026-12-03');
		expect(a).toMatch(/^[0-9a-f]{16}$/);
		expect(await hashIp('1.2.3.4', '2026-12-04')).not.toBe(a);
		expect(await hashIp('1.2.3.4', '2026-12-03', 'sal')).not.toBe(a);
		expect(await hashIp('1.2.3.5', '2026-12-03')).not.toBe(a);
	});

	it('honeypot lleno: responde ok con el código y no guarda nada', async () => {
		const res = await enviar({ ...ej.envio({ id: uuid() }), web: 'https://spam.example' });
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, codigo: 'K7M2Q' });
		expect(db.filas()).toHaveLength(0);
	});

	it('honeypot lleno sin código válido: igual devuelve un código', async () => {
		const res = await enviar({ web: 'x' });
		const cuerpo = (await res.json()) as { ok: boolean; codigo: string };
		expect(cuerpo.ok).toBe(true);
		expect(cuerpo.codigo).toMatch(/^[A-Z2-9]{5}$/);
		expect(db.filas()).toHaveLength(0);
	});

	describe('inválido → 400', () => {
		const casos: [string, unknown][] = [
			['rubro fuera de la lista', ej.envio({ respuestas: { ...ej.comercio, rubro: 'astronauta' } })],
			['falta una respuesta', ej.envio({ respuestas: { rubro: 'comercio', personas: 'solo' } })],
			['WhatsApp inválido', ej.envio({ contacto: { nombre: 'Ana', negocio: 'Sol', whatsapp: '12345', novedades: false } })],
			['id que no es UUID', ej.envio({ id: 'hola' })],
			['no es un objeto', [1, 2]],
		];
		for (const [nombre, cuerpo] of casos) {
			it(nombre, async () => {
				const res = await enviar(cuerpo);
				expect(res.status).toBe(400);
				expect(await res.json()).toEqual({ ok: false, error: 'invalido' });
				expect(db.filas()).toHaveLength(0);
			});
		}
		it('JSON roto', async () => {
			const res = await enviar(null, { crudo: '{ no es json' });
			expect(res.status).toBe(400);
			expect(await res.json()).toEqual({ ok: false, error: 'invalido' });
		});
	});

	it('Content-Type que no es JSON → 415', async () => {
		const res = await enviar(ej.envio({ id: uuid() }), { tipo: 'text/plain' });
		expect(res.status).toBe(415);
		expect(await res.json()).toEqual({ ok: false, error: 'invalido' });
		expect((await enviar(ej.envio({ id: uuid() }), { tipo: null })).status).toBe(415);
	});

	it('Content-Type con charset sí se acepta', async () => {
		const res = await enviar(ej.envio({ id: uuid() }), { tipo: 'application/json; charset=utf-8' });
		expect(res.status).toBe(200);
	});

	it('cuerpo de más de 16 KB → 413', async () => {
		const grande = { ...ej.envio({ id: uuid() }), relleno: 'x'.repeat(MAX_CUERPO) };
		const res = await enviar(grande);
		expect(res.status).toBe(413);
		expect(await res.json()).toEqual({ ok: false, error: 'invalido' });
		expect(db.filas()).toHaveLength(0);
	});

	it('el tamaño se mide en bytes, no en caracteres', async () => {
		const res = await enviar(null, { crudo: JSON.stringify({ relleno: 'ñ'.repeat(MAX_CUERPO / 2 + 10) }) });
		expect(res.status).toBe(413);
	});

	it('otros métodos → 405 con Allow: POST', async () => {
		for (const metodo of ['GET', 'PUT', 'DELETE', 'PATCH']) {
			const res = await onRequest({ request: pedido(ej.envio({ id: uuid() }), { metodo }), env: { LEADS_DB: db } });
			expect(res.status, metodo).toBe(405);
			expect(res.headers.get('Allow')).toBe('POST');
			expect(res.headers.get('Cache-Control')).toBe('no-store');
			expect(await res.json()).toEqual({ ok: false, error: 'invalido' });
		}
		expect(db.filas()).toHaveLength(0);
	});

	it('sin el binding LEADS_DB → 503 sin-almacen', async () => {
		const res = await enviar(ej.envio({ id: uuid() }), {}, {});
		expect(res.status).toBe(503);
		expect(await res.json()).toEqual({ ok: false, error: 'sin-almacen' });
		expect(res.headers.get('Cache-Control')).toBe('no-store');
	});

	it('límite por IP: 5 por día y la sexta es 429', async () => {
		for (let i = 0; i < LIMITE_POR_IP; i++) {
			expect((await enviar(ej.envio({ id: uuid(), codigo: `AAAA${i + 2}` }), { ip: '10.0.0.1' })).status).toBe(200);
		}
		const sexta = await enviar(ej.envio({ id: uuid(), codigo: 'BBBB2' }), { ip: '10.0.0.1' });
		expect(sexta.status).toBe(429);
		expect(await sexta.json()).toEqual({ ok: false, error: 'limite' });
		expect(db.filas()).toHaveLength(LIMITE_POR_IP);
		// Otra IP sigue pasando.
		expect((await enviar(ej.envio({ id: uuid(), codigo: 'CCCC2' }), { ip: '10.0.0.2' })).status).toBe(200);
	});

	it('el límite por IP se renueva al otro día', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-12-03T15:00:00Z'));
		for (let i = 0; i < LIMITE_POR_IP; i++) await enviar(ej.envio({ id: uuid(), codigo: `AAAA${i + 2}` }), { ip: '10.0.0.1' });
		expect((await enviar(ej.envio({ id: uuid(), codigo: 'BBBB2' }), { ip: '10.0.0.1' })).status).toBe(429);
		vi.setSystemTime(new Date('2026-12-04T15:00:00Z'));
		expect((await enviar(ej.envio({ id: uuid(), codigo: 'BBBB3' }), { ip: '10.0.0.1' })).status).toBe(200);
	});

	it('tope diario global: con 300 leads de hoy, el siguiente es 429 aunque la IP sea nueva', async () => {
		const hoy = new Date().toISOString();
		const sql = `INSERT INTO leads (id, codigo, creado, rubro, rama, respuestas_json, version_calculo, horas_min, horas_max, estrellas, negocio, nombre, whatsapp_e164, privacidad_version, ip_hash)
			VALUES (?, ?, ?, 'otro', 'general', '{}', 'x', 1, 2, 1, 'n', 'n', '5492617222711', 'v', ?)`;
		for (let i = 0; i < LIMITE_GLOBAL; i++) {
			await db.prepare(sql).bind(`10000000-0000-4000-8000-${String(i).padStart(12, '0')}`, `X${String(i).padStart(4, '0')}`, hoy, `ip${i}`).run();
		}
		const res = await enviar(ej.envio({ id: uuid() }), { ip: '99.99.99.99' });
		expect(res.status).toBe(429);
		expect(await res.json()).toEqual({ ok: false, error: 'limite' });
		expect(db.filas()).toHaveLength(LIMITE_GLOBAL);
	});

	it('los leads de ayer no cuentan para el tope de hoy', async () => {
		const ayer = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
		const sql = `INSERT INTO leads (id, codigo, creado, rubro, rama, respuestas_json, version_calculo, horas_min, horas_max, estrellas, negocio, nombre, whatsapp_e164, privacidad_version, ip_hash)
			VALUES (?, ?, ?, 'otro', 'general', '{}', 'x', 1, 2, 1, 'n', 'n', '5492617222711', 'v', ?)`;
		for (let i = 0; i < LIMITE_GLOBAL; i++) {
			await db.prepare(sql).bind(`10000000-0000-4000-8000-${String(i).padStart(12, '0')}`, `X${String(i).padStart(4, '0')}`, ayer, `ip${i}`).run();
		}
		expect((await enviar(ej.envio({ id: uuid() }), { ip: '99.99.99.99' })).status).toBe(200);
	});

	it('idempotencia: el mismo id devuelve el mismo código con repetido:true y no duplica ni gasta cupo', async () => {
		const id = uuid();
		const primero = await enviar(ej.envio({ id }), { ip: '10.0.0.9' });
		expect(await primero.json()).toEqual({ ok: true, codigo: 'K7M2Q' });
		// El reintento puede traer otro código (el navegador lo generó de nuevo): manda el que ya se guardó.
		const segundo = await enviar(ej.envio({ id, codigo: 'ZZZZ2' }), { ip: '10.0.0.9' });
		expect(segundo.status).toBe(200);
		expect(await segundo.json()).toEqual({ ok: true, codigo: 'K7M2Q', repetido: true });
		expect(db.filas()).toHaveLength(1);
		// Ni siquiera con el cupo de la IP agotado.
		for (let i = 0; i < LIMITE_POR_IP - 1; i++) await enviar(ej.envio({ id: uuid(), codigo: `AAAA${i + 2}` }), { ip: '10.0.0.9' });
		const tercero = await enviar(ej.envio({ id }), { ip: '10.0.0.9' });
		expect(await tercero.json()).toEqual({ ok: true, codigo: 'K7M2Q', repetido: true });
	});

	it('si el código ya existe con otro id, se le da uno nuevo y se devuelve ese', async () => {
		await enviar(ej.envio({ id: uuid(), codigo: 'K7M2Q' }), { ip: '10.0.0.3' });
		const res = await enviar(ej.envio({ id: uuid(), codigo: 'K7M2Q' }), { ip: '10.0.0.4' });
		const cuerpo = (await res.json()) as { ok: boolean; codigo: string };
		expect(res.status).toBe(200);
		expect(cuerpo.codigo).not.toBe('K7M2Q');
		expect(cuerpo.codigo).toMatch(/^[A-Z2-9]{5}$/);
		expect(db.filas()).toHaveLength(2);
	});

	it('las estrellas y las horas que mande el cliente se ignoran: las calcula el servidor', async () => {
		const res = await enviar({ ...ej.envio({ id: uuid() }), estrellas: 1, horas: [999, 9999], horas_min: 0, horas_max: 0, total: [0, 0], sospechoso: 0 });
		expect(res.status).toBe(200);
		expect(db.filas()[0]).toMatchObject({ estrellas: 4, horas_min: 5.5, horas_max: 10 });
	});

	it('ms < 8000 se guarda con sospechoso = 1 (no se descarta); 8000 o más, 0', async () => {
		expect((await enviar(ej.envio({ id: uuid(), codigo: 'AAAA2', ms: 7999 }))).status).toBe(200);
		expect((await enviar(ej.envio({ id: uuid(), codigo: 'AAAA3', ms: 8000 }))).status).toBe(200);
		expect((await enviar(ej.envio({ id: uuid(), codigo: 'AAAA4', ms: 0 }))).status).toBe(200);
		const por = Object.fromEntries(db.filas().map((f) => [f.codigo as string, f.sospechoso]));
		expect(por).toEqual({ AAAA2: 1, AAAA3: 0, AAAA4: 1 });
	});

	it('cada rama de ejemplo se guarda', async () => {
		let i = 0;
		for (const respuestas of Object.values(ej.TODAS)) {
			const res = await enviar(ej.envio({ id: uuid(), codigo: `${'ABCDEFGHJK'[i]}AAA2`, respuestas }), { ip: `10.1.0.${++i}` });
			expect(res.status).toBe(200);
		}
		expect(db.filas()).toHaveLength(Object.keys(ej.TODAS).length);
	});

	it('error de la base → 500 interno, y el log no lleva datos personales', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const rota = {
			prepare: () => {
				throw new Error('D1_ERROR: no such table: leads');
			},
		};
		const res = await enviar(ej.envio({ id: uuid() }), { ip: '10.0.0.77' }, { LEADS_DB: rota });
		expect(res.status).toBe(500);
		expect(await res.json()).toEqual({ ok: false, error: 'interno' });
		expect(res.headers.get('Cache-Control')).toBe('no-store');
		const registrado = JSON.stringify(log.mock.calls);
		expect(registrado).toContain('no such table');
		for (const privado of ['Ana', 'Peluquería', '2617222711', '10.0.0.77']) expect(registrado).not.toContain(privado);
	});
});
