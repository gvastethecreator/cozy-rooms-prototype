// Punto de entrada: elige qué mostrar según la URL.
//   /                    crear una sala
//   /s/<id>              la sala (o la entrada con la invitación si todavía no sos parte)
//   /s/<id>#yo=<clave>   volver con el enlace personal: se cambia por la cookie y se borra el fragmento
//   /?demo=1             la sala simulada, sin servidor
import './estilo.css';
import { ErrorSala, type Escena } from './datos';
import { idDeSala, SalaApi, textoError } from './api';
import { cargarHojas } from './personajes';
import { ocultarPantalla, pantallaEnlaces, pantallaEntrada, pantallaError, pantallaInicio } from './pantallas';

const params = new URLSearchParams(location.search);
const ESCENAS_VALIDAS: Escena[] = ['sala-de-estar', 'bar', 'oficina'];

async function sala(id: string) {
  const fuente = new SalaApi(id);
  let aviso: string | null = null;

  const clave = new URLSearchParams(location.hash.slice(1)).get('yo');
  if (clave) {
    try { await fuente.sesion(clave); } catch (e) {
      if (e instanceof ErrorSala && e.codigo === 'no_existe') return pantallaError('La sala no existe', textoError(e));
      aviso = 'Ese enlace personal no es válido para esta sala. Entrá de nuevo con la invitación.';
    }
    history.replaceState(null, '', location.pathname);
  }

  try {
    const vista = await fuente.cargar();
    const [hojas, { montarSala }] = await Promise.all([cargarHojas(), import('./vista-sala')]);
    ocultarPantalla();
    await montarSala(fuente, vista, hojas, null);
  } catch (e) {
    if (!(e instanceof ErrorSala)) throw e;
    if (e.codigo === 'no_existe') return pantallaError('La sala no existe', textoError(e));
    if (e.codigo !== 'no_autorizado') return pantallaError('No se pudo abrir la sala', textoError(e), () => location.reload());

    // Sin cookie válida: solo se puede ver la portada y entrar.
    const portada = await fuente.portada().catch(err => err as ErrorSala);
    if (portada instanceof Error) return pantallaError('No se pudo abrir la sala', textoError(portada));
    if (portada.estado !== 'abierta') return pantallaError('La charla ya terminó', 'Esta sala está en solo lectura y no admite participantes nuevos. Si ya eras parte, abrí tu enlace personal.');
    const hojas = await cargarHojas();
    pantallaEntrada(fuente, portada, hojas, aviso, enlace => {
      pantallaEnlaces({ titulo: 'Ya estás dentro', invitacion: `${location.origin}/s/${id}`, enlace, boton: 'Ir a la sala', escena: portada.escena }, () => void sala(id));
    });
  }
}

async function demo() {
  const [{ SalaSimulada }, { montarSala }, hojas] = await Promise.all([import('./demo'), import('./vista-sala'), cargarHojas()]);
  const pedida = params.get('escena');
  const fuente = new SalaSimulada(ESCENAS_VALIDAS.find(e => e === pedida) ?? 'sala-de-estar', { finalizada: params.has('finalizada'), auto: !params.has('pausa') });
  ocultarPantalla();
  await montarSala(fuente, await fuente.cargar(), hojas, fuente);
}

const id = idDeSala();
if (params.has('demo')) await demo();
else if (id) await sala(id);
else await pantallaInicio();
