// El caso de Veterinaria Mendieta, en un solo lugar: lo leen la variante A (CasoVete.astro) y los tres prototipos de
// mecánica (caso/Mecanica*.astro). Todo es verdadero: sale de notas\veterinaria\CASO-DE-ESTUDIO-borrador.md y del
// SPECS de la vete. Nombres públicos por decisión de Nacho (01/12); sin DNI, teléfono, domicilio ni zona; la etapa,
// sin fechas; sin precios, cifras inventadas ni citas. Las capturas son del sistema con datos de prueba (notas\
// veterinaria\capturas-s4\375-final, 750x1624) y los nombres de los dueños, que son ficticios, van tapados (criterio
// de 1b19c2f; las arma capturas/tmp/caso/hacer-capturas.mjs). Copy BORRADOR para Colo y Nacho.
import type { ImageMetadata } from 'astro';
import hoy from '../../assets/caso-vete/hoy.png';
import aviso from '../../assets/caso-vete/aviso.png';
import consulta from '../../assets/caso-vete/consulta.png';
import ficha from '../../assets/caso-vete/ficha.png';
import turnoOscuro from '../../assets/caso-vete/turno-oscuro.png';

export interface Captura {
	img: ImageMetadata;
	alt: string;
}

export interface Momento extends Captura {
	id: string;
	titulo: string;
	texto: string;
}

export const cabeza = {
	titulo: 'Veterinaria Mendieta deja el papel',
	estado: 'En uso',
	bajada: 'Un sistema a medida para Veterinaria Mendieta, donde Lucio Mansilla atiende solo: consulta, vacuna y contesta el WhatsApp con el celular en la mano.',
};

export const problema = {
	texto: 'Todo se anotaba en papel. Cuando caía gente de apuro, la consulta se atendía y quedaba sin ficha. Las vacunas dependían de la memoria, y los avisos a los dueños salían cuando se podía.',
	condicion: 'La condición fue una sola: cargar tenía que ser más rápido que el papel.',
};

// Cuatro momentos del día, cada uno con su captura. Lo demás que hace el sistema va en `ademas`.
export const momentos: Momento[] = [
	{
		id: 'hoy',
		titulo: 'Al abrir, «Hoy»',
		texto: 'Lo primero que ve: los turnos del día y las vacunas, desparasitaciones y controles que vencen o ya vencieron. Lo vencido, en rojo.',
		img: hoy,
		alt: 'Pantalla «Hoy» del sistema: cuatro turnos del día con su hora y el botón «Atender», y debajo la lista de vencidos, con la fecha en rojo y los botones «Llamar» y «WhatsApp». Los nombres de los dueños están tapados.',
	},
	{
		id: 'aviso',
		titulo: 'Un aviso por dueño',
		texto: 'Con un toque se abre WhatsApp con el mensaje ya escrito y firmado: uno solo por dueño, con todo lo pendiente. No sale nada solo; él decide cuándo.',
		img: aviso,
		alt: 'Hoja de aviso de un dueño con dos animales, Nala y Pelusa, cada uno con su desparasitación vencida en rojo, y las acciones «Llamar», «Ya le avisé», «Cambiar fecha», «Reiniciar» y «Ver ficha». El nombre del dueño está tapado.',
	},
	{
		id: 'consulta',
		titulo: 'La consulta y la vacuna, juntas',
		texto: 'Solo el motivo es obligatorio. La vacuna se marca en la misma consulta, y si se corta la señal queda un borrador en el teléfono.',
		img: consulta,
		alt: 'Final del formulario de consulta: hallazgos, diagnóstico y tratamiento como campos opcionales, y la pregunta «¿Le diste alguna vacuna o desparasitación?» con una desparasitación marcada.',
	},
	{
		id: 'ficha',
		titulo: 'Cada animal, con su historia',
		texto: 'La ficha junta su historia, las vacunas y las desparasitaciones. Al registrar una dosis, el sistema propone la fecha de la próxima.',
		img: ficha,
		alt: 'Ficha de una gata: la lista de vacunas y seguimientos, con una desparasitación vencida en rojo, dos con la próxima fecha en verde y dos completos, cada una con su botón «Registrar dosis». El nombre del dueño está tapado.',
	},
];

export const ademas = [
	{ icono: 'calendar-dots-duotone', titulo: 'Turnos', texto: 'Una agenda simple de la semana y «Nuevo turno».' },
	{ icono: 'magnifying-glass-duotone', titulo: 'Búsqueda', texto: 'Por animal, dueño o teléfono, aunque se escriba sin tildes o con un error.' },
	{ icono: 'device-mobile-duotone', titulo: 'Como una app', texto: 'Se instala en el celular desde el navegador, sin tienda de apps. En claro y en oscuro.' },
];

export const oscuro: Captura = {
	img: turnoOscuro,
	alt: 'Pantalla «Nuevo turno» en modo oscuro: cuándo (hoy, mañana o elegir día), la hora, quién (nombre y teléfono, celular o fijo) y el motivo opcional, con el botón «Guardar turno».',
};

