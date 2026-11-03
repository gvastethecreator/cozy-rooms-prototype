import { DurableObject } from "cloudflare:workers";

/** Cuenta creaciones de salas de una IP (el nombre del objeto es la IP) en una ventana deslizante. */
export class LimiteIp extends DurableObject<Env> {
  async consumir(limite: number, ventanaMs: number) {
    const sql = this.ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS creaciones (en INTEGER NOT NULL)");
    const ahora = Date.now();
    sql.exec("DELETE FROM creaciones WHERE en <= ?", ahora - ventanaMs);
    if (sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM creaciones").one().n >= limite) return false;
    sql.exec("INSERT INTO creaciones (en) VALUES (?)", ahora);
    // Cuando vence la última creación, no queda nada que contar: se borra todo.
    await this.ctx.storage.setAlarm(ahora + ventanaMs);
    return true;
  }

  /** Devuelve el cupo de la creación más reciente: la sala no llegó a crearse. */
  devolver() {
    this.ctx.storage.sql.exec("DELETE FROM creaciones WHERE rowid = (SELECT MAX(rowid) FROM creaciones)");
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
