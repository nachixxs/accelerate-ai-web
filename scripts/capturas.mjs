// Capturas de la web en celular (360 px), tablet (768 px) y escritorio (1280 px), más los chequeos que una
// captura no muestra a simple vista. Uso: npm run capturas (compila antes). Salida en capturas/.
// La captura completa va con movimiento reducido y sin animaciones (lo que se arma con el scroll saldría a
// medio camino); la primera pantalla, con movimiento y la portada ya armada. Los tres anchos corren a la vez.
// Los chequeos del botón se repiten con la letra al 150 % (las secciones con glow tienen
// overflow: hidden: lo que se sale no hace scroll horizontal, queda recortado sin aviso).
import { preview } from 'astro';
import { chromium } from 'playwright';
import { revisarAxe } from './capturas-axe.mjs';
import { revisarLetra200 } from './capturas-letra200.mjs';
import { revisarAltoContraste } from './capturas-contraste.mjs';
import { revisarNavegadores } from './capturas-navegadores.mjs';
import { revisarLegal } from './capturas-legal.mjs';
import { revisarTrabajo } from './capturas-trabajo.mjs';
import { revisarCasoVete } from './capturas-caso.mjs';
import { OPCIONES_CHROMIUM, terminarCarga } from './capturas-utils.mjs';

const ANCHOS = [
	{ nombre: 'celular-360', width: 360, height: 740 },
	{ nombre: 'tablet-768', width: 768, height: 1024 },
	{ nombre: 'escritorio-1280', width: 1280, height: 800 },
];

const servidor = await preview({ root: '.', logLevel: 'error' });
const [url, navegador] = [`http://localhost:${servidor.port}/`, await chromium.launch(OPCIONES_CHROMIUM)];
let fallas = 0;

