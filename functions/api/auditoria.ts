// POST /api/auditoria: guarda el lead de la auditoría gratis en D1 (Cloudflare Pages Functions).
// Pages compila `functions/` solo en el build de Git. Corre en un Worker: nada de Node.
//
// Qué hace, en orden:
//  1. Solo POST, JSON, hasta 16 KB.
//  2. Honeypot (`web` lleno): responde ok sin guardar, para que el bot no sepa que lo descartamos.
//  3. `validarEnvio`: lo que no cierra es 400 `invalido`.
//  4. Sin `LEADS_DB` (la base todavía no está creada o enlazada): 503 `sin-almacen`. El lead igual viaja por WhatsApp.
//  5. Idempotencia por `id`: un reintento devuelve el mismo código sin duplicar ni gastar cupo.
//  6. Límites: 5 por IP por día y 300 en total por día (UTC). La IP nunca se guarda: va un hash con la fecha.
//  7. Las horas y las estrellas las calcula ACÁ con el núcleo; lo que mande el navegador se ignora.
//  8. `ms < 8000` se guarda con `sospechoso = 1` (no se descarta: puede ser Colo probando rápido).
import { VERSION_CALCULO, calcular } from '../../src/lib/auditoria/calculo';
import { estrellas } from '../../src/lib/auditoria/estrellas';
import { CODIGO_RE, normalizarWhatsApp, nuevoCodigo, validarEnvio } from '../../src/lib/auditoria/lead';
import { ErrorAuditoria } from '../../src/lib/auditoria/tipos';
import type { RespuestaEnvio } from '../../src/lib/auditoria/tipos';

// Interfaces mínimas de D1 (para no sumar @cloudflare/workers-types).
export interface D1Sentencia {
	bind(...valores: unknown[]): D1Sentencia;
	first<T = Record<string, unknown>>(): Promise<T | null>;
	run(): Promise<unknown>;
	all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}
export interface D1Base {
	prepare(sql: string): D1Sentencia;
}
export interface Env {
	LEADS_DB?: D1Base;
	/** Opcional: un secreto que se mezcla en el hash de la IP (más difícil de revertir). */
	IP_SALT?: string;
}
interface Evento {
	request: Request;
	env: Env;
}

export const MAX_CUERPO = 16 * 1024;
export const LIMITE_POR_IP = 5;
export const LIMITE_GLOBAL = 300;
/** Menos de esto entre la primera pregunta y el envío es de robot; se guarda marcado. */
export const MS_SOSPECHOSO = 8000;

const CABECERAS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

function responder(estado: number, cuerpo: RespuestaEnvio, extra: Record<string, string> = {}): Response {
	return new Response(JSON.stringify(cuerpo), { status: estado, headers: { ...CABECERAS, ...extra } });
}

