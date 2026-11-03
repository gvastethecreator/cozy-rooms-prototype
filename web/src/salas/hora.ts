// Hora local de quien mira, sin Three: la usan las salas (luz) y el sonido ambiente.
const HORA_PEDIDA = (() => {
  const q = new URLSearchParams(location.search).get('hora');
  if (!q) return null;
  const [h, m = '0'] = q.split(':');
  const v = Number(h) + Number(m) / 60;
  return Number.isFinite(v) ? ((v % 24) + 24) % 24 : null;
})();

/** Hora local en horas decimales, o `?hora=HH[:MM]` para probar. */
export function horaLocal() {
  if (HORA_PEDIDA !== null) return HORA_PEDIDA;
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

/** Entre el amanecer (6:30) y el anochecer (19:00). */
export const esDeDia = (h = horaLocal()) => h >= 6.5 && h < 19;
