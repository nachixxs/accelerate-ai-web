// Aviso por mail de cada lead nuevo (lado Pages). Pages Functions no puede mandar mail: llama por service binding
// (`AVISO`) al Worker `accelerate-aviso-lead` (workers/aviso-lead), que arma y manda el mail con Email Routing.
// Nunca lanza y nunca loguea datos de la persona: el aviso es un extra, no puede romper el alta del lead.

/** Lo único que viaja al Worker: nada de nombre, negocio ni WhatsApp. */
export interface DatosAviso {
	codigo: string;
	rubro: string;
	horasMin: number;
	horasMax: number;
	estrellas: number;
}

/** Forma mínima de un service binding (sin sumar @cloudflare/workers-types). */
export interface ServicioAviso {
	fetch(input: string, init?: RequestInit): Promise<Response>;
}

export type ResultadoAviso = { ok: true } | { ok: false; motivo: string };

export const TIMEOUT_AVISO_MS = 5000;

export async function avisarLead(env: { AVISO?: ServicioAviso }, datos: DatosAviso, timeoutMs = TIMEOUT_AVISO_MS): Promise<ResultadoAviso> {
	const servicio = env.AVISO;
	if (!servicio) return { ok: false, motivo: 'sin-binding' };
	try {
		const res = await servicio.fetch('https://aviso-lead/', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(datos),
			signal: AbortSignal.timeout(timeoutMs),
		});
		if (!res.ok) return fallo(`http-${res.status}`);
		return { ok: true };
	} catch (e) {
		const nombre = e instanceof Error ? e.name : '';
		return fallo(nombre === 'TimeoutError' || nombre === 'AbortError' ? 'timeout' : 'error-de-red');
	}
}

function fallo(motivo: string): ResultadoAviso {
	console.warn(`aviso: no se pudo avisar (${motivo})`);
	return { ok: false, motivo };
}
