// Tipos mínimos de `cloudflare:email` (para no sumar @cloudflare/workers-types).
declare module 'cloudflare:email' {
	export class EmailMessage {
		constructor(from: string, to: string, raw: string | ReadableStream);
		readonly from: string;
		readonly to: string;
	}
}
