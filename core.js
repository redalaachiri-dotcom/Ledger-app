window.LedgerCore = function (require, process, __dirname, fetch, setInterval, console) {
// Ledger — serveur local sans dépendances (Node >= 22.5, module node:sqlite).
// Lancement : node server.js   (ou le raccourci « Ledger »)
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { DatabaseSync } = require('node:sqlite');

// ---------------------------------------------------------------- configuration
const APP_DIR = __dirname;
let cfg = {};
try {
  cfg = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'config.json'), 'utf8'));
} catch {}
const PORT = Number(process.env.PORT || cfg.port || 5174);
const HOST = process.env.HOST || cfg.host || '127.0.0.1';
// La base « vivante » reste HORS de OneDrive (une base SQLite synchronisée en cours d'écriture peut se corrompre).
const DATA_DIR = process.env.TS_DATA_DIR || cfg.dataDir || path.join(os.homedir(), 'TradingSuivi');
// Les sauvegardes vont dans OneDrive : <...>/0- Suivi/Backups (deux niveaux au-dessus de ce dossier).
const BACKUP_DIR = process.env.TS_BACKUP_DIR || cfg.backupDir || path.resolve(APP_DIR, '..', '..', 'Backups');
const DB_PATH = path.join(DATA_DIR, 'trading.db');

