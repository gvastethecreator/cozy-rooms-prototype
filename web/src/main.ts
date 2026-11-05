// Punto de entrada: elige qué mostrar según la URL.
//   /                    crear una sala
//   /s/<id>              la sala (o la entrada con la invitación si todavía no sos parte)
//   /s/<id>#yo=<clave>   volver con el enlace personal: se cambia por la cookie y se borra el fragmento
//   /?demo=1             la sala simulada, sin servidor
import './estilo.css';
import { ErrorSala, ESCENAS } from './datos';
import { idDeSala, SalaApi, textoError } from './api';
import { cargarHojas } from './personajes';
import { ocultarPantalla, pantallaEnlaces, pantallaEntrada, pantallaError, pantallaInicio } from './pantallas';

const params = new URLSearchParams(location.search);

async function sala(id: string) {
  const fuente = new SalaApi(id);
  let aviso: string | null = null;

  const clave = new URLSearchParams(location.hash.slice(1)).get('yo');
  if (clave) {
    try { await fuente.sesion(clave); } catch (e) {
      if (e instanceof ErrorSala && e.codigo === 'no_existe') return pantallaError('Room not found', textoError(e));
      aviso = 'This personal link is not valid for this room. Join again using the invitation.';
    }
    history.replaceState(null, '', location.pathname);
  }

  // La portada es pública y dice si la cookie ya es de un participante: así quien llega con la invitación no provoca un 401 al probar la vista.
  const portada = await fuente.portada().catch(err => err as ErrorSala);
  if (portada instanceof Error) {
    if (portada instanceof ErrorSala && portada.codigo === 'no_existe') return pantallaError('Room not found', textoError(portada));
    return pantallaError('Could not open the room', textoError(portada), () => location.reload());
  }

  if (portada.entrado) {
    try {
      const vista = await fuente.cargar();
      const [hojas, { montarSala }] = await Promise.all([cargarHojas(), import('./vista-sala')]);
      ocultarPantalla();
      return await montarSala(fuente, vista, hojas, null);
    } catch (e) {
      if (!(e instanceof ErrorSala)) throw e;
      if (e.codigo === 'no_existe') return pantallaError('Room not found', textoError(e));
      return pantallaError('Could not open the room', textoError(e), () => location.reload());
    }
  }

  // Sin cookie válida: solo se puede ver la portada y entrar.
  if (portada.estado !== 'abierta') return pantallaError('The conversation has ended', 'This room is read-only and no longer accepts new participants. If you already joined, open your personal link.');
  const hojas = await cargarHojas();
  pantallaEntrada(fuente, portada, hojas, aviso, enlace => {
    pantallaEnlaces({ titulo: 'You have joined', invitacion: `${location.origin}/s/${id}`, enlace, boton: 'Open the room', escena: portada.escena }, () => void sala(id));
  });
}

async function demo() {
  const [{ SalaSimulada }, { montarSala }, hojas] = await Promise.all([import('./demo'), import('./vista-sala'), cargarHojas()]);
  const pedida = params.get('escena');
  const fuente = new SalaSimulada(ESCENAS.find(e => e === pedida) ?? 'sala-de-estar', { finalizada: params.has('finalizada'), auto: !params.has('pausa') });
  ocultarPantalla();
  await montarSala(fuente, await fuente.cargar(), hojas, fuente);
}

const id = idDeSala();
try {
  if (params.has('demo')) await demo();
  else if (id) await sala(id);
  else await pantallaInicio();
} catch (e) {
  console.error('Could not load the room', e);
  pantallaError('Could not load the room', 'Check your connection and try again.', () => location.reload());
}
