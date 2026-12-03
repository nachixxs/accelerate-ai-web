// E2E de /auditoria sobre dist (correr después de astro build). Mismo formato que capturas-sitio.mjs:
// imprime cada chequeo (ok / FALLA / CUARENTENA si trae motivo) y sale con código 1 si algo falla.
// - El recorrido completo de 3 ramas hasta el informe (vete a 360, inmo a 1280, gastro sin delivery a 360),
//   con POST /api/auditoria simulado: ok, 503 'sin-almacen' y red caída. La línea de estado correcta en cada caso.
// - El progreso avanza de a uno y no salta; doble toque no saltea preguntas; atrás del navegador; recarga.
// - El href de WhatsApp lleva el código; el código del servidor reemplaza al del navegador.
// - axe en 0 (todas las severidades) en portada, una pregunta, contacto e informe.
// - Movimiento reducido, esquema oscuro (se ve igual, claro), impresión (sin botones ni encabezado, 2 páginas A4),
//   sin JavaScript (portada y WhatsApp), letra al 200 % sin desborde, áreas táctiles y letra de los campos.
// Capturas en capturas/auditoria/.
import { mkdir, writeFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { preview } from 'astro';
import { chromium } from 'playwright';
import { OPCIONES_CHROMIUM } from './capturas-utils.mjs';

const DIR = 'capturas/auditoria';
await mkdir(DIR, { recursive: true });
const servidor = await preview({ root: '.', logLevel: 'error' });
const URL_AUDITORIA = `http://localhost:${servidor.port}/auditoria/`;
const navegador = await chromium.launch(OPCIONES_CHROMIUM);
const chequeos = [];
const chequear = (ok, texto, motivo) => chequeos.push([Boolean(ok), texto, motivo]);

const RAMAS = {
	vete: { rubro: 'veterinaria', pesa: 'Confirmar los turnos uno por uno por WhatsApp' },
	inmo: { rubro: 'inmobiliaria', i_alquileres: 'de_30_a_100', canales: ['whatsapp', 'telefono'] },
	gastro: { rubro: 'gastronomia', g_delivery: 'no' },
};
const CONTACTO = { nombre: 'Ana', negocio: 'Veterinaria del Sur', whatsapp: '261 555-1234' };

/** Contexto con la API simulada: 'ok', 'sin-almacen' (503), 'red' (caída) u 'otro-codigo' (ok con un código nuevo). */
async function abrir({ width, api = 'ok', ...opciones }) {
	const contexto = await navegador.newContext({ viewport: { width, height: 800 }, ...opciones });
	const pagina = await contexto.newPage();
	const errores = [];
	const envios = [];
	pagina.on('pageerror', (e) => errores.push(String(e)));
	// Los 503 y la red caída son a propósito: el navegador los anota como "Failed to load resource".
	pagina.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errores.push(m.text()));
	await pagina.route('**/api/auditoria', (ruta) => {
		const cuerpo = ruta.request().postDataJSON();
		envios.push(cuerpo);
		const json = (status, body) => ruta.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
		if (api === 'ok') return json(200, { ok: true, codigo: cuerpo.codigo });
		if (api === 'otro-codigo') return json(200, { ok: true, codigo: 'ZZZ99' });
		if (api === 'sin-almacen') return json(503, { ok: false, error: 'sin-almacen' });
		return ruta.abort('internetdisconnected');
	});
	await pagina.goto(URL_AUDITORIA, { waitUntil: 'load' });
	await pagina.evaluate(() => document.fonts.ready);
	return { contexto, pagina, errores, envios };
}

const pantalla = (p) => p.evaluate(() => document.querySelector('[data-pantalla]:not([hidden])')?.dataset.pantalla);
// Espera la pantalla y deja pasar el candado (400 ms), como una persona que lee la pregunta.
async function esperar(p, nombre) {
	await p.waitForFunction((n) => document.querySelector('[data-pantalla]:not([hidden])')?.dataset.pantalla === n, nombre, { timeout: 5000 });
	await p.waitForTimeout(450);
}
const enPantalla = (p, selector) => p.locator(`[data-pantalla]:not([hidden]) ${selector}`);
const progreso = (p) => p.evaluate(() => (document.querySelector('[data-progreso]').hidden ? '' : document.querySelector('[data-progreso-texto]').textContent));
const desborde = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function axe(p, donde) {
	const { violations } = await new AxeBuilder({ page: p }).analyze();
	chequear(!violations.length, `axe ${donde}: 0 violaciones${violations.length ? ` (${violations.map((v) => `${v.id} [${v.impact}]`).join(', ')})` : ''}`);
}

