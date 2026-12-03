-- Migration number: 0001 	 2026-12-03
-- Leads de la auditoría gratis (Cloudflare D1). Pensada para pasar tal cual al CRM (FastAPI + Postgres):
-- mismas columnas que la tabla `leads` propuesta en ANALISIS-IDEA-2-AUDITORIA §7.2.
-- Se aplica con `wrangler d1 migrations apply accelerate-leads` (ver notas\accelerate-ai-web\auditoria\RUNBOOK-LEADS.md).

CREATE TABLE leads (
	id                 TEXT PRIMARY KEY NOT NULL,                 -- UUID que genera el navegador: idempotencia (un reintento no duplica)
	codigo             TEXT NOT NULL UNIQUE,                      -- 5 caracteres; va en el WhatsApp precargado
	creado             TEXT NOT NULL,                             -- ISO 8601 en UTC
	origen             TEXT,                                      -- utm_source o referrer corto (hasta 60)
	rubro              TEXT NOT NULL,
	rama               TEXT NOT NULL,                             -- vete, inmo, comercio, gastro, general
	respuestas_json    TEXT NOT NULL,                             -- las respuestas de la secuencia, con sus valores estables
	version_calculo    TEXT NOT NULL,                             -- VERSION_CALCULO con la que se calcularon las horas
	horas_min          REAL NOT NULL,                             -- horas estimadas por semana (las calcula el servidor)
	horas_max          REAL NOT NULL,
	estrellas          INTEGER NOT NULL,                          -- 1 a 5: ordena a quién se escribe primero (las calcula el servidor)
	negocio            TEXT NOT NULL,
	nombre             TEXT NOT NULL,
	whatsapp_e164      TEXT NOT NULL,                             -- sin '+', ej. 5492617222711
	novedades          INTEGER NOT NULL DEFAULT 0,                -- 1 = aceptó que le escribamos con novedades (opt-in aparte)
	privacidad_version TEXT NOT NULL,                             -- versión del aviso que vio al enviar
	sospechoso         INTEGER NOT NULL DEFAULT 0,                -- 1 = lo mandó en menos de 8 s: se guarda marcado, no se descarta
	ip_hash            TEXT,                                      -- SHA-256 de IP + fecha, 16 hex: sirve para limitar, nunca la IP cruda
	estado             TEXT NOT NULL DEFAULT 'nuevo',             -- nuevo, contactado, diagnostico_agendado, ganado, perdido, no_interesa, baja
	notas              TEXT,
	baja_solicitada    INTEGER NOT NULL DEFAULT 0,
	eliminado_en       TEXT,
	CHECK (novedades IN (0, 1)),
	CHECK (sospechoso IN (0, 1)),
	CHECK (baja_solicitada IN (0, 1)),
	CHECK (estrellas BETWEEN 1 AND 5)
);

CREATE INDEX idx_leads_creado ON leads (creado);
CREATE INDEX idx_leads_ip_hash ON leads (ip_hash);
