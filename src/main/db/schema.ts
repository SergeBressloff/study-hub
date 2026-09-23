import { DatabaseSync } from 'node:sqlite'

/**
 * Schema migrations, applied in order. SQLite's `user_version` records how many have run.
 * Never edit a migration that has shipped. Add a new one to the end instead.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE modules (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    term        TEXT,
    folder_path TEXT NOT NULL UNIQUE,
    source      TEXT NOT NULL CHECK (source IN ('scanned', 'manual'))
  );

  CREATE TABLE readings (
    id           TEXT PRIMARY KEY,
    module_id    TEXT NOT NULL REFERENCES modules(id),
    title        TEXT NOT NULL,
    library_path TEXT NOT NULL UNIQUE,
    last_page    INTEGER NOT NULL DEFAULT 1,
    added_at     TEXT NOT NULL
  );

  CREATE TABLE highlights (
    id         TEXT PRIMARY KEY,
    reading_id TEXT NOT NULL REFERENCES readings(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL CHECK (kind IN ('text', 'area')),
    page       INTEGER NOT NULL,
    rects      TEXT NOT NULL,
    text       TEXT NOT NULL DEFAULT '',
    comment    TEXT NOT NULL DEFAULT '',
    color      TEXT NOT NULL DEFAULT 'yellow',
    created_at TEXT NOT NULL
  );
  CREATE INDEX highlights_by_reading ON highlights(reading_id, page);
  `,
  // 2: modules no longer have to be vault folders. "term" becomes a free-text group, and the
  // folder becomes an optional notes folder. The global notes folder setting goes away.
  `
  CREATE TABLE modules_new (
    id           TEXT PRIMARY KEY,
    name         TEXT NOT NULL,
    group_name   TEXT,
    notes_folder TEXT
  );
  INSERT INTO modules_new (id, name, group_name, notes_folder)
    SELECT id, name, term, folder_path FROM modules;
  DROP TABLE modules;
  ALTER TABLE modules_new RENAME TO modules;
  DELETE FROM settings WHERE key = 'notesRoot';
  `,
  // 3: each reading remembers its note, as a path inside the module's notes folder.
  `
  ALTER TABLE readings ADD COLUMN note_path TEXT;
  `
]

export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL')
  migrate(db)
  return db
}

/** Exposed so tests can run the migrations on a hand-built old database. */
export const migrateForTest = (db: DatabaseSync): void => migrate(db)

function migrate(db: DatabaseSync): void {
  const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  // Migrations that rebuild a table need foreign keys off while they run. (SQLite ignores
  // this pragma inside a transaction, so it's set around the loop.)
  db.exec('PRAGMA foreign_keys = OFF')
  for (let v = user_version; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[v])
      db.exec(`PRAGMA user_version = ${v + 1}`)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  db.exec('PRAGMA foreign_keys = ON')
}
