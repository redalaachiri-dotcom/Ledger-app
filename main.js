// Démarrage de Ledger sur iPhone : données lues dans le dépôt privé, saisies gardées sur le téléphone puis envoyées.
'use strict';
(() => {
  const CFG = 'ledger.github',
    realFetch = window.fetch.bind(window);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // pas de zoom, comme une app : Safari ne suit pas toujours la balise viewport
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  // ------------------------------------------------------------ stockage sur le téléphone
  const idb = new Promise((ok, ko) => {
    const r = indexedDB.open('ledger', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
  const kv = async (mode, fn) => {
    const d = await idb;
    return new Promise((ok, ko) => {
      const t = d.transaction('kv', mode),
        q = fn(t.objectStore('kv'));
      t.oncomplete = () => ok(q.result);
      t.onerror = t.onabort = () => ko(t.error);
    });
  };
  const load = k => kv('readonly', s => s.get(k)),
    save = (k, v) => kv('readwrite', s => s.put(v, k));

  let SQL,
    cfg,
    gh,
    core,
    snap = null,
    prices = null,
    asking = null,
    remote = {},
    queue = [],
    failed = [],
    state = 'idle',
    error = '',
    lastSync = 0,
    lock = Promise.resolve();
  const exclusive = fn => {
    const p = lock.then(fn, fn);
    lock = p.catch(() => {});
    return p;
  };

  async function rebuild() {
    const next = startCore(SQL, snap.bytes);
    const r = await LedgerOps.replay(next, [...Object.values(remote), ...queue]);
    if (prices) next.applyQuotes(prices.data.quotes);
    const old = core;
    core = next;
    failed = r.failed;
    old?.close();
  }

  // ------------------------------------------------------------ /api : même interface que sur l'ordinateur
  const reply = (status, text) => new Response(text, { status, headers: { 'Content-Type': 'application/json' } });
  const refuse = msg => reply(409, JSON.stringify({ error: msg }));
  const newOp = o => ({ v: 1, id: crypto.randomUUID(), at: new Date().toISOString(), ...o });
  async function enqueue(...ops) {
    const q = [...queue, ...ops];
    await save('queue', q);
    queue = q;
    paint();
    setTimeout(sync, 50);
  }
  async function local(url, opts = {}) {
    const method = opts.method || 'GET',
      path = url.split('?')[0];
    if (method === 'GET' || path === '/api/balances/preview') {
      const r = await core.call(method, url, opts.body ? JSON.parse(opts.body) : undefined);
      return reply(r.status, r.text);
    }
    const body = opts.body ? JSON.parse(opts.body) : undefined;
    const own = /^\/api\/(trades|budget|positions|joint\/deposits)\/(\d+)$/.exec(path);
    if (own && (method === 'DELETE' || (method === 'PUT' && own[1] !== 'positions'))) {
      const target = LedgerOps.ownerOf(
        core,
        { budget: 'budget_entries', 'joint/deposits': 'joint_deposits' }[own[1]] || own[1],
        Number(own[2]),
      );
      if (!target) return refuse('Already in the main database: change it on the computer');
      const cancel = newOp({ method: 'CANCEL', target });
      if (method === 'DELETE') {
        await enqueue(cancel);
        await rebuild();
        return reply(200, '{"ok":true}');
      }
      const op = newOp({ method: 'POST', path: `/api/${own[1]}`, body }),
        t = await LedgerOps.step(core, op, true);
      if (t.status !== 200) return reply(t.status, t.text);
      await enqueue(cancel, op);
      await rebuild();
      return reply(200, '{"ok":true}');
    }
    const op = newOp({ method, path, body });
    if (/^\/api\/day-inputs\//.test(path)) op.base = LedgerOps.dayRow(core, path.slice(-10));
    if (path === '/api/debts') op.base = LedgerOps.lastDebts(core);
    if (/\/close$/.test(path)) op.base = LedgerOps.positionBase(core, path);
    if (!LedgerOps.valid(op)) return refuse('Only on the computer');
    const r = await LedgerOps.step(core, op, true);
    if (r.status !== 200) return reply(r.status, r.text);
    try {
      await enqueue(op);
    } catch {
      await rebuild();
      return reply(500, '{"error":"Not saved: the phone storage is full or blocked"}');
    }
    return reply(200, r.text);
  }
  // ------------------------------------------------------------ prix : GitHub va les chercher à la demande (prices/ dans le dépôt privé)
  const pause = ms => new Promise(r => setTimeout(r, ms));
  async function takePrices() {
    const f = (
      await gh.tree('prices').catch(e => {
        if (e.status === 404) return [];
        throw e;
      })
    ).find(x => x.path === 'prices.json');
    if (!f || f.sha === prices?.sha) return false;
    const p = { sha: f.sha, data: JSON.parse(new TextDecoder().decode(await gh.blob(f.sha))) };
    return exclusive(async () => {
      await save('prices', p);
      prices = p;
      return !!core && core.applyQuotes(p.data.quotes) > 0;
    });
  }
  async function askPrices() {
    const id = crypto.randomUUID(),
      symbols = core.db
        .prepare('SELECT DISTINCT quote_symbol s FROM instruments WHERE quote_symbol IS NOT NULL')
        .all()
        .map(r => r.s),
      end = Date.now() + 120e3;
    await gh.replace('prices/request.json', JSON.stringify({ id, symbols }, null, 1) + '\n', cfg.branch, 'Prix demandés par iPhone');
    for (await pause(8000); Date.now() < end; await pause(3000)) {
      try {
        await takePrices();
      } catch (e) {
        if (e.status !== 0) throw e;
      }
      if (prices?.data.request === id)
        return Object.fromEntries(
          symbols.map(s => {
            const q = prices.data.quotes[s];
            return [s, q?.price ?? `erreur : ${q?.error || 'no price'}`];
          }),
        );
    }
    throw new Error('The prices are taking too long: try again in a minute');
  }
  // the page asks every 30 s: refused here, it would use up GitHub's free minutes; a tap goes through, and autoPrices() asks every 15 minutes
  const askOnce = () =>
    (asking ||=
      (localStorage.setItem(ASKED, Date.now()),
      askPrices().finally(() => {
        asking = null;
      })));
  async function quotes(opts) {
    if (!JSON.parse(opts.body || '{}').tap) return refuse('Tap Refresh prices');
    try {
      return reply(200, JSON.stringify(await askOnce()));
    } catch (e) {
      return reply(502, JSON.stringify({ error: e.message }));
    }
  }
  // opening the app, then every 15 minutes while it is on screen, counted from the last prices or the last request, so that opening it often costs nothing more
  const EVERY = 15 * 60e3,
    ASKED = 'ledger-prices-asked';
  // futures stop from Friday 17:00 to Sunday 18:00 in New York: how long ago they stopped, 0 when they trade
  function closedFor(now) {
    const [d, h, m] = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .format(now)
      .replace(',', '')
      .split(/[ :]/);
    const day = ['Fri', 'Sat', 'Sun'].indexOf(d),
      min = day * 1440 + +h * 60 + +m - 17 * 60;
    return day >= 0 && min >= 0 && min < 2 * 1440 + 60 ? min * 60e3 : 0;
  }
  function pricesDue(now) {
    const got = Date.parse(prices?.data.at) || 0,
      last = Math.max(...[got, Number(localStorage.getItem(ASKED)) || 0].filter(t => t <= now + 60e3), 0),
      shut = closedFor(now);
    return now - last >= EVERY && !(shut && got > now - shut + EVERY); // once closed, one last request is enough
  }
  async function autoPrices() {
    if (document.hidden || !navigator.onLine || !core || asking || !pricesDue(Date.now())) return;
    try {
      await askOnce();
    } catch {
      return;
    } // tried again in 15 minutes; the button says what is wrong
    if (!busyTyping() && window.render) {
      const y = scrollY;
      await window.render();
      scrollTo(0, y);
    }
  }
  window.fetch = (url, opts) =>
    url === '/api/quotes/refresh'
      ? quotes(opts)
      : typeof url === 'string' && url.startsWith('/api/')
        ? opts?.method && opts.method !== 'GET'
          ? exclusive(() => local(url, opts))
          : lock.then(() => local(url, opts))
        : realFetch(url, opts);

  // ------------------------------------------------------------ synchronisation avec le dépôt privé
  const OPS = 'sync/ops/',
    opPath = o => `${OPS}${o.at.slice(0, 10)}-${o.id}.json`;
  const pickDb = files =>
    files.filter(f => /^backups\/trading-\d{4}-\d{2}-\d{2}.*\.db$/.test(f.path)).sort((a, b) => (a.path < b.path ? 1 : -1))[0];
  let running = null,
    again = false;
  function sync() {
    if (running) {
      again = true;
      return running;
    }
    running = doSync().finally(() => {
      running = null;
      if (again) {
        again = false;
        sync();
      }
    });
    return running;
  }
  async function doSync() {
    state = 'busy';
    paint();
    try {
      const sent = [];
      for (const op of [...queue]) {
        await gh.create(opPath(op), JSON.stringify(op, null, 1) + '\n', cfg.branch);
        sent.push(op.id);
      }
      // entries first, then the database: an entry can be in both, never in neither
      const files = await gh.tree(cfg.branch),
        fresh = await gh.tree('snapshot').catch(e => {
          if (e.status === 404) return [];
          throw e;
        }),
        dbFile = fresh.find(f => f.path === 'ledger.db') || pickDb(files);
      if (!dbFile) throw new Error('No Ledger database in this repository');
      const bytes = snap?.sha === dbFile.sha ? null : await gh.blob(dbFile.sha),
        ops = {};
      const list = files.filter(f => f.path.startsWith(OPS) && f.path.endsWith('.json'));
      for (let i = 0; i < list.length; i += 6)
        await Promise.all(
          list.slice(i, i + 6).map(async f => {
            ops[f.sha] = remote[f.sha] || JSON.parse(new TextDecoder().decode(await gh.blob(f.sha)));
          }),
        );
      const changed = await exclusive(async () => {
        const onGit = new Set(Object.values(ops).map(o => o.id)),
          before = Object.keys(remote).sort().join(),
          mine = new Set([...queue, ...Object.values(remote)].map(o => o.id));
        const news = !!bytes || [...onGit].some(id => !mine.has(id)) || Object.values(remote).some(o => !onGit.has(o.id));
        const left = queue.filter(o => !(sent.includes(o.id) && onGit.has(o.id)));
        if (bytes) {
          const s = { sha: dbFile.sha, name: dbFile.path.split('/').pop(), bytes };
          await save('snap', s);
          snap = s;
        }
        if (Object.keys(ops).sort().join() !== before) {
          await save('remote', ops);
          remote = ops;
        }
        if (left.length !== queue.length) {
          await save('queue', left);
          queue = left;
        }
        if (news || !core) await rebuild();
        return news;
      });
      const priced = await takePrices().catch(() => false);
      state = 'ok';
      error = '';
      lastSync = Date.now();
      paint();
      return changed || priced;
    } catch (e) {
      state = e.status === 0 ? 'offline' : 'error';
      error = e.message;
      paint();
      return false;
    }
  }
  const busyTyping = () => document.body.classList.contains('drawer-open') || document.activeElement?.matches('input, select, textarea');
  async function refresh() {
    const y = scrollY;
    if ((await sync()) && !busyTyping() && window.render) {
      await window.render();
      scrollTo(0, y);
    }
  }

  // ------------------------------------------------------------ état affiché en bas de page, et point dans l'en-tête
  function paint() {
    const el = document.getElementById('sync');
    if (!el) return;
    const n = queue.length,
      wait = n ? `${n} entr${n > 1 ? 'ies' : 'y'} to send` : '';
    const main =
      state === 'busy'
        ? 'Syncing…'
        : state === 'offline'
          ? 'Offline'
          : state === 'error'
            ? error
            : lastSync
              ? `Synced ${new Date(lastSync).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
              : '';
    const bad = failed.length ? `${failed.length} not applied` : '';
    el.textContent = [main, wait, bad, snap && `Database: ${snap.name}`].filter(Boolean).join(' · ');
    el.className = state === 'error' || bad ? 'neg' : '';
    const dot = document.getElementById('sync-dot');
    dot.hidden = !(n || state === 'error');
    dot.className = state === 'error' ? 'err' : '';
    dot.title = [main, wait].filter(Boolean).join(' · ');
  }

  // ------------------------------------------------------------ premier lancement
  const view = document.getElementById('view');
  function setup(msg = '') {
    document.body.classList.add('setup');
    view.innerHTML = `<section class="su"><h1>Connect your data</h1>
      <p>Ledger reads your private GitHub repository and saves your entries there.</p>
      <form id="su" class="form"><label class="field">Private repository<input name="repo" required placeholder="owner/ledger-data" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(cfg?.repo || '')}"></label>
      <label class="field">GitHub key<input name="token" type="password" required placeholder="github_pat_…" autocomplete="off"></label>
      <button>Connect</button><p class="neg" id="su-err">${esc(msg)}</p></form>
      <p class="muted">The key stays on this phone. Give it access to this one repository only: Contents, read and write.</p></section>`;
    document.getElementById('su').onsubmit = async e => {
      e.preventDefault();
      const f = e.target.elements,
        btn = e.target.querySelector('button'),
        err = document.getElementById('su-err');
      const repo = f.repo.value
        .trim()
        .replace(/^https:\/\/github\.com\//, '')
        .replace(/(\.git)?\/*$/, '');
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
        err.textContent = 'Write it as owner/repository';
        return;
      }
      btn.disabled = true;
      err.textContent = 'Loading your data…';
      try {
        const c = { repo, token: f.token.value.trim() },
          g = new GitHub(c),
          i = await g.info();
        if (!i.private) throw new Error('This repository is public: your data must stay in a private one');
        c.branch = i.default_branch;
        cfg = c;
        gh = g;
        await sync();
        if (state !== 'ok') throw new Error(error);
        localStorage.setItem(CFG, JSON.stringify(c));
        navigator.storage?.persist?.();
        view.innerHTML = '';
        start();
        autoPrices();
      } catch (x) {
        err.textContent = x.message;
        btn.disabled = false;
      }
    };
  }
  function start() {
    document.body.classList.remove('setup');
    const s = document.createElement('script');
    s.src = 'app.js';
    s.onload = () => {
      const b = document.getElementById('btn-backup');
      b.textContent = 'Sync now';
      b.onclick = refresh;
      paint();
    };
    document.body.appendChild(s);
    addEventListener('online', () => refresh().then(autoPrices));
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return;
      if (queue.length || Date.now() - lastSync > 60e3) await refresh();
      autoPrices();
    });
    setInterval(autoPrices, 60e3);
    // entries GitHub could not take (server busy, network lost): tried again every minute while the app is open
    setInterval(() => {
      if (queue.length && !running && !document.hidden && navigator.onLine) sync();
    }, 60e3);
    document.getElementById('btn-off').onclick = async () => {
      if (
        !confirm(
          queue.length
            ? `${queue.length} entries are not on GitHub yet and will be lost. Disconnect anyway?`
            : 'Remove the key and the data from this phone?',
        )
      )
        return;
      localStorage.removeItem(CFG);
      await kv('readwrite', st => st.clear());
      location.reload();
    };
  }
  (async () => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    try {
      SQL = await initSqlJs({ locateFile: () => 'vendor/sql-wasm-browser.wasm' });
      try {
        cfg = JSON.parse(localStorage.getItem(CFG));
      } catch {}
      if (!cfg?.token) return setup();
      gh = new GitHub(cfg);
      snap = await load('snap');
      prices = (await load('prices')) || null;
      remote = (await load('remote')) || {};
      queue = (await load('queue')) || [];
      if (!snap) {
        await sync();
        if (!core) return setup(error);
        start();
        autoPrices();
        return;
      }
      await rebuild();
      start();
      refresh().then(autoPrices);
    } catch (e) {
      view.innerHTML = `<section class="su"><h1>Ledger could not start</h1><p class="neg">${esc(e.message)}</p><button onclick="location.reload()">Try again</button></section>`;
    }
  })();
})();