/** SHA-256 de IP + fecha, 16 hex. Cambia cada día: sirve para limitar, no para seguir a nadie. */
export async function hashIp(ip: string, dia: string, sal = ''): Promise<string> {
	const datos = new TextEncoder().encode(`${sal}|${ip}|${dia}`);
	const h = new Uint8Array(await crypto.subtle.digest('SHA-256', datos));
	return Array.from(h.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

const SQL_INSERT = `INSERT INTO leads (id, codigo, creado, origen, rubro, rama, respuestas_json, version_calculo, horas_min, horas_max,
	estrellas, negocio, nombre, whatsapp_e164, novedades, privacidad_version, sospechoso, ip_hash)
	VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

async function contar(db: D1Base, sql: string, valor: string): Promise<number> {
	const fila = await db.prepare(sql).bind(valor).first<{ n: number }>();
	return fila?.n ?? 0;
}

function esUnique(e: unknown): boolean {
	return /UNIQUE|constraint/i.test(e instanceof Error ? e.message : String(e));
}

export const onRequestPost = async ({ request, env }: Evento): Promise<Response> => {
	try {
		// 1. Forma del pedido
		if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
			return responder(415, { ok: false, error: 'invalido' });
		}
		const declarado = Number(request.headers.get('content-length') ?? 0);
		if (declarado > MAX_CUERPO) return responder(413, { ok: false, error: 'invalido' });
		const texto = await request.text();
		if (new TextEncoder().encode(texto).length > MAX_CUERPO) return responder(413, { ok: false, error: 'invalido' });
		let cuerpo: unknown;
		try {
			cuerpo = JSON.parse(texto);
		} catch {
			return responder(400, { ok: false, error: 'invalido' });
		}
		if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) return responder(400, { ok: false, error: 'invalido' });
		const crudo = cuerpo as Record<string, unknown>;

		// 2. Honeypot: un humano deja `web` vacío. Al bot se le dice que salió bien.
		if (typeof crudo.web === 'string' && crudo.web.trim() !== '') {
			const codigo = typeof crudo.codigo === 'string' && CODIGO_RE.test(crudo.codigo) ? crudo.codigo : nuevoCodigo();
			return responder(200, { ok: true, codigo });
		}

		// 3. Validación
		const validado = validarEnvio(crudo);
		if (!validado.ok) return responder(400, { ok: false, error: 'invalido' });
		const envio = validado.envio;

		// 4. Base
		const db = env.LEADS_DB;
		if (!db) return responder(503, { ok: false, error: 'sin-almacen' });

		// 5. Idempotencia (antes de los límites: un reintento no gasta cupo)
		const previo = await db.prepare('SELECT codigo FROM leads WHERE id = ?').bind(envio.id).first<{ codigo: string }>();
		if (previo) return responder(200, { ok: true, codigo: previo.codigo, repetido: true });

		// 6. Límites. Hay una carrera chica entre contar y guardar (dos envíos a la vez pueden pasarse por uno): no importa a esta escala.
		const ahora = new Date();
		const dia = ahora.toISOString().slice(0, 10);
		const ipHash = await hashIp(request.headers.get('CF-Connecting-IP') ?? 'sin-ip', dia, env.IP_SALT ?? '');
		if ((await contar(db, 'SELECT COUNT(*) AS n FROM leads WHERE ip_hash = ?', ipHash)) >= LIMITE_POR_IP) return responder(429, { ok: false, error: 'limite' });
		if ((await contar(db, 'SELECT COUNT(*) AS n FROM leads WHERE creado >= ?', `${dia}T00:00:00.000Z`)) >= LIMITE_GLOBAL) {
			return responder(429, { ok: false, error: 'limite' });
		}

		// 7. Horas y estrellas: las pone el servidor
		const informe = calcular(envio.respuestas);
		const est = estrellas(envio.respuestas);
		const whatsapp = normalizarWhatsApp(envio.contacto.whatsapp);
		if (!whatsapp) return responder(400, { ok: false, error: 'invalido' });

		// 8. Guardar. Si el código ya existía (muy raro: 31^5 combinaciones) se cambia por otro y se devuelve el nuevo.
		let codigo = envio.codigo;
		for (let intento = 0; intento < 4; intento++) {
			try {
				await db
					.prepare(SQL_INSERT)
					.bind(
						envio.id,
						codigo,
						ahora.toISOString(),
						envio.origen ?? null,
						informe.rubro,
						informe.rama,
						JSON.stringify(envio.respuestas),
						VERSION_CALCULO,
						informe.total[0],
						informe.total[1],
						est,
						envio.contacto.negocio,
						envio.contacto.nombre,
						whatsapp,
						envio.contacto.novedades ? 1 : 0,
						envio.privacidad,
						envio.ms < MS_SOSPECHOSO ? 1 : 0,
						ipHash,
					)
					.run();
				return responder(200, { ok: true, codigo });
			} catch (e) {
				if (!esUnique(e)) throw e;
				// ¿Se coló otro envío con el mismo id justo ahora? Entonces es un repetido.
				const ya = await db.prepare('SELECT codigo FROM leads WHERE id = ?').bind(envio.id).first<{ codigo: string }>();
				if (ya) return responder(200, { ok: true, codigo: ya.codigo, repetido: true });
				codigo = nuevoCodigo();
			}
		}
		throw new Error('No se pudo sacar un código libre');
	} catch (e) {
		if (e instanceof ErrorAuditoria) return responder(400, { ok: false, error: 'invalido' });
		// Solo el tipo y el mensaje del error: nunca el cuerpo ni nada de la persona.
		console.error('auditoria: error interno', e instanceof Error ? `${e.name}: ${e.message.slice(0, 200)}` : 'desconocido');
		return responder(500, { ok: false, error: 'interno' });
	}
};

/** Cualquier otro método → 405. Pages usa `onRequestPost` para el POST; si alguna vez llegara un POST acá, se atiende igual. */
export const onRequest = async (evento: Evento): Promise<Response> =>
	evento.request.method === 'POST' ? onRequestPost(evento) : responder(405, { ok: false, error: 'invalido' }, { Allow: 'POST' });
