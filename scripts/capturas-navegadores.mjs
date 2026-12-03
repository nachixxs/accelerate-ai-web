// WebKit y Firefox, a 360 y 1280, con y sin movimiento reducido: la página tiene que cargar sin
// errores, sin scroll horizontal en reposo ni recorriéndola, y el botón de la portada se ve sin
// scroll. Safari 26 ya corre animaciones atadas al scroll y Firefox las prende en la 159, así que
// puede pasar que algo quede a mitad de camino que en Chromium sí llega a su estado final: por eso
// la comparación de opacidad es contra el propio Chromium en la misma combinación de ancho y
// movimiento, no contra un "opacidad 1" fijo (varios paneles del sitio, a propósito, terminan en
// 0: por ejemplo las pantallas de Cómo trabajamos que no están activas, o el contador viejo de una
// orden que ya cambió). Sin esa comparación, ese diseño se reportaría como bug sin serlo.
import { freemem, totalmem } from 'node:os';
import { firefox, webkit } from 'playwright';
import { terminarCarga } from './capturas-utils.mjs';

const ANCHOS = [
	{ nombre: '360', width: 360, height: 740 },
	{ nombre: '1280', width: 1280, height: 800 },
];
const MOTIVOS = [
	{ nombre: 'con-movimiento', reducedMotion: 'no-preference' },
	{ nombre: 'movimiento-reducido', reducedMotion: 'reduce' },
];

// Firma estable entre motores: etiqueta + primera clase + inicio del texto + orden de aparición
// entre los que comparten esa firma (para no confundir dos .pantalla distintas, por ejemplo).
async function opacidadesFinales(pagina, height) {
	const alto = await pagina.evaluate(() => document.documentElement.scrollHeight);
	const anchos = [];
	for (let y = 0; y <= alto; y += height) {
		await pagina.evaluate((y) => scrollTo(0, y), y);
		await pagina.waitForTimeout(150);
		anchos.push(await pagina.evaluate(() => document.documentElement.scrollWidth));
	}
	await pagina.waitForTimeout(150);
	const opacidades = await pagina.evaluate(() => {
		const contador = new Map();
		const firmar = (el) => {
			const clase = el.className && typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
			const clave = `${el.tagName}.${clase}`;
			const texto = (el.textContent || '').trim().slice(0, 24);
			const n = contador.get(clave + texto) ?? 0;
			contador.set(clave + texto, n + 1);
			return `${clave}"${texto}"#${n}`;
		};
		return [...document.querySelectorAll('body *')]
			.filter((el) => getComputedStyle(el).animationName !== 'none')
			.map((el) => [firmar(el), parseFloat(getComputedStyle(el).opacity)]);
	});
	return { anchoMaximo: Math.max(...anchos), opacidades: new Map(opacidades) };
}

// Referencia: el mismo recorrido en Chromium, con la misma combinación de ancho y movimiento.
async function referenciaChromium(navegadorChromium, url, { width, height }, { reducedMotion }) {
	const contexto = await navegadorChromium.newContext({ viewport: { width, height }, reducedMotion });
	const pagina = await contexto.newPage();
	await pagina.goto(url, { waitUntil: 'load' });
	await terminarCarga(pagina);
	const { opacidades } = await opacidadesFinales(pagina, height);
	await contexto.close();
	return opacidades;
}

// Firefox, bajo mucha carga de E/S en la máquina (varias páginas del mismo navegador pidiendo
// a la vez el mismo woff2), a veces tira "downloadable font: rejected by sanitizer" o "download
// failed" para esa carga puntual: no es la fuente ni el sitio (reproducido aparte, contra un
// servidor propio, con la misma corrida en paralelo: la falla no vuelve a pasar con una sola
// página). Se reintenta esa carga una vez con una página nueva; si el error persiste, se lo deja
// pasar tal cual (no se filtra el mensaje, se lo trata como la falla real que sería).
const FUENTE_RECHAZADA = /downloadable font:/i;

// Combinaciones en las que el motor se cayó (evento 'crash' de la página), para distinguirlas de otros cortes.
const caidas = new Set();
// Cuarentena (ESTADO-CASO-VETE, 03/12): en el runner de Linux, WebKit a 360 con movimiento se cae (crash del motor, sin
// falta de memoria: 13,3 de 15,6 GB libres) al sacar la captura de página completa después de la opción 3 de #caso.
// En Windows no se reproduce y en el iPhone de Nacho la página no se cae. La causa se busca en la rama
// claude/bisect-webkit (scripts/bisect-webkit.mjs). Solo entra en cuarentena ese corte por crash, en esa combinación.
const CRASH_EN_CUARENTENA = new Set(['webkit-360-con-movimiento']);

async function cargarPagina(navegador, contextoOpts, url) {
	for (let intento = 1; intento <= 2; intento++) {
		const contexto = await navegador.newContext(contextoOpts);
		const pagina = await contexto.newPage();
		const errores = [];
		pagina.on('console', (m) => {
			if (m.type() === 'error') errores.push(m.text());
		});
		pagina.on('pageerror', (e) => errores.push(String(e)));
		await pagina.goto(url, { waitUntil: 'load' });
		await terminarCarga(pagina);
		const soloFuente = errores.length > 0 && errores.every((e) => FUENTE_RECHAZADA.test(e));
		if (soloFuente && intento === 1) {
			await contexto.close();
			continue;
		}
		return { contexto, pagina, errores };
	}
}

