// Fait tourner server.js, sans le modifier, dans le navigateur : mêmes calculs que sur l'ordinateur.
// node:sqlite est remplacé par sql.js, le serveur HTTP par un appel direct, et rien n'est lu ni écrit sur un disque.
'use strict';
(() => {
  function makeDatabase(SQL, bytes) {
    return class DatabaseSync {
      constructor() {
        this.raw = new SQL.Database(bytes);
        this.cache = new Map();
      }
      exec(sql) {
        this.raw.exec(sql);
      }
      prepare(sql) {
        let st = this.cache.get(sql);
        if (!st) this.cache.set(sql, (st = this.raw.prepare(sql)));
        const raw = this.raw,
          rows = (args, max) => {
            const out = [];
            st.reset();
            if (args.length) st.bind(args);
            try {
              while (out.length < max && st.step()) out.push(st.getAsObject());
            } finally {
              st.reset();
            }
            return out;
          };
        return {
          all: (...a) => rows(a, Infinity),
          get: (...a) => rows(a, 1)[0],
          run: (...a) => {
            const before = raw.exec('SELECT total_changes()')[0].values[0][0];
            rows(a, Infinity);
            const [n, id] = raw.exec('SELECT total_changes(), last_insert_rowid()')[0].values[0];
            return { changes: n - before, lastInsertRowid: id };
          },
        };
      }
    };
  }
  const path = {
    join: (...p) => p.join('/').replace(/\/+/g, '/'),
    resolve: () => '/backups',
    basename: p => String(p).split('/').pop(),
    extname: p => (/\.[^./]+$/.exec(p) || [''])[0],
  };
  const fs = {
    existsSync: p => /\.db$/.test(p),
    statSync: () => ({ mtimeMs: 0, isDirectory: () => false }),
    readdirSync: () => [],
    mkdirSync() {},
    rmSync() {},
    copyFileSync() {},
    readFileSync() {
      throw new Error('no file');
    },
    createReadStream() {
      throw new Error('no file');
    },
  };
  window.startCore = function startCore(SQL, bytes) {
    let handler;
    const http = {
      createServer: h => {
        handler = h;
        return { on() {}, listen: (_p, _h, cb) => cb && cb() };
      },
    };
    const mods = {
      'node:http': http,
      'node:fs': fs,
      'node:path': path,
      'node:os': { homedir: () => '/' },
      'node:sqlite': { DatabaseSync: makeDatabase(SQL, bytes) },
    };
    const noFetch = () => Promise.reject(new Error('prices are updated on the computer'));
    const inner = window.LedgerCore(
      n => mods[n],
      {
        env: {},
        pid: 0,
        exit() {
          throw new Error('exit');
        },
      },
      '/app',
      noFetch,
      () => 0,
      { log() {}, error() {} },
    );
    async function call(method, url, body) {
      const text = body === undefined ? '' : JSON.stringify(body);
      let status = 500,
        out = '';
      const req = {
        method,
        url,
        headers: {},
        async *[Symbol.asyncIterator]() {
          if (text) yield text;
        },
      };
      await handler(req, {
        writeHead(s) {
          status = s;
        },
        end(s) {
          out = s || '';
        },
      });
      return { status, text: out, json: () => JSON.parse(out) };
    }
    // prices fetched by GitHub: only those more recent than the ones in the database
    function applyQuotes(quotes) {
      let n = 0;
      for (const [s, q] of Object.entries(quotes || {})) {
        if (
          !(q?.price > 0) ||
          !q.quoted_at ||
          (inner.db.prepare('SELECT quoted_at t FROM quotes WHERE symbol = ?').get(s)?.t || '') >= q.quoted_at
        )
          continue;
        inner.db
          .prepare(
            'INSERT INTO quotes(symbol, price, currency, quoted_at, prev_close) VALUES (?,?,?,?,?) ON CONFLICT(symbol) DO UPDATE SET prev_close=excluded.prev_close, price=excluded.price, currency=excluded.currency, quoted_at=excluded.quoted_at',
          )
          .run(s, q.price, q.currency ?? null, q.quoted_at, q.prev_close ?? null);
        n++;
      }
      if (n) inner.recordAuto();
      return n;
    }
    return { call, applyQuotes, db: inner.db, refreshRegul: inner.refreshRegul, close: () => inner.db.raw.close() };
  };
})();
