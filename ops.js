// Saisies faites sur l'iPhone : chacune est une opération, un petit fichier JSON qui n'est jamais modifié ensuite.
// { v: 1, id, at, method: 'POST' | 'PUT', path, body }  ou  { v: 1, id, at, method: 'CANCEL', target: id }
'use strict';
(function (root) {
  const ALLOWED = [['POST', /^\/api\/trades$/, 'trades'], ['POST', /^\/api\/budget$/, 'budget_entries'], ['PUT', /^\/api\/day-inputs\/\d{4}-\d{2}-\d{2}$/, null]];
  const rule = op => ALLOWED.find(([m, re]) => m === op.method && re.test(op.path));
  const valid = op => !!op && op.v === 1 && /^[\w-]{8,64}$/.test(op.id) && !Number.isNaN(Date.parse(op.at)) && (op.method === 'CANCEL' ? typeof op.target === 'string' : !!rule(op) && !!op.body && typeof op.body === 'object');
  const order = (a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : 1;
  // applies one entry through the normal route; returns { status, text, row }
  async function apply(core, op) {
    const r = await core.call(op.method, op.path, op.body); if (r.status !== 200) return r;
    const table = rule(op)[2]; if (!table) return { ...r, row: null };
    const id = r.json().id;
    core.db.prepare(`UPDATE ${table} SET created_at = ? WHERE id = ?`).run(new Date(op.at).toISOString().slice(0, 19).replace('T', ' '), id);
    if (table === 'budget_entries') core.refreshRegul();
    return { ...r, row: { table, id } };
  }
  async function replay(core, ops) {
    const list = ops.filter(valid).sort(order), cancelled = new Set(list.filter(o => o.method === 'CANCEL').map(o => o.target)), seen = new Set(), rows = new Map(), failed = ops.filter(o => !valid(o));
    for (const op of list) {
      if (op.method === 'CANCEL' || cancelled.has(op.id) || seen.has(op.id)) continue; seen.add(op.id);
      const r = await apply(core, op); if (r.status !== 200) failed.push(op); else if (r.row) rows.set(`${r.row.table}:${r.row.id}`, op.id);
    }
    return { rows, failed };
  }
  root.LedgerOps = { valid, rule, apply, replay };
})(typeof window === 'undefined' ? module.exports : window);