/** Contesta toda la secuencia: lo de `elecciones`, si no la primera opción. Devuelve los textos de progreso. */
async function contestar(p, elecciones, alPasar = async () => {}) {
	await p.click('[data-empezar]');
	await p.waitForFunction(() => document.querySelector('[data-pantalla]:not([hidden])')?.dataset.pantalla !== 'portada', null, { timeout: 5000 });
	const textos = [];
	for (let paso = 0; paso < 20; paso++) {
		const actual = await pantalla(p);
		if (actual === 'contacto') break;
		await esperar(p, actual);
		textos.push(await progreso(p));
		await alPasar(actual);
		const id = actual.slice(2);
		const tipo = await p.getAttribute(`[data-pregunta="${id}"]`, 'data-tipo');
		if (tipo === 'texto') {
			await p.fill(`#r-${id}`, elecciones[id] ?? '');
			await enPantalla(p, 'button[type=submit]').click();
		} else {
			const valores = [elecciones[id] ?? (await enPantalla(p, 'input').first().getAttribute('value'))].flat();
			for (const v of valores) await enPantalla(p, `label:has(input[value="${v}"])`).click();
			if (tipo === 'varias') await enPantalla(p, 'button[type=submit]').click();
		}
		await p.waitForFunction((a) => document.querySelector('[data-pantalla]:not([hidden])')?.dataset.pantalla !== a, actual);
	}
	await esperar(p, 'contacto');
	return textos;
}

async function completarContacto(p) {
	for (const [n, v] of Object.entries(CONTACTO)) await p.fill(`#c-${n}`, v);
	await p.click('[data-ver-informe]');
	await esperar(p, 'informe');
}

const estadoEnvio = (p, estado) =>
	p.waitForFunction((e) => document.querySelector('[data-pantalla="informe"] [data-estado-envio]').dataset.estado === e, estado, { timeout: 15000 }).then(
		() => p.textContent('[data-pantalla="informe"] [data-estado-texto]'),
		() => null,
	);

// Lo que comparten las tres ramas al llegar al informe.
async function revisarInforme(p, nombre, envios, { codigo } = {}) {
	const m = await p.evaluate(() => {
		const href = decodeURIComponent(document.querySelector('[data-pantalla="informe"] [data-wa] a').href);
		return {
			href,
			codigo: document.querySelector('[data-pantalla="informe"] [data-i="codigo"]').textContent,
			total: document.querySelector('[data-i="total"]').textContent,
			totalTabla: document.querySelector('[data-i="total-tabla"]').textContent,
			filas: document.querySelectorAll('[data-i="filas"] tr').length,
			cambios: document.querySelectorAll('[data-i="cambios"] li').length,
			ceroHoras: [...document.querySelectorAll('.cambio__horas')].some((el) => /(^|\s)0 h/.test(el.textContent)),
			llenos: [...document.querySelectorAll('main .aud-boton--lleno, main .boton--principal')].filter((b) => b.checkVisibility()).length,
		};
	});
	const enviado = envios[0] ?? {};
	chequear(m.filas > 0 && m.totalTabla === `${m.total} h`, `${nombre}: informe con ${m.filas} fila(s) y el total de la tabla igual a la cifra (${m.total} h, tabla ${JSON.stringify(m.totalTabla)})`);
	chequear(m.cambios <= 3 && !m.ceroHoras, `${nombre}: hasta 3 cambios (${m.cambios}), ninguno con «0 h»`);
	chequear(m.llenos === 1, `${nombre}: un solo botón azul lleno en el informe (${m.llenos})`);
	const esperado = codigo ?? enviado.codigo;
	chequear(esperado && m.codigo === esperado && m.href.includes(`código ${esperado}`), `${nombre}: el código ${esperado} se ve y va en el WhatsApp (${m.href.slice(0, 90)}…)`);
	chequear(
		/^[0-9a-f-]{36}$/.test(enviado.id) && enviado.privacidad && enviado.ms > 0 && enviado.contacto?.novedades === false && enviado.web === '',
		`${nombre}: el envío lleva id, código, privacidad, ms (${enviado.ms}), novedades sin marcar y la trampa vacía`,
	);
}

