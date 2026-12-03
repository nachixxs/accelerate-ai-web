// Mensaje de WhatsApp precargado con el código del lead: así Colo ubica la auditoría en el CRM al recibirlo.
import { whatsappUrl } from '../../config';
import { textoHoras } from './calculo';
import type { Contacto, Informe } from './tipos';

/** "Hola, soy Ana de Peluquería Sol. Hice la auditoría gratis (código K7M2Q): me dio 6 a 10 horas por semana. Quiero el diagnóstico." */
export function mensajeWhatsApp(contacto: Pick<Contacto, 'nombre' | 'negocio'>, codigo: string, informe: Pick<Informe, 'total'>): string {
	const nombre = contacto.nombre.trim();
	const negocio = contacto.negocio.trim();
	const quien = nombre && negocio ? `soy ${nombre} de ${negocio}` : nombre ? `soy ${nombre}` : negocio ? `escribo de ${negocio}` : 'escribo por la auditoría';
	const [min, max] = informe.total;
	const unaHora = min === 1 && max === 1;
	return `Hola, ${quien}. Hice la auditoría gratis (código ${codigo}): me dio ${textoHoras(informe.total)} ${unaHora ? 'hora' : 'horas'} por semana. Quiero el diagnóstico.`;
}

export function urlWhatsApp(mensaje: string): string {
	return whatsappUrl(mensaje);
}
