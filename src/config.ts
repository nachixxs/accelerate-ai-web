// El único objetivo de la página (SPECS §1 y §5): abrir WhatsApp con el mensaje ya escrito.
const WHATSAPP_NUMERO = '5492617222711';
export const WHATSAPP_NUMERO_VISIBLE = '+54 9 261 722-2711';
export const WHATSAPP_MENSAJE = 'Hola, vi la web y quiero la auditoría gratis.';

// Cada botón puede abrir WhatsApp con su propio mensaje, según la sección donde está: así la
// charla arranca por el tema que le interesó a quien escribe.
export const whatsappUrl = (mensaje = WHATSAPP_MENSAJE) =>
	`https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensaje)}`;

export const WHATSAPP_URL = whatsappUrl();

// Las redes de la agencia, sin cuentas personales: las usan el pie y el JSON-LD de la portada.
export const INSTAGRAM_URL = 'https://www.instagram.com/accelerate.ar/';
export const LINKEDIN_URL = 'https://www.linkedin.com/company/accelerate.ar/';
