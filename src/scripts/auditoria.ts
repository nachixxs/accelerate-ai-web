// El recorrido de /auditoria: portada → una pregunta por pantalla → contacto → informe (o error).
// Las pantallas ya están en el HTML; acá solo se muestra una por vez, se guardan las respuestas y
// se manda el lead. Las preguntas, la secuencia, el cálculo y el lead son del núcleo (src/lib/auditoria).
// - Historial: cada pantalla es una entrada (pushState), así el atrás del celular vuelve a la
//   pregunta anterior en vez de salir de la página.
// - sessionStorage (nunca localStorage): el avance sobrevive a una recarga y se borra al cerrar la pestaña.
// - Candado: después de un toque que avanza, y durante 400 ms después de cada cambio de pantalla, los
//   clics de puntero no hacen nada. Un doble toque no saltea preguntas. El teclado no pasa por el candado.
import { PREGUNTAS, completas, idsSecuencia, respuestaValida, usadas } from '../lib/auditoria/preguntas';
import { calcular } from '../lib/auditoria/calculo';
import { firmaEnvio, normalizarWhatsApp, nuevoCodigo, nuevoId } from '../lib/auditoria/lead';
import { mensajeWhatsApp, urlWhatsApp } from '../lib/auditoria/whatsapp';
import { PRIVACIDAD_VERSION } from '../lib/auditoria/privacidad';
import type { Contacto, Respuestas } from '../lib/auditoria/tipos';
import { enviarLead } from './auditoria-envio';
import { pintarCodigo, pintarEstado, pintarInforme, type EstadoEnvio } from './auditoria-informe';

interface Estado {
	id: string;
	codigo: string;
	inicio: number | null; // Date.now() al mostrar la primera pregunta
	ms: number;
	respuestas: Respuestas;
	contacto: Contacto | null;
	web: string;
	firma?: string; // de lo último que se mandó: si cambia al reenviar, el lead lleva id y código nuevos
	origen?: string;
	envio: EstadoEnvio | null;
	pantalla: string;
}

const CLAVE = 'accelerate:auditoria';
const DEMORA_AVANCE = 180; // lo justo para ver la opción marcada antes de pasar
const CANDADO = 400;

const raiz = document.querySelector<HTMLElement>('[data-auditoria]');
if (raiz) iniciar(raiz);

function leer(): Estado | null {
	try {
		const e = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null');
		return e && typeof e.id === 'string' && typeof e.respuestas === 'object' ? e : null;
	} catch {
		return null;
	}
}

/** utm_source o, si no hay, de dónde vino (el host, o "web" si vino de esta misma web). */
function origen(): string | undefined {
	const utm = new URLSearchParams(location.search).get('utm_source');
	if (utm) return utm.slice(0, 60);
	try {
		const u = new URL(document.referrer);
		return (u.host === location.host ? 'web' : u.host).slice(0, 60);
	} catch {
		return undefined;
	}
}

