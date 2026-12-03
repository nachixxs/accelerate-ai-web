// Manda el lead a POST /api/auditoria. Hasta 3 intentos (2 reintentos), solo ante red caída, tiempo
// agotado (8 s) o un 5xx; el id del navegador hace que un reintento no duplique el lead. Un 503 con
// 'sin-almacen' (el endpoint anda pero no tiene base), un 429 o un 400 no se reintentan.
// Devuelve 'ok' solo si el servidor confirmó (400, 413, 415, 429, 500 o 503 son 'error' y la página lo
// dice), con el código que guardó el servidor: si el del navegador chocaba con otro, el servidor da uno nuevo.
import type { EnvioLead, RespuestaEnvio } from '../lib/auditoria/tipos';

const TIEMPO_MAXIMO = 8000;
const INTENTOS = 3;

const esperar = (ms: number) => new Promise((listo) => setTimeout(listo, ms));

export async function enviarLead(envio: EnvioLead): Promise<{ estado: 'ok' | 'error'; codigo: string }> {
	const error = { estado: 'error' as const, codigo: envio.codigo };
	for (let intento = 0; intento < INTENTOS; intento++) {
		if (intento) await esperar(1000 * intento);
		const control = new AbortController();
		const reloj = setTimeout(() => control.abort(), TIEMPO_MAXIMO);
		try {
			const respuesta = await fetch('/api/auditoria', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(envio),
				signal: control.signal,
				keepalive: true, // si se cierra la pestaña durante «Guardando…», el envío sigue (el cuerpo mide menos de 16 KB)
			});
			const datos = (await respuesta.json().catch(() => null)) as RespuestaEnvio | null;
			if (respuesta.ok && datos?.ok) return { estado: 'ok', codigo: datos.codigo || envio.codigo };
			const sinAlmacen = datos?.ok === false && datos.error === 'sin-almacen';
			if (respuesta.status < 500 || sinAlmacen) return error;
		} catch {
			// Red caída o tiempo agotado: se reintenta.
		} finally {
			clearTimeout(reloj);
		}
	}
	return error;
}
