// Red para los refactors sin cambio visual (roles de color, partir componentes): vuelca los
// colores computados de cada elemento y de sus ::before, ::after y ::marker, y compara dos volcados.
//
//   npm run build && node scripts/comparar-estilos.mjs capturas/estilos/antes
//   (cambio) npm run build && node scripts/comparar-estilos.mjs capturas/estilos/despues
//   node scripts/comparar-estilos.mjs --comparar capturas/estilos/antes capturas/estilos/despues
//
// Recorre /, /legal/ y la 404, a 360 y 1280 px, con y sin movimiento reducido, arriba de todo y
// sin tocar nada: el mismo estado en las dos corridas. Sale con error si hay diferencias.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { preview } from 'astro';
import { chromium } from 'playwright';

const PROPIEDADES = [
	'color', 'background-color', 'background-image', 'border-top-color', 'border-right-color',
	'border-bottom-color', 'border-left-color', 'outline-color', 'box-shadow', 'text-shadow', 'fill',
	'stroke', 'stop-color', 'text-decoration-color', 'caret-color', '-webkit-text-fill-color', 'filter',
	'mask-image', 'scrollbar-color', 'accent-color',
];
const RUTAS = { portada: '/', legal: '/legal/', '404': '/no-existe/' };
const ANCHOS = [360, 1280];
const MOVIMIENTOS = ['reduce', 'no-preference'];

if (process.argv[2] === '--comparar') {
	const [a, b] = process.argv.slice(3);
	let total = 0;
	for (const archivo of readdirSync(a).filter((n) => n.endsWith('.json'))) {
		const [va, vb] = [a, b].map((d) => JSON.parse(readFileSync(join(d, archivo), 'utf8')));
		const claves = new Set([...Object.keys(va), ...Object.keys(vb)]);
		for (const clave of claves) {
			if (va[clave] === vb[clave]) continue;
			total++;
			if (total <= 40) console.log(`${archivo} ${clave}\n  antes:   ${va[clave]}\n  después: ${vb[clave]}`);
		}
	}
	console.log(`${total} diferencias`);
	process.exitCode = total ? 1 : 0;
} else {
	const salida = process.argv[2];
	if (!salida) throw new Error('Falta la carpeta de salida (o --comparar A B).');
	mkdirSync(salida, { recursive: true });
	const servidor = await preview({ root: '.', logLevel: 'error' });
	const navegador = await chromium.launch();
	try {
		for (const [nombre, ruta] of Object.entries(RUTAS)) {
			for (const ancho of ANCHOS) {
				for (const movimiento of MOVIMIENTOS) {
					const contexto = await navegador.newContext({ viewport: { width: ancho, height: 800 }, reducedMotion: movimiento });
					const pagina = await contexto.newPage();
					await pagina.goto(`http://localhost:${servidor.port}${ruta}`, { waitUntil: 'networkidle' });
					await pagina.evaluate(() => document.fonts.ready);
					// Las entradas por tiempo (sellos, cifras, la cinta) terminan o siguen igual en las dos corridas.
					await pagina.waitForTimeout(1500);
					const volcado = await pagina.evaluate((propiedades) => {
						const datos = {};
						[...document.querySelectorAll('*')].forEach((el, i) => {
							const nombre = `${i} ${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`;
							for (const pseudo of ['', '::before', '::after', '::marker']) {
								const estilo = getComputedStyle(el, pseudo || null);
								if (pseudo && pseudo !== '::marker' && estilo.content === 'none') continue;
								for (const p of propiedades) datos[`${nombre}${pseudo} ${p}`] = estilo.getPropertyValue(p);
							}
						});
						return datos;
					}, PROPIEDADES);
					writeFileSync(join(salida, `${nombre}-${ancho}-${movimiento}.json`), JSON.stringify(volcado));
					console.log(`${nombre} ${ancho} ${movimiento}: ${Object.keys(volcado).length} valores`);
					await contexto.close();
				}
			}
		}
	} finally {
		await navegador.close();
		await servidor.stop();
	}
}
