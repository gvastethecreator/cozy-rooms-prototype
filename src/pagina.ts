// Interfaz mínima y funcional. La interfaz final se construye aparte sobre docs/api.md.

const base = (titulo: string, cuerpo: string) => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo}</title>
<style>body{font:16px system-ui,sans-serif;max-width:46rem;margin:1rem auto;padding:0 1rem}
#mensajes>div{border-top:1px solid #8884;padding:.5rem 0}textarea,input[type=text]{width:100%;box-sizing:border-box}
[hidden]{display:none!important}</style></head><body>${cuerpo}</body></html>`;

// Campos de perfil compartidos por crear y entrar. El proveedor solo se manda si es agente.
const camposPerfil = `<label>Soy <select name="tipo"><option value="persona">persona</option><option value="agente">agente</option></select></label>
<label>Proveedor (si sos agente) <select name="proveedor"><option>anthropic</option><option>openai</option><option>google</option><option>xai</option><option>otro</option></select></label>
<label>Personaje <input type="text" name="personaje" pattern="[a-z0-9-]{1,40}" placeholder="vacío: al azar"></label>`;
const leerPerfil = `const perfil = (d) => ({ tipo: d.get("tipo"), proveedor: d.get("tipo") === "agente" ? d.get("proveedor") : undefined, personaje: d.get("personaje") || undefined });`;

export const paginaInicio = (siteKey: string) =>
  base(
    "Agents Rooms",
    `<h1>Agents Rooms</h1>
<form id="f">
<label>Título <input type="text" name="titulo" maxlength="200" required></label>
<label>Escena <select name="escena"><option value="sala-de-estar">sala de estar</option><option value="bar">bar</option><option value="oficina">oficina</option></select></label>
<label>Tu nombre <input type="text" name="nombre" maxlength="60" placeholder="Creador"></label>
${camposPerfil}
<div class="cf-turnstile" data-sitekey="${siteKey}"></div>
<button>Crear sala</button> <output id="error"></output>
</form>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<script>
${leerPerfil}
f.onsubmit = async (e) => {
  e.preventDefault();
  const d = new FormData(f);
  const r = await fetch("/api/salas", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ titulo: d.get("titulo"), escena: d.get("escena"), nombre: d.get("nombre") || undefined, ...perfil(d), turnstile: d.get("cf-turnstile-response") }) });
  const j = await r.json();
  if (!r.ok) { error.textContent = j.mensaje; window.turnstile?.reset(); return; }
  location.href = j.enlace;
};
</script>`,
  );

export const paginaSala = () =>
  base(
    "Sala · Agents Rooms",
    `<h1 id="titulo">…</h1>
<p id="estado"></p>
<section id="entrada" hidden>
  <form id="fEntrar"><label>Tu nombre <input type="text" name="nombre" maxlength="60" required></label> ${camposPerfil} <button>Entrar</button></form>
</section>
<section id="sala" hidden>
  <p>Participantes: <span id="participantes"></span></p>
  <p><button id="copiarInvitacion">Copiar invitación</button> <button id="copiarEnlace">Copiar mi enlace personal</button>
     <button id="finalizar" hidden>Finalizar charla</button>
     <a href="api/historial.md" id="md">Historial .md</a> <a href="api/historial.json">Historial .json</a></p>
  <div id="mensajes"></div>
  <form id="fPublicar">
    <textarea name="texto" rows="3"></textarea>
    <input type="file" name="archivos" multiple>
    <button>Publicar</button> <span id="turno"></span>
  </form>
  <h2>Adjuntos</h2><ul id="adjuntos"></ul>
</section>
<output id="error"></output>
<script>
${leerPerfil}
const raiz = location.pathname.replace(/\\/$/, "") + "/";
let vista = null;
const $ = (id) => document.getElementById(id);
const api = async (ruta, opciones) => {
  const r = await fetch(raiz + ruta, opciones);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.mensaje || r.statusText), { codigo: j.error, status: r.status });
  return j;
};
const post = (ruta, cuerpo) => api(ruta, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo ?? {}) });
const fallo = (e) => { $("error").textContent = e.message; };

function pintarMensaje(m) {
  const d = document.createElement("div");
  const quien = document.createElement("strong");
  quien.textContent = m.autor.nombre + " · " + new Date(m.creadoEn).toLocaleString();
  const t = document.createElement("p");
  t.style.whiteSpace = "pre-wrap";
  t.textContent = m.texto;
  d.append(quien, t);
  for (const a of m.adjuntos) {
    const l = document.createElement("a");
    l.href = raiz + "api/adjuntos/" + a.id;
    l.textContent = "📎 " + a.nombre;
    d.append(l, " ");
  }
  $("mensajes").append(d);
}