async function probarCombo(navegador, nombreNavegador, url, referencia, { nombre: anchoNombre, width, height }, { nombre: motivoNombre, reducedMotion }) {
	const prefijo = `${nombreNavegador}-${anchoNombre}-${motivoNombre}`;
	const { contexto, pagina, errores } = await cargarPagina(navegador, { viewport: { width, height }, reducedMotion }, url);
	pagina.on('crash', () => {
		caidas.add(prefijo);
		console.log(`  [diagnóstico] ${prefijo}: la página se cayó (crash del motor)`);
	});
	await pagina.screenshot({ path: `capturas/${prefijo}-primera-pantalla.png` });
	const botonVisible = await pagina.evaluate((h) => {
		const boton = document.querySelector('.portada a[href^="https://wa.me"]');
		if (!boton) return false;
		const r = boton.getBoundingClientRect();
		return r.top >= 0 && r.bottom <= h;
	}, height);
	const { anchoMaximo, opacidades } = await opacidadesFinales(pagina, height);
	await pagina.evaluate(() => scrollTo(0, 0));
	await pagina.screenshot({ path: `capturas/${prefijo}-completa.png`, fullPage: true });
	await contexto.close();

	// Solo cuenta como diferencia si Chromium, en la misma corrida, sí había llegado a un estado
	// bien distinto (más de 0,1 de opacidad de diferencia): así no se marca lo que ya está a medio
	// camino por diseño en los dos motores.
	const distinto = [];
	for (const [firma, opacidad] of opacidades) {
		const enChromium = referencia.get(firma);
		if (enChromium !== undefined && Math.abs(enChromium - opacidad) > 0.1) {
			distinto.push(`${firma} opacity=${opacidad.toFixed(2)} (Chromium: ${enChromium.toFixed(2)})`);
		}
	}

	const chequeos = [
		[errores.length === 0, `${prefijo}: sin errores de consola ni de página${errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''}`],
		[anchoMaximo <= width, `${prefijo}: sin scroll horizontal recorriendo la página (máximo ${anchoMaximo}px de ${width}px)`],
		[botonVisible, `${prefijo}: el botón de la portada se ve sin scroll`],
	];
	// Cuarentena (ESTADO, 01/12): en el runner de Linux falló 1 de cada 3 corridas con reveals a medias
	// (esperas cortas post-scroll en una máquina lenta); en local no falla nunca.
	if (distinto.length) chequeos.push([false, `${prefijo}: termina distinto que Chromium en la misma corrida: ${distinto.slice(0, 5).join(', ')}`, 'intermitente en el CI de Linux']);
	return chequeos;
}

export async function revisarNavegadores(navegadorChromium, url) {
	const inicio = Date.now();
	// Una referencia de Chromium por combinación de ancho y movimiento, para comparar.
	const referencias = new Map();
	await Promise.all(
		ANCHOS.flatMap((ancho) =>
			MOTIVOS.map(async (motivo) => {
				referencias.set(`${ancho.nombre}-${motivo.nombre}`, await referenciaChromium(navegadorChromium, url, ancho, motivo));
			}),
		),
	);

	const porNavegador = await Promise.all(
		[
			{ nombre: 'webkit', tipo: webkit },
			{ nombre: 'firefox', tipo: firefox },
		].map(async ({ nombre, tipo }) => {
			const navegador = await tipo.launch();
			// Si el navegador o una página se caen a mitad de una combinación, esa combinación queda en FALLA con el motivo
			// y la memoria libre del momento (para distinguir falta de memoria de un crash del motor), y el resto sigue.
			let desconectado = false;
			navegador.on('disconnected', () => (desconectado = true));
			const memoria = () => `${(freemem() / 2 ** 30).toFixed(1)} de ${(totalmem() / 2 ** 30).toFixed(1)} GB libres`;
			const combos = await Promise.all(
				ANCHOS.flatMap((ancho) =>
					MOTIVOS.map((motivo) =>
						probarCombo(navegador, nombre, url, referencias.get(`${ancho.nombre}-${motivo.nombre}`), ancho, motivo).catch((e) => {
							const combo = `${nombre}-${ancho.nombre}-${motivo.nombre}`;
							const chequeo = [false, `${combo}: la combinación se cortó (${caidas.has(combo) ? 'crash del motor' : desconectado ? 'el navegador se cerró' : 'la página o el contexto se cerraron'}; ${memoria()}): ${String(e).split('\n')[0]}`];
							if (caidas.has(combo) && CRASH_EN_CUARENTENA.has(combo)) chequeo.push('crash de WebKit en Linux, bisección en claude/bisect-webkit');
							return [chequeo];
						}),
					),
				),
			);
			await navegador.close().catch(() => {});
			return combos.flat();
		}),
	);
	return { chequeos: porNavegador.flat(), ms: Date.now() - inicio };
}
