// Bisección del crash de WebKit a 360 con movimiento (solo en la rama de diagnóstico, no se mergea).
// Repite la secuencia de probarCombo (capturas-navegadores.mjs) con variantes de CSS inyectado, 3 veces cada una.
import { preview } from 'astro';
import { webkit } from 'playwright';
import { terminarCarga } from './capturas-utils.mjs';

const VARIANTES = {
	base: '',
	'sin-caso': '#caso{display:none!important}',
	'sin-blur': '#caso *{filter:none!important}',
	'sin-pulsar': '.pulsar,.pulsar *,.pulsar__halo{animation:none!important;display:none!important}',
	'sin-anim-caso': '#caso *,#caso *::before,#caso *::after{animation:none!important;transition:none!important}',
	'sin-anim-capa': '.capa,.capa *,.capa *::before,.capa *::after{animation:none!important;transition:none!important}',
	'sin-trans-caso': '#caso *,#caso *::before,#caso *::after{transition:none!important}',
};
const REAL = 'real-viewport'; // recorre #caso paso a paso con capturas de ventana, como alguien en el celular

const servidor = await preview({ root: '.', logLevel: 'error' });
const url = `http://localhost:${servidor.port}/`;
const [width, height] = [360, 740];

async function intento(nombre, css) {
	const nav = await webkit.launch();
	const ctx = await nav.newContext({ viewport: { width, height }, reducedMotion: 'no-preference' });
	const p = await ctx.newPage();
	let crash = false;
	p.on('crash', () => (crash = true));
	let etapa = 'carga';
	try {
		await p.goto(url, { waitUntil: 'load' });
		if (css) await p.addStyleTag({ content: css });
		await terminarCarga(p);
		etapa = 'primera';
		await p.screenshot({ path: `capturas/bisect-${nombre}-primera.png` });
		if (nombre === REAL) {
			const pasos = await p.evaluate(() => +document.querySelector('[data-caso-escena]').dataset.pasos);
			for (let i = 0; i < pasos; i++) {
				etapa = `paso ${i}`;
				await p.evaluate((f) => {
					const e = document.querySelector('[data-caso-escena]');
					scrollTo({ top: e.getBoundingClientRect().top + scrollY + (e.offsetHeight - innerHeight) * f, behavior: 'instant' });
				}, (i + 0.5) / pasos);
				await p.waitForTimeout(1200);
				await p.screenshot({ path: `capturas/bisect-real-${i}.png` });
			}
		} else {
			etapa = 'recorrido';
			const alto = await p.evaluate(() => document.documentElement.scrollHeight);
			for (let y = 0; y <= alto; y += height) {
				await p.evaluate((y) => scrollTo(0, y), y);
				await p.waitForTimeout(150);
			}
			await p.waitForTimeout(150);
			await p.evaluate(() => scrollTo(0, 0));
			etapa = 'completa';
			await p.screenshot({ path: `capturas/bisect-${nombre}-completa.png`, fullPage: true });
		}
		return `ok`;
	} catch (e) {
		return `${crash ? 'CRASH' : 'ERROR'} en ${etapa}: ${String(e).split('\n')[0].slice(0, 120)}`;
	} finally {
		await nav.close().catch(() => {});
	}
}

for (const [nombre, css] of [...Object.entries(VARIANTES), [REAL, '']]) {
	const r = [];
	for (let k = 0; k < 3; k++) r.push(await intento(nombre, css));
	console.log(`BISECT ${nombre.padEnd(15)} ${r.join(' | ')}`);
}
await servidor.stop();
