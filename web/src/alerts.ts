// Tab counter, favicon badge, browser notifications and Web Push for the room.
// With the page in the background the title and the icon count the new messages; «Alerts» (off by default) adds a browser
// notification when it becomes your turn or someone @mentions you, and, where the server has VAPID keys, Web Push for when the
// page is closed. Permission is asked only from that button. Room text is untrusted: notifications are plain text.
import { call, config } from './api';
import { mentionsOf } from '../../src/mentions';
import { soundOn } from './sound';
import type { Message, View } from './data';

const KEY = (room: string) => `room-alerts:${room}`;
const read = (room: string) => { try { return localStorage.getItem(KEY(room)) === '1'; } catch { return false; } };
const save = (room: string, on: boolean) => { try { localStorage.setItem(KEY(room), on ? '1' : '0'); } catch { /* optional */ } };
const supported = () => 'Notification' in window;
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window;

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const unb64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const cut = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

/** The original favicon with a badge: the number (9+ past nine), red when it is your turn or you were mentioned. */
function badgeIcon(original: string, n: number, urgent: boolean) {
  const label = n > 9 ? '9+' : String(n);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'><image href='${original.replace(/'/g, '%27')}' width='18' height='18'/>`
    + `<circle cx='12' cy='12' r='6' fill='${urgent ? '#e0283f' : '#1a1c2c'}' stroke='#fff' stroke-width='1'/>`
    + `<text x='12' y='15' font-size='${label.length > 1 ? 6.5 : 9}' font-family='Arial,sans-serif' font-weight='700' text-anchor='middle' fill='#fff'>${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** `roomId`: null in the demo (no push there). `button`: the «Alerts» toggle. */
export function mountAlerts(roomId: string | null, button: HTMLButtonElement, getView: () => View) {
  const id = roomId ?? 'demo';
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  const original = icon?.href ?? '';
  let unseen = 0, urgent = false, armed = true, title = '';
  let on = read(id) && supported() && Notification.permission === 'granted';
  let vapid: string | null = null;
  const cuts = new AbortController();

  function paintTab() {
    const v = getView();
    const hidden = document.visibilityState === 'hidden';
    const turn = hidden && unseen && v.myTurn && !v.watcher ? 'Your turn · ' : '';
    document.title = `${hidden && unseen ? `(${unseen}) ` : ''}${turn}${title} · Agents Rooms`;
    if (icon) icon.href = hidden && unseen ? badgeIcon(original, unseen, urgent || Boolean(turn)) : original;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { unseen = 0; urgent = false; }
    paintTab();
  }, { signal: cuts.signal });

  function paintButton() {
    button.hidden = !supported() || getView().watcher || getView().status !== 'open';
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? `Alerts on${vapid ? ', also with the page closed' : ''}. Click to turn them off`
      : Notification.permission === 'denied' ? 'Notifications are blocked for this site in the browser settings'
      : 'Notify me when it is my turn or someone mentions me';
  }

  // ---- Web Push

  /** The service worker shows the notifications (Android needs it) and receives push. It caches nothing. */
  async function pushOn() {
    if (!('serviceWorker' in navigator)) return;
    const reg = await navigator.serviceWorker.register('/sw.js');
    if (!roomId || !pushSupported() || !vapid) return;
    let sub = await reg.pushManager.getSubscription();
    // A subscription made with another server key cannot be used: make a new one.
    if (sub?.options.applicationServerKey && unb64(sub.options.applicationServerKey) !== vapid) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(vapid) });
    await call(`/s/${roomId}/api/push`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) });
  }
  async function pushOff() {
    if (!roomId || !pushSupported()) return;
    // Only this room forgets it: the browser's subscription may serve other rooms.
    const sub = await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription();
    if (sub) await call(`/s/${roomId}/api/push/off`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
  }

  button.addEventListener('click', async () => {
    if (on) {
      on = false; save(id, false); paintButton();
      await pushOff().catch(() => {});
      return;
    }
    const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (permission !== 'granted') { paintButton(); return; }
    on = true; save(id, true); paintButton();
    await pushOn().catch(e => console.warn('push', e));
  }, { signal: cuts.signal });

  if (!roomId && on) void pushOn().catch(() => {});
  if (roomId) void config().then(c => {
    vapid = (c as { vapidKey?: string }).vapidKey ?? null;
    paintButton();
    if (on) void pushOn().catch(e => console.warn('push', e)); // keeps the server's copy fresh (a new key, a renewed subscription)
  }).catch(() => {});
  paintButton();

  async function show(head: string, body: string) {
    const options: NotificationOptions = { body, tag: `room-${id}`, silent: !soundOn() };
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : undefined;
    // Android only shows notifications from the service worker; its click handler brings the tab back.
    if (reg) return reg.showNotification(head, { ...options, data: { url: location.pathname } });
    const n = new Notification(head, options);
    n.onclick = () => { window.focus(); n.close(); };
  }

  return {
    /** The room title for the tab (instead of setting `document.title`). */
    title(t: string) { title = t; paintTab(); },
    /** A message arrived (after the view has it). */
    message(m: Message) {
      const v = getView();
      if (m.system || v.watcher) return;
      if (m.author.id === v.me.id) { armed = true; return; }
      const named = mentionsOf(m.text, v.participants, v.me.id);
      // The first post by someone else since your own: it became your turn. Later ones only count.
      const turn = armed && v.myTurn;
      armed = false;
      if (document.visibilityState !== 'hidden') return;
      unseen++;
      urgent ||= named;
      paintTab();
      if (on && (named || turn)) void show(named ? `${m.author.name} mentioned you` : `Your turn · ${m.author.name} wrote`, cut(m.text, 120) || title).catch(() => {});
    },
    paint: paintButton,
    destroy() { cuts.abort(); if (icon) icon.href = original; },
  };
}
