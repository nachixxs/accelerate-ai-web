import { describe, expect, it } from 'vitest';
import { estrellas, tareasAMano } from '../../src/lib/auditoria/estrellas';
import * as ej from './ejemplos';

describe('estrellas', () => {
	it('el ejemplo del análisis (gastronomía, 2 o 3 personas, 10 a 30 mensajes, todo a mano) da 4', () => {
		expect(estrellas(ej.gastroConDelivery)).toBe(4);
	});

	it('el bug viejo: Excel ya no cuenta como "a mano"', () => {
		const todoExcel = { ...ej.comercio, personas: 'solo', mensajes: 'menos_10', c_pedidos: 'excel', c_stock: 'excel', c_caja: 'excel', c_fiado: 'excel' };
		expect(tareasAMano(todoExcel)).toBe(0);
		expect(estrellas(todoExcel)).toBe(1); // antes: 2 (3 filas con horas ≥ 2)
	});

	it('cuenta solo lo manual: papel, memoria, a ojo, no controla y no anota', () => {
		const base = { ...ej.comercio, personas: 'solo', mensajes: 'menos_10', c_fiado: 'no' };
		expect(tareasAMano({ ...base, c_pedidos: 'papel', c_stock: 'ojo', c_caja: 'excel' })).toBe(2);
		expect(tareasAMano({ ...base, c_pedidos: 'no', c_stock: 'no', c_caja: 'no_diaria' })).toBe(3);
		expect(tareasAMano({ ...base, c_pedidos: 'agenda', c_stock: 'sistema', c_caja: 'mano' })).toBe(1);
		expect(estrellas({ ...base, c_pedidos: 'papel', c_stock: 'ojo', c_caja: 'excel' })).toBe(2);
		expect(estrellas({ ...base, c_pedidos: 'agenda', c_stock: 'sistema', c_caja: 'mano' })).toBe(1);
	});

	it('solo yo, menos de 10 mensajes y todo en un sistema: 1', () => {
		expect(estrellas(ej.todoEnSistema)).toBe(1);
	});

	it('el tope es 5', () => {
		const todo = { ...ej.otro, personas: 'mas_10', mensajes: 'mas_60', anota: 'papel', stock: 'ojo', caja: 'mano' };
		expect(estrellas(todo)).toBe(5); // 1 + 1 + 2 + 1
	});

	it('suma por personas y por mensajes', () => {
		const base = { ...ej.turnos, anota: 'sistema', stock: 'sistema', caja: 'sistema' };
		expect(estrellas({ ...base, personas: 'solo', mensajes: 'menos_10' })).toBe(1);
		expect(estrellas({ ...base, personas: '2_3', mensajes: 'menos_10' })).toBe(2);
		expect(estrellas({ ...base, personas: 'solo', mensajes: '10_30' })).toBe(2);
		expect(estrellas({ ...base, personas: 'solo', mensajes: '30_60' })).toBe(3);
		expect(estrellas({ ...base, personas: 'solo', mensajes: 'mas_60' })).toBe(3);
	});

	it('el gastro sin delivery no cuenta los pedidos (aunque haya una respuesta vieja)', () => {
		const r = { ...ej.gastroSinDelivery, g_pedidos: 'papel', g_mercaderia: 'ojo', g_caja: 'excel' };
		expect(tareasAMano(r)).toBe(1); // solo la mercadería: g_pedidos queda fuera de la secuencia y no se cuenta
		expect(estrellas(r)).toBe(1);
	});

	describe('inmobiliaria con alquileres: por contratos, no por mensajes', () => {
		const base = { ...ej.inmoConAlquileres, personas: 'solo', mensajes: 'mas_60', i_ajustes: 'excel', i_liquidacion: 'excel', i_atrasos: 'sistema' };
		it('según la cantidad de contratos', () => {
			expect(estrellas({ ...base, i_alquileres: 'menos_30' })).toBe(1);
			expect(estrellas({ ...base, i_alquileres: 'de_30_a_100' })).toBe(2);
			expect(estrellas({ ...base, i_alquileres: 'de_100_a_300' })).toBe(3);
			expect(estrellas({ ...base, i_alquileres: 'mas_300' })).toBe(3);
		});
		it('+1 si la liquidación o los ajustes son a mano', () => {
			expect(estrellas({ ...base, i_alquileres: 'de_30_a_100', i_liquidacion: 'mano' })).toBe(3);
			expect(estrellas({ ...base, i_alquileres: 'de_30_a_100', i_ajustes: 'mano' })).toBe(3);
			expect(estrellas({ ...base, i_alquileres: 'de_30_a_100', i_ajustes: 'mano', i_liquidacion: 'mano' })).toBe(3); // no suma dos veces
		});
		it('con personas y todo a mano llega a 5', () => {
			expect(estrellas({ ...base, personas: '4_10', i_alquileres: 'mas_300', i_liquidacion: 'mano' })).toBe(5);
		});
	});

	it('la inmobiliaria que solo vende se calcula como el resto (mensajes y una sola tarea a mano)', () => {
		expect(estrellas({ ...ej.inmoSoloVende, mensajes: 'mas_60', i_consultas: 'papel' })).toBe(3); // 1 + 2; con una sola tarea no hay +1
	});

	it('ignora respuestas viejas de otra rama', () => {
		expect(estrellas({ ...ej.todoEnSistema, v_turnos: 'papel', v_stock: 'ojo', v_caja: 'mano' })).toBe(1);
	});

	it('no se rompe con respuestas incompletas', () => {
		expect(estrellas({})).toBe(1);
	});
});
