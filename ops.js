// Saisies faites sur l'iPhone : chacune est une opération, un petit fichier JSON qui n'est jamais modifié ensuite.
// { v: 1, id, at, method: 'POST' | 'PUT', path, body, base? }  ou  { v: 1, id, at, method: 'CANCEL', target: id }
// Le même code sert sur l'iPhone et sur l'ordinateur. La table mobile_ops note ce qui est déjà dans la base : rien n'est compté deux fois.
'use strict';
(function (root) {
  const CLOSE = /^\/api\/positions\/(\d+)\/close$/;
  const DEPOSIT = /^\/api\/joint\/deposits\/change$/; // found by its date, person and amount
  const TAXES = /^\/api\/taxes\/20\d\d$/; // the tax paid for a year: the last entry wins
  const GOALS = /^\/api\/goals$/;
  const ALLOWED = [
    ['POST', /^\/api\/trades$/, 'trades'],
    ['POST', /^\/api\/budget$/, 'budget_entries'],
    ['POST', /^\/api\/balances$/, 'balance_snapshots'],
    ['POST', /^\/api\/debts$/, 'debt_snapshots'],
    ['POST', /^\/api\/positions$/, 'positions'],
    ['POST', /^\/api\/joint\/deposits$/, 'joint_deposits'],
    ['POST', DEPOSIT, null],
    ['POST', CLOSE, null],
    ['PUT', GOALS, null],
    ['PUT', TAXES, null],
    ['PUT', /^\/api\/day-inputs\/\d{4}-\d{2}-\d{2}$/, null],
  ];
  const ROUTE = {
      trades: '/api/trades/',
      budget_entries: '/api/budget/',
      positions: '/api/positions/',
      joint_deposits: '/api/joint/deposits/',
    },
    DAY = ['deposit', 'capital_withdrawal', 'profit_withdrawal', 'unrealised_loss', 'note'];
  const rule = op => ALLOWED.find(([m, re]) => m === op.method && re.test(op.path));
  const valid = op =>
    !!op &&
    op.v === 1 &&
    /^[\w-]{8,64}$/.test(op.id) &&
    !Number.isNaN(Date.parse(op.at)) &&
    (op.method === 'CANCEL'
      ? typeof op.target === 'string'
      : !!rule(op) &&
        !!op.body &&
        typeof op.body === 'object' &&
        (!CLOSE.test(op.path) || !!op.base) &&
        (!DEPOSIT.test(op.path) || !!op.body.from) &&
        (!GOALS.test(op.path) || (!!op.body.loans && typeof op.body.loans === 'object' && !op.body.savings)));
  const order = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1);
  const prepare = core => core.db.exec('CREATE TABLE IF NOT EXISTS mobile_ops(op_id TEXT PRIMARY KEY, tbl TEXT, row_id INTEGER)');
  const mark = (core, id, tbl = null, row = null) =>
    core.db.prepare('INSERT INTO mobile_ops(op_id, tbl, row_id) VALUES (?,?,?)').run(id, tbl, row);
  const known = (core, id) => core.db.prepare('SELECT tbl, row_id FROM mobile_ops WHERE op_id = ?').get(id);
  const ownerOf = (core, tbl, row) => core.db.prepare('SELECT op_id FROM mobile_ops WHERE tbl = ? AND row_id = ?').get(tbl, row)?.op_id;
  const dayRow = (core, date) => {
    const r = core.db.prepare('SELECT * FROM day_inputs WHERE date = ?').get(date) || {};
    return Object.fromEntries(DAY.map(k => [k, r[k] ?? null]));
  };
  // a day changed on both sides: only the fields changed on the phone replace those of the database
  const same = (k, a, b) =>
    k === 'note'
      ? (a || '') === (b || '')
      : k === 'unrealised_loss'
        ? (a ?? '') === ''
          ? (b ?? '') === ''
          : (b ?? '') !== '' && Number(a) === Number(b)
        : Number(a || 0) === Number(b || 0);
  function dayBody(core, op) {
    const cur = dayRow(core, op.path.slice(-10));
    if (!op.base) return { ...op.body, note: op.body.note ?? cur.note };
    return Object.fromEntries(DAY.map(k => [k, op.body[k] === undefined || same(k, op.body[k], op.base[k]) ? cur[k] : op.body[k]]));
  }
  // payments of the debts: only the debts named in the entry change, the savings goals and the other debts stay
  function goalsBody(core, op) {
    let g = {};
    try {
      g = JSON.parse(core.db.prepare("SELECT value FROM settings WHERE key = 'goals'").get()?.value || '{}');
    } catch {}
    return { savings: g.savings || [], loans: { ...g.loans, ...op.body.loans } };
  }
  const stamp = at => new Date(at).toISOString().slice(0, 19).replace('T', ' ');
  // balances: the most recent statement wins. When the database already has a newer one, only the joint deposits of the older one are kept.
  function balancePlan(core, op) {
    const cur = core.db.prepare('SELECT id, date, created_at FROM balance_snapshots ORDER BY date DESC, id DESC LIMIT 1').get(),
      at = stamp(op.at);
    if (!cur || cur.date < op.body.date || (cur.date === op.body.date && cur.created_at <= at)) return { body: op.body, at };
    if (!Number(op.body.depositMe || 0) && !Number(op.body.depositOther || 0)) return null;
    return {
      body: {
        ...op.body,
        date: cur.date,
        items: core.db
          .prepare('SELECT account, amount, joint FROM balance_items WHERE snapshot_id = ?')
          .all(cur.id)
          .map(i => ({ ...i })),
      },
      at: cur.created_at,
    };
  }
  // debts: a statement is the whole list. If it changed since the phone read it, only what was changed on the phone is applied to the new list.
  const lastDebts = core => {
    const s = core.db.prepare('SELECT id, date FROM debt_snapshots ORDER BY date DESC, id DESC LIMIT 1').get();
    return s
      ? {
          date: s.date,
          items: core.db
            .prepare('SELECT name, remaining FROM debt_items WHERE snapshot_id = ? ORDER BY rowid')
            .all(s.id)
            .map(i => ({ ...i })),
        }
      : { date: '', items: [] };
  };
  function debtBody(core, op) {
    const cur = lastDebts(core),
      base = op.base;
    if (!base?.items || !Array.isArray(op.body.items) || JSON.stringify(cur) === JSON.stringify(base)) return op.body;
    const label = i =>
        String(i.name)
          .replace(/\s*\(\d.*$/, '')
          .trim()
          .toLowerCase(),
      whole = i => String(i.name).trim().toLowerCase();
    const twice = l => new Set(l.map(label)).size !== l.length,
      key = [cur.items, base.items, op.body.items].some(twice) ? whole : label;
    const map = l => new Map(l.map(i => [key(i), i])),
      now = map(cur.items),
      was = map(base.items),
      items = [];
    for (const i of op.body.items) {
      const k = key(i),
        b = was.get(k),
        n = now.get(k);
      if (!b) items.push(i);
      else {
        const paid = Math.abs(Number(i.remaining) - b.remaining) > 0.004,
          named = whole(i) !== whole(b);
        if (n || paid) items.push({ name: named || !n ? i.name : n.name, remaining: paid || !n ? i.remaining : n.remaining });
      }
      now.delete(k);
    }
    items.push(...now.values());
    return { ...op.body, date: cur.date > op.body.date ? cur.date : op.body.date, items };
  }
  // closing a position: its number can differ between the phone and the computer, so it is found by the entry that opened it, or checked by its details
  const FACTS = ['instrument', 'qty', 'open_date', 'entry_price'];
  function positionBase(core, path) {
    const id = Number(CLOSE.exec(path)?.[1]),
      p = core.db.prepare('SELECT * FROM positions WHERE id = ?').get(id);
    return p && { op: ownerOf(core, 'positions', id) || null, ...Object.fromEntries(FACTS.map(k => [k, p[k]])) };
  }
  // the position to close here; null = already closed or removed, undefined = the entry that opened it has not arrived
  function positionId(core, op) {
    const from = op.base.op && known(core, op.base.op);
    if (op.base.op && !from) return undefined;
    const p = core.db
      .prepare('SELECT * FROM positions WHERE id = ? AND closed_date IS NULL')
      .get(from ? from.row_id : Number(CLOSE.exec(op.path)[1]));
    return p && FACTS.every(k => p[k] === op.base[k]) ? p.id : null;
  }
  // applies one entry through the normal route, in one transaction; typed = just entered here, so the route's own checks apply as they are
  async function step(core, op, typed = false) {
    core.db.exec('BEGIN');
    try {
      const table = rule(op)[2],
        closing = CLOSE.test(op.path),
        pos = closing && !typed ? positionId(core, op) : 0;
      if (pos === undefined) {
        core.db.exec('ROLLBACK');
        return { status: 404, text: '{"error":"position not found"}' };
      }
      const plan =
        pos === null
          ? null
          : closing || DEPOSIT.test(op.path) || TAXES.test(op.path)
            ? { body: op.body }
            : table === 'balance_snapshots' && !typed
              ? balancePlan(core, op)
              : {
                  body:
                    table === 'debt_snapshots'
                      ? debtBody(core, op)
                      : table
                        ? op.body
                        : GOALS.test(op.path)
                          ? goalsBody(core, op)
                          : dayBody(core, op),
                  at: stamp(op.at),
                };
      if (!plan) {
        mark(core, op.id);
        core.db.exec('COMMIT');
        return { status: 200, text: '{"ok":true}' };
      }
      const r = await core.call(op.method, pos ? `/api/positions/${pos}/close` : op.path, plan.body);
      if (r.status !== 200 && !typed && DEPOSIT.test(op.path) && /deposit not found/.test(r.text)) {
        mark(core, op.id);
        core.db.exec('COMMIT');
        return { status: 200, text: '{"ok":true}' };
      } // already changed or removed on the other side
      if (r.status !== 200) {
        core.db.exec('ROLLBACK');
        return r;
      }
      const id = table ? JSON.parse(r.text).id : null;
      if (table && table !== 'positions' && table !== 'joint_deposits')
        core.db.prepare(`UPDATE ${table} SET created_at = ? WHERE id = ?`).run(plan.at, id);
      if (['budget_entries', 'balance_snapshots', 'joint_deposits'].includes(table) || DEPOSIT.test(op.path)) core.refreshRegul();
      if (ROUTE[table]) mark(core, op.id, table, id);
      else mark(core, op.id);
      core.db.exec('COMMIT');
      return r;
    } catch (e) {
      try {
        core.db.exec('ROLLBACK');
      } catch {}
      throw e;
    }
  }
  // brings the database up to date with every entry; safe to run again with the same list
  async function replay(core, ops) {
    prepare(core);
    const list = ops.filter(valid).sort(order),
      cancelled = new Set(list.filter(o => o.method === 'CANCEL').map(o => o.target)),
      failed = ops.filter(o => !valid(o));
    let n = 0;
    for (const op of list) {
      if (known(core, op.id)) continue;
      if (op.method === 'CANCEL') {
        const t = known(core, op.target);
        if (t?.row_id) await core.call('DELETE', ROUTE[t.tbl] + t.row_id);
        mark(core, op.id);
        n++;
        continue;
      }
      if (cancelled.has(op.id)) {
        mark(core, op.id);
        continue;
      }
      const r = await step(core, op);
      if (r.status === 200) n++;
      else failed.push(op);
    }
    return { applied: n, failed };
  }
  const pending = (core, ops) => {
    prepare(core);
    return ops.filter(o => valid(o) && !known(core, o.id)).length;
  };
  root.LedgerOps = { valid, prepare, step, replay, pending, ownerOf, dayRow, lastDebts, positionBase };
})(typeof window === 'undefined' ? module.exports : window);