// --- 1. Veterinaria a 360, API ok, movimiento reducido: capturas, axe, progreso, validación, áreas táctiles ---
{
	const { contexto, pagina: p, errores, envios } = await abrir({ width: 360, reducedMotion: 'reduce' });
	await p.screenshot({ path: `${DIR}/360-portada.png`, fullPage: true });
	await axe(p, '360 portada');
	const textos = await contestar(p, RAMAS.vete, async (actual) => {
		if (actual === 'p:rubro') {
			await p.screenshot({ path: `${DIR}/360-pregunta.png`, fullPage: true });
			await axe(p, '360 pregunta (rubro)');
			const chicos = await p.evaluate(() => [...document.querySelectorAll('[data-pantalla]:not([hidden]) :is(.opcion, button)')].filter((b) => b.getBoundingClientRect().height < 44).length);
			chequear(!chicos, `360 pregunta: opciones y botones de 44 px o más (${chicos} más chicos)`);
		}
	});
	const numeros = textos.map((t) => t.match(/^Pregunta (\d+)(?: de (\d+))?$/)?.slice(1).map(Number) ?? [0, 0]);
	const deAUno = numeros.every(([i], k) => i === k + 1);
	const total = numeros.slice(1).every(([, n]) => n === numeros.length);
	chequear(deAUno && total && textos[0] === 'Pregunta 1', `vete 360: progreso de a uno, sin total hasta elegir el rubro y sin saltos después (${textos.join(' · ')})`);
	chequear((await progreso(p)) === 'Último paso', 'vete 360: el contacto dice «Último paso»');

	// Contacto: validación, letra de 16 px, áreas táctiles.
	await p.click('[data-ver-informe]');
	const v = await p.evaluate(() => ({
		invalidos: document.querySelectorAll('[data-contacto] [aria-invalid="true"]').length,
		foco: document.activeElement?.id,
		letra: Math.min(...[...document.querySelectorAll('[data-contacto] input:not([name=aud_x9]):not([type=checkbox])')].map((i) => parseFloat(getComputedStyle(i).fontSize))),
		tel: document.querySelector('#c-whatsapp').matches('[type=tel][inputmode=tel][autocomplete=tel]'),
		permiso: document.querySelector('[name=novedades]').checked,
		trampa: (() => { const t = document.querySelector('[data-contacto] .trampa input'); return !!t && t.name === 'aud_x9' && t.autocomplete === 'off' && !document.querySelector('[data-contacto] [name=web]') && !/web/i.test(t.closest('label').textContent); })(),
		aviso: !!document.querySelector('[data-contacto] .aviso-privacidad ~ * [data-ver-informe], [data-contacto] .aviso-privacidad + .aud-acciones [data-ver-informe]'),
	}));
	chequear(v.invalidos === 3 && v.foco === 'c-nombre', `contacto 360: sin datos marca los 3 campos y lleva el foco al primero (${v.invalidos}, foco ${v.foco})`);
	chequear(v.letra >= 16 && v.tel && !v.permiso && v.aviso, `contacto 360: campos de ${v.letra} px, WhatsApp tel, permiso sin marcar, aviso arriba del botón`);
	chequear(v.trampa, 'contacto 360: el campo trampa se llama aud_x9, sin autocompletado y su rótulo no dice «web»');
	await p.fill('#c-whatsapp', '123');
	await p.click('[data-ver-informe]');
	chequear((await p.textContent('#e-c-whatsapp')).includes('código de área') && (await pantalla(p)) === 'contacto', 'contacto 360: un WhatsApp inválido no pasa y dice cómo escribirlo');
	await p.screenshot({ path: `${DIR}/360-contacto.png`, fullPage: true });
	await axe(p, '360 contacto (con errores)');

	await completarContacto(p);
	const estado = await estadoEnvio(p, 'ok');
	chequear(estado?.includes('recibimos'), `vete 360 (API ok): la línea de estado dice que llegó («${estado}»)`);
	chequear(envios.length === 1, `vete 360 (API ok): un solo envío (${envios.length})`);
	await revisarInforme(p, 'vete 360', envios);
	const sinPesa = envios[0]?.respuestas?.pesa === RAMAS.vete.pesa && (await p.isVisible('[data-i="cita"]'));
	chequear(sinPesa, 'vete 360: la cita de lo que le pesa llega al envío y se ve en el informe');
	const animando = await p.evaluate(() => document.querySelector('main').getAnimations({ subtree: true }).length);
	chequear(!animando, `vete 360 con movimiento reducido: nada se anima en el informe (${animando})`);
	chequear((await desborde(p)) <= 0, `vete 360: sin desborde horizontal en el informe (${await desborde(p)} px)`);
	await p.screenshot({ path: `${DIR}/360-informe.png`, fullPage: true });
	await axe(p, '360 informe');

	// Recarga en el informe: sigue ahí y no reenvía lo que ya llegó.
	await p.reload({ waitUntil: 'load' });
	chequear((await pantalla(p)) === 'informe' && envios.length === 1, `vete 360: recargar deja el informe y no reenvía (${await pantalla(p)}, ${envios.length} envío(s))`);

	// Volver, mandar lo mismo (mismo id: idempotencia) y después corregir el WhatsApp (otro id y otro código).
	await p.goBack();
	await esperar(p, 'contacto');
	await p.click('[data-ver-informe]');
	await esperar(p, 'informe');
	await estadoEnvio(p, 'ok');
	chequear(envios.length === 2 && envios[1].id === envios[0].id, `vete 360: volver y mandar lo mismo reusa el id (${envios.length} envío(s))`);
	await p.goBack();
	await esperar(p, 'contacto');
	await p.fill('#c-whatsapp', '261 555-9999');
	await p.click('[data-ver-informe]');
	await esperar(p, 'informe');
	await estadoEnvio(p, 'ok');
	const tercero = envios[2];
	chequear(
		envios.length === 3 && tercero.id !== envios[0].id && tercero.codigo !== envios[0].codigo && tercero.contacto.whatsapp !== envios[0].contacto.whatsapp,
		`vete 360: volver, cambiar el WhatsApp y reenviar lleva otro id y otro código (${envios.length} envío(s))`,
	);
	chequear(
		(await p.textContent('[data-pantalla="informe"] [data-i="codigo"]')) === tercero.codigo,
		'vete 360: el informe muestra el código nuevo',
	);
	chequear(!errores.length, `vete 360: sin errores de consola${errores.length ? ` (${errores.join(' | ')})` : ''}`);
	await contexto.close();
}

