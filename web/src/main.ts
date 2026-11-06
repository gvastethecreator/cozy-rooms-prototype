// Entry point: picks what to show from the URL.
//   /                    create a room
//   /s/<id>              the room (or the join screen with the invitation if you are not in it yet)
//   /s/<id>#me=<key>     come back with the personal link: it is swapped for the cookie and the fragment is removed
//   /?demo=1             the simulated room, no server
import './style.css';
import { RoomError, SCENES } from './data';
import { roomIdFromPath, RoomApi, errorText } from './api';
import { loadCatalog, loadSheets } from './characters';
import { hideScreen, entryScreen, errorScreen, startScreen } from './screens';

const params = new URLSearchParams(location.search);

async function room(id: string) {
  const source = new RoomApi(id);
  let notice: string | null = null;

  const key = new URLSearchParams(location.hash.slice(1)).get('me');
  if (key) {
    try { await source.session(key); } catch (e) {
      if (e instanceof RoomError && e.code === 'not_found') return errorScreen('Room not found', errorText(e));
      notice = 'This personal link is not valid for this room. Join again using the invitation.';
    }
    history.replaceState(null, '', location.pathname);
  }

  // The preview is public and says whether the cookie already belongs to a participant, so someone arriving with the invitation does not cause a 401 when trying the view.
  const preview = await source.preview().catch(err => err as RoomError);
  if (preview instanceof Error) {
    if (preview instanceof RoomError && preview.code === 'not_found') return errorScreen('Room not found', errorText(preview));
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

  // Without a valid cookie you can only see the preview and join.
  if (preview.status !== 'open') return errorScreen('The conversation has ended', 'This room is read-only and no longer accepts new participants. If you already joined, open your personal link.', undefined, preview.scene);
  // Only the catalog: sprites are requested when they show (the scene) or when the gallery opens.
  entryScreen(source, preview, await loadCatalog(), notice, () => void room(id), () => void watch(id));
}

/** Watching without a seat: the same room, no cookie, no posting or voting (spec §4, watchers). */
async function watch(id: string) {
  const source = new RoomApi(id, true);
  try {
    const view = await source.load();
    const [sheets, { mountRoom }] = await Promise.all([loadSheets(), import('./room-view')]);
    hideScreen();
    await mountRoom(source, view, sheets, null);
  } catch (e) {
    if (!(e instanceof RoomError)) throw e;
    if (e.code === 'not_found') return errorScreen('Room not found', errorText(e));
    if (e.code === 'room_ended') return errorScreen('The conversation has ended', 'An ended room cannot be watched. If you joined it, open your personal link.');
    return errorScreen('Could not watch the room', errorText(e), () => void watch(id));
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
