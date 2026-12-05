import { afterEach, describe, expect, it, vi } from 'vitest';
import { avisarLead } from '../../src/lib/auditoria/aviso';
import type { DatosAviso, ServicioAviso } from '../../src/lib/auditoria/aviso';

const datos: DatosAviso = { codigo: 'K7M2Q', rubro: 'gastronomia', horasMin: 5.5, horasMax: 10, estrellas: 4 };

afterEach(() => vi.restoreAllMocks());

describe('avisarLead', () => {
	it('sin binding no hace nada y devuelve sin-binding', async () => {
		expect(await avisarLead({}, datos)).toEqual({ ok: false, motivo: 'sin-binding' });
	});

	it('con binding manda un POST JSON con los datos justos', async () => {
		const fetch = vi.fn(async () => new Response(null, { status: 204 }));
		const r = await avisarLead({ AVISO: { fetch } }, datos);
		expect(r).toEqual({ ok: true });
		expect(fetch).toHaveBeenCalledTimes(1);
		const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('https://aviso-lead/');
		expect(init.method).toBe('POST');
		expect(JSON.parse(init.body as string)).toEqual(datos);
		expect(init.signal).toBeInstanceOf(AbortSignal);
	});

	it('un 500 devuelve ok:false sin lanzar y avisa sin datos', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const servicio: ServicioAviso = { fetch: async () => new Response('x', { status: 500 }) };
		expect(await avisarLead({ AVISO: servicio }, datos)).toEqual({ ok: false, motivo: 'http-500' });
		expect(JSON.stringify(warn.mock.calls)).not.toContain('K7M2Q');
	});

	it('un rechazo devuelve ok:false sin lanzar', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const servicio: ServicioAviso = {
			fetch: async () => {
				throw new Error('red caída con Ana 2617222711');
			},
		};
		const r = await avisarLead({ AVISO: servicio }, datos);
		expect(r).toEqual({ ok: false, motivo: 'error-de-red' });
	});

	it('un timeout devuelve ok:false sin lanzar', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const servicio: ServicioAviso = {
			fetch: (_u, init) => new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(init.signal?.reason))),
		};
		expect(await avisarLead({ AVISO: servicio }, datos, 20)).toEqual({ ok: false, motivo: 'timeout' });
	});
});