// --- 2. Inmobiliaria a 1280, API 503 sin-almacen: estado, axe, encabezado, impresión y PDF ---
{
	const { contexto, pagina: p, errores, envios } = await abrir({ width: 1280, api: 'sin-almacen' });
	await contestar(p, RAMAS.inmo, async (actual) => {
		if (actual === 'p:i_alquileres') {
			await p.screenshot({ path: `${DIR}/1280-pregunta.png` });
			await axe(p, '1280 pregunta (alquileres)');
		}
	});
	await p.locator('[data-ver-informe]').scrollIntoViewIfNeeded();
	await p.waitForTimeout(300);
	await p.locator('[data-ver-informe]').scrollIntoViewIfNeeded();
	await p.waitForTimeout(300);
	const llenoEnContacto = await p.evaluate(() => document.querySelector('.capsula__cta').classList.contains('capsula__cta--lleno'));
	chequear(!llenoEnContacto, 'inmo 1280: con «Ver mi informe» a la vista, el CTA del encabezado va de contorno');
	await completarContacto(p);
	const estado = await estadoEnvio(p, 'error');
	chequear(estado?.startsWith('No pudimos guardar tus respuestas'), `inmo 1280 (503 sin-almacen): la línea de estado lo dice («${estado}»)`);
	chequear(envios.length === 1, `inmo 1280 (503 sin-almacen): no reintenta (${envios.length} envío(s))`);
	chequear(envios[0]?.respuestas?.i_ajustes !== undefined && envios[0]?.respuestas?.i_consultas === undefined, 'inmo 1280: con alquileres, la rama de ajustes (sin la de solo venta)');
	await revisarInforme(p, 'inmo 1280', envios);
	await p.screenshot({ path: `${DIR}/1280-informe.png`, fullPage: true });
	await axe(p, '1280 informe');

	await p.evaluate(() => (window.print = () => (window.__imprimio = true)));
	await p.click('[data-pdf]');
	chequear(await p.evaluate(() => window.__imprimio === true), 'inmo 1280: «Guardar como PDF» abre la impresión');

	await p.emulateMedia({ media: 'print' });
	const imp = await p.evaluate(() => {
		const visibles = (sel) => [...document.querySelectorAll(sel)].filter((el) => el.checkVisibility()).length;
		const hojas = document.querySelectorAll('.aud-hoja');
		return {
			botones: visibles('button, .boton, .capsula__cta'),
			encabezado: visibles('.encabezado, .pie, [data-progreso]'),
			corte: getComputedStyle(hojas[1]).breakBefore,
			zoom: getComputedStyle(document.querySelector('.informe')).zoom,
			numero: visibles('.cierre__impreso'),
		};
	});
	chequear(!imp.botones && !imp.encabezado, `impresión: sin botones (${imp.botones}) ni encabezado, pie o progreso (${imp.encabezado})`);
	chequear(imp.corte === 'page' && imp.zoom === '1' && imp.numero === 1, `impresión: salto de página entre las hojas (${imp.corte}), sin zoom (${imp.zoom}) y el número de WhatsApp en texto`);
	await p.screenshot({ path: `${DIR}/impresion.png`, fullPage: true });
	const pdf = await p.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true });
	await writeFile(`${DIR}/informe.pdf`, pdf);
	const paginas = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
	chequear(paginas === 2, `impresión: el PDF sale en 2 páginas A4 (${paginas})`);
	chequear(!errores.length, `inmo 1280: sin errores de consola${errores.length ? ` (${errores.join(' | ')})` : ''}`);
	await contexto.close();
}

