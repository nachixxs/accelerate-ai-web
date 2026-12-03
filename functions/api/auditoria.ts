// POST /api/auditoria: guarda el lead de la auditoría gratis en D1 (Cloudflare Pages Functions).
// Pages compila `functions/` solo en el build de Git. Corre en un Worker: nada de Node.
//
// Qué hace, en orden:
//  1. Solo POST, JSON, hasta 16 KB (también sin Content-Length: se lee el stream y se corta).
//  2. Honeypot (`web` lleno): responde ok sin guardar, para que el bot no sepa que lo descartamos.
//  3. `validarEnvio`: lo que no cierra es 400 `invalido`.
//  4. Sin `LEADS_DB` (la base todavía no está creada o enlazada): 503 `sin-almacen`. El lead igual viaja por WhatsApp.
//  5. Idempotencia por `id`: un reintento devuelve el mismo código sin duplicar ni gastar cupo.
//  6. Límites: 20 por IP (CGNAT: muchos celulares comparten una IPv4) por día y 300 en total por día (UTC), aplicados DENTRO del INSERT (atómico, sin carrera).
//     La IP nunca se guarda: va un hash con la fecha (IPv6: solo el prefijo /64).
//  7. Las horas y las estrellas las calcula ACÁ con el núcleo; lo que mande el navegador se ignora.
//  8. `ms < 8000` se guarda con `sospechoso = 1` (no se descarta: puede ser Colo probando rápido).
//  9. Solo si el INSERT guardó un lead nuevo, se avisa por mail (service binding `AVISO` al Worker de workers/aviso-lead)
//     con `waitUntil`: la respuesta no espera el mail y un fallo del mail no la cambia. Nunca avisa en honeypot, 4xx, 503,
//     repetidos, 429 ni 500. El aviso lleva código, rubro, horas y estrellas; nada de la persona.
import { VERSION_CALCULO, calcular } from '../../src/lib/auditoria/calculo';
import { estrellas } from '../../src/lib/auditoria/estrellas';
import { CODIGO_RE, normalizarWhatsApp, nuevoCodigo, validarEnvio } from '../../src/lib/auditoria/lead';
import { avisarLead } from '../../src/lib/auditoria/aviso';
import type { ServicioAviso } from '../../src/lib/auditoria/aviso';
import { ErrorAuditoria } from '../../src/lib/auditoria/tipos';
import type { RespuestaEnvio } from '../../src/lib/auditoria/tipos';

// Interfaces mínimas de D1 (para no sumar @cloudflare/workers-types).
export interface D1Sentencia {
	bind(...valores: unknown[]): D1Sentencia;
	first<T = Record<string, unknown>>(): Promise<T | null>;
	/** D1 devuelve `{ success, meta: { changes, ... } }`; `changes` es lo que usa el INSERT con límites. */
	run(): Promise<unknown>;
	all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}
export interface D1Base {
	prepare(sql: string): D1Sentencia;
}
export interface Env {
	LEADS_DB?: D1Base;
	/** Un secreto que se mezcla en el hash de la IP (más difícil de revertir). Si falta, anda igual y avisa una vez. */
	IP_SALT?: string;
	/** Service binding al Worker que manda el mail de aviso. Si falta, no se avisa y todo lo demás anda igual. */
	AVISO?: ServicioAviso;
}
interface Evento {
	request: Request;
	env: Env;
	/** Pages lo da en el evento: deja terminar el aviso después de responder. */
	waitUntil?: (p: Promise<unknown>) => void;
}

export const MAX_CUERPO = 16 * 1024;
export const LIMITE_POR_IP = 20;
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

/**
 * Lo que se hashea de la IP. IPv4 va entera; IPv6 solo el prefijo /64 (los primeros 4 grupos, con `::` expandido):
 * una sola /64 tiene 2^64 direcciones y haría inútil el límite por IP. IPv4 mapeada (`::ffff:a.b.c.d`) cuenta como IPv4.
 * Lo que no se pueda interpretar se devuelve tal cual.
 */
export function ipParaHash(ip: string): string {
	if (!ip.includes(':')) return ip;
	const partes = ip.toLowerCase().split('::');
	if (partes.length > 2) return ip;
	const lista = (t: string | undefined): string[] => (t ? t.split(':') : []);
	const cabeza = lista(partes[0]);
	const cola = lista(partes[1]);
	// IPv4 incrustada al final (a.b.c.d) → dos grupos hex.
	const fin = partes.length === 2 ? cola : cabeza;
	const ultimo = fin.at(-1);
	if (ultimo?.includes('.')) {
		const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ultimo);
		if (!m) return ip;
		const [a, b, c, d] = m.slice(1).map(Number);
		fin.splice(-1, 1, ((a << 8) | b).toString(16), ((c << 8) | d).toString(16));
	}
	let grupos: string[];
	if (partes.length === 2) {
		const faltan = 8 - cabeza.length - cola.length;
		if (faltan < 1) return ip;
		grupos = [...cabeza, ...Array<string>(faltan).fill('0'), ...cola];
	} else grupos = cabeza;
	if (grupos.length !== 8) return ip;
	const num = grupos.map((x) => (/^[0-9a-f]{1,4}$/.test(x) ? Number.parseInt(x, 16) : Number.NaN));
	if (num.some(Number.isNaN)) return ip;
	if (num.slice(0, 5).every((n) => n === 0) && num[5] === 0xffff) return `${num[6] >> 8}.${num[6] & 255}.${num[7] >> 8}.${num[7] & 255}`;
	return num
		.slice(0, 4)
		.map((n) => n.toString(16))
		.join(':');
}

