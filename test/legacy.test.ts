// Rooms stored before the English rename keep Spanish tables: they answer not_found and their alarm wipes them.
import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";

it("a room stored with the old Spanish schema fails cleanly and is deleted by its alarm", async () => {
  const id = "OldSpanishRoom00000000";
  const stub = env.ROOM.getByName(id);
  await runInDurableObject(stub, (_, state) => {
    const sql = state.storage.sql;
    sql.exec(`CREATE TABLE sala (id TEXT PRIMARY KEY, titulo TEXT NOT NULL, escena TEXT NOT NULL, estado TEXT NOT NULL,
      creada_en INTEGER NOT NULL, ultima_actividad INTEGER NOT NULL, borrar_en INTEGER)`);
    sql.exec("INSERT INTO sala VALUES (?, 'Old', 'sala-de-estar', 'abierta', 0, 0, NULL)", id);
    sql.exec("CREATE TABLE participantes (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, clave_hash TEXT NOT NULL UNIQUE)");
    return state.storage.setAlarm(Date.now() + 60_000);
  });

  const call = (path: string, body?: unknown) =>
    exports.default.fetch(`http://localhost/s/${id}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", Cookie: "me=" + "k".repeat(43) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  for (const [path, body] of [["/api/preview"], ["/api/status?since=0"], ["/api/watch?since=0"], ["/agents.md"], ["/api/join", { name: "New" }]] as const) {
    const r = await call(path, body);
    expect([path, r.status, ((await r.json()) as { error: string }).error]).toEqual([path, 404, "not_found"]);
  }

  expect(await runDurableObjectAlarm(stub)).toBe(true);
  await runInDurableObject(stub, (_, state) => {
    expect(state.storage.sql.exec("SELECT name FROM sqlite_master WHERE name NOT LIKE '_cf_%'").toArray()).toEqual([]);
  });
});