// --- 3. Gastronomía sin delivery a 360, red caída, navegador interno de Instagram ---
{
	const userAgent = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 Instagram 350.0';
	const { contexto, pagina: p, errores, envios } = await abrir({ width: 360, api: 'red', userAgent });
	const textos = await contestar(p, RAMAS.gastro);
	chequear(textos.length === 8 && textos.at(-1) === 'Pregunta 8 de 8', `gastro sin delivery: 8 preguntas, sin la de pedidos (${textos.at(-1)})`);
	await completarContacto(p);
	const estado = await estadoEnvio(p, 'error');
	chequear(estado?.startsWith('No pudimos guardar tus respuestas'), `gastro 360 (red caída): la línea de estado lo dice («${estado}»)`);
	chequear(envios.length === 3 && new Set(envios.map((e) => e.id)).size === 1, `gastro 360 (red caída): 2 reintentos con el mismo id (${envios.length} envío(s))`);
	chequear(envios[0]?.respuestas?.g_pedidos === undefined, 'gastro 360: sin delivery no pregunta por los pedidos');
	await revisarInforme(p, 'gastro 360', envios);
	chequear(await p.isVisible('[data-nota-app]'), 'gastro 360: en el navegador de Instagram, la nota de cómo abrirlo en el navegador');
	chequear(!errores.length, `gastro 360: sin errores de consola${errores.length ? ` (${errores.join(' | ')})` : ''}`);
	await contexto.close();
}

