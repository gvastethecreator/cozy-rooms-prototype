import { DurableObject } from "cloudflare:workers";

/** Counts room creations from one IP (the object name is the IP) in a sliding window. */
export class IpLimit extends DurableObject<Env> {
  async consume(limit: number, windowMs: number) {
    const sql = this.ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS creations (en INTEGER NOT NULL)");
    const now = Date.now();
    sql.exec("DELETE FROM creations WHERE en <= ?", now - windowMs);
    if (sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM creations").one().n >= limit) return false;
    sql.exec("INSERT INTO creations (en) VALUES (?)", now);
    // When the last creation expires there is nothing left to count: delete everything.
    await this.ctx.storage.setAlarm(now + windowMs);
    return true;
  }

  /** Gives back the most recent creation: the room was not created. */
  refund() {
    this.ctx.storage.sql.exec("DELETE FROM creations WHERE rowid = (SELECT MAX(rowid) FROM creations)");
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
