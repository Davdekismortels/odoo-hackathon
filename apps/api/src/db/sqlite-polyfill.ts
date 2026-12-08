import { createRequire } from "node:module";

function loadDatabaseSync(): any {
  const builtin =
    typeof (process as any).getBuiltinModule === "function"
      ? (process as any).getBuiltinModule("node:sqlite")
      : undefined;
  if (builtin?.DatabaseSync) {
    return builtin.DatabaseSync;
  }
  const req = createRequire(import.meta.url);
  return req("node:sqlite").DatabaseSync;
}

export default class Database {
  private inner: any;

  constructor(path: string) {
    const DatabaseSyncCtor = loadDatabaseSync();
    this.inner = new DatabaseSyncCtor(path);
  }

  exec(sql: string) {
    return this.inner.exec(sql);
  }

  close() {
    return this.inner.close();
  }

  pragma(sql: string) {
    return this.inner.exec(`PRAGMA ${sql}`);
  }

  prepare(sql: string) {
    const stmt = this.inner.prepare(sql) as any;
    stmt.raw = function () {
      if (typeof stmt.setReturnArrays === "function") {
        stmt.setReturnArrays(true);
      }
      return stmt;
    };
    return stmt;
  }
}
