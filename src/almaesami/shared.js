export const EXAM_LIST_PATTERN = /attivitaFormativaPiano-list\.htm/;
export const EXAM_LIST_URL =
  'https://almaesami.unibo.it/almaesami/studenti/attivitaFormativaPiano-list.htm';
export const WELCOME_URL = 'https://almaesami.unibo.it/almaesami/welcome.htm';

export const FULL_MARKERS = [
  'iscrizione fallita',
  "non ci sono piu' posti disponibili",
  'non ci sono più posti disponibili',
];

export const BOOKED_MARKERS = [
  'you are now registered for the appeal',
  'posizione in lista',
  'sei ora iscritto',
  'iscritto all',
];

export function toItalianDate(isoDate) {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

export function normalizeText(value) {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function parseBookingResult(bodyText) {
  const normalized = normalizeText(bodyText);

  if (FULL_MARKERS.some((marker) => normalized.includes(marker))) {
    return {
      status: 'full',
      available: false,
      booked: false,
      details: 'No free slots (lista piena)',
    };
  }

  if (BOOKED_MARKERS.some((marker) => normalized.includes(marker))) {
    return {
      status: 'booked',
      available: true,
      booked: true,
      details: 'Successfully registered for the exam',
    };
  }

  return {
    status: 'unknown',
    available: false,
    booked: false,
    details: 'Unexpected page after Prenota — check logs',
  };
}
