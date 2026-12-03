import { describe, expect, it } from 'vitest';
import { ALFABETO_CODIGO, CODIGO_RE, firmaEnvio, normalizarWhatsApp, nuevoCodigo, nuevoId, validarEnvio } from '../../src/lib/auditoria/lead';
import { calcular } from '../../src/lib/auditoria/calculo';
import { mensajeWhatsApp, urlWhatsApp } from '../../src/lib/auditoria/whatsapp';
import * as ej from './ejemplos';

describe('nuevoCodigo', () => {
	it('5 caracteres del alfabeto sin O, 0, I, 1 ni L', () => {
		expect(ALFABETO_CODIGO).toHaveLength(31);
		for (let i = 0; i < 500; i++) expect(nuevoCodigo()).toMatch(CODIGO_RE);
		expect('O0I1L').not.toMatch(/[ABCDEFGHJKMNPQRSTUVWXYZ23456789]/);
	});
	it('no repite en una tanda chica y usa todo el alfabeto', () => {
		const codigos = new Set(Array.from({ length: 300 }, nuevoCodigo));
		expect(codigos.size).toBeGreaterThan(295);
		const letras = new Set([...codigos].join(''));
		expect(letras.size).toBeGreaterThan(25);
	});
	it('CODIGO_RE rechaza largos, minúsculas y caracteres confusos', () => {
		expect(CODIGO_RE.test('K7M2Q')).toBe(true);
		for (const mal of ['K7M2', 'K7M2QQ', 'k7m2q', 'K7M2O', 'K7M21', 'K7M2L', '']) expect(CODIGO_RE.test(mal), mal).toBe(false);
	});
});

describe('nuevoId', () => {
	it('es un UUID y no se repite', () => {
		const a = nuevoId();
		expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
		expect(nuevoId()).not.toBe(a);
	});
});

describe('normalizarWhatsApp', () => {
	const casos: [string, string | null][] = [
		['261 722-2711', '5492617222711'],
		['0261 15 722-2711', '5492617222711'],
		['+54 9 261 7222711', '5492617222711'],
		['2617222711', '5492617222711'],
		['54 9 261 722 2711', '5492617222711'],
		['+54 261 722-2711', '5492617222711'],
		['(0261) 15-7222711', '5492617222711'],
		['0054 9 261 7222711', '5492617222711'],
		['5492617222711', '5492617222711'],
		['11 2345 6789', '5491123456789'],
		['011 15 2345-6789', '5491123456789'],
		['+54 9 11 2345-6789', '5491123456789'],
		['0351 15 555 1234', '5493515551234'],
		['02966 15 123456', '5492966123456'],
		['+1 305 555 0123', '13055550123'],
		['0034 612 345 678', '34612345678'],
		['+598 99 123 456', '59899123456'],
		// inválidos
		['', null],
		['   ', null],
		['7222711', null], // sin característica
		['12345', null],
		['1234567890', null], // no empieza con una característica argentina
		['261 722-271', null], // un dígito de menos
		['+54 9 261 722-27111', null], // uno de más
		['hola', null],
		['261 722-2711 interno 4', null],
		['+1 23', null],
		['+99999999999999999', null], // más de 15 dígitos
	];
	for (const [entrada, esperado] of casos) {
		it(`${JSON.stringify(entrada)} → ${esperado}`, () => {
			expect(normalizarWhatsApp(entrada)).toBe(esperado);
		});
	}
	it('no se rompe con lo que no es texto', () => {
		expect(normalizarWhatsApp(undefined as unknown as string)).toBeNull();
		expect(normalizarWhatsApp(2617222711 as unknown as string)).toBeNull();
	});
});

