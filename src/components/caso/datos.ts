// El caso de Veterinaria Mendieta, en un solo lugar: lo leen secciones/CasoVete.astro y las piezas de caso/. Todo es verdadero: sale de notas\veterinaria\CASO-DE-ESTUDIO-borrador.md y del
// SPECS de la vete. Nombres públicos por decisión de Nacho (01/12); sin DNI, teléfono, domicilio ni zona; la etapa,
// sin fechas; sin precios, cifras inventadas ni citas. Las capturas son del sistema con datos de prueba (notas\
// veterinaria\capturas-s4\375-final, 750x1624) y los nombres de los dueños, que son ficticios, van tapados (criterio
// de 1b19c2f; las arman capturas/tmp/caso/hacer-capturas*.mjs). Copy BORRADOR para Colo y Nacho.
import type { ImageMetadata } from 'astro';
import hoy from '../../assets/caso-vete/hoy.png';
import consulta from '../../assets/caso-vete/consulta.png';
import dosis from '../../assets/caso-vete/dosis.png';
import agenda from '../../assets/caso-vete/agenda.png';
import avisoOscuro from '../../assets/caso-vete/aviso-oscuro.png';
import buscarOscuro from '../../assets/caso-vete/buscar-oscuro.png';
import fichaNoche from '../../assets/caso-vete/ficha-noche.png';
import barraNoche from '../../assets/caso-vete/barra-noche.png';

export interface Captura {
	img: ImageMetadata;
	alt: string;
	/** El color del borde de abajo de la captura cuando es una hoja: en el teléfono sigue hasta el borde, debajo del área segura. */
	abajo?: string;
}

export const cabeza = {
	titulo: 'Veterinaria Mendieta deja el papel',
	estado: 'En uso',
	bajada: 'Un sistema a medida para Veterinaria Mendieta, donde Lucio Mansilla atiende solo: consulta, vacuna y contesta el WhatsApp con el celular en la mano.',
};

// Lo que no entra en el día va en el remate: cómo se instala y lo que no se ve.
export const corto = {
	bajada: 'Lucio Mansilla atiende solo, con el celular en la mano. Le armamos un sistema para eso.',
	plazo: 'Unas dos semanas de la primera charla a producción.',
	noSeVe: [
		{ icono: 'device-mobile-duotone', texto: 'Se instala como una app' },
		{ icono: 'lock-key-duotone', texto: 'Entrada en dos pasos' },
		{ icono: 'globe-hemisphere-east-duotone', texto: 'Datos en la Unión Europea' },
		{ icono: 'database-duotone', texto: 'Copia diaria y cifrada' },
		{ icono: 'clock-counter-clockwise-duotone', texto: 'Nada se borra' },
		{ icono: 'shield-check-duotone', texto: 'Derechos ARCO de los dueños' },
	],
};

export const etapa = {
	frase: 'La veterinaria ya lo usa todos los días para turnos, fichas y recordatorios.', // frase de Nacho: no cambiarla
	extra: 'Lo que pida con el uso, lo ajustamos.',
};

// Default pendiente del OK de Nacho: para quitar el botón de las tres variantes, `cta = null`.
export const cta: { texto: string; mensaje: string } | null = {
	texto: 'Quiero un sistema así para mi negocio',
	mensaje: 'Hola, vi el sistema de la veterinaria en la web y quiero uno así para mi negocio.',
};