export const proceso = [
	{ titulo: 'Una charla primero', texto: 'Con Lucio, para ver cómo trabajaba.' },
	{ titulo: 'Un plan por etapas', texto: 'Lo imprescindible primero: entrar seguro, fichas, consulta y vacunas. Los turnos, al final.' },
	{ titulo: 'Las pantallas, antes', texto: 'Se las mostramos antes de construirlas.' },
	{ titulo: 'El celular y sus palabras', texto: 'Diseñado primero para el celular, con su forma de hablar: «Nueva consulta», no «Crear registro».' },
];

// Es un plazo, no una fecha (la etapa va sin fechas por decisión de Nacho).
export const plazo = { cifra: 'Unas dos semanas', texto: 'de la primera charla a producción.' };

export const noSeVe = [
	{ icono: 'lock-key-duotone', texto: 'Entra con contraseña y verificación en dos pasos.' },
	{ icono: 'globe-hemisphere-east-duotone', texto: 'Los datos están en servidores de la Unión Europea.' },
	{ icono: 'database-duotone', texto: 'Copia de seguridad diaria y cifrada, con restauración de prueba.' },
	{ icono: 'clock-counter-clockwise-duotone', texto: 'Nada se borra de verdad: queda registro de cada cambio.' },
	{ icono: 'shield-check-duotone', texto: 'Política de privacidad y un circuito para los pedidos de acceso, rectificación y supresión de los dueños (derechos ARCO).' },
];

export const etapa = {
	frase: 'La veterinaria ya lo usa todos los días para turnos, fichas y recordatorios.', // frase de Nacho: no cambiarla
	extra: 'Lo que pida con el uso, lo ajustamos.',
};

// Default pendiente del OK de Nacho: para quitar el botón de las tres variantes, `cta = null`.
export const cta: { texto: string; mensaje: string } | null = {
	texto: 'Quiero un sistema así para mi negocio',
	mensaje: 'Hola, vi el sistema de la veterinaria en la web y quiero uno así para mi negocio.',
};

export const notaCapturas = 'Capturas del sistema con datos de prueba. Los nombres de los dueños, tapados.';

// --- Prototipos de mecánica (03/12, Nacho: «A muy mejorada», «menos texto») ---------------------------------------
// Una frase corta por momento. Los lee MecanicaDia, MecanicaCompu y MecanicaCamara. Copy BORRADOR para Colo y Nacho.
export const corto = {
	bajada: 'Lucio Mansilla atiende solo, con el celular en la mano. Le armamos un sistema para eso.',
	plazo: 'Unas dos semanas de la primera charla a producción.',
	noSeVe: [
		{ icono: 'lock-key-duotone', texto: 'Entrada en dos pasos' },
		{ icono: 'globe-hemisphere-east-duotone', texto: 'Datos en la Unión Europea' },
		{ icono: 'database-duotone', texto: 'Copia diaria y cifrada' },
		{ icono: 'clock-counter-clockwise-duotone', texto: 'Nada se borra' },
		{ icono: 'shield-check-duotone', texto: 'Derechos ARCO de los dueños' },
	],
};

// Un día en la vete: la hora del reloj y la de la barra de estado del teléfono son la misma. 10:15 sale de la captura
// («en 15 min» para el turno de las 10:30). `sol` es la posición en la barra del día (de 8 a 22 h).
export const dia = [
	{ hora: '10:15', sol: (10.25 - 8) / 14, frase: 'Abre «Hoy»: los turnos y lo que venció.' },
	{ hora: '10:32', sol: (10.53 - 8) / 14, frase: 'Atiende. La vacuna se marca en la misma consulta.' },
	{ hora: '10:41', sol: (10.68 - 8) / 14, frase: 'La ficha propone la próxima dosis.' },
	{ hora: '19:20', sol: (19.33 - 8) / 14, frase: 'Al cerrar, un aviso por dueño, ya escrito.' },
	{ hora: '21:05', sol: (21.08 - 8) / 14, frase: 'De noche y en oscuro, el turno de mañana.' },
];

export const compu = [
	'Anda en el celular y en cualquier compu.',
	'En el consultorio, con una mano.',
	'Lo que carga en uno aparece en el otro.',
	'Lo vencido, en rojo y a la vista.',
	'Busca por animal o dueño, aunque escriba mal.',
	'Un solo sistema, sin papeles.',
];

export const camara = [
	{ palabra: 'Hoy.', frase: 'Lo primero que ve al abrir.' },
	{ palabra: 'Vencidos.', frase: 'En rojo, para no olvidarse.' },
	{ palabra: 'Un aviso.', frase: 'Uno por dueño, ya escrito.' },
	{ palabra: 'La ficha.', frase: 'Propone la próxima dosis.' },
	{ palabra: 'Sin papel.', frase: 'Todo el día, en el celular.' },
];
