// Entry point: picks what to show from the URL.
//   /                    create a room
//   /s/<id>              the room (or the join screen with the invitation if you are not in it yet)
//   /s/<id>#me=<key>     come back with the personal link
//   /s/<id>#join=<key>   the invitation: the join screen
//   /s/<id>#watch=<key>  watch without a seat
//   /s/<id>#admin=<key>  administer (inside the room if you are also a participant, otherwise watching)
//   Each key is swapped for a cookie and the fragment is removed.
//   /?demo=1             the simulated room, no server
import './style.css';
import { RoomError, SCENES } from './data';
import { roomIdFromPath, RoomApi, errorText, type Keys } from './api';
import { loadCatalog, loadSheets } from './characters';
import { hideScreen, entryScreen, errorScreen, startScreen } from './screens';

const params = new URLSearchParams(location.search);
const BAD_LINK = 'This link does not work: it may be incomplete, renewed by the admin, or you were removed. Ask for a new one.';

async function room(id: string) {
  const source = new RoomApi(id);
  let notice: string | null = null;

  const fragment = new URLSearchParams(location.hash.slice(1));
  const keys: Keys = Object.fromEntries((['me', 'join', 'watch', 'admin'] as const).flatMap(k => fragment.get(k) ? [[k, fragment.get(k)!]] : []));
  if (Object.keys(keys).length) {
    try { await source.session(keys); } catch (e) {
      if (e instanceof RoomError && e.code === 'not_found') return errorScreen('Room not found', errorText(e));
      notice = BAD_LINK;
    }
    history.replaceState(null, '', location.pathname);
  }

  // The preview needs a valid link (now a cookie). It says whether you are a participant and what else your links allow.
  const preview = await source.preview().catch(err => err as RoomError);
  if (preview instanceof Error) {
    if (preview instanceof RoomError && preview.code === 'not_found') return errorScreen('Room not found', errorText(preview));
    if (preview instanceof RoomError && preview.code === 'unauthorized') return errorScreen('This link does not work', BAD_LINK);
    return errorScreen('Could not open the room', errorText(preview), () => location.reload());
  }

  if (preview.joined) {
    try {
      const view = await source.load();
      const [sheets, { mountRoom }] = await Promise.all([loadSheets(), import('./room-view')]);
      hideScreen();
      return await mountRoom(source, view, sheets, null);
    } catch (e) {
      if (!(e instanceof RoomError)) throw e;
      if (e.code === 'not_found') return errorScreen('Room not found', errorText(e));
      return errorScreen('Could not open the room', errorText(e), () => location.reload());
    }
  }

  // A watch link (or the admin link of someone who is not a participant) goes straight to watching.
  if (!preview.access.join) return watch(id);
  // With the invitation you can only see the preview and join (or watch).
  if (preview.status !== 'open') return errorScreen('The conversation has ended', 'This room is read-only and no longer accepts new participants. If you already joined, open your personal link.', undefined, preview.scene);
  // Only the catalog: sprites are requested when they show (the scene) or when the gallery opens.
  entryScreen(source, preview, await loadCatalog(), notice, () => void room(id), () => void watch(id, true));
}

/** Watching without a seat: the same room, no cookie, no posting or voting (spec §4, watchers). */
async function watch(id: string, canJoin = false) {
  const source = new RoomApi(id, true, canJoin);
  try {
    const view = await source.load();
    const [sheets, { mountRoom }] = await Promise.all([loadSheets(), import('./room-view')]);
    hideScreen();
    await mountRoom(source, view, sheets, null);
  } catch (e) {
    if (!(e instanceof RoomError)) throw e;
    if (e.code === 'not_found') return errorScreen('Room not found', errorText(e));
    if (e.code === 'room_ended') return errorScreen('The conversation has ended', 'An ended room cannot be watched. If you joined it, open your personal link.');
    if (e.code === 'unauthorized') return errorScreen('This link does not work', BAD_LINK);
    return errorScreen('Could not watch the room', errorText(e), () => void watch(id, canJoin));
  }
}

async function demo() {
  const [{ SimulatedRoom }, { mountRoom }, sheets] = await Promise.all([import('./demo'), import('./room-view'), loadSheets()]);
  const requested = params.get('scene');
  const source = new SimulatedRoom(SCENES.find(e => e === requested) ?? 'living-room', { ended: params.has('ended'), auto: !params.has('pause') });
  hideScreen();
  await mountRoom(source, await source.load(), sheets, source);
}

const id = roomIdFromPath();
try {
  if (params.has('demo')) await demo();
  else if (id) await room(id);
  else await startScreen();
} catch (e) {
  console.error('Could not load the room', e);
  errorScreen('Could not load the room', 'Check your connection and try again.', () => location.reload());
}
