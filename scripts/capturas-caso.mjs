// Chequeos de #caso («Un día en la vete»: la escena atada al scroll con el reloj, el teléfono y el cielo que
// oscurece), a 360, 768 y 1280, de tres maneras: con movimiento, con movimiento reducido y sin JS.
// Con JS recorre la escena parándose en el medio de cada paso y mide lo que una captura no avisa: que el scroll
// llegue a todos los pasos, una sola frase y una sola pantalla del teléfono a la vista (la del paso), el teléfono
// entero dentro de la ventana y sin pisar el texto, el reloj de la barra de estado igual al grande, sin scroll
// horizontal ni errores de consola, y axe en los pasos donde el cielo cambia de color (de día, de tarde, al
// atardecer y de noche: el texto cambia de color con él y el contraste tiene que dar AA en todos).
// Sin JS: la escena no se estira, las frases van todas en lista y el teléfono queda en «Hoy».
import { AxeBuilder } from '@axe-core/playwright';

const ANCHOS = [360, 768, 1280];
const MODOS = ['movimiento', 'reducido', 'sin JS'];
const PASOS_AXE = [0, 4, 5, 7];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Espera (hasta `ms`) a que el paso esté asentado: una sola frase opaca, la del paso, y la hora de la barra igual a la del reloj.
const asentado = (pagina, ms) =>
	pagina
		.waitForFunction(() => {
			const e = document.querySelector('[data-caso-escena]');
			const opacas = (sel) => [...e.querySelectorAll(sel)].filter((el) => getComputedStyle(el).opacity === '1');
			const frases = opacas('.reloj__frases > li');
			const hora = (sel) => opacas(sel).map((el) => el.textContent.trim()).join('/');
			return frases.length === 1 && frases[0].dataset.ver === e.dataset.paso && hora('.reloj__digitos > *') !== '' && hora('.reloj__digitos > *') === hora('.dia__hh');
		}, null, { timeout: ms, polling: 100 })
		.then(() => true, () => false);

// Lo que se mide parado en un paso.
const medirPaso = (pagina) =>
	pagina.evaluate(() => {
		const e = document.querySelector('[data-caso-escena]');
		const caja = (el) => el.getBoundingClientRect();
		const visibles = (sel) => [...e.querySelectorAll(sel)].filter((el) => getComputedStyle(el).opacity === '1');
		const tel = caja(e.querySelector('.iph'));
		const texto = caja(e.querySelector('.reloj'));
		const pisa = Math.max(0, Math.min(tel.right, texto.right) - Math.max(tel.left, texto.left)) * Math.max(0, Math.min(tel.bottom, texto.bottom) - Math.max(tel.top, texto.top));
		const frases = visibles('.reloj__frases > li');
		// Una pantalla se ve si no está transparente y su captura está sobre la pantalla del teléfono (las que se fueron
		// empujadas o bajaron como hoja quedan opacas, pero afuera).
		const pantalla = caja(e.querySelector('.iph__pantalla'));
		const sobre = (r) => Math.max(0, Math.min(r.right, pantalla.right) - Math.max(r.left, pantalla.left)) * Math.max(0, Math.min(r.bottom, pantalla.bottom) - Math.max(r.top, pantalla.top)) > 0.3 * pantalla.width * pantalla.height;
		const capas = visibles('.capa').filter((c) => sobre(caja(c.querySelector('.capa__img'))));
		// El área segura de abajo: la captura (o la ventana de la que se desliza) termina arriba del indicador de inicio.
		const inicio = caja(e.querySelector('.iph__inicio'));
		const seguro = capas.every((c) => caja(c.querySelector(c.classList.contains('capa--desliza') ? '.capa__img' : '.capa__lienzo')).bottom <= inicio.top + 1);
		const hora = (sel) => visibles(sel).map((el) => el.textContent.trim()).join('/');
		return {
			paso: e.dataset.paso,
			frases: frases.length,
			fraseDelPaso: frases.length === 1 && frases[0].dataset.ver === e.dataset.paso,
			capas: capas.length,
			// Todas las que se ven son del paso (una hoja sube sobre la pantalla de abajo: se ven las dos). Las capas con
			// un rango («0-1») cuentan para cada paso del rango.
			capaDelPaso: capas.length > 0 && capas.every((c) => { const [a, b = a] = c.dataset.ver.split('-').map(Number); return a <= +e.dataset.paso && +e.dataset.paso <= b; }),
			// Encabezado fijo de 64 px arriba; el giro del teléfono deja 8 px de margen.
			entero: tel.top >= 56 && tel.bottom <= innerHeight + 8 && tel.left >= -8 && tel.right <= innerWidth + 8,
			pisa: Math.round(pisa),
			seguro,
			relojes: [hora('.reloj__digitos > *'), hora('.dia__hh')],
			ancho: document.documentElement.scrollWidth - document.documentElement.clientWidth,
		};
	});