// Un solo INSERT que cuenta y guarda a la vez: D1 lo ejecuta como una sentencia, así que dos envíos en paralelo no pueden
// colarse entre el conteo y el guardado. El conteo por IP (barato, con índice) va antes que el global: SQLite evalúa el AND
// de izquierda a derecha y corta, así que un 429 por IP no llega a leer las filas del día. Sin filas cambiadas es 429.
// Parámetros: los 18 de la fila, y después ip_hash, desde, LIMITE_POR_IP, desde, LIMITE_GLOBAL.
const SQL_INSERT = `INSERT INTO leads (id, codigo, creado, origen, rubro, rama, respuestas_json, version_calculo, horas_min, horas_max,
	estrellas, negocio, nombre, whatsapp_e164, novedades, privacidad_version, sospechoso, ip_hash)
	SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
	WHERE (SELECT COUNT(*) FROM leads WHERE ip_hash = ? AND creado >= ?) < ?
	AND (SELECT COUNT(*) FROM leads WHERE creado >= ?) < ?`;

function cambios(r: unknown): number {
	const n = (r as { meta?: { changes?: number } } | null)?.meta?.changes;
	return typeof n === 'number' ? n : 1;
}

function mensaje(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}
/** Solo el choque del código (5 caracteres). Un CHECK o NOT NULL roto es un bug y tiene que salir como 500, no reintentarse. */
export function esUnique(e: unknown): boolean {
	return /UNIQUE constraint failed: leads\.codigo\b/.test(mensaje(e));
}
/** El choque del id: otro envío con el mismo UUID entró justo antes (es un repetido). */
function esUniqueId(e: unknown): boolean {
	return /UNIQUE constraint failed: leads\.id\b/.test(mensaje(e));
}

/** Lee el cuerpo como mucho hasta MAX_CUERPO bytes (también sin Content-Length). `null` si se pasa: corta el stream sin leer el resto. */
async function leerCuerpo(request: Request): Promise<string | null> {
	if (!request.body) return '';
	const lector = request.body.getReader();
	const trozos: Uint8Array[] = [];
	let total = 0;
	for (;;) {
		const { done, value } = await lector.read();
		if (done) break;
		total += value.byteLength;
		if (total > MAX_CUERPO) {
			await lector.cancel().catch(() => {});
			return null;
		}
		trozos.push(value);
	}
	const todo = new Uint8Array(total);
	let pos = 0;
	for (const t of trozos) {
		todo.set(t, pos);
		pos += t.byteLength;
	}
	return new TextDecoder().decode(todo);
}

let avisoSalVisto = false;

export const onRequestPost = async ({ request, env, waitUntil }: Evento): Promise<Response> => {
	try {
		// 1. Forma del pedido
		if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
			return responder(415, { ok: false, error: 'invalido' });
		}
		const declarado = Number(request.headers.get('content-length') ?? 0);
		if (declarado > MAX_CUERPO) return responder(413, { ok: false, error: 'invalido' });
		const texto = await leerCuerpo(request);
		if (texto === null) return responder(413, { ok: false, error: 'invalido' });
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

		// 6. Límites: los aplica el INSERT del paso 8 (atómico). Acá solo se prepara el hash de la IP.
		const ahora = new Date();
		const dia = ahora.toISOString().slice(0, 10);
		const desde = `${dia}T00:00:00.000Z`;
		if (!env.IP_SALT && !avisoSalVisto) {
			avisoSalVisto = true;
			console.warn('auditoria: IP_SALT vacío, el hash de la IP va sin sal');
		}
		const ipHash = await hashIp(ipParaHash(request.headers.get('CF-Connecting-IP') ?? 'sin-ip'), dia, env.IP_SALT ?? '');

		// 7. Horas y estrellas: las pone el servidor
		const informe = calcular(envio.respuestas);
		const est = estrellas(envio.respuestas);
		const whatsapp = normalizarWhatsApp(envio.contacto.whatsapp);
		if (!whatsapp) return responder(400, { ok: false, error: 'invalido' });

		// 8. Guardar. Si el código ya existía (muy raro: 31^5 combinaciones) se cambia por otro y se devuelve el nuevo.
		let codigo = envio.codigo;
		for (let intento = 0; intento < 4; intento++) {
			try {
				const r = await db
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
						ipHash,
						desde,
						LIMITE_POR_IP,
						desde,
						LIMITE_GLOBAL,
					)
					.run();
				if (cambios(r) === 0) return responder(429, { ok: false, error: 'limite' });
				// 9. Lead nuevo: aviso por mail sin esperarlo (avisarLead nunca lanza; el catch es por si cambia).
				const aviso = avisarLead(env, { codigo, rubro: informe.rubro, horasMin: informe.total[0], horasMax: informe.total[1], estrellas: est });
				if (waitUntil) waitUntil(aviso);
				else void aviso.catch(() => {});
				return responder(200, { ok: true, codigo });
			} catch (e) {
				if (!esUnique(e) && !esUniqueId(e)) throw e;
				// ¿Se coló otro envío con el mismo id justo ahora? Entonces es un repetido.
				const ya = await db.prepare('SELECT codigo FROM leads WHERE id = ?').bind(envio.id).first<{ codigo: string }>();
				if (ya) return responder(200, { ok: true, codigo: ya.codigo, repetido: true });
				if (esUniqueId(e)) throw e;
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