describe('validarEnvio', () => {
	it('un envío válido pasa limpio, con el código en mayúsculas y el id en minúsculas', () => {
		const r = validarEnvio({ ...ej.envio(), codigo: ' k7m2q ', id: ej.ID.toUpperCase() });
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.envio.codigo).toBe('K7M2Q');
		expect(r.envio.id).toBe(ej.ID);
		expect(r.envio.contacto.novedades).toBe(false);
		expect(r.envio.ms).toBe(95_000);
	});

	it('recorta espacios y caracteres de control, y deja pesa vacía fuera', () => {
		const r = validarEnvio(
			ej.envio({
				respuestas: { ...ej.gastroConDelivery, pesa: '  confirmar\n\tpedidos   uno por uno ' },
				contacto: { nombre: '  Ana\u0000 ', negocio: ' Peluquería   Sol ', whatsapp: ' 261 722-2711 ', novedades: true },
			}),
		);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.envio.respuestas.pesa).toBe('confirmar pedidos uno por uno');
		expect(r.envio.contacto).toEqual({ nombre: 'Ana', negocio: 'Peluquería Sol', whatsapp: '261 722-2711', novedades: true });
		const vacia = validarEnvio(ej.envio({ respuestas: { ...ej.gastroConDelivery, pesa: '   ' } }));
		expect(vacia.ok && 'pesa' in vacia.envio.respuestas).toBe(false);
	});

	it('acepta cada rama de ejemplo', () => {
		for (const [nombre, respuestas] of Object.entries(ej.TODAS)) {
			expect(validarEnvio(ej.envio({ respuestas })).ok, nombre).toBe(true);
		}
	});

	it('descarta las respuestas de otra rama sin fallar', () => {
		const r = validarEnvio(ej.envio({ respuestas: { ...ej.comercio, v_turnos: 'papel' } }));
		expect(r.ok && 'v_turnos' in r.envio.respuestas).toBe(false);
	});

	const malos: [string, unknown][] = [
		['no es un objeto', 'hola'],
		['null', null],
		['un array', []],
		['id inválido', ej.envio({ id: 'no-es-uuid' })],
		['sin id', { ...ej.envio(), id: undefined }],
		['código con caracteres confusos', ej.envio({ codigo: 'K7M2O' })],
		['código largo', ej.envio({ codigo: 'K7M2QQ' })],
		['rubro fuera de la lista', ej.envio({ respuestas: { ...ej.comercio, rubro: 'astronauta' } })],
		['sin rubro', ej.envio({ respuestas: { personas: 'solo' } })],
		['falta una respuesta de la secuencia', ej.envio({ respuestas: { ...ej.comercio, c_caja: undefined as unknown as string } })],
		['valor que no es de la pregunta', ej.envio({ respuestas: { ...ej.comercio, c_stock: 'mano' } })],
		['pregunta que no existe', ej.envio({ respuestas: { ...ej.comercio, inventada: 'x' } })],
		['canales vacío', ej.envio({ respuestas: { ...ej.comercio, canales: [] } })],
		['pesa de más de 500', ej.envio({ respuestas: { ...ej.comercio, pesa: 'x'.repeat(501) } })],
		['nombre vacío', ej.envio({ contacto: { nombre: ' ', negocio: 'Sol', whatsapp: '2617222711', novedades: false } })],
		['nombre de más de 60', ej.envio({ contacto: { nombre: 'a'.repeat(61), negocio: 'Sol', whatsapp: '2617222711', novedades: false } })],
		['negocio de más de 80', ej.envio({ contacto: { nombre: 'Ana', negocio: 'a'.repeat(81), whatsapp: '2617222711', novedades: false } })],
		['whatsapp que no se normaliza', ej.envio({ contacto: { nombre: 'Ana', negocio: 'Sol', whatsapp: '12345', novedades: false } })],
		['novedades que no es booleano', ej.envio({ contacto: { nombre: 'Ana', negocio: 'Sol', whatsapp: '2617222711', novedades: 'si' as unknown as boolean } })],
		['sin contacto', { ...ej.envio(), contacto: undefined }],
		['privacidad vacía', ej.envio({ privacidad: '' })],
		['privacidad larguísima', ej.envio({ privacidad: 'x'.repeat(41) })],
		['privacidad de otra versión', ej.envio({ privacidad: '2020-01-01' })],
		['pregunta heredada: constructor', ej.envio({ respuestas: { ...ej.comercio, constructor: 'x' } })],
		['pregunta heredada: __proto__', ej.envio({ respuestas: Object.defineProperty({ ...ej.comercio }, '__proto__', { value: 'x', enumerable: true }) })],
		['ms negativo', ej.envio({ ms: -1 })],
		['ms que no es número', ej.envio({ ms: '9000' as unknown as number })],
		['ms infinito', ej.envio({ ms: Infinity })],
		['origen que no es texto', { ...ej.envio(), origen: 5 }],
	];
	for (const [nombre, entrada] of malos) {
		it(`rechaza: ${nombre}`, () => {
			const r = validarEnvio(entrada);
			expect(r.ok).toBe(false);
			if (!r.ok) expect(r.motivo.length).toBeGreaterThan(0);
		});
	}

	it('el origen se recorta a 60 en vez de rechazar el lead', () => {
		const r = validarEnvio(ej.envio({ origen: 'u'.repeat(200) }));
		expect(r.ok && r.envio.origen?.length).toBe(60);
	});

	it('deja pasar el honeypot (lo decide el endpoint) y no confía en horas ni estrellas que mande el cliente', () => {
		const r = validarEnvio({ ...ej.envio(), web: 'http://spam', estrellas: 5, horas: [100, 200] });
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(r.envio.web).toBe('http://spam');
			expect('estrellas' in r.envio).toBe(false);
			expect('horas' in r.envio).toBe(false);
		}
	});
});

