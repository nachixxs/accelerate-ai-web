// Contrato de la auditoría gratis (03/12/2026). Lo fijó el orquestador antes de repartir el trabajo:
// la página (`src/pages/auditoria.astro`, `src/components/auditoria/`), el núcleo (este directorio) y
// el endpoint (`functions/api/auditoria.ts`) se hablan solo con estos tipos. Se puede ampliar; no romper.
//
// Archivos del núcleo y lo que exporta cada uno:
// - preguntas.ts: PREGUNTAS (Record<string, Pregunta>), RUBROS, ramaDe(rubro), secuencia(r): Pregunta[]
//   (el total no salta: antes de elegir rubro devuelve el largo de la rama más común), completas(r): boolean.
// - calculo.ts:   VERSION_CALCULO, calcular(r): Informe. Tira ErrorAuditoria si faltan respuestas.
// - estrellas.ts: estrellas(r): Estrellas. Corre igual en el navegador y en el servidor; el servidor manda.
// - lead.ts:      nuevoCodigo(): string, CODIGO_RE, nuevoId(): string, normalizarWhatsApp(s): string | null
//                 (E.164 sin '+', ej. '5492617222711'), validarEnvio(x: unknown): ResultadoValidacion.
// - whatsapp.ts:  mensajeWhatsApp(contacto, codigo, informe): string y urlWhatsApp(mensaje): string
//                 (usa whatsappUrl de src/config.ts).
// - privacidad.ts (dueño: copy y legal): PRIVACIDAD_VERSION, la versión del aviso que se guarda con cada lead.

export type Rubro = 'veterinaria' | 'inmobiliaria' | 'comercio' | 'distribuidora' | 'gastronomia' | 'turnos' | 'otro';
export type Rama = 'vete' | 'inmo' | 'comercio' | 'gastro' | 'general';
export type Estrellas = 1 | 2 | 3 | 4 | 5;

export interface Opcion {
	valor: string; // lo que se guarda en Respuestas (estable, sin tildes: 'papel', 'excel', 'sistema')
	texto: string; // lo que ve la persona
}

export interface Pregunta {
	id: string; // clave en Respuestas ('rubro', 'personas', 'v_turnos', 'pesa'...)
	titulo: string; // la pregunta, en voseo
	ayuda?: string; // línea opcional debajo ("Podés marcar varias.")
	tipo: 'una' | 'varias' | 'texto';
	opciones?: Opcion[]; // en 'una' y 'varias'
	opcional?: boolean; // una 'texto' opcional se puede saltear
	maximo?: number; // largo máximo de una 'texto'
}

/** Respuestas por id de pregunta: el `valor` de la opción, varios en 'varias', o el texto libre. */
export type Respuestas = Record<string, string | string[]>;

/** Una fila de "de dónde salen las horas". */
export interface Fila {
	tarea: string; // "Contestar mensajes de WhatsApp"
	cuenta: string; // "10 a 30 por día, 2 min cada uno, 6 días"
	horas: [number, number]; // por semana, ya redondeadas a la media hora
	dijo?: string; // lo que contestó la persona, con el texto de la opción ("Cuaderno o agenda de papel")
}

/** Un cambio sugerido. El título dice lo que el sistema muestra o registra, nunca que algo "se hace solo". */
export interface Cambio {
	titulo: string;
	hoy: string;
	conSistema: string;
	horas: [number, number]; // horas estimadas de esa tarea hoy (no un ahorro prometido); [0, 0] = no se mide en horas
	nota?: string; // la línea de abajo de la tarjeta: "Horas estimadas que hoy se te van en esta tarea: ..." o "No lo medimos en horas..."
}

export interface Informe {
	rubro: Rubro;
	rama: Rama;
	filas: Fila[];
	total: [number, number]; // horas estimadas por semana que hoy se van en estas tareas
	cambios: Cambio[]; // hasta 3, el de más horas primero; vacío si no hace falta cambiar nada
	sinCambiar: string[]; // lo que ya está bien ("La caja ya la cerrás con un sistema.")
	pesa?: string; // lo que escribió en la pregunta abierta
	version: string; // VERSION_CALCULO
}

export interface Contacto {
	nombre: string;
	negocio: string;
	whatsapp: string; // como lo escribió; el núcleo lo normaliza
	novedades: boolean; // permiso aparte para escribirle con novedades (opt-in, default false)
}

/** Lo que manda el navegador a POST /api/auditoria, como JSON. Las horas y las estrellas no viajan: las calcula el servidor. */
export interface EnvioLead {
	id: string; // UUID del navegador: idempotencia (un reintento no duplica)
	codigo: string; // código de lead (CODIGO_RE); el mismo va en el WhatsApp precargado
	respuestas: Respuestas;
	contacto: Contacto;
	privacidad: string; // PRIVACIDAD_VERSION del aviso que vio
	ms: number; // ms desde la primera pregunta hasta el envío (los muy rápidos se guardan marcados, no se descartan)
	web?: string; // honeypot: un humano lo deja vacío
	origen?: string; // utm_source o referrer corto, hasta 60 caracteres
}

export type ResultadoValidacion = { ok: true; envio: EnvioLead } | { ok: false; motivo: string };

/** Respuesta de POST /api/auditoria. 'sin-almacen' = el endpoint anda pero todavía no tiene base (el lead viaja igual por WhatsApp). */
export type RespuestaEnvio =
	| { ok: true; codigo: string; repetido?: boolean }
	| { ok: false; error: 'invalido' | 'limite' | 'sin-almacen' | 'interno' };

export class ErrorAuditoria extends Error {
	constructor(mensaje: string) {
		super(mensaje);
		this.name = 'ErrorAuditoria';
	}
}
