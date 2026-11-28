// Recorrido guiado: se muestra la primera vez que cada cuenta entra en este navegador
// y se puede repetir desde el botón de ayuda.

import { storage } from './util'

const key = (login: string) => `repos:tour:${login.toLowerCase()}`

export function tourSeen(login: string): boolean {
  return storage.get(key(login)) === '1'
}

export function markTourSeen(login: string) {
  storage.set(key(login), '1', true)
}

/** Hasta cuándo se ve el splash de inicio (lo fija main.tsx); el recorrido espera a que se vaya. */
export const splash = { until: 0 }

export interface TourStep {
  /** Qué resaltar. Sin target, el globito va al centro. Si el elemento no está, el paso se saltea. */
  target?: string
  title: string
  text: string
}

export const TOUR_STEPS: TourStep[] = [
  {
    title: '¡Bienvenido a MiRepo!',
    text: 'En un minuto te muestro dónde está cada cosa. Podés saltear el recorrido cuando quieras y volver a verlo desde el botón de ayuda.',
  },
  {
    target: '.view-bar .tabs',
    title: 'Cuatro vistas',
    text: 'Repos es tu lista. Resumen junta los números y los repos olvidados. Pendientes trae tus PRs e issues, y en «Te esperan» lo que necesita tu respuesta. Seguridad muestra las alertas de Dependabot.',
  },
  {
    target: '.account-select',
    title: 'Cuentas y organizaciones',
    text: 'Elegí qué mirar: tu cuenta personal, una organización o todas juntas.',
  },
  {
    target: '.filters .search',
    title: 'Buscá y filtrá',
    text: 'Escribí un nombre o una etiqueta. Debajo tenés filtros por estado, visibilidad, lenguaje y más. En la compu, la tecla / te trae acá y las flechas te mueven por las tarjetas.',
  },
  {
    target: '.repo-card .repo-row',
    title: 'Cada repo, una tarjeta',
    text: 'Tocala para abrir el detalle: estadísticas, README, commits, PRs, ramas, sitio de Pages y edición.',
  },
  {
    target: '.repo-card .fav-btn',
    title: 'Favoritos',
    text: 'La chinche fija el repo arriba de todo, para tener a mano los que más usás.',
  },
  {
    target: '.repo-card .card-check',
    title: 'Acciones en lote',
    text: 'Marcá varios repos y abajo aparece una barra para archivarlos, cambiarles la visibilidad o sumar y quitar etiquetas, todos de una vez.',
  },
  {
    target: '.news-btn',
    title: 'Novedades',
    text: 'La campanita avisa qué pasó desde tu última visita: PRs e issues nuevos, alertas de seguridad y CI que falló.',
  },
  {
    target: '.new-repo-btn',
    title: 'Nuevo repo',
    text: 'Creá un repo sin salir de la app, con README, licencia, .gitignore o desde una plantilla.',
  },
  {
    target: '.help-btn',
    title: '¿Querés repasarlo?',
    text: 'Este botón repite el recorrido cuando quieras. ¡Listo, a ordenar tus proyectos!',
  },
]

/** Los pasos que se pueden mostrar ahora (los que no tienen dónde apuntar se saltean). */
export function availableSteps(steps: TourStep[] = TOUR_STEPS, root: ParentNode = document): TourStep[] {
  return steps.filter((s) => !s.target || root.querySelector(s.target))
}
