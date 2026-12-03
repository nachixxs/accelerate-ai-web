// El proyecto no usa @types/node: solo se declara lo mínimo de `node:sqlite` que necesita el D1 falso de los tests.
declare module 'node:sqlite' {
	export class StatementSync {
		get(...parametros: (string | number | null)[]): Record<string, unknown> | undefined;
		all(...parametros: (string | number | null)[]): Record<string, unknown>[];
		run(...parametros: (string | number | null)[]): unknown;
	}
	export class DatabaseSync {
		constructor(ruta: string);
		exec(sql: string): void;
		prepare(sql: string): StatementSync;
		close(): void;
	}
}