// --- 4. Doble toque, atrás del navegador, recarga y código del servidor (360) ---
{
	const { contexto, pagina: p, envios } = await abrir({ width: 360, api: 'otro-codigo' });
	await p.click('[data-empezar]');
	await esperar(p, 'p:rubro');
	await enPantalla(p, 'label:has(input[value="veterinaria"])').dblclick();
	await p.waitForTimeout(900);
	const tras = await p.evaluate(() => ({ pantalla: document.querySelector('[data-pantalla]:not([hidden])').dataset.pantalla, marcada: !!document.querySelector('[data-pregunta="personas"] input:checked') }));
	chequear(tras.pantalla === 'p:personas' && !tras.marcada, `doble clic: avanza una sola pregunta y no marca la siguiente (${tras.pantalla}, marcada ${tras.marcada})`);
	// Dos toques en el mismo lugar con 250 ms entre uno y otro.
	const caja = await enPantalla(p, 'label.opcion').nth(1).boundingBox();
	await p.mouse.click(caja.x + 40, caja.y + 20);
	await p.waitForTimeout(250);
	await p.mouse.click(caja.x + 40, caja.y + 20);
	await p.waitForTimeout(900);
	const tras2 = await p.evaluate(() => ({ pantalla: document.querySelector('[data-pantalla]:not([hidden])').dataset.pantalla, marcadas: document.querySelectorAll('[data-pregunta="canales"] input:checked').length }));
	chequear(tras2.pantalla === 'p:canales' && !tras2.marcadas, `dos toques seguidos: el segundo no marca nada en la pregunta siguiente (${tras2.pantalla}, ${tras2.marcadas} marcada(s))`);

	await p.goBack();
	await esperar(p, 'p:personas');
	const marcadaAtras = await p.isChecked('[data-pregunta="personas"] input[value="2_3"]');
	await p.goBack();
	await esperar(p, 'p:rubro');
	await p.goBack();
	await esperar(p, 'portada');
	await p.goForward();
	await esperar(p, 'p:rubro');
	chequear(marcadaAtras && (await p.isChecked('[data-pregunta="rubro"] input[value="veterinaria"]')), 'atrás del navegador: vuelve pregunta por pregunta hasta la portada, con lo respondido marcado, y adelante también');
	await enPantalla(p, '[data-atras]').click();
	await esperar(p, 'portada');
	chequear(true, 'el botón Atrás de la primera pregunta vuelve a la portada');

	await p.click('[data-empezar]');
	await esperar(p, 'p:rubro');
	await enPantalla(p, 'button[type=submit]').click();
	await esperar(p, 'p:personas');
	await enPantalla(p, 'button[type=submit]').click();
	await esperar(p, 'p:canales');
	await enPantalla(p, 'button[type=submit]').click();
	chequear((await p.textContent('#e-canales')).includes('al menos una') && (await pantalla(p)) === 'p:canales', 'una pregunta sin responder no deja seguir y lo dice');
	await p.reload({ waitUntil: 'load' });
	const guardado = await p.evaluate(() => JSON.parse(sessionStorage.getItem('accelerate:auditoria') ?? '{}').respuestas ?? {});
	chequear((await pantalla(p)) === 'p:canales' && guardado.rubro === 'veterinaria' && guardado.personas === '2_3', `recarga: retoma en la misma pregunta con las respuestas (sessionStorage) (${await pantalla(p)})`);
	const almacen = await p.evaluate(() => ({ local: localStorage.length, sesion: sessionStorage.length }));
	chequear(!almacen.local && almacen.sesion === 1, `el avance va en sessionStorage, nunca en localStorage (${JSON.stringify(almacen)})`);

	// Teclado: las flechas eligen sin avanzar; Enter sigue.
	await p.focus('[data-pregunta="canales"] input');
	await p.keyboard.press('Space');
	await p.keyboard.press('Enter');
	await esperar(p, 'p:mensajes');
	await p.focus('[data-pregunta="mensajes"] input');
	await p.keyboard.press('ArrowDown');
	await p.waitForTimeout(500);
	const conFlecha = await pantalla(p);
	await p.keyboard.press('Enter');
	await esperar(p, 'p:v_turnos');
	chequear(conFlecha === 'p:mensajes', 'teclado: las flechas eligen sin avanzar y Enter sigue');

	await contestarResto(p);
	await completarContacto(p);
	await estadoEnvio(p, 'ok');
	await revisarInforme(p, 'código del servidor', envios, { codigo: 'ZZZ99' });
	await contexto.close();
}

