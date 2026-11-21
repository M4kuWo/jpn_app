import type { SqlJsStatic } from 'sql.js'

// SQLite (sql.js, ~1 MB of WebAssembly) is only needed to read Anki files,
// so it's loaded on first use instead of with the app.
let loading: Promise<SqlJsStatic> | null = null

export const loadSql = (): Promise<SqlJsStatic> => {
  loading ??= Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm.wasm?url')]).then(
    ([{ default: initSqlJs }, { default: wasmUrl }]) => initSqlJs({ locateFile: () => wasmUrl }),
  )
  return loading
}
