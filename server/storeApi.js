import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const HISTORY_KEEP = 30
const HISTORY_GAP_MS = 2 * 60 * 1000

function openDb(root) {
  const dir = resolve(root, '.data')
  mkdirSync(dir, { recursive: true })
  const db = new DatabaseSync(resolve(dir, 'ams.sqlite'))
  db.exec(`
    CREATE TABLE IF NOT EXISTS store (key TEXT PRIMARY KEY, value TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS store_history (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL, value TEXT NOT NULL, at INTEGER NOT NULL);
  `)
  return {
    get: db.prepare('SELECT value, at FROM store WHERE key = ?'),
    put: db.prepare('INSERT INTO store (key, value, at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, at = excluded.at'),
    lastLog: db.prepare('SELECT MAX(at) AS at FROM store_history WHERE key = ?'),
    log: db.prepare('INSERT INTO store_history (key, value, at) VALUES (?, ?, ?)'),
    trim: db.prepare('DELETE FROM store_history WHERE key = ? AND id NOT IN (SELECT id FROM store_history WHERE key = ? ORDER BY id DESC LIMIT ?)'),
  }
}

const readBody = (req) =>
  new Promise((done, fail) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => done(Buffer.concat(chunks).toString('utf8')))
    req.on('error', fail)
  })

export function storeApi() {
  return {
    name: 'ams-store-api',
    configureServer(server) {
      const sql = openDb(server.config.root)
      server.middlewares.use('/api/store', async (req, res, next) => {
        const key = decodeURIComponent((req.url ?? '').slice(1).split('?')[0])
        if (!/^[\w.-]+$/.test(key)) return next()
        res.setHeader('Content-Type', 'application/json')
        if (req.method === 'GET') {
          const row = sql.get.get(key)
          res.statusCode = row ? 200 : 404
          return res.end(row ? `{"at":${row.at},"value":${row.value}}` : '{}')
        }
        if (req.method !== 'PUT') return next()
        try {
          const body = JSON.parse(await readBody(req))
          if (typeof body.at !== 'number' || !body.value || typeof body.value !== 'object') throw new Error('Body needs at and value.')
          const value = JSON.stringify(body.value)
          sql.put.run(key, value, body.at)
          if (body.at - (sql.lastLog.get(key)?.at ?? 0) >= HISTORY_GAP_MS) {
            sql.log.run(key, value, body.at)
            sql.trim.run(key, key, HISTORY_KEEP)
          }
          res.statusCode = 204
          res.end()
        } catch (e) {
          res.statusCode = 400
          res.end(JSON.stringify({ error: String(e) }))
        }
      })
    },
  }
}
