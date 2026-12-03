import { describe, expect, it } from 'vitest';
import { PREGUNTAS, RUBROS, completas, idsSecuencia, ramaDe, respuestaValida, secuencia, usadas } from '../../src/lib/auditoria/preguntas';
import type { Respuestas } from '../../src/lib/auditoria/tipos';

describe('ramaDe', () => {
	it('mapea cada rubro a su rama', () => {
		expect(ramaDe('veterinaria')).toBe('vete');
		expect(ramaDe('inmobiliaria')).toBe('inmo');
		expect(ramaDe('comercio')).toBe('comercio');
		expect(ramaDe('distribuidora')).toBe('comercio');
		expect(ramaDe('gastronomia')).toBe('gastro');
		expect(ramaDe('turnos')).toBe('general');
		expect(ramaDe('otro')).toBe('general');
		expect(ramaDe(undefined)).toBe('general');
	});
});

describe('secuencia', () => {
	const tronco = ['rubro', 'personas', 'canales', 'mensajes'];
	it('vete: 10 preguntas', () => {
		expect(idsSecuencia({ rubro: 'veterinaria' })).toEqual([...tronco, 'v_turnos', 'v_vacunas', 'v_historia', 'v_stock', 'v_caja', 'pesa']);
	});
	it('inmo con alquileres y solo vende', () => {
		expect(idsSecuencia({ rubro: 'inmobiliaria', i_alquileres: 'menos_30' })).toEqual([...tronco, 'i_alquileres', 'i_ajustes', 'i_liquidacion', 'i_atrasos', 'pesa']);
		expect(idsSecuencia({ rubro: 'inmobiliaria', i_alquileres: 'ninguno' })).toEqual([...tronco, 'i_alquileres', 'i_consultas', 'pesa']);
	});
	it('comercio y distribuidora', () => {
		const esperado = [...tronco, 'c_pedidos', 'c_stock', 'c_caja', 'c_fiado', 'pesa'];
		expect(idsSecuencia({ rubro: 'comercio' })).toEqual(esperado);
		expect(idsSecuencia({ rubro: 'distribuidora' })).toEqual(esperado);
	});
	it('gastro con y sin delivery', () => {
		expect(idsSecuencia({ rubro: 'gastronomia', g_delivery: 'si' })).toEqual([...tronco, 'g_delivery', 'g_pedidos', 'g_mercaderia', 'g_caja', 'pesa']);
		expect(idsSecuencia({ rubro: 'gastronomia', g_delivery: 'no' })).toEqual([...tronco, 'g_delivery', 'g_mercaderia', 'g_caja', 'pesa']);
	});
	it('turnos y otro: rama general', () => {
		const esperado = [...tronco, 'anota', 'stock', 'caja', 'pesa'];
		expect(idsSecuencia({ rubro: 'turnos' })).toEqual(esperado);
		expect(idsSecuencia({ rubro: 'otro' })).toEqual(esperado);
	});
	it('el total no salta al elegir el rubro: sin rubro devuelve la rama más común (comercio)', () => {
		expect(secuencia({}).length).toBe(secuencia({ rubro: 'comercio' }).length);
		expect(secuencia({ rubro: 'rubro-inventado' }).length).toBe(secuencia({}).length);
	});
	it('todos los ids existen en PREGUNTAS', () => {
		for (const rubro of RUBROS) for (const id of idsSecuencia({ rubro: rubro.valor })) expect(PREGUNTAS[id]).toBeDefined();
	});
	it('los valores de cada opción son únicos y sin tildes ni espacios', () => {
		for (const p of Object.values(PREGUNTAS)) {
			const valores = (p.opciones ?? []).map((o) => o.valor);
			expect(new Set(valores).size).toBe(valores.length);
			for (const v of valores) expect(v).toMatch(/^[a-z0-9_]+$/);
		}
	});
});

describe('pesa', () => {
	it('es opcional, de hasta 500 caracteres', () => {
		expect(PREGUNTAS.pesa.opcional).toBe(true);
		expect(PREGUNTAS.pesa.maximo).toBe(500);
		expect(respuestaValida(PREGUNTAS.pesa, undefined)).toBe(true);
		expect(respuestaValida(PREGUNTAS.pesa, '')).toBe(true);
		expect(respuestaValida(PREGUNTAS.pesa, 'confirmar turnos')).toBe(true);
		expect(respuestaValida(PREGUNTAS.pesa, 'x'.repeat(501))).toBe(false);
		expect(respuestaValida(PREGUNTAS.pesa, 5)).toBe(false);
	});
});

describe('respuestaValida y completas', () => {
	it('una: solo valores de la lista', () => {
		expect(respuestaValida(PREGUNTAS.personas, 'solo')).toBe(true);
		expect(respuestaValida(PREGUNTAS.personas, 'Solo yo')).toBe(false);
		expect(respuestaValida(PREGUNTAS.personas, undefined)).toBe(false);
	});
	it('varias: array no vacío, de valores válidos y sin repetir', () => {
		expect(respuestaValida(PREGUNTAS.canales, ['whatsapp', 'persona'])).toBe(true);
		expect(respuestaValida(PREGUNTAS.canales, [])).toBe(false);
		expect(respuestaValida(PREGUNTAS.canales, 'whatsapp')).toBe(false);
		expect(respuestaValida(PREGUNTAS.canales, ['whatsapp', 'whatsapp'])).toBe(false);
		expect(respuestaValida(PREGUNTAS.canales, ['fax'])).toBe(false);
	});
	const comercio: Respuestas = { rubro: 'comercio', personas: 'solo', canales: ['whatsapp'], mensajes: '10_30', c_pedidos: 'papel', c_stock: 'ojo', c_caja: 'mano', c_fiado: 'no' };
	it('completas: sin la pesa alcanza; con una faltante no', () => {
		expect(completas(comercio)).toBe(true);
		const { c_fiado: _quitada, ...incompleta } = comercio;
		expect(completas(incompleta)).toBe(false);
		expect(completas({ ...comercio, c_caja: 'inventado' })).toBe(false);
	});
	it('usadas descarta las respuestas de otra rama', () => {
		expect(usadas({ ...comercio, v_turnos: 'papel' })).toEqual(comercio);
	});
});
