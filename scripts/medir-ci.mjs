// Diagnóstico temporal (no se commitea): mide por qué Chromium en Linux parte el texto distinto.
// Uso: node scripts/medir-ci.mjs  (con dist/ ya construido)
import { preview } from 'astro';
import { chromium } from 'playwright';

const servidor = await preview({ root: '.', logLevel: 'error' });
const url = `http://localhost:${servidor.port}/`;
const navegador = await chromium.launch({ args: process.env.HINTING ? [`--font-render-hinting=${process.env.HINTING}`] : [] });

async function medir(ancho, alto, css = '', dsf = 1) {
	const pagina = await navegador.newPage({ viewport: { width: ancho, height: alto }, reducedMotion: 'reduce', deviceScaleFactor: dsf });
	await pagina.goto(url, { waitUntil: 'networkidle' });
	if (css) await pagina.addStyleTag({ content: css });
	await pagina.evaluate(() => document.fonts.ready);
	const datos = await pagina.evaluate(() => {
		const renglones = (el) => {
			const r = document.createRange();
			r.selectNodeContents(el);
			const tops = new Set([...r.getClientRects()].map((x) => Math.round(x.top)));
			return tops.size;
		};
		const b = document.querySelector('.portada__bajada');
		const span = document.createElement('span');
		span.style.cssText = 'display:inline-block;width:1ch;font:inherit';
		b.appendChild(span);
		const ch = span.getBoundingClientRect().width;
		span.remove();
		const cs = getComputedStyle(b);
		const sondaEspacio = document.createElement('span');
		sondaEspacio.style.cssText = 'white-space:pre;font:inherit';
		sondaEspacio.textContent = 'Armamos sistemas a medida para tu';
		b.appendChild(sondaEspacio);
		const anchoFrase = sondaEspacio.getBoundingClientRect().width;
		sondaEspacio.remove();
		const fuentes = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`);
		return {
			anchoBajada: b.getBoundingClientRect().width,
			ch,
			fontFamily: cs.fontFamily,
			fontSize: cs.fontSize,
			letterSpacing: cs.letterSpacing,
			wordSpacing: cs.wordSpacing,
			textWrap: cs.textWrap,
			renglonesBajada: renglones(b),
			anchoFrase,
			archivoOk: document.fonts.check('16px Archivo'),
			fuentesCargadas: fuentes.slice(0, 8),
			altoPagina: document.documentElement.scrollHeight,
			dpr: devicePixelRatio,
		};
	});
	await pagina.close();
	return datos;
}

console.log('--- 360x640 dsf 2'); console.log(JSON.stringify(await medir(360, 640, '', 2)));
console.log('--- 1280x800 dsf 1'); console.log(JSON.stringify(await medir(1280, 800)));
if (process.env.SOLO_DSF) { await navegador.close(); await servidor.stop(); process.exit(0); }
for (const [ancho, alto] of [[360, 640], [768, 1024]]) {
	console.log(`--- ${ancho}x${alto}, pretty (como está)`);
	console.log(JSON.stringify(await medir(ancho, alto)));
	console.log(`--- ${ancho}x${alto}, text-wrap: wrap forzado`);
	console.log(JSON.stringify(await medir(ancho, alto, 'p, li, dd { text-wrap: wrap !important; }')));
}
// Falla 6: dónde queda la barra de arqueos en el primer scroll del caso "pasa de largo" (1280x480).
for (const ancho of [360, 768, 1280]) {
	const pagina = await navegador.newPage({ viewport: { width: ancho, height: 480 } });
	await pagina.goto(url, { waitUntil: 'load' });
	await pagina.evaluate(() => document.fonts.ready);
	const r = await pagina.evaluate(() => {
		document.documentElement.style.scrollBehavior = 'auto';
		const mes = document.querySelector('#trabajo [data-mes]');
		scrollTo(0, mes.getBoundingClientRect().top + scrollY - innerHeight * 0.2);
		const b = mes.querySelector('[data-barra]').getBoundingClientRect();
		const m = mes.getBoundingClientRect();
		return { mesTop: Math.round(m.top), mesAlto: Math.round(m.height), barraTop: Math.round(b.top), barraBottom: Math.round(b.bottom), innerHeight };
	});
	console.log(`--- barra ${ancho}x480 tras el primer scroll: ${JSON.stringify(r)}`);
	await pagina.close();
}
console.log(`UA: ${navegador.version()} ${process.platform}`);
await navegador.close();
await servidor.stop();