const pad = n => String(n).padStart(2, '0');
const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function latestBackup() {
  if (!fs.existsSync(BACKUP_DIR)) return null;
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter(f => /^trading-\d{4}-\d{2}-\d{2}.*\.db$/.test(f))
    .map(f => ({ f, t: fs.statSync(path.join(BACKUP_DIR, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  return files[0] ? path.join(BACKUP_DIR, files[0].f) : null;
}

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DB_PATH)) {
  const src = latestBackup();
  if (!src) {
    console.error(`No database found: neither ${DB_PATH} nor a backup in ${BACKUP_DIR}`);
    process.exit(1);
  }
  fs.copyFileSync(src, DB_PATH);
  console.log(`Database restored from ${path.basename(src)}`);
}
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
const all = (sql, ...a) => db.prepare(sql).all(...a);
const get = (sql, ...a) => db.prepare(sql).get(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
// overnight funding: value copied from Plus500 (overnight_paid, as of overnight_asof) + nightly accrual after it
for (const [c, t] of [
  ['overnight_paid', 'REAL'],
  ['overnight_asof', 'TEXT'],
])
  if (!all('PRAGMA table_info(positions)').some(r => r.name === c)) db.exec(`ALTER TABLE positions ADD COLUMN ${c} ${t}`);
if (!all('PRAGMA table_info(quotes)').some(r => r.name === 'prev_close')) db.exec('ALTER TABLE quotes ADD COLUMN prev_close REAL');
// unrealised loss taken from the positions, kept per day so that a past day never changes (a value entered by hand wins)
db.exec('CREATE TABLE IF NOT EXISTS unrealised_auto(date TEXT PRIMARY KEY, value REAL NOT NULL)');

// ---------------------------------------------------------------- sauvegardes
function backup(manual = false) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const now = new Date();
  const name = `trading-${localDate(now)}${manual ? `-manual-${pad(now.getHours())}${pad(now.getMinutes())}` : ''}.db`;
  const dest = path.join(BACKUP_DIR, name);
  // one file per day, renewed while the database keeps changing (so today's entries are in it)
  if (!manual && fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= fs.statSync(DB_PATH).mtimeMs) return null;
  const tmp = path.join(DATA_DIR, `backup-${process.pid}.tmp`);
  try {
    fs.rmSync(tmp, { force: true });
  } catch {}
  db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`); // copie cohérente même pendant l'utilisation
  fs.copyFileSync(tmp, dest);
  fs.rmSync(tmp, { force: true });
  console.log(`Backup: ${name}`);
  return name;
}
function dailyBackup() {
  try {
    backup(false);
  } catch (e) {
    console.error('Backup failed:', e.message);
  }
}

// ---------------------------------------------------------------- calculs trading
// Reproduit la feuille « Stck Data » : C = P/L cumulé, H = equity, L = capital cumulé,
// Z = perte latente (saisie, reportée tant qu'elle n'est pas modifiée), AF = equity temps réel = H − Z.
function equitySeries() {
  const pl = new Map(
    all('SELECT date, SUM(amount) s, COUNT(*) n FROM trades WHERE superseded_by IS NULL GROUP BY date').map(r => [r.date, r]),
  );
  const di = new Map(all('SELECT * FROM day_inputs').map(r => [r.date, r]));
  const auto = new Map(all('SELECT date, value FROM unrealised_auto').map(r => [r.date, r.value]));
  const dates = [...new Set([...pl.keys(), ...di.keys(), ...auto.keys()])].sort();
  const today = localDate();
  if (dates.length && dates.at(-1) < today) dates.push(today);
  let C = 0,
    H = 0,
    L = 0,
    Z = 0,
    W = 0;
  const rows = dates.map(d => {
    const p = pl.get(d)?.s || 0,
      i = di.get(d) || {};
    const dep = i.deposit || 0,
      cw = i.capital_withdrawal || 0,
      pw = i.profit_withdrawal || 0;
    C += p;
    L += dep - cw + (i.capital_adjustment || 0);
    W += pw;
    H += p + dep - cw - pw + (i.equity_adjustment || 0);
    if (i.unrealised_loss != null) Z = i.unrealised_loss;
    else if (auto.has(d)) Z = auto.get(d);
    return {
      date: d,
      pl: round(p),
      n: pl.get(d)?.n || 0,
      dep,
      cw,
      pw,
      C: round(C),
      H: round(H),
      L: round(L),
      Z,
      RT: round(H - Z),
      W: round(W),
    };
  });
  // today: unless a value was entered for today, the unrealised loss follows the open positions, rounded up to the next 50 €
  const last = rows.at(-1);
  if (last && last.date === today && di.get(today)?.unrealised_loss == null) {
    const z = autoUnrealised();
    if (z != null) {
      last.Z = z;
      last.RT = round(last.H - z);
      last.zAuto = true;
    }
  }
  return rows;
}
function autoUnrealised() {
  try {
    const open = positionsView().instruments.filter(i => i.positions.length);
    if (!open.length) return null;
    const pnl = open.reduce((a, i) => a + (i.pnl || 0), 0);
    return pnl < 0 ? Math.ceil(-pnl / 50) * 50 : 0;
  } catch {
    return null;
  }
}
function recordAuto() {
  const z = autoUnrealised(),
    d = localDate();
  if (z == null) return;
  if (get('SELECT value v FROM unrealised_auto WHERE date = ?', d)?.v !== z)
    run('INSERT INTO unrealised_auto(date, value) VALUES (?,?) ON CONFLICT(date) DO UPDATE SET value = excluded.value', d, z);
}
const round = x => Math.round(x * 100) / 100;

// Journal : regroupe la série quotidienne par jour, semaine (ISO, lundi), mois ou année.
function isoWeek(d) {
  const t = new Date(d + 'T12:00:00Z'),
    day = (t.getUTCDay() + 6) % 7;
  const monday = new Date(t);
  monday.setUTCDate(t.getUTCDate() - day);
  const th = new Date(t);
  th.setUTCDate(t.getUTCDate() - day + 3);
  // semaine ISO : celle qui contient le jeudi ; la semaine 1 contient le 4 janvier
  const y = th.getUTCFullYear(),
    jan4 = new Date(Date.UTC(y, 0, 4));
  const w = 1 + Math.round(((th - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return { key: monday.toISOString().slice(0, 10), label: `W${String(w).padStart(2, '0')} ${y}` };
}
function journal(period, limit) {
  const s = equitySeries();
  const keyOf = {
    day: d => ({ key: d, label: d }),
    week: isoWeek,
    month: d => ({ key: d.slice(0, 7), label: d.slice(0, 7) }),
    year: d => ({ key: d.slice(0, 4), label: d.slice(0, 4) }),
  }[period];
  if (!keyOf) throw new HttpError(400, 'unknown period');
  const groups = new Map();
  let prevH = 0;
  for (const r of s) {
    const { key, label } = keyOf(r.date);
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        label,
        from: r.date,
        to: r.date,
        pl: 0,
        trades: 0,
        sessions: 0,
        wins: 0,
        losses: 0,
        best: null,
        worst: null,
        dep: 0,
        wd: 0,
        startH: prevH,
      };
      groups.set(key, g);
    }
    g.to = r.date;
    g.pl += r.pl;
    g.trades += r.n;
    g.dep += r.dep;
    g.wd += r.cw + r.pw;
    if (r.n > 0 || r.pl !== 0) {
      g.sessions++;
      if (r.pl > 0) g.wins++;
      else if (r.pl < 0) g.losses++;
      if (g.best == null || r.pl > g.best) g.best = r.pl;
      if (g.worst == null || r.pl < g.worst) g.worst = r.pl;
    }
    g.H = r.H;
    g.RT = r.RT;
    g.Z = r.Z;
    g.inputs = (g.inputs || 0) + (r.dep || r.cw || r.pw ? 1 : 0);
    prevH = r.H;
  }
  let rows = [...groups.values()];
  if (period === 'day') rows = rows.filter(g => g.trades > 0 || g.pl !== 0 || g.inputs > 0 || g.key === localDate());
  rows = rows.map(g => ({
    ...g,
    pl: round(g.pl),
    best: g.best == null ? null : round(g.best),
    worst: g.worst == null ? null : round(g.worst),
    dep: round(g.dep),
    wd: round(g.wd),
    ret: g.startH > 0 ? g.pl / g.startH : null,
  }));
  return rows.reverse().slice(0, limit);
}

db.exec('CREATE TABLE IF NOT EXISTS tax_payments(year INTEGER PRIMARY KEY, paid_date TEXT NOT NULL)');
if (!all('PRAGMA table_info(tax_payments)').some(r => r.name === 'amount')) db.exec('ALTER TABLE tax_payments ADD COLUMN amount REAL'); // null: the whole reserve
// Flat tax to put aside on the closed gains of a year (the open loss counts once it is closed): 30%, then 31.4% from the gains of 2026
const taxRate = year => (year >= 2026 ? 0.314 : 0.3);
function overview() {
  const s = equitySeries();
  const last = s.at(-1) || {};
  const today = localDate(),
    month = today.slice(0, 7),
    year = today.slice(0, 4);
  const sumPl = pred => round(s.filter(pred).reduce((a, r) => a + r.pl, 0));
  const monthly = new Map();
  for (const r of s) {
    const m = r.date.slice(0, 7);
    const o = monthly.get(m) || { month: m, pl: 0, n: 0, H: 0, RT: 0, dep: 0, w: 0 };
    o.pl += r.pl;
    o.n += r.n;
    o.H = r.H;
    o.RT = r.RT;
    o.dep += r.dep;
    o.w += r.cw + r.pw;
    monthly.set(m, o);
  }
  // this year and the one before: on 1 January the running year takes the second place by itself
  const taxes = [+year, year - 1].map(y => {
    const pl = sumPl(r => r.date.startsWith(String(y))),
      rate = taxRate(y);
    const t = get('SELECT paid_date, amount FROM tax_payments WHERE year = ?', y);
    return { year: y, pl, rate, amount: round(Math.max(0, pl) * rate), paid: t?.paid_date || null, sum: t?.amount ?? null };
  });
  const months = [...monthly.values()].map(o => ({ ...o, pl: round(o.pl) }));
  const lastTradeDay = [...s].reverse().find(r => r.n > 0);
  const settings = Object.fromEntries(all('SELECT key, value FROM settings').map(r => [r.key, r.value]));
  // Le compte a redémarré le 7 avril 2025 (equity à 2 € depuis août 2024) : capital et profit se comptent depuis ce « restart ».
  const cycle = restartDate(settings);
  const before = [...s].reverse().find(r => r.date < cycle) || { L: 0, W: 0, H: 0 };
  // the balance left on the account at the restart (2.27 €) is capital, not profit
  const capital = round((last.L ?? 0) - before.L + before.H),
    withdrawn = round((last.W ?? 0) - before.W);
  return {
    today,
    last,
    cycle,
    kpi: {
      equity: last.H,
      realtime: last.RT,
      unrealised: last.Z,
      unrealisedAuto: !!last.zAuto,
      capital,
      withdrawn,
      profit: round((last.H ?? 0) - capital + withdrawn),
      plToday: sumPl(r => r.date === today),
      plMonth: sumPl(r => r.date.startsWith(month)),
      plYear: sumPl(r => r.date.startsWith(year)),
      lastTradeDay: lastTradeDay?.date,
      lastTradeDayPl: lastTradeDay?.pl,
      latentShare: last.H ? last.Z / last.H : null,
      alertWarn: Number(settings.alert_latent_warn || 0.4),
      alertCrit: Number(settings.alert_latent_crit || 0.65),
    },
    series: s.map(({ date, H, RT, L, pl, n }) => ({ date, H, RT, pl, n, L: date >= cycle ? round(L - before.L + before.H) : null })),
    months,
    taxes,
  };
}

// ---------------------------------------------------------------- performance
const restartDate = settings => settings.restart_date || '2025-04-07';
// Real P/L = P/L cumulé depuis le début du cycle − perte latente ; drawdown mesuré sur ce Real P/L (insensible aux dépôts et retraits).
const P500_NAMES = {
  'NASDAQ 100': 'NSQ',
  Oil: 'OIL',
  'Brent Oil': 'Brent',
  'France 40': 'CAC',
  'USA 30': 'DOW',
  'Germany 40': 'DAX',
  'Japan 225': 'JPN',
  'UK 100': 'UK',
  'USA 500': 'SPX',
};
// from / to : la plage demandée (par défaut depuis le restart) ; les valeurs partent de 0 au début de la plage.
// One line per month since the restart. Real P/L = realised − change in unrealised loss, so the months add up to the real P/L.
// Returns are time-weighted (TWR): each day = P/L ÷ capital at the start of that day, deposits and withdrawals of the day included, then compounded,
// so the size and the date of the deposits do not count. twr: real P/L on the real-time equity; twrRealised: realised P/L on the equity.
function monthlyResults(s, cycle) {
  const m = new Map();
  let p = { ...([...s].reverse().find(r => r.date < cycle) || { C: 0, H: 0, RT: 0 }), Z: 0 };
  for (const r of s) {
    if (r.date < cycle) continue;
    const key = r.date.slice(0, 7);
    if (!m.has(key)) m.set(key, { month: key, realised: 0, real: 0, sessions: 0, twr: 1, twrRealised: 1 });
    const g = m.get(key),
      pl = r.C - p.C,
      flow = r.H - p.H - pl,
      real = pl - (r.Z - p.Z),
      capital = p.RT + flow,
      equity = p.H + flow;
    g.realised += pl;
    g.real += real;
    if (r.n) g.sessions++;
    if (capital > 0) g.twr *= Math.max(0, 1 + real / capital);
    if (equity > 0) g.twrRealised *= Math.max(0, 1 + pl / equity);
    p = r;
  }
  return [...m.values()].map(g => ({
    ...g,
    realised: round(g.realised),
    real: round(g.real),
    twr: g.twr - 1,
    twrRealised: g.twrRealised - 1,
  }));
}
// closed trades since the restart; dark: the latest ones, whose gains together only pay for the unrealised loss of today
function lightOf(cycle, loss) {
  const t = all('SELECT date, amount FROM trades WHERE superseded_by IS NULL AND date >= ? ORDER BY date, id', cycle);
  let sum = 0,
    k = t.length;
  if (loss > 0.004) {
    if (loss >= t.reduce((a, x) => a + x.amount, 0)) k = 0;
    else while (k > 0 && sum < loss) sum += t[--k].amount;
  } // above the whole profit: nothing left in the light
  return { n: t.length, dark: t.length - k, since: t[k]?.date ?? null };
}
function performance(qFrom, qTo) {
  const s = equitySeries();
  const settings = Object.fromEntries(all('SELECT key, value FROM settings').map(r => [r.key, r.value]));
  const cycle = restartDate(settings);
  const from = isDate(qFrom) && qFrom > cycle ? qFrom : cycle,
    to = isDate(qTo) ? qTo : localDate();
  const before = [...s].reverse().find(r => r.date < from) || { C: 0, Z: 0 };
  const Z0 = from > cycle ? before.Z : 0; // depuis le restart : perte latente comptée en entier
  let peak = -Infinity,
    peakDate = null,
    maxDD = 0,
    maxDDDate = null;
  const series = s
    .filter(r => r.date >= from && r.date <= to)
    .map(r => {
      const realised = round(r.C - before.C),
        real = round(realised - (r.Z - Z0));
      if (real >= peak) {
        peak = real;
        peakDate = r.date;
      }
      const dd = round(real - peak);
      if (dd < maxDD) {
        maxDD = dd;
        maxDDDate = r.date;
      }
      return { date: r.date, realised, real, Z: r.Z, H: r.H, zShare: r.H > 0 ? r.Z / r.H : null, dd, ddPct: r.H > 0 ? dd / r.H : null };
    });
  // P/L par instrument : historique Plus500 (positions clôturées), puis trades saisis avec instrument après la dernière clôture importée
  const p5 = all(
    'SELECT instrument, net, substr(close_time, 1, 10) d FROM plus500_positions WHERE substr(close_time, 1, 10) BETWEEN ? AND ?',
    from,
    to,
  );
  const lastP5All = get('SELECT MAX(substr(close_time, 1, 10)) d FROM plus500_positions')?.d || '0000';
  const rows = [
    ...p5.map(r => ({ i: P500_NAMES[r.instrument] || r.instrument, v: r.net })),
    ...all(
      'SELECT instrument, amount FROM trades WHERE superseded_by IS NULL AND instrument IS NOT NULL AND date > ? AND date BETWEEN ? AND ?',
      lastP5All,
      from,
      to,
    ).map(r => ({ i: r.instrument, v: r.amount })),
  ];
  const by = new Map();
  for (const r of rows) {
    const o = by.get(r.i) || { instrument: r.i, pl: 0, n: 0, wins: 0 };
    o.pl += r.v;
    o.n++;
    if (r.v > 0) o.wins++;
    by.set(r.i, o);
  }
  const instruments = [...by.values()].map(o => ({ ...o, pl: round(o.pl) })).sort((a, b) => b.pl - a.pl);
  const last = series.at(-1) || {};
  return {
    cycle,
    from,
    to,
    series,
    instruments,
    hours: all('SELECT close_time, net FROM plus500_positions WHERE substr(close_time, 1, 10) >= ? ORDER BY close_time, id', cycle).map(
      r => [r.close_time.slice(0, 16), r.net],
    ),
    light: lightOf(cycle, s.at(-1)?.Z || 0),
    months: monthlyResults(s, cycle),
    alertWarn: Number(settings.alert_latent_warn || 0.4),
    alertCrit: Number(settings.alert_latent_crit || 0.65),
    summary: {
      real: last.real,
      realised: last.realised,
      unrealised: last.Z,
      zShare: last.zShare,
      dd: last.dd,
      ddPct: last.ddPct,
      maxDD,
      maxDDDate,
      peak: peak === -Infinity ? null : peak,
      peakDate,
    },
  };
}

// ---------------------------------------------------------------- positions
// One charge per calendar night held (Friday night carries the weekend), at that day's close.
// A night counts once 23:00 Paris has passed. Charge = price × €/pt × qty × daily rate.
function accruedOvernight(p, i, k, price, closes) {
  const rate = (p.side || i.side) === 'sell' ? (i.overnight_counter ?? i.overnight) : i.overnight;
  if (!rate || price == null) return 0;
  const now = new Date(),
    todayS = localDate(now),
    cutoff = now.getHours() >= 23;
  const start = p.overnight_asof || p.open_date;
  let sum = 0,
    last = null;
  for (const [d, c] of closes) {
    if (d < start) last = c;
    else break;
  }
  for (let d = new Date(start + 'T12:00:00'); ; d.setDate(d.getDate() + 1)) {
    const ds = localDate(d);
    if (ds > todayS || (ds === todayS && !cutoff)) break;
    if (closes.has(ds)) last = closes.get(ds);
    sum += (ds === todayS ? price : last != null ? last * (i.quote_adjust || 1) : price) * k * p.qty * rate;
  }
  return -sum;
}

function positionsView() {
  const inst = all('SELECT * FROM instruments ORDER BY sort');
  const quotes = new Map(all('SELECT * FROM quotes').map(q => [q.symbol, q]));
  const pos = all('SELECT * FROM positions WHERE closed_date IS NULL ORDER BY instrument, open_date, id');
  const out = inst.map(i => {
    const q = quotes.get(i.quote_symbol);
    const price = i.manual_price ?? (q ? q.price * (i.quote_adjust || 1) : null);
    const k = (i.ref_margin * i.leverage) / (i.ref_level * i.ref_qty); // € par point et par unité
    const sign = i.side === 'sell' ? -1 : 1;
    const closes = new Map(
      all('SELECT date, close FROM daily_bars WHERE symbol = ? ORDER BY date', i.quote_symbol).map(r => [r.date, r.close]),
    );
    const rows = pos
      .filter(p => p.instrument === i.id)
      .map(p => {
        const s = p.side ? (p.side === 'sell' ? -1 : 1) : sign;
        const margin = p.margin_override ?? ((p.entry_price ?? price) * k * p.qty) / i.leverage; // Plus500 keeps the margin of the opening price
        const overnight = round((p.overnight_paid || 0) + accruedOvernight(p, i, k, price, closes));
        const pricePnl = price != null && p.entry_price != null ? s * (price - p.entry_price) * p.qty * k : null;
        const pnl = pricePnl != null ? round(pricePnl + (p.rollover || 0) + overnight) : null;
        const rate = s < 0 ? (i.overnight_counter ?? i.overnight) : i.overnight;
        const days = Math.max(0, Math.round((Date.parse(localDate()) - Date.parse(p.open_date)) / 864e5));
        return {
          ...p,
          dir: s,
          margin: round(margin),
          overnight,
          overnightFromBroker: p.overnight_paid != null,
          pricePnl: pricePnl == null ? null : round(pricePnl),
          pnl,
          move: price != null && p.entry_price ? s * (price / p.entry_price - 1) : null,
          perNight: price != null ? round(price * k * p.qty * (rate || 0)) : 0,
          days,
        };
      });
    const qty = rows.reduce((a, r) => a + r.qty, 0);
    const avg = qty ? rows.reduce((a, r) => a + r.qty * (r.entry_price || 0), 0) / qty : null;
    // break-even: price where price P/L + rollover + overnight of all positions = 0 (net quantity, buys minus sells)
    const netQty = rows.reduce((a, r) => a + r.dir * r.qty, 0),
      costs = rows.reduce((a, r) => a + (r.rollover || 0) + r.overnight, 0);
    const breakEven =
      rows.length && Math.abs(netQty) > 1e-9
        ? (rows.reduce((a, r) => a + r.dir * r.qty * (r.entry_price || 0), 0) - costs / k) / netQty
        : null;
    // stress: indices fall to ATH × (1 − stress % − safety), oil rises to stress price × (1 + safety);
    // stress level = loss of the open positions at that price (fees paid included) + 50% of their margin (margin-call threshold)
    const safety = i.safety ?? 0.025;
    const stressPrice =
      i.side === 'sell' ? (i.stress_price ? i.stress_price * (1 + safety) : null) : i.anchor * (1 - (i.stress_pct ?? 0.25) - safety);
    const stressLoss =
      stressPrice == null
        ? null
        : rows.reduce(
            (a, r) => a + r.dir * (stressPrice - (r.entry_price ?? stressPrice)) * r.qty * k + (r.rollover || 0) + r.overnight,
            0,
          );
    const marginTotal = rows.reduce((a, r) => a + r.margin, 0);
    const stress = {
      input: i.side === 'sell' ? i.stress_price : (i.stress_pct ?? 0.25),
      safety,
      price: stressPrice && round(stressPrice),
      loss: stressLoss == null ? null : round(stressLoss),
      halfMargin: round(marginTotal / 2),
      level: stressLoss == null ? null : round(Math.max(0, -stressLoss) + marginTotal / 2),
    };
    // close before the quoted session: on a Saturday the last bar is the quoted day itself
    const quotedDay = q?.quoted_at?.slice(0, 10) || localDate(),
      prevClose = q?.prev_close ?? [...closes].filter(([d]) => d < quotedDay).at(-1)?.[1];
    const level =
      price && i.side === 'buy'
        ? Math.log(i.ladder_start / price) / Math.log(1 + i.step) + 1
        : price
          ? Math.log(price / i.ladder_start) / Math.log(1 + i.step) + 1
          : null;
    return {
      id: i.id,
      name: i.name,
      side: i.side,
      symbol: i.quote_symbol,
      price,
      quotedAt: q?.quoted_at,
      currency: q?.currency,
      ladderStart: i.ladder_start,
      adjust: i.quote_adjust || 1,
      perPoint: k,
      refQty: i.ref_qty,
      refLevel: i.ref_level,
      unitMargin: i.ref_margin / i.ref_qty,
      anchor: i.anchor,
      fromAnchor: price ? price / i.anchor - 1 : null,
      level: level ? Math.max(0, level) : null,
      levels: i.levels,
      step: i.step,
      leverage: i.leverage,
      qty: round(qty),
      avg: avg && round(avg),
      overnight: round(rows.reduce((a, r) => a + r.overnight, 0)),
      margin: round(rows.reduce((a, r) => a + r.margin, 0)),
      pnl: rows.some(r => r.pnl != null) ? round(rows.reduce((a, r) => a + (r.pnl || 0), 0)) : null,
      positions: rows,
      pricePnl: round(rows.reduce((a, r) => a + (r.pricePnl || 0), 0)),
      rollover: round(rows.reduce((a, r) => a + (r.rollover || 0), 0)),
      stress,
      perNight: round(rows.reduce((a, r) => a + r.perNight, 0)),
      ovRate: i.side === 'sell' ? (i.overnight_counter ?? i.overnight) : i.overnight,
      netQty: round(netQty),
      breakEven: breakEven && round(breakEven),
      dayChange: price != null && prevClose ? price / (prevClose * (i.quote_adjust || 1)) - 1 : null,
    };
  });
  const strat = all(
    'SELECT s.* FROM strategy_log s JOIN (SELECT instrument, MAX(date) d FROM strategy_log GROUP BY instrument) m ON m.instrument = s.instrument AND m.d = s.date',
  ).map(r => ({ ...r, payload: safeJson(r.payload) }));
  return { instruments: out, strategy: strat };
}
const safeJson = s => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

async function refreshQuotes() {
  const syms = all('SELECT DISTINCT quote_symbol s FROM instruments WHERE quote_symbol IS NOT NULL').map(r => r.s);
  const res = {};
  await Promise.all(
    syms.map(async s => {
      try {
        const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=1d&interval=5m`, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(10000),
        });
        const j = await r.json();
        const m = j?.chart?.result?.[0]?.meta;
        if (!m?.regularMarketPrice) throw new Error('no price');
        run(
          'INSERT INTO quotes(symbol, price, currency, quoted_at, prev_close) VALUES (?,?,?,?,?) ON CONFLICT(symbol) DO UPDATE SET prev_close=excluded.prev_close, price=excluded.price, currency=excluded.currency, quoted_at=excluded.quoted_at',
          s,
          m.regularMarketPrice,
          m.currency || null,
          new Date(m.regularMarketTime * 1000).toISOString(),
          m.previousClose || m.chartPreviousClose || null,
        );
        res[s] = m.regularMarketPrice;
      } catch (e) {
        res[s] = `erreur : ${e.message}`;
      }
    }),
  );
  recordAuto();
  return res;
}

