// Thin wrapper over Node's built-in SQLite (node:sqlite, Node 22.13+).
// Nothing to compile, so `npm install` never needs Python or a C compiler.
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function openDb(file, { readonly = false, mustExist = false } = {}) {
  if ((readonly || mustExist) && !fs.existsSync(file)) {
    throw new Error(`SQLite file not found: ${file}`);
  }
  const db = new DatabaseSync(file, { readOnly: readonly });
  return {
    prepare: (sql) => db.prepare(sql),
    exec: (sql) => db.exec(sql),
    close: () => db.close(),
    /** Runs fn inside one transaction; rolls back if it throws. */
    transaction: (fn) => () => {
      db.exec('BEGIN');
      try {
        fn();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