async function contestarResto(p) {
	for (let i = 0; i < 12 && (await pantalla(p)) !== 'contacto'; i++) {
		const actual = await pantalla(p);
		const primera = enPantalla(p, 'input').first();
		if (await primera.count()) await primera.check();
		await enPantalla(p, 'button[type=submit]').click();
		await p.waitForFunction((a) => document.querySelector('[data-pantalla]:not([hidden])')?.dataset.pantalla !== a, actual);
		await p.waitForTimeout(450);
	}
}

// --- 5. Esquema oscuro, sin JavaScript y letra al 200 % ---
{
	const { contexto, pagina: p } = await abrir({ width: 360, colorScheme: 'dark' });
	const fondo = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
	chequear(fondo === 'rgb(247, 249, 252)', `esquema oscuro: la página sigue clara (fondo ${fondo})`);
	await p.screenshot({ path: `${DIR}/360-oscuro.png` });
	await contexto.close();
}
{
	const contexto = await navegador.newContext({ viewport: { width: 360, height: 800 }, javaScriptEnabled: false });
	const p = await contexto.newPage();
	await p.goto(URL_AUDITORIA, { waitUntil: 'load' });
	const m = await p.evaluate(() => ({
		visibles: [...document.querySelectorAll('[data-pantalla]')].filter((s) => s.checkVisibility()).map((s) => s.dataset.pantalla),
		h1: document.querySelector('[data-pantalla="portada"] h1').checkVisibility(),
		preguntas: document.querySelector('.portada__datos').textContent.match(/Entre \d+ y \d+ preguntas/)?.[0],
		wa: [...document.querySelectorAll('main a[href^="https://wa.me/"]')].filter((a) => a.checkVisibility()).length,
		arrancar: document.querySelector('[data-empezar]').checkVisibility(),
	}));
	chequear(m.visibles.join() === 'portada' && m.h1 && m.preguntas, `sin JS: solo la portada, completa (${m.visibles.join()}; «${m.preguntas}»)`);
	chequear(m.wa === 1 && !m.arrancar, `sin JS: la salida por WhatsApp a la vista y sin botón que no anda (${m.wa} WhatsApp, arrancar ${m.arrancar})`);
	await p.screenshot({ path: `${DIR}/360-sin-js.png`, fullPage: true });
	await contexto.close();
}
for (const width of [360, 1280]) {
	const contexto = await navegador.newContext({ viewport: { width, height: 800 } });
	const p = await contexto.newPage();
	const cdp = await contexto.newCDPSession(p);
	await cdp.send('Page.enable');
	await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
	await p.route('**/api/auditoria', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"codigo":"AAAAA"}' }));
	await p.goto(URL_AUDITORIA, { waitUntil: 'load' });
	const medidas = [['portada', await desborde(p)]];
	await contestar(p, RAMAS.inmo, async (actual) => actual === 'p:rubro' && medidas.push([actual, await desborde(p)]));
	medidas.push(['contacto', await desborde(p)]);
	await completarContacto(p);
	medidas.push(['informe', await desborde(p)]);
	const cortadas = await p.evaluate(() => [...document.querySelectorAll('.filas .num, .resultado__cifra')].filter((el) => el.scrollWidth > el.clientWidth + 1).length);
	chequear(medidas.every(([, d]) => d <= 0) && !cortadas, `letra al 200 % a ${width}: sin desborde ni horas cortadas (${medidas.map(([n, d]) => `${n} ${d}`).join(', ')}; ${cortadas} cortada(s))`);
	await p.screenshot({ path: `${DIR}/${width}-letra200-informe.png`, fullPage: true });
	await contexto.close();
}

await navegador.close(), await servidor.stop();
console.log('\nauditoria (/auditoria de punta a punta)');
let fallas = 0;
for (const [ok, texto, motivo] of chequeos) {
	if (!ok && motivo) {
		console.log(`  CUARENTENA ${texto} (${motivo})`);
		continue;
	}
	console.log(`  ${ok ? 'ok   ' : 'FALLA'} ${texto}`);
	if (!ok) fallas++;
}
console.log(`\n${chequeos.length - fallas} ok, ${fallas} falla(s).`);
process.exitCode = fallas ? 1 : 0;
