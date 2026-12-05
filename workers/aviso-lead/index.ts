// Worker `accelerate-aviso-lead`: manda por mail el aviso de cada lead nuevo de la auditoría.
// Nadie lo llama desde internet (workers_dev = false, sin rutas): solo Pages, por service binding (`AVISO`).
// Pages Functions no soporta el binding `send_email`; un Worker sí. Detalle y deploy: wrangler.toml.
import { EmailMessage } from 'cloudflare:email';
import { MAX_PEDIDO, armarAsunto, armarCuerpo, armarMime, validarAviso } from './mail';
import type { DatosAviso } from './mail';

interface EnvioMail {
	send(mensaje: EmailMessage): Promise<void>;
}
export interface Env {
	AVISO_MAIL: EnvioMail;
	AVISO_DESDE: string;
	/** Secreto del Worker (`wrangler secret put AVISO_PARA`): el repo es público. Si falta, no se manda nada. */
	AVISO_PARA?: string;
}

const responder = (estado: number): Response => new Response(null, { status: estado });

export async function atender(request: Request, env: Env, ahora = new Date()): Promise<Response> {
	if (request.method !== 'POST') return responder(405);
	const texto = await request.text();
	if (texto.length > MAX_PEDIDO) return responder(400);
	let datos: DatosAviso | null;
	try {
		datos = validarAviso(JSON.parse(texto));
	} catch {
		return responder(400);
	}
	if (!datos) return responder(400);
	if (!env.AVISO_PARA) {
		console.warn('aviso-lead: falta el secreto AVISO_PARA, no se manda nada');
		return responder(503);
	}
	try {
		const crudo = armarMime({
			desde: env.AVISO_DESDE,
			para: env.AVISO_PARA,
			asunto: armarAsunto(datos),
			cuerpo: armarCuerpo(datos, ahora),
			fecha: ahora,
			idMensaje: crypto.randomUUID(),
		});
		await env.AVISO_MAIL.send(new EmailMessage(env.AVISO_DESDE, env.AVISO_PARA, crudo));
		return responder(204);
	} catch (e) {
		// Solo el tipo y el motivo del error: nunca el cuerpo ni nada de la persona.
		console.warn('aviso-lead: falló el envío', e instanceof Error ? `${e.name}: ${e.message.slice(0, 200)}` : 'desconocido');
		return responder(502);
	}
}

export default {
	fetch: (request: Request, env: Env): Promise<Response> => atender(request, env),
};
