// Saisies faites sur l'iPhone : chacune est une opération, un petit fichier JSON qui n'est jamais modifié ensuite.
// { v: 1, id, at, method: 'POST' | 'PUT', path, body, base? }  ou  { v: 1, id, at, method: 'CANCEL', target: id }
// Le même code sert sur l'iPhone et sur l'ordinateur. La table mobile_ops note ce qui est déjà dans la base : rien n'est compté deux fois.
'use strict';
(function (root) {
  const ALLOWED = [['POST', /^\/api\/trades$/, 'trades'], ['POST', /^\/api\/budget$/, 'budget_entries'], ['PUT', /^\/api\/day-inputs\/\d{4}-\d{2}-\d{2}$/, null]];
  const ROUTE = { trades: '/api/trades/', budget_entries: '/api/budget/' }, DAY = ['deposit', 'capital_withdrawal', 'profit_withdrawal', 'unrealised_loss', 'note'];
  const rule = op => ALLOWED.find(([m, re]) => m === op.method && re.test(op.path));
  const valid = op => !!op && op.v === 1 && /^[\w-]{8,64}$/.test(op.id) && !Number.isNaN(Date.parse(op.at)) && (op.method === 'CANCEL' ? typeof op.target === 'string' : !!rule(op) && !!op.body && typeof op.body === 'object');
  const order = (a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1;
  const prepare = core => core.db.exec('CREATE TABLE IF NOT EXISTS mobile_ops(op_id TEXT PRIMARY KEY, tbl TEXT, row_id INTEGER)');
  const mark = (core, id, tbl = null, row = null) => core.db.prepare('INSERT INTO mobile_ops(op_id, tbl, row_id) VALUES (?,?,?)').run(id, tbl, row);
  const known = (core, id) => core.db.prepare('SELECT tbl, row_id FROM mobile_ops WHERE op_id = ?').get(id);
  const ownerOf = (core, tbl, row) => core.db.prepare('SELECT op_id FROM mobile_ops WHERE tbl = ? AND row_id = ?').get(tbl, row)?.op_id;
  const dayRow = (core, date) => { const r = core.db.prepare('SELECT * FROM day_inputs WHERE date = ?').get(date) || {}; return Object.fromEntries(DAY.map(k => [k, r[k] ?? null])); };
  // a day changed on both sides: only the fields changed on the phone replace those of the database
  const same = (k, a, b) => k === 'note' ? (a || '') === (b || '') : k === 'unrealised_loss' ? (a ?? '') === '' ? (b ?? '') === '' : (b ?? '') !== '' && Number(a) === Number(b) : Number(a || 0) === Number(b || 0);
  function dayBody(core, op) {
    const cur = dayRow(core, op.path.slice(-10)); if (!op.base) return { ...op.body, note: op.body.note ?? cur.note };
    return Object.fromEntries(DAY.map(k => [k, op.body[k] === undefined || same(k, op.body[k], op.base[k]) ? cur[k] : op.body[k]]));
  }
  // applies one entry through the normal route, in one transaction
  async function step(core, op) {
    core.db.exec('BEGIN');
    try {
      const r = await core.call(op.method, op.path, op.method === 'PUT' ? dayBody(core, op) : op.body);
      if (r.status !== 200) { core.db.exec('ROLLBACK'); return r; }
      const table = rule(op)[2], id = table ? JSON.parse(r.text).id : null;
      if (table) core.db.prepare(`UPDATE ${table} SET created_at = ? WHERE id = ?`).run(new Date(op.at).toISOString().slice(0, 19).replace('T', ' '), id);
      if (table === 'budget_entries') core.refreshRegul();
      mark(core, op.id, table, id); core.db.exec('COMMIT'); return r;
    } catch (e) { try { core.db.exec('ROLLBACK'); } catch {} throw e; }
  }
  // brings the database up to date with every entry; safe to run again with the same list
  async function replay(core, ops) {
    prepare(core);
    const list = ops.filter(valid).sort(order), cancelled = new Set(list.filter(o => o.method === 'CANCEL').map(o => o.target)), failed = ops.filter(o => !valid(o)); let n = 0;
    for (const op of list) {
      if (known(core, op.id)) continue;
      if (op.method === 'CANCEL') { const t = known(core, op.target); if (t?.row_id) await core.call('DELETE', ROUTE[t.tbl] + t.row_id); mark(core, op.id); n++; continue; }
      if (cancelled.has(op.id)) { mark(core, op.id); continue; }
      const r = await step(core, op); if (r.status === 200) n++; else failed.push(op);
    }
    return { applied: n, failed };
  }
  const pending = (core, ops) => { prepare(core); return ops.filter(o => valid(o) && !known(core, o.id)).length; };
  root.LedgerOps = { valid, prepare, step, replay, pending, ownerOf, dayRow };
})(typeof window === 'undefined' ? module.exports : window);