async function revisarModo(navegador, url, width, modo) {
	const contexto = await navegador.newContext({
		viewport: { width, height: width === 360 ? 740 : width === 768 ? 1024 : 800 },
		reducedMotion: modo === 'reducido' ? 'reduce' : 'no-preference',
		javaScriptEnabled: modo !== 'sin JS',
	});
	const pagina = await contexto.newPage();
	const errores = [];
	pagina.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
	pagina.on('pageerror', (e) => errores.push(String(e)));
	await pagina.goto(url, { waitUntil: 'networkidle' });
	const et = `${width} px, ${modo}`;

	if (modo === 'sin JS') {
		const r = await pagina.evaluate(() => {
			const e = document.querySelector('[data-caso-escena]');
			const vistas = (sel) => [...e.querySelectorAll(sel)].filter((el) => el.checkVisibility()).length;
			return {
				viva: e.classList.contains('escena--viva'),
				alto: Math.round(e.getBoundingClientRect().height / innerHeight * 100) / 100,
				frases: [vistas('.reloj__frases > li'), e.querySelectorAll('.reloj__frases > li').length],
				capas: vistas('.capa'),
				ancho: document.documentElement.scrollWidth - document.documentElement.clientWidth,
			};
		});
		await contexto.close();
		return [
			[!r.viva && r.alto < 3, `${et}: la escena no se estira (${r.alto} ventanas de alto)`],
			[r.frases[0] === r.frases[1] && r.frases[0] >= 5, `${et}: las frases del día, todas en lista (${r.frases[0]} de ${r.frases[1]})`],
			[r.capas === 1, `${et}: el teléfono muestra una sola pantalla, «Hoy» (${r.capas})`],
			[r.ancho === 0, `${et}: sin scroll horizontal (${r.ancho} px)`],
		];
	}

	const { pasos, intro } = await pagina.evaluate(() => {
		const e = document.querySelector('[data-caso-escena]');
		return { pasos: +e.dataset.pasos, intro: +(e.dataset.intro ?? 0) };
	});
	// Lleva el scroll a una posición de la pista medida en pasos (la intro va antes del paso 0).
	const irA = (enPasos) =>
		pagina.evaluate(([f]) => {
			const e = document.querySelector('[data-caso-escena]');
			scrollTo({ top: e.getBoundingClientRect().top + scrollY + (e.offsetHeight - innerHeight) * f, behavior: 'instant' });
		}, [(intro + enPasos) / (pasos + intro)]);

	// La intro (la pastilla, el título y la frase) se ve al entrar en el escenario, entera y sin pisar el teléfono.
	await irA(-intro / 2);
	// Como en los pasos: se espera (hasta 3 s) a que la intro quede opaca y el reloj apagado, en vez de un tiempo fijo.
	await pagina
		.waitForFunction(() => {
			const e = document.querySelector('[data-caso-escena]');
			return getComputedStyle(e.querySelector('.dia__intro')).opacity === '1' && getComputedStyle(e.querySelector('.reloj')).opacity === '0';
		}, null, { timeout: 3000, polling: 100 })
		.catch(() => {});
	const enIntro = await pagina.evaluate(() => {
		const e = document.querySelector('[data-caso-escena]');
		const i = e.querySelector('.dia__intro');
		const a = i.getBoundingClientRect();
		const t = e.querySelector('.iph').getBoundingClientRect();
		const pisa = Math.max(0, Math.min(a.right, t.right) - Math.max(a.left, t.left)) * Math.max(0, Math.min(a.bottom, t.bottom) - Math.max(a.top, t.top));
		const [oi, or] = [getComputedStyle(i).opacity, getComputedStyle(e.querySelector('.reloj')).opacity];
		return { marca: e.hasAttribute('data-en-intro'), opaca: oi === '1' && or === '0', intro: oi, reloj: or, scroll: Math.round(scrollY), adentro: a.top >= 64 && a.bottom <= innerHeight && t.bottom <= innerHeight + 8, pisa: Math.round(pisa) };
	});

	const medidas = [];
	const axe = [];
	for (let i = 0; i < pasos; i++) {
		await irA(i + 0.5);
		await pagina.waitForTimeout(1200); // las transiciones más largas (cielo, giro del teléfono) duran 1 s
		// En el runner de Linux el paso a veces no quedó asentado (sigue fundiendo o el script no recalculó): se espera a que
		// la frase del paso esté a la vista y las dos horas coincidan; si no llega, un empujón de 1 px al scroll y otra espera.
		// Después se mide igual que siempre: si nunca se asienta, el chequeo falla.
		if (!(await asentado(pagina, 3000))) {
			await pagina.evaluate(() => { scrollBy(0, 1); scrollBy(0, -1); });
			await asentado(pagina, 3000);
		}
		const medida = await medirPaso(pagina);
		medidas.push(medida);
		if (modo === 'movimiento' && width !== 768 && PASOS_AXE.includes(i)) {
			const r = await new AxeBuilder({ page: pagina }).include('#caso').withTags(TAGS).analyze();
			axe.push(`${i}:${r.violations.length ? r.violations.map((v) => `${v.id}x${v.nodes.length}`).join('+') : 0}`);
		}
	}
	// La línea de tiempo: tocar el punto del paso 4 lleva a ese paso, y con el teclado (Inicio y cuatro flechas) también.
	const estado = () => pagina.evaluate(() => {
		const e = document.querySelector('[data-caso-escena]');
		const r = e.querySelector('[data-riel]');
		return { paso: e.dataset.paso, ahora: r.getAttribute('aria-valuenow'), texto: r.getAttribute('aria-valuetext') };
	});
	const punto = await pagina.evaluate(() => {
		const r = document.querySelector('[data-riel]');
		const c = r.getBoundingClientRect();
		return { x: c.left + c.width * +r.dataset.en.split(',')[4], y: c.top + c.height / 2, alto: Math.round(c.height) };
	});
	await pagina.mouse.click(punto.x, punto.y);
	await pagina.waitForTimeout(1600);
	const tocado = await estado();
	await pagina.focus('[data-riel]');
	await pagina.keyboard.press('Home');
	await pagina.waitForTimeout(1600);
	const inicio = await estado();
	for (let k = 0; k < 4; k++) await pagina.keyboard.press('ArrowRight');
	await pagina.waitForTimeout(1600);
	const teclado = await estado();
	// Arrastrar sobre la línea del punto 4 al 6 deja el paso 6.
	const x6 = await pagina.evaluate(() => { const r = document.querySelector('[data-riel]'); const c = r.getBoundingClientRect(); return c.left + c.width * +r.dataset.en.split(',')[6]; });
	await pagina.mouse.move(punto.x, punto.y);
	await pagina.mouse.down();
	await pagina.mouse.move(x6, punto.y, { steps: 8 });
	await pagina.mouse.up();
	await pagina.waitForTimeout(1200);
	const arrastrado = await estado();
	await contexto.close();
	const malos = (f) => medidas.flatMap((m, i) => (f(m) ? [] : [i])).join(',') || 'ninguno';
	const chequeos = [
		[enIntro.marca && enIntro.opaca && enIntro.adentro && enIntro.pisa === 0, `${et}: la intro se ve al entrar en el escenario, entera y sin pisar el teléfono (${JSON.stringify(enIntro)})`],
		[medidas.every((m, i) => m.paso === String(i)), `${et}: el scroll llega a los ${pasos} pasos (${medidas.map((m) => m.paso).join('')})`],
		[medidas.every((m) => m.fraseDelPaso), `${et}: una sola frase a la vista y es la del paso (fallan: ${malos((m) => m.fraseDelPaso)}${medidas.filter((m) => !m.fraseDelPaso).map((m) => ` · paso ${m.paso}: ${m.frases} frases`).join('')})`],
		[medidas.every((m) => m.capaDelPaso), `${et}: en el teléfono se ven solo las pantallas del paso (fallan: ${malos((m) => m.capaDelPaso)})`],
		[medidas.every((m) => m.entero && m.pisa === 0), `${et}: el teléfono entero en la ventana y sin pisar el texto (fallan: ${malos((m) => m.entero && m.pisa === 0)})`],
		[medidas.every((m) => m.seguro), `${et}: la pantalla termina arriba del indicador de inicio (fallan: ${malos((m) => m.seguro)})`],
		[medidas.every((m) => m.relojes[0] === m.relojes[1] && m.relojes[0] !== ''), `${et}: la hora de la barra de estado es la del reloj grande (fallan: ${malos((m) => m.relojes[0] === m.relojes[1])}${medidas.filter((m) => m.relojes[0] !== m.relojes[1]).map((m) => ` · paso ${m.paso}: «${m.relojes[0]}» vs «${m.relojes[1]}»`).join('')})`],
		[medidas.every((m) => m.ancho === 0) && errores.length === 0, `${et}: sin scroll horizontal ni errores de consola (${errores.length ? errores.join(' | ') : 'ninguno'})`],
	];
	chequeos.push(
		[tocado.paso === '4' && tocado.ahora === '5' && punto.alto >= 44, `${et}: tocar el punto 4 de la línea de tiempo lleva al paso 4 (paso ${tocado.paso}, «${tocado.texto}», riel de ${punto.alto} px)`],
		[inicio.paso === '0' && teclado.paso === '4' && teclado.ahora === '5', `${et}: con el teclado, Inicio va al paso 0 y cuatro flechas al 4 (${inicio.paso} → ${teclado.paso})`],
		[arrastrado.paso === '6', `${et}: arrastrar sobre la línea del punto 4 al 6 lleva al paso 6 (paso ${arrastrado.paso})`],
	);
	if (axe.length) chequeos.push([axe.every((a) => a.endsWith(':0')), `${et}: axe en los pasos ${PASOS_AXE.join(', ')} (${axe.join(' ')})`]);
	return chequeos;
}

export async function revisarCasoVete(navegador, url) {
	const inicio = Date.now();
	const casos = await Promise.all(ANCHOS.flatMap((w) => MODOS.map((modo) => revisarModo(navegador, url, w, modo))));
	return { chequeos: casos.flat(), ms: Date.now() - inicio };
}