function iniciar(raiz: HTMLElement) {
	const estado: Estado = leer() ?? { id: '', codigo: '', inicio: null, ms: 0, respuestas: {}, contacto: null, web: '', envio: null, pantalla: 'portada' };
	estado.origen ??= origen();
	const R = estado.respuestas;
	const pantallas = new Map([...raiz.querySelectorAll<HTMLElement>('[data-pantalla]')].map((el) => [el.dataset.pantalla!, el]));
	const contacto = raiz.querySelector<HTMLFormElement>('[data-contacto]')!;
	let actual = 'portada';
	let candadoHasta = 0;
	let ultimoPuntero = -Infinity;

	const guardar = () => {
		try {
			sessionStorage.setItem(CLAVE, JSON.stringify(estado));
		} catch {
			// Navegación privada sin almacenamiento: el recorrido sigue, solo no sobrevive a una recarga.
		}
	};
	const pendiente = () => idsSecuencia(R).find((id) => !respuestaValida(PREGUNTAS[id], R[id]));

	// No se puede caer en una pantalla salteando preguntas (atrás/adelante del navegador, recarga).
	function destinoValido(pedido: string): string {
		const ids = idsSecuencia(R);
		const falta = pendiente();
		if (pedido.startsWith('p:')) {
			const i = ids.indexOf(pedido.slice(2));
			if (i < 0) return falta ? `p:${falta}` : 'contacto';
			const antes = ids.slice(0, i).find((id) => !respuestaValida(PREGUNTAS[id], R[id]));
			return antes ? `p:${antes}` : pedido;
		}
		if (pedido === 'contacto' || pedido === 'informe' || pedido === 'error') {
			if (falta) return `p:${falta}`;
			return pedido !== 'contacto' && !estado.contacto ? 'contacto' : pedido;
		}
		return 'portada';
	}

	// Calcula y pinta. Si el núcleo tira (no debería: se validó antes), va a la pantalla de error con WhatsApp.
	function armarInforme(): 'informe' | 'error' {
		const c = estado.contacto!;
		try {
			const informe = calcular(usadas(R));
			pintarInforme(pantallas.get('informe')!, informe, c);
			pintarCodigo(estado.codigo, urlWhatsApp(mensajeWhatsApp(c, estado.codigo, informe)));
			return 'informe';
		} catch {
			const quien = [c.nombre.trim(), c.negocio.trim()].filter(Boolean).join(' de ');
			pintarCodigo(estado.codigo, urlWhatsApp(`Hola, soy ${quien}. Hice la auditoría gratis (código ${estado.codigo}) y no me mostró el informe.`));
			return 'error';
		}
	}

	function progreso() {
		const caja = raiz.querySelector<HTMLElement>('[data-progreso]')!;
		const ids = idsSecuencia(R);
		const i = actual.startsWith('p:') ? ids.indexOf(actual.slice(2)) : actual === 'contacto' ? ids.length : -1;
		caja.hidden = i < 0;
		if (i < 0) return;
		// El total depende del rubro: hasta elegirlo no se muestra, así no salta de 9 a 10 al elegir veterinaria.
		const de = R.rubro === undefined ? '' : ` de ${ids.length}`;
		caja.querySelector('[data-progreso-texto]')!.textContent = i < ids.length ? `Pregunta ${i + 1}${de}` : 'Último paso';
		caja.querySelector<HTMLElement>('[data-progreso-barra]')!.style.setProperty('--avance', String(i / ids.length));
	}

	function cargarPregunta(id: string) {
		const form = pantallas.get(`p:${id}`)!.querySelector('form')!;
		const valor = R[id];
		form.querySelectorAll<HTMLInputElement>('input').forEach((i) => (i.checked = Array.isArray(valor) ? valor.includes(i.value) : valor === i.value));
		const texto = form.querySelector('textarea');
		if (texto) texto.value = typeof valor === 'string' ? valor : '';
		marcarError(form, '');
	}

	function cargarContacto() {
		const c = estado.contacto;
		if (c) for (const n of ['nombre', 'negocio', 'whatsapp'] as const) campo(n).value = c[n];
		campo('novedades').checked = c?.novedades ?? false;
		contacto.querySelector<HTMLButtonElement>('[data-ver-informe]')!.disabled = false;
	}

	function mostrar(pedido: string, modo: 'push' | 'replace' | 'pop', foco = true) {
		let destino = destinoValido(pedido);
		if (destino === 'informe' || destino === 'error') destino = armarInforme();
		for (const [nombre, el] of pantallas) el.hidden = nombre !== destino;
		actual = estado.pantalla = destino;
		if (destino.startsWith('p:')) {
			// El id y el código del lead nacen con la primera pregunta y viven en la sesión.
			if (!estado.id) [estado.id, estado.codigo] = [nuevoId(), nuevoCodigo()];
			estado.inicio ??= Date.now();
			cargarPregunta(destino.slice(2));
		}
		if (destino === 'contacto') cargarContacto();
		guardar();
		progreso();
		const indice = (history.state?.indice ?? 0) + (modo === 'push' ? 1 : 0);
		if (modo === 'push') history.pushState({ pantalla: destino, indice }, '');
		else if (modo === 'replace' || destino !== pedido) history.replaceState({ pantalla: destino, indice }, '');
		if (!foco) return; // al cargar la página: sin candado, sin foco y sin scroll
		candadoHasta = Math.max(candadoHasta, performance.now() + CANDADO);
		scrollTo({ top: 0, behavior: 'instant' });
		pantallas.get(destino)!.querySelector<HTMLElement>('[data-foco]')?.focus({ preventScroll: true });
	}

	function avanzar(id: string) {
		const ids = idsSecuencia(R);
		const siguiente = ids[ids.indexOf(id) + 1];
		mostrar(siguiente ? `p:${siguiente}` : 'contacto', 'push');
	}

	function anterior(): string {
		const ids = idsSecuencia(R);
		if (actual.startsWith('p:')) {
			const i = ids.indexOf(actual.slice(2));
			return i > 0 ? `p:${ids[i - 1]}` : 'portada';
		}
		return actual === 'contacto' ? `p:${ids[ids.length - 1]}` : 'contacto';
	}

	function atras() {
		if ((history.state?.indice ?? 0) > 0) history.back();
		else mostrar(anterior(), 'replace');
	}

	function marcarError(caja: ParentNode, texto: string) {
		caja.querySelector('[data-error]')!.textContent = texto;
	}

	// --- Contacto ---
	const campo = (n: string) => contacto.elements.namedItem(n) as HTMLInputElement;
	const VALIDAR: Record<string, (v: string) => string> = {
		nombre: (v) => (v.length >= 2 ? '' : 'Escribí tu nombre.'),
		negocio: (v) => (v.length >= 2 ? '' : 'Escribí el nombre de tu negocio.'),
		whatsapp: (v) => (normalizarWhatsApp(v) ? '' : 'Revisá el número: escribilo con el código de área, por ejemplo 261 555-1234.'),
	};

	function validarCampo(n: string): boolean {
		const error = VALIDAR[n](campo(n).value.trim());
		campo(n).setAttribute('aria-invalid', String(!!error));
		marcarError(raiz.querySelector(`#e-c-${n}`)!, error);
		return !error;
	}

	function enviarContacto() {
		const malos = Object.keys(VALIDAR).filter((n) => !validarCampo(n));
		if (malos.length) return campo(malos[0]).focus();
		const boton = contacto.querySelector<HTMLButtonElement>('[data-ver-informe]')!;
		if (boton.disabled) return;
		boton.disabled = true;
		const [nombre, negocio, whatsapp] = ['nombre', 'negocio', 'whatsapp'].map((n) => campo(n).value.trim());
		estado.contacto = { nombre, negocio, whatsapp, novedades: campo('novedades').checked };
		estado.web = campo('aud_x9').value;
		estado.ms = Date.now() - (estado.inicio ?? Date.now());
		if (!completas(usadas(R))) return mostrar('contacto', 'replace'); // lo lleva a la que falta
		mostrar('informe', 'push');
		void mandar();
	}

	async function mandar() {
		const c = estado.contacto;
		if (!c) return;
		// Datos corregidos después de mandar: otro id y otro código, o el endpoint lo toma por repetido y no los guarda.
		const firma = firmaEnvio(usadas(R), c);
		if (estado.firma && estado.firma !== firma) {
			[estado.id, estado.codigo] = [nuevoId(), nuevoCodigo()];
			if (actual === 'informe' || actual === 'error') armarInforme();
		}
		estado.firma = firma;
		estado.envio = 'pendiente';
		guardar();
		pintarEstado('pendiente');
		const resultado = await enviarLead({
			id: estado.id,
			codigo: estado.codigo,
			respuestas: usadas(R),
			contacto: c,
			privacidad: PRIVACIDAD_VERSION,
			ms: estado.ms,
			web: estado.web,
			origen: estado.origen,
		});
		estado.envio = resultado.estado;
		// Si el código chocaba con otro, vale el del servidor: se repinta el código y el mensaje de WhatsApp.
		if (resultado.codigo !== estado.codigo) {
			estado.codigo = resultado.codigo;
			if (actual === 'informe' || actual === 'error') armarInforme();
		}
		guardar();
		pintarEstado(resultado.estado);
	}

	function imprimir() {
		// El nombre del PDF sale del título de la página.
		const titulo = document.title;
		if (estado.contacto) document.title = `Informe de horas · ${estado.contacto.negocio}`;
		addEventListener('afterprint', () => (document.title = titulo), { once: true });
		print();
	}

	// --- Eventos ---
	raiz.addEventListener('pointerup', () => (ultimoPuntero = performance.now()), true);
	raiz.addEventListener(
		'click',
		(e) => {
			if (e.detail > 0 && performance.now() < candadoHasta) {
				e.preventDefault();
				e.stopImmediatePropagation();
			}
		},
		true,
	);

	raiz.addEventListener('click', (e) => {
		const t = e.target as Element;
		if (t.closest('[data-empezar]')) mostrar(`p:${idsSecuencia(R)[0]}`, 'push');
		else if (t.closest('[data-atras]')) atras();
		else if (t.closest('[data-pdf]')) imprimir();
	});

	raiz.addEventListener('change', (e) => {
		const input = e.target as HTMLInputElement;
		const form = input.closest<HTMLFormElement>('form[data-pregunta]');
		if (!form || input.type === 'textarea') return;
		const id = form.dataset.pregunta!;
		if (form.dataset.tipo === 'varias') {
			R[id] = [...form.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value);
		} else {
			R[id] = input.value;
			// Con el dedo o el mouse avanza sola; con las flechas del teclado no (se sigue con Enter).
			if (performance.now() - ultimoPuntero < 800) {
				candadoHasta = performance.now() + DEMORA_AVANCE + CANDADO;
				const desde = actual;
				setTimeout(() => actual === desde && avanzar(id), DEMORA_AVANCE);
			}
		}
		marcarError(form, '');
		guardar();
	});

	// Enter en un radio o un checkbox sigue (no todos los navegadores mandan el form solos).
	raiz.addEventListener('keydown', (e) => {
		const t = e.target as HTMLInputElement;
		if (e.key === 'Enter' && t.matches?.('form[data-pregunta] input')) {
			e.preventDefault();
			t.form!.requestSubmit();
		}
	});

	raiz.addEventListener('input', (e) => {
		const el = e.target as HTMLInputElement | HTMLTextAreaElement;
		const form = el.closest<HTMLFormElement>('form[data-pregunta]');
		if (form && el instanceof HTMLTextAreaElement) {
			R[form.dataset.pregunta!] = el.value;
			guardar();
		}
		if (el.closest('[data-contacto]') && el.getAttribute('aria-invalid') === 'true') validarCampo(el.name);
	});

	raiz.addEventListener('submit', (e) => {
		e.preventDefault();
		const form = e.target as HTMLFormElement;
		if (form === contacto) return enviarContacto();
		const id = form.dataset.pregunta!;
		const p = PREGUNTAS[id];
		if (p.tipo === 'texto') {
			const v = String(R[id] ?? '').trim();
			if (v) R[id] = v;
			else delete R[id];
		}
		if (respuestaValida(p, R[id])) return avanzar(id);
		marcarError(form, p.tipo === 'varias' ? 'Marcá al menos una opción para seguir.' : p.tipo === 'una' ? 'Elegí una opción para seguir.' : 'Escribí tu respuesta para seguir.');
		form.querySelector<HTMLElement>('input, textarea')?.focus();
	});

	addEventListener('popstate', (e) => {
		if (typeof e.state?.pantalla === 'string') mostrar(e.state.pantalla, 'pop');
	});

	// Arranque: lo que solo sirve con JavaScript se muestra, y se retoma donde había quedado.
	raiz.querySelectorAll<HTMLElement>('[data-con-js]').forEach((el) => (el.hidden = false));
	const enApp = /\b(Instagram|FBAN|FBAV|FB_IAB|WhatsApp)\b/i.test(navigator.userAgent);
	raiz.querySelectorAll<HTMLElement>('[data-nota-app]').forEach((el) => (el.hidden = !enApp));
	pintarEstado(estado.envio);
	mostrar(typeof history.state?.pantalla === 'string' ? history.state.pantalla : estado.pantalla, 'replace', false);
	if ((actual === 'informe' || actual === 'error') && estado.envio !== 'ok') void mandar();
}