describe('whatsapp', () => {
	it('el mensaje de ejemplo', () => {
		const informe = calcular(ej.gastroConDelivery);
		expect(informe.total).toEqual([5.5, 10]);
		expect(mensajeWhatsApp({ nombre: 'Ana', negocio: 'Peluquería Sol' }, 'K7M2Q', { total: [6, 10] })).toBe(
			'Hola, soy Ana de Peluquería Sol. Hice la auditoría gratis (código K7M2Q): me dio 6 a 10 horas por semana. Quiero el diagnóstico.',
		);
		expect(mensajeWhatsApp({ nombre: 'Ana', negocio: 'Sol' }, 'K7M2Q', informe)).toContain('me dio 5,5 a 10 horas por semana');
	});
	it('una hora en singular y una sola cifra si no hay rango', () => {
		expect(mensajeWhatsApp({ nombre: 'Ana', negocio: 'Sol' }, 'K7M2Q', { total: [1, 1] })).toContain('me dio 1 hora por semana');
		expect(mensajeWhatsApp({ nombre: 'Ana', negocio: 'Sol' }, 'K7M2Q', { total: [3, 3] })).toContain('me dio 3 horas por semana');
	});
	it('sin negocio o sin nombre sigue siendo una frase', () => {
		expect(mensajeWhatsApp({ nombre: 'Ana', negocio: '' }, 'K7M2Q', { total: [2, 3] })).toMatch(/^Hola, soy Ana\. Hice/);
		expect(mensajeWhatsApp({ nombre: '', negocio: 'Sol' }, 'K7M2Q', { total: [2, 3] })).toMatch(/^Hola, escribo de Sol\. Hice/);
	});
	it('la URL es el wa.me de la agencia con el mensaje codificado', () => {
		const url = urlWhatsApp('Hola, soy Ana (código K7M2Q)');
		expect(url.startsWith('https://wa.me/5492617222711?text=')).toBe(true);
		expect(decodeURIComponent(url.split('text=')[1])).toBe('Hola, soy Ana (código K7M2Q)');
	});
});

describe('firmaEnvio', () => {
	const contacto = { nombre: 'Ana', negocio: 'Vete Sur', whatsapp: '+5492625634845', novedades: false };
	const respuestas = { rubro: 'veterinaria', pesa: 'turnos' } as never;

	it('igual con los mismos datos, aunque cambie el orden de las claves', () => {
		const a = firmaEnvio(respuestas, contacto);
		expect(firmaEnvio({ pesa: 'turnos', rubro: 'veterinaria' } as never, { novedades: false, whatsapp: contacto.whatsapp, negocio: contacto.negocio, nombre: contacto.nombre })).toBe(a);
	});

	it('cambia si se corrige el WhatsApp, el permiso de novedades o una respuesta', () => {
		const a = firmaEnvio(respuestas, contacto);
		expect(firmaEnvio(respuestas, { ...contacto, whatsapp: '+5492625634846' })).not.toBe(a);
		expect(firmaEnvio(respuestas, { ...contacto, novedades: true })).not.toBe(a);
		expect(firmaEnvio({ ...(respuestas as object), pesa: 'caja' } as never, contacto)).not.toBe(a);
	});
});