// Historique quotidien : complète daily_bars depuis Yahoo si l'historique local manque ou date de plus d'un jour.
const historyFailed = new Map(); // symbol -> time of the last failed download (no retry for 30 min)
const historyChecked = new Map(),
  historyPending = new Map();
async function dailyBars(symbol, limit) {
  const last = get('SELECT MAX(date) d, COUNT(*) n FROM daily_bars WHERE symbol = ?', symbol);
  const stale = !last.d || Date.now() - new Date(last.d + 'T00:00:00Z').getTime() > 36 * 3600e3;
  if (historyPending.has(symbol)) await historyPending.get(symbol);
  else if (
    stale &&
    !(Date.now() - (historyFailed.get(symbol) || 0) < 30 * 60e3) &&
    !(Date.now() - (historyChecked.get(symbol) || 0) < 60 * 60e3)
  ) {
    const job = (async () => {
      try {
        const range = last.n > 1000 ? '3mo' : '5y';
        const r = await fetch(
          `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`,
          { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) },
        );
        const res = (await r.json())?.chart?.result?.[0];
        const q = res?.indicators?.quote?.[0];
        if (res?.timestamp && q) {
          const st = db.prepare(
            'INSERT INTO daily_bars(symbol, date, open, high, low, close) VALUES (?,?,?,?,?,?) ON CONFLICT(symbol, date) DO UPDATE SET open=excluded.open, high=excluded.high, low=excluded.low, close=excluded.close',
          );
          const off = res.meta?.gmtoffset || 0;
          db.exec('BEGIN');
          try {
            res.timestamp.forEach((t, i) => {
              if (q.close[i] == null) return;
              st.run(symbol, new Date((t + off) * 1000).toISOString().slice(0, 10), q.open[i], q.high[i], q.low[i], q.close[i]);
            });
            db.exec('COMMIT');
          } catch (e) {
            db.exec('ROLLBACK');
            throw e;
          }
        }
        historyFailed.delete(symbol);
        historyChecked.set(symbol, Date.now());
      } catch (e) {
        historyFailed.set(symbol, Date.now());
        console.error(`History for ${symbol} unavailable:`, e.message);
      }
    })();
    historyPending.set(symbol, job);
    await job;
    historyPending.delete(symbol);
  }
  return all('SELECT date, open, high, low, close FROM daily_bars WHERE symbol = ? ORDER BY date DESC LIMIT ?', symbol, limit).reverse();
}

async function refreshCalendar() {
  const r = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.json', {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(10000),
  });
  const list = await r.json();
  const st = db.prepare(
    'INSERT INTO econ_events(ts, country, title, impact, forecast, previous) VALUES (?,?,?,?,?,?) ON CONFLICT(ts, country, title) DO UPDATE SET impact=excluded.impact, forecast=excluded.forecast, previous=excluded.previous',
  );
  let n = 0;
  for (const e of list) {
    const ts = Math.floor(new Date(e.date).getTime() / 1000);
    if (!ts) continue;
    st.run(ts, e.country, e.title, e.impact, e.forecast || null, e.previous || null);
    n++;
  }
  return n;
}

// ---------------------------------------------------------------- budget
// Joint accounts hold the full amount paid; only the user's share counts in the budget.
// Until Oct 2026: 50/50. From Nov 2026: the user's part of all joint deposits up to the end of that month.
// "RVT" and "Revolut P" are personal accounts: counted in full.
const isJoint = account => account === 'Revolut' || / joint$/i.test(account);
const JOINT_HALF_UNTIL = '2026-10';
function jointShares() {
  const deposits = all('SELECT substr(date,1,7) month, person, amount FROM joint_deposits'),
    cache = {};
  return month => {
    if (month <= JOINT_HALF_UNTIL) return 0.5;
    // one share for every month since: the one of all the deposits up to today
    if (cache.now != null) return cache.now;
    const nowM = localDate().slice(0, 7);
    let me = 0,
      total = 0;
    for (const d of deposits)
      if (d.month <= nowM) {
        total += d.amount;
        if (d.person === 'me') me += d.amount;
      }
    return (cache.now = total > 0 ? Math.min(1, Math.max(0, me / total)) : 0.5);
  };
}
// entries with amount = the user's part; `full` = the amount paid, on joint accounts only
// The budget month M runs from the 24th of M-1 to the 23rd of M, whatever the day the salary arrives (trading, wealth and Home keep calendar months).
// The cash corrections stay in the month they were written for. e.month = budget month, e.day = day of that month (1 = the 24th).
const BUDGET_DAY = 24,
  budgetStart = m => `${monthBefore(m)}-${BUDGET_DAY}`,
  budgetEnd = m => `${m}-${BUDGET_DAY - 1}`,
  budgetDays = m => daysIn(monthBefore(m));
const budgetMonthOf = date => (+date.slice(8, 10) >= BUDGET_DAY ? monthAfter(date.slice(0, 7)) : date.slice(0, 7));
const budgetDay = (date, m) =>
  Math.min(budgetDays(m), Math.max(1, Math.round((Date.parse(date) - Date.parse(budgetStart(m))) / 864e5) + 1));
function budgetEntries(prefix) {
  const share = jointShares(),
    today = localDate(),
    [from, to] = prefix.length === 7 ? [prefix, prefix] : prefix ? [`${prefix}-01`, `${prefix}-12`] : ['0001-02', '9999-11'];
  return all('SELECT * FROM budget_entries WHERE date BETWEEN ? AND ? ORDER BY date DESC, id DESC', budgetStart(from), `${to}-31`)
    .map(e => {
      const month = e.category === 'Adjustment' ? e.date.slice(0, 7) : budgetMonthOf(e.date),
        date = e.source === 'regul' && e.date > today ? today : e.date;
      return {
        ...e,
        date,
        month,
        day: budgetDay(date, month),
        ...(isJoint(e.account) ? { full: e.amount, amount: e.amount * share(e.date.slice(0, 7)) } : {}),
      };
    })
    .filter(e => e.month >= from && e.month <= to);
}
// Three kinds of lines: income, transfers (savings, trading deposits, loans: money moved, neither earned nor spent), expenses (all the rest)
const INCOME_CATS = ['Income', 'IncomeTrading'],
  TRANSFER_CATS = ['PS', 'CS', 'Investment', 'Borrowed'],
  GROUPS = {
    Fixed: ['Rent', 'Bills', 'Subscriptions', 'Debt'],
    Everyday: ['Groceries', 'Transport', 'Health'],
    Leisure: ['Outfood', 'Entertainment', 'Shopping', 'Trip'],
    Occasional: ['Support', 'Taxes'],
    Adjustment: ['Adjustment'],
  };
const groupOf = c => Object.keys(GROUPS).find(g => GROUPS[g].includes(c)) || 'Everyday',
  isBill = e => GROUPS.Fixed.includes(e.category) || (e.category === 'Transport' && (e.full ?? e.amount) >= 30); // a transport pass is a regular payment too
// lines to confirm after the change of categories, see /api/budget/review
db.exec('CREATE TABLE IF NOT EXISTS budget_review(entry_id INTEGER PRIMARY KEY, grp TEXT NOT NULL, suggested TEXT NOT NULL)');
function budgetReview() {
  const share = jointShares(),
    by = new Map();
  for (const r of all('SELECT r.grp, r.suggested, e.* FROM budget_review r JOIN budget_entries e ON e.id = r.entry_id ORDER BY e.date')) {
    const g = by.get(r.grp) || {
      grp: r.grp,
      suggested: r.suggested,
      category: r.category,
      n: 0,
      total: 0,
      min: Infinity,
      max: 0,
      accounts: [],
      label: '',
      from: r.date,
    };
    const v = r.amount * (isJoint(r.account) ? share(r.date.slice(0, 7)) : 1);
    g.n++;
    g.total = round(g.total + v);
    g.min = Math.min(g.min, r.amount);
    g.max = Math.max(g.max, r.amount);
    g.to = r.date;
    g.label ||= r.label || '';
    if (!g.accounts.includes(r.account)) g.accounts.push(r.account);
    by.set(r.grp, g);
  }
  return [...by.values()].sort((a, b) => b.total - a.total);
}
const kindOf = c => (INCOME_CATS.includes(c) ? 'income' : TRANSFER_CATS.includes(c) ? 'transfer' : 'expense');
const total = l => l.reduce((a, e) => a + e.amount, 0);
const daysIn = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
// targets: shares of the income of the month itself, for the whole month (no income target)
const BUDGET_SHARES = { Fixed: 0.35, Everyday: 0.15, Lifestyle: 0.3 },
  LIFESTYLE = ['Leisure', 'Occasional'];
const planFor = income =>
  income > 0
    ? {
        income: round(income),
        savings_rate: 0.2,
        monthly: round(income * 0.8),
        groups: Object.fromEntries(Object.entries(BUDGET_SHARES).map(([g, k]) => [g, round(income * k)])),
        shares: BUDGET_SHARES,
      }
    : null;
