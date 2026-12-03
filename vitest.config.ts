import { defineConfig } from 'vitest/config';

// Tests unitarios del núcleo de la auditoría y del endpoint (corren en Node, sin navegador).
// Las pruebas de la página están en `scripts/capturas*.mjs` (Playwright): no se mezclan.
export default defineConfig({
	test: {
		include: ['tests/**/*.test.ts'],
		environment: 'node',
	},
});
