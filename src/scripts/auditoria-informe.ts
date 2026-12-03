// Llena el informe (src/components/auditoria/HojaResultado y HojaCambios) con lo que devolvió el
// núcleo. Todo con textContent: lo que escribió la persona nunca entra como HTML. Las filas y los
// cambios se clonan de los <template> del componente, así conservan sus estilos con scope.
// No recalcula nada: muestra lo que dio calcular().
import { RUBROS } from '../lib/auditoria/preguntas';
import { textoHoras } from '../lib/auditoria/calculo';
import type { Contacto, Informe } from '../lib/auditoria/tipos';

export type EstadoEnvio = 'pendiente' | 'ok' | 'error';

const TEXTO_ESTADO: Record<EstadoEnvio, string> = {
	pendiente: 'Guardando tus respuestas…',
	ok: 'Listo: recibimos tus respuestas.',
	error: 'No pudimos guardar tus respuestas: mandanos el WhatsApp de abajo con tu código y lo vemos igual.',
};

const $ = <T extends Element = HTMLElement>(raiz: ParentNode, clave: string) => raiz.querySelector<T>(`[data-i="${clave}"]`)!;
const poner = (raiz: ParentNode, clave: string, texto: string) => ($(raiz, clave).textContent = texto);

export function pintarEstado(estado: EstadoEnvio | null) {
	document.querySelectorAll<HTMLElement>('[data-estado-envio]').forEach((p) => {
		if (estado) p.dataset.estado = estado;
		else delete p.dataset.estado;
		p.querySelector('[data-estado-texto]')!.textContent = estado ? TEXTO_ESTADO[estado] : '';
	});
}

/** El código y el link de WhatsApp van en el informe y en la pantalla de error. */
export function pintarCodigo(codigo: string, urlWa: string) {
	document.querySelectorAll('[data-i="codigo"]').forEach((el) => (el.textContent = codigo));
	document.querySelectorAll<HTMLAnchorElement>('[data-wa] a').forEach((a) => (a.href = urlWa));
}

export function pintarInforme(raiz: HTMLElement, informe: Informe, contacto: Contacto) {
	const nombre = contacto.nombre.trim();
	const negocio = contacto.negocio.trim();
	const rubro = RUBROS.find((r) => r.valor === informe.rubro)?.corto ?? '';
	const horas = (h: [number, number]) => `${textoHoras(h)} h`;

	poner(raiz, 'fecha', new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }));
	poner(raiz, 'saludo', nombre ? `${nombre}, esto es lo que nos contaste` : 'Esto es lo que nos contaste');
	poner(raiz, 'perfil', [negocio, rubro].filter(Boolean).join(' · '));
	poner(raiz, 'negocio', negocio);
	poner(raiz, 'total', textoHoras(informe.total));
	poner(raiz, 'total-tabla', horas(informe.total));

	// Filas: cada barra se mide contra la fila de más horas (máximo del rango).
	const escala = Math.max(...informe.filas.map((f) => f.horas[1]), 0.5);
	const filaT = raiz.querySelector<HTMLTemplateElement>('template[data-t="fila"]')!;
	const filas = informe.filas.map((f) => {
		const tr = filaT.content.firstElementChild!.cloneNode(true) as HTMLTableRowElement;
		tr.querySelector('.fila__tarea')!.textContent = f.tarea;
		tr.querySelector('.fila__cuenta')!.textContent = f.dijo ? `${f.cuenta}. Nos dijiste: ${f.dijo}.` : f.cuenta;
		const barra = tr.querySelector<HTMLElement>('.fila__barra')!;
		barra.style.setProperty('--desde', `${(f.horas[0] / escala) * 100}%`);
		barra.style.setProperty('--hasta', `${(f.horas[1] / escala) * 100}%`);
		tr.querySelector('.num')!.textContent = horas(f.horas);
		return tr;
	});
	$(raiz, 'filas').replaceChildren(...filas);

	const pesa = informe.pesa?.trim() ?? '';
	$(raiz, 'cita').hidden = !pesa;
	poner(raiz, 'pesa', pesa);

	const cambioT = raiz.querySelector<HTMLTemplateElement>('template[data-t="cambio"]')!;
	const cambios = informe.cambios.slice(0, 3).map((c, i) => {
		const li = cambioT.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
		li.querySelector('.cambio__numero')!.textContent = String(i + 1);
		li.querySelector('.cambio__texto')!.textContent = c.titulo;
		li.querySelector('.cambio__hoy')!.textContent = c.hoy;
		li.querySelector('.cambio__sistema')!.textContent = c.conSistema;
		// [0, 0] = ese cambio no se mide en horas: va la nota del núcleo, nunca «0 h».
		const horasCambio = li.querySelector<HTMLElement>('.cambio__horas')!;
		horasCambio.textContent = c.nota ?? (c.horas[1] > 0 ? `Horas estimadas que hoy se te van en esta tarea: ${textoHoras(c.horas)} por semana.` : '');
		horasCambio.hidden = !horasCambio.textContent;
		return li;
	});
	$(raiz, 'cambios').replaceChildren(...cambios);
	$(raiz, 'cambios').hidden = !cambios.length;
	$(raiz, 'sin-cambios').hidden = cambios.length > 0;

	$(raiz, 'sin-cambiar').replaceChildren(
		...informe.sinCambiar.map((texto) => Object.assign(document.createElement('li'), { textContent: texto })),
	);
	$(raiz, 'bien').hidden = !informe.sinCambiar.length;
}