async function revisarAncho({ nombre, width, height }) {
	const pagina = await navegador.newPage({ viewport: { width, height } });
	await pagina.goto(url, { waitUntil: 'load' });
	await terminarCarga(pagina);
	await pagina.screenshot({ path: `capturas/${nombre}-primera-pantalla.png` });

	// Las animaciones atadas al scroll tienen que tener su timeline. Si el minificador las junta en
	// `animation`, o un overflow: hidden las deja sin contenedor de scroll, Chrome no las corre y la
	// página se ve quieta sin avisar: se revisan todas las que piden un timeline y no lo tienen.
	const sinTimeline = await pagina.evaluate(() => {
		const muertas = document.getAnimations().filter((a) => {
			const { target, pseudoElement } = a.effect;
			const pedido = getComputedStyle(target, pseudoElement).animationTimeline;
			const deScroll = pedido.split(',').some((t) => t.trim() !== 'auto');
			return deScroll && (!a.timeline || a.timeline instanceof DocumentTimeline);
		});
		const nombrar = (a) => `${a.animationName} en .${[...a.effect.target.classList][0] ?? a.effect.target.tagName}${a.effect.pseudoElement ?? ''}`;
		return [...new Set(muertas.map(nombrar))];
	});

	// El menú del celular y la tablet (popover): abre, y al tocar un link se cierra y lleva a la
	// sección. En escritorio los links están en la cápsula y el botón no se muestra.
	let menu = true;
	if (width < 1080) {
		await pagina.locator('.capsula .capsula__menu').click();
		const abierto = await pagina.waitForFunction(() => document.getElementById('menu').matches(':popover-open'), null, { timeout: 2000 }).then(() => true, () => false);
		await pagina.locator('#menu a[href="#tiempo"]').click();
		// El scroll es suave: espera a que la sección llegue arriba (o se rinde a los 3 s).
		await pagina.waitForFunction(() => Math.abs(document.getElementById('tiempo').getBoundingClientRect().top) < 200, null, { timeout: 3000 }).catch(() => {});
		const despues = await pagina.evaluate(() => ({
			cerrado: !document.getElementById('menu').matches(':popover-open'),
			hash: location.hash,
			seccionArriba: Math.round(document.getElementById('tiempo').getBoundingClientRect().top),
		}));
		menu = abierto && despues.cerrado && despues.hash === '#tiempo' && Math.abs(despues.seccionArriba) < 200;
		await pagina.evaluate(() => scrollTo(0, 0));
	}

	// El interruptor de Qué resolvemos cambia los dolores por las soluciones.
	await pagina.locator('.interruptor label').nth(1).click();
	const interruptor = await pagina.waitForFunction(() => {
		const visible = (el) => getComputedStyle(el).visibility === 'visible';
		const caras = (cual) => [...document.querySelectorAll(`.lista .cara--${cual}`)];
		return caras('sistema').every((c) => visible(c) && /^inset\(0(px)? 0(px)?/.test(getComputedStyle(c).clipPath)) && !caras('hoy').some(visible);
	}, null, { timeout: 2000 }).then(() => true, () => false);
	await pagina.close();

	// Captura completa y chequeos de maquetación: sin movimiento, con todo en su lugar final.
	const quieta = await navegador.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
	const pagina2 = await quieta.newPage();
	await pagina2.goto(url, { waitUntil: 'load' });
	await terminarCarga(pagina2);
	// La captura completa no hace scroll: sin esto, las imágenes lazy (el avatar de Cómo trabajamos) no cargan.
	await pagina2.evaluate(() => Promise.all([...document.querySelectorAll('img[loading="lazy"]')].map((img) => {
		img.loading = 'eager';
		return img.decode();
	})));
	await pagina2.screenshot({ path: `capturas/${nombre}-primera-pantalla-reducido.png` });
	// Con movimiento reducido quedan fundidos cortos atados al scroll y la captura completa no
	// scrollea: se apagan las animaciones (el estado de base es el final, la foto sale armada).
	await pagina2.addStyleTag({ content: '*, *::before, *::after { animation: none !important; }' });
	await pagina2.screenshot({ path: `capturas/${nombre}-completa.png`, fullPage: true });
	const chequeos = await revisar(pagina2, { nombre, width, height, sinTimeline, interruptor, menu });
	await quieta.close();
	return chequeos;
}

async function revisar(pagina, { nombre, width, height, sinTimeline, interruptor, menu }) {
	const medidas = await pagina.evaluate(() => {
		const boton = document.querySelector('.portada a[href^="https://wa.me"]').getBoundingClientRect();
		const chicos = [...document.querySelectorAll('a, summary')]
			.map((el) => ({ texto: el.textContent.trim().slice(0, 40), caja: el.getBoundingClientRect() }))
			// Lo oculto (el menú en el celular) mide 0 y no cuenta.
			.filter(({ caja }) => caja.height > 0 && caja.height < 44)
			.map(({ texto, caja }) => `"${texto}" (${Math.round(caja.height)} px de alto)`);
		return {
			anchoPagina: document.documentElement.scrollWidth,
			botonDerecha: Math.round(boton.right),
			botonAncho: Math.round(boton.width),
			botonAbajo: Math.round(boton.bottom),
			chicos,
			// Los links internos (encabezado, menú, sistemas, pie) tienen que llevar a algo que exista.
			anclasRotas: [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')).filter((h) => !document.querySelector(h)),
			// Topes de la marca y de Taste: gradiente de texto 1-2 veces, eyebrows 1 cada 3 secciones.
			gradientes: document.querySelectorAll('.texto-gradiente').length,
			eyebrows: document.querySelectorAll('.t-eyebrow').length,
			secciones: document.querySelectorAll('main > section').length,
			rayas: /[–—]/.test(document.body.innerText),
		};
	});

	const logos = await pagina.getByRole('link', { name: 'Accelerate.ar', exact: true }).evaluateAll((l) => l.map((a) => a.className));
	const chequeos = [
		[logos.length === 1 && logos[0] === 'capsula__logo', `el logo es un link con nombre accesible "Accelerate.ar" (${logos.length} encontrados)`],
		[medidas.anchoPagina <= width, `sin scroll horizontal (página de ${medidas.anchoPagina} px)`],
		[medidas.botonDerecha <= width - 16, `el botón entra con el margen (${medidas.botonAncho} px de ancho, termina en ${medidas.botonDerecha} px)`],
		[medidas.botonAbajo <= height, `el botón de la portada se ve sin scroll (termina en ${medidas.botonAbajo} de ${height} px)`],
		[medidas.chicos.length === 0, `áreas táctiles de 44 px o más${medidas.chicos.length ? ': ' + medidas.chicos.join(', ') : ''}`],
		[medidas.anclasRotas.length === 0, `los links internos llevan a su sección${medidas.anclasRotas.length ? ': faltan ' + medidas.anclasRotas.join(', ') : ''}`],
		[sinTimeline.length === 0, `las animaciones de scroll tienen timeline${sinTimeline.length ? ': sin timeline en ' + sinTimeline.join(', ') : ''}`],
		[interruptor, 'el interruptor muestra las soluciones al pasar a "Con un sistema"', 'intermitente en el CI de Linux (run 47190249330)'],
		[menu, 'el menú abre, y al tocar un link se cierra y lleva a la sección'],
		[medidas.gradientes <= 2, `gradiente de texto 2 veces como máximo (hay ${medidas.gradientes})`],
		[medidas.eyebrows <= Math.ceil(medidas.secciones / 3), `eyebrows: ${medidas.eyebrows} en ${medidas.secciones} secciones (máximo 1 cada 3)`],
		[!medidas.rayas, 'sin rayas largas (— o –) en el texto'],
	];

	// Tu tiempo: tarea, horas y personas cambian el total (horas × personas × 4) y el mensaje del botón,
	// y el "800" no se sale de su card ni de la página. Debajo de 1024 el total se ve entero al usar cada control.
	const calculadora = await revisarCalculadora(pagina, width, height);
	chequeos.push([calculadora.length === 0, `la calculadora de Tu tiempo cambia el total y el botón, y el máximo entra${width < 1024 ? ' y se ve al usar cada control' : ''}${calculadora.length ? ': ' + calculadora.join(', ') : ''}`]);

	// Lo montado sobre un borde no puede salirse de costado de su card, y lo que va en el flujo con
	// margen negativo no puede tapar a sus hermanos ni (en el cierre) la línea de abajo. El chip del
	// tablero flota a propósito: de ese solo se mide el costado. Con la letra normal y al 150 %.
	const montados = () =>
		pagina.evaluate(() => {
			const caja = (el) => el.getBoundingClientRect();
			const pisa = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom - 1 && b.top < a.bottom - 1;
			return [
				['.ordenes__chip', '.ejemplo--ordenes', []], ['.pedido', '.ejemplo--stock', []],
				['.tablero__chip', '.tablero', null], ['.cierre__accion', '.cierre__card', ['.cierre__quien']],
			]
				.filter(([chip, card, otros]) => {
					const el = document.querySelector(chip);
					if (caja(el).right > caja(document.querySelector(card)).right + 1) return true;
					if (!otros) return false;
					const vecinos = [...el.parentElement.children, ...otros.map((o) => document.querySelector(o))].filter((v) => v !== el);
					return vecinos.some((v) => pisa(caja(el), caja(v)));
				})
				.map(([chip]) => chip);
		});
	const montadosNormal = await montados();
	chequeos.push([montadosNormal.length === 0, `lo montado sobre un borde entra en su card y no tapa nada${montadosNormal.length ? ': ' + montadosNormal.join(', ') : ''}`]);

	await pagina.evaluate(() => (document.documentElement.style.fontSize = '150%'));
	await pagina.screenshot({ path: `capturas/${nombre}-texto-150-primera-pantalla.png` });
	const botones = await pagina.evaluate(() => Math.round(Math.max(...[...document.querySelectorAll('a[href^="https://wa.me"]')].map((el) => el.getBoundingClientRect().right))));
	const montadosGrande = await montados();
	chequeos.push(
		[botones <= width - 16, `con letra al 150 %, los botones entran con el margen (terminan en ${botones} px)`],
		[montadosGrande.length === 0, `con letra al 150 %, lo montado sobre un borde entra en su card y no tapa nada${montadosGrande.length ? ': ' + montadosGrande.join(', ') : ''}`],
	);
	return chequeos;
}

// Devuelve la lista de lo que falló (vacía si todo bien). Deja la calculadora como la encontró.
// El total se lee de dos lados: `data-total` (lo que calculó el script) y las columnas del odómetro
// (lo que se ve). La card es `.tiempo__fondo`: desde 1024 `.tiempo__resultado` no tiene caja.
async function revisarCalculadora(pagina, width, height) {
	const leer = () =>
		pagina.evaluate(() => {
			const caja = (el) => el.getBoundingClientRect();
			const numero = caja(document.querySelector('#tiempo [data-total]'));
			const card = caja(document.querySelector('#tiempo .tiempo__fondo'));
			const boton = document.querySelector('#tiempo .tiempo__accion a');
			const columnas = [...document.querySelectorAll('#tiempo .tiempo__numero > .tiempo__col:not([hidden]):not(.tiempo__fantasma)')];
			const visto = columnas.map((c) => Math.round(-new DOMMatrix(getComputedStyle(c.firstElementChild).transform).f / caja(c).height)).join('');
			// La marca que viaja: su recorte tiene que coincidir con el chip elegido.
			const chip = caja(document.querySelector('#tiempo input[name="tarea"]:checked + .tiempo__cara'));
			const chips = caja(document.querySelector('#tiempo .tiempo__chips'));
			const recorte = getComputedStyle(document.querySelector('#tiempo .tiempo__marca')).clipPath.match(/-?[\d.]+px/g)?.map(parseFloat) ?? [];
			const esperado = [chip.top - chips.top, chips.right - chip.right, chips.bottom - chip.bottom, chip.left - chips.left];
			const marcaOk = recorte.length >= 4 && esperado.every((e, i) => Math.abs(recorte[i] - e) <= 1);
			return {
				total: document.querySelector('#tiempo [data-total]').dataset.total, visto,
				texto: new URL(boton.href).searchParams.get('text'),
				valuetext: [...document.querySelectorAll('#tiempo input[type="range"]')].map((r) => r.getAttribute('aria-valuetext')),
				entra: numero.left >= card.left && numero.right <= card.right, marcaOk,
				botonDentro: caja(boton).left >= card.left && caja(boton).right <= card.right && caja(boton).bottom <= card.bottom,
				pagina: document.documentElement.scrollWidth,
			};
		});
	const casos = [
		[null, null, null, '40', 'Hola, vi la web. Se me van unas 40 horas por mes haciendo la caja.'],
		['Pasar datos', '20', '10', '800', 'Hola, vi la web. Se me van unas 800 horas por mes pasando datos de un lado a otro.'],
		['Otra', '1', '1', '4', 'Hola, vi la web. Se me van unas 4 horas por mes en tareas que se repiten.'],
		['Cargar pedidos', '7', '3', '84', 'Hola, vi la web. Se me van unas 84 horas por mes cargando pedidos.'],
		['Hacer la caja', '5', '2', '40', 'Hola, vi la web. Se me van unas 40 horas por mes haciendo la caja.'],
	];
	const fallas = [];
	let [horasAhora, personasAhora] = ['5', '2'];
	for (const [tarea, horas, personas, total, texto] of casos) {
		if (tarea) await pagina.locator('#tiempo label.tiempo__chip', { hasText: tarea }).click();
		if (horas) await pagina.locator('#tiempo-horas').fill((horasAhora = horas));
		if (personas) await pagina.locator('#tiempo-personas').fill((personasAhora = personas));
		// El odómetro, la marca y la luz corren solos: se espera a que terminen todas las animaciones.
		await pagina.evaluate(() => Promise.allSettled(document.getElementById('tiempo').getAnimations({ subtree: true }).map((a) => a.finished)));
		const ahora = await leer();
		if (ahora.total !== total) fallas.push(`total ${ahora.total} en vez de ${total}`);
		if (ahora.visto !== total) fallas.push(`el odómetro muestra ${ahora.visto} en vez de ${total}`);
		if (ahora.texto !== texto) fallas.push(`mensaje "${ahora.texto}"`);
		if (!ahora.entra) fallas.push(`el ${total} se sale de su card a ${width} px`);
		if (!ahora.marcaOk) fallas.push(`la marca azul no coincide con el chip elegido (${tarea ?? 'inicial'})`);
		if (width >= 1024 && !ahora.botonDentro) fallas.push(`el botón no entra en la card a ${width} px`);
		if (ahora.pagina > width) fallas.push(`página de ${ahora.pagina} px con el ${total}`);
		// El anuncio se actualiza a los 700 ms de la última acción; nombra el total y la tarea.
		const anuncio = `Se te van ${total} horas por mes ${texto.match(/por mes (.*)\.$/)[1]}`;
		await pagina.waitForFunction((a) => document.querySelector('#tiempo [data-anuncio]').textContent === a, anuncio, { timeout: 1500 }).catch(() => {});
		const dicho = await pagina.locator('#tiempo [data-anuncio]').textContent();
		if (dicho !== anuncio) fallas.push(`anuncio "${dicho}" en vez de "${anuncio}"`);
		const unidades = [horasAhora === '1' ? '1 hora por semana' : `${horasAhora} horas por semana`, personasAhora === '1' ? '1 persona' : `${personasAhora} personas`];
		if (ahora.valuetext.join('|') !== unidades.join('|')) fallas.push(`aria-valuetext "${ahora.valuetext.join('|')}" en vez de "${unidades.join('|')}"`);
	}

	// Recorrido como quien usa la sección: cada chip y cada range entra con scrollIntoView (nearest)
	// y el número queda entero, bajo la cápsula. En el celular también con 640 de alto, la más chica.
	if (width < 1024) {
		for (const alto of width < 768 ? [height, 640] : [height]) {
			await pagina.setViewportSize({ width, height: alto });
			const fuera = await pagina.evaluate(() => {
				document.documentElement.style.scrollBehavior = 'auto';
				scrollTo(0, 0);
				const controles = [...document.querySelectorAll('#tiempo label.tiempo__chip, #tiempo input[type="range"]')];
				return controles.flatMap((el) => {
					el.scrollIntoView({ block: 'nearest' });
					const n = document.querySelector('#tiempo [data-total]').getBoundingClientRect();
					const capsula = document.querySelector('.capsula').getBoundingClientRect().bottom;
					// Con el desvío en px: arriba (tapado por la cápsula) o abajo (cortado por el borde).
					const desvio = n.top < capsula ? `${Math.round(capsula - n.top)} px bajo la cápsula` : `${Math.round(n.bottom - innerHeight)} px abajo`;
					return n.top >= capsula && n.bottom <= innerHeight ? [] : [`${el.id || el.textContent.trim()} (${desvio})`];
				});
			});
			if (fuera.length) fallas.push(`a ${width}x${alto} el total no se ve entero al usar: ${fuera.join(', ')}`);
		}
		await pagina.setViewportSize({ width, height });
	}
	return fallas;
}

// Un chequeo en cuarentena lleva un tercer elemento, el motivo (con su nota en ESTADO): si falla se
// imprime y se cuenta aparte, pero no pone la suite en rojo. Nunca se borra: cuando pase siempre, sale.
let cuarentena = 0;
function imprimir(titulo, chequeos) {
	console.log(`\n${titulo}`);
	for (const [ok, texto, motivo] of chequeos) {
		if (!ok && motivo) {
			console.log(`  CUARENTENA ${texto} (${motivo})`);
			cuarentena++;
			continue;
		}
		console.log(`  ${ok ? 'ok   ' : 'FALLA'} ${texto}`);
		if (!ok) fallas++;
	}
}

// Todo corre a la vez: los tres anchos de siempre, más axe, la letra al 200 % y el alto
// contraste (los tres con la misma instancia de Chromium) y WebKit/Firefox (instancias propias).
const inicioExtra = Date.now();
const [resultados, axe, letra200, altoContraste, otrosNavegadores, legal, trabajo, caso] = await Promise.all([
	Promise.all(ANCHOS.map(revisarAncho)),
	revisarAxe(navegador, url),
	revisarLetra200(navegador, url),
	revisarAltoContraste(navegador, url),
	revisarNavegadores(navegador, url),
	revisarLegal(navegador, url),
	revisarTrabajo(navegador, url),
	revisarCasoVete(navegador, url),
]);
ANCHOS.forEach(({ nombre }, i) => imprimir(nombre, resultados[i]));
imprimir('axe (accesibilidad, 360 y 1280, estado final)', axe.chequeos);
imprimir('letra al 200 % (360 y 320; 1280 y 1100 con font-size en el html; recorriendo la página)', letra200.chequeos);
imprimir('alto contraste de windows (360)', altoContraste.chequeos);
imprimir('webkit y firefox (360 y 1280, con y sin movimiento)', otrosNavegadores.chequeos);
imprimir('/legal (privacidad y términos, 360 y 1280, con y sin movimiento)', legal.chequeos);
imprimir('#trabajo (360, 768, 1024 y 1280, con movimiento, reducido y sin JS)', trabajo.chequeos);
imprimir('#caso (360, 768 y 1280, con movimiento, reducido y sin JS; un paso a la vez)', caso.chequeos);
const tiempos = { axe, 'letra 200%': letra200, 'alto contraste': altoContraste, 'webkit/firefox': otrosNavegadores, legal, trabajo, caso };
console.log(`\nTiempos: ${Object.entries(tiempos).map(([n, r]) => `${n} ${r.ms}ms`).join(', ')}, total de todo en paralelo ${Date.now() - inicioExtra}ms`);

// Open Graph: la imagen tiene que estar publicada y con URL completa, o WhatsApp no la muestra.
const pagina = await navegador.newPage();
await pagina.goto(url);
const og = await pagina.evaluate(() => {
	const meta = (p) => document.querySelector(`meta[property="${p}"], meta[name="${p}"]`)?.content ?? '';
	let ld = null;
	try {
		ld = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? 'null');
	} catch {}
	return {
		titulo: meta('og:title'),
		descripcion: meta('og:description'),
		imagen: meta('og:image'),
		twitter: ['title', 'description', 'image'].every((c) => meta(`twitter:${c}`) === meta(`og:${c}`)),
		ld: ld?.['@type'] === 'ProfessionalService' && ld.url === meta('og:url') && ld.sameAs?.length === 2,
	};
});
const imagenPublicada = (await pagina.request.get(new URL(new URL(og.imagen).pathname, url).href)).ok();
imprimir('open graph', [
	[og.titulo && og.descripcion, 'Open Graph: título y descripción'],
	[og.imagen.startsWith('https://') && imagenPublicada, `Open Graph: imagen con URL completa y publicada (${og.imagen})`],
	[og.twitter, 'Twitter: título, descripción e imagen explícitos, iguales a los de Open Graph'],
	[og.ld, 'JSON-LD: ProfessionalService con la URL canónica y las dos redes'],
]);

await navegador.close(), await servidor.stop();
console.log(`\nCapturas en capturas/. ${fallas ? `${fallas} chequeo(s) fallaron.` : 'Todos los chequeos pasan.'}${cuarentena ? ` ${cuarentena} en cuarentena fallaron (no cuentan).` : ''}`);
process.exitCode = fallas ? 1 : 0;
