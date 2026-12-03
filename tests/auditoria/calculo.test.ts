import { afterEach, describe, expect, it } from 'vitest';
import { SUPUESTOS, VERSION_CALCULO, calcular, textoHoras } from '../../src/lib/auditoria/calculo';
import { ErrorAuditoria } from '../../src/lib/auditoria/tipos';
import type { Informe } from '../../src/lib/auditoria/tipos';
import * as ej from './ejemplos';

const tareas = (i: Informe) => i.filas.map((f) => f.tarea);
const titulos = (i: Informe) => i.cambios.map((c) => c.titulo);

describe('textoHoras', () => {
	it('una sola cifra si no hay rango, coma decimal', () => {
		expect(textoHoras([2, 2])).toBe('2');
		expect(textoHoras([2, 6])).toBe('2 a 6');
		expect(textoHoras([0.5, 1.5])).toBe('0,5 a 1,5');
		expect(textoHoras([1, 1])).toBe('1');
	});
});

describe('casos dorados por rama', () => {
	it('veterinaria', () => {
		const i = calcular(ej.vete);
		expect(i.rama).toBe('vete');
		expect(i.version).toBe(VERSION_CALCULO);
		expect(tareas(i)).toEqual([
			'Contestar mensajes de WhatsApp',
			'Anotar turnos en papel',
			'Avisar vacunas y controles',
			'Buscar la historia de cada mascota',
			'Controlar el stock',
			'Cerrar la caja',
		]);
		expect(i.filas.map((f) => f.horas)).toEqual([[2, 6], [1, 1], [1, 2], [0.5, 1], [1, 1], [1.5, 2]]);
		expect(i.total).toEqual([7, 13]);
		// Orden por las horas de esa tarea: caja (1,5 a 2), vacunas (1 a 2) y después turnos (1 y 1; empata con stock y gana el orden).
		expect(titulos(i)).toEqual(['Caja del día con el total a la vista', 'Vacunas y controles con la fecha de vencimiento a la vista', 'Turnos en una agenda compartida']);
		expect(i.cambios[0].horas).toEqual([1.5, 2]);
		expect(i.cambios[0].hoy).toBe('Al final del día sumás a mano lo que entró y lo que salió.');
		expect(i.cambios[2].hoy).toBe('Los turnos llegan por WhatsApp y en persona y se anotan en papel.');
	});

	it('inmobiliaria con alquileres: liquidación por contrato y mes, ajustes sin horas', () => {
		const i = calcular(ej.inmoConAlquileres);
		expect(tareas(i)).toEqual(['Contestar mensajes de WhatsApp', 'Liquidar a los propietarios', 'Seguir a los inquilinos atrasados']);
		// 30 a 100 contratos x 10 min / 60 / 4,3 semanas = 1,16 a 3,88 → 1 a 4
		expect(i.filas[1].horas).toEqual([1, 4]);
		expect(i.total).toEqual([4, 12]);
		expect(titulos(i)).toEqual([
			'Liquidación con lo cobrado y los gastos en un solo lugar',
			'Seguimiento de atrasos',
			'Ajustes con el índice y la fecha cargados en cada contrato',
		]);
		// Los ajustes no suman horas: la nota lo dice y no hay falsa precisión.
		expect(i.cambios[2].horas).toEqual([0, 0]);
		expect(i.cambios[2].nota).toContain('No lo medimos en horas');
		expect(i.cambios[0].nota).toBe('Horas estimadas que hoy se te van en esta tarea: 1 a 4 por semana.');
	});

	it('inmobiliaria que solo vende: consultas y el fallback de fichas', () => {
		const i = calcular(ej.inmoSoloVende);
		// "Menos de 10" ya no arranca en 5: 2 a 9 mensajes → 0,4 a 1,8 h → 0,5 a 2
		expect(i.filas[0].horas).toEqual([0.5, 2]);
		expect(i.filas[0].cuenta).toBe('2 a 9 por día, 2 min cada uno, 6 días');
		expect(i.filas[1].tarea).toBe('Anotar consultas en papel');
		expect(i.total).toEqual([1.5, 3]);
		expect(titulos(i)).toEqual(['Consultas de interesados en un solo lugar', 'Fichas de clientes con historial']);
		expect(i.cambios[0].hoy).toBe('Las consultas llegan por WhatsApp y teléfono y se anotan en papel.');
	});

	it('comercio con stock y caja en un sistema', () => {
		const i = calcular(ej.comercio);
		expect(tareas(i)).toEqual(['Contestar mensajes de WhatsApp', 'Pasar pedidos a un Excel']);
		expect(i.total).toEqual([6.5, 12.5]);
		expect(titulos(i)).toEqual(['Pedidos en un solo lugar', 'Fichas de clientes con historial']);
		expect(i.sinCambiar).toEqual(['El stock ya lo controlás con un sistema.', 'La caja ya la cerrás con un sistema.']);
	});

	it('distribuidora: cuentas corrientes en vez de fiado', () => {
		const i = calcular(ej.distribuidora);
		expect(i.rubro).toBe('distribuidora');
		expect(tareas(i)).toContain('Llevar las cuentas corrientes');
		const cc = i.cambios.find((c) => c.titulo === 'Cuentas corrientes de cada cliente');
		expect(cc?.hoy).toBe('La cuenta corriente se anota en un cuaderno.');
		// 90 mensajes por día x 2 min x 6 días = 18 h; 60 → 12 h
		expect(i.filas[0].horas).toEqual([12, 18]);
		expect(i.total).toEqual([12 + 1 + 0.5 + 1.5 + 0.5, 18 + 1 + 0.5 + 2 + 1]);
		expect(i.cambios).toHaveLength(3);
		// El de más horas de esa tarea primero: la caja (1,5 a 2), no los pedidos.
		expect(i.cambios[0].titulo).toBe('Caja del día con el total a la vista');
	});

	it('gastronomía con delivery: el ejemplo del análisis (5,5 a 10 h)', () => {
		const i = calcular(ej.gastroConDelivery);
		expect(tareas(i)).toEqual(['Contestar mensajes de WhatsApp', 'Anotar pedidos en papel', 'Controlar la mercadería', 'Cerrar la caja']);
		expect(i.total).toEqual([5.5, 10]);
		expect(titulos(i)).toEqual(['Caja del día con el total a la vista', 'Pedidos de delivery en un solo lugar', 'Mercadería a la vista']);
	});

	it('gastronomía sin delivery: no pregunta ni cuenta los pedidos, aunque haya una respuesta vieja', () => {
		const i = calcular({ ...ej.gastroSinDelivery, g_pedidos: 'papel' });
		expect(tareas(i)).toEqual(['Contestar mensajes de WhatsApp', 'Controlar la mercadería', 'Cerrar la caja']);
		expect(i.total).toEqual([0.5 + 0.5 + 0.5, 2 + 0.5 + 1]);
		expect(titulos(i)).not.toContain('Pedidos de delivery en un solo lugar');
	});

	it('servicios con turnos: turnos en una agenda, sin stock', () => {
		const i = calcular(ej.turnos);
		expect(tareas(i)).toEqual(['Contestar mensajes de WhatsApp', 'Anotar turnos en el celular', 'Cerrar la caja']);
		expect(i.total).toEqual([3, 7.5]);
		expect(i.cambios[1].titulo).toBe('Turnos en una agenda compartida');
		expect(i.cambios[1].hoy).toBe('Los turnos llegan en persona y se anotan en la agenda del celular.');
	});

	it('otro: pedidos, y todo lo que no se controla ni se cierra a diario', () => {
		const i = calcular(ej.otro);
		expect(tareas(i)).toEqual(['Contestar mensajes de WhatsApp', 'Recordar pedidos de memoria', 'Controlar el stock', 'Cerrar la caja']);
		expect(i.total).toEqual([6 + 1 + 1 + 0.5, 12 + 1 + 1 + 1]);
		expect(i.cambios[0].titulo).toBe('Pedidos en un solo lugar'); // 1 + 1... empata en máximo con stock; gana por el mínimo y el orden
		expect(i.filas[3].cuenta).toBe('Sumar varios días juntos cuesta más');
	});
});

