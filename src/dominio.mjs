// La única fuente del dominio. Es .mjs (y no .ts) porque astro.config.mjs lo importa y Node no
// carga TypeScript sin un cargador. Para cambiar de dominio se cambia solo DOMINIO.
// Solo el apex final: nunca un *.pages.dev ni www (canonical, Open Graph y sitemap salen de acá).
export const DOMINIO = 'accelerate.com.ar';

// Apex con https y sin barra final: de acá salen canonical, Open Graph, robots.txt y sitemap.xml.
export const SITIO = `https://${DOMINIO}`;
// El mail de contacto: el Gmail de la agencia hasta que ande hola@ con Email Routing (Nacho, 01/12). Si vuelve a null,
// /legal muestra el marcador [MAIL], el build avisa y la página no se publica (SPECS §4).
export const MAIL = 'Accelerate.ai.arg@gmail.com';
