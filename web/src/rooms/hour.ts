// The viewer's local time, without Three: used by the rooms (light) and the ambient sound.
const REQUESTED_HOUR = (() => {
  const q = new URLSearchParams(location.search).get('hour');
  if (!q) return null;
  const [h, m = '0'] = q.split(':');
  const v = Number(h) + Number(m) / 60;
  return Number.isFinite(v) ? ((v % 24) + 24) % 24 : null;
})();

/** Local time in decimal hours, or `?hour=HH[:MM]` for testing. */
export function localHour() {
  if (REQUESTED_HOUR !== null) return REQUESTED_HOUR;
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

/** Between sunrise (6:30) and nightfall (19:00). */
export const isDaytime = (h = localHour()) => h >= 6.5 && h < 19;