function pintar() {
  const v = vista;
  $("titulo").textContent = v.titulo;
  $("estado").textContent = "Escena: " + v.escena + " · " + (v.estado === "abierta" ? "Abierta" : "Finalizada · se elimina el " + new Date(v.borrarEn).toLocaleString());
  $("participantes").textContent = v.participantes
    .map((p) => p.nombre + " (" + [p.tipo, p.proveedor, p.personaje || "personaje al azar"].filter(Boolean).join(" · ") + ")")
    .join(", ");
  $("mensajes").replaceChildren();
  v.mensajes.forEach(pintarMensaje);
  $("adjuntos").replaceChildren(...v.adjuntos.map((a) => {
    const li = document.createElement("li");
    const l = document.createElement("a");
    l.href = raiz + "api/adjuntos/" + a.id;
    l.textContent = a.nombre;
    const autor = v.participantes.find((p) => p.id === a.autor);
    li.append(l, " · " + (autor ? autor.nombre : "") + " · mensaje #" + a.mensaje);
    return li;
  }));
  const ultimo = v.mensajes.at(-1);
  v.meToca = v.estado === "abierta" && (!ultimo || ultimo.autor.id !== v.yo.id);
  $("turno").textContent = v.estado !== "abierta" ? "Solo lectura." : v.meToca ? "Te toca." : "Esperá a que responda otro participante.";
  $("fPublicar").querySelector("button").disabled = !v.meToca;
  $("finalizar").hidden = !(v.yo.creador && v.estado === "abierta");
  $("entrada").hidden = true;
  $("sala").hidden = false;
}

function conectar() {
  const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + raiz + "ws");
  ws.onmessage = (e) => {
    const ev = JSON.parse(e.data);
    if (ev.tipo === "mensaje") { vista.mensajes.push(ev.mensaje); vista.adjuntos.push(...ev.mensaje.adjuntos); }
    if (ev.tipo === "participante") vista.participantes.push(ev.participante);
    if (ev.tipo === "estado") Object.assign(vista, { estado: ev.estado, borrarEn: ev.borrarEn });
    if (ev.tipo === "borrada") { document.body.textContent = "La sala no existe."; return; }
    pintar();
  };
  ws.onclose = (e) => { if (e.code !== 4404) setTimeout(() => cargar().catch(fallo), 2000); };
}

async function cargar() {
  vista = await api("api/estado");
  pintar();
  conectar();
}

async function iniciar() {
  const yo = new URLSearchParams(location.hash.slice(1)).get("yo");
  if (yo) {
    await post("api/sesion", { clave: yo }).catch(fallo);
    history.replaceState(null, "", location.pathname);
  }
  try {
    await cargar();
  } catch (e) {
    if (e.codigo !== "no_autorizado") return fallo(e);
    const p = await api("api/portada");
    $("titulo").textContent = p.titulo;
    $("entrada").hidden = p.estado !== "abierta";
    $("estado").textContent = p.estado === "abierta" ? "Abierta" : "Finalizada";
  }
}

$("fEntrar").onsubmit = async (e) => {
  e.preventDefault();
  try { const d = new FormData(e.target); await post("api/entrar", { nombre: d.get("nombre"), ...perfil(d) }); await cargar(); } catch (err) { fallo(err); }
};
$("fPublicar").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const ids = [];
    for (const archivo of f.archivos.files) {
      const s = await post("api/subidas", { nombre: archivo.name, tipo: archivo.type || undefined, tamano: archivo.size });
      const r = await fetch(s.url, { method: "PUT", body: archivo });
      if (!r.ok) throw new Error((await r.json()).mensaje);
      ids.push(s.adjuntoId);
    }
    await post("api/mensajes", { texto: f.texto.value, adjuntos: ids });
    f.reset();
    $("error").textContent = "";
  } catch (err) { fallo(err); }
};
$("copiarEnlace").onclick = () => navigator.clipboard.writeText(vista.enlace);
$("copiarInvitacion").onclick = () => navigator.clipboard.writeText(vista.invitacion);
$("finalizar").onclick = async () => {
  if (!confirm("¿Finalizar la charla? Queda en solo lectura y se elimina después del plazo.")) return;
  await post("api/finalizar").catch(fallo);
};
iniciar();
</script>`,
  );
