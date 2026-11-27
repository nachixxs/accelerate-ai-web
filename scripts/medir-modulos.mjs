// Temporal (no se commitea): corre de a uno los casos de #trabajo que fallaban en el CI (VM chica de Docker).
// medir.sh exporta revisarCaso y revisarViaje en la copia del contenedor.
import { preview } from 'astro';
import { chromium } from 'playwright';
import { revisarCaso, revisarViaje } from './capturas-trabajo.mjs';
import { OPCIONES_CHROMIUM } from './capturas-utils.mjs';

const servidor = await preview({ root: '.', logLevel: 'error' });
const url = `http://localhost:${servidor.port}/`;
const navegador = await chromium.launch(process.env.SIN_FLAG ? {} : OPCIONES_CHROMIUM);
const mostrar = (chequeos) => { for (const [ok, texto] of chequeos) console.log(`  ${ok ? 'ok   ' : 'FALLA'} ${texto.slice(0, 200)}`); };
for (const w of [1024, 1280]) mostrar((await revisarCaso(navegador, url, w, 'sin JS')).filter(([, t]) => t.includes('centrada')));
for (let i = 0; i < 3; i++) for (const w of [768, 1280]) mostrar(await revisarViaje(navegador, url, w));
await navegador.close();
await servidor.stop();