// Un día en la vete (Nacho, 03/12 18:50): la mini historia de Lucio de la mañana a la noche; entre todos los momentos
// muestran las funciones reales del sistema (notas\accelerate-ai-web\FUNCIONES-VETE-2026-12-03.md: nada que no haga).
// La hora del reloj y la de la barra de estado del teléfono son la misma. `sol`: posición en la barra del día (8 a 24 h).
// `noche`: cuánto se oscurece el escenario (0 a 1); desde 0,5 el texto pasa a claro y la app, a oscuro.
const sol = (h: number, m: number) => (h + m / 60 - 8) / 16;
export const dia = [
	{ hora: '08:30', sol: sol(8, 30), noche: 0, funcion: 'Hoy', icono: 'house-duotone', frase: 'Abre «Hoy»: los turnos del día y lo que venció, en rojo.' },
	{ hora: '09:15', sol: sol(9, 15), noche: 0, funcion: 'Vacunas', icono: 'syringe-duotone', frase: 'Desparasita a Nala. Registra la dosis y ya queda la próxima.' },
	{ hora: '11:30', sol: sol(11, 30), noche: 0, funcion: 'Turnos', icono: 'calendar-check-duotone', frase: 'Cae una consulta sin ficha. «Atender» y la ficha se arma ahí.' },
	{ hora: '11:40', sol: sol(11, 40), noche: 0, funcion: 'Consulta', icono: 'stethoscope-duotone', frase: 'Solo el motivo es obligatorio, y la vacuna va en la misma consulta.' },
	{ hora: '16:10', sol: sol(16, 10), noche: 0.12, funcion: 'Agenda', icono: 'calendar-dots-duotone', frase: 'Le piden turno para el jueves: «Nuevo turno», y a la agenda.' },
	{ hora: '19:40', sol: sol(19, 40), noche: 0.72, funcion: 'Avisos', icono: 'chat-circle-text-duotone', frase: 'Antes de cerrar, un aviso por dueño, con todo lo pendiente.' },
	{ hora: '22:40', sol: sol(22, 40), noche: 1, funcion: 'Búsqueda', icono: 'magnifying-glass-duotone', frase: 'Una urgencia. Busca por el dueño y la encuentra al toque.' },
	{ hora: '22:42', sol: sol(22, 42), noche: 1, funcion: 'Historia clínica', icono: 'clipboard-text-duotone', frase: 'Toda la historia de Nala a mano. Y «Llamar», ahí mismo.' },
];

// Las capturas de «Un día en la vete». La ficha de noche es la página entera (750x2778):
// se desplaza adentro del teléfono, con la barra de abajo aparte y fija.
export const pantallasDia = {
	hoy: {
		img: hoy,
		alt: 'Pantalla «Hoy» del sistema: cuatro turnos del día con su hora y el botón «Atender», y debajo la lista de vencidos, con la fecha en rojo y los botones «Llamar» y «WhatsApp». Los nombres de los dueños están tapados.',
	},
	consulta: {
		img: consulta,
		alt: 'Final del formulario de consulta: hallazgos, diagnóstico y tratamiento como campos opcionales, y la pregunta «¿Le diste alguna vacuna o desparasitación?» con una desparasitación marcada.',
	},
	dosis: {
		img: dosis,
		abajo: '#ffffff',
		alt: 'Hoja «Registrar dosis · Nala» de una desparasitación: la fecha (hoy, ayer o elegir día) con el calendario, producto y lote opcionales, «Próxima dosis» y el botón «Registrar dosis».',
	},
	agenda: {
		img: agenda,
		alt: 'Agenda de la semana: los cuatro turnos de hoy con su hora y su motivo, uno atendido y otro que no vino, y el botón «Nuevo turno». Los nombres de los dueños están tapados.',
	},
	avisoOscuro: {
		img: avisoOscuro,
		abajo: '#1c1c1f',
		alt: 'En modo oscuro, la hoja de aviso de un dueño con dos animales, Nala y Pelusa, cada uno con su desparasitación vencida en rojo, y las acciones «Llamar», «Ya le avisé», «Cambiar fecha», «Reiniciar» y «Ver ficha». El nombre del dueño está tapado.',
	},
	buscarOscuro: {
		img: buscarOscuro,
		alt: 'En modo oscuro, la búsqueda de un apellido con cinco resultados, cada animal con su especie. Los nombres de los dueños están tapados.',
	},
	fichaNoche: {
		img: fichaNoche,
		alt: 'En modo oscuro, la ficha de Nala: vacunas y seguimientos, el dueño con el botón «Llamar» y las consultas anteriores con su fecha, temperatura, peso, hallazgos y tratamiento. El nombre del dueño está tapado.',
	},
} satisfies Record<string, Captura>;
export const barraNocheImg = barraNoche;