describe('límites y reglas', () => {
	it('cada tramo de mensajes', () => {
		const horas = (m: string) => calcular({ ...ej.turnos, mensajes: m }).filas[0].horas;
		expect(horas('menos_10')).toEqual([0.5, 2]);
		expect(horas('10_30')).toEqual([2, 6]);
		expect(horas('30_60')).toEqual([6, 12]);
		expect(horas('mas_60')).toEqual([12, 18]);
	});

	it('todo en un sistema: no hay nada que cambiar, no se inventa el fallback', () => {
		const i = calcular(ej.todoEnSistema);
		expect(i.cambios).toEqual([]);
		expect(i.sinCambiar[0]).toBe('Con lo que contaste no vemos nada que haga falta cambiar ahora.');
		expect(i.sinCambiar).toContain('Los pedidos ya los cargás en un sistema.');
		expect(i.sinCambiar).toContain('La caja ya la cerrás con un sistema.');
	});

	it('el fallback solo completa cuando hay algo que cambiar', () => {
		const completo = calcular(ej.gastroConDelivery); // 3 cambios propios
		expect(titulos(completo)).not.toContain('Fichas de clientes con historial');
		const dos = calcular(ej.inmoSoloVende);
		expect(dos.cambios.at(-1)?.horas).toEqual([0, 0]);
	});

	it('las horas se redondean a la media hora y los rangos iguales quedan en una sola cifra', () => {
		for (const r of Object.values(ej.TODAS)) {
			const i = calcular(r);
			for (const f of i.filas) for (const h of f.horas) expect((h * 2) % 1).toBe(0);
			for (const c of i.cambios) for (const h of c.horas) expect((h * 2) % 1).toBe(0);
			expect(i.total[0]).toBe(i.filas.reduce((s, f) => s + f.horas[0], 0));
			expect(i.total[1]).toBe(i.filas.reduce((s, f) => s + f.horas[1], 0));
		}
	});

	it('las horas de un cambio son las de esa tarea, no las de los mensajes', () => {
		const i = calcular(ej.distribuidora);
		const pedidos = i.cambios.find((c) => c.titulo === 'Pedidos en un solo lugar');
		expect(pedidos?.horas).toEqual([1, 1]); // papel; los mensajes (12 a 18) no se suman
	});

	it('DIAS sale de la constante también en los textos', () => {
		const original = SUPUESTOS.dias;
		try {
			SUPUESTOS.dias = 5;
			const i = calcular(ej.vete);
			expect(i.filas[0].cuenta).toContain('5 días');
			expect(i.filas.find((f) => f.tarea === 'Cerrar la caja')?.cuenta).toBe('15 a 20 minutos por día, 5 días');
			expect(JSON.stringify(i)).not.toContain('6 días');
			// 15 min x 5 días = 1,25 h → 1,5 (la mitad sube); 20 x 5 = 1,67 → 1,5: una sola cifra
			expect(i.filas.find((f) => f.tarea === 'Cerrar la caja')?.horas).toEqual([1.5, 1.5]);
		} finally {
			SUPUESTOS.dias = original;
		}
	});

	it('copy honesto: nada que prometa que se hace solo ni que se ahorra', () => {
		const prohibido = /(se \w+ sol[oa]s?\b|automátic|ahorr|se pueden ordenar|descuenta|te avisa|sale lista|recibe el aviso|vuelvan a tiempo)/i;
		for (const [nombre, r] of Object.entries(ej.TODAS)) {
			const i = calcular(r);
			const textos = [...i.cambios.flatMap((c) => [c.titulo, c.hoy, c.conSistema, c.nota ?? '']), ...i.sinCambiar, ...i.filas.flatMap((f) => [f.tarea, f.cuenta])];
			for (const t of textos) expect(t, `${nombre}: ${t}`).not.toMatch(prohibido);
		}
	});

	it('los títulos de los cambios dicen lo que el sistema muestra o registra', () => {
		const todos = new Set<string>();
		for (const r of Object.values(ej.TODAS)) for (const c of calcular(r).cambios) todos.add(c.titulo);
		expect([...todos].sort()).toEqual(
			[
				'Ajustes con el índice y la fecha cargados en cada contrato',
				'Caja del día con el total a la vista',
				'Consultas de interesados en un solo lugar',
				'Cuentas corrientes de cada cliente',
				'Fichas de clientes con historial',
				'Historia de cada mascota en una ficha',
				'Liquidación con lo cobrado y los gastos en un solo lugar',
				'Mercadería a la vista',
				'Pedidos de delivery en un solo lugar',
				'Pedidos en un solo lugar',
				'Seguimiento de atrasos',
				'Stock a la vista',
				'Turnos en una agenda compartida',
				'Vacunas y controles con la fecha de vencimiento a la vista',
			].filter((t) => todos.has(t)),
		);
	});

	it('pesa: se recorta y es opcional', () => {
		expect(calcular({ ...ej.turnos, pesa: '  confirmar turnos  ' }).pesa).toBe('confirmar turnos');
		expect(calcular({ ...ej.turnos, pesa: '' }).pesa).toBeUndefined();
		expect(calcular(ej.turnos).pesa).toBeUndefined();
	});

	it('guarda lo que contestó la persona con el texto de la opción', () => {
		expect(calcular(ej.vete).filas[1].dijo).toBe('Cuaderno o agenda de papel');
		expect(calcular(ej.vete).filas[0].dijo).toBe('10 a 30 por día');
	});
});

describe('calcular valida las respuestas', () => {
	it('falta una respuesta de la secuencia', () => {
		const { v_caja: _v, ...sin } = ej.vete;
		expect(() => calcular(sin)).toThrow(ErrorAuditoria);
		expect(() => calcular({})).toThrow(ErrorAuditoria);
	});
	it('valor que no existe, o de otro tipo', () => {
		expect(() => calcular({ ...ej.vete, v_vacunas: 'Les escribo uno por uno' })).toThrow(ErrorAuditoria);
		expect(() => calcular({ ...ej.vete, mensajes: 5 as unknown as string })).toThrow(ErrorAuditoria);
		expect(() => calcular({ ...ej.vete, canales: 'whatsapp' })).toThrow(ErrorAuditoria);
		expect(() => calcular({ ...ej.vete, rubro: 'astronauta' })).toThrow(ErrorAuditoria);
	});
	it('nunca un TypeError', () => {
		for (const mala of [undefined, null, 'x', 5] as unknown[]) {
			expect(() => calcular(mala as never)).toThrow(ErrorAuditoria);
		}
	});
});

afterEach(() => {
	expect(SUPUESTOS.dias).toBe(6);
});
