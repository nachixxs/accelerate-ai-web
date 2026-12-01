// La única fuente del dominio. Es .mjs (y no .ts) porque astro.config.mjs lo importa y Node no
// carga TypeScript sin un cargador. Para cambiar de dominio se cambia solo DOMINIO.
// Solo el apex final: nunca un *.pages.dev ni www (canonical, Open Graph y sitemap salen de acá).
export const DOMINIO = 'accelerate.com.ar';

// Apex con https y sin barra final: de acá salen canonical, Open Graph, robots.txt y sitemap.xml.
export const SITIO = `https://${DOMINIO}`;
// El mail de contacto es un Gmail común (no sale del dominio) y lo pasa Colo. Mientras sea null,
// /legal muestra el marcador [MAIL], el build avisa y la página no se publica (SPECS §4).
export const MAIL = null;
