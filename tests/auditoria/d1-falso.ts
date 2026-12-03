// Un D1 falso sobre `node:sqlite` (Node 22.13+): aplica la migración de verdad y expone la parte de la API
// de D1 que usa el endpoint (prepare().bind().first()/run()/all()). Solo para los tests.
import { DatabaseSync } from 'node:sqlite';
import migracion from '../../migrations/0001_leads.sql?raw';
import type { D1Base, D1Sentencia } from '../../functions/api/auditoria';

export interface BaseFalsa extends D1Base {
	/** Para mirar la tabla desde el test. */
	filas(): Record<string, unknown>[];
	/** Una consulta suelta (SELECT) para los asserts. */
	consulta(sql: string, ...valores: unknown[]): Record<string, unknown>[];
	cerrar(): void;
}

export function baseFalsa(): BaseFalsa {
	const db = new DatabaseSync(':memory:');
	db.exec(migracion);

	const sentencia = (sql: string, valores: unknown[] = []): D1Sentencia => ({
		bind: (...v) => sentencia(sql, v),
		first: async <T>() => {
			const fila = db.prepare(sql).get(...(valores as never[]));
			return fila ? ({ ...fila } as T) : null;
		},
		run: async () => {
			const r = db.prepare(sql).run(...(valores as never[])) as { changes: number | bigint };
			return { success: true, meta: { changes: Number(r.changes) } };
		},
		all: async <T>() => ({ results: db.prepare(sql).all(...(valores as never[])).map((f) => ({ ...f }) as T) }),
	});

	return {
		prepare: (sql) => sentencia(sql),
		filas: () => db.prepare('SELECT * FROM leads ORDER BY creado').all().map((f) => ({ ...f })),
		consulta: (sql, ...valores) =>
			db
				.prepare(sql)
				.all(...(valores as never[]))
				.map((f) => ({ ...f })),
		cerrar: () => db.close(),
	};
}