const avgIncome = months => {
  const l = months.filter(m => m.income > 0);
  return l.length ? l.reduce((t, m) => t + m.income, 0) / l.length : 0;
};
const planOf = year => {
  const p = get('SELECT * FROM budget_plans WHERE year = ?', Number(year));
  return p ? { ...p, monthly: round((p.income * (1 - p.savings_rate)) / 12) } : null;
};
// bills seen in both previous months (same account and category, amount within 3%) and not entered yet this month
function expectedBills(month, now, m1, m2) {
  const bills = l => l.filter(e => isBill(e) && (e.full ?? e.amount) > 0),
    paid = e => e.full ?? e.amount;
  const same = (a, b) => a.account === b.account && a.category === b.category && Math.abs(paid(a) - paid(b)) <= 0.03 * paid(a);
  const take = (l, e) => {
    const n = l.findIndex(x => same(e, x));
    return n < 0 ? null : l.splice(n, 1)[0];
  };
  const cur = bills(now),
    old = bills(m2),
    share = jointShares()(month),
    out = [];
  for (const e of bills(m1)) {
    const before = take(old, e);
    if (!before || take(cur, e)) continue;
    const dd = +e.date.slice(8),
      cal = dd >= BUDGET_DAY ? monthBefore(month) : month;
    out.push({
      date: cal + '-' + String(Math.min(daysIn(cal), dd)).padStart(2, '0'),
      account: e.account,
      category: e.category,
      label: e.label || before.label,
      paid: paid(e),
      mine: round(paid(e) * (isJoint(e.account) ? share : 1)),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
// every transaction whose category, account, label or amount contains the text; totals of the expenses, my share
function budgetSearch(q, cats) {
  const t = String(q || '')
      .trim()
      .toLowerCase(),
    now = budgetMonthOf(localDate()),
    list =
      t.length < 2
        ? []
        : budgetEntries('').filter(
            e =>
              cats.includes(e.category) ||
              `${e.source === 'regul' ? 'regul' : e.account} ${e.label || ''}`.toLowerCase().includes(t) ||
              Math.abs(e.full ?? e.amount)
                .toFixed(2)
                .startsWith(t),
          );
  const spent = p => round(total(list.filter(e => e.month.startsWith(p) && kindOf(e.category) === 'expense')));
  return {
    n: list.length,
    month: now,
    monthTotal: spent(now),
    yearTotal: spent(now.slice(0, 4)),
    entries: list.slice(0, 40).map(e => ({ ...e, amount: round(e.amount) })),
  };
}
function budgetMonth(month) {
  const entries = budgetEntries(month),
    now = localDate(),
    isNow = month === budgetMonthOf(now),
    days = budgetDays(month),
    day = isNow ? budgetDay(now, month) : days;
  const prev = [];
  for (let m = month, n = 0; n < 3; n++) {
    m = monthBefore(m);
    const l = budgetEntries(m);
    if (l.length) prev.push(l);
  }
  const of = (l, kind) => l.filter(e => kindOf(e.category) === kind),
    exp = of(entries, 'expense'),
    prevExp = prev.map(l => of(l, 'expense'));
  const avg = fn => (prev.length ? round(prevExp.reduce((a, l) => a + total(l.filter(fn)), 0) / prev.length) : null);
  const upTo = (e, d) => e.day <= d;
  const cats = [...new Set([exp, ...prevExp].flat().map(e => e.category))]
    .map(c => {
      const l = exp.filter(e => e.category === c);
      return {
        category: c,
        group: groupOf(c),
        total: round(total(l)),
        n: l.length,
        avg: avg(e => e.category === c),
        avgToDate: avg(e => e.category === c && upTo(e, day)),
      };
    })
    .filter(c => c.n || c.avg)
    .sort((a, b) => b.total - a.total || (b.avg || 0) - (a.avg || 0));
  const income = round(-total(of(entries, 'income'))),
    expenses = round(total(exp)),
    moved = of(entries, 'transfer');
  const pace = Array.from({ length: days }, (_, n) => ({
    date: new Date(Date.parse(budgetStart(month)) + n * 864e5).toISOString().slice(0, 10),
    spent: n < day ? round(total(exp.filter(e => upTo(e, n + 1)))) : null,
    avg: avg(e => upTo(e, n + 1 === days ? 31 : n + 1)),
  }));
  const joint = entries.filter(e => e.full != null), // the plan follows the real income: money borrowed or capital taken back from trading does not raise the budget
    plan = planFor(budgetFlow(+month.slice(0, 4)).months.find(m => m.month === month)?.income ?? income);
  return {
    month,
    isNow,
    day,
    days,
    plan,
    income,
    expenses,
    net: round(income - expenses),
    cash: round(-total(entries)),
    transfers: TRANSFER_CATS.map(c => ({ category: c, total: round(total(moved.filter(e => e.category === c))) })).filter(t => t.total),
    cats,
    pace,
    expected: isNow && prev.length > 1 ? expectedBills(month, entries, prev[0], prev[1]) : [],
    entries: entries.map(e => ({ ...e, kind: kindOf(e.category), amount: round(e.amount) })),
    joint: {
      share: jointShares()(month),
      half: month <= JOINT_HALF_UNTIL,
      full: round(joint.reduce((a, e) => a + e.full, 0)),
      mine: round(total(joint)),
    },
  };
}
function budgetYear(year) {
  const l = budgetEntries(String(year)),
    months = [...new Set(l.map(e => e.month))].sort().map(m => {
      const x = l.filter(e => e.month === m);
      const income = round(-total(x.filter(e => kindOf(e.category) === 'income'))),
        expenses = round(total(x.filter(e => kindOf(e.category) === 'expense')));
      return { month: m, income, expenses, net: round(income - expenses) };
    });
  return {
    year: Number(year),
    months,
    plan: planFor(avgIncome(months)),
    years: all('SELECT DISTINCT substr(date,1,4) y FROM budget_entries ORDER BY y').map(r => Number(r.y)),
  };
}
// ---- Budget flow, month by month: what came in, where it went, and how it compares with the targets.
// Income = salary + the profit part of trading withdrawals. Borrowed money and capital taken back from trading are not income.
// A trading deposit and a withdrawal of the same amount on the same day is an internal swap (profit reinvested): left out.
const FAMILY_OF = { Fixed: 'Fixed', Everyday: 'Everyday', Adjustment: 'Everyday', Leisure: 'Lifestyle', Occasional: 'Lifestyle' };
const familyOf = c => (c === 'PS' || c === 'CS' ? 'Savings' : c === 'Investment' ? 'Trading' : FAMILY_OF[groupOf(c)]);
const TARGETS = { Fixed: 0.35, Everyday: 0.15, Lifestyle: 0.3, Saving: 0.2 }; // 50/30/20: needs (Fixed + Everyday), wants (Lifestyle), Saving = personal savings + trading deposits
const tradeRows = () =>
  all(
    'SELECT date, COALESCE(deposit, 0) dep, COALESCE(capital_withdrawal, 0) cw, COALESCE(profit_withdrawal, 0) pw FROM day_inputs WHERE COALESCE(deposit, 0) <> 0 OR COALESCE(capital_withdrawal, 0) <> 0 OR COALESCE(profit_withdrawal, 0) <> 0',
  );
const isSwap = r => r.dep > 0 && Math.abs(r.dep - r.cw - r.pw) < 0.01;
const near = (a, b, d) => Math.abs(Date.parse(a) - Date.parse(b)) <= d * 864e5;
// per budget line of trading: internal (swap) or, for a withdrawal, the profit share
function tradeLinks() {
  const rows = tradeRows(),
    swaps = rows.filter(isSwap),
    outs = rows.filter(r => !isSwap(r) && r.cw + r.pw > 0),
    links = new Map();
  const l = all(
      "SELECT id, date, amount, category FROM budget_entries WHERE category IN ('Investment', 'IncomeTrading') ORDER BY date, id",
    ),
    used = new Set();
  for (const e of l) {
    if (used.has(e.id)) continue;
    const twin = l.find(
      x =>
        x.id !== e.id &&
        !used.has(x.id) &&
        x.category !== e.category &&
        Math.abs(x.amount + e.amount) < 0.01 &&
        near(x.date, e.date, 3) &&
        Math.sign(e.category === 'Investment' ? e.amount : -e.amount) > 0,
    );
    const swap = swaps.find(r => near(r.date, e.date, 3) && Math.abs(r.dep - Math.abs(e.amount)) <= 1);
    if (twin && swap) {
      used.add(e.id);
      used.add(twin.id);
      links.set(e.id, { internal: true });
      links.set(twin.id, { internal: true });
    }
  }
  for (const e of l)
    if (!links.has(e.id) && e.category === 'IncomeTrading' && e.amount < 0) {
      const r = outs.find(r => near(r.date, e.date, 7) && Math.abs(r.cw + r.pw - -e.amount) <= 0.01 * -e.amount);
      links.set(e.id, { profit: r ? r.pw / (r.cw + r.pw) : 1 });
    }
  return links;
}
function flowOf(month, links) {
  const l = budgetEntries(month),
    r2 = round,
    out = {
      month,
      salary: 0,
      vouchers: 0,
      tradingIncome: 0,
      tradingCapital: 0,
      borrowed: 0,
      internal: 0,
      amex: 0,
      expenses: 0,
      families: { Fixed: 0, Everyday: 0, Lifestyle: 0, Savings: 0, Trading: 0 },
      cats: {},
      daily: Array(budgetDays(month)).fill(0),
    }; // daily: the same expenses, day by day
  for (const e of l) {
    const k = links.get(e.id);
    if (k?.internal) {
      out.internal += Math.abs(e.amount);
      continue;
    }
    if (e.category === 'Income') {
      if (e.account === 'Edenred') out.vouchers -= e.amount;
      else out.salary -= e.amount;
    } // Edenred top-ups: meal vouchers
    else if (e.category === 'IncomeTrading') {
      const p = k ? k.profit : 1;
      out.tradingIncome -= e.amount * p;
      out.tradingCapital -= e.amount * (1 - p);
    } else if (e.category === 'Borrowed') out.borrowed -= e.amount;
    else {
      const f = familyOf(e.category);
      out.families[f] += e.amount;
      out.cats[e.category] = (out.cats[e.category] || 0) + e.amount;
      if (kindOf(e.category) === 'expense') {
        out.expenses += e.amount;
        out.daily[e.day - 1] += e.amount;
        if (e.account === 'Amex') out.amex += e.amount;
      }
    }
  }
  out.families.Trading -= out.tradingCapital; // capital taken back lowers what went to trading
  for (const k of ['salary', 'vouchers', 'tradingIncome', 'tradingCapital', 'borrowed', 'internal', 'amex', 'expenses'])
    out[k] = r2(out[k]);
  for (const k in out.families) out.families[k] = r2(out.families[k]);
  for (const k in out.cats) out.cats[k] = r2(out.cats[k]);
  out.daily = out.daily.map(r2);
  out.income = r2(out.salary + out.vouchers + out.tradingIncome);
  out.out = r2(out.expenses + Math.max(0, out.families.Savings) + Math.max(0, out.families.Trading));
  // money in that is not income: borrowed, savings taken out, capital back from trading (each family is net, so a month that took out more than it put in brings money in)
  out.savingsBack = r2(Math.max(0, -out.families.Savings));
  out.tradingBack = r2(Math.max(0, -out.families.Trading));
  out.extra = r2(out.borrowed + out.savingsBack + out.tradingBack);
  out.result = r2(out.income + out.extra - out.out); // every euro in − every euro out, before the deficit carried in
  out.present = l.length > 0;
  return out;
}
function budgetFlow(year) {
  const links = tradeLinks(),
    nowM = budgetMonthOf(localDate()),
    ids = Array.from({ length: 12 }, (_, n) => `${year}-${String(n + 1).padStart(2, '0')}`).filter(m => m <= nowM);
  // balance after each month; the running month's is real money: cash today − Amex bills not paid yet, and the months before are walked back from it
  const START = '2025-01',
    first = START < `${year}-01` ? START : `${year}-01`,
    chain = [];
  for (let m = first; m <= nowM; m = monthAfter(m)) {
    const f = flowOf(m, links);
    if (f.present || (m === nowM && chain.length)) chain.push(f);
  } // the running month is there from its first day, with nothing in it yet
  const live = liveBalances(),
    last = chain.at(-1),
    anchored = !!(live && last && last.month === nowM);
  if (anchored) {
    let bal = round(live.total - amexOwed());
    for (let k = chain.length - 1; k >= 0; k--) {
      const f = chain[k];
      f.left = bal;
      f.carry = round(bal - f.result);
      bal = f.carry;
    }
  } else {
    let bal = 0;
    for (const f of chain) {
      f.carry = round(bal);
      f.left = round(f.result + f.carry);
      bal = f.left;
    }
  }
  const months = chain.filter(f => ids.includes(f.month));
  if (anchored && months.at(-1)?.month === nowM) Object.assign(months.at(-1), { cash: round(live.total), amexDue: round(amexOwed()) });
  const thisYear = +nowM.slice(0, 4),
    years = all("SELECT DISTINCT substr(date,1,4) y FROM budget_entries WHERE date >= '2025' ORDER BY y")
      .map(r => Number(r.y))
      .filter(y => y < thisYear)
      .concat(thisYear); // this year is always there, even on 1 January with nothing entered
  return { year: Number(year), months, targets: TARGETS, years, now: nowM };
}
// category budgets (monthly amounts); a year without its own uses the last year set, else the median of the last 12 complete months
db.exec(
  'CREATE TABLE IF NOT EXISTS budget_targets(year INTEGER NOT NULL, category TEXT NOT NULL, monthly REAL NOT NULL, PRIMARY KEY (year, category))',
);
const median = l => {
  if (!l.length) return 0;
  const a = [...l].sort((x, y) => x - y),
    n = a.length >> 1;
  return a.length % 2 ? a[n] : (a[n - 1] + a[n]) / 2;
};
function budgetGrid(year) {
  const nowM = budgetMonthOf(localDate()),
    exp = l => l.filter(e => kindOf(e.category) === 'expense');
  const raw = budgetEntries(String(year)).filter(e => e.month <= nowM),
    l = exp(raw),
    has = new Set(raw.map(e => e.month)),
    first = [...has].sort()[0];
  const ids = Array.from({ length: 12 }, (_, n) => `${year}-${String(n + 1).padStart(2, '0')}`);
  const base = [];
  for (let m = `${year}-12` < nowM ? `${year}-12` : monthBefore(nowM), n = 0; n < 12; n++, m = monthBefore(m)) {
    const x = budgetEntries(m);
    if (x.length) base.push(exp(x));
  }
  const saved = get('SELECT MAX(year) y FROM budget_targets WHERE year <= ?', year)?.y ?? null;
  const set = new Map(
    saved ? all('SELECT category, monthly FROM budget_targets WHERE year = ?', saved).map(r => [r.category, r.monthly]) : [],
  );
  const names = [...new Set([...l.map(e => e.category), ...set.keys()])];
  const cats = names
    .map(c => {
      const mine = l.filter(e => e.category === c);
      const suggested = Math.max(0, Math.round(median(base.map(x => total(x.filter(e => e.category === c))))));
      return {
        category: c,
        group: groupOf(c),
        values: ids.map(m => (has.has(m) ? round(total(mine.filter(e => e.month === m))) : null)),
        total: round(total(mine)),
        target: saved ? (set.get(c) ?? 0) : suggested,
        suggested,
      };
    })
    .sort((a, b) => b.total - a.total);
  const inc = [...has].map(m => ({ income: -total(raw.filter(e => e.month === m && kindOf(e.category) === 'income')) }));
  return {
    year,
    saved,
    plan: planFor(avgIncome(inc)),
    cats,
    years: all('SELECT DISTINCT substr(date,1,4) y FROM budget_entries ORDER BY y').map(r => Number(r.y)),
    months: ids.map(m => ({
      month: m,
      end: budgetEnd(m),
      now: m === nowM,
      present: has.has(m),
      counted: !!first && m >= first,
      total: has.has(m) ? round(total(l.filter(e => e.month === m))) : null,
    })),
  };
}
// accounts and categories: the ones used in the last 90 days first
function budgetMeta() {
  const since = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  const list = c =>
    all(
      `SELECT ${c} v, COUNT(*) n, SUM(date >= ?) recent FROM budget_entries WHERE source <> 'regul' AND lower(account) NOT IN ('regul', 'correction', 'rebalance', '?') GROUP BY ${c} HAVING n > 5 OR recent > 0 ORDER BY recent DESC, n DESC`,
      since,
    ).map(r => r.v);
  return {
    groups: {
      ...Object.fromEntries(Object.entries(GROUPS).filter(([g]) => g !== 'Adjustment')),
      Income: INCOME_CATS,
      'Money moved': TRANSFER_CATS,
    },
    toSort: budgetReview().length,
    accounts: [...new Set([...list('account'), ...(liveBalances()?.items || []).map(i => i.account).filter(a => a !== 'Revolut joint')])],
    months: [...new Set(budgetEntries('').map(e => e.month))].sort().reverse(),
  };
}
function readEntry(b) {
  need(isDate(b.date), 'invalid date');
  need(isAmount(b.amount) && Number(b.amount) !== 0, 'invalid amount');
  need(b.account && b.category, 'account and category are required');
  return [b.date, String(b.account), Number(b.amount), String(b.category), text(b.label)];
}

// ---------------------------------------------------------------- bank balances and REGUL
// Cash expected on a statement date = minus every budget entry since CASH_START (income is negative), joint accounts at the
// user's share of the deposits to date. Amex is a credit card: purchases up to the 25th
// included are paid on the last day of the month, later ones at the end of the next month.
// REGUL of the month = expected - real cash: one budget line, rewritten at each update, dated the 1st.
const CASH_START = '2026-11-01',
  AMEX_START = '2026-10-26',
  AMEX_CLOSE = 25;
const monthBefore = m => {
  const [y, n] = m.split('-').map(Number);
  return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`;
};
const monthAfter = m => {
  const [y, n] = m.split('-').map(Number);
  return n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`;
};
const amexDue = date => {
  const m = +date.slice(8, 10) > AMEX_CLOSE ? monthAfter(date.slice(0, 7)) : date.slice(0, 7);
  return `${m}-${daysIn(m)}`;
};
function cashCheck(date, items, createdAt = null, extra = []) {
  const month = budgetMonthOf(date); // the correction goes to the budget month of the statement
  const dep = [...all('SELECT person, amount FROM joint_deposits WHERE date <= ?', date), ...extra];
  const sum = l => l.reduce((a, x) => a + x.amount, 0),
    all_ = sum(dep),
    share = all_ > 0 ? Math.min(1, Math.max(0, sum(dep.filter(d => d.person === 'me')) / all_)) : 0.5;
  let own = 0,
    joint = 0;
  for (const e of all(
    "SELECT date, account, amount, source, created_at FROM budget_entries WHERE date <= ? AND (date >= ? OR source = 'regul')",
    date,
    AMEX_START,
  )) {
    if (e.source === 'regul') {
      if (e.date.slice(0, 7) < month) own += e.amount;
      continue;
    }
    if (e.account === 'Amex') {
      if (e.date >= AMEX_START && amexDue(e.date) <= date) own += e.amount;
      continue;
    }
    if (e.date < CASH_START) continue;
    if (createdAt && e.date === date && e.created_at > createdAt) continue; // entered the same day, after the statement
    if (isJoint(e.account)) joint += e.amount;
    else own += e.amount;
  }
  const total = items.reduce((a, i) => a + i.amount * (i.joint ? share : 1), 0),
    expected = -own - share * joint;
  return { date, month, share, total, expected, regul: round(expected - total) };
}
function writeRegul(c, snapshotId) {
  run("DELETE FROM budget_entries WHERE source = 'regul' AND substr(date,1,7) = ?", c.month);
  const id = c.regul
    ? Number(
        run(
          "INSERT INTO budget_entries(date, account, amount, category, label, source) VALUES (?,'REGUL',?,'Adjustment',?,'regul')",
          c.month + '-01',
          c.regul,
          `Balance adjustment ${c.month.slice(5)}/${c.month.slice(0, 4)}`,
        ).lastInsertRowid,
      )
    : null;
  run('UPDATE balance_snapshots SET total = ?, expected = ?, recap_id = ? WHERE id = ?', c.total, c.expected, id, snapshotId);
}
const lastStatement = () => get('SELECT * FROM balance_snapshots ORDER BY date DESC, id DESC LIMIT 1');
// after a budget or deposit change: the last statement's REGUL follows
function refreshRegul() {
  const s = lastStatement();
  if (!s || s.date < CASH_START) return;
  const c = cashCheck(s.date, all('SELECT * FROM balance_items WHERE snapshot_id = ?', s.id), s.created_at);
  if (Math.abs(c.expected - s.expected) > 0.004 || Math.abs(c.total - s.total) > 0.004) writeRegul(c, s.id);
}
// Balances now = last statement minus what was entered after it: dated later, or the same day but typed in afterwards.
// An older expense is already in the bank's figure: it only changes REGUL.
// Amex purchases change nothing until the payment day, then the whole bill leaves the account that pays it.
const cardOf = account => (account === 'Revolut' ? 'Revolut joint' : account);
const amexAccount = () => get("SELECT value FROM settings WHERE key = 'amex_account'")?.value || null;
// bills not paid yet: the running cycle, and after the 25th the closed one first
// Amex bills not paid yet: a debt until their payment day
const amexOwed = () => amexBills().bills.reduce((a, b) => a + b.amount, 0);
function amexBills() {
  const today = localDate(),
    by = new Map(),
    cur = amexDue(today);
  if (cur > today) by.set(cur, { due: cur, amount: 0, n: 0 });
  for (const e of all("SELECT date, amount FROM budget_entries WHERE account = 'Amex' AND date >= ? AND date <= ?", AMEX_START, today)) {
    const due = amexDue(e.date);
    if (due <= today) continue;
    const b = by.get(due) || { due, amount: 0, n: 0 };
    b.amount += e.amount;
    b.n++;
    by.set(due, b);
  }
  return {
    account: amexAccount(),
    bills: [...by.values()]
      .sort((a, b) => a.due.localeCompare(b.due))
      .map(b => ({ ...b, amount: round(b.amount), closes: `${b.due.slice(0, 7)}-${AMEX_CLOSE}` })),
  };
}
function liveBalances() {
  const s = lastStatement();
  if (!s) return null;
  const items = all('SELECT account, amount, joint FROM balance_items WHERE snapshot_id = ?', s.id).map(i => ({
    ...i,
    base: i.amount,
    moved: 0,
  }));
  for (const e of all(
    "SELECT account, amount FROM budget_entries WHERE source <> 'regul' AND date <= ? AND (date > ? OR (date = ? AND created_at > ?))",
    localDate(),
    s.date,
    s.date,
    s.created_at,
  )) {
    const i = items.find(x => x.account === cardOf(e.account)) || items.find(x => x.account === e.account);
    if (i) i.moved -= e.amount;
  }
  const payer = items.find(i => i.account === amexAccount());
  if (payer)
    for (const e of all(
      "SELECT date, amount FROM budget_entries WHERE account = 'Amex' AND date >= ? AND date <= ?",
      AMEX_START,
      localDate(),
    )) {
      const d = amexDue(e.date);
      if (d > s.date && d <= localDate()) payer.moved -= e.amount;
    }
  const dep = all('SELECT person, amount FROM joint_deposits WHERE date <= ?', localDate()),
    sum = l => l.reduce((a, d) => a + d.amount, 0),
    t = sum(dep),
    share = t > 0 ? Math.min(1, Math.max(0, sum(dep.filter(d => d.person === 'me')) / t)) : 0.5;
  for (const i of items) {
    i.moved = round(i.moved);
    i.amount = round(i.base + i.moved);
  }
  return { date: s.date, items, share, total: items.reduce((a, i) => a + i.amount * (i.joint ? share : 1), 0) };
}
function alerts() {
  const list = [],
    now = localDate(),
    month = budgetMonthOf(now);
  // the next Amex bill, two weeks ahead, against the account that pays it
  const ax = amexBills(),
    bill = ax.bills.find(b => b.amount > 0),
    payer = liveBalances()?.items.find(i => i.account === ax.account);
  if (bill && payer && payer.amount < bill.amount && (Date.parse(bill.due) - Date.parse(now)) / 864e5 <= 14)
    list.push({ type: 'amex', level: 'warn', due: bill.due, amount: bill.amount, account: payer.account, balance: payer.amount });
  // unrealised loss, from three quarters of the first alert level
  const k = overview().kpi;
  if (k.latentShare >= k.alertWarn * 0.75)
    list.push({
      type: 'loss',
      level: k.latentShare >= k.alertCrit ? 'crit' : 'warn',
      share: k.latentShare,
      alert: k.latentShare >= k.alertWarn ? k.alertCrit : k.alertWarn,
    });
  // this month: the whole budget, then the groups (same rule as the rings of the Budget page)
  const mo = budgetMonth(month),
    gr = budgetGrid(Number(month.slice(0, 4)));
  if (mo.plan && mo.expenses > mo.plan.monthly) list.push({ type: 'budget', level: 'crit', over: round(mo.expenses - mo.plan.monthly) });
  for (const g of Object.keys(GROUPS)) {
    if (g === 'Adjustment') continue;
    const spent = total2(
        mo.cats.filter(c => c.group === g),
        'total',
      ),
      target = total2(
        gr.cats.filter(c => c.group === g),
        'target',
      );
    if ((gr.saved || target >= 20) && spent - target > 20)
      list.push({ type: 'group', level: 'warn', group: g, over: round(spent - target) });
  }
  return list;
}
const total2 = (l, k) => l.reduce((a, x) => a + x[k], 0);
// a savepoint, not BEGIN: the import of the iPhone entries already runs inside a transaction
function tx(fn) {
  db.exec('SAVEPOINT tx');
  try {
    const r = fn();
    db.exec('RELEASE tx');
    return r;
  } catch (e) {
    db.exec('ROLLBACK TO tx; RELEASE tx');
    throw e;
  }
}
function readDeposit(b) {
  const n = Number(b.amount);
  need(isDate(b.date) && b.date <= localDate(), 'invalid date');
  need(b.person === 'me' || b.person === 'other', 'who paid?');
  need(isAmount(b.amount) && n !== 0, 'invalid amount');
  return [b.date, b.person, round(n)];
}
function readStatement(b) {
  const last = lastStatement();
  need(isDate(b.date) && b.date <= localDate(), 'invalid date');
  need(!last || b.date >= last.date, `the date must be ${last?.date} or later`);
  need(Array.isArray(b.items) && b.items.length, 'no account');
  const items = b.items.map(i => {
    need(i?.account && isAmount(i.amount), `invalid amount for ${i?.account}`);
    return { account: String(i.account), amount: Number(i.amount), joint: i.joint ? 1 : 0 };
  });
  const extra = [
    ['me', b.depositMe],
    ['other', b.depositOther],
  ]
    .filter(([, v]) => v !== '' && v != null && Number(v) !== 0)
    .map(([person, v]) => {
      need(isAmount(v), 'invalid deposit');
      return { person, amount: Number(v) };
    });
  return { date: b.date, items, extra };
}

// ---------------------------------------------------------------- patrimoine
// one line per day, so that each month closes by itself on its last recorded day
db.exec(
  'CREATE TABLE IF NOT EXISTS networth_daily(date TEXT PRIMARY KEY, trading REAL NOT NULL, savings REAL NOT NULL, cash REAL NOT NULL, debt REAL NOT NULL)',
);
const netWorthNow = () => {
  const k = overview().kpi,
    d = get('SELECT id FROM debt_snapshots ORDER BY date DESC, id DESC LIMIT 1');
  const v = {
    trading: k.realtime || 0,
    savings: round(get("SELECT COALESCE(SUM(amount), 0) s FROM budget_entries WHERE category = 'PS' AND date <= ?", localDate()).s),
    cash: round(liveBalances()?.total || 0),
    debt: round((d ? get('SELECT COALESCE(SUM(remaining), 0) s FROM debt_items WHERE snapshot_id = ?', d.id).s : 0) + amexOwed()),
  };
  return { ...v, total: round(v.trading + v.savings + v.cash), unrealised: k.unrealised, equity: k.equity || 0, capital: k.capital };
};
function recordNetWorth() {
  const n = netWorthNow();
  run(
    'INSERT INTO networth_daily(date, trading, savings, cash, debt) VALUES (?,?,?,?,?) ON CONFLICT(date) DO UPDATE SET trading = excluded.trading, savings = excluded.savings, cash = excluded.cash, debt = excluded.debt',
    localDate(),
    n.trading,
    n.savings,
    n.cash,
    n.debt,
  );
  return n;
}
// closed months: the Excel positions (couple savings are not part of its net worth), then the last day recorded in each month
function recordedMonths() {
  const now = localDate().slice(0, 7),
    out = new Map();
  for (const r of all('SELECT * FROM networth_daily WHERE date < ? ORDER BY date', now))
    out.set(r.date.slice(0, 7), {
      month: r.date.slice(0, 7),
      trading: r.trading,
      savings: r.savings,
      cash: r.cash,
      debt: r.debt,
      total: round(r.trading + r.savings + r.cash),
    });
  for (const r of all('SELECT month, data FROM excel_situ_snapshot WHERE month < ?', now)) {
    const d = safeJson(r.data);
    if (d.netWorth != null)
      out.set(r.month, {
        month: r.month,
        trading: d.equity ?? 0,
        savings: round(d.ps || 0),
        cash: round(d.cash ?? 0),
        debt: round(d.debt ?? 0),
        total: round(d.netWorth),
      });
  }
  return [...out.values()].sort((a, b) => a.month.localeCompare(b.month));
}
// Day by day since May 2025 (before, the entries do not explain the cash of the Excel positions).
// Trading: daily equity. Savings: the PS entries. Debts: the last known figure.
// Cash: known at each month end (Excel, to Oct 2026), then at each bank statement, and today. In between it follows the
// entries, and what they do not explain is spread evenly over the days.
const DAILY_FROM = '2025-04-30',
  nextDay = d => {
    const t = new Date(d + 'T12:00:00Z');
    t.setUTCDate(t.getUTCDate() + 1);
    return t.toISOString().slice(0, 10);
  };
function netWorthDaily() {
  const today = localDate(),
    now = netWorthNow(),
    share = jointShares(),
    hist = recordedMonths();
  const known = new Map(hist.filter(h => h.month < CASH_START.slice(0, 7)).map(h => [`${h.month}-${daysIn(h.month)}`, h.cash]));
  // what is typed in after a statement on the same day is on top of it, as in liveBalances: otherwise it would be spread over the next days, and a closed month
  // would keep moving. Before the 23rd of Dec 2026, only for a pay: those days keep their figures.
  for (const b of all('SELECT date, total, created_at FROM balance_snapshots WHERE date >= ? ORDER BY date, id', CASH_START))
    known.set(
      b.date,
      b.total -
        all(
          "SELECT account, amount FROM budget_entries WHERE source <> 'regul' AND (category = 'Income' OR date >= ?) AND account <> 'Amex' AND date = ? AND created_at > ?",
          budgetEnd(CLOSE_FROM),
          b.date,
          b.created_at,
        ).reduce((a, e) => a + e.amount * (isJoint(e.account) ? share(b.date.slice(0, 7)) : 1), 0),
    );
  known.set(today, now.cash);
  const flow = new Map(),
    save = new Map(),
    add = (m, d, v) => m.set(d, (m.get(d) || 0) + v);
  for (const e of all("SELECT date, account, amount, category FROM budget_entries WHERE source <> 'regul' AND date <= ?", today)) {
    if (e.category === 'PS') add(save, e.date, e.amount);
    const mine = -e.amount * (isJoint(e.account) ? share(e.date.slice(0, 7)) : 1);
    if (e.account !== 'Amex') {
      add(flow, e.date, mine);
      continue;
    }
    // Amex: Excel counted it on the day of the purchase; since the bank balances, it counts on the payment day
    if (e.date < CASH_START) add(flow, e.date, mine);
    if (e.date >= AMEX_START) add(flow, amexDue(e.date), mine);
  }
  const cash = new Map(),
    marks = [...known.keys()].filter(d => d >= DAILY_FROM).sort();
  if (!marks.length) return [];
  cash.set(marks[0], known.get(marks[0]));
  for (let i = 1; i < marks.length; i++) {
    const days = [];
    for (let d = nextDay(marks[i - 1]); d <= marks[i]; d = nextDay(d)) days.push(d);
    const from = known.get(marks[i - 1]),
      rest = known.get(marks[i]) - from - days.reduce((a, d) => a + (flow.get(d) || 0), 0);
    let v = from;
    days.forEach(d => {
      v += (flow.get(d) || 0) + rest / days.length;
      cash.set(d, v);
    });
  }
  // loans: the Excel month ends, then each debt statement. Amex: each purchase is owed from its day until the bill is paid.
  const lastExcel = get('SELECT MAX(month) m FROM excel_situ_snapshot')?.m || '0000-00',
    debts = new Map(hist.filter(h => h.month <= lastExcel).map(h => [`${h.month}-${daysIn(h.month)}`, h.debt]));
  const amex = new Map();
  for (const e of all("SELECT date, amount FROM budget_entries WHERE account = 'Amex' AND date >= ? AND date <= ?", AMEX_START, today)) {
    add(amex, e.date, e.amount);
    add(amex, amexDue(e.date), -e.amount);
  }
  let owed = [...amex].filter(([d]) => d < marks[0]).reduce((a, [, v]) => a + v, 0);
  for (const r of all(
    'SELECT d.date, SUM(i.remaining) s FROM debt_snapshots d JOIN debt_items i ON i.snapshot_id = d.id WHERE substr(d.date,1,7) > ? GROUP BY d.id ORDER BY d.date, d.id',
    lastExcel,
  ))
    debts.set(r.date, r.s);
  const eq = equitySeries(),
    dk = [...debts.keys()].sort(),
    out = [];
  let k = -1,
    j = -1,
    sv = [...save].filter(([d]) => d < marks[0]).reduce((a, [, v]) => a + v, 0);
  for (let d = marks[0]; d <= today; d = nextDay(d)) {
    while (k + 1 < eq.length && eq[k + 1].date <= d) k++;
    while (j + 1 < dk.length && dk[j + 1] <= d) j++;
    sv += save.get(d) || 0;
    owed += amex.get(d) || 0;
    const t = eq[k]?.RT || 0,
      c = cash.get(d);
    out.push({
      date: d,
      trading: t,
      savings: round(sv),
      cash: round(c),
      debt: j < 0 && Math.abs(owed) < 0.005 ? null : round((j < 0 ? 0 : debts.get(dk[j])) + owed),
      total: round(t + sv + c),
    });
  }
  Object.assign(out.at(-1), { trading: now.trading, savings: now.savings, cash: now.cash, debt: now.debt, total: now.total });
  return out;
}
// A closed month is always worth what it was on its last day: an Excel line written before the end of the month,
// or a month whose last day was never opened, would compare with the wrong figure. Debts keep the recorded figure.
function netWorthHistory(daily = netWorthDaily()) {
  const now = localDate().slice(0, 7),
    out = new Map(recordedMonths().map(h => [h.month, h]));
  for (const r of daily) {
    const m = r.date.slice(0, 7);
    if (m < now && r.date === `${m}-${daysIn(m)}`)
      out.set(m, {
        month: m,
        trading: r.trading,
        savings: r.savings,
        cash: r.cash,
        debt: out.get(m)?.debt ?? r.debt ?? 0,
        total: round(r.trading + r.savings + r.cash),
      });
  }
  return [...out.values()].sort((a, b) => a.month.localeCompare(b.month));
}
// what moved between two dates (Net worth, click on a day or a month): budget entries at your share, trading account moves
function wealthMoves(from, to) {
  need(isDate(from) && isDate(to) && from <= to, 'invalid dates');
  const share = jointShares();
  const entries = all(
    "SELECT date, account, amount, category, label FROM budget_entries WHERE source <> 'regul' AND date >= ? AND date <= ? ORDER BY date, id",
    from,
    to,
  ).map(e => ({
    date: e.date,
    account: e.account,
    category: e.category,
    label: e.label || '',
    mine: round(e.amount * (isJoint(e.account) ? share(e.date.slice(0, 7)) : 1)),
  }));
  const trades = tradeRows()
    .filter(t => t.date >= from && t.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
  return { from, to, entries, trades };
}
// Goals (Net worth): savings goals and, per debt, the monthly payment and yearly rate typed by the user. Kept in settings as JSON.
const goals = () => {
  const g = safeJson(get("SELECT value FROM settings WHERE key = 'goals'")?.value || '') || {};
  return { savings: g.savings || [], loans: g.loans || {} };
};
// last payment whose label names the debt (Budget, category Loans)
const loanPayments = () =>
  Object.fromEntries(
    all(
      "SELECT label, amount FROM budget_entries WHERE category = 'Debt' AND amount > 0 AND TRIM(COALESCE(label, '')) <> '' AND date <= ? ORDER BY date, id",
      localDate(),
    ).map(r => [r.label.trim().toLowerCase(), r.amount]),
  );
function saveGoals(b) {
  need(Array.isArray(b.savings) && b.savings.length <= 20, 'invalid goals');
  need(b.loans && typeof b.loans === 'object' && !Array.isArray(b.loans), 'invalid payments');
  const savings = b.savings.map(g => {
    const name = String(g.name || '')
        .trim()
        .slice(0, 60),
      amount = Number(g.amount);
    need(name, 'name missing for the goal');
    need(isAmount(g.amount) && amount > 0, `invalid amount for ${name}`);
    need(isDate(g.date), `invalid date for ${name}`);
    return { name, amount: round(amount), date: g.date };
  });
  const val = (v, max, what) => {
    if (v === '' || v == null) return null;
    const n = Number(v);
    need(Number.isFinite(n) && n >= 0 && n <= max, `invalid ${what}`);
    return n;
  };
  const loans = {};
  for (const [k, v] of Object.entries(b.loans)) {
    const pay = val(v?.pay, 1e6, `payment for ${k}`),
      rate = val(v?.rate, 100, `rate for ${k}`);
    if (pay != null || rate != null) loans[k] = { pay, rate };
  }
  run(
    "INSERT INTO settings(key, value) VALUES ('goals', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    JSON.stringify({ savings, loans }),
  );
  return goals();
}
// Month by month, cash, savings and debts close with the budget month, on the 23rd: what comes in or goes out from the 24th on is for the month after. Trading
// goes to the end of the calendar month. From Dec 2026 on: the months closed before keep their figures. null = not closed yet.
const CLOSE_FROM = '2026-12',
  closeOf = (daily, m) => {
    const r = m < CLOSE_FROM || localDate() <= budgetEnd(m) ? null : daily.find(d => d.date === budgetEnd(m));
    return r ? { cash: r.cash, savings: r.savings, ...(r.debt == null ? {} : { debt: r.debt }) } : null;
  };
function wealth() {
  const { unrealised, ...now } = recordNetWorth(),
    daily = netWorthDaily();
  const snaps = all('SELECT * FROM balance_snapshots ORDER BY date DESC, id DESC');
  const items = all('SELECT * FROM balance_items');
  const debts = all('SELECT * FROM debt_snapshots ORDER BY date DESC, id DESC');
  const ditems = all('SELECT * FROM debt_items');
  return {
    now,
    unrealised,
    close: closeOf(daily, localDate().slice(0, 7)),
    goals: goals(),
    loanPayments: loanPayments(),
    history: netWorthHistory(daily).map(h => ({ ...h, close: closeOf(daily, h.month) })),
    live: liveBalances(),
    amex: amexBills(),
    savingsMoves: all(
      "SELECT date, amount FROM budget_entries WHERE category = 'PS' AND amount <> 0 AND date <= ? ORDER BY date DESC, id DESC LIMIT 5",
      localDate(),
    ),
    balances: snaps.map(s => ({ ...s, items: items.filter(i => i.snapshot_id === s.id) })),
    debts: debts.map(s => ({
      ...s,
      items: ditems.filter(i => i.snapshot_id === s.id),
      total: round(ditems.filter(i => i.snapshot_id === s.id).reduce((a, i) => a + i.remaining, 0)),
    })),
    joint: all('SELECT * FROM joint_deposits ORDER BY date DESC, id DESC'),
    thirdParty: all('SELECT * FROM third_party_deposits ORDER BY date DESC'),
    taxes: all('SELECT * FROM tax_payments ORDER BY year DESC'),
  };
}

// What the joint accounts held at the end of each of these days (since CASH_START). Every statement is taken as it is; between two of them the
// deposits and the expenses do the rest, and before the first one they are undone. After the last one: liveBalances, where deposits wait for the next update.
function jointLeft(dates) {
  const st = all(
      `SELECT s.date, s.created_at, SUM(i.amount) amount FROM balance_snapshots s JOIN balance_items i ON i.snapshot_id = s.id
       WHERE i.joint = 1 GROUP BY s.id ORDER BY s.date, s.id`,
    ),
    today = localDate();
  if (!st.length) return [];
  const spent = all(
      "SELECT date, account, amount, created_at FROM budget_entries WHERE source <> 'regul' AND date >= ? AND date <= ?",
      CASH_START,
      today,
    ).filter(e => isJoint(e.account)),
    paid = all('SELECT date, amount FROM joint_deposits WHERE date >= ? AND date <= ?', CASH_START, today),
    sum = (l, ok) => l.reduce((t, x) => t + (ok(x) ? x.amount : 0), 0),
    left = [];
  for (const date of dates) {
    const s = st.findLast(x => x.date <= date);
    let v;
    if (!s)
      v = st[0].amount + sum(spent, e => e.date > date && e.date <= st[0].date) - sum(paid, d => d.date > date && d.date <= st[0].date);
    else {
      const next = st.find(x => x.date > s.date),
        on = to =>
          s.amount -
          sum(spent, e => e.date <= to && (e.date > s.date || (e.date === s.date && e.created_at > s.created_at))) +
          (next ? sum(paid, d => d.date > s.date && d.date <= to) : 0);
      v = on(date);
      if (next) {
        // a few euros forgotten between two statements: spread over the days. A big gap is money that arrived at once: it stays a step
        const end = st.findLast(x => x.date === next.date),
          gap = end.amount - on(end.date);
        if (Math.abs(gap) < 100) v += (gap * (Date.parse(date) - Date.parse(s.date))) / (Date.parse(end.date) - Date.parse(s.date));
      }
    }
    left.push(round(v));
  }
  return left;
}
// The joint account seen by both: whole amounts (not one's share) and nothing personal. Months since each one's deposits count.
function jointMonth(month) {
  const now = budgetMonthOf(localDate()),
    months = [];
  for (let m = monthAfter(JOINT_HALF_UNTIL); m <= now; m = monthAfter(m)) months.push(m);
  if (!month) month = months.at(-1);
  need(months.includes(month), 'invalid month');
  const cats = new Map(),
    end = month === now ? localDate() : budgetEnd(month);
  for (const e of all('SELECT account, amount, category FROM budget_entries WHERE date BETWEEN ? AND ?', budgetStart(month), end))
    if (isJoint(e.account) && kindOf(e.category) === 'expense') cats.set(e.category, (cats.get(e.category) || 0) + e.amount);
  const list = [...cats]
    .map(([category, total]) => ({ category, group: groupOf(category), total: round(total) }))
    .sort((a, b) => b.total - a.total);
  const deposits = all('SELECT date, person, amount FROM joint_deposits WHERE date <= ? ORDER BY date DESC, id DESC', end),
    paid = p => round(deposits.filter(d => (p === 'me' ? d.person === 'me' : d.person !== 'me')).reduce((a, d) => a + d.amount, 0));
  const live = month === now ? liveBalances()?.items.filter(i => i.joint) : null; // the balance is only known today
  // the income of month M: my deposits from the 24th of M-1 to the 23rd of M, the other's from the 3rd of M-1 to the 2nd of M; later ones count for the next month
  const span = (a, b) => ({ from: `${monthBefore(month)}-${a}`, to: `${month}-${b}` }),
    mine = span('24', '23'),
    theirs = span('03', '02'),
    of = (me, ok) => round(deposits.filter(d => (d.person === 'me') === me && ok(d.date)).reduce((a, d) => a + d.amount, 0));
  const inMe = of(true, x => x >= mine.from && x <= mine.to),
    inOther = of(false, x => x >= theirs.from && x <= theirs.to);
  const income = {
    mine,
    theirs,
    total: round(inMe + inOther),
    me: inMe,
    other: inOther,
    next: month === now ? round(of(true, x => x > mine.to) + of(false, x => x > theirs.to)) : 0,
  };
  const left = live?.length ? round(live.reduce((a, i) => a + i.amount, 0)) : null,
    ends = jointLeft(months.map(m => (m === now ? localDate() : budgetEnd(m)))).map((v, i) => ({ month: months[i], v })); // one point a month
  if (left != null && ends.length) ends.at(-1).v = left;
  return {
    month,
    months,
    ends,
    cats: list,
    total: round(list.reduce((a, c) => a + c.total, 0)),
    me: paid('me'),
    other: paid('other'),
    left,
    income,
    deposits,
  };
}

// Mouvements d'argent : dépôts / retraits du compte de trading, versements sur le compte joint, dépôts de tiers
function movements(limit, account) {
  const out = [];
  for (const r of tradeRows()) {
    if (isSwap(r)) continue; // profit withdrawn and put back the same day: an internal swap
    if (r.dep) out.push({ date: r.date, account: 'Trading', type: r.dep > 0 ? 'Deposit' : 'Withdrawal', amount: r.dep });
    if (r.cw) out.push({ date: r.date, account: 'Trading', type: 'Capital withdrawal', amount: -r.cw });
    if (r.pw) out.push({ date: r.date, account: 'Trading', type: 'Profit withdrawal · trading income', amount: -r.pw });
  }
  for (const r of all('SELECT date, person, amount FROM joint_deposits'))
    out.push({ date: r.date, account: 'Joint account', type: r.person === 'me' ? 'Deposit (me)' : 'Deposit (Partner)', amount: r.amount });
  for (const r of all('SELECT date, amount FROM third_party_deposits'))
    out.push({ date: r.date, account: 'Third party', type: 'Deposit', amount: r.amount });
  return out
    .filter(m => !account || m.account === account)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

// ---------------------------------------------------------------- Plus500
function plus500() {
  return {
    byInstrument: all(
      'SELECT instrument, COUNT(*) n, ROUND(SUM(net),2) net, ROUND(AVG(net),2) avg, SUM(net > 0) wins, ROUND(SUM(overnight),2) overnight, ROUND(AVG(duration_min)/60,1) hours FROM plus500_positions GROUP BY instrument ORDER BY n DESC',
    ),
    byMonth: all('SELECT substr(close_time,1,7) month, COUNT(*) n, ROUND(SUM(net),2) net FROM plus500_positions GROUP BY 1 ORDER BY 1'),
    recent: all('SELECT * FROM plus500_positions ORDER BY close_time DESC LIMIT 300'),
  };
}

// ---------------------------------------------------------------- HTTP
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const isDate = s => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}; // 2026-02-31 is refused
const num = v => (v === '' || v == null ? null : Number(v));
class HttpError extends Error {
  constructor(code, msg) {
    super(msg);
    this.code = code;
  }
}
const need = (cond, msg) => {
  if (!cond) throw new HttpError(400, msg);
};
// an amount anyone could really type: a figure far beyond is a slip of the finger, and would break every page
const isAmount = v => v !== '' && v != null && typeof v !== 'object' && Math.abs(Number(v)) <= 1e7;
const text = v => (v == null || v === '' || typeof v === 'object' ? null : String(v));
// trades, days and positions belong to the past: tomorrow is allowed, for a phone in another time zone
const isPast = d => isDate(d) && Date.parse(d) <= Date.now() + 36 * 36e5;
// an entry price with a missing or extra digit
const isPrice = (instrument, v) => {
  const now = get('SELECT q.price p FROM instruments i JOIN quotes q ON q.symbol = i.quote_symbol WHERE i.id = ?', instrument)?.p;
  return isAmount(v) && Number(v) > 0 && !(now > 0 && (v > now * 5 || v < now / 5));
};

async function body(req) {
  let s = '';
  for await (const c of req) {
    s += c;
    if (s.length > 1e6) throw new HttpError(413, 'payload too large');
  }
  let v;
  try {
    v = s ? JSON.parse(s) : {};
  } catch {
    throw new HttpError(400, 'invalid request');
  }
  need(v && typeof v === 'object', 'invalid request');
  return v;
}

let sync = null; // with the iPhone, when config.json has "syncDir"
const routes = [
  [
    'GET',
    /^\/api\/overview$/,
    () => {
      recordAuto();
      return overview();
    },
  ],
  ['GET', /^\/api\/performance$/, (_, q) => performance(q.get('from'), q.get('to'))],
  ['GET', /^\/api\/journal\/(day|week|month|year)$/, (_, q, m) => journal(m[1], Math.min(Number(q.get('limit') || 400), 5000))],
  [
    'GET',
    /^\/api\/trades$/,
    (_, q) => {
      const from = q.get('from') || '0000',
        to = q.get('to') || '9999',
        limit = Math.min(Number(q.get('limit') || 500), 5000);
      return all(
        'SELECT * FROM trades WHERE superseded_by IS NULL AND date >= ? AND date <= ? ORDER BY date DESC, id DESC LIMIT ?',
        from,
        to,
        limit,
      );
    },
  ],
  [
    'POST',
    /^\/api\/trades$/,
    async req => {
      const b = await body(req);
      need(isPast(b.date), 'invalid date');
      need(isAmount(b.amount), 'invalid amount');
      const r = run(
        "INSERT INTO trades(date, amount, instrument, source) VALUES (?,?,?, 'manual')",
        b.date,
        Number(b.amount),
        text(b.instrument),
      );
      return { id: Number(r.lastInsertRowid) };
    },
  ],
  [
    'DELETE',
    /^\/api\/trades\/(\d+)$/,
    (_, __, m) => {
      const r = run("DELETE FROM trades WHERE id = ? AND source = 'manual'", Number(m[1]));
      need(r.changes, 'only manually entered trades can be deleted');
      return { ok: true };
    },
  ],
  ['GET', /^\/api\/day-inputs$/, () => all('SELECT * FROM day_inputs ORDER BY date DESC LIMIT 400')],
  [
    'GET',
    /^\/api\/day-inputs\/(\d{4}-\d{2}-\d{2})$/,
    (_, __, m) => {
      const cur = get('SELECT * FROM day_inputs WHERE date = ?', m[1]);
      const lastZ = get(
        `SELECT z, date FROM (SELECT unrealised_loss z, date, 1 hand FROM day_inputs WHERE unrealised_loss IS NOT NULL UNION ALL SELECT value, date, 0 FROM unrealised_auto)
      WHERE date <= ? ORDER BY date DESC, hand DESC LIMIT 1`,
        m[1],
      );
      const auto = m[1] === localDate() ? autoUnrealised() : null; // today: empty = follow the positions
      return {
        date: m[1],
        current: cur || null,
        carriedUnrealised: auto ?? lastZ?.z ?? 0,
        carriedFrom: auto != null ? 'positions' : lastZ?.date || null,
      };
    },
  ],
  [
    'PUT',
    /^\/api\/day-inputs\/(\d{4}-\d{2}-\d{2})$/,
    async (req, _, m) => {
      const b = await body(req);
      need(isPast(m[1]), 'invalid date');
      for (const [k, t] of [
        ['deposit', 'deposit'],
        ['capital_withdrawal', 'capital withdrawal'],
        ['profit_withdrawal', 'profit withdrawal'],
        ['unrealised_loss', 'open loss'],
      ])
        need(num(b[k]) == null || isAmount(b[k]), `invalid ${t}`);
      run(
        `INSERT INTO day_inputs(date, deposit, capital_withdrawal, profit_withdrawal, unrealised_loss, note, source) VALUES (?,?,?,?,?,?,'manual')
         ON CONFLICT(date) DO UPDATE SET deposit=excluded.deposit, capital_withdrawal=excluded.capital_withdrawal, profit_withdrawal=excluded.profit_withdrawal,
         unrealised_loss=excluded.unrealised_loss, note=excluded.note`,
        m[1],
        num(b.deposit) || 0,
        num(b.capital_withdrawal) || 0,
        num(b.profit_withdrawal) || 0,
        num(b.unrealised_loss),
        text(b.note),
      );
      return { ok: true };
    },
  ],
  ['GET', /^\/api\/positions$/, () => positionsView()],
  [
    'POST',
    /^\/api\/positions$/,
    async req => {
      const b = await body(req);
      need(get('SELECT 1 FROM instruments WHERE id = ?', String(b.instrument || '')), 'unknown instrument');
      need(isPast(b.open_date), 'invalid date');
      need(Number(b.qty) > 0 && Number(b.qty) <= 1e5, 'invalid quantity');
      need(isPrice(b.instrument, b.entry_price), 'invalid price: check it');
      need(Number.isInteger(Number(b.level || 0)) && Math.abs(Number(b.level || 0)) <= 1e4, 'invalid level');
      const r = run(
        'INSERT INTO positions(instrument, level, qty, open_date, entry_price) VALUES (?,?,?,?,?)',
        b.instrument,
        Number(b.level || 0),
        Number(b.qty),
        b.open_date,
        Number(b.entry_price),
      );
      return { id: Number(r.lastInsertRowid) };
    },
  ],
  [
    'POST',
    /^\/api\/positions\/(\d+)\/close$/,
    async (req, _, m) => {
      const b = await body(req);
      need(isPast(b.date), 'invalid date');
      const p = get('SELECT * FROM positions WHERE id = ? AND closed_date IS NULL', Number(m[1]));
      need(p, 'position not found or already closed');
      db.exec('SAVEPOINT close_position'); // a savepoint: an iPhone entry is already inside a transaction
      try {
        run('UPDATE positions SET closed_date = ? WHERE id = ?', b.date, p.id);
        if (b.pnl !== '' && b.pnl != null) {
          need(isAmount(b.pnl), 'invalid P/L');
          run("INSERT INTO trades(date, amount, instrument, source) VALUES (?,?,?,'manual')", b.date, Number(b.pnl), p.instrument);
        }
        db.exec('RELEASE close_position');
      } catch (e) {
        db.exec('ROLLBACK TO close_position; RELEASE close_position');
        throw e;
      }
      return { ok: true };
    },
  ],
  // margin of 1 position at the reference price, as Plus500 shows it: sets € per point for margins and P/L
  [
    'PUT',
    /^\/api\/instruments\/([A-Z]+)\/margin$/,
    async (req, _, m) => {
      const b = await body(req);
      const v = Number(b.margin);
      need(v > 0 && v <= 1e6, 'invalid margin');
      need(get('SELECT 1 FROM instruments WHERE id = ?', m[1]), 'unknown instrument');
      run('UPDATE instruments SET ref_margin = ?, ref_qty = 1 WHERE id = ?', v, m[1]);
      return { ok: true };
    },
  ],
  // stress setting: % fall from the ATH for indices (e.g. 25), price for oil (e.g. 120)
  [
    'PUT',
    /^\/api\/instruments\/([A-Z]+)\/stress$/,
    async (req, _, m) => {
      const b = await body(req),
        v = Number(b.value),
        i = get('SELECT side FROM instruments WHERE id = ?', m[1]);
      need(i, 'unknown instrument');
      need(v > 0 && v <= 1e7 && (i.side === 'sell' || v < 100), 'invalid value');
      if (i.side === 'sell') run('UPDATE instruments SET stress_price = ? WHERE id = ?', v, m[1]);
      else run('UPDATE instruments SET stress_pct = ? WHERE id = ?', v / 100, m[1]);
      return { ok: true };
    },
  ],
  [
    'PUT',
    /^\/api\/positions\/(\d+)\/overnight$/,
    async (req, _, m) => {
      const b = await body(req);
      need(get('SELECT 1 FROM positions WHERE id = ?', Number(m[1])), 'position not found');
      if (b.amount === '' || b.amount == null) {
        run('UPDATE positions SET overnight_paid = NULL, overnight_asof = NULL WHERE id = ?', Number(m[1]));
        return { ok: true };
      }
      const a = Number(b.amount);
      need(isAmount(b.amount), 'invalid amount');
      const now = new Date();
      if (now.getHours() >= 23) now.setDate(now.getDate() + 1); // tonight already charged
      run('UPDATE positions SET overnight_paid = ?, overnight_asof = ? WHERE id = ?', -Math.abs(a), localDate(now), Number(m[1]));
      return { ok: true };
    },
  ],
  [
    'DELETE',
    /^\/api\/positions\/(\d+)$/,
    (_, __, m) => {
      need(run('DELETE FROM positions WHERE id = ?', Number(m[1])).changes, 'position not found');
      return { ok: true };
    },
  ],
  ['POST', /^\/api\/quotes\/refresh$/, () => refreshQuotes()],
  [
    'GET',
    /^\/api\/sparks$/,
    async () =>
      Object.fromEntries(
        await Promise.all(
          all('SELECT DISTINCT quote_symbol s FROM instruments WHERE quote_symbol IS NOT NULL').map(async ({ s }) => [
            s,
            (await dailyBars(s, 31)).map(b => ({ date: b.date, close: b.close })),
          ]),
        ),
      ),
  ],
  [
    'GET',
    /^\/api\/bars$/,
    (_, q) => {
      need(q.get('symbol'), 'missing symbol');
      return dailyBars(q.get('symbol'), Math.min(Number(q.get('limit') || 260), 5000));
    },
  ],
  [
    'GET',
    /^\/api\/calendar$/,
    (_, q) => {
      const from = Number(q.get('from')) || Math.floor(Date.now() / 1000) - 6 * 3600;
      return all("SELECT * FROM econ_events WHERE ts >= ? AND impact IN ('High','Medium') ORDER BY ts LIMIT 200", from);
    },
  ],
  ['POST', /^\/api\/calendar\/refresh$/, async () => ({ count: await refreshCalendar() })],
  ['GET', /^\/api\/budget\/meta$/, () => budgetMeta()],
  ['GET', /^\/api\/budget\/search$/, (_, q) => budgetSearch(q.get('q'), (q.get('cats') || '').split(',').filter(Boolean))],
  ['GET', /^\/api\/budget\/review$/, () => budgetReview()],
  [
    'POST',
    /^\/api\/budget\/review$/,
    async req => {
      const b = await body(req),
        ids = all(
          'SELECT r.entry_id id FROM budget_review r JOIN budget_entries e ON e.id = r.entry_id WHERE r.grp = ?',
          String(b.grp || ''),
        ).map(r => r.id);
      need(ids.length, 'already sorted');
      need(
        kindOf(b.category) === 'expense' && b.category !== 'Adjustment' && Object.values(GROUPS).flat().includes(b.category),
        'invalid category',
      );
      tx(() => {
        for (const id of ids) run('UPDATE budget_entries SET category = ? WHERE id = ?', b.category, id);
        run('DELETE FROM budget_review WHERE grp = ?', b.grp);
      });
      return { n: ids.length };
    },
  ],
  [
    'GET',
    /^\/api\/budget\/month\/(\d{4}-\d{2})$/,
    (_, __, m) => {
      need(isDate(m[1] + '-01'), 'invalid month');
      return budgetMonth(m[1]);
    },
  ],
  ['GET', /^\/api\/budget\/year\/(\d{4})$/, (_, __, m) => budgetYear(m[1])],
  ['GET', /^\/api\/budget\/flow\/(\d{4})$/, (_, __, m) => budgetFlow(Number(m[1]))],
  [
    'POST',
    /^\/api\/budget$/,
    async req => {
      const r = run(
        "INSERT INTO budget_entries(date, account, amount, category, label, source) VALUES (?,?,?,?,?,'manual')",
        ...readEntry(await body(req)),
      );
      refreshRegul();
      return { id: Number(r.lastInsertRowid) };
    },
  ],
  [
    'DELETE',
    /^\/api\/budget\/(\d+)$/,
    (_, __, m) => {
      const e = get('SELECT source FROM budget_entries WHERE id = ?', Number(m[1]));
      need(e, 'transaction not found');
      need(e.source !== 'regul', 'REGUL follows the bank balances: update them in Net worth');
      run('DELETE FROM budget_entries WHERE id = ?', Number(m[1]));
      refreshRegul();
      return { ok: true };
    },
  ],
  [
    'PUT',
    /^\/api\/budget\/(\d+)$/,
    async (req, _, m) => {
      const v = readEntry(await body(req)),
        e = get('SELECT source FROM budget_entries WHERE id = ?', Number(m[1]));
      need(e, 'transaction not found');
      need(e.source !== 'regul', 'REGUL follows the bank balances: update them in Net worth');
      run('UPDATE budget_entries SET date = ?, account = ?, amount = ?, category = ?, label = ? WHERE id = ?', ...v, Number(m[1]));
      run('DELETE FROM budget_review WHERE entry_id = ?', Number(m[1]));
      refreshRegul();
      return { ok: true };
    },
  ],
  ['GET', /^\/api\/budget\/grid\/(\d{4})$/, (_, __, m) => budgetGrid(Number(m[1]))],
  [
    'PUT',
    /^\/api\/budget\/targets\/(\d{4})$/,
    async (req, _, m) => {
      const b = Object.entries(await body(req));
      need(b.length, 'no category');
      for (const [c, v] of b) need(c && typeof v === 'number' && v >= 0 && v <= 1e7, `invalid budget for ${c}`);
      tx(() => {
        run('DELETE FROM budget_targets WHERE year = ?', Number(m[1]));
        for (const [c, v] of b) run('INSERT INTO budget_targets(year, category, monthly) VALUES (?,?,?)', Number(m[1]), c, v);
      });
      return { ok: true };
    },
  ],
  [
    'PUT',
    /^\/api\/budget\/plan\/(\d{4})$/,
    async (req, _, m) => {
      const b = await body(req),
        income = Number(b.income),
        rate = Number(b.savings_rate);
      need(b.income !== '' && isAmount(b.income) && income > 0, 'invalid yearly income');
      need(b.savings_rate !== '' && Number.isFinite(rate) && rate >= 0 && rate < 1, 'the savings rate must be between 0 and 99%');
      run(
        'INSERT INTO budget_plans(year, income, savings_rate) VALUES (?,?,?) ON CONFLICT(year) DO UPDATE SET income = excluded.income, savings_rate = excluded.savings_rate',
        Number(m[1]),
        income,
        rate,
      );
      return planOf(m[1]);
    },
  ],
  // the tax paid for a year: only noted, no money moves. { date: null } removes it
  [
    'PUT',
    /^\/api\/taxes\/(20\d\d)$/,
    async (req, _, m) => {
      const b = await body(req),
        year = Number(m[1]);
      if (b.date === null) {
        run('DELETE FROM tax_payments WHERE year = ?', year);
        return { ok: true };
      }
      need(isPast(b.date), 'invalid date');
      need(isAmount(b.amount) && Number(b.amount) > 0, 'invalid amount');
      run(
        'INSERT INTO tax_payments(year, paid_date, amount) VALUES (?,?,?) ON CONFLICT(year) DO UPDATE SET paid_date = excluded.paid_date, amount = excluded.amount',
        year,
        b.date,
        round(Number(b.amount)),
      );
      return { ok: true };
    },
  ],
  // a deposit on the joint account: only noted, the balances follow when they are updated
  [
    'POST',
    /^\/api\/joint\/deposits$/,
    async req => {
      const id = Number(
        run('INSERT INTO joint_deposits(date, person, amount) VALUES (?,?,?)', ...readDeposit(await body(req))).lastInsertRowid,
      );
      refreshRegul();
      return { id };
    },
  ],
  // changes a deposit, or removes it (to = null). It is found by what it says, not by its number: the phone and the computer can number them differently
  [
    'POST',
    /^\/api\/joint\/deposits\/change$/,
    async req => {
      const { from, to } = await body(req),
        v = to ? readDeposit(to) : null,
        r =
          from &&
          get(
            'SELECT id FROM joint_deposits WHERE date = ? AND person = ? AND ABS(amount - ?) < 0.005 ORDER BY id DESC LIMIT 1',
            String(from.date),
            String(from.person),
            Number(from.amount),
          );
      need(r, 'deposit not found');
      if (v) run('UPDATE joint_deposits SET date = ?, person = ?, amount = ? WHERE id = ?', ...v, r.id);
      else run('DELETE FROM joint_deposits WHERE id = ?', r.id);
      refreshRegul();
      return { ok: true };
    },
  ],
  [
    'DELETE',
    /^\/api\/joint\/deposits\/(\d+)$/,
    (_, __, m) => {
      need(get('SELECT id FROM joint_deposits WHERE id = ?', Number(m[1])), 'deposit not found');
      run('DELETE FROM joint_deposits WHERE id = ?', Number(m[1]));
      refreshRegul();
      return { ok: true };
    },
  ],
  [
    'POST',
    /^\/api\/balances\/preview$/,
    async req => {
      const b = readStatement(await body(req));
      return cashCheck(b.date, b.items, null, b.extra);
    },
  ],
  [
    'POST',
    /^\/api\/balances$/,
    async req => {
      const b = readStatement(await body(req));
      return tx(() => {
        for (const d of b.extra) run('INSERT INTO joint_deposits(date, person, amount) VALUES (?,?,?)', b.date, d.person, d.amount);
        const c = cashCheck(b.date, b.items),
          id = Number(
            run('INSERT INTO balance_snapshots(date, total, expected) VALUES (?,?,?)', b.date, c.total, c.expected).lastInsertRowid,
          );
        for (const i of b.items)
          run('INSERT INTO balance_items(snapshot_id, account, amount, joint) VALUES (?,?,?,?)', id, i.account, i.amount, i.joint);
        writeRegul(c, id);
        return { id, ...c };
      });
    },
  ],
  ['GET', /^\/api\/alerts$/, () => alerts()],
  ['GET', /^\/api\/wealth$/, () => wealth()],
  ['GET', /^\/api\/joint$/, (_, q) => jointMonth(q.get('month'))],
  ['GET', /^\/api\/wealth\/daily$/, () => netWorthDaily()],
  ['GET', /^\/api\/wealth\/moves$/, (_, q) => wealthMoves(q.get('from'), q.get('to'))],
  ['PUT', /^\/api\/goals$/, async req => saveGoals(await body(req))],
  [
    'PUT',
    /^\/api\/amex$/,
    async req => {
      const a = (await body(req)).account || '';
      need(
        !a || all('SELECT account FROM balance_items WHERE snapshot_id = ?', lastStatement()?.id ?? -1).some(i => i.account === a),
        'unknown account',
      );
      if (a) run("INSERT INTO settings(key, value) VALUES ('amex_account', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", a);
      else run("DELETE FROM settings WHERE key = 'amex_account'");
      return amexBills();
    },
  ],
  [
    'POST',
    /^\/api\/debts$/,
    async req => {
      const b = await body(req);
      need(isDate(b.date) && b.date <= localDate(), 'invalid date');
      need(Array.isArray(b.items) && b.items.length, 'no debt');
      const last = get('SELECT MAX(date) d FROM debt_snapshots').d;
      need(!last || b.date >= last, `the last statement is dated ${last}: choose that day or later`);
      const items = b.items.map(i => {
        const name = String(i.name || '').trim();
        need(name, 'name missing for the new debt');
        need(isAmount(i.remaining), `invalid amount for ${name}`);
        return { name, remaining: round(Number(i.remaining)) };
      });
      need(new Set(items.map(i => i.name.toLowerCase())).size === items.length, 'two debts have the same name');
      return tx(() => {
        for (const o of all('SELECT id FROM debt_snapshots WHERE date = ?', b.date)) {
          run('DELETE FROM debt_items WHERE snapshot_id = ?', o.id);
          run('DELETE FROM debt_snapshots WHERE id = ?', o.id);
        }
        const id = Number(run('INSERT INTO debt_snapshots(date) VALUES (?)', b.date).lastInsertRowid);
        for (const i of items)
          if (i.remaining) run('INSERT INTO debt_items(snapshot_id, name, remaining) VALUES (?,?,?)', id, i.name, i.remaining);
        return { id };
      });
    },
  ],
  ['GET', /^\/api\/movements$/, (_, q) => movements(Math.min(Number(q.get('limit') || 50), 1000), q.get('account'))],
  ['GET', /^\/api\/plus500$/, () => plus500()],
  ['POST', /^\/api\/backup$/, () => ({ file: backup(true), dir: BACKUP_DIR })],
  [
    'GET',
    /^\/api\/status$/,
    () => ({ db: DB_PATH, backups: BACKUP_DIR, latestBackup: path.basename(latestBackup() || ''), sync: sync ? sync.status : null }),
  ],
  ['POST', /^\/api\/sync$/, () => (sync ? sync.run() : { error: 'not set up' })],
];

const handle = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) {
      const from = req.headers.origin;
      if (req.method !== 'GET' && from && from !== `http://${req.headers.host}` && from !== `https://${req.headers.host}`)
        throw new HttpError(403, 'request from another site refused');
      for (const [method, re, fn] of routes) {
        const m = url.pathname.match(re);
        if (m && method === req.method) {
          const out = await fn(req, url.searchParams, m);
          if (sync && !req.internal && method !== 'GET' && !/refresh$|preview$|backup$/.test(url.pathname)) sync.changed();
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
          return res.end(JSON.stringify(out));
        }
      }
      throw new HttpError(404, 'unknown route');
    }
    let rel = 'index.html';
    try {
      if (url.pathname !== '/') rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    } catch {
      throw new HttpError(400, 'invalid address');
    }
    const file = path.join(APP_DIR, 'public', rel);
    if (!file.startsWith(path.join(APP_DIR, 'public', path.sep)) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
      throw new HttpError(404, 'not found');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    const code = e.code && Number.isInteger(e.code) ? e.code : 500;
    if (code === 500) console.error(e);
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: e.message }));
  }
};
const server = http.createServer(handle);
// same routes, called from inside the program (entries made on the iPhone)
async function callRoute(method, url, data) {
  let status = 500,
    text = '';
  const req = {
    method,
    url,
    headers: {},
    internal: true,
    async *[Symbol.asyncIterator]() {
      if (data !== undefined) yield JSON.stringify(data);
    },
  };
  await handle(req, {
    writeHead: s => {
      status = s;
    },
    end: s => {
      text = s || '';
    },
  });
  return { status, text };
}

dailyBackup();
setInterval(dailyBackup, 60 * 60 * 1000); // vérifie toutes les heures : une sauvegarde par jour
server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.log(`Ledger is already running on port ${PORT}.`);
    process.exit(0);
  }
  throw e;
});
const recordQuietly = () => {
  try {
    recordNetWorth();
  } catch (e) {
    console.error('net worth not recorded:', e.message);
  }
};
server.listen(PORT, HOST, () => {
  recordQuietly();
  setInterval(recordQuietly, 10 * 60 * 1000);
  if (cfg.syncDir)
    sync = require('./sync.js')({ dir: cfg.syncDir, db, call: callRoute, refreshRegul, backup: dailyBackup, tmpDir: DATA_DIR });
  console.log(`Ledger: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`Database: ${DB_PATH}\nBackups: ${BACKUP_DIR}`);
});

return { db, refreshRegul, recordAuto };
};
