'use strict';
// ══════════════════════════════════════════════════════════════════════════
// LEDGER
// The interface: every page is drawn here, from the figures of server.js.
//
//  1. Helpers
//  2. Tooltip
//  3. Charts (TradingView Lightweight Charts)
//  4. Router
//  5. Live: one full screen for a trading session
//  6. Shared widgets
//  7. Drawings shared by the pages
//  8. Dashboard
//  9. Home: where I stand, what to do, what is next
// 10. "+": everything that can be entered
// 11. Positions
// 12. Journal
// 13. Quick log
// 14. Budget
// 15. Net worth
// 16. Plus500
// 17. Analysis
// 18. Startup
// 19. Search: pages, figures and transactions from one field
//
// One reading for every amount: eur(), signed(), money(), pct(). Nothing writes a
// figure without them, so that the discreet mode can hide it.
// ══════════════════════════════════════════════════════════════════════════

// ──────────────────────────────────────────────────────────────────────────
// 1. Helpers
// ──────────────────────────────────────────────────────────────────────────
const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LOCALE = 'en-GB';
const nf0 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// discreet mode (a tap on the logo): amounts and percentages are blurred; prices and quantities stay. The formatters give dots, then soften() draws
// a blur over made-up digits in their place: the real amount is never in the page, whatever the blur lets through
let quiet = localStorage.getItem('quiet') === '1';
const DOTS = '•••';
const eur = (x, d = 0) =>
  x == null || Number.isNaN(x) ? '–' : (x < 0 ? '−€' : '€') + (quiet ? DOTS : (d ? nf2 : nf0).format(Math.abs(x)));
const signed = (x, d = 0) =>
  x == null ? '–' : (x > 0 ? '+' : x < 0 ? '−' : '') + '€' + (quiet ? DOTS : (d ? nf2 : nf0).format(Math.abs(x)));
// amount as HTML, cents dimmed: +€980<span class="cents">.00</span>
const money = (x, { sign = true } = {}) => {
  if (x == null || Number.isNaN(x)) return '–';
  if (quiet) return signed(x).replace(sign ? '' : '+', '');
  const [i, c] = nf2.format(Math.abs(x)).split('.');
  return `${x > 0 && sign ? '+' : x < 0 ? '−' : ''}€${i}<span class="cents">.${c}</span>`;
};
const cls = x => (x > 0 ? 'pos' : x < 0 ? 'neg' : '');
const spct = (x, d = 1) => {
  const t = pct(x, d);
  return (x > 0 && (quiet || /[1-9]/.test(t)) ? '+' : '') + t;
};
const pct = (x, d = 1) =>
  x == null
    ? '–'
    : quiet
      ? (x < 0 ? '−' : '') + DOTS + '%'
      : (x * 100)
          .toLocaleString(LOCALE, { maximumFractionDigits: d, minimumFractionDigits: d })
          .replace(/^-(?=0\.?0*$)/, '')
          .replace('-', '−') + '%'; // same minus sign as the amounts, never "−0.00%"
const share = (n, of) => {
  const x = of ? n / of : null;
  return x == null ? '–' : pct(x, x > 0.995 && x < 1 ? 1 : 0) === '100.0%' ? '99.9%' : pct(x, x > 0.995 && x < 1 ? 1 : 0);
}; // wins: never 100% when there was a loss
const TAP = matchMedia('(hover: none)').matches ? 'tap' : 'click';
const num = (x, d = 2) => (x == null ? '–' : x.toLocaleString(LOCALE, { maximumFractionDigits: d }));
// prices as the broker shows them: always 2 decimals
const px = x => (x == null || Number.isNaN(x) ? '–' : x.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sdate = d => (!d ? '–' : d.slice(0, 4) === today().slice(0, 4) ? fdate(d).replace(/ \d{4}$/, '') : fdate(d));
const fdate = d => {
  if (!d) return '–';
  const [y, m, j] = d.slice(0, 10).split('-');
  return `${+j} ${MONTHS[m - 1]} ${y}`;
};
const fmonth = m => {
  const [y, mm] = m.split('-');
  return `${MONTHS[mm - 1]} ${y}`;
};
const addMonths = (m, n) => {
  const [y, k] = m.split('-').map(Number),
    t = y * 12 + k - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};
const budgetMonthOf = d => (+d.slice(8) >= 24 ? addMonths(d.slice(0, 7), 1) : d.slice(0, 7)),
  budgetNow = () => budgetMonthOf(today()); // a budget month starts on the 24th of the month before (server.js, BUDGET_DAY)
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const CAT_EN = {
  Rent: 'Housing',
  Bills: 'Bills',
  Subscriptions: 'Subscriptions',
  Debt: 'Loans',
  Groceries: 'Groceries',
  Outfood: 'Eating out',
  Transport: 'Transport',
  Health: 'Health & care',
  Entertainment: 'Going out',
  Shopping: 'Shopping & home',
  Trip: 'Travel',
  Support: 'Family & gifts',
  Taxes: 'Taxes & fees',
  Adjustment: 'Adjustment',
  Income: 'Work income',
  IncomeTrading: 'Trading income',
  PS: 'Savings',
  CS: 'Couple savings',
  Investment: 'Investment',
  Borrowed: 'Borrowed',
};
const GROUP_COL = { Fixed: '--s1', Everyday: '--s3', Leisure: '--s2', Occasional: '--s4' };
const CAT_GROUPS = ['Fixed', 'Everyday', 'Leisure', 'Occasional', 'Adjustment'];
// categories as a grouped list; an older category outside the list stays selectable
const catOptions = (groups, sel) =>
  (sel && !Object.values(groups).flat().includes(sel) ? `<option value="${esc(sel)}" selected>${esc(cat(sel))}</option>` : '') +
  Object.entries(groups)
    .map(
      ([g, l]) =>
        `<optgroup label="${esc(g)}">${l.map(c => `<option value="${esc(c)}"${c === sel ? ' selected' : ''}>${esc(cat(c))}</option>`).join('')}</optgroup>`,
    )
    .join('');
const cat = c => CAT_EN[c] || c;

let writing = 0; // entries on their way to the database
async function api(path, opts = {}) {
  const entry = !!opts.method && opts.method !== 'GET' && !/preview$|refresh$/.test(path);
  if (entry) writing++;
  try {
    const r = await fetch('/api/' + path, {
      headers: { 'Content-Type': 'application/json' },
      ...opts,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.statusText);
    return j;
  } finally {
    if (entry) writing--;
  }
}
// two quick taps on any form: one entry. The form opens again a moment after the answer, or at once when nothing was sent
{
  const sent = new WeakSet();
  document.addEventListener(
    'submit',
    e => {
      const f = e.target;
      if (sent.has(f)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      sent.add(f);
      const free = () => (writing ? setTimeout(free, 50) : setTimeout(() => sent.delete(f), 600));
      setTimeout(() => (writing ? free() : sent.delete(f)));
    },
    true,
  );
}
function toast(msg, undo) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('undo', !!undo);
  clearTimeout(toast.h);
  toast.h = setTimeout(() => (t.hidden = true), undo ? 5000 : 2600);
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Undo';
    b.onclick = async () => {
      b.disabled = true;
      clearTimeout(toast.h);
      try {
        await undo();
        await refreshAll();
        toast('Undone');
      } catch (e) {
        toast(e.message);
      }
    };
    t.append(b);
  }
  t.hidden = false;
}
// the page and the open panel, with the scroll where it was
async function refreshAll() {
  kpiAt = 0;
  const d = document.getElementById('logdrawer'),
    y = scrollY;
  if (d && !d.hidden) await fillLog();
  await render();
  scrollTo(0, y);
}
// kind: trades or budget. A deletion can be taken back: the same entry is written again
const undoAdd = (kind, id) => () => api(`${kind}/${id}`, { method: 'DELETE' });
const bodyOf = e =>
  e.category === undefined
    ? { date: e.date, amount: e.amount, instrument: e.instrument }
    : {
        date: e.date,
        account: e.account,
        category: e.category,
        label: e.label || '',
        amount: Math.round((e.full ?? e.amount) * 100) / 100,
      };
async function dropEntry(kind, e) {
  try {
    await api(`${kind}/${e.id}`, { method: 'DELETE' });
    await refreshAll();
    toast('Deleted', () => api(kind, { method: 'POST', body: bodyOf(e) }));
  } catch (err) {
    toast(err.message);
  }
}
const formData = form => Object.fromEntries(new FormData(form).entries());
// an amount as it is typed: 1234.5, 1234,5, 1 234,50, €1,234.50 or 1.234,50. The app writes €1,234: a comma followed by exactly three digits separates the thousands
const clean = v => {
  const s = String(v ?? '')
      .replace(/[\s€]/g, '')
      .replace('−', '-'),
    comma = s.lastIndexOf(','),
    dot = s.lastIndexOf('.');
  if (comma < 0) return s;
  if (dot >= 0) return comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  return /^[-+]?[1-9]\d{0,2}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
};

const PHONE = matchMedia('(max-width: 760px) and (pointer: coarse), (max-height: 500px) and (pointer: coarse)');

// ──────────────────────────────────────────────────────────────────────────
// 2. Tooltip
// ──────────────────────────────────────────────────────────────────────────
const tip = $('#tip');
function showTip(e, html) {
  tip.innerHTML = html;
  tip.hidden = false;
  const w = tip.offsetWidth,
    h = tip.offsetHeight;
  let x = e.clientX + 14,
    y = e.clientY + 14;
  if (x + w > innerWidth - 8) x = e.clientX - w - 14;
  if (y + h > innerHeight - 8) y = e.clientY - h - 14;
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
  clearTimeout(tip.t);
  if (tip.touch) tip.t = setTimeout(hideTip, 4000);
}
const hideTip = () => {
  clearTimeout(tip.t);
  tip.hidden = true;
};
// a finger never "leaves" a chart: the bubble goes on scroll, on the next touch, or after 4 s
addEventListener(
  'scroll',
  () => {
    if (!tip.hidden) hideTip();
  },
  { passive: true, capture: true },
);
addEventListener(
  'pointerdown',
  e => {
    tip.touch = e.pointerType !== 'mouse';
    if (tip.touch) hideTip();
  },
  { passive: true, capture: true },
);
addEventListener(
  'pointermove',
  e => {
    if (e.pointerType === 'mouse') tip.touch = false;
  },
  { passive: true, capture: true },
);
const tipLine = (color, label, value) =>
  `<div class="l"><span>${color ? `<i style="background:${color}"></i>` : ''}${esc(label)}</span><b>${value}</b></div>`;

const hush = t => {
  const s = String(t ?? '').replace(/(\d[\d.,]*) ?€/g, '€$1');
  return quiet ? s.replace(/€\d[\d.,]*/g, '€' + DOTS).replace(/\d[\d.,]*%/g, DOTS + '%') : s;
}; // texts stored with their amounts: €35, not 35 €
const shortNum = v =>
  quiet
    ? DOTS
    : Math.abs(v) >= 1000
      ? (v / 1000).toLocaleString(LOCALE, { maximumFractionDigits: 1 }).replace('-', '−') + 'k'
      : v.toLocaleString(LOCALE, { maximumFractionDigits: 0 }).replace('-', '−');

// ──────────────────────────────────────────────────────────────────────────
// 3. Charts (TradingView Lightweight Charts)
// ──────────────────────────────────────────────────────────────────────────
const LWC = window.LightweightCharts;
const liveCharts = new Set();
function destroyCharts() {
  for (const c of liveCharts) {
    try {
      c.remove();
    } catch {}
  }
  liveCharts.clear();
}
// resolve "var(--x)" to a real colour (the library needs concrete colours)
const css = c => {
  const m = /^var\((--[\w-]+)\)$/.exec(c);
  return m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() : c;
};
const timeKey = t =>
  typeof t === 'string'
    ? t
    : typeof t === 'number'
      ? new Date(t * 1000).toISOString().slice(0, 10)
      : `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;

const alpha = (hex, a) => {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex.trim());
  return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : hex;
};
// axis labels: the year at a year change, then Jan, Feb… (never "Sept"), days as "5 Dec"
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function tickLabel(t, type, chart) {
  const [y, m, d] = timeKey(t).split('-').map(Number);
  if (type === 0) return String(y);
  if (type === 1) return MON[m - 1];
  const r = chart?.timeScale().getVisibleRange(),
    span = r ? (Date.parse(timeKey(r.to)) - Date.parse(timeKey(r.from))) / 864e5 : 0;
  return span > 90 ? '' : `${d} ${MON[m - 1]}`;
}
// the curves are threads laid in the enamel: a shadow under, a polished edge on top. The columns are cut stones: light on the left edge, a gold cap
function sewn(chart, series, kind) {
  const bar = kind === LWC.HistogramSeries,
    draw = (g, top) => {
      const ts = chart.timeScale(),
        r = ts.getVisibleLogicalRange(),
        o = series.options();
      if (!r) return;
      const from = Math.max(0, Math.floor(r.from)),
        to = Math.ceil(r.to),
        gap = ts.logicalToCoordinate(1) - ts.logicalToCoordinate(0);
      if (bar) {
        if (!top || gap < 5) return;
        const w = Math.max(2, gap * 0.74),
          zero = series.priceToCoordinate(0);
        for (let i = from; i <= to; i++) {
          const d = series.dataByIndex(i),
            y = d?.value ? series.priceToCoordinate(d.value) : null,
            x = ts.logicalToCoordinate(i);
          if (y == null || x == null || Math.abs(y - zero) < 3) continue;
          const l = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
          l.addColorStop(0, 'rgba(255,255,255,.3)');
          l.addColorStop(0.35, 'rgba(255,255,255,.02)');
          l.addColorStop(1, 'rgba(0,0,0,.42)');
          g.fillStyle = l;
          g.fillRect(x - gap / 2, Math.min(y, zero), gap, Math.abs(y - zero));
          g.fillStyle = '#ecd08a';
          g.fillRect(x - gap / 2 + 0.5, y < zero ? y : y - 2, gap - 1, 2);
        }
        return;
      }
      if (o.lineStyle) return; // dashed and dotted lines stay as they are
      if ([o.color, o.lineColor, o.topLineColor].includes('transparent')) return;
      g.beginPath();
      let on = false;
      for (let i = from; i <= to; i++) {
        const d = series.dataByIndex(i),
          y = d?.value == null || d.topLineColor === 'transparent' ? null : series.priceToCoordinate(d.value),
          x = ts.logicalToCoordinate(i);
        if (y == null || x == null) {
          if (!d || d.value != null) on = false;
          continue;
        }
        on ? g.lineTo(x, y) : g.moveTo(x, y);
        on = true;
      }
      g.lineJoin = 'round';
      if (top) {
        g.translate(0, -0.5);
        g.lineWidth = 0.8;
        g.strokeStyle = 'rgba(255,250,232,.5)';
      } else {
        g.translate(0, 1.5);
        g.lineWidth = 3.5;
        g.strokeStyle = 'rgba(0,0,0,.45)';
      }
      g.stroke();
    };
  const view = top => ({
      zOrder: () => (top ? 'top' : 'bottom'),
      renderer: () => ({
        draw: t =>
          t.useMediaCoordinateSpace(({ context: g }) => {
            g.save();
            draw(g, top);
            g.restore();
          }),
      }),
    }),
    views = [view(false), view(true)];
  series.attachPrimitive({ paneViews: () => views, updateAllViews() {} });
}
function baseChart(el, { height, fmt }) {
  if (el._lwc) {
    liveCharts.delete(el._lwc);
    try {
      el._lwc.remove();
    } catch {}
  }
  el.innerHTML = '';
  el.style.height = '';
  el.style.position = 'relative';
  const box = document.createElement('div');
  box.style.cssText = `height:${height}px;position:relative`;
  el.appendChild(box);
  if (String(fmt(1234)).includes(DOTS)) box.classList.add('soft-axis'); // the scale is a drawing: blurred as a whole
  let chartRef = null;
  const chart = LWC.createChart(box, {
    autoSize: true,
    layout: {
      background: { color: 'transparent' },
      textColor: css('var(--ink-2)'),
      fontFamily: css('var(--display)'),
      fontSize: 12.5,
      attributionLogo: false,
    },
    grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(226,194,112,.13)', style: LWC.LineStyle.SparseDotted } },
    rightPriceScale: { borderVisible: false, entireTextOnly: true, scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: {
      borderVisible: false,
      fixLeftEdge: true,
      fixRightEdge: true,
      lockVisibleTimeRangeOnResize: true,
      tickMarkFormatter: (t, type) => tickLabel(t, type, chartRef),
    },
    crosshair: {
      mode: LWC.CrosshairMode.Magnet,
      vertLine: {
        color: alpha(css('var(--accent)'), 0.55),
        style: LWC.LineStyle.Dashed,
        width: 1,
        labelBackgroundColor: css('var(--ink-2)'),
      },
      horzLine: { color: css('var(--axis)'), labelBackgroundColor: css('var(--ink-2)') },
    },
    localization: {
      locale: LOCALE,
      priceFormatter: v => {
        const t = String(fmt(v));
        return t.includes(DOTS) ? t.replace(DOTS, '582') : t;
      },
      dateFormat: 'dd MMM yyyy',
    },
    handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { mouseWheel: false, pinch: false, axisPressedMouseMove: { time: false, price: false }, axisDoubleClickReset: false },
  });
  chartRef = chart;
  liveCharts.add(chart);
  el._lwc = chart;
  {
    const add = chart.addSeries.bind(chart);
    chart.sers = [];
    chart.addSeries = (...a) => {
      const n = add(...a);
      if (a[0] !== LWC.CandlestickSeries) sewn(chart, n, a[0]);
      chart.sers.push(n);
      return n;
    };
    if (PHONE.matches)
      chart.applyOptions({
        handleScroll: false,
        crosshair: { vertLine: { labelVisible: false }, horzLine: { visible: false, labelVisible: false } },
      });
  }
  return chart;
}
let readOff = null; // what a finger reads goes away with the next touch or a scroll
for (const t of ['scroll', 'pointerdown'])
  addEventListener(
    t,
    () => {
      const f = readOff;
      readOff = null;
      f?.();
    },
    { passive: true, capture: true },
  );
// on the phone a finger reads the curve: the date and the value stand at the top of the chart, nothing under the finger
function fingerRead(chart, el, times, html) {
  const box = el.firstChild || el,
    out = document.createElement('div'),
    ts = chart.timeScale();
  out.className = 'rd';
  out.hidden = true;
  box.append(out);
  box.style.touchAction = 'pan-y';
  let timer = 0;
  const off = () => {
      out.hidden = true;
      if (liveCharts.has(chart)) chart.clearCrosshairPosition();
    },
    at = e => {
      if (e.pointerType === 'mouse' || !liveCharts.has(chart)) return;
      clearTimeout(timer);
      const l = ts.coordinateToLogical(e.clientX - box.getBoundingClientRect().left);
      if (l == null) return;
      let i = Math.max(0, Math.min(times.length - 1, Math.round(l))),
        d = null;
      const s = chart.sers[0],
        has = k => {
          const x = s.dataByIndex(k);
          return x && (x.value ?? x.close) != null ? x : null;
        };
      for (let k = 0; k < times.length && !(d = has(i - k) || has(i + k)); k++);
      if (!d) return;
      i = times.indexOf(timeKey(d.time));
      if (i < 0) return;
      chart.setCrosshairPosition(d.value ?? d.close, d.time, s);
      out.innerHTML = html(i);
      out.hidden = false;
      readOff = off;
    };
  box.addEventListener('pointerdown', at);
  box.addEventListener('pointermove', at);
  box.addEventListener('pointercancel', off);
  box.addEventListener('pointerup', () => {
    clearTimeout(timer);
    timer = setTimeout(off, 2500);
  });
}
// custom tooltip that follows the crosshair; html(i) builds the content for data index i
function attachTip(chart, el, times, html) {
  if (PHONE.matches) return fingerRead(chart, el, times, html);
  const idx = new Map(times.map((t, i) => [t, i]));
  chart.subscribeCrosshairMove(p => {
    if (!p.time || !p.point || p.point.x < 0 || p.point.y < 0) return hideTip();
    const i = idx.get(timeKey(p.time));
    if (i == null) return hideTip();
    const r = el.getBoundingClientRect();
    showTip({ clientX: r.left + p.point.x, clientY: r.top + p.point.y }, html(i));
  });
  el.addEventListener('mouseleave', hideTip);
}
// values at the crosshair, in pills along the top of the chart, centred on the line
function pillTip(chart, el, times, html) {
  if (PHONE.matches) return fingerRead(chart, el, times, html);
  const idx = new Map(times.map((t, i) => [t, i])),
    box = el.firstChild || el,
    pills = document.createElement('div');
  pills.className = 'lc-pills';
  pills.hidden = true;
  box.appendChild(pills);
  chart.subscribeCrosshairMove(p => {
    const i = p.time && p.point && p.point.x >= 0 ? idx.get(timeKey(p.time)) : null;
    if (i == null) {
      pills.hidden = true;
      return;
    }
    pills.innerHTML = html(i);
    pills.hidden = false;
    const w = pills.offsetWidth,
      max = box.clientWidth - (chart.priceScale('right').width() || 0) - w - 4;
    pills.style.left = `${Math.max(4, Math.min(max, p.point.x - w / 2))}px`;
  });
  el.addEventListener('mouseleave', () => {
    pills.hidden = true;
  });
}
function addNavigator(chart, el, times, values) {
  const n = times.length;
  if (n < 3) return;
  const ts = chart.timeScale(),
    nav = document.createElement('div');
  nav.className = 'lwc-nav';
  const v = values.map(x => x ?? null),
    ok = v.filter(x => x != null),
    lo = Math.min(...ok),
    hi = Math.max(...ok),
    span = hi - lo || 1;
  const pts = v
    .map((x, i) => (x == null ? null : `${((i / (n - 1)) * 1000).toFixed(1)},${(92 - ((x - lo) / span) * 84).toFixed(1)}`))
    .filter(Boolean)
    .join(' ');
  nav.innerHTML = `<svg viewBox="0 0 1000 100" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="var(--ink-2)" stroke-opacity=".55" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>
    <div class="nav-mask l"></div><div class="nav-mask r"></div><div class="nav-win"><i class="nav-h l" title="Drag to crop"></i><i class="nav-h r" title="Drag to crop"></i></div>`;
  el.appendChild(nav);
  const [ml, mr, win] = [nav.querySelector('.nav-mask.l'), nav.querySelector('.nav-mask.r'), nav.querySelector('.nav-win')];
  const width = () => nav.clientWidth || 1,
    X = i => Math.max(0, Math.min(1, i / (n - 1))) * width();
  const cur = () => {
    const r = ts.getVisibleLogicalRange();
    return r ? { from: Math.max(0, r.from), to: Math.min(n - 1, r.to) } : { from: 0, to: n - 1 };
  };
  let ro;
  const sync = () => {
    if (!nav.isConnected || !liveCharts.has(chart)) {
      ro?.disconnect();
      return;
    }
    nav.style.marginRight = (chart.priceScale('right').width() || 0) + 'px'; // align with the plot area
    const r = cur(),
      a = X(r.from),
      b = X(r.to);
    ml.style.width = a + 'px';
    mr.style.left = b + 'px';
    win.style.left = a + 'px';
    win.style.width = Math.max(6, b - a) + 'px';
  };
  ts.subscribeVisibleLogicalRangeChange(sync);
  ro = new ResizeObserver(sync);
  ro.observe(nav);
  requestAnimationFrame(sync);
  let drag = null;
  nav.addEventListener('pointerdown', e => {
    const r = cur(),
      t = e.target,
      mode = t.classList.contains('nav-h') ? (t.classList.contains('l') ? 'l' : 'r') : t === win ? 'm' : 'jump';
    if (mode === 'jump') {
      // click outside the window: centre the window there
      const w = r.to - r.from,
        c = ((e.clientX - nav.getBoundingClientRect().left) / width()) * (n - 1);
      let from = c - w / 2;
      from = Math.max(0, Math.min(n - 1 - w, from));
      ts.setVisibleLogicalRange({ from, to: from + w });
      drag = { mode: 'm', x: e.clientX, r: { from, to: from + w } };
    } else drag = { mode, x: e.clientX, r };
    nav.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  nav.addEventListener('pointermove', e => {
    if (!drag) return;
    const d = ((e.clientX - drag.x) / width()) * (n - 1),
      { from: f0, to: t0 } = drag.r,
      min = 2;
    let from = f0,
      to = t0;
    if (drag.mode === 'l') from = Math.max(0, Math.min(t0 - min, f0 + d));
    else if (drag.mode === 'r') to = Math.min(n - 1, Math.max(f0 + min, t0 + d));
    else {
      const w = t0 - f0;
      from = Math.max(0, Math.min(n - 1 - w, f0 + d));
      to = from + w;
    }
    ts.setVisibleLogicalRange({ from, to });
  });
  const end = () => {
    drag = null;
  };
  nav.addEventListener('pointerup', end);
  nav.addEventListener('pointercancel', end);
}
function addGap(chart, top, bottom, el, x, a, b, color, hover = color) {
  const box = el.firstChild,
    cv = document.createElement('canvas');
  cv.className = 'gap-layer';
  box.appendChild(cv);
  let on = false;
  el.addEventListener('mouseenter', () => {
    on = true;
    draw();
  });
  el.addEventListener('mouseleave', () => {
    on = false;
    draw();
  });
  const draw = () => {
    if (!liveCharts.has(chart)) return;
    const w = box.clientWidth,
      h = box.clientHeight,
      dpr = devicePixelRatio || 1,
      ps = chart.priceScale('right').width() || 0;
    cv.width = w * dpr;
    cv.height = h * dpr;
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.rect(0, 0, w - ps, h);
    g.clip();
    const up = [],
      dn = [];
    x.forEach((t, i) => {
      if (a[i] == null || b[i] == null) return;
      const px = chart.timeScale().timeToCoordinate(t);
      if (px == null) return;
      up.push([px, top.priceToCoordinate(a[i])]);
      dn.push([px, bottom.priceToCoordinate(b[i])]);
    });
    if (up.length > 1) {
      g.beginPath();
      up.forEach(([p, q], k) => (k ? g.lineTo(p, q) : g.moveTo(p, q)));
      for (let k = dn.length - 1; k >= 0; k--) g.lineTo(dn[k][0], dn[k][1]);
      g.closePath();
      g.fillStyle = on ? hover : color;
      g.fill();
    }
    g.restore();
  };
  chart.timeScale().subscribeVisibleLogicalRangeChange(() => requestAnimationFrame(draw));
  chart.timeScale().subscribeSizeChange(() => requestAnimationFrame(draw));
  setTimeout(draw, 60);
}
function addMark(chart, series, el, time, value, html, cls) {
  const box = el.firstChild,
    g = document.createElement('div');
  g.className = 'peak quiet ' + cls;
  g.innerHTML = `<i></i><span>${html}</span>`;
  box.appendChild(g);
  const place = () => {
    if (!liveCharts.has(chart)) return;
    const px = chart.timeScale().timeToCoordinate(time),
      py = series.priceToCoordinate(value);
    if (px == null || py == null) {
      g.hidden = true;
      return;
    }
    g.hidden = false;
    g.style.left = px + 'px';
    g.style.top = py + 'px';
    g.classList.toggle('flip', px > box.clientWidth * 0.62);
    g.classList.toggle('below', py < 40);
  };
  chart.timeScale().subscribeVisibleLogicalRangeChange(() => requestAnimationFrame(() => requestAnimationFrame(place)));
  chart.timeScale().subscribeSizeChange(() => requestAnimationFrame(() => requestAnimationFrame(place)));
  for (const t of [50, 300, 1200]) setTimeout(place, t);
}
// glowing dot + label on the highest point of a series; follows zoom, scroll and resize
function addPeak(chart, series, el, x, values, fmt, quiet) {
  let bi = -1;
  values.forEach((v, i) => {
    if (v != null && (bi < 0 || v > values[bi])) bi = i;
  });
  if (bi < 0 || !(values[bi] > 0)) return;
  const box = el.firstChild,
    g = document.createElement('div');
  g.className = 'peak' + (quiet ? ' quiet' : '');
  g.innerHTML = `<i></i><span>Peak ${fmt(values[bi])}<small>${fdate(x[bi])}</small></span>`;
  box.appendChild(g);
  const place = () => {
    if (!liveCharts.has(chart)) return;
    const px = chart.timeScale().timeToCoordinate(x[bi]),
      py = series.priceToCoordinate(values[bi]);
    if (px == null || py == null) {
      g.hidden = true;
      return;
    }
    g.hidden = false;
    g.style.left = px + 'px';
    g.style.top = py + 'px';
    g.classList.toggle('flip', px > box.clientWidth * 0.62);
    g.classList.toggle('below', py < 40);
  };
  chart.timeScale().subscribeVisibleLogicalRangeChange(() => requestAnimationFrame(() => requestAnimationFrame(place)));
  chart.timeScale().subscribeSizeChange(() => requestAnimationFrame(() => requestAnimationFrame(place)));
  for (const t of [50, 300, 1200]) setTimeout(place, t);
}
function showDays(chart, times, days) {
  if (!days || !times.length) return chart.timeScale().fitContent();
  const from = new Date(Date.parse(times.at(-1)) - days * 864e5).toISOString().slice(0, 10);
  if (from <= times[0]) return chart.timeScale().fitContent();
  chart.timeScale().setVisibleRange({ from, to: times.at(-1) });
}

// Ranges shared by the account charts: 1Y, 30D, 7D, each calendar year since the restart, Since restart
function rangeKeys(restart) {
  const ys = [];
  for (let y = +restart.slice(0, 4); y <= +today().slice(0, 4); y++) ys.push(String(y));
  return ['Since restart', ...ys, 'This month', 'This week'];
}
function rangeOf(key, restart) {
  const t = today(),
    back = n => {
      const d = new Date(t + 'T12:00:00');
      d.setDate(d.getDate() - n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
  const clip = r => ({ from: r.from < restart ? restart : r.from, to: r.to > t ? t : r.to });
  if (key === '1Y') return clip({ from: back(365), to: t });
  if (key === '30D') return clip({ from: back(30), to: t });
  if (key === '7D') return clip({ from: back(7), to: t });
  if (key === 'This month') return clip({ from: t.slice(0, 7) + '-01', to: t });
  if (key === 'This week') {
    const d = new Date(t + 'T12:00:00');
    return clip({ from: back((d.getDay() + 6) % 7), to: t });
  }
  if (/^\d{4}$/.test(key)) return clip({ from: key + '-01-01', to: key + '-12-31' });
  return { from: restart, to: t };
}
const rangeButtons = (id, restart, on, skip = []) =>
  `<div class="seg" id="${id}">${rangeKeys(restart)
    .filter(k => !skip.includes(k))
    .map(k => `<button class="${k === on ? 'on' : ''}" ${k === restart.slice(0, 4) ? `title="From ${fdate(restart)}"` : ''}>${k}</button>`)
    .join('')}</div>`;
// Since restart + every calendar year (the current one runs to today)
const yearKeys = restart => {
  const ys = ['Since restart'];
  for (let y = +restart.slice(0, 4); y <= +today().slice(0, 4); y++) ys.push(String(y));
  return ys;
};
const yearButtons = (id, restart, on) =>
  `<div class="seg" id="${id}">${yearKeys(restart)
    .map(
      k =>
        `<button class="${k === on ? 'on' : ''}" ${k === restart.slice(0, 4) ? `title="From ${fdate(restart)}"` : k === today().slice(0, 4) ? 'title="Year to date"' : ''}>${k}</button>`,
    )
    .join('')}</div>`;
function showRange(chart, times, r) {
  if (!times.length) return;
  const from = r.from < times[0] ? times[0] : r.from,
    to = r.to > times.at(-1) ? times.at(-1) : r.to;
  if (from >= to) return chart.timeScale().fitContent();
  chart.timeScale().setVisibleRange({ from, to });
}

// lines — series: [{ name, color, values: [number|null], dash }], x: ISO dates; days = initial visible window
function lineChart(el, { x, series, height = 300, fmt = v => eur(v), days, range, nav = true, gap, title = fdate }) {
  if (!series.some(s => s.values.some(v => v != null))) {
    el.innerHTML = '<div class="empty">No data</div>';
    return;
  }
  const chart = baseChart(el, { height, fmt });
  const made = [];
  series.forEach((s, k) => {
    const ls = s.bar
      ? chart.addSeries(LWC.HistogramSeries, { color: css(s.color), base: 0, priceLineVisible: false, lastValueVisible: !s.noLast })
      : s.area
        ? chart.addSeries(LWC.AreaSeries, {
            lineColor: s.edge || css(s.color),
            lineWidth: 2,
            topColor: alpha(css(s.color), s.fill ?? 0.28),
            bottomColor: alpha(css(s.color), s.fill ? (s.edge ? s.fill : s.fill * 0.8) : 0.02),
            priceLineVisible: false,
            crosshairMarkerRadius: 4,
            lastValueVisible: !s.noLast,
            ...(s.zero
              ? {
                  autoscaleInfoProvider: o => {
                    const r = o();
                    if (r) r.priceRange.minValue = 0;
                    return r;
                  },
                }
              : {}),
          })
        : s.baseline
          ? chart.addSeries(LWC.BaselineSeries, {
              baseValue: { type: 'price', price: 0 },
              lineWidth: 2,
              priceLineVisible: false,
              crosshairMarkerRadius: 4,
              topLineColor: css('var(--pos-fill)'),
              topFillColor1: 'rgba(31,157,107,0.22)',
              topFillColor2: 'rgba(31,157,107,0.01)',
              bottomLineColor: css(s.color),
              bottomFillColor1: s.noFill ? 'transparent' : 'rgba(185,47,71,0.02)',
              bottomFillColor2: s.noFill ? 'transparent' : 'rgba(185,47,71,0.26)',
              ...(s.noFill ? { topFillColor1: 'transparent', topFillColor2: 'transparent' } : {}),
            })
          : chart.addSeries(LWC.LineSeries, {
              color: css(s.color),
              lineWidth: 2,
              lineType: s.step ? LWC.LineType.WithSteps : LWC.LineType.Simple,
              lineStyle: s.dash ? LWC.LineStyle.Dashed : s.dotted ? LWC.LineStyle.Dotted : LWC.LineStyle.Solid,
              priceLineVisible: false,
              lastValueVisible: !s.dash,
              crosshairMarkerRadius: 4,
              pointMarkersVisible: !!s.dots,
              title: '',
            });
    ls.setData(x.map((t, i) => (s.values[i] == null ? { time: t } : { time: t, value: s.values[i] })));
    // zero axis: a visible line wherever the values can be negative
    if (!made.zero && (s.baseline || s.values.some(v => v < 0)) && (made.zero = true))
      ls.createPriceLine({
        price: 0,
        color: 'rgba(255,255,255,.28)',
        lineWidth: 1,
        lineStyle: LWC.LineStyle.Solid,
        axisLabelVisible: true,
        axisLabelColor: '#2a2722',
        axisLabelTextColor: '#f9f6f0',
        title: '',
      });
    if (s.noLast || s.last) ls.applyOptions({ lastValueVisible: !!s.last });
    made.push(ls);
    if (s.peak) addPeak(chart, ls, el, x, s.values, fmt, s.peak === 'quiet');
    for (const m of s.marks || []) addMark(chart, ls, el, m.time, m.value, m.html, m.cls || '');
    for (const l of s.levels || [])
      ls.createPriceLine({
        price: l.price,
        color: css(l.color),
        lineWidth: 1,
        lineStyle: LWC.LineStyle.Dashed,
        axisLabelVisible: true,
        title: l.title,
      });
  });
  pillTip(
    chart,
    el,
    x,
    i =>
      `<span class="lp-d">${title(x[i])}</span>` +
      series
        .map(s =>
          (s.raw || s.values)[i] == null
            ? ''
            : `<span title="${esc(s.name)}"><i style="background:${s.color}"></i>${fmt((s.raw || s.values)[i])}</span>`,
        )
        .join(''),
  );
  {
    const k = series.findIndex(q => !q.bar && !q.dash && !q.dots && !q.step),
      at = k < 0 ? -1 : series[k].values.findLastIndex(v => v != null);
    if (at >= 0 && series[k].color !== 'var(--accent)' && LWC.createSeriesMarkers)
      LWC.createSeriesMarkers(
        made[k],
        [
          {
            time: x[at],
            position: 'inBar',
            shape: 'circle',
            color: css(series[k].baseline && series[k].values[at] >= 0 ? 'var(--pos)' : series[k].color),
            size: 1,
          },
        ],
        { autoScale: false },
      );
  }
  if (gap) addGap(chart, made[gap[0]], made[gap[1]], el, x, series[gap[0]].values, series[gap[1]].values, gap[2], gap[3]);
  if (nav) addNavigator(chart, el, x, (series.find(s => !s.dash) || series[0]).values);
  if (range) showRange(chart, x, range);
  else showDays(chart, x, days);
  chart.made = made;
  return chart;
}

// Net worth over time: a line, light under it, ruby below zero; by month, a supple thread drawn over the chart, and one letter per month
function wealthChart(el, { x, values, name, color, months, ahead, height = 335 }) {
  // ahead: the last point is a month not started yet, its line is dashed
  const known = values.map((v, i) => i).filter(i => values[i] != null);
  if (!known.length) {
    el.innerHTML = '<div class="empty">No data</div>';
    return;
  }
  const max = Math.max(...known.map(i => Math.abs(values[i]))),
    k = v => {
      if (max < 2000 || quiet) return eur(v);
      const a = Math.round(Math.abs(v) / 100) / 10;
      return `${v < 0 && a ? '−' : ''}€${a}${a ? 'k' : ''}`;
    };
  const chart = baseChart(el, { height, fmt: k }),
    box = el.firstChild,
    up = css(color),
    down = css('var(--neg)'),
    ts = chart.timeScale(),
    n = x.length;
  chart.applyOptions({
    grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(226,194,112,.15)', style: LWC.LineStyle.SparseDotted } },
    rightPriceScale: { scaleMargins: { top: 0.14, bottom: 0.12 }, tickMarkDensity: 5 },
    timeScale: { visible: !months, fixLeftEdge: false, fixRightEdge: false },
    handleScroll: false,
    handleScale: false,
  });
  const s = chart.addSeries(LWC.BaselineSeries, {
    baseValue: { type: 'price', price: 0 },
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerRadius: 5,
    crosshairMarkerBackgroundColor: '#fff6dc',
    ...(months
      ? Object.fromEntries(
          ['topLineColor', 'topFillColor1', 'topFillColor2', 'bottomLineColor', 'bottomFillColor1', 'bottomFillColor2'].map(k => [
            k,
            'transparent',
          ]),
        )
      : {
          topLineColor: up,
          topFillColor1: alpha(up, 0.42),
          topFillColor2: alpha(up, 0),
          bottomLineColor: down,
          bottomFillColor1: alpha(down, 0),
          bottomFillColor2: alpha(down, 0.3),
        }),
  });
  s.setData(
    x.map((t, i) =>
      values[i] == null
        ? { time: t }
        : { time: t, value: values[i], ...(ahead && i >= n - 2 ? { topLineColor: 'transparent', bottomLineColor: 'transparent' } : {}) },
    ),
  );
  if (known.some(i => values[i] < 0))
    s.createPriceLine({ price: 0, color: 'rgba(255,255,255,.3)', lineWidth: 1, lineStyle: LWC.LineStyle.Solid, axisLabelVisible: false });
  const pad = months ? 0.45 : Math.max(0.5, n * 0.02),
    fit = () => ts.setVisibleLogicalRange({ from: -pad, to: n - 1 + pad });
  fit();
  const last = known.at(-1),
    hi = known.reduce((a, i) => (values[i] > values[a] ? i : a), known[0]),
    lo = known.reduce((a, i) => (values[i] < values[a] ? i : a), known[0]);
  const over = document.createElement('div');
  over.className = 'wc-over';
  box.appendChild(over);
  let axis = null;
  if (months) {
    axis = document.createElement('div');
    axis.className = 'wc-ax';
    el.appendChild(axis);
  }
  const place = () => {
    if (!liveCharts.has(chart)) return;
    const w = box.clientWidth,
      plot = w - (chart.priceScale('right').width() || 0),
      X = i => ts.logicalToCoordinate(i),
      Y = v => s.priceToCoordinate(v),
      gap = X(1) - X(0);
    if (X(last) == null || Y(values[last]) == null) return;
    const zero = Math.min(Y(0) ?? height, box.clientHeight - (months ? 0 : ts.height())),
      tone = v => (v < 0 ? down : up),
      r = gap >= 14 ? 4 : 3,
      out = [],
      used = [];
    const px = X(last),
      py = Y(values[last]);
    out.push(
      `<line x1="${px}" x2="${px}" y1="${py}" y2="${zero}" stroke="${tone(values[last])}" stroke-opacity=".45" stroke-dasharray="2 4"/>`,
    );
    if (ahead && known.length > 1) {
      const i = known.at(-2);
      out.push(`<line x1="${X(i)}" y1="${Y(values[i])}" x2="${px}" y2="${py}" stroke="${up}" stroke-width="2" stroke-dasharray="5 5"/>`);
    }
    if (months) {
      // one thread per run of months without a hole; above zero in its colour, below in ruby
      const runs = [];
      for (const i of known) {
        if (ahead && i === last && known.length > 1) continue;
        if (runs.at(-1)?.at(-1) === i - 1) runs.at(-1).push(i);
        else runs.push([i]);
      }
      const h = box.clientHeight,
        base = Y(0) ?? h;
      out.unshift(
        `<defs><clipPath id="wc-a"><rect width="${w}" height="${Math.max(0, base)}"/></clipPath><clipPath id="wc-b"><rect y="${base}" width="${w}" height="${Math.max(0, h - base)}"/></clipPath><linearGradient id="wc-g" x2="0" y2="1"><stop stop-color="${up}" stop-opacity=".34"/><stop offset="1" stop-color="${up}" stop-opacity="0"/></linearGradient></defs>`,
        ...runs.map(run => {
          const d = supple(run.map(i => [X(i), Y(values[i])])),
            area = `${d}V${zero}H${X(run[0])}Z`,
            gold = color === 'var(--accent)';
          return `<g clip-path="url(#wc-a)"><path d="${area}" fill="url(#wc-g)"/><path class="th-u" d="${d}"/><path class="th" d="${d}"${gold ? '' : ` style="stroke:${up}"`}/></g><g clip-path="url(#wc-b)"><path d="${area}" fill="${down}" fill-opacity=".16"/><path class="th" d="${d}" style="stroke:${down}"/></g>`;
        }),
      );
    }
    // today first, then the highest and the lowest if there is room
    const label = (i, below, big) => {
      const t = eur(values[i]),
        half = t.length * (big ? 4.4 : 3.8),
        cx = Math.max(half + 2, Math.min(plot - half, X(i))),
        y = Y(values[i]) + (below ? (big ? 27 : 21) : big ? -18 : -12),
        b = [cx - half, y - 13, cx + half, y + 3];
      if (y < 12 || y > box.clientHeight - 4 || used.some(u => b[0] < u[2] + 6 && b[2] > u[0] - 6 && b[1] < u[3] + 4 && b[3] > u[1] - 4))
        return;
      used.push(b);
      out.push(`<text x="${cx}" y="${y}" text-anchor="middle" class="${big ? 'now' : ''}">${t}</text>`);
    };
    const near = known.filter(i => i !== last && X(i) > px - Math.max(30, gap + 1));
    label(last, near.some(i => values[i] > values[last]) && py + 31 < box.clientHeight, true);
    used.push([px - 11, py - 11, px + 11, py + 11]);
    if (values[hi] !== values[lo]) {
      if (hi !== last) label(hi, false);
      if (lo !== last) label(lo, true);
    }
    over.innerHTML = `<svg width="${w}" height="${box.clientHeight}">${out.join('')}</svg>`;
    if (!axis) return;
    const each = Math.max(1, Math.ceil(12 / gap)),
      long = gap >= 34;
    axis.innerHTML = x
      .map((t, i) => {
        const m = +t.slice(5, 7),
          jan = m === 1;
        return `${(last - i) % each ? '' : `<span class="${i === last ? 'on' : ''}" style="left:${X(i)}px">${long ? MON[m - 1] : MON[m - 1][0]}</span>`}${jan ? `<small style="left:${X(i)}px">${t.slice(0, 4)}</small>` : ''}`;
      })
      .join('');
  };
  const again = () =>
    requestAnimationFrame(() => {
      if (!liveCharts.has(chart)) return;
      fit();
      requestAnimationFrame(place);
    });
  ts.subscribeSizeChange(again);
  {
    const ro = new ResizeObserver(() => {
      if (!box.isConnected) return ro.disconnect();
      again();
    });
    ro.observe(box);
  }
  for (const t of [30, 300]) setTimeout(place, t);
  const html = i => {
    const p = known[known.indexOf(i) - 1];
    return (
      `<div class="t">${months ? fmonth(x[i].slice(0, 7)) : fdate(x[i])}</div>` +
      tipLine(color, name, values[i] == null ? '–' : eur(values[i], 2)) +
      (values[i] != null && p != null
        ? tipLine(
            '',
            'Change',
            signed(values[i] - values[p]) +
              (values[p] ? ` <span class="muted">${pct((values[i] - values[p]) / Math.abs(values[p]))}</span>` : ''),
          )
        : '')
    );
  };
  attachTip(chart, el, x, html);
  return chart;
}

// signed histogram (positive blue, negative red) — x: ISO dates (first day of the period)
function barChart(el, { x, values, height = 260, fmt = v => signed(v), title = (_, i) => fdate(x[i]), extra }) {
  if (!values.length) {
    el.innerHTML = '<div class="empty">No data</div>';
    return;
  }
  const chart = baseChart(el, { height, fmt: v => shortNum(v) });
  const pos = css('var(--pos-fill)'),
    neg = css('var(--neg-fill)');
  const hs = chart.addSeries(LWC.HistogramSeries, { priceLineVisible: false, lastValueVisible: false, base: 0 });
  hs.setData(x.map((t, i) => ({ time: t, value: values[i], color: values[i] >= 0 ? pos : neg })));
  hs.createPriceLine({ price: 0, color: css('var(--axis)'), lineWidth: 1, lineStyle: LWC.LineStyle.Solid, axisLabelVisible: false });
  attachTip(
    chart,
    el,
    x,
    i =>
      `<div class="t">${esc(title(null, i))}</div>` +
      tipLine(values[i] >= 0 ? 'var(--pos-fill)' : 'var(--neg-fill)', 'P/L', fmt(values[i])) +
      (extra ? extra(i) : ''),
  );
  chart.timeScale().fitContent();
  return chart;
}

// candlesticks with horizontal levels — bars: [{date, open, high, low, close}], lines: [{ price, color, title }]
function candleChart(el, { bars, lines = [], height = 420, fmt = v => num(v), days }) {
  if (!bars.length) {
    el.innerHTML = '<div class="empty">No data</div>';
    return;
  }
  const chart = baseChart(el, { height, fmt });
  const up = css('var(--pos-fill)'),
    down = css('var(--neg-fill)');
  const ohlc = bars.every(b => b.open != null && b.high != null && b.low != null);
  const s = ohlc
    ? chart.addSeries(LWC.CandlestickSeries, {
        upColor: up,
        downColor: down,
        borderVisible: false,
        wickUpColor: up,
        wickDownColor: down,
        priceLineVisible: true,
      })
    : chart.addSeries(LWC.LineSeries, { color: up, lineWidth: 2 });
  s.setData(
    bars.map(b => (ohlc ? { time: b.date, open: b.open, high: b.high, low: b.low, close: b.close } : { time: b.date, value: b.close })),
  );
  for (const l of lines)
    if (l.price)
      s.createPriceLine({
        price: l.price,
        color: l.alpha ? alpha(css(l.color), l.alpha) : css(l.color),
        lineWidth: l.width || 1,
        lineStyle: l.solid ? LWC.LineStyle.Solid : LWC.LineStyle.Dashed,
        axisLabelVisible: l.label !== false,
        title: l.title || '',
      });
  const times = bars.map(b => b.date);
  attachTip(chart, el, times, i => {
    const b = bars[i];
    return (
      `<div class="t">${fdate(b.date)}</div>` +
      (ohlc ? tipLine('', 'Open', fmt(b.open)) + tipLine('', 'High', fmt(b.high)) + tipLine('', 'Low', fmt(b.low)) : '') +
      tipLine('', 'Close', fmt(b.close)) +
      (i ? tipLine('', 'Change', pct(b.close / bars[i - 1].close - 1, 2)) : '')
    );
  });
  addNavigator(
    chart,
    el,
    times,
    bars.map(b => b.close),
  );
  showDays(chart, times, days);
  return chart;
}

// ──────────────────────────────────────────────────────────────────────────
// 4. Router
// ──────────────────────────────────────────────────────────────────────────
const routes = {};
let current = null;
// Four sections, each answers one question; "+" enters everything. #/section/page/tab
// a page: [label, route] or [label, { tab: [label, route, lens] }, small]; the lens says which blocks of the route are shown (data-s)
const SITE = {
  home: ['Home', { '': ['', 'home', 'home'] }],
  trading: [
    'Trading',
    {
      now: ['Now', '', 'now'],
      markets: ['Markets', { prices: ['Prices', 'markets'], hours: ['Hours', '', 'hours'], outlook: ['Outlook', 'outlook'] }],
      journal: [
        'Journal',
        {
          daily: ['Daily', 'journalDaily'],
          weekly: ['Weekly', 'journalWeek'],
          monthly: ['Monthly', 'journalMonth'],
          annually: ['Yearly', 'journalYear'],
        },
      ],
      performance: [
        'Performance',
        {
          return: ['Return', 'performance', 'return'],
          results: ['Results', '', 'results'],
          habits: ['Habits', 'performance', 'habits'],
          risk: ['Risk', 'performance', 'risk'],
        },
      ],
      positions: ['', { open: ['Open', 'positions'], scenario: ['What if', 'scenario'] }, 'now'], // opened from Now
      plus500: ['', 'plus500', '', 'performance'], // kept reachable, not in the menu
    },
  ],
  budget: [
    'Budget',
    {
      month: ['Month', 'budget', 'month'],
      year: ['Year', 'budget', 'year'],
      transactions: ['Transactions', 'budget', 'transactions'],
      joint: ['Joint', 'joint'],
    },
  ],
  wealth: [
    'Wealth',
    { overview: ['Overview', 'patrimoine', 'overview'], debts: ['Debts', 'patrimoine', 'debts'], goals: ['Goals', 'patrimoine', 'goals'] },
  ],
};
// addresses of the earlier versions
const OLD = [
  [/^(networth|patrimoine)\/joint.*/, 'budget/joint'],
  [/^(networth|patrimoine).*/, 'wealth'],
  [/^marches.*|^trading\/positions\/markets.*/, 'trading/markets'],
  [/^(positions|journal|plus500)(.*)/, 'trading/$1$2'],
  [/^trading\/positions\/calculator.*/, 'trading/positions/scenario'],
  [/^trading\/analysis\/outlook.*/, 'trading/markets/outlook'],
  [/^trading\/analysis.*/, 'trading/performance'],
];
const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  trading: 'M4 17l5-6 4 4 7-9M15 6h5v5',
  budget: 'M12 3a9 9 0 1 0 9 9h-9zM15.5 3.7a9 9 0 0 1 4.8 4.8h-4.8z',
  wealth: 'M7 4.5h10l4 5.2L12 20 3 9.7zM3 9.7h18M8.6 9.7L12 20l3.4-10.3M7 4.5l1.6 5.2L12 4.5l3.4 5.2L17 4.5',
  plus: 'M12 5v14M5 12h14',
  day: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  card: 'M3 6h18v12H3zM3 10h18',
  loan: 'M4 7l6 6 4-4 6 7M20 11v5h-5',
  pos: 'M12 3v18M3 12h18M12 8a4 4 0 1 0 .01 0z',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`;
let tabsHtml = '',
  lens = '',
  place = ''; // place = section/page, for the styles
function drawNav(section, page) {
  const nav = $('#sidenav'),
    item = k =>
      `<a href="#/${k}" class="${k === section ? 'on' : ''}"${k === section ? ' aria-current="page"' : ''}>${icon(k)}<span>${SITE[k][0]}</span></a>`;
  nav.innerHTML =
    item('home') +
    item('trading') +
    `<button type="button" id="nav-add" aria-label="Add">${icon('plus')}</button>` +
    item('budget') +
    item('wealth');
  $('#nav-add').onclick = openAdd;
  $('#brand-t').textContent = PHONE.matches ? SITE[section][0] : 'Ledger';
  drawDots(section);
  const pages = Object.entries(SITE[section][1]).filter(([, p]) => p[0]),
    sub = $('#subnav');
  sub.hidden = pages.length < 2;
  sub.innerHTML = pages
    .map(([k, p]) => `<a href="#/${section}/${k}" class="${k === page ? 'on' : ''}"${k === page ? ' aria-current="page"' : ''}>${p[0]}</a>`)
    .join('');
}
// ---- a sideways swipe goes to the next page; on an expense it uncovers Edit and Delete
const PATHS = Object.entries(SITE)
  .flatMap(([s, [, ps]]) =>
    Object.entries(ps)
      .filter(([k, p]) => p[0] || !k)
      .flatMap(([k, p]) => (typeof p[1] === 'object' ? Object.keys(p[1]).map(t => [s, k, t]) : [[s, k]])),
  )
  .map(a => a.filter(Boolean).join('/'));
const here = () => place.trim().replace(/ /g, '/');
function drawDots(section) {
  let d = document.getElementById('dots');
  if (!d) {
    d = document.createElement('div');
    d.id = 'dots';
    d.setAttribute('aria-hidden', 'true');
    document.body.append(d);
  }
  d.innerHTML = PATHS.filter(p => p.split('/')[0] === section)
    .map(p => `<i class="${p === here() ? 'on' : ''}"></i>`)
    .join('');
}
const showDots = () => {
  const d = $('#dots');
  d.classList.add('see');
  clearTimeout(showDots.h);
  showDots.h = setTimeout(() => d.classList.remove('see'), 1100);
};
function goBeside(n) {
  const special = ['trading/now', 'trading/positions/open', 'trading/positions/scenario'],
    l = here().startsWith('trading/positions') ? special : PATHS,
    to = l[l.indexOf(here()) + n];
  if (!to || !l.includes(here())) return false;
  enter.dir = n > 0 ? 'in-r' : 'in-l';
  location.hash = '#/' + to;
  showDots();
  return true;
}
{
  let t = null;
  const NO = 'input, select, textarea, canvas, .lwc-nav, .tv-lightweight-charts, #cal, .rk-g, [data-noswipe]',
    shut = () =>
      view.querySelectorAll('.bd-w.sw').forEach(w => {
        w.classList.remove('sw');
        w.style.setProperty('--x', '0px');
      });
  const scrolls = e => {
    for (let x = e; x && x !== view; x = x.parentElement)
      if (x.scrollWidth > x.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(x).overflowX)) return true;
    return false;
  };
  view.addEventListener(
    'touchstart',
    e => {
      t = null;
      if (!PHONE.matches || e.touches.length > 1) return;
      const p = e.touches[0],
        el = e.target;
      if (p.clientX < 24 || p.clientX > innerWidth - 12) return; // the edges belong to Safari
      const row = el.closest('.bd-w');
      view.querySelectorAll('.bd-w.sw').forEach(w => {
        if (w !== row) {
          w.classList.remove('sw');
          w.style.setProperty('--x', '0px');
        }
      });
      if (row && !row.dataset.row) return;
      const flick =
        !row &&
        !el.closest('.tv-lightweight-charts, .lwc-nav, #cal') &&
        !!((el.closest('canvas') && !el.closest('canvas').onpointerdown) || el.closest('svg')?.onpointermove);
      if (!row && !flick && (el.closest(NO) || el.closest('svg')?.onpointermove || scrolls(el))) return; // over a drawing a slow finger reads, a quick one turns the page
      t = { x: p.clientX, y: p.clientY, at: e.timeStamp, row, flick, dx: 0, from: row?.classList.contains('sw') ? -148 : 0, on: false };
    },
    { passive: true },
  );
  view.addEventListener(
    'touchmove',
    e => {
      if (!t) return;
      const p = e.touches[0],
        dx = p.clientX - t.x,
        dy = p.clientY - t.y;
      if (!t.on) {
        if (held || (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx))) {
          t = null;
          return;
        }
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        t.on = true;
        if (t.row && !t.row.querySelector('.bd-sw'))
          t.row.insertAdjacentHTML(
            'afterbegin',
            '<span class="bd-sw"><button type="button" data-sw="edit">Edit</button><button type="button" data-sw="del">Delete</button></span>',
          );
        if (!t.flick) (t.row || view).classList.add('drag');
        if (!t.row && !t.flick) showDots();
      }
      if (e.cancelable) e.preventDefault();
      t.dx = dx;
      if (t.row) t.row.style.setProperty('--x', Math.max(-170, Math.min(0, t.from + dx)) + 'px');
      else if (!t.flick) view.style.transform = `translateX(${(dx * 0.32).toFixed(1)}px)`;
    },
    { passive: false },
  );
  const end = (e, stop) => {
    if (!t) return;
    const { row, dx, on, from, at, flick } = t;
    t = null;
    if (!on) return;
    held = true;
    setTimeout(() => (held = false), 60);
    (row || view).classList.remove('drag');
    if (row) {
      const open = !stop && from + dx < -60;
      row.classList.toggle('sw', open);
      row.style.setProperty('--x', open ? '-148px' : '0px');
      return;
    }
    view.style.transform = '';
    if (!stop && ((!flick && Math.abs(dx) > innerWidth * 0.28) || (Math.abs(dx) > 55 && e.timeStamp - at < 350))) goBeside(dx < 0 ? 1 : -1);
  };
  view.addEventListener('touchend', e => end(e));
  view.addEventListener('touchcancel', e => end(e, true));
  addEventListener('scroll', shut, { passive: true });
}
// ---- the details of one line, in a sheet that comes from the bottom
function closeSheet() {
  const el = document.getElementById('sheet');
  if (el && !el.hidden) {
    el.hidden = true;
    document.body.classList.remove('drawer-open');
  }
}
function openSheet(html, label) {
  let el = document.getElementById('sheet');
  if (!el) {
    el = document.createElement('div');
    el.id = 'sheet';
    document.body.append(el);
    addEventListener('keydown', e => {
      if (e.key === 'Escape') closeSheet();
    });
  }
  hideTip();
  el.innerHTML = `<div class="adds-bg"></div><div class="adds sh" role="dialog" aria-label="${esc(label)}"><u></u>${html}</div>`;
  el.hidden = false;
  document.body.classList.add('drawer-open');
  el.onclick = e => {
    if (e.target.classList.contains('adds-bg')) closeSheet();
  };
  return el.querySelector('.sh');
}
// a sheet goes away when it is pulled down
{
  let y0 = null,
    box = null;
  addEventListener(
    'touchstart',
    e => {
      box = e.target.closest?.('.adds');
      y0 = box && box.scrollTop <= 0 && !e.target.closest('input, select') ? e.touches[0].clientY : null;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    e => {
      if (y0 == null) return;
      const d = Math.max(0, e.touches[0].clientY - y0);
      box.style.transform = d ? `translateY(${d}px)` : '';
      box.dataset.d = d;
    },
    { passive: true },
  );
  addEventListener('touchend', () => {
    if (y0 == null) return;
    y0 = null;
    const d = +box.dataset.d || 0;
    box.dataset.d = 0;
    box.style.transform = '';
    if (d > 90) {
      closeAdd();
      closeSheet();
    }
  });
}
const shRow = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`,
  shActs = l =>
    `<div class="sh-a">${l.map(([k, t, i]) => `<button type="button" data-a="${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${i}"/></svg>${t}</button>`).join('')}</div>`;
const A_EDIT = ['edit', 'Edit', 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4'],
  A_AGAIN = ['again', 'Repeat', 'M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5'],
  A_DEL = ['del', 'Delete', 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'];
async function entrySheet(e, edit) {
  const meta = await api('budget/meta'),
    v = e.full ?? e.amount,
    name = e.category === 'Income' && e.account === 'Edenred' ? 'Meal vouchers' : cat(e.category);
  const s = openSheet(
    `<div class="sh-h">${catIcon(e.category, meta)}<b>${esc(name)}</b></div><div class="sh-v ${v < 0 ? 'pos' : ''}">${v < 0 ? '+' : ''}${ct(eur(Math.abs(v), 2))}</div>
    <div class="sh-r">${shRow('Date', fdate(e.date))}${shRow('Account', esc(e.account))}${e.label ? shRow('Label', esc(e.label)) : ''}${e.full != null ? shRow('My share', eur(Math.abs(e.amount), 2)) : ''}</div>${shActs([A_EDIT, A_AGAIN, A_DEL])}`,
    name,
  );
  const form = () => {
    s.innerHTML = `<u></u><h2>${esc(name)}</h2><form class="bd-add bd-edit">${entryFields(meta, { ...e, paid: Math.abs(v), inc: v < 0 })}<button>Save</button><button type="button" class="ghost" data-a="no">Cancel</button></form>`;
    const f = s.querySelector('form');
    if (!PHONE.matches) f.elements.amount.select();
    f.querySelector('[data-a=no]').onclick = closeSheet;
    f.onsubmit = async k => {
      k.preventDefault();
      const b = f.querySelector('button');
      b.disabled = true;
      try {
        await api('budget/' + e.id, { method: 'PUT', body: readEntryForm(f) });
        closeSheet();
        await refreshAll();
        toast('Transaction saved');
      } catch (err) {
        b.disabled = false;
        toast(err.message);
      }
    };
  };
  if (edit) return form();
  s.onclick = k => {
    const a = k.target.closest('[data-a]')?.dataset.a;
    if (a === 'edit') form();
    else if (a === 'again') {
      closeSheet();
      repeatEntry(e);
    } else if (a === 'del') {
      closeSheet();
      dropEntry('budget', e);
    }
  };
}
function tradeSheet(t) {
  const s = openSheet(
    `<div class="sh-h"><i class="ci" style="--c:var(--accent)">${icon('trading')}</i><b>${esc(t.instrument || 'Trade')}</b></div><div class="sh-v ${cls(t.amount)}">${ct(signed(t.amount, 2))}</div><div class="sh-r">${shRow('Closed on', fdate(t.date))}${shRow('Entered', t.source === 'manual' ? 'by hand' : 'imported')}</div>${shActs(t.source === 'manual' ? [A_AGAIN, A_DEL] : [A_AGAIN])}`,
    'Trade',
  );
  s.onclick = async k => {
    const a = k.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    closeSheet();
    if (a === 'del') return dropEntry('trades', t);
    logDate = today();
    const n = Math.abs(t.amount).toFixed(2).replace(/\.00$/, '');
    if (PHONE.matches) {
      Object.assign(quick, { tab: 'trade', amount: n.replace('.', ','), plus: t.amount < 0, instrument: t.instrument || '' });
      return openLog(null);
    }
    await openLog('amount');
    const x = $('#lg-trade').elements;
    x.amount.value = t.amount;
    if (x.instrument) x.instrument.value = t.instrument || '';
  };
}
// filled in, to check before adding
async function repeatEntry(e) {
  const v = e.full ?? e.amount,
    paid = Math.abs(v);
  logDate = today();
  if (PHONE.matches) {
    Object.assign(quick, {
      tab: 'expense',
      amount: paid.toFixed(2).replace(/\.00$/, '').replace('.', ','),
      plus: v < 0,
      category: e.category,
      account: e.account,
      label: e.label || '',
      picked: true,
    });
    return openLog(null);
  }
  await openLog('budget');
  const x = $('#lg-bud').elements;
  x.amount.value = paid.toFixed(2);
  if (x.kind) x.kind.value = v < 0 ? 'inc' : 'exp';
  x.account.value = e.account;
  x.category.value = e.category;
  x.label.value = e.label || '';
}

// shows the blocks of this page only; a card with "fold" is a line to open, on the phone
const unfolded = new Set(JSON.parse(localStorage.getItem('ledger.unfold') || '[]'));
function applyLens() {
  view.querySelectorAll('[data-s]:not(button)').forEach(e => e.classList.toggle('off', !e.dataset.s.split(' ').includes(lens)));
  view.querySelectorAll('[data-fd]').forEach(c => c.classList.toggle('open', unfolded.has(c.dataset.fd)));
}
const foldAt = (c, on) => {
  on ? unfolded.add(c.dataset.fd) : unfolded.delete(c.dataset.fd);
  localStorage.setItem('ledger.unfold', JSON.stringify([...unfolded]));
  c.classList.toggle('open', on);
};
view.addEventListener(
  'click',
  e => {
    const c = e.target.closest('[data-fd]');
    if (!c || !PHONE.matches) return;
    if (!c.classList.contains('open')) {
      e.preventDefault();
      e.stopPropagation();
      foldAt(c, true);
    } else if (e.target.closest('h2')) foldAt(c, false);
  },
  true,
);
// what needs attention, on every page; hidden when there is nothing
const ALERT = {
  amex: a => ['wealth/debts', `Amex: <b>${eur(a.amount)}</b> due ${sdate(a.due)}, ${esc(a.account)} has ${eur(a.balance)}`],
  loss: a => ['trading', `Open loss: <b>${pct(a.share, 0)}</b> of equity, alert at ${pct(a.alert, 0)}`],
  budget: a => ['budget', `Month: <b>${eur(a.over)}</b> over budget`],
  group: a => ['budget', `${esc(a.group)}: <b>${eur(a.over)}</b> over budget`],
};
async function drawAlerts() {
  const el = $('#alerts'),
    l = await api('alerts').catch(() => []);
  const bell = $('#bell');
  bell.hidden = !l.length;
  bell.querySelector('em').textContent = l.length;
  if (!l.length) el.hidden = true;
  el.innerHTML = l
    .map(a => {
      const [to, html] = ALERT[a.type](a);
      return `<a href="#/${to}" class="al ${a.level}"><span>${html}</span></a>`;
    })
    .join('');
  el.querySelectorAll('a').forEach(
    a =>
      (a.onclick = () => {
        closeBell();
        if (a.hash !== '#/budget') return;
        budgetMonthSel = budgetYearSel = null;
        if (location.hash === '#/budget') render();
      }),
  );
}
const closeBell = () => {
  $('#alerts').hidden = true;
  $('#bell').setAttribute('aria-expanded', 'false');
};
$('#bell').onclick = e => {
  e.stopPropagation();
  const el = $('#alerts');
  el.hidden = !el.hidden;
  $('#bell').setAttribute('aria-expanded', String(!el.hidden));
};
addEventListener('click', e => {
  if (!e.target.closest('#alerts')) closeBell();
});
addEventListener('keydown', e => {
  if (e.key === 'Escape') closeBell();
});
let kpiCache = null,
  kpiAt = 0,
  kbarFor = null;
// live equity, always in view; the other account figures on hover
async function drawKbar(name) {
  const bar = $('#kbar');
  kbarFor = name;
  if (!name || ['patrimoine', 'joint', 'home'].includes(name)) {
    bar.hidden = true;
    return;
  } // Now and Wealth show it themselves; the joint page may be shown to someone
  try {
    if (!kpiCache || Date.now() - kpiAt > 30e3) {
      kpiCache = await api('overview');
      kpiAt = Date.now();
    }
    const acct = await api('positions').catch(() => null);
    if (kbarFor !== name) return;
    const k = kpiCache.kpi,
      used = acct ? acct.instruments.reduce((a, i) => a + (i.margin || 0), 0) : null,
      buf = acct ? stressBuffer(acct, k.equity) : null;
    bar.innerHTML = `<span class="label">Live equity</span><b>${eur(k.realtime)}</b>`;
    bar.hidden = false;
    bar.setAttribute('aria-label', 'Live equity ' + eur(k.realtime));
    bar.onmousemove = e =>
      showTip(
        e,
        tipLine('', 'Equity', eur(k.equity)) +
          tipLine('', 'Open loss', eur(-k.unrealised)) +
          tipLine('', 'Live equity', eur(k.realtime)) +
          tipLine('', 'Capital', eur(k.capital)) +
          (used == null ? '' : tipLine('', 'Margin used', eur(used)) + tipLine('', 'Free margin', eur(k.realtime - used))) +
          (buf == null ? '' : tipLine('', 'Left after stress', signed(buf))) +
          tipLine('', dayPl(k, kpiCache.today).label + ' P/L', signed(dayPl(k, kpiCache.today).v, 2)),
      );
    bar.onmouseleave = hideTip;
  } catch {
    bar.hidden = true;
  }
}
let entering = true,
  pendingY = false; // entering: the page is opened, not only refreshed
async function render() {
  const path = location.hash.replace(/^#\/?/, ''),
    old = OLD.find(([re]) => re.test(path));
  if (old) {
    location.replace('#/' + path.replace(...old));
    return;
  }
  let [section = '', page = '', tab = ''] = path.split('/');
  if (!SITE[section]) {
    section = 'home';
    page = '';
  }
  const pages = SITE[section][1];
  if (!pages[page]) page = Object.keys(pages)[0];
  let [, to, as = '', under] = pages[page];
  tabsHtml = '';
  if (typeof to === 'object') {
    if (!to[tab]) tab = Object.keys(to)[0];
    tabsHtml = `<div class="seg tabs">${as ? `<a class="back" href="#/${section}/${as}" aria-label="Back">‹</a>` : ''}${Object.entries(to)
      .map(([k, [label]]) => `<a href="#/${section}/${page}/${k}" class="${k === tab ? 'on' : ''}">${label}</a>`)
      .join('')}</div>`;
    under = as;
    [, to, as = ''] = to[tab];
    place = `${section} ${page} ${tab}`;
  } else place = `${section} ${page}`;
  const name = to;
  lens = as;
  view.dataset.p = place;
  document.body.dataset.p = section;
  if (name === 'budget') budgetView = lens === 'year' ? 'year' : 'month';
  stuck = false;
  drawNav(section, under || page);
  closeBell();
  drawKbar(name);
  drawAlerts();
  const fn = routes[name];
  current = name;
  hideTip();
  destroyCharts();
  const was = view.firstChild,
    wait = entering
      ? setTimeout(() => {
          if (current === name && view.firstChild === was)
            view.innerHTML =
              '<div class="sk-w" aria-hidden="true"><i class="sk-h"></i><i class="sk-3"></i><i class="sk-c"></i><i class="sk-c"></i></div>';
        }, 150)
      : 0; // only if the page is slow to come
  try {
    await fn();
    clearTimeout(wait);
    if (current === name) {
      applyLens();
      enter();
    }
    flashPrices();
    markPricing();
  } catch (e) {
    clearTimeout(wait);
    if (current !== name) return;
    view.innerHTML = `<div class="card"><h2>Error</h2><p class="neg">${esc(e.message)}</p></div>`;
    console.error(e);
  }
}
const SOFT = /€?•••%?/g,
  SOFT_ALL = /€?•••%?|€\d[\d.,]*k?|\d[\d.,]*%/g; // the second one also takes the figures written in the texts themselves, such as the goals
function soften(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
    l = [],
    has = t => t.data.search(SOFT_ALL) >= 0;
  if (root.nodeType === 3) l.push(root);
  else while (w.nextNode()) if (has(w.currentNode)) l.push(w.currentNode);
  for (const t of l) {
    const p = t.parentElement;
    if (!p || p.closest('option, textarea, script, style, x-soft, text[filter], #sc-pre')) continue;
    const re = p.closest('.drawer-wrap') ? SOFT : SOFT_ALL;
    if (t.data.search(re) < 0) continue; // a drawer keeps what is being typed
    const svg = p.closest('text'),
      fake = x =>
        x.endsWith('%')
          ? '58%'
          : (x[0] === '€' ? '€' : '') + (svg || p.closest('.t3') || parseFloat(getComputedStyle(p).fontSize) < 20 ? '582' : '4,582');
    if (svg) {
      svg.setAttribute('filter', 'url(#soft)');
      svg.setAttribute('aria-hidden', 'true');
      t.data = t.data.replace(re, fake);
      continue;
    } // Safari has no CSS blur inside a drawing
    const f = document.createDocumentFragment(),
      lay = /flex|grid/.test(getComputedStyle(p).display);
    let at = 0;
    for (const m of t.data.matchAll(re)) {
      f.append(t.data.slice(at, m.index));
      const b = document.createElement('x-soft');
      b.setAttribute('aria-hidden', 'true');
      b.textContent = fake(m[0]);
      f.append(b);
      at = m.index + m[0].length;
    } // its own tag: no rule written for a span reaches it
    f.append(t.data.slice(at));
    if (!lay) {
      t.replaceWith(f);
      continue;
    }
    const one = document.createElement('x-line');
    one.append(f);
    t.replaceWith(one); // in a grid or a flex row the sign and the amount stay one piece
  }
}
const softener = new MutationObserver(l => {
  for (const m of l) {
    if (m.type === 'characterData') soften(m.target);
    else for (const n of m.addedNodes) if (n.nodeType === 1 || n.nodeType === 3) soften(n);
  }
}); // runs before the screen is painted
function drawQuiet() {
  document.documentElement.classList.toggle('quiet', quiet);
  const b = $('#brand'),
    t = quiet ? 'Show amounts' : 'Hide amounts';
  b.title = t;
  b.setAttribute('aria-label', 'Ledger. ' + t);
  b.setAttribute('aria-pressed', quiet);
  softener.disconnect();
  if (quiet) {
    softener.observe(document.body, { childList: true, characterData: true, subtree: true });
    soften(document.body);
  }
}
drawQuiet();
$('#brand').onclick = async () => {
  quiet = !quiet;
  localStorage.setItem('quiet', quiet ? 1 : 0);
  drawQuiet();
  const y = scrollY;
  await render();
  scrollTo(0, y);
};
$('#brand').onkeydown = e => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    e.currentTarget.click();
  }
};
addEventListener('hashchange', async () => {
  closePanel();
  closeLog();
  closeAdd();
  closeSheet();
  closeFind();
  hideTip();
  entering = true;
  await render();
  if (!pendingY) scrollTo(0, 0);
  pendingY = false;
}); // a drawer never stays over another page
// "Refresh prices" buttons; tap: on the iPhone, GitHub fetches the prices, about 30 s
let pricing = null;
const markPricing = () => {
  for (const b of [$('#refresh'), $('#rq')])
    if (b && pricing) {
      b.disabled = true;
      b.textContent = 'Refreshing…';
    }
};
async function refreshPrices() {
  if (pricing) return;
  pricing = api('quotes/refresh', { method: 'POST', body: { tap: true } });
  markPricing();
  let msg;
  try {
    const bad = Object.values(await pricing).filter(v => typeof v === 'string').length;
    msg = bad ? `${bad} price(s) could not be fetched` : 'Prices up to date';
  } catch (err) {
    msg = err.message;
  }
  pricing = null;
  toast(msg);
  for (const b of [$('#refresh'), $('#rq')])
    if (b) {
      b.disabled = false;
      b.textContent = 'Refresh prices';
    }
  if (document.body.classList.contains('drawer-open') || document.activeElement?.matches('input, select, textarea')) return; // never wipe what is being typed
  const y = scrollY;
  await render();
  scrollTo(0, y);
}
const pxPrev = {};
let shownRt = null; // live equity drawn on the Overview
function flashPrices() {
  document.querySelectorAll('[data-pxk]').forEach(el => {
    const k = el.dataset.pxk,
      v = Number(el.dataset.pxv),
      o = pxPrev[k];
    if (o != null && v !== o) {
      el.classList.remove('flash-up', 'flash-down');
      void el.offsetWidth;
      el.classList.add(v > o ? 'flash-up' : 'flash-down');
    }
    pxPrev[k] = v;
  });
}
setInterval(async () => {
  if (
    document.hidden ||
    liveView ||
    !['', 'positions', 'markets'].includes(current) ||
    document.body.classList.contains('drawer-open') ||
    document.activeElement?.matches('input, select, textarea')
  )
    return;
  const page = current;
  try {
    await api('quotes/refresh', { method: 'POST' });
  } catch {
    return;
  }
  if (current !== page || document.body.classList.contains('drawer-open')) return;
  if (page === '') {
    const o = await api('overview').catch(() => null);
    if (!o || current !== '') return;
    kpiCache = o;
    kpiAt = Date.now();
    if (shownRt != null && o.kpi.realtime !== shownRt) {
      const y = scrollY;
      await render();
      scrollTo(0, y);
    }
    return;
  }
  kpiAt = 0;
  if (page === 'positions') {
    const y = scrollY;
    await render();
    scrollTo(0, y);
  } else if (routes.markets.tick) {
    await routes.markets.tick();
    drawKbar(page);
    flashPrices();
  }
}, 30e3);
// the theme is fixed (always dark), so charts never need a theme redraw

// ──────────────────────────────────────────────────────────────────────────
// 5. Live: one full screen for a trading session
// ──────────────────────────────────────────────────────────────────────────
let liveView = null;
async function openLive() {
  if (liveView) return;
  const el = document.createElement('div'),
    me = (liveView = { el });
  let lock = null,
    last = null,
    busy = false,
    sized,
    events = [],
    dialAt = '';
  el.className = 'live';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Live');
  el.innerHTML = `<header><span class="logo"></span><b>Live</b><span class="lv-st muted" id="lv-st">Loading…</span><span class="lv-ck"><span id="lv-ck"></span> <i>Paris</i></span><button class="ghost small" id="lv-x">Exit <small class="muted">Esc</small></button></header>
    <div class="lv-main"><section class="lv-box" id="lv-pos"></section>
      <section class="lv-mid"><div class="dial"><div id="lv-dl"></div><div class="dl-c" id="lv-eq"></div></div><div class="lv-cw"><p id="lv-pl"><span id="lv-ml"></span><b id="lv-mo"></b></p><div id="lv-ch"></div></div></section>
      <div class="lv-side"><section class="lv-box lv-ot"><h2>Other markets</h2><div id="lv-ot"></div></section><section class="lv-box lv-ev"><h2>Next events</h2><div id="lv-ev"></div></section></div></div>
    <div class="lv-foot" id="lv-ft"></div>`;
  document.body.append(el);
  document.body.classList.add('live-on');
  const q = id => el.querySelector('#' + id),
    clock = () => {
      q('lv-ck').textContent = new Date().toLocaleTimeString(LOCALE, {
        timeZone: 'Europe/Paris',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    };
  const dial = () => {
    const at = new Date().toISOString().slice(0, 16);
    if (at === dialAt) return;
    dialAt = at;
    const [svg, text, open] = sessionDial(events);
    q('lv-dl').innerHTML = svg;
    const t = q('lv-ses');
    if (t) {
      t.textContent = text;
      t.classList.toggle('open', open);
    }
  };
  const close = () => {
    if (liveView !== me) return;
    liveView = null;
    clearInterval(t1);
    clearInterval(t2);
    clearTimeout(sized);
    document.removeEventListener('fullscreenchange', onFull);
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', wake);
    removeEventListener('hashchange', close);
    removeEventListener('resize', onSize);
    dropChart();
    hideTip();
    lock?.release().catch(() => {});
    el.remove();
    document.body.classList.remove('live-on');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    kpiAt = 0;
    render();
  };
  const onFull = () => {
      if (!document.fullscreenElement) close();
    },
    onKey = e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
  const wake = async () => {
    if (document.hidden) return;
    try {
      const l = await navigator.wakeLock?.request('screen');
      if (liveView === me) lock = l;
      else l?.release();
    } catch {}
    tick();
  };
  const dropChart = () => {
    const c = q('lv-ch')._lwc;
    if (c) {
      try {
        c.remove();
      } catch {}
      liveCharts.delete(c);
    }
    q('lv-ch').innerHTML = '';
    q('lv-ch')._lwc = null;
  };
  const chart = () => {
    if (!last) return;
    dropChart();
    const { o } = last,
      id = o.today.slice(0, 7),
      before = [...o.series].reverse().find(r => r.date < id),
      z0 = before ? before.H - before.RT : 0,
      at = new Map();
    let c = 0,
      v = 0;
    for (const r of o.series)
      if (r.date.startsWith(id)) {
        c += r.pl;
        at.set(r.date, Math.round((c - (r.H - r.RT - z0)) * 100) / 100);
      }
    const e = new Date(+id.slice(0, 4), +id.slice(5) - 1, 0),
      two = t => String(t).padStart(2, '0'),
      x = [
        `${e.getFullYear()}-${two(e.getMonth() + 1)}-${two(e.getDate())}`,
        ...Array.from({ length: +o.today.slice(8) }, (_, k) => `${id}-${two(k + 1)}`),
      ];
    lineChart(q('lv-ch'), {
      x,
      height: Math.max(160, q('lv-ch').clientHeight),
      nav: false,
      series: [
        {
          name: 'Live P/L',
          color: 'var(--neg-fill)',
          baseline: true,
          values: x.map(d => {
            if (at.has(d)) v = at.get(d);
            return v;
          }),
        },
      ],
    });
    last.month = v;
  };
  const onSize = () => {
    clearTimeout(sized);
    sized = setTimeout(() => {
      if (liveView === me) chart();
    }, 150);
  };
  const draw = (o, p, ev, al) => {
    const k = o.kpi,
      open = p.instruments.filter(i => i.positions.length).sort((a, b) => b.margin - a.margin),
      idle = p.instruments.filter(i => !i.positions.length);
    const used = open.reduce((a, i) => a + i.margin, 0),
      free = k.realtime - used,
      buf = stressBuffer(p, k.equity),
      newChart = !last || last.sig !== JSON.stringify([o.today, k.realtime, k.equity]);
    last = { o, sig: JSON.stringify([o.today, k.realtime, k.equity]) };
    q('lv-pos').innerHTML = `<h2>In motion</h2>${
      open
        .map(i => {
          const mc = mcPrice(i, p, k.equity),
            near = mc > 0 && Math.abs(mc / i.price - 1) < 0.1;
          return `<div class="lv-i"><div class="lv-ih"><b>${esc(i.id)}</b><span class="muted">${esc(i.name)}</span><span class="side-tag ${i.netQty < 0 ? 'sell' : 'buy'}">${i.netQty < 0 ? 'Sell' : 'Buy'}</span></div>
        <div class="lv-ip"><b data-pxk="live-${esc(i.id)}" data-pxv="${i.price}">${px(i.price)}</b><span class="${cls(i.dayChange)}">${spct(i.dayChange, 2)}</span></div>
        <div class="lv-ik"><div><span>Open P/L</span><b class="${cls(i.pnl)}">${signed(i.pnl)}</b></div><div title="If only this instrument moved"><span>Margin call at</span><b class="${near ? 'neg' : ''}">${mcText(i, mc)}</b></div></div></div>`;
        })
        .join('') || '<div class="empty">No open position</div>'
    }`;
    q('lv-ot').innerHTML =
      `<div class="lv-o">${idle.map(i => `<div><span>${esc(i.name)}</span><b data-pxk="live-${esc(i.id)}" data-pxv="${i.price}">${px(i.price)}</b><em class="${cls(i.dayChange)}">${spct(i.dayChange, 2)}</em></div>`).join('')}</div>`;
    const dp = dayPl(k, o.today);
    q('lv-eq').innerHTML =
      `<span>Live equity</span><b class="dl-n" data-pxk="live-rt" data-pxv="${k.realtime}">${eur(k.realtime)}</b><b class="dl-d ${cls(dp.v)}">${signed(dp.v, 2)} ${dp.label.toLowerCase()}</b><span class="dl-s" id="lv-ses"></span>`;
    q('lv-ml').textContent = `Live P/L, ${fmonth(o.today.slice(0, 7))}`;
    events = ev || [];
    dialAt = '';
    dial();
    const next = (ev || []).filter(e => e.ts * 1000 > Date.now()),
      box = q('lv-ev');
    econEvents(box, next, p);
    if (box.querySelector('.empty'))
      box.innerHTML = `<div class="empty">${ev ? 'No important event today or tomorrow' : 'Events unavailable'}</div>`;
    const share = k.latentShare,
      tone = share >= k.alertCrit ? 'crit' : share >= k.alertWarn ? 'warn' : 'good',
      mg = k.realtime > 0 ? used / k.realtime : +(used > 0);
    q('lv-ft').innerHTML =
      `<section class="lv-box"><h2>Free margin</h2><b class="lv-n ${free < 0 ? 'neg' : ''}">${eur(free)}</b><div class="bar-meter"><span style="width:${Math.min(100, mg * 100).toFixed(1)}%;background:var(--${mg > 0.8 ? 'crit' : mg > 0.5 ? 'warn' : 'good'})"></span><i style="left:50%"></i><i style="left:80%"></i></div><small class="muted">${pct(mg, 0)} of live equity used</small></section>
      <section class="lv-box"><h2>Left after stress</h2><b class="lv-n ${cls(buf)}">${signed(buf)}</b><small class="muted">${buf == null ? 'No stress price' : buf < 0 ? 'Margin call in the stress test' : 'Survives the stress test'}</small></section>
      <section class="lv-box"><h2>Open loss</h2><b class="lv-n ${k.unrealised > 0 ? 'neg' : ''}">${eur(-k.unrealised)}</b><div class="bar-meter"><span style="width:${Math.min(100, (share || 0) * 100).toFixed(1)}%;background:var(--${tone})"></span><i style="left:${k.alertWarn * 100}%"></i><i style="left:${k.alertCrit * 100}%"></i></div><small class="muted">${pct(share, 0)} of equity, alert at ${pct(share >= k.alertWarn ? k.alertCrit : k.alertWarn, 0)}</small></section>
      <section class="lv-box"><h2>Alerts</h2><div class="lv-al">${al.map(a => `<div class="al ${a.level}"><i aria-hidden="true">!</i><span>${ALERT[a.type](a)[1]}</span></div>`).join('') || '<span class="muted">Nothing to report</span>'}</div></section>`;
    const at = p.instruments
        .map(i => i.quotedAt)
        .filter(Boolean)
        .sort()
        .at(-1),
      t = at && new Date(at);
    q('lv-st').textContent = t
      ? `Prices from ${t.toDateString() === new Date().toDateString() ? '' : sdate(at) + ', '}${t.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}`
      : '';
    if (newChart) {
      chart();
      me.month = last.month;
    } // last: the chart takes the height that is left
    q('lv-mo').textContent = signed(me.month);
    q('lv-mo').className = cls(me.month);
    q('lv-st').classList.remove('neg');
    flashPrices();
  };
  const load = async () => {
    const r = await Promise.all([
      api('overview'),
      api('positions'),
      api('calendar?from=' + Math.floor(Date.now() / 1000)).catch(() => null),
      api('alerts').catch(() => []),
    ]);
    if (liveView === me) draw(...r);
  };
  const tick = async () => {
    if (busy || document.hidden || liveView !== me) return;
    busy = true;
    try {
      await api('quotes/refresh', { method: 'POST' }).catch(() => {});
      await load();
    } catch {
      if (liveView === me) {
        q('lv-st').textContent = 'Connection lost, trying again';
        q('lv-st').classList.add('neg');
      }
    } finally {
      busy = false;
    }
  };
  const t1 = setInterval(() => {
      clock();
      dial();
    }, 1000),
    t2 = setInterval(tick, 30e3);
  q('lv-x').onclick = close;
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', wake);
  addEventListener('hashchange', close);
  addEventListener('resize', onSize);
  clock();
  dial();
  q('lv-x').focus();
  // the data never waits for the full screen: refused or unanswered, the view still fills the window
  document.addEventListener('fullscreenchange', onFull);
  document.documentElement
    .requestFullscreen?.()
    .then(() => {
      if (liveView !== me) document.exitFullscreen().catch(() => {});
    })
    .catch(() => {});
  try {
    await load();
  } catch {}
  wake();
}

// ──────────────────────────────────────────────────────────────────────────
// 6. Shared widgets
// ──────────────────────────────────────────────────────────────────────────
// market hours: cash sessions of the exchanges behind the traded indices (weekends and public holidays closed; the half days before a holiday are not handled)
const SESSIONS = [
  ['New York', 'America/New_York', 570, 960, ['NSQ', 'DOW', 'SPX']],
  ['London', 'Europe/London', 480, 990, ['UK']],
  ['Frankfurt', 'Europe/Berlin', 540, 1050, ['DAX']],
  ['Paris', 'Europe/Paris', 540, 1050, ['CAC']],
  ['Tokyo', 'Asia/Tokyo', 540, 930, ['JPN']],
];
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function wall(tz, t = new Date()) {
  // weekday and minutes since midnight in a time zone
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(t)
      .map(x => [x.type, x.value]),
  );
  return { wd: WD[p.weekday], min: +p.hour * 60 + +p.minute, day: `${p.year}-${p.month}-${p.day}` };
}
const dur = m =>
  m >= 1440
    ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`
    : m >= 60
      ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
      : `${m}m`;
const dayOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10),
  weekdayOf = iso => new Date(iso + 'T00:00:00Z').getUTCDay(),
  plusDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10),
  nthDay = (y, m, wd, n) => dayOf(y, m, 1 + ((wd - weekdayOf(dayOf(y, m, 1)) + 7) % 7) + (n - 1) * 7), // nth weekday of a month
  lastMonday = (y, m) => plusDays(dayOf(y, m + 1, 0), -((weekdayOf(dayOf(y, m + 1, 0)) + 6) % 7));
// the days of a year on which an exchange stays closed, weekends aside
const closedDays = {};
function closedOn(city, y) {
  if (closedDays[city + y]) return closedDays[city + y];
  const good = goodFriday(y),
    easter = plusDays(good, 3),
    day = (m, d) => dayOf(y, m, d);
  let out;
  if (city === 'New York') {
    const moved = d => plusDays(d, { 6: -1, 0: 1 }[weekdayOf(d)] || 0); // Saturday: the Friday before, Sunday: the Monday after
    out = [weekdayOf(day(1, 1)) === 6 ? null : moved(day(1, 1)), nthDay(y, 1, 1, 3), nthDay(y, 2, 1, 3), good, lastMonday(y, 5)];
    out.push(moved(day(6, 19)), moved(day(7, 4)), nthDay(y, 9, 1, 1), nthDay(y, 11, 4, 4), moved(day(12, 25)));
  } else if (city === 'London') {
    out = [good, easter, nthDay(y, 5, 1, 1), lastMonday(y, 5), lastMonday(y, 8)];
    for (let d of [day(1, 1), day(12, 25), day(12, 26)]) {
      while (weekdayOf(d) % 6 === 0 || out.includes(d)) d = plusDays(d, 1);
      out.push(d);
    }
    if (weekdayOf(day(12, 25)) === 0) out.push(day(12, 26));
  } else if (city === 'Tokyo') {
    const sun = k => Math.floor(k + 0.242194 * (y - 1980)) - Math.floor((y - 1980) / 4), // the equinoxes
      rest = [nthDay(y, 1, 1, 2), day(2, 11), day(2, 23), day(3, sun(20.8431)), day(4, 29), day(5, 3), day(5, 4), day(5, 5)];
    rest.push(nthDay(y, 7, 1, 3), day(8, 11), nthDay(y, 9, 1, 3), day(9, sun(23.2488)), nthDay(y, 10, 1, 2), day(11, 3), day(11, 23));
    out = [...rest, day(1, 1), day(1, 2), day(1, 3), day(12, 31)];
    for (let d of rest) {
      if (rest.includes(plusDays(d, 2)) && weekdayOf(plusDays(d, 1))) out.push(plusDays(d, 1)); // a day between two holidays
      if (weekdayOf(d)) continue;
      while (rest.includes(d)) d = plusDays(d, 1);
      out.push(d);
    }
  } else {
    out = [day(1, 1), good, easter, day(5, 1), day(12, 25), day(12, 26)];
    if (city === 'Frankfurt') out.push(day(12, 24), day(12, 31));
  }
  return (closedDays[city + y] = new Set(out));
}
function sessionState([city, tz, open, close], t) {
  const { min, day } = wall(tz, t);
  for (let k = 0; k <= 14; k++) {
    const d = plusDays(day, k);
    if (weekdayOf(d) % 6 === 0 || closedOn(city, +d.slice(0, 4)).has(d)) continue;
    if (!k && min >= close) continue;
    if (!k && min >= open) return { open: true, left: close - min, done: (min - open) / (close - open) };
    return { open: false, left: k * 1440 + open - min };
  }
}
// several exchanges behind one label: those that are open, or the next to open
function spotState(names) {
  const all = names.map(n => ({ n, ...sessionState(SESSIONS.find(q => q[0] === n)) })),
    open = all.filter(s => s.open),
    first = open[0] || all.reduce((a, s) => (s.left < a.left ? s : a));
  return { ...first, shown: open.length ? open.map(s => s.n) : all.filter(s => s.left - first.left < 720).map(s => s.n) };
}
// Live: a day of 24 hours, Paris time, midnight at the top. One arc per group of exchanges, in gold for the part of the open session already gone; a dot = an important event of the next 24 hours
function sessionDial(events) {
  const now = wall('Europe/Paris').min,
    C = 250,
    at = (m, r) => {
      const a = (m / 720) * Math.PI - Math.PI / 2;
      return `${(C + Math.cos(a) * r).toFixed(1)} ${(C + Math.sin(a) * r).toFixed(1)}`;
    };
  const arc = (a, b, r) => `M${at(a, r)}A${r} ${r} 0 ${b - a > 720 ? 1 : 0} 1 ${at(b, r)}`,
    tick = (m, r1, r2, c) => `<path class="${c}" d="M${at(m, r1)}L${at(m, r2)}"/>`;
  const all = SPOTS.map((g, i) => {
    const s = SESSIONS.find(q => q[0] === g.names[0]),
      st = spotState(g.names),
      a = (((s[2] + now - wall(s[1]).min) % 1440) + 1440) % 1440;
    return { ...st, name: g.names.length > 1 ? 'Europe' : g.names[0], a, b: a + s[3] - s[2], r: i === 2 ? 176 : 196 };
  });
  const ticks =
    Array.from({ length: 96 }, (_, i) => {
      const m = i * 15,
        big = m % 180 === 0,
        hour = m % 60 === 0;
      return tick(m, 219, big ? 206 : hour ? 211 : 215, (m <= now ? 'on ' : '') + (big ? 'h3' : hour ? 'h1' : ''));
    }).join('') +
    Array.from({ length: 8 }, (_, i) => {
      const [x, y] = at(i * 180, 235).split(' ');
      return `<text x="${x}" y="${+y + 5}">${String(i * 3).padStart(2, '0')}</text>`;
    }).join('');
  const arcs = all
    .map((s, i) => {
      const mid = ((s.a + s.b) / 2) % 1440,
        low = mid > 360 && mid < 1080,
        q = low ? s.r - 12 : s.r - 24,
        id = 'dl-' + i,
        done = arc(s.a, s.a + Math.max(1, (s.b - s.a) * (s.done || 0)), s.r); // the names at the bottom are turned to be read upright
      return `<path class="ar" d="${arc(s.a, s.b, s.r)}"/>${s.open ? `<path class="gw" d="${done}"/><path class="gw two" d="${done}"/><path class="ar on" d="${done}"/>` : ''}<path id="${id}" fill="none" d="${low ? `M${at(s.b, q)}A${q} ${q} 0 0 0 ${at(s.a, q)}` : arc(s.a, s.b, q)}"/><text class="nm ${s.open ? 'on' : ''}"><textPath href="#${id}" startOffset="50%">${s.name}</textPath></text>`;
    })
    .join('');
  const dots = (events || [])
    .filter(e => e.impact === 'High' && e.country in CUR_INSTR && e.ts * 1000 > Date.now() && e.ts * 1000 < Date.now() + 864e5)
    .map(e => {
      const t = new Date(e.ts * 1000),
        [x, y] = at(wall('Europe/Paris', t).min, 219).split(' ');
      return `<circle class="ev-d" cx="${x}" cy="${y}" r="6" data-tip="${esc(`${t.toLocaleTimeString(LOCALE, { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })} · ${e.country} · ${e.title}`)}"/>`;
    })
    .join('');
  const open = all.filter(s => s.open),
    s = (open.length ? open : all).reduce((a, b) => (b.left < a.left ? b : a)),
    [hx, hy] = at(now, 219).split(' '),
    text = `${s.name} ${s.open ? 'closes' : 'opens'} in ${dur(s.left)}`;
  return [
    `<svg viewBox="0 0 500 500" role="img" aria-label="${text}"><defs><radialGradient id="dl-bg"><stop stop-color="#33302a" stop-opacity=".9"/><stop offset="1" stop-color="#151411" stop-opacity=".2"/></radialGradient></defs><circle class="rim" cx="${C}" cy="${C}" r="222" fill="url(#dl-bg)"/>${ticks}${arcs}${tick(now, 219, 188, 'hand')}${dots}<circle class="now" cx="${hx}" cy="${hy}" r="5.5"/></svg>`,
    text,
    s.open,
  ];
}
// economic events (High/Medium impact) for today and tomorrow, tied to the traded instruments
const CUR_INSTR = { USD: ['NSQ', 'DOW', 'SPX', 'OIL'], EUR: ['DAX', 'CAC'], GBP: ['UK'], JPY: ['JPN'], All: [] };
function econEvents(el, list, pos) {
  if (!el) return;
  const open = new Set((pos?.instruments || []).filter(i => i.positions.length).map(i => i.id));
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 2);
  const now = Date.now() / 1000,
    rows = list.filter(e => e.ts * 1000 < end && e.country in CUR_INSTR);
  if (!rows.length) {
    el.innerHTML = '<div class="empty">No important event today or tomorrow. Press Refresh to download this week\'s calendar.</div>';
    return;
  }
  let lastDay = '';
  el.innerHTML = `<div class="events">${rows
    .map(e => {
      const t = new Date(e.ts * 1000),
        day = t.toDateString() === new Date().toDateString() ? 'Today' : 'Tomorrow';
      const ins = CUR_INSTR[e.country],
        hit = ins.filter(i => open.has(i)),
        past = e.ts < now,
        soon = !past && e.ts - now < 3 * 3600;
      const head = day !== lastDay ? `<div class="ev-day">${day}</div>` : '';
      lastDay = day;
      return (
        head +
        `<div class="ev ${past ? 'past' : ''} ${hit.length ? 'hit' : ''}">
      <span class="ev-time">${t.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}</span>
      <span class="ev-cur ${e.country.toLowerCase()}">${esc(e.country)}</span>
      <span class="ev-imp ${e.impact === 'High' ? 'hi' : 'md'}" title="${esc(e.impact)} impact"><i></i><i></i><i></i></span>
      <span class="ev-title">${esc(e.title)}${hit.length ? `<small>Open: ${hit.join(', ')}</small>` : ins.length ? `<small class="muted">${ins.join(', ')}</small>` : ''}</span>
      <span class="ev-fp"><span>F: ${esc(e.forecast ?? '–')}</span><span>P: ${esc(e.previous ?? '–')}</span></span>
      <span class="ev-when">${past ? '<span class="muted tiny">done</span>' : soon ? `<span class="chip">in ${dur(Math.round((e.ts - now) / 60))}</span>` : ''}</span></div>`
      );
    })
    .join('')}</div>`;
}
// Overview › Markets: every instrument, the ones with open positions first
function marketList(el, pos) {
  if (!el) return;
  const list = [...pos.instruments].sort((a, b) => !!b.positions.length - !!a.positions.length);
  el.innerHTML = list
    .map(i => {
      const c = (sparkCache[i.symbol] || []).map(b => b.close);
      return `<button type="button" class="${i.positions.length ? 'hit' : ''}" data-s="${esc(i.symbol)}" title="${esc(i.name)}${i.quotedAt ? ' · quoted ' + new Date(i.quotedAt).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''} · line: 30 days"><b>${esc(i.id)}</b>${spark(c, 110, 22, 'var(--ink-2)')}<span>${px(i.price)}</span><span><em class="chg ${cls(i.dayChange)}">${i.dayChange == null ? '–' : spct(i.dayChange, 2)}</em></span></button>`;
    })
    .join('');
  el.onclick = e => {
    const b = e.target.closest('[data-s]');
    if (b) {
      marketSym = b.dataset.s;
      location.hash = '#/trading/markets/prices';
    }
  };
}
// The hand of "Can I open?": open = the trade leaves all the stress buffer, a fist = nothing left. Drawn in 3D (WebGL) only when it moves.
// P = 5 fingers x 4 joints (position, radius), K = how closed it is (0 to 1).
const HAND_GL = `precision highp float;uniform vec2 R;uniform vec4 P[20];uniform float K;
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float cyl(vec3 p,vec3 a,vec3 b,float r){vec3 ba=b-a,pa=p-a;float q=dot(ba,ba),d=dot(pa,ba);float x=length(pa*q-ba*d)-r*q,y=abs(d-q*.5)-q*.5;float X=x*x,Y=y*y*q;float e=max(x,y)<0.?-min(X,Y):((x>0.?X:0.)+(y>0.?Y:0.));return sign(e)*sqrt(abs(e))/q;}
float seg(vec3 p,vec4 a,vec4 b,out float h){vec3 pa=p-a.xyz,ba=b.xyz-a.xyz;h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);float r=mix(a.w,b.w,h);r*=1.+.13*sin(3.1416*h);r-=.016*smoothstep(.045,.02,abs(h-.17))+.012*smoothstep(.03,.015,abs(h-.84));return length(pa-ba*h)-r;}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
vec2 map(vec3 p){float h,d=1e3,m=0.;
 // palm
 vec3 q=p-vec3(0.,.02,-.02);q.x*=1.-.16*q.y;float pl=box(q,vec3(.47,.47,.15),.14);
 pl=sm(pl,length((p-vec3(-.27,-.17,.09))*vec3(1.,.72,1.25))-.225,.16);pl=sm(pl,length((p-vec3(.27,-.16,.07))*vec3(1.1,.68,1.3))-.19,.16);
 pl=sm(pl,length((p-vec3(0.,.38,.06))*vec3(.42,1.2,1.2))-.16,.12);
 float s=length(p.xy-vec2(.03,.03))-.2;pl+=.035*smoothstep(.1,-.12,s);
 float wr=cyl(p,vec3(0.,-1.7,-.04),vec3(0.,-.46,-.02),.27)-.03;wr=sm(wr,pl,.14);d=wr;
 float cu=cyl(p,vec3(0.,-.72,-.03),vec3(0.,-.5,-.02),.315)-.02;cu+=.008*smoothstep(.3,.9,sin(p.y*150.))*step(-.64,p.y);if(cu<d){d=cu;m=1.;}
 for(int f=0;f<5;f++){vec4 a,b,c,e;if(f==0){a=P[0];b=P[1];c=P[2];e=P[3];}else if(f==1){a=P[4];b=P[5];c=P[6];e=P[7];}else if(f==2){a=P[8];b=P[9];c=P[10];e=P[11];}else if(f==3){a=P[12];b=P[13];c=P[14];e=P[15];}else{a=P[16];b=P[17];c=P[18];e=P[19];}
  float bound=min(min(length(p-a.xyz),length(p-b.xyz)),min(length(p-c.xyz),length(p-e.xyz)))-.33;if(bound>d)continue;
  float x=seg(p,a,b,h);if(x<d){m=2.;}d=f==0?sm(d,x,.09):sm(d,x,.035);
  x=seg(p,b,c,h);if(x<d){d=x;m=3.;}x=seg(p,c,e,h);if(x<d){d=x;m=4.;}
  vec3 u=normalize(e.xyz-c.xyz);x=cyl(p,e.xyz-u*.015,e.xyz+u*.05,e.w*1.02)-.012;if(x<d){d=x;m=1.;}
  u=normalize(c.xyz-b.xyz);x=cyl(p,b.xyz-u*.016,b.xyz+u*.016,b.w*1.06)-.008;if(x<d){d=x;m=1.;}
  u=normalize(e.xyz-c.xyz);x=cyl(p,c.xyz-u*.014,c.xyz+u*.014,c.w*1.07)-.008;if(x<d){d=x;m=1.;}}
 return vec2(d,m);}
vec3 nor(vec3 p){vec2 e=vec2(.0012,0.);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.55);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
vec3 env(vec3 r){float w=ns(r.xy*2.6+r.z);vec3 c=mix(vec3(.008,.02,.035),vec3(.12,.24,.34),smoothstep(-.3,1.,r.y));
 c+=vec3(.95,1.,1.05)*smoothstep(.62,.86,dot(r,normalize(vec3(-.55,.62,.5)))+.12*w)*1.25;c+=vec3(.55,.75,.95)*smoothstep(.8,.93,dot(r,normalize(vec3(.85,.25,.35)))+.05*w)*.9;
 c+=vec3(.3,.45,.6)*smoothstep(.05,.0,abs(r.x*.8+r.y*.3-.18+.1*w))*step(0.,r.z)*.5;return c;}
void main(){vec2 uv=(gl_FragCoord.xy-.5*R)/R.y*2.95;uv.y+=.12;uv.x-=.10;vec3 ro=vec3(1.05,.45,5.2),ta=vec3(.02,-.02,0.),w=normalize(ta-ro),u=normalize(cross(w,vec3(0,1,0))),v=cross(u,w);vec3 rd=normalize(uv.x*u+uv.y*v+5.1*w);
 float t=3.6,g=1e3;vec2 h;bool ok=false;for(int i=0;i<90;i++){h=map(ro+rd*t);g=min(g,h.x);if(h.x<.0012){ok=true;break;}t+=h.x*.82;if(t>7.)break;}
 vec3 c=vec3(0.);float a=0.;
 if(ok){vec3 p=ro+rd*t,n=nor(p),r=reflect(rd,n);float fr=pow(1.-max(dot(n,-rd),0.),3.);float ao=clamp(map(p+n*.09).x/.09,0.,1.)*.6+.4*clamp(map(p+n*.22).x/.22,0.,1.);
  float gr=ns(p.xy*34.)*.5+ns(p.xy*90.)*.5,pat=ns(p.xy*vec2(5.,9.)+p.z*4.);
  vec3 al;float rf;if(h.y>3.5){al=vec3(.80,.88,.95);rf=.75;}else if(h.y>2.5){al=vec3(.58,.67,.75);rf=.75;}else if(h.y>1.5){al=vec3(.20,.28,.35);rf=.65;}else if(h.y>.5){al=vec3(.34,.42,.50);rf=.85;}else{al=mix(vec3(.012,.025,.04),vec3(.22,.30,.38),smoothstep(.50,.80,pat+.28*n.y)*.8);rf=.24;}
  al*=.75+.5*gr;float di=max(dot(n,normalize(vec3(-.5,.7,.6))),0.),d2=max(dot(n,normalize(vec3(.8,.1,.5))),0.);
  c=al*(.10+.95*di+.35*vec3(.6,.85,1.)*d2)*ao+env(r)*(rf*.55+.6*fr)*(.35+.65*ao)+vec3(.35,.6,.8)*fr*.55;
  // small holes
  vec2 gp=p.xy*9.,ic=floor(gp);vec2 of=vec2(hs(ic),hs(ic+7.))*.6+.2;float ho=length(fract(gp)-of);if(hs(ic+3.)>.72&&h.y!=1.&&n.z>.25)c=mix(c,vec3(.005,.012,.02),smoothstep(.10,.075,ho)),c+=vec3(.5,.65,.8)*smoothstep(.025,.0,abs(ho-.115))*.35;
  // red wires under the glass
  if(h.y<.5&&n.z>.0){float l=0.;for(int i=0;i<6;i++){float k=float(i),x=(k-2.5)*.045*(1.+2.6*smoothstep(-.55,.35,p.y))+.035*sin(p.y*(7.+k)+k*2.1)+.02;float dd=abs(p.x-x);l+=smoothstep(.010,.004,dd)*step(p.y,.30-.07*mod(k*2.,5.))+.22*exp(-dd*38.);}
   c+=vec3(1.,.13,.09)*l*(.10+1.15*K)*smoothstep(.36,.1,p.y);c+=vec3(.6,.03,.02)*K*K*exp(-dot(p.xy-vec2(.02,-.3),p.xy-vec2(.02,-.3))*14.)*(.3+pat);}
  c*=smoothstep(-1.35,-.62,p.y);a=smoothstep(-1.36,-.8,p.y);
 }else{a=.0;c=vec3(.25,.5,.7)*exp(-g*16.)*.22*smoothstep(-1.2,-.6,uv.y);a=exp(-g*16.)*.22*smoothstep(-1.2,-.6,uv.y);}
 c=c/(1.+c*.35);c=pow(c,vec3(.82));gl_FragColor=vec4(c*(ok?a:1.),a);}`;
function handPose(c) {
  const F = [],
    D = Math.PI / 180,
    e = c * c * (3 - 2 * c),
    a = [
      [-0.33, -0.2, 0.06],
      [-0.62, 0.06, 0.12],
      [-0.76, 0.36, 0.15],
      [-0.8, 0.62, 0.17],
    ],
    b = [
      [-0.33, -0.2, 0.1],
      [-0.52, 0.05, 0.3],
      [-0.36, 0.22, 0.5],
      [-0.1, 0.26, 0.56],
    ];
  a.forEach((p, i) => F.push(...p.map((v, k) => v + (b[i][k] - v) * e), [0.15, 0.125, 0.115, 0.095][i])); // thumb, between two poses
  [
    [-0.36, 0.42, 0.4, 0.27, 0.21, -9, 0.115],
    [-0.12, 0.47, 0.44, 0.3, 0.22, -2, 0.12],
    [0.13, 0.44, 0.41, 0.28, 0.21, 5, 0.115],
    [0.36, 0.36, 0.33, 0.22, 0.18, 13, 0.1],
  ].forEach(([x, y, l1, l2, l3, side, w], i) => {
    const q = Math.min(1, c + (c > 0 && c < 1 ? (i - 1.5) * 0.05 : 0)),
      s = side * (1 - q * 0.8) * D;
    let t = 0,
      p = [x, y, 0];
    F.push(...p, w * 1.05);
    [
      [l1, q * 84 + 6, 1],
      [l2, q * 98 + 7, 0.94],
      [l3, q * 50 + 5, 0.8],
    ].forEach(([l, turn, r]) => {
      t += turn * D;
      p = [p[0] + Math.sin(s) * Math.cos(t) * l, p[1] + Math.cos(t) * Math.cos(s) * l, p[2] + Math.sin(t) * l];
      F.push(...p, w * r);
    });
  });
  return F;
}
// a program that paints the whole canvas with one shader; gives the places of its inputs, or null
function glProgram(g, frag, names) {
  const pr = g.createProgram();
  for (const [t, src] of [
    [g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'],
    [g.FRAGMENT_SHADER, frag],
  ]) {
    const o = g.createShader(t);
    g.shaderSource(o, src);
    g.compileShader(o);
    g.attachShader(pr, o);
  }
  g.bindAttribLocation(pr, 0, 'a');
  g.linkProgram(pr);
  if (!g.getProgramParameter(pr, g.LINK_STATUS)) return null;
  g.useProgram(pr);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  return names.map(n => g.getUniformLocation(pr, n));
}
// one canvas for the whole session (browsers allow few of them): it moves to the new card when the page is drawn again. null = no 3D here, the bar stays
let handView;
function handOf() {
  if (handView !== undefined) return handView;
  const cv = document.createElement('canvas'),
    g = cv.getContext('webgl', { failIfMajorPerformanceCaveat: true });
  if (!g) return (handView = null);
  let loc,
    now = null,
    goal = 0,
    run = 0;
  const init = () => !!(loc = glProgram(g, HAND_GL, ['R', 'P', 'K']));
  if (!init()) return (handView = null);
  const paint = (c, k) => {
    const w = Math.round(cv.clientWidth * k),
      h = Math.round(cv.clientHeight * k);
    if (!w || !h || g.isContextLost()) return;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    g.viewport(0, 0, w, h);
    g.uniform2f(loc[0], w, h);
    g.uniform4fv(loc[1], handPose(c));
    g.uniform1f(loc[2], c);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };
  const fine = () => paint(now, Math.min(3, Math.max(2, devicePixelRatio || 1)));
  // the phone may drop the drawing while the app is in the background
  cv.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    cancelAnimationFrame(run);
    if (now != null) now = goal;
  });
  cv.addEventListener('webglcontextrestored', () => {
    if (init() && now != null) fine();
  });
  let seen = false;
  new IntersectionObserver(l => {
    const was = seen;
    seen = l.at(-1).isIntersecting;
    if (seen && !was) set(goal);
  }).observe(cv);
  function set(c) {
    // first drawing, or hand off screen: no movement
    goal = c;
    if (!seen) return;
    cancelAnimationFrame(run);
    if (now == null || Math.abs(now - c) < 0.004 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      now = c;
      return fine();
    }
    const from = now,
      t0 = performance.now(),
      step = t => {
        const p = Math.min(1, Math.max(0, (t - t0) / 420));
        now = from + (c - from) * (1 - (1 - p) ** 3);
        if (p < 1) {
          paint(now, 1);
          run = requestAnimationFrame(step);
        } else {
          now = c;
          fine();
        }
      };
    run = requestAnimationFrame(step);
  }
  return (handView = {
    cv,
    set,
    resize: () => {
      if (now != null && seen) fine();
    },
  });
}
// Overview › Can I open?: margin and stress test after a new position. Only a calculation, nothing is saved. The entries survive a price refresh.
const canOpen = { id: null, q: '', e: '' };
function canIOpen(el, pos, eq, rt) {
  if (!el) return;
  const any = pos.instruments.some(i => i.positions.length),
    buffer = any ? stressBuffer(pos, eq) : eq,
    used = pos.instruments.reduce((a, i) => a + (i.margin || 0), 0);
  const lastQty = i => [...i.positions].sort((a, b) => b.open_date.localeCompare(a.open_date))[0]?.qty || 1;
  canOpen.id =
    pos.instruments.find(i => i.id === canOpen.id)?.id || (pos.instruments.find(i => i.positions.length) || pos.instruments[0])?.id;
  const hand = handOf();
  el.innerHTML = `${hand ? '<div class="co-h"><div class="co-w"></div><div class="co-k"></div></div>' : ''}<form class="co"><label class="field wide">Instrument<select name="i">${pos.instruments.map(i => `<option value="${esc(i.id)}" ${i.id === canOpen.id ? 'selected' : ''}>${esc(i.id)} · ${i.side === 'sell' ? 'sell' : 'buy'}</option>`).join('')}</select></label>
    <label class="field">Positions<span class="co-step"><button type="button" class="icon" data-d="-0.5" aria-label="0.5 less">−</button><input name="q" inputmode="decimal" value="${esc(canOpen.q)}"><button type="button" class="icon" data-d="0.5" aria-label="0.5 more">+</button></span></label><label class="field co-live"><span>Entry price <em>live</em></span><input name="e" inputmode="decimal" value="${esc(canOpen.e)}" title="Empty = the current price"></label></form><div id="co-out"></div>`;
  const f = el.querySelector('form'),
    out = el.querySelector('#co-out'),
    inst = () => pos.instruments.find(i => i.id === f.i.value);
  const hd = el.querySelector('.co-h');
  if (hd) {
    hd.prepend(hand.cv);
    onWidth(hd, hand.resize);
  }
  const calc = () => {
    const i = inst();
    canOpen.id = i.id;
    canOpen.q = f.q.value;
    canOpen.e = f.e.value;
    f.q.placeholder = num(lastQty(i));
    f.e.placeholder = i.price ? px(i.price) : '';
    const q = f.q.value.trim() ? Number(clean(f.q.value)) : lastQty(i),
      e = f.e.value.trim() ? Number(clean(f.e.value)) : i.price;
    if (!(q > 0) || !(e > 0)) {
      out.innerHTML = '<p class="muted tiny">Enter a number of positions and a price.</p>';
      if (hd) hd.querySelector('.co-w').innerHTML = hd.querySelector('.co-k').innerHTML = '';
      return;
    }
    const r = openImpact(i, q, e, buffer),
      free = rt - used - r.margin,
      share = rt > 0 ? (used + r.margin) / rt : 1;
    // margin-call price if this position is added and only this instrument moves
    const dq = (i.side === 'sell' ? -1 : 1) * q,
      mc = mcPrice(
        {
          ...i,
          positions: [1],
          netQty: (i.netQty || 0) + dq,
          margin: (i.margin || 0) + r.margin,
          pnl: (i.pnl || 0) + (i.price - e) * dq * i.perPoint,
        },
        {
          instruments: pos.instruments.map(x =>
            x.id === i.id ? { ...x, margin: (x.margin || 0) + r.margin, pnl: (x.pnl || 0) + (i.price - e) * dq * i.perPoint } : x,
          ),
        },
        eq,
      );
    const keep = buffer > 0 && r.buffer != null ? r.buffer / buffer : null,
      gauge =
        keep == null || hd
          ? ''
          : `<div class="co-g ${keep < 0.2 ? 'bad' : keep < 0.5 ? 'warn' : 'ok'}" title="Left after stress with this trade, out of today's ${eur(buffer)}"><span style="width:${(Math.max(0, Math.min(1, keep)) * 100).toFixed(1)}%"></span></div>`;
    const [tone, word, why] =
      free < 0
        ? ['no', 'No', 'Not enough free margin']
        : r.buffer == null
          ? ['wait', 'Check', 'No stress price, so the stress test is not known']
          : r.buffer < 0
            ? ['no', 'No', 'Margin call in the stress test']
            : share > 0.5
              ? ['wait', 'Careful', 'More than half of the live equity used as margin']
              : ['yes', 'Yes', 'Survives the stress test'];
    // biggest size that still gets a "Yes" or "Careful": the free margin and the stress buffer both have to hold
    const max = Math.max(
      0,
      Math.min((rt - used) / (r.margin / q), r.buffer == null ? Infinity : r.buffer < 0 ? (q * buffer) / (buffer - r.buffer) : q + r.left),
    );
    if (hd) {
      hd.querySelector('.co-w').innerHTML = `<b class="${tone}">${word}</b>`;
      hd.querySelector('.co-k').innerHTML = keep == null ? '' : `<b>${pct(Math.max(0, keep), 0)}</b><small>safety left</small>`;
      hand.cv.setAttribute('role', 'img');
      hand.cv.setAttribute('aria-label', `${word}: ${why}`);
      hand.set(tone === 'no' ? 1 : keep == null ? 0.5 : Math.max(0, Math.min(1, 1 - keep)));
    }
    out.innerHTML = `<div class="co-v ${tone}">${hd ? '' : `<b>${word}</b>`}<span>${why}</span></div><div class="np-out"><div><span>Margin needed</span><b>${eur(r.margin)}</b></div><div><span>Free margin after</span><b class="${free < 0 ? 'neg' : ''}">${eur(free)}</b></div>
      ${r.buffer == null ? '' : `<div class="co-sb"><span>Left after stress</span><b class="${cls(r.buffer)}">${signed(r.buffer)}${keep != null && !hd ? ` <small class="muted">${pct(Math.max(0, keep), 0)} left</small>` : ''}</b>${gauge}</div><div title="The biggest size your free margin and the stress test allow"><span>Max size for this trade</span><b>${num(Math.floor(max * 10 + 1e-6) / 10, 1)} positions</b></div>`}
      <div title="If this position is added and only ${esc(i.id)} moves"><span>Margin call at</span><b>${mcText(i, mc)}</b></div></div>
      <button type="button" class="co-go" id="co-add">Log this trade</button>`;
    out.querySelector('#co-add').onclick = () =>
      newPosition(pos, rt, used, buffer, { instrument: i.id, qty: q, price: Math.round(e * 100) / 100 });
  };
  f.oninput = calc;
  f.i.onchange = () => {
    f.e.value = '';
    f.q.value = '';
    calc();
  };
  f.querySelectorAll('[data-d]').forEach(
    b =>
      (b.onclick = () => {
        const now = f.q.value.trim() ? Number(clean(f.q.value)) : Number(clean(f.q.placeholder)) || 0;
        f.q.value = num(Math.max(0.5, Math.round((now + Number(b.dataset.d)) * 2) / 2));
        calc();
      }),
  );
  f.onsubmit = e => e.preventDefault();
  calc();
}
// tiny SVG line with a soft fill; colour follows the direction over the window
function spark(values, w = 180, h = 46, color) {
  const v = values.filter(x => x != null);
  if (v.length < 2) return '<div class="spark empty-spark"></div>';
  const lo = Math.min(...v),
    hi = Math.max(...v),
    sp = hi - lo || 1,
    up = v.at(-1) >= v[0],
    col = color ? color : up ? 'var(--pos)' : 'var(--neg)';
  const pts = v.map((x, i) => [(i / (v.length - 1)) * w, 4 + (1 - (x - lo) / sp) * (h - 8)]);
  const line = pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' '),
    id = 'g' + Math.random().toString(36).slice(2, 8);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".16"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    <polygon points="0,${h} ${line} ${w},${h}" fill="url(#${id})"/><polyline points="${line}" fill="none" stroke="${col}" stroke-width="1.3" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
const MOVE_KIND = t => (/withdrawal/i.test(t) ? 'wd' : 'dep');
const movementsTable = list =>
  list.length
    ? `<div class="table-wrap"><table class="moves"><thead><tr><th>Date</th><th>Account</th><th>Type</th><th class="r">Amount</th></tr></thead>
  <tbody>${list.map(m => `<tr><td>${fdate(m.date)}</td><td>${esc(m.account)}</td><td><span class="pill ${MOVE_KIND(m.type)}">${esc(m.type)}</span></td><td class="r num ${cls(m.amount)}">${signed(m.amount, 2)}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="empty">No movement</div>';
// semicircle gauge — parts: [{ label, value, color }] (positive values only), total shown in the middle
function gauge(parts, centerLabel, centerValue) {
  const pos = parts.filter(p => p.value > 0),
    total = pos.reduce((a, p) => a + p.value, 0) || 1;
  const R = 92,
    W = 18,
    cx = 110,
    cy = 104,
    gap = 0.025;
  const pt = a => [cx - R * Math.cos(a), cy - R * Math.sin(a)];
  let a0 = 0;
  const arcs = pos
    .map(p => {
      const a1 = a0 + (Math.PI * p.value) / total,
        s = a0 + (a0 ? gap / 2 : 0),
        e = a1 - (a1 < Math.PI - 1e-9 ? gap / 2 : 0);
      a0 = a1;
      const [x1, y1] = pt(s),
        [x2, y2] = pt(e);
      return `<path d="M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}" stroke="${p.color}" stroke-width="${W}" fill="none" stroke-linecap="butt"><title>${esc(p.label)}: ${eur(p.value)} (${pct(p.value / total, 0)})</title></path>`;
    })
    .join('');
  return `<svg viewBox="0 0 220 120" class="gauge"><path d="M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy}" stroke="var(--surface-2)" stroke-width="${W}" fill="none"/>${arcs}
    <text x="${cx}" y="${cy - 26}" text-anchor="middle" class="g-l">${esc(centerLabel)}</text><text x="${cx}" y="${cy - 4}" text-anchor="middle" class="g-v">${esc(centerValue)}</text></svg>`;
}

// ──────────────────────────────────────────────────────────────────────────
// 7. Drawings shared by the pages
// ──────────────────────────────────────────────────────────────────────────
// rays from one point; every ray and every dot is data. rays: [{ a: angle, r: 0..1, dots, tone: 'up'|'down', tip, last }]
function bloom(el, rays, { ox = 0.5, oy = 0.5, rx = 0.42, ry = 0.42, bend = 0, spread = 0, along = false, ring = null } = {}) {
  if (!el || !rays.length) return;
  const cv = el.querySelector('canvas') || el.appendChild(document.createElement('canvas'));
  cv.className = 'viz';
  let w = 0,
    h = 0,
    on = -1,
    seg = -1,
    pts = [];
  const rim = () => Math.min(w, h) / 2 - 34; // radius of the ring, with room for the month names
  const seed = n => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return s - Math.floor(s);
  };
  const draw = () => {
    w = el.clientWidth;
    h = el.clientHeight;
    if (!w || !h) return;
    const dpr = devicePixelRatio || 1;
    cv.width = w * dpr;
    cv.height = h * dpr;
    const g = cv.getContext('2d'),
      x0 = w * ox,
      y0 = h * oy,
      R = ring ? [rim() - 14, rim() - 14] : [w * rx, h * ry];
    g.scale(dpr, dpr);
    pts = [];
    if (ring) {
      g.font = '400 13px Inter, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      ring.forEach((m, k) => {
        const pad = Math.min(0.012, (m.a0 - m.a1) / 5),
          mid = (m.a0 + m.a1) / 2,
          len = (m.a0 - m.a1) * rim();
        g.beginPath();
        g.arc(x0, y0, rim(), -m.a0 + pad, -m.a1 - pad);
        g.lineWidth = k === seg ? 9 : 6;
        g.strokeStyle = m.last ? '#f9f6f0' : m.tone === 'down' ? '#b92f47' : '#1f9d6b';
        g.globalAlpha = k === seg || m.last ? 1 : 0.75;
        g.stroke();
        g.globalAlpha = 1;
        g.fillStyle = k === seg || m.last ? '#f9f6f0' : '#d4ba7e';
        if (len > 27) g.fillText(m.label, x0 + Math.cos(mid) * (rim() + 21), y0 - Math.sin(mid) * (rim() + 14));
      });
    }
    const glow = g.createRadialGradient(x0, y0, 0, x0, y0, Math.min(w, h) * 0.3);
    glow.addColorStop(0, 'rgba(207,178,112,.4)');
    glow.addColorStop(1, 'rgba(207,178,112,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    rays.forEach((q, k) => {
      const at = (r, a = q.a) => [x0 + Math.cos(a) * r * R[0], y0 - Math.sin(a) * r * R[1]],
        [x, y] = at(q.r),
        hot = k === on || q.last,
        rgb = q.tone === 'down' ? '240,113,74' : '226,194,112';
      const line = g.createLinearGradient(x0, y0, x, y);
      line.addColorStop(0, `rgba(${q.tone === 'down' ? rgb : '250,238,205'},${hot ? 1 : 0.55})`);
      line.addColorStop(1, `rgba(${rgb},${hot ? 0.9 : 0.16})`);
      const [cx, cy] = at(q.r * 0.55, q.a + bend);
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(cx, cy, x, y);
      g.strokeStyle = line;
      g.lineWidth = hot ? 1.3 : 0.6;
      g.stroke();
      for (let n = 0; n < q.dots; n++) {
        // one dot per trade at the end of the ray, or per day along it
        const s = seed(k * 31 + n + 1),
          t = seed(k * 17 + n * 3 + 5);
        let dx, dy;
        if (along) {
          const f = (n + 1) / q.dots;
          dx = (1 - f) ** 2 * x0 + 2 * f * (1 - f) * cx + f * f * x;
          dy = (1 - f) ** 2 * y0 + 2 * f * (1 - f) * cy + f * f * y;
        } else [dx, dy] = at(q.r + (n ? (s - 0.65) * spread : 0), q.a + (n ? (t - 0.5) * spread * 0.5 : 0));
        g.fillStyle = hot
          ? q.last && k !== on
            ? '#f4d77a'
            : '#fff'
          : s > 0.45
            ? `rgba(249,246,240,${(0.5 + t * 0.5).toFixed(2)})`
            : `rgba(${rgb},${(0.55 + t * 0.45).toFixed(2)})`;
        g.beginPath();
        g.arc(dx, dy, 0.7 + t * 0.8 + (hot ? 0.6 : 0), 0, 7);
        g.fill();
      }
      pts.push([x, y]);
    });
    g.fillStyle = '#f9f6ef';
    g.shadowColor = '#cfb270';
    g.shadowBlur = 18;
    g.beginPath();
    g.arc(x0, y0, 2.6, 0, 7);
    g.fill();
    g.shadowBlur = 0;
  };
  cv.onmousemove = e => {
    const b = cv.getBoundingClientRect(),
      mx = e.clientX - b.left,
      my = e.clientY - b.top;
    let best = -1,
      d = 900;
    pts.forEach(([x, y], k) => {
      const v = (x - mx) ** 2 + (y - my) ** 2;
      if (v < d) {
        d = v;
        best = k;
      }
    });
    let sg = -1;
    if (ring) {
      const x = mx - w * ox,
        y = h * oy - my;
      if (Math.hypot(x, y) > rim() - 8) {
        best = -1;
        if (Math.hypot(x, y) < rim() + 22) {
          const a = Math.atan2(y, x);
          sg = ring.findIndex(m => [a, a + 2 * Math.PI].some(t => t <= m.a0 && t >= m.a1));
        }
      }
    }
    if (best !== on || sg !== seg) {
      on = best;
      seg = sg;
      draw();
    }
    if (on < 0 && seg < 0) hideTip();
    else showTip(e, seg < 0 ? rays[on].tip : ring[seg].tip);
  };
  cv.onmouseleave = () => {
    on = seg = -1;
    hideTip();
    draw();
  };
  draw();
  const ro = new ResizeObserver(() => {
    if (!cv.isConnected) return ro.disconnect();
    if (el.clientWidth !== w || el.clientHeight !== h) draw();
  });
  ro.observe(el);
}
// one ray per open position: length = move against the entry, one dot per day held
const posRays = i => {
  const l = [...i.positions].sort((a, b) => a.open_date.localeCompare(b.open_date)),
    top = Math.max(0.01, ...l.map(p => Math.abs(p.move || 0)));
  return l.map((p, k) => ({
    a: Math.PI / 2 - (k / l.length) * 2 * Math.PI,
    r: 0.28 + (0.72 * Math.abs(p.move || 0)) / top,
    dots: Math.max(3, Math.min(34, p.days)),
    tone: p.pnl < 0 ? 'down' : 'up',
    tip:
      `<div class="t">${fdate(p.open_date)}</div>` +
      tipLine('', 'Entry', px(p.entry_price)) +
      tipLine('', 'Move', spct(p.move)) +
      tipLine('', 'Net P/L', signed(p.pnl, 2)) +
      tipLine('', 'Held', `${p.days} d`),
  }));
};
// instrument frame: the positions as rays, then the result
const instFace = (
  i,
  tail,
) => `<span class="tag ${i.netQty < 0 ? 'short' : 'long on'}">${i.netQty < 0 ? 'Short' : 'Long'} ${num(Math.abs(i.netQty), 2)}</span><span class="vz" data-bloom="${esc(i.id)}"></span>
  <span class="r"><span class="u"><span>${esc(i.name)}</span><b class="big ${cls(i.pnl)}">${signed(i.pnl)}</b><small>${i.positions.length} position${i.positions.length === 1 ? '' : 's'}</small></span>
  <span class="d"><span><b data-pxk="${esc(i.id)}" data-pxv="${i.price}">${px(i.price)}</b> <span class="${cls(i.dayChange)}">${i.dayChange == null ? '' : spct(i.dayChange, 2)}</span></span><span class="go">${tail}</span></span></span>`;
const drawInst = (root, list) =>
  root.querySelectorAll('[data-bloom]').forEach(el => {
    const i = list.find(x => x.id === el.dataset.bloom);
    if (i) bloom(el, posRays(i), { rx: 0.38, ry: 0.38, bend: 0.25, along: true });
  });
// curved ruler: stress price, average entry, ATH or reference, the entries as ticks, the price as the needle; lit = the way left to the stress price
const priceRule = i => {
  const st = i.stress?.price,
    es = i.positions.map(p => p.entry_price).filter(Boolean),
    all = [i.price, i.avg, i.anchor, st, ...es].filter(v => v > 0);
  if (!(i.price > 0) || all.length < 3) return '';
  const lo = Math.min(...all),
    hi = Math.max(...all),
    gap = hi - lo || 1,
    f = v => 0.03 + ((v - lo) / gap) * 0.94,
    W = 720,
    cr = 1000,
    span = 2 * Math.asin(330 / cr);
  const at = (t, r) => {
    const a = -Math.PI / 2 + (t - 0.5) * span;
    return [+(W / 2 + Math.cos(a) * r).toFixed(1), +(1056 + Math.sin(a) * r).toFixed(1)];
  };
  const tick = (t, r1, r2, c, tip = '') => {
    const [x1, y1] = at(t, r1),
      [x2, y2] = at(t, r2);
    return `<line class="${c}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${tip && `<title>${tip}</title>`}</line>`;
  };
  const marks = [
      [st, 'Stress', 'st'],
      [i.avg, 'Entry', 'av'],
      [i.anchor, i.side === 'sell' ? 'Reference' : 'ATH', 'an'],
    ].filter(m => m[0] > 0),
    shown = [];
  for (const m of marks) {
    const near = shown.find(q => Math.abs(f(q.v) - f(m[0])) < 0.13);
    if (near) {
      near.t += ' · ' + m[1];
      near.tip += ', ' + m[1] + ' ' + px(m[0]);
    } else shown.push({ v: m[0], t: m[1], tip: m[1] + ' ' + px(m[0]) });
  }
  const n = 80,
    a = st > 0 ? Math.min(f(st), f(i.price)) : 2,
    b = st > 0 ? Math.max(f(st), f(i.price)) : 2,
    [nx, ny] = at(f(i.price), 966),
    left = st > 0 ? Math.abs(st / i.price - 1) : null;
  return `<div class="rule"><svg viewBox="0 0 ${W} 128" role="img" aria-label="Price between ${shown.map(q => q.tip).join(', ')}">${Array.from({ length: n + 1 }, (_, k) => tick(k / n, k % 10 ? 992 : 986, 1000, k / n >= a && k / n <= b ? 'f' : '')).join('')}
    ${es.map(v => tick(f(v), 1003, 1009, 'en')).join('')}${marks.map(m => tick(f(m[0]), 984, 1012, m[2], `${m[1]} ${px(m[0])}`)).join('')}${shown
      .map(q => {
        const t = f(q.v),
          [x, y] = at(t, 1022);
        return `<text x="${t < 0.12 ? Math.max(4, x - 16) : t > 0.88 ? Math.min(W - 4, x + 16) : x}" y="${y}" text-anchor="${t < 0.12 ? 'start' : t > 0.88 ? 'end' : 'middle'}">${q.t}<title>${q.tip}</title></text>`;
      })
      .join('')}
    <path class="nd" d="M0 -18L6 2H-6Z" transform="translate(${nx} ${ny}) rotate(${(((f(i.price) - 0.5) * span * 180) / Math.PI).toFixed(1)})"/></svg>${left == null ? '' : `<small><b>${pct(left, 1)}</b> to the stress price</small>`}</div>`;
};
// one rounded bar per month, the last one in gold; losses hang in red under the zero line. rows = [{ l, v, tip }]
function pillChart(el, rows, fmt) {
  if (!rows.length) return;
  const v = rows.map(r => r.v),
    hi = Math.max(0, ...v),
    lo = Math.min(0, ...v),
    span = hi - lo || 1,
    top = 22,
    bot = lo < 0 ? 22 : 0,
    H = 104,
    zero = bot + (-lo / span) * H;
  el.innerHTML = `<div class="pills" style="--h:${top + H + bot}px;--z:${zero.toFixed(1)}px">${rows
    .map((r, i) => {
      const h = r.v ? Math.max(5, (Math.abs(r.v) / span) * H) : 2,
        neg = r.v < 0;
      return `<div class="${i === rows.length - 1 ? 'on' : ''}${neg ? ' neg' : ''}" data-tip="${esc(r.tip)}"><p><b style="bottom:${(neg ? zero - h - 20 : zero + h + 4).toFixed(1)}px">${fmt(r.v)}</b><i class="${h >= 24 ? 'dot' : ''}" style="height:${h.toFixed(1)}px;bottom:${(neg ? zero - h : zero).toFixed(1)}px"></i></p><span>${r.l}</span></div>`;
    })
    .join('')}</div>`;
}
// Overview › Market hours: a globe made of dots, lighter where it is day, with the exchanges, their next opening or closing and the open positions. LAND = outlines of the land, lon,lat
const LAND =
  `-168,66 -162,70 -156,71 -141,70 -128,70 -115,68 -108,68 -95,68 -94,72 -85,69 -82,67 -87,64 -94,61 -94,58 -88,56 -82,55 -80,51 -78,53 -77,57 -78,62 -72,62 -69,59 -64,60 -61,56 -56,52 -60,50 -66,50 -65,48 -61,46 -66,44 -70,43 -70,41 -74,40 -76,37 -76,35 -81,31 -80,26 -81,25 -83,29 -89,30 -94,29 -97,27 -97,22 -95,18 -91,18 -90,21 -87,21 -88,16 -83,15 -83,10 -79,9 -77,8 -80,7 -84,9 -87,13 -94,16 -102,18 -106,22 -110,27 -114,31 -115,30 -110,23 -113,26 -117,33 -121,35 -124,40 -124,48 -130,54 -136,59 -146,61 -152,59 -160,56 -164,54 -158,58 -162,60 -166,62 -161,64
-80,73 -70,70 -62,66 -66,62 -72,64 -78,65 -74,68 -88,71 -89,73
-117,73 -105,73 -102,69 -115,69
-72,78 -60,82 -20,82 -20,74 -24,70 -40,65 -43,60 -50,62 -53,67 -55,71 -60,76
-85,22 -80,23.5 -74,20 -78,20
-74,20 -68,19 -71,17.5
-77,8 -72,12 -62,10 -52,5 -50,0 -44,-2 -35,-5 -35,-9 -39,-13 -39,-18 -41,-22 -48,-26 -49,-29 -53,-34 -57,-35 -57,-38 -62,-39 -65,-43 -66,-47 -69,-51 -68,-55 -74,-52 -75,-46 -73,-38 -71,-30 -70,-18 -76,-14 -81,-5 -80,0 -78,3
-9,37 -9,43 -2,43 -1,46 -5,48 2,51 5,53 8,54 8,57 11,57 10,54 14,54 19,54 21,57 24,59 30,60 25,60 21,61 25,65 22,66 17,61 18,60 16,56 13,55 11,59 7,58 5,60 6,63 12,66 18,70 26,71 32,70 41,67 38,65 35,64 40,65 44,66 44,68 54,68 60,69 68,69 68,73 73,71 75,73 87,75 104,78 113,74 128,73 140,73 160,70 171,70 180,69 180,65 177,62 170,60 163,58 162,55 157,51 156,57 163,61 155,59 143,59 135,55 141,53 140,48 131,43 129,41 129,36 126,34 126,38 122,40 118,39 122,37 119,35 122,31 121,28 117,23 110,21 106,20 109,14 107,10 105,9 102,13 100,13 100,8 104,2 101,3 98,8 98,15 94,17 91,22 87,21 80,15 80,11 77,8 73,16 72,21 67,24 60,25 57,26 50,30 48,30 51,25 54,24 56,26 60,22 55,17 44,12 39,21 35,28 34,31 36,36 30,36 27,37 27,40 33,42 41,41 37,45 39,47 34,45 31,46 28,44 29,41 23,40 24,38 22,36 19,41 13,45 18,40 16,38 12,42 8,44 3,43 -1,38 -5,36
-5,50 1,51 1,53 -2,56 -2,58 -6,58 -3,54 -5,52
-10,52 -6,52 -6,55 -9,54
-24,65 -19,63 -13,65 -16,66.5 -22,66.5
52,71 58,71 68,77 60,76
-17,15 -16,21 -10,30 -6,35 10,37 11,34 20,31 32,31 35,27 37,21 43,12 51,12 46,3 40,-4 40,-15 35,-20 35,-24 32,-28 27,-34 18,-34 15,-27 12,-17 13,-8 9,0 9,4 4,6 -7,4 -13,8
44,-17 49,-12 50,-16 47,-25 44,-24
130,31 135,33 141,35 143,39 141,42 137,37 131,35
140,42 146,43 142,46
95,5 98,4 105,-4 106,-7 101,-4
105,-6 115,-7 115,-9 106,-8
109,1 117,7 118,1 115,-4 110,-3
120,1 125,1 122,-5 119,-4
120,18 122,18 126,8 122,8 121,13
131,0 141,-3 151,-10 141,-9 138,-7
114,-22 122,-17 129,-15 132,-11 136,-12 136,-15 140,-17 142,-11 146,-19 153,-26 150,-37 144,-38 138,-34 132,-32 124,-33 115,-34
144,-41 149,-41 147,-44
173,-35 179,-38 175,-41.5
172,-41 175,-42 168,-47 166,-46`
    .split('\n')
    .map(l => l.split(' ').map(p => p.split(',').map(Number)));
const RAD = Math.PI / 180,
  onSphere = (lon, lat) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)],
  dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
let globeDots = null; // points spread evenly over the land, worked out once
function landDots() {
  if (globeDots) return globeDots;
  const inside = (p, lon, lat) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [a, b] = p[i],
        [d, e] = p[j];
      if (b > lat !== e > lat && lon < ((d - a) * (lat - b)) / (e - b) + a) c = !c;
    }
    return c;
  };
  globeDots = [];
  const N = 26000,
    caspian = [
      [48, 46],
      [53, 46],
      [53, 37],
      [49, 38],
    ];
  for (let i = 0; i < N; i++) {
    const lat = Math.asin(1 - (2 * (i + 0.5)) / N) / RAD,
      lon = ((i * 137.50776) % 360) - 180;
    if (LAND.some(p => inside(p, lon, lat)) && !inside(caspian, lon, lat))
      globeDots.push({ v: onSphere(lon, lat), n: ((i * 7919) % 101) / 101 });
  }
  return globeDots;
}
// markets close together share one label; in the order in which they open. ins = instruments without an exchange in SESSIONS
const SPOTS = [
  { names: ['Tokyo'], c: 'tl' },
  { names: ['London', 'Frankfurt', 'Paris'], c: 'tr' },
  { names: ['New York'], c: 'bl', ins: ['OIL'] },
];
const CITY = { 'New York': [-74, 40.7], London: [-0.1, 51.5], Frankfurt: [8.7, 50.1], Paris: [2.3, 48.9], Tokyo: [139.7, 35.7] };
const GLOBE_AT = [
  [122, 24],
  [-14, 30],
  [-38, 26],
]; // view for each spot: [lon, lat] in the middle
let globeView = null; // where the globe was left: { key, lon, lat }
function marketGlobe(el, pos) {
  el.innerHTML = '<div class="globe"><canvas role="img"></canvas>' + SPOTS.map(s => `<div class="gl-c ${s.c}"></div>`).join('') + '</div>';
  const box = el.firstChild,
    cv = box.firstChild,
    cards = [...box.querySelectorAll('.gl-c')],
    c = cv.getContext('2d'),
    cities = SPOTS.map(s => s.names.map(n => onSphere(...CITY[n])));
  let W = 0,
    H = 0,
    spots = [],
    sun = [1, 0, 0],
    cur = 0,
    frame = 0;
  const state = () => {
    const now = new Date(),
      day = (now - Date.UTC(now.getUTCFullYear(), 0, 0)) / 864e5;
    sun = onSphere(180 - (now.getUTCHours() + now.getUTCMinutes() / 60) * 15, -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365.25));
    const at = (left, wd) =>
        new Date((Math.floor(Date.now() / 6e4) + left) * 6e4).toLocaleString(LOCALE, {
          ...(wd ? { weekday: 'short' } : {}),
          hour: '2-digit',
          minute: '2-digit',
        }),
      today = left => new Date(Date.now() + left * 6e4).toDateString() === now.toDateString();
    spots = SPOTS.map(s => {
      const st = spotState(s.names),
        ids = [...SESSIONS.filter(q => s.names.includes(q[0])).flatMap(q => q[4]), ...(s.ins || [])];
      return {
        ...st,
        names: s.names,
        when: st.open ? `open, to ${at(st.left)}` : `opens ${at(st.left, !today(st.left))}`,
        held: (pos?.instruments || []).filter(i => ids.includes(i.id) && i.positions.length),
      };
    });
    const open = spots.map((s, i) => (s.open ? i : -1)).filter(i => i >= 0),
      next = spots.reduce((a, s, i) => (!s.open && (a < 0 || s.left < spots[a].left) ? i : a), -1);
    cur = open.length ? open.at(-1) : (next + 2) % 3; // the last market to have opened; all closed: the one before the next to open
    spots.forEach((s, i) => {
      cards[i].classList.toggle('open', s.open);
      cards[i].innerHTML =
        `<b>${s.shown.join(', ')}</b><small title="${s.open ? 'Closes' : 'Opens'} in ${dur(s.left)}">${s.when}</small>${s.held.map(i => `<a href="#/trading/positions">${esc(i.id)} <span>${i.positions.length} open</span> ${i.pnl == null ? '' : `<b class="${cls(i.pnl)}">${signed(i.pnl)}</b>`}</a>`).join('')}`;
    });
    cv.setAttribute('aria-label', spots.map(s => `${s.shown.join(', ')} ${s.when}`).join('; '));
    const look = open.length ? cur : next;
    return { key: spots.map(s => +s.open).join(''), lon: GLOBE_AT[look][0], lat: GLOBE_AT[look][1] };
  };
  const draw = () => {
    if (!W || !globeView) return;
    const R = Math.min(W / 2.42, H * 0.42),
      cx = W / 2,
      cy = H / 2,
      l0 = globeView.lon * RAD,
      p0 = globeView.lat * RAD,
      right = [-Math.sin(l0), Math.cos(l0), 0],
      up = [-Math.sin(p0) * Math.cos(l0), -Math.sin(p0) * Math.sin(l0), Math.cos(p0)],
      front = onSphere(globeView.lon, globeView.lat);
    const to = v => [cx + R * dot3(v, right), cy - R * dot3(v, up), dot3(v, front)],
      disc = (x, y, r, fill) => {
        c.fillStyle = fill;
        c.beginPath();
        c.arc(x, y, r, 0, 7);
        c.fill();
      };
    const glow = (x, y, r0, r1, stops) => {
      const g = c.createRadialGradient(x, y, r0, x, y, r1);
      stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
      return g;
    };
    const path = (n, f) => {
      c.beginPath();
      let on = false;
      for (let i = 0; i <= n; i++) {
        const [x, y, z] = to(f(i / n)),
          seen = z > 0 || Math.hypot(x - cx, y - cy) > R;
        if (seen) on ? c.lineTo(x, y) : c.moveTo(x, y);
        on = seen;
      }
      c.stroke();
    };
    c.clearRect(0, 0, W, H);
    c.setLineDash([]);
    disc(cx, cy, R * 1.2, glow(cx, cy, R * 0.92, R * 1.2, ['rgba(207,178,112,.42)', 'rgba(207,178,112,0)']));
    disc(cx, cy, R, glow(cx - R * 0.2, cy - R * 0.25, R * 0.1, R * 1.25, ['#2c2924', '#191715', '#33302a']));
    c.strokeStyle = 'rgba(218,202,163,.09)';
    c.lineWidth = 0.7;
    for (let a = -180; a < 180; a += 20) path(60, t => onSphere(a, -90 + 180 * t));
    for (let a = -60; a <= 60; a += 20) path(80, t => onSphere(-180 + 360 * t, a));
    const lit = cities.filter((_, i) => spots[i].open).flat(),
      s1 = R / 116,
      layers = [[], [], []];
    for (const { v, n } of landDots()) {
      const z = dot3(v, front);
      if (z < 0.03) continue;
      const near = lit.some(q => dot3(v, q) > Math.cos((3 + n * 22) * RAD));
      layers[near ? 2 : dot3(v, sun) > 0 ? 1 : 0].push(v);
    }
    ['rgba(193,156,70,.62)', 'rgba(229,218,191,.8)', 'rgba(255,208,115,.85)'].forEach((color, k) => {
      const s = k === 2 ? s1 * 1.3 : s1;
      c.fillStyle = color;
      for (const v of layers[k]) c.fillRect(cx + R * dot3(v, right) - s / 2, cy - R * dot3(v, up) - s / 2, s, s);
    });
    c.strokeStyle = 'rgba(219,204,166,.8)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(cx, cy, R, 0, 7);
    c.stroke();
    // the relay: a full line from the market before, dashes to the one after
    const arc = (a, b, color, dash) => {
      const w = Math.acos(Math.max(-1, Math.min(1, dot3(a, b))));
      c.strokeStyle = color;
      c.lineWidth = 1.5;
      c.setLineDash(dash);
      path(60, t => {
        const k = 1 + 0.22 * Math.sin(Math.PI * t),
          m = (Math.sin((1 - t) * w) / Math.sin(w)) * k,
          q = (Math.sin(t * w) / Math.sin(w)) * k;
        return a.map((x, i) => x * m + b[i] * q);
      });
      c.setLineDash([]);
    };
    if (spots[cur].open) arc(cities[(cur + 2) % 3][0], cities[cur][0], 'rgba(219,204,166,.9)', []);
    arc(cities[cur][0], cities[(cur + 1) % 3][0], 'rgba(244,207,130,.95)', [5, 4]);
    spots.forEach((s, i) => {
      const pts = cities[i].map(to),
        [x, y, z] = pts[0];
      if (z > 0.2) {
        const d = cards[i],
          l = d.offsetLeft,
          t = d.offsetTop,
          b = t + d.offsetHeight;
        c.strokeStyle = s.open ? 'rgba(244,207,130,.75)' : 'rgba(217,202,163,.5)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(Math.max(l + 10, Math.min(l + d.offsetWidth - 10, x)), t > y ? t : b);
        c.lineTo(x, y);
        c.stroke();
      }
      for (const [x, y, z] of pts)
        if (z > 0) {
          const r = s.open ? 20 : 9;
          disc(
            x,
            y,
            r,
            glow(x, y, 0, r, s.open ? ['rgba(255,215,130,.85)', 'rgba(255,215,130,0)'] : ['rgba(227,216,188,.7)', 'rgba(227,216,188,0)']),
          );
          disc(x, y, 2.3, '#fff');
        }
    });
  };
  const redraw = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  };
  const turn = goal => {
    // turns once to the market of the moment, then stays still
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches,
      from = globeView || { lon: goal.lon - 70, lat: 10 },
      dl = ((((goal.lon - from.lon) % 360) + 540) % 360) - 180,
      t0 = performance.now();
    const step = t => {
      if (!cv.isConnected) return;
      const k = still ? 1 : Math.max(0, Math.min(1, (t - t0) / 1100)),
        e = 1 - (1 - k) ** 3;
      globeView = { key: goal.key, lon: from.lon + dl * e, lat: from.lat + (goal.lat - from.lat) * e };
      draw();
      if (k < 1) frame = requestAnimationFrame(step);
    };
    cancelAnimationFrame(frame);
    step(t0);
  };
  const size = () => {
    const w = box.clientWidth,
      h = box.clientHeight,
      dpr = Math.min(3, devicePixelRatio || 1);
    if (!w || !h || (w === W && h === H)) return;
    W = w;
    H = h;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  };
  let hold = null;
  cv.onpointerdown = e => {
    cancelAnimationFrame(frame);
    hold = [e.clientX, e.clientY];
    cv.setPointerCapture(e.pointerId);
  };
  cv.onpointermove = e => {
    if (!hold) return;
    const k = 60 / Math.max(80, H * 0.42);
    globeView.lon -= (e.clientX - hold[0]) * k;
    globeView.lat = Math.max(-60, Math.min(70, globeView.lat + (e.clientY - hold[1]) * k));
    hold = [e.clientX, e.clientY];
    redraw();
  };
  cv.onpointerup = cv.onpointercancel = () => {
    hold = null;
  };
  const update = () => {
    const goal = state();
    if (globeView?.key !== goal.key) turn(goal);
    else redraw();
  };
  update();
  size();
  new ResizeObserver(size).observe(box);
  return update;
}
function nextList(el, events, pos) {
  if (!el) return;
  const open = new Set((pos?.instruments || []).filter(i => i.positions.length).map(i => i.id)),
    end = new Date();
  end.setHours(0, 0, 0, 0);
  end.setDate(end.getDate() + 2);
  el.innerHTML = '<div></div><div></div>';
  const [map, list] = el.children,
    globe = marketGlobe(map, pos);
  let first = true;
  const draw = () => {
    if (!el.isConnected) return clearInterval(timer);
    const rows = (events || [])
      .filter(e => e.ts * 1000 > Date.now() && e.ts * 1000 < end && e.country in CUR_INSTR)
      .sort((a, b) => a.ts - b.ts);
    let day = new Date().toDateString();
    if (first) first = false;
    else globe();
    list.innerHTML = rows.length
      ? `<div class="trace">${rows
          .map(e => {
            const d = new Date(e.ts * 1000),
              hit = CUR_INSTR[e.country].filter(i => open.has(i)),
              h =
                d.toDateString() === day
                  ? ''
                  : `<div class="day"><time></time><i></i><p>${d.toLocaleDateString(LOCALE, { weekday: 'long' })}</p></div>`;
            day = d.toDateString();
            return `${h}<div class="${e.impact === 'High' ? 'hi' : ''}" title="${esc(`${e.impact} impact · forecast ${e.forecast ?? '–'}, previous ${e.previous ?? '–'}${hit.length ? ` · open: ${hit.join(', ')}` : ''}`)}"><time>${d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}</time><i></i><p>${esc(e.title)}<small>${esc(e.country)}</small></p></div>`;
          })
          .join('')}</div>`
      : '';
  };
  const timer = setInterval(draw, 30e3);
  draw();
}

// P/L of the day; at the weekend, the last session instead (unless something was logged that day)
const dayPl = (k, date) =>
  [0, 6].includes(new Date(date + 'T12:00:00').getDay()) && k.lastTradeDay && k.lastTradeDay !== date
    ? { label: 'Last session', date: k.lastTradeDay, v: k.lastTradeDayPl }
    : { label: 'Today', date, v: k.plToday };

// ──────────────────────────────────────────────────────────────────────────
// 8. Dashboard
// ──────────────────────────────────────────────────────────────────────────
// monthly equity target, day by day: + 5% on the 1st on the target of the month before, plus the capital deposited and minus the capital withdrawn on their date; profit withdrawals do not count (null before the restart). L = balance at the restart + capital put in since
const TARGET_RATE = 0.05;
function targetLine(series, restart) {
  let month = '',
    target = null,
    capital = 0;
  return series.map(r => {
    if (r.date < restart) return null;
    if (target == null)
      target = 0; // the first L brings the equity at the restart
    else if (r.date.slice(0, 7) !== month) target += Math.max(0, target * TARGET_RATE);
    month = r.date.slice(0, 7);
    target += r.L - capital;
    capital = r.L;
    return Math.round(target * 100) / 100;
  });
}

// guilloché, the waves a rose engine cuts in a watch dial: rings around (cx, cy), each one shifted by half a wave. Only what falls inside W x H is drawn.
// petals: waves per turn, step: space between two rings
function guilloche(W, H, cx, cy, r0, r1, petals = 24, step = 5.2) {
  const half = Math.PI / petals,
    at = (r, t) => [cx + r * Math.cos(t), cy + r * Math.sin(t)],
    f = ([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1);
  let d = '';
  for (let r = r0, n = 0; r < r1; r += step + r * 0.006, n++) {
    const amp = Math.min(9, r * 0.055);
    let pen = false;
    for (let k = 0; k < petals * 2; k++) {
      const side = (k + n) % 2 ? 1 : -1,
        a = at(r, k * half),
        b = at(r, (k + 1) * half),
        m = 2 * amp + 9;
      if (Math.max(a[0], b[0]) < -m || Math.min(a[0], b[0]) > W + m || Math.max(a[1], b[1]) < -m || Math.min(a[1], b[1]) > H + m) {
        pen = false;
        continue;
      }
      d += `${pen ? '' : 'M' + f(a)}Q${f(at(2 * (r + side * amp) - r * Math.cos(half / 2), (k + 0.5) * half))} ${f(b)}`;
      pen = true;
    }
  }
  return d;
}
// the thread of gold is the money, the thread of silver what it is compared with; the tip says "here today" and points where the last stretch really goes
const thread = (d, silver) => (silver ? `<path class="th si" d="${d}"/>` : `<path class="th-u" d="${d}"/><path class="th" d="${d}"/>`);
const TIP = 'M3 0L-12-5.200L-8.500 0L-12 5.200Z';
function goldTip([x, y], from, red = false) {
  const a = from ? (Math.atan2(y - from[1], x - from[0]) * 180) / Math.PI : 0;
  return `<g class="g-tip${red ? ' red' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)})"><path d="${TIP}"/><path d="M3 0L-12-5.200L-8.500 0Z"/><path d="M3 0L-12 5.200L-8.500 0Z"/></g>`;
}
// a month of the budget that is over: its moon is full
const monthDone = m => today() >= m + '-24';
// the curve of the last months over the dial of a page: its last point is the big figure of the page.
// Under zero the gold turns to red gold. pts: { m: month, v: gold, w: silver (optional) }; name, read, tips: what a point says; tip: false for a month that is over; mark: a point shown at rest
function topCurve(el, { pts, label, name, read, tips, moon, tip = true, mark = -1 }) {
  const W = Math.round(el.clientWidth),
    H = Math.round(el.clientHeight),
    all = pts.flatMap(r => [r.v, r.w]).filter(v => v != null),
    hi = Math.max(1, ...all),
    lo = Math.min(0, ...all),
    foot = H - (!PHONE.matches ? 36 : el.matches('.hero') ? 76 : 46), // the lowest point; on a phone the dial's button is under it
    words = el.querySelector('.sc-t'),
    // it starts under the moon and under the words
    top = Math.max((moon ?? H * 0.316) + Math.min(27, H * 0.07) + 18, words.offsetTop + words.offsetHeight + 12),
    pad = W < 700 ? 22 : 34,
    last = pts.length - 1,
    red = pts.some(r => r.v < (lo - hi) * 0.01), // a few euros under zero would not show
    X = i => (last < 1 ? W / 2 : pad + (i / last) * (W - pad * 2)),
    Y = v => foot - ((v - lo) / (hi - lo)) * (foot - top),
    line = k =>
      supple(
        pts
          .map((r, i) => [X(i), r[k]])
          .filter(q => q[1] != null)
          .map(([x, v]) => [x, Y(v)]),
      );
  el.querySelector('#sc-v')?.remove();
  el.querySelector('.hero-bg').insertAdjacentHTML(
    'afterend',
    `<svg id="sc-v" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
      <defs><linearGradient id="sc-au" gradientUnits="userSpaceOnUse" x1="${-W * 0.3}" x2="${W * 0.3}" gradientTransform="translate(${W * 0.49})"><stop stop-color="#b98d44"/><stop offset=".34" stop-color="#e3c077"/><stop offset=".5" stop-color="#fffaea"/><stop offset=".66" stop-color="#e3c077"/><stop offset="1" stop-color="#b98d44"/></linearGradient>
      <linearGradient id="sc-dk" x2="0" y2="1"><stop stop-color="#060a10" stop-opacity="0"/><stop offset=".3" stop-color="#060a10" stop-opacity=".5"/><stop offset=".75" stop-color="#060a10" stop-opacity=".5"/><stop offset="1" stop-color="#060a10" stop-opacity="0"/></linearGradient>
      <linearGradient id="sc-ro" gradientUnits="userSpaceOnUse" x2="0" y1="${(Y(0) - 3).toFixed(1)}" y2="${(Y(0) + 9).toFixed(1)}"><stop stop-color="#e0703a" stop-opacity="0"/><stop offset="1" stop-color="#e0703a"/></linearGradient></defs>
      <rect x="0" y="${top - 30}" width="${W}" height="${H - top + 30}" fill="url(#sc-dk)"/>
      <path class="sc-h" d="${line('w')}"/><path class="sc-u" d="${line('v')}"/><path class="sc-r" d="${line('v')}"/>${red ? `<path class="sc-m" d="${line('v')}"/>` : ''}
      <g id="sc-n" hidden><path/><circle r="3.6" fill="#fff6dc"/></g>
      ${last >= 0 && tip ? goldTip([X(last), Y(pts[last].v)], last ? [X(last - 1), Y(pts[last - 1].v)] : null, red && pts[last].v < 0) : ''}</svg>`,
  );
  const svg = $('#sc-v'),
    hand = $('#sc-n'),
    at = e =>
      last < 1 ? 0 : Math.max(0, Math.min(last, Math.round(((e.clientX - svg.getBoundingClientRect().left - pad) / (W - pad * 2)) * last))),
    // a fine hand on the month being read
    point = (i = mark) => {
      const r = pts[i];
      hand.toggleAttribute('hidden', !r);
      if (!r) return;
      hand.firstChild.setAttribute('d', `M0 0V${(foot + 12 - Y(r.v)).toFixed(1)}`);
      hand.setAttribute('transform', `translate(${X(i).toFixed(1)} ${Y(r.v).toFixed(1)})`);
    };
  point();
  if (PHONE.matches) {
    // the words of the page step aside while a finger reads (moved, not copied: their buttons stay alive)
    const was = [...words.childNodes];
    let timer = 0;
    svg.style.touchAction = 'pan-y';
    const off = () => {
      words.replaceChildren(...was);
      point();
    };
    svg.onpointerdown = svg.onpointermove = e => {
      clearTimeout(timer);
      const r = pts[at(e)];
      if (!r) return;
      readOff = off;
      point(at(e));
      const [big, small, tone = ''] = read(r),
        t = document.createElement('div');
      t.innerHTML = `<span>${name(r)}</span><b class="big ${tone}">${big}</b><small>${small}</small>`;
      words.replaceChildren(...t.childNodes);
    };
    svg.onpointercancel = off;
    svg.onpointerup = () => {
      clearTimeout(timer);
      timer = setTimeout(off, 2500);
    };
  } else {
    svg.onpointermove = svg.onclick = e => {
      const r = pts[at(e)];
      if (!r) return;
      point(at(e));
      showTip(
        e,
        `<div class="t">${name(r)}</div>` +
          tips(r)
            .map(([n, v]) => tipLine('', n, v))
            .join(''),
      );
    };
    svg.onpointerleave = () => {
      point();
      hideTip();
    };
  }
}
// age of the moon, from 0 (new) to 1: 29.53 days, new on 6 January 2000
const moonAge = () => ((((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588) % 1) + 1) % 1;
// a supple line through every point, that never goes above or below the real figures between two of them (monotone cubic)
function supple(p) {
  const n = p.length,
    f = v => v.toFixed(1),
    d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])),
    m = p.map((_, i) => (!i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return p
    .map(([x, y], i) => {
      if (!i) return `M${f(x)} ${f(y)}`;
      const [u, v] = p[i - 1],
        h = (x - u) / 3;
      return `C${f(u + h)} ${f(v + m[i - 1] * h)} ${f(x - h)} ${f(y - m[i] * h)} ${f(x)} ${f(y)}`;
    })
    .join('');
}
// the dial behind the top of every page: guilloché in the leather of the tab, around the moon of today. The colours come from .scene and .land in style.css
// my: height of the moon; full: a month that is over
function dialBg(W, H, my = H * 0.316, full = false) {
  const f1 = v => v.toFixed(1),
    y = v => (v / 430) * H,
    mx = W * 0.85,
    mr = Math.min(27, H * 0.07);
  let face = '',
    ticks = '';
  for (let k = -9; k <= 9; k++) {
    const v = (k / 10) * mr,
      w = Math.sqrt(mr * mr - v * v);
    face += `M${f1(mx - w * (0.25 - Math.abs(k) * 0.02))} ${f1(my + v)}H${f1(mx + w)}`;
  }
  for (let k = 0; k < 60; k++) {
    const c = Math.cos((k / 30) * Math.PI),
      s = Math.sin((k / 30) * Math.PI),
      a = mr + 6,
      b = a + (k % 5 ? 2.5 : 5);
    ticks += `M${f1(mx + a * c)} ${f1(my + a * s)}L${f1(mx + b * c)} ${f1(my + b * s)}`;
  }
  const age = full ? 0.5 : moonAge(),
    wax = age < 0.5,
    t = Math.cos(2 * Math.PI * age),
    R1 = f1(mr),
    shade =
      Math.abs(age - 0.5) < 0.02
        ? ''
        : `<path class="ph" ${wax ? '' : `transform="matrix(-1 0 0 1 ${f1(2 * mx)} 0)"`} d="M${f1(mx)} ${f1(my - mr)}A${R1} ${R1} 0 0 0 ${f1(mx)} ${f1(my + mr)}A${f1(Math.abs(t) * mr)} ${R1} 0 0 ${t > 0 ? 0 : 1} ${f1(mx)} ${f1(my - mr)}Z"/>`,
    all = `width="${W}" height="${H}"`;
  // the waves fade towards the figures (left) and towards the bar (top)
  return `<defs><linearGradient id="sc-sky" x2="0" y2="1"><stop class="k1"/><stop class="k1" offset=".45"/><stop class="k0" offset="1"/></linearGradient><radialGradient id="sc-sun"><stop class="k4" stop-opacity=".3"/><stop class="k4" offset="1" stop-opacity="0"/></radialGradient><radialGradient id="sc-moon" cx=".68" cy=".34" r=".8"><stop stop-color="#fff4d2"/><stop offset=".55" stop-color="#e9c97c"/><stop offset="1" stop-color="#8d6a2c"/></radialGradient>
    <linearGradient id="sc-fade" x2="0" y2="1"><stop class="k0" offset=".5" stop-opacity="0"/><stop class="k0" offset="1"/></linearGradient><linearGradient id="sc-top" x2="0" y2="1"><stop stop-color="#000"/><stop offset=".3" stop-color="#fff"/></linearGradient><linearGradient id="sc-left"><stop stop-opacity=".62"/><stop offset=".75" stop-opacity="0"/></linearGradient><mask id="sc-mask"><rect ${all} fill="url(#sc-top)"/><rect ${all} fill="url(#sc-left)"/></mask></defs>
    <rect ${all} fill="url(#sc-sky)"/><circle class="gw" cx="${f1(mx)}" cy="${f1(my)}" r="${f1(y(120))}" fill="url(#sc-sun)"/><g mask="url(#sc-mask)"><path class="gu" d="${guilloche(W, H, mx, my, mr + 13, Math.hypot(W, H))}"/></g><path class="tk" d="${ticks}"/><circle class="mo" cx="${f1(mx)}" cy="${f1(my)}" r="${f1(mr)}" fill="url(#sc-moon)"/><path class="mf" d="${face}"/>${shade}<circle class="mr" cx="${f1(mx)}" cy="${f1(my)}" r="${f1(mr + 2.4)}"/><rect ${all} fill="url(#sc-fade)"/>`;
}

// live P/L of each month as bars, one year at a time
const toneOf = v => (v < -800 ? 'onyx' : v < 0 ? 'steel' : v < 1000 ? 'champagne' : 'gold');
const miniDial = () =>
  `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="gu" d="${guilloche(100, 100, 78, 22, 7, 118, 12, 6)}"/><circle cx="78" cy="22" r="4"/></svg>`;
function frieze(months, year) {
  return `<div class="fz">${MON.map((m, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`,
      r = months.find(x => x.month === key);
    return !r || r.real == null
      ? `<span class="fzc no"><small>${m}</small></span>`
      : `<button type="button" class="fzc ${toneOf(r.real)}" data-fz="${key}" title="${fmonth(key)}: live P/L ${signed(r.real)}">${miniDial()}<b>${Math.abs(r.real) < 999.5 || quiet ? signed(r.real) : `${r.real < 0 ? '−' : '+'}€${num(Math.abs(r.real) / 1000, 1)}k`}</b><small>${m}</small></button>`;
  }).join('')}</div>`;
}
// profit share: what is not capital in the total equity, at the end of each month since the restart
function shareCurve(series, cycle) {
  const el = $('#pshare'),
    ends = new Map();
  for (const r of series) if (r.date >= cycle && r.H > 0 && r.L != null) ends.set(r.date.slice(0, 7), r);
  const pts = [...ends].map(([m, r]) => ({ m, v: (r.H - r.L) / r.H }));
  if (pts.length < 2) return el.remove();
  el.innerHTML = `<div class="psh-t"><h2>Profit share</h2><span class="muted" id="psh-n"></span><b class="psh-b" id="psh-v"></b></div><div id="psh-g"></div>`;
  const box = $('#psh-g'),
    W = box.clientWidth,
    H = PHONE.matches ? 210 : 280,
    L = 42,
    R = 14,
    T = 16,
    B = 26,
    last = pts.length - 1,
    // steps of 10, 20 or 50 points, from zero (or lower when capital was lost)
    top = Math.max(0.1, ...pts.map(q => q.v)),
    low = Math.max(-1, Math.min(0, ...pts.map(q => q.v))),
    st = top - low > 1 ? 0.5 : top - low > 0.45 ? 0.2 : 0.1,
    hi = top * 1.04,
    lo = Math.floor(low / st + 1e-9) * st,
    X = i => L + (i / last) * (W - L - R),
    Y = v => T + ((hi - Math.max(lo, v)) / (hi - lo)) * (H - T - B),
    at = pts.map((q, i) => [X(i), Y(q.v)]),
    every = Math.ceil(pts.length / (W < 560 ? 5 : 8)),
    ticks = [];
  for (let k = Math.round(lo / st); k <= Math.floor(hi / st); k++) ticks.push(k * st);
  box.innerHTML = `<svg class="ml-s" width="${W}" height="${H}" data-noswipe role="img" aria-label="Profit share of the total equity at the end of each month: ${pct(pts[last].v, 0)} today">
    ${ticks.map(v => `<line class="g${Math.abs(v) < 1e-9 ? ' z' : ''}" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 8}" y="${Y(v) + 4}">${pct(v, 0)}</text>`).join('')}
    ${pts.map((q, i) => ((last - i) % every ? '' : `<text class="ax d" x="${Math.min(X(i), W - 16)}" y="${H - 6}">${q.m.endsWith('-01') ? q.m.slice(0, 4) : MON[+q.m.slice(5) - 1]}</text>`)).join('')}
    ${thread(supple(at))}<line class="ml-x" y1="${T}" y2="${H - B}"/><circle class="ml-d now" r="5"/></svg>`;
  const svg = box.firstChild,
    x = svg.querySelector('.ml-x'),
    dot = svg.querySelector('.ml-d');
  const show = i => {
    const q = pts[i];
    $('#psh-v').textContent = pct(q.v, 0);
    $('#psh-n').textContent = svg.classList.contains('held') ? fmonth(q.m) : ''; // the month, only while it is read
  };
  const rest = () => {
    svg.classList.remove('held');
    show(last);
  };
  rest();
  svg.onpointerdown = svg.onpointermove = e => {
    const i = Math.max(0, Math.min(last, Math.round(((e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R)) * last)));
    svg.classList.add('held');
    x.setAttribute('x1', at[i][0]);
    x.setAttribute('x2', at[i][0]);
    dot.setAttribute('cx', at[i][0]);
    dot.setAttribute('cy', at[i][1]);
    show(i);
  };
  svg.onpointerup = svg.onpointerleave = svg.onpointercancel = rest;
}
// ---- the months of a year on top of each other: one line per month, trading day by trading day
// Trading days: no weekend, and no day when every exchange is closed (1 January, Good Friday, Christmas). A short session, like 24 December, counts.
function goodFriday(y) {
  const a = y % 19,
    b = (y / 100) | 0,
    c = y % 100,
    h = (19 * a + b - (b >> 2) - (((8 * b + 13) / 25) | 0) + 15) % 30,
    l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - (c % 4)) % 7,
    m = ((a + 11 * h + 22 * l) / 451) | 0,
    n = h + l - 7 * m + 114;
  return new Date(Date.UTC(y, ((n / 31) | 0) - 1, (n % 31) + 1 - 2)).toISOString().slice(0, 10);
}
function tradingDays(month) {
  const [y, m] = month.split('-').map(Number),
    shut = new Set([`${y}-01-01`, goodFriday(y), `${y}-12-25`]),
    out = [];
  if (new Date(Date.UTC(y, 11, 25)).getUTCDay() === 0) shut.add(`${y}-12-26`);
  for (let d = new Date(Date.UTC(y, m - 1, 1)); d.getUTCMonth() === m - 1; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    if (d.getUTCDay() % 6 && !shut.has(iso)) out.push(iso);
  }
  return out;
}
const mline = { year: null, avg: false }; // avg: the total so far divided by the number of trading days so far
function monthLines(series, cycle) {
  // closed trades, since the restart
  const years = [...new Set(series.filter(r => r.n && r.date >= cycle).map(r => r.date.slice(0, 4)))].sort();
  if (!years.length) return $('#mcurves').remove();
  if (!years.includes(mline.year)) mline.year = years.at(-1);
  const box = $('#ml-g');
  let rows = [];
  // a trade written on a closed day goes with the trading day before it (or the first of the month)
  const load = () => {
    rows = MONTHS.map((name, k) => {
      const month = `${mline.year}-${String(k + 1).padStart(2, '0')}`,
        all = tradingDays(month),
        days = all.filter(d => d <= today()),
        own = series.filter(r => r.date.startsWith(month) && r.date >= cycle);
      if (!days.length || !own.some(r => r.n)) return null;
      let c = 0,
        j = 0;
      const v = days.map((d, i) => {
        const next = days[i + 1];
        while (j < own.length && (!next || own[j].date < next)) c += own[j++].pl;
        return Math.round((c / (mline.avg ? i + 1 : 1)) * 100) / 100;
      });
      return { k, name, month, days, v, end: v.at(-1), of: all.length };
    }).filter(Boolean);
    $('#ml-y').innerHTML = years.map(y => `<button class="${y === mline.year ? 'on' : ''}">${y}</button>`).join('');
    $('#ml-k').innerHTML = ['Total', 'Average']
      .map((t, i) => `<button class="${mline.avg === !!i ? 'on' : ''}" aria-pressed="${mline.avg === !!i}">${t}</button>`)
      .join('');
  };
  const amt = v => signed(v, mline.avg ? 2 : 0);
  // faint, except the current month (gold) and the best one (silver); another month takes a colour only while it is held or pointed at
  const draw = () => {
    if (!rows.length) {
      box.innerHTML = emptyCard('pos', 'No closed trades yet');
      $('#ml-rd').innerHTML = '';
      return;
    }
    const now = rows.find(r => r.month === today().slice(0, 7)),
      best = rows.reduce((a, r) => (r.end > a.end ? r : a)),
      W = box.clientWidth,
      ph = W < 560,
      H = ph ? 330 : 380,
      L = ph ? 47 : 56,
      R = 10,
      T = 18,
      B = 26;
    // cut at zero: what is below is not drawn
    const hi = Math.max(1, ...rows.flatMap(r => r.v)) * 1.06,
      raw = hi / 5,
      e = 10 ** Math.floor(Math.log10(raw)),
      st = [1, 2, 2.5, 5, 10].map(x => x * e).find(x => x >= raw),
      N = Math.max(...rows.map(r => r.of));
    const X = i => L + (i / (N - 1)) * (W - L - R),
      Y = v => T + (1 - Math.max(0, v) / hi) * (H - T - B),
      full = v => T + (1 - v / hi) * (H - T - B),
      path = r => supple(r.v.map((v, i) => [X(i), full(v)]));
    const kind = r => (r === now ? 'now' : r === best ? 'best' : ''),
      ticks = [];
    for (let v = 0; v <= hi; v += st) ticks.push(v);
    box.innerHTML = `<svg class="ml-s" width="${W}" height="${H}" data-noswipe role="img" aria-label="${mline.avg ? 'Average P/L per trading day' : 'Cumulative P/L'} of each month of ${mline.year}, by trading day"><clipPath id="ml-c"><rect x="0" y="0" width="${W}" height="${H - B + 1.5}"/></clipPath>
      ${ticks.map(v => `<line class="g${v ? '' : ' z'}" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 8}" y="${Y(v) + 4}">${ph && !quiet && v >= 1000 ? `€${num(v / 1000, v % 1000 ? 1 : 0)}k` : eur(v)}</text>`).join('')}${[1, 5, 10, 15, 20].map(n => `<text class="ax d" x="${X(n - 1)}" y="${H - 6}">${n}</text>`).join('')}
      <g clip-path="url(#ml-c)">${[...rows]
        .sort((a, b) => !!kind(a) - !!kind(b))
        .map(r =>
          r === now ? thread(path(r)) : r === best ? thread(path(r), true) : `<path class="ml-p" data-m="${r.k}" d="${path(r)}"/>`,
        )
        .join('')}<path class="ml-p hold" id="ml-h"/></g><line class="ml-x" y1="${T}" y2="${H - B}"/><circle class="ml-d" r="5"/>
      <text class="nm" id="ml-t"></text></svg>`;
    $('#ml-n').textContent =
      `${mline.avg ? 'P/L so far ÷ trading days so far.' : 'P/L so far, by trading day.'} ${TAP === 'tap' ? 'Hold a line' : 'Point at a line'} to see its month.`;
    const svg = box.firstChild,
      rd = $('#ml-rd'),
      x = svg.querySelector('.ml-x'),
      dot = svg.querySelector('.ml-d'),
      over = svg.querySelector('#ml-h'),
      tag = svg.querySelector('#ml-t'),
      item = (r, c, t) => `<span class="ml-i ${c}"><small>${t}</small><b>${amt(r.end)}</b></span>`;
    const rest = () => {
      svg.classList.remove('held');
      rd.innerHTML =
        (now ? item(now, 'now', now.name + (now === best ? ', best month' : '')) : '') +
        (best !== now ? item(best, 'best', `${best.name}, best month`) : '');
    };
    const read = ev => {
      const q = svg.getBoundingClientRect(),
        px = ev.clientX - q.left,
        py = ev.clientY - q.top,
        i = Math.max(0, Math.min(N - 1, Math.round(((px - L) / (W - L - R)) * (N - 1)))),
        seen = rows.filter(r => i < r.v.length && r.v[i] >= 0);
      if (!seen.length) return rest();
      const r = seen.sort((a, b) => Math.abs(Y(a.v[i]) - py) - Math.abs(Y(b.v[i]) - py))[0],
        at = i,
        v = r.v[at],
        c = kind(r) || 'hold';
      svg.classList.add('held');
      over.setAttribute('d', c === 'hold' ? path(r) : '');
      tag.textContent = r.name;
      tag.setAttribute('class', `nm ${c}`);
      tag.setAttribute('x', Math.max(L + 14, Math.min(W - R - 14, X(at))));
      tag.setAttribute('y', Math.max(13, Y(v) - 13));
      x.setAttribute('x1', X(at));
      x.setAttribute('x2', X(at));
      dot.setAttribute('cx', X(at));
      dot.setAttribute('cy', Y(v));
      dot.setAttribute('class', `ml-d ${c}`);
      rd.innerHTML = `<span class="ml-i ${c}"><small>${fmonth(r.month)}</small><b>${amt(v)}</b></span><span class="ml-w">${sdate(r.days[at])}<br>day ${at + 1}</span>`;
    };
    svg.onpointerdown = svg.onpointermove = read;
    svg.onpointerleave = svg.onpointercancel = rest;
    svg.onpointerup = ev => {
      if (ev.pointerType !== 'mouse') rest();
    };
    rest();
  };
  load();
  onWidth(box, draw);
  $('#ml-y').onclick = e => {
    if (e.target.tagName === 'BUTTON') {
      mline.year = e.target.textContent;
      load();
      draw();
    }
  };
  $('#ml-k').onclick = e => {
    if (e.target.tagName === 'BUTTON') {
      mline.avg = e.target.textContent === 'Average';
      load();
      draw();
    }
  };
}
function monthsCard(months) {
  const years = [...new Set(months.map(r => r.month.slice(0, 4)))].sort();
  if (!years.includes(monthYear)) monthYear = years.findLast(y => months.some(r => r.month.startsWith(y) && r.real)) || years.at(-1); // oldest year first; shown: the latest with a result
  const draw = () => {
    $('#mo-y').innerHTML = years.map(y => `<button class="${y === monthYear ? 'on' : ''}">${y}</button>`).join('');
    if (months.some(r => r.real == null)) {
      $('#pf-m').innerHTML = '<div class="empty">Restart Ledger to see the monthly results</div>';
      $('#mbars')?.remove();
      return;
    }
    $('#pf-m').innerHTML = frieze(months, monthYear);
    $('#pf-b').innerHTML =
      `<div class="mb-head"><div class="legend"><span><i style="background:var(--pos-fill)"></i>Gain</span><span><i style="background:var(--neg-fill)"></i>Loss</span><span><i style="background:#f3eee1"></i>Closed P/L</span>${PHONE.matches ? '<span>in €</span>' : ''}</div></div>${monthBars(months, monthYear, { val: r => r.real, tick: r => r.realised, fmt: v => (!PHONE.matches ? signed(v) : `${v < 0 ? '−' : ''}${quiet ? DOTS : Math.abs(v) >= 999.5 ? num(Math.abs(v) / 1000, 1) + 'k' : Math.round(Math.abs(v))}`) })}`;
  };
  draw();
  $('#pf-m').onclick = e => {
    const b = e.target.closest('[data-fz]');
    if (b) {
      calMonth = b.dataset.fz;
      calDay = calRange = null;
      location.hash = '#/trading/journal/daily';
    }
  };
  $('#mo-y').onclick = e => {
    if (e.target.tagName !== 'BUTTON') return;
    monthYear = e.target.textContent;
    draw();
  };
}
let dashView = 'real',
  dashRange = 'Since restart',
  curveRange = 'Since restart',
  eqRange = 'Since restart';
const RT_MODES = { monthly: 'Month', yearly: 'Year', total: 'Total' },
  RT_NAMES = { monthly: 'Avg return per month', yearly: 'Avg return per year', total: 'Total return' },
  RT_SHORT = { monthly: '/ month', yearly: '/ year', total: 'total' };
let acctOpen = null; // line of the account gauge shown in full
let rtMode = RT_MODES[localStorage.getItem('rtMode')] ? localStorage.getItem('rtMode') : 'total';
routes[''] = async function dashboard() {
  const d = await api('overview');
  if (current !== '') return;
  shownRt = d.kpi.realtime;
  const k = d.kpi,
    iso = t => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`,
    shift = (day, n) => {
      const t = new Date(day + 'T12:00:00');
      t.setDate(t.getDate() + n);
      return iso(t);
    };
  const monday = shift(d.today, -((new Date(d.today + 'T12:00:00').getDay() + 6) % 7)),
    before = day => [...d.series].reverse().find(r => r.date < day);
  // closed P/L of a period, and live P/L = realised − change in the open loss
  const stats = (from, to) => {
    const b = before(from),
      rows = d.series.filter(r => r.date >= from && r.date <= to),
      pl = rows.reduce((a, r) => a + r.pl, 0),
      z0 = from > d.cycle && b ? b.H - b.RT : 0,
      last = rows.at(-1),
      z1 = last ? last.H - last.RT : z0;
    return { pl, real: pl - (z1 - z0) };
  };
  if (!yearKeys(d.cycle).includes(dashRange)) dashRange = 'Since restart';
  if (!yearKeys(d.cycle).includes(curveRange)) curveRange = 'Since restart';
  const realSeries = (range = dashRange) => {
    const r = rangeOf(range, d.cycle),
      b = before(r.from),
      z0 = r.from > d.cycle && b ? b.H - b.RT : 0,
      rows = d.series.filter(x => x.date >= r.from && x.date <= r.to);
    let c = 0;
    const realised = [],
      real = [];
    for (const x of rows) {
      c += x.pl;
      realised.push(Math.round(c * 100) / 100);
      real.push(Math.round((c - (x.H - x.RT - z0)) * 100) / 100);
    }
    return { rows, x: rows.map(x => x.date), realised, real };
  };
  const ddOf = rs => {
    const dd = { now: 0, pk: 0, pkD: null, max: 0, maxD: null, maxV: 0 };
    let pk = -Infinity;
    rs.real.forEach((y, i) => {
      if (y > pk) {
        pk = y;
        dd.pk = y;
        dd.pkD = rs.x[i];
      }
      if (y - pk < dd.max) {
        dd.max = y - pk;
        dd.maxD = rs.x[i];
        dd.maxV = y;
      }
    });
    dd.now = rs.real.length ? rs.real.at(-1) - dd.pk : 0;
    return dd;
  };
  const VIEWS = { real: 'Live P/L', equity: 'Equity' };
  view.innerHTML = `${tabsHtml ? `<div class="head"><h1>Trading</h1>${tabsHtml}</div>` : ''}<div class="split"><div class="main">
    <section class="scene" id="scene" data-s="now"></section>${say('&nbsp;', 'data-s="now" id="say-now"')}
    <section class="frame ov-hero" id="hero" data-s="results"></section>
    <section data-s="results" id="curve"><div class="card-head"><div class="seg" id="views" style="margin-left:-9px">${Object.entries(VIEWS)
      .map(([v, t]) => `<button data-v="${v}">${t}</button>`)
      .join(
        '',
      )}</div><div class="row"><div class="legend" id="rp-lg"></div><div id="eqr">${rangeButtons('eqrange', d.cycle, eqRange)}</div><div id="rpr">${yearButtons('rprange', d.cycle, curveRange)}</div></div></div><div id="rp"></div></section>
    <section data-s="results" id="pshare"></section>
    <section data-s="results" id="months"><div class="card-head"><h2>Month after month</h2><div class="seg sm" id="mo-y"></div></div><div id="pf-m"></div></section>
    <section data-s="results" id="mbars" data-fd="mbars"><h2>Live and closed P/L</h2><div id="pf-b"></div></section>
    <section data-s="results" id="mcurves" data-fd="mcurves"><div class="card-head"><h2>Months compared</h2><div class="seg sm" id="ml-y"></div></div><div class="seg sm" id="ml-k"></div><div class="ml-rd" id="ml-rd"></div><div id="ml-g"></div><p class="muted ml-n" id="ml-n"></p></section>
    <section data-s="now"><h2>Power reserve</h2><div class="risk" id="acct"></div></section>
    <section data-s="now"><div class="card-head"><h2>In motion</h2><a class="more" href="#/trading/positions">Details</a></div><div id="pos-l"></div></section></div>
    <aside class="rail"><section id="eq-now" data-s="results" data-fd="eqnow"></section><section data-s="now"><div class="card-head"><h2>Latest trades</h2><a class="more" href="#/trading/journal">Journal</a></div><div class="hexs" id="pls"></div><div id="steps"></div></section>
      <section data-s="now" class="tx"><div class="card-head"><h2>Tax reserve</h2><button type="button" class="link-btn" id="tx-pay">Pay tax</button></div>${d.taxes.map(taxLine).join('')}</section>
      <section data-s="now" class="wide-only"><div class="card-head"><h2>Market pulse</h2><a class="more" href="#/trading/markets/prices">Charts</a></div><div class="mkt" id="mlist"></div></section>
      <section data-s="hours"><div class="card-head"><h2 title="Paris time. Light dots: day; dark dots: night.">Market hours</h2><button class="link-btn" id="ev-refresh" title="Download this week's economic calendar">Refresh</button></div><div id="next"></div></section>
      <section data-s="now" data-fd="can"><h2>Can I open?</h2><div id="can-open"></div></section></aside></div>`;
  applyLens();
  // the oldest year not fully paid comes first
  $('#tx-pay').onclick = () => taxForm(d.taxes, (d.taxes.findLast(t => taxLeft(t) >= 1) || d.taxes[0]).year);
  view.querySelectorAll('[data-tx]').forEach(b => (b.onclick = () => taxForm(d.taxes, +b.dataset.tx)));

  // ---- scene: the last 12 month ends over the dial
  const ends = new Map();
  for (const r of d.series) if (r.date >= d.cycle) ends.set(r.date.slice(0, 7), r);
  const pts = [...ends.values()].slice(-12);
  let sceneSize = '';
  const drawScene = () => {
    const el = $('#scene');
    if (!el) return;
    const W = Math.round(el.clientWidth),
      H = Math.round(el.clientHeight);
    if (!W || !H || sceneSize === W + 'x' + H) return;
    sceneSize = W + 'x' + H;
    const moon = PHONE.matches ? H * 0.316 : 72;
    el.innerHTML = `<div class="hero-bg" aria-hidden="true"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${dialBg(W, H, moon)}</svg></div>
      <h1 class="sr">Trading</h1><div class="sc-t"><span>Live equity</span><b class="big">${eur(k.realtime)}</b><small class="${cls(k.plMonth)}">${signed(k.plMonth)} closed this month</small></div>`;
    topCurve(el, {
      moon,
      label: `Live equity and total equity, last ${pts.length} months`,
      pts: pts.map(r => ({ m: r.date.slice(0, 7), v: r.RT, w: r.H, r })),
      name: ({ r }) => (r === pts.at(-1) ? fdate(r.date) : 'End of ' + fmonth(r.date.slice(0, 7))),
      read: ({ r }) => [eur(r.RT), `Total equity ${eur(r.H)}`],
      tips: ({ r }) => [
        ['Live equity', eur(r.RT)],
        ['Total equity', eur(r.H)],
        ['Open loss', eur(r.H - r.RT)],
      ],
    });
    liveDial()?.lay(el.firstChild, { moon });
  };
  if (lens === 'now') {
    drawScene();
    new ResizeObserver(drawScene).observe($('#scene'));
  }

  // ---- one bar = all the account has made: capital, current profit, the profit open losses, then the profit already transferred out
  const out = Math.max(0, k.withdrawn || 0),
    E = Math.max(k.equity, k.capital, k.realtime, 1) + out,
    w = v => ((Math.max(0, v) / E) * 100).toFixed(2),
    cur = k.realtime - k.capital,
    kept = Math.min(k.capital, k.realtime),
    held = k.equity - Math.max(k.capital, k.realtime),
    total = cur + k.unrealised + out;
  const piece = (c, v, name, amt) =>
    v > 0 ? `<i class="${c}" style="width:${w(v)}%" data-tip="${name} ${amt} · ${pct(v / E, 0)}"></i>` : '';
  const row = (c, name, tip, v, tone = '') =>
    `<div data-tip="${tip}"><i class="${c}"></i><span>${name}</span><b class="${tone}">${v}</b></div>`;
  // targets, same as Analysis › Performance: total equity against the target of the month; closed trades of the month against + 5% of last month's target
  const tl = targetLine(d.series, d.cycle),
    goal = tl.at(-1),
    done = goal > 0 ? k.equity / goal : null,
    mon = d.today.slice(0, 7),
    prevT = tl.findLast((v, i) => v != null && d.series[i].date < mon + '-01'),
    mGoal = prevT > 0 ? prevT * TARGET_RATE : null;
  const gbar = (name, v, g, tip, left) => {
    const f = v / g,
      top = Math.max(v, g) * 1.15,
      at = x => (Math.max(0, Math.min(1, x / top)) * 100).toFixed(1);
    return `<div class="g2" title="${tip}"><div class="g2-h"><span>${name}</span><b>${name.startsWith('Closed') ? signed(v) : eur(v)}<small> / ${eur(g)}</small></b></div><div class="g2-bar"><i class="${f >= 1 ? 'ok' : ''}" style="width:${at(v)}%"></i><u style="left:${at(g)}%" title="Target ${eur(g)}"></u></div><div class="g2-f"><span>${left ?? pct(Math.max(0, f), 0)}</span><span class="${f >= 1 ? 'pos' : ''}">${eur(Math.abs(v - g))} ${f >= 1 ? 'ahead' : 'to go'}</span></div></div>`;
  };
  if (k.equity == null || k.realtime == null)
    $('#eq-now').remove(); // nothing entered yet
  else
    $('#eq-now').innerHTML =
      `<div class="card-head"><h2>Total profit</h2><b class="eqb-sum ${cls(total)}" title="Profit in the account + open losses + profit withdrawn">${signed(total)}</b></div><div class="eqb">
    <div class="eqb-bar">${piece('c', kept, 'Capital', eur(k.capital))}${cur > 0 ? piece('p', cur, 'Profit in the account', signed(cur)) : piece('x', -cur, 'Capital lost', eur(-cur))}${piece('u', held, 'Open losses', eur(k.unrealised))}${piece('o', out, 'Profit withdrawn', eur(out))}</div>
    <div class="eqb-rows">
      ${row('c', 'Capital', `Balance at the restart + money put in, less capital withdrawals. ${pct(k.capital / Math.max(1, k.equity), 0)} of total equity`, eur(k.capital))}
      ${row(cur < 0 ? 'x' : 'p', 'Profit in the account', 'Live equity − capital', signed(cur), cls(cur))}
      ${row('u', 'Open losses', 'Open loss: counted in total equity, not in live equity', eur(k.unrealised))}
      ${out ? row('o', 'Profit withdrawn', 'Profit taken from the account', eur(out)) : ''}
    </div></div>${done == null && mGoal == null ? '' : `<a class="goal2" href="#/trading/performance/return">${done == null ? '' : gbar('Total equity', k.equity, goal, `Target of the month: + ${TARGET_RATE * 100}% each month, plus capital deposited, minus capital withdrawn`)}${mGoal == null ? '' : gbar(`Closed trades, ${MONTHS[+mon.slice(5) - 1]}`, k.plMonth, mGoal, `Closed P/L of the month against + ${TARGET_RATE * 100}% of last month's target (${eur(prevT)})`, `<b class="${cls(k.plMonth)}">${spct(k.plMonth / prevT, 1)}</b> this month`)}</a>`}`;

  // ---- hero: the sessions as rays, the result, the return
  const drawHero = () => {
    const rs = realSeries(),
      dd = ddOf(rs),
      real = rs.real.at(-1) ?? 0,
      rt = moneyReturn(d.series, d.cycle, dashRange, 'RT'),
      h = moneyReturn(d.series, d.cycle, dashRange, 'H'),
      early = rtMode === 'yearly' && rt?.months < 3; // a yearly rate drawn from a few weeks means nothing
    const rate = r => (!r || early || r[rtMode] == null ? '–' : spct(r[rtMode], rtMode === 'monthly' ? 1 : 0)),
      wk = stats(monday, d.today).real;
    const ses = rs.rows.map((r, i) => ({ r, real: rs.real[i] })).filter(s => s.r.n > 0 || s.r.pl !== 0),
      lo = Math.min(0, ...rs.real),
      hi = Math.max(1, ...rs.real),
      trades = ses.reduce((a, s) => a + (s.r.n || 0), 0),
      last = ses.slice(-38),
      mx = Math.max(1, ...last.map(s => Math.abs(s.r.pl)));
    const kept = rt && h && h.gain > 0 ? rt.gain / h.gain : null,
      off = dd.now < -0.5;
    $('#hero').innerHTML =
      `<span class="tag ${off ? 'bad' : 'on'}" title="Highest live P/L: ${signed(dd.pk)} on ${fdate(dd.pkD)}">${off ? `${signed(dd.now)} from peak` : 'At peak'}</span>
      <div class="top"><div class="bloom" id="bloom"></div><div class="fig"><div class="fh" title="Over ${ses.length} sessions. In the drawing, a ray is a session and a dot is a trade; the longer the ray, the higher the live P/L.">${yearButtons('range', d.cycle, dashRange).replace('class="seg"', 'class="seg sm"')}</div>
        <div class="f2"><div class="f1"><div><b class="big ${cls(real)}">${signed(real)}</b><small>Live P/L<u class="${cls(wk)}" title="Change since Monday ${fdate(monday)}">${signed(wk)} this week</u></small></div></div>
          <div class="f1"><div><b class="big" title="Money-weighted return${kept != null ? `. ${pct(kept, 0)} of the closed gains are left after the open losses` : ''}">${rate(rt)}</b><small>${RT_NAMES[rtMode]}</small><div class="seg sm" id="rt-mode">${Object.entries(
            RT_MODES,
          )
            .map(([m, t]) => `<button data-m="${m}" class="${m === rtMode ? 'on' : ''}">${t}</button>`)
            .join('')}</div></div></div></div>
        <div class="fl"><span title="Without the open loss: closed P/L of the period (closed trades) and its money-weighted return">Closed P/L<br><b class="${cls(rs.realised.at(-1) ?? 0)}">${signed(rs.realised.at(-1) ?? 0)}</b> · ${rate(h)} <span class="muted">${RT_SHORT[rtMode]}</span></span>
          <button class="wave" onclick="openLive()" title="Full screen for a trading session. The wave is the P/L of the last ${last.length} sessions."><svg viewBox="0 0 ${Math.max(1, last.length) * 3} 24" preserveAspectRatio="none" aria-hidden="true">${last
            .map((s, i) => {
              const v = Math.max(1, Math.sqrt(Math.abs(s.r.pl) / mx) * 11);
              return `<line x1="${i * 3 + 1}" x2="${i * 3 + 1}" y1="${12 - v}" y2="${12 + v}" stroke="var(--${s.r.pl < 0 ? 'neg' : 'accent'})"/>`;
            })
            .join('')}</svg>LIVE</button></div></div></div>`;
    $('#rt-mode').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      rtMode = b.dataset.m;
      localStorage.setItem('rtMode', rtMode);
      drawHero();
    };
    // the fan turns clockwise with time, from the lower left, over the top, to the lower right; the ring gives the months
    const angle = i => 3.871 - (i / Math.max(1, ses.length - 1)) * 4.6,
      months = [];
    ses.forEach((s, i) => {
      const m = s.r.date.slice(0, 7);
      if (months.at(-1)?.m !== m) months.push({ m, i0: i });
      months.at(-1).i1 = i;
    });
    const ring = months.map((m, k) => {
      let z = 0,
        was = 0,
        pl = 0;
      rs.rows.forEach((r, i) => {
        const key = r.date.slice(0, 7);
        if (key < m.m) was = rs.real[i];
        if (key <= m.m) z = rs.real[i];
        if (key === m.m) pl += r.pl;
      });
      return {
        a0: angle(m.i0 - 0.5),
        a1: angle(m.i1 + 0.5),
        label: MON[+m.m.slice(5) - 1],
        tone: z - was < 0 ? 'down' : 'up',
        last: m.m === d.today.slice(0, 7),
        tip: `<div class="t">${fmonth(m.m)}</div>` + tipLine('', 'Live P/L', signed(z - was)) + tipLine('', 'Closed P/L', signed(pl)),
      };
    });
    bloom(
      $('#bloom'),
      ses.map((s, i) => ({
        a: angle(i),
        r: 0.3 + (0.7 * (s.real - lo)) / (hi - lo),
        dots: Math.max(1, s.r.n || 1),
        tone: s.real < 0 ? 'down' : 'up',
        last: i === ses.length - 1,
        tip:
          `<div class="t">${fdate(s.r.date)}</div>` +
          tipLine('', 'Live P/L', signed(s.real)) +
          tipLine('', 'That day', signed(s.r.pl, 2)) +
          tipLine('', 'Trades', s.r.n || 0),
      })),
      { bend: 0.45, spread: 0.2, ring },
    );
    $('#range').onclick = e => {
      const b = e.target.closest('button');
      if (!b || b.textContent === dashRange) return;
      dashRange = b.textContent;
      drawHero();
    };
  };

  // ---- curve: live P/L or equity
  const lg = (c, t) => `<span><i style="background:var(--${c})"></i>${t}</span>`,
    ex = d.series.map(r => r.date);
  let eqChart;
  const drawCurve = () => {
    view.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === dashView));
    const eq = dashView === 'equity';
    $('#eqr').hidden = !eq;
    $('#rpr').hidden = eq;
    if (eq) {
      $('#rp-lg').innerHTML =
        lg('accent', 'Live equity') +
        lg('silver', 'Total equity') +
        '<span><i style="background:repeating-linear-gradient(90deg,var(--ink-2) 0 3px,transparent 3px 6px)"></i>Capital</span>';
      eqChart = lineChart($('#rp'), {
        x: ex,
        height: 300,
        range: rangeOf(eqRange, d.cycle),
        series: [
          { name: 'Live equity', color: 'var(--accent)', area: true, values: d.series.map(r => r.RT) },
          { name: 'Total equity', color: 'var(--silver)', values: d.series.map(r => r.H) },
          { name: 'Capital', color: 'var(--ink-2)', values: d.series.map(r => r.L), dash: true },
        ],
      });
      return;
    }
    $('#rp-lg').innerHTML =
      lg('pos-fill', 'Live') +
      lg('ink-2', 'Closed') +
      '<span title="Gap between the two"><i class="sq" style="background:rgba(240,135,90,.25)"></i>Open loss</span>';
    const { x, realised, real } = realSeries(curveRange),
      dd = ddOf({ x, real });
    lineChart($('#rp'), {
      x,
      height: 330,
      nav: false,
      gap: [1, 0, 'rgba(240,135,90,.045)', 'rgba(240,135,90,.1)'],
      series: [
        {
          name: 'Live P/L',
          color: 'var(--neg-fill)',
          baseline: true,
          noFill: true,
          values: real,
          peak: 'quiet',
          marks:
            dd.max < 0
              ? [{ time: dd.maxD, value: dd.maxV, cls: 'trough', html: `Biggest drop ${signed(dd.max)}<small>${fdate(dd.maxD)}</small>` }]
              : [],
        },
        { name: 'Closed P/L', color: 'var(--ink-2)', values: realised, dash: true },
      ],
    });
  };
  const draw = () => {
    if (lens !== 'results') return;
    drawHero();
    drawCurve();
  };
  const pick = (id, fn) => {
    $(id).onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      $(id)
        .querySelectorAll('button')
        .forEach(x => x.classList.toggle('on', x === b));
      fn(b);
    };
  };
  pick('#rprange', b => {
    curveRange = b.textContent;
    drawCurve();
  });
  pick('#views', b => {
    dashView = b.dataset.v;
    drawCurve();
  });
  pick('#eqrange', b => {
    eqRange = b.textContent;
    if (eqChart) showRange(eqChart, ex, rangeOf(eqRange, d.cycle));
  });
  draw();
  routes[''].redraw = draw;
  if (lens === 'results') {
    shareCurve(d.series, d.cycle);
    monthLines(d.series, d.cycle);
    api('performance')
      .then(p => {
        if (!$('#months')) return;
        monthsCard(p.months);
      })
      .catch(() => {});
    return;
  }
  // ---- rail: last 6 months, then today, week and month
  const t0 = new Date(d.today + 'T12:00:00'),
    ms = [];
  for (let i = 5; i >= 0; i--) {
    const from = iso(new Date(t0.getFullYear(), t0.getMonth() - i, 1)),
      end = iso(new Date(t0.getFullYear(), t0.getMonth() - i + 1, 0));
    if (end >= d.cycle) {
      const st = stats(from < d.cycle ? d.cycle : from, end > d.today ? d.today : end);
      ms.push({
        l: MON[+from.slice(5, 7) - 1],
        v: Math.round(st.pl),
        tip: `${fmonth(from.slice(0, 7))}: closed trades ${signed(st.pl)}, live P/L ${signed(st.real)}`,
      });
    }
  }
  pillChart($('#steps'), ms, v => eur(v));
  const week = stats(monday, d.today),
    dp = dayPl(k, d.today),
    day = stats(dp.date, dp.date);
  const hex = (l, v, t, h) => `<a href="#/trading/journal${h}" title="${t}"><b class="${cls(v)}">${signed(v)}</b><span>${l}</span></a>`;
  $('#pls').innerHTML =
    hex(dp.label, dp.v, `${fdate(dp.date)}, closed trades. Live P/L ${signed(day.real, 2)}`, '') +
    hex('Week', Math.round(week.pl), `Closed trades since ${fdate(monday)}. Live P/L ${signed(week.real)}`, '/weekly') +
    hex(
      'Month',
      Math.round(k.plMonth),
      `Closed trades since the 1st. Live P/L ${signed(stats(d.today.slice(0, 7) + '-01' < d.cycle ? d.cycle : d.today.slice(0, 7) + '-01', d.today).real)}`,
      '/monthly',
    );

  // ---- what needs the open positions
  let p = null;
  try {
    p = await api('positions');
  } catch {}
  if (current !== '' || !$('#acct')) return;
  if (!p) {
    for (const id of ['#mlist', '#can-open', '#acct', '#pos-l']) $(id).innerHTML = '<div class="empty">Positions unavailable</div>';
    nextList($('#next'), []);
    return;
  }
  const act = p.instruments.filter(i => i.positions.length).sort((a, b) => b.margin - a.margin),
    used = act.reduce((a, i) => a + i.margin, 0),
    free = k.realtime - used,
    sh = k.realtime > 0 ? used / k.realtime : +(used > 0);
  const buf = stressBuffer(p, k.equity),
    need = buf == null ? null : k.equity - buf,
    z = k.latentShare || 0,
    room = k.alertWarn * k.equity - k.unrealised;
  const tone = (v, a, b) => (v >= b ? 'neg' : v >= a ? 'lime' : 'accent'),
    amount = v => `<span class="${v < 0 ? 'neg' : ''}">${eur(v)}</span>`;
  const lines = [
    ['Margin', sh, tone(sh, 0.5, 0.8), used, free, 0.5, '#/trading/positions', 'Margin used, against the live equity'],
    [
      'Open loss',
      z,
      tone(z, k.alertWarn, k.alertCrit),
      k.unrealised,
      room,
      k.alertWarn,
      '#/trading/performance/risk',
      `Against the equity. ${k.unrealisedAuto ? 'From the open positions, rounded up to the next €50.' : 'Entered in Log today.'}`,
    ],
    ...(need == null || !(k.equity > 0)
      ? []
      : [
          [
            'Stress test',
            need / k.equity,
            tone(need / k.equity, 0.9, 1),
            need,
            buf,
            1,
            '#/trading/positions/scenario',
            'Equity needed if every instrument reached its stress price',
          ],
        ]),
  ];
  const drawAcct = () => {
    const el = $('#acct');
    if (!el) return;
    const least = lines.reduce((a, l) => (l[4] < a[4] ? l : a)),
      open = lines.find(l => l[0] === acctOpen),
      L = Math.PI * 1.5 * 40,
      sw = Math.PI * 1.5,
      st = Math.PI * 0.75,
      at = (f, r) => {
        const t = st + sw * f;
        return `${(55 + Math.cos(t) * r).toFixed(1)} ${(55 + Math.sin(t) * r).toFixed(1)}`;
      },
      half = `M${at(0, 40)}A40 40 0 1 1 ${at(1, 40)}`;
    const lines2 = (n, r, q, skip) =>
        Array.from({ length: n + 1 }, (_, i) => (skip && i % skip === 0 ? '' : `M${at(i / n, r)}L${at(i / n, q)}`)).join(''),
      dial = `<circle class="bz" cx="55" cy="55" r="52"/><circle class="fc" cx="55" cy="55" r="49.5"/><path class="gu" d="${Array.from(
        { length: 48 },
        (_, i) => {
          const t = (i / 24) * Math.PI,
            c = Math.cos(t),
            s = Math.sin(t);
          return `M${(55 + c * 6).toFixed(1)} ${(55 + s * 6).toFixed(1)}Q${(55 + c * 16 - s * 7).toFixed(1)} ${(55 + s * 16 + c * 7).toFixed(1)} ${(55 + c * 27).toFixed(1)} ${(55 + s * 27).toFixed(1)}`;
        },
      ).join('')}"/><path class="ti" d="${lines2(50, 36, 33, 5)}"/><path class="tb" d="${lines2(10, 36, 30)}"/>`; // the face of a watch: bezel, guilloché, hour marks
    const mark = f => `<path class="al" d="M${at(Math.min(1, f), 36)}L${at(Math.min(1, f), 45)}"/>`,
      hand = f =>
        `<path class="hn" transform="rotate(${(135 + 270 * Math.min(1, f)).toFixed(1)} 55 55)" d="M45 53.8L55 52.700L88 54.700V55.300L55 57.300L45 56.200Z"/><circle class="pv" cx="55" cy="55" r="3.400"/>`;
    el.innerHTML = `<div class="rk-g">${[...lines]
      .reverse()
      .map(
        l =>
          `<button type="button" data-l="${l[0]}" aria-expanded="${l === open}" class="${l === open ? 'on' : ''}" title="${l[7]}. Red mark: alert at ${pct(l[5], 0)}"><svg viewBox="0 0 110 110" aria-hidden="true">${dial}<path class="tr" d="${half}"/>${l[1] > 0 ? `<path class="tv" d="${half}" style="stroke:var(--${l[2]})" stroke-dasharray="${(L * Math.min(1, l[1])).toFixed(1)} ${(L + 20).toFixed(1)}"/>` : ''}${mark(l[5])}${hand(l[1])}</svg><b>${pct(l[1], 0)}</b><span>${l[0]}</span></button>`,
      )
      .join('')}</div>
      <div class="rk-d">${open ? `<span>Amount <b>${eur(open[3])}</b></span><span>Room left <b>${amount(open[4])}</b></span><span>Alert at <b>${pct(open[5], 0)}</b></span><a class="more" href="${open[6]}">Open</a>` : `<span title="The smallest room before an alert or a limit">Room left <b>${amount(least[4])}</b></span><span>${least[0]}</span>`}</div>`;
    el.onclick = e => {
      const b = e.target.closest('[data-l]');
      if (!b) return;
      acctOpen = acctOpen === b.dataset.l ? null : b.dataset.l;
      drawAcct();
    };
  };
  if (lens === 'now') {
    // said only when it is an alert
    if (buf < 0) $('#say-now').innerHTML = `Under the worst shock, <b class="neg">${eur(-buf)}</b> would be missing.`;
    else $('#say-now').remove();
    drawAcct();
    $('#pos-l').innerHTML =
      act
        .map(i => {
          const far = i.stress?.price && i.price ? Math.abs(i.stress.price / i.price - 1) : null;
          return `<a class="ps" href="#/trading/positions"><span class="ps-b" data-bloom="${esc(i.id)}"></span><span><b>${esc(i.name)}</b><small>${i.positions.length} position${i.positions.length === 1 ? '' : 's'}${far == null ? '' : ` · ${pct(far)} to stress`}</small></span><strong class="${cls(i.pnl)}">${signed(i.pnl)}</strong></a>`;
        })
        .join('') || emptyCard('pos', 'No open position', 'position', 'Open a position');
    drawInst($('#pos-l'), act);
    marketList($('#mlist'), p);
    api('sparks')
      .then(s => {
        sparkCache = s;
        if (current === '') marketList($('#mlist'), p);
      })
      .catch(() => {});
    canIOpen($('#can-open'), p, k.equity, k.realtime);
    return;
  }
  const loadNext = async () => {
    const ev = await api('calendar?from=' + Math.floor(Date.now() / 1000)).catch(() => []),
      el = $('#next');
    if (!el) return;
    el.innerHTML = '<div></div>';
    nextList(el.firstChild, ev, p);
  }; // a new box each time: the timer of the old one stops by itself
  loadNext();
  $('#ev-refresh').onclick = async e => {
    e.target.disabled = true;
    try {
      const r = await api('calendar/refresh', { method: 'POST' });
      toast(`${r.count} events updated`);
      await loadNext();
    } catch (err) {
      toast('Calendar unavailable: ' + err.message);
    }
    if (e.target.isConnected) e.target.disabled = false;
  };
};

// ---- the same dial on every page, in the leather of the tab
const heroHtml = (kind, label, value, small, tone = '') =>
  `<section class="scene hero ${kind}"><div class="hero-bg" aria-hidden="true"></div><div class="sc-t"><span>${label}</span><b class="big ${tone}" data-up>${value}</b><small>${small}</small></div></section>`;
// Joint: two rings linked together, in the colours of the two shares
const rings = (x, y) => {
  const ring = (dx, c, arc = '') =>
    `<g class="rn ${c}"${arc}><circle cx="${x + dx}" cy="${y}" r="27"/><circle class="h" cx="${x + dx}" cy="${y}" r="25"/></g>`;
  return `<clipPath id="rn-c"><rect x="${x + 6}" y="${y}" width="32" height="30"/></clipPath>${ring(0, 'me')}${ring(34, 'ot')}${ring(0, 'me', ' clip-path="url(#rn-c)"')}`;
};
const landBg = () =>
  view.querySelectorAll('.land').forEach(el =>
    onWidth(el, () => {
      const W = el.clientWidth,
        H = el.clientHeight;
      if (!W) return;
      el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${dialBg(W, H, H * 0.2)}</svg>`;
      if (el.closest('.ms-s')) liveDial()?.lay(el, { my: 0.2, tone: 0.76 });
    }),
  );
const fitT3 = () =>
  view.querySelectorAll('.t3 b').forEach(b => {
    b.classList.remove('fit');
    if (b.scrollWidth > b.clientWidth + 1) b.classList.add('fit');
  });
function heroBg(full = false, curve = null) {
  landBg();
  const el = view.querySelector('.hero-bg');
  if (!el) return;
  onWidth(el, () => {
    const W = el.clientWidth,
      H = el.clientHeight;
    if (!W) return;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${dialBg(W, H, undefined, full)}</svg>`;
    if (curve?.pts.length > 1) topCurve(el.parentElement, curve);
    liveDial()?.lay(el, { full });
    if (el.parentElement.matches('.duo:not(.cv)'))
      el.insertAdjacentHTML(
        'beforeend',
        `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${rings(Math.round(W * 0.42), Math.round(H * 0.76))}</svg>`,
      );
  });
}
// ---- the living dial. The same guilloché, cut in relief under blue enamel, and one light that follows the tilt of the phone or the mouse.
// It is laid over the drawing of dialBg: where it cannot run, the drawing stays. Nothing is painted while nothing moves.
// S: size in CSS px, D: pixels per CSS px, M: moon (x, y, radius) and kind (0: a moon; 1: the round dial of the debts, x, y and radius of its plate), L: the light, from -1 to 1, T: leather of the tab, A: moon (cosine of its age, side), Q: the words over it (left, top, right, bottom)
const DIAL_GL = `precision highp float;uniform vec2 S,L,A;uniform float D;uniform vec3 T;uniform vec4 M,Q;
// one set of waves: how high the metal is, and which way it leans
vec3 wave(vec2 u,vec2 v,float r,float a,float s){float m=min(9.,r*.055),q=6.28318*(r+s*m*cos(24.*a))/11.4;return vec3(.5-.5*cos(q),sin(q)*(u-v*s*m*24.*sin(24.*a)/r));}
void main(){vec2 p=vec2(gl_FragCoord.x,S.y*D-gl_FragCoord.y)/D,c=p-M.xy;float r=max(length(c),1.),a=atan(c.y,c.x);vec2 u=c/r,v=vec2(-u.y,u.x);
 vec3 lamp=vec3(M.x-S.x*(.36-.62*L.x),M.y+S.y*(.10+.42*L.y),S.x*.34),l=normalize(lamp-vec3(p,0.)),h=normalize(l+vec3(0.,0.,1.));
 float disc=step(.5,M.w),in0=mix(M.z,21.,disc),hill=smoothstep(in0+9.,in0+17.,r);
 if(disc>.5){lamp=vec3(M.xy+M.z*vec2(-.75+1.5*L.x,-.55+1.3*L.y),M.z*.8);l=normalize(lamp-vec3(p,0.));h=normalize(l+vec3(0.,0.,1.));}vec3 w1=wave(u,v,r,a,1.),w2=wave(u,v,r,a,-1.),w=w1.x>w2.x?w1:w2;
 vec3 n=normalize(vec3(-w.yz*.34*hill,1.));float di=max(dot(n,l),0.),sp=pow(max(dot(n,h),0.),150.),sh=pow(max(dot(n,h),0.),26.);
 float far=exp(-dot(p-lamp.xy,p-lamp.xy)/mix(S.x*S.x*.16,M.z*M.z*1.3,disc)),warm=exp(-r*r/(S.x*S.x*.07));
 vec3 gold=vec3(1.,.83,.50),ice=mix(T*2.6+.12,gold,.35+.5*warm);
 float ed=smoothstep(0.,.32,abs(w1.x-w2.x));
 vec3 col=T*(.34+.80*di)*mix(.72,1.,ed)+ice*(sh*.16+sp*.62)*far+gold*warm*.10;
 // debts: quiet behind the figures (the middle, and the date at the foot), nothing outside the plate
 if(disc>.5){vec2 f=(p-M.xy-vec2(0.,M.z*.88))/vec2(74.,46.);float q=smoothstep(.40,.80,r/M.z)*smoothstep(.75,1.,length(f)),e=1.-smoothstep(M.z-1.,M.z,r);col=mix(T*.42,col*.92,q)*e;gl_FragColor=vec4(col,e);return;}
 float y=p.y/S.y,k=smoothstep(.42,1.,y),left=1.-.40*(1.-smoothstep(0.,.62,p.x/S.x))*smoothstep(.62,.20,y),top=smoothstep(0.,.20,y);
 vec2 o=max(max(Q.xy-p,p-Q.zw),0.);col=mix(col,T*.50,.70*(1.-smoothstep(-10.,clamp(S.x*.2,70.,150.),length(o)))*step(1.,Q.z));
 col=mix(T,mix(T,col,left),top);col=mix(col,vec3(.043,.043,.035),k);
 // the moon: a gold dome, brushed, in its setting
 float e=.8/D+.35,R=M.z;vec2 m=c/R;
 float tick=0.,tn=a/6.28318*60.,tf=abs(fract(tn+.5)-.5)*6.28318*r/60.,big=step(abs(fract(floor(tn+.5)/5.+.5)-.5),.05);
 tick=smoothstep(.5+e,.5-e*.2,tf)*step(R+6.,r)*step(r,R+8.5+2.5*big);
 float glint=.45+.95*pow(max(dot(u,normalize(lamp.xy-M.xy+.01)),0.),3.);col=mix(col,gold*glint,tick*.95);
 float ring=smoothstep(1.+e,.6,abs(r-R-2.4));col=mix(col,gold*(.38+1.0*pow(max(dot(u,normalize(lamp.xy-M.xy+.01)),0.),2.)),ring);
 if(r<R+1.){float z=sqrt(max(0.,1.-dot(m,m)));vec3 N=normalize(vec3(m*.85,z+.35)),ll=normalize(vec3((lamp.xy-M.xy)/S.x*1.5,.75));N=normalize(N+vec3(0.,.10*sin(c.y*2.2),0.));
  float d=max(dot(N,ll),0.),s=pow(max(dot(N,normalize(ll+vec3(0.,0.,1.))),0.),34.);
  vec3 g=mix(vec3(.30,.19,.05),vec3(.93,.72,.36),d)+vec3(1.,.95,.80)*s*.75;
  float x=m.x*A.y,sd=smoothstep(.03,-.03,x-A.x*sqrt(max(0.,1.-m.y*m.y)));g=mix(g,vec3(.030,.045,.080)+g*.05,sd*.93);
  col=mix(col,g,smoothstep(R+e,R-e,r));}
 // a grain too fine to be seen, against the steps in the dark
 col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.55)-.5)/255.;gl_FragColor=vec4(col,1.);}`;
let dialView;
function liveDial() {
  if (dialView !== undefined) return dialView;
  const cv = document.createElement('canvas'),
    g = cv.getContext('webgl', { antialias: false, failIfMajorPerformanceCaveat: true });
  let loc;
  const init = () => !!(loc = glProgram(g, DIAL_GL, ['S', 'D', 'M', 'L', 'T', 'A', 'Q']));
  if (!g || !init()) return (dialView = null);
  cv.className = 'dl';
  const REST = [0, -0.1],
    clip = v => Math.max(-1, Math.min(1, v));
  let now = [...REST],
    goal = [...REST],
    run = 0,
    seen = false,
    level = null, // how the phone is usually held: the light is at rest there
    felt = false,
    lit = false,
    on = { my: 0.316, tone: 1 }, // where it is laid now
    words = [0, 0, 0, 0]; // the light is softer behind them
  const paint = () => {
    const W = cv.clientWidth,
      H = cv.clientHeight;
    if (!W || !H || g.isContextLost()) return;
    const D = Math.min(devicePixelRatio || 1, 3, Math.sqrt(2.4e6 / (W * H))),
      w = Math.round(W * D),
      h = Math.round(H * D),
      t = parseInt(getComputedStyle(document.body).getPropertyValue('--top').trim().slice(1), 16),
      age = on.full ? 0.5 : moonAge();
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    g.viewport(0, 0, w, h);
    g.uniform2f(loc[0], W, H);
    g.uniform1f(loc[1], D);
    if (on.plate) g.uniform4f(loc[2], ...on.plate, 1);
    else g.uniform4f(loc[2], W * 0.85, on.moon ?? H * on.my, Math.min(27, H * 0.07), 0);
    g.uniform2f(loc[3], ...now);
    g.uniform3f(loc[4], ...[t >> 16, (t >> 8) & 255, t & 255].map(v => (v / 255) * on.tone));
    g.uniform4f(loc[6], ...words);
    g.uniform2f(loc[5], Math.abs(age - 0.5) < 0.02 ? -1 : Math.cos(2 * Math.PI * age), age < 0.5 ? 1 : -1);
    g.drawArrays(g.TRIANGLES, 0, 3);
    cv.closest('.scene, .debt-dial')?.style.setProperty('--gl', `${(50 - now[0] * 60).toFixed(1)}%`); // the same light on the figure, and on the gold thread of Trading
    $('#sc-au')?.setAttribute('gradientTransform', `translate(${(W * (0.49 + 0.62 * now[0])).toFixed(1)})`);
  };
  const go = () => {
    if (!run && seen && !document.hidden) run = requestAnimationFrame(step);
  };
  function step() {
    run = 0;
    if (!cv.isConnected || !seen || document.hidden) return;
    const dx = goal[0] - now[0],
      dy = goal[1] - now[1],
      still = Math.abs(dx) + Math.abs(dy) < 0.004;
    now = still ? [...goal] : [now[0] + dx * 0.09, now[1] + dy * 0.09];
    paint();
    if (!still) go();
  }
  const aim = (x, y) => {
    x = clip(x);
    y = clip(y);
    if (Math.abs(x - goal[0]) + Math.abs(y - goal[1]) < 0.012) return; // a hand is never quite still
    goal = [x, y];
    go();
  };
  const tilt = e => {
    if (e.beta == null || e.gamma == null) return;
    felt = true;
    view.querySelector('.dl-b')?.remove();
    if (!seen) return;
    // sideways: the phone in landscape swaps its two axes
    const turn = screen.orientation?.angle ?? window.orientation ?? 0,
      [x, y] = turn === 90 ? [e.beta, -e.gamma] : turn === -90 || turn === 270 ? [-e.beta, e.gamma] : [e.gamma, e.beta];
    if (!level || Math.abs(x - level[0]) + Math.abs(y - level[1]) > 90) level = [x, y];
    level = [level[0] + (x - level[0]) * 0.0004, level[1] + (y - level[1]) * 0.0004]; // another way of holding it becomes the rest, in a minute or so
    aim((x - level[0]) / 22, REST[1] + (y - level[1]) / 22);
  };
  const listen = () => {
    removeEventListener('deviceorientation', tilt);
    if (cv.isConnected && seen && !document.hidden && !STILL.matches) addEventListener('deviceorientation', tilt);
  };
  addEventListener(
    'pointermove',
    e => {
      if (e.pointerType !== 'mouse' || !seen || !cv.isConnected || STILL.matches) return;
      const b = cv.getBoundingClientRect();
      aim(((e.clientX - b.left) / b.width - 0.5) * 1.6, ((e.clientY - b.top) / b.height - 0.4) * 1.6);
    },
    { passive: true },
  );
  document.addEventListener('visibilitychange', () => {
    level = null;
    listen();
    go();
  });
  cv.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    cv.classList.add('off'); // the drawing under it takes over
  });
  cv.addEventListener('webglcontextrestored', () => {
    if (!init()) return;
    cv.classList.remove('off');
    paint();
  });
  new IntersectionObserver(l => {
    seen = l.at(-1).isIntersecting;
    listen();
    if (!seen) return;
    // the light comes in once, when the app opens
    if (!lit && !STILL.matches) now = [-1, 0.5];
    lit = true;
    paint();
    go();
  }).observe(cv);
  // the iPhone gives the tilt only after a tap and a yes
  const ask = matchMedia('(pointer: coarse)').matches && window.DeviceOrientationEvent?.requestPermission?.bind(DeviceOrientationEvent);
  let no = false; // a refusal hides the button until the app is opened again, never for good
  const wake = async () => {
    const said = await ask().catch(() => '');
    no = said === 'denied';
    if (said === 'granted') listen();
    if (no) toast('Motion is off. Close Ledger, open it again, then tap Wake the dial.');
    if (said) view.querySelector('.dl-b')?.remove();
  };
  // a tap on the moon asks too, on every page with a dial
  if (ask)
    view.addEventListener('click', e => {
      if (felt || STILL.matches || !cv.isConnected || on.plate || e.target.closest('button, a')) return;
      const b = cv.getBoundingClientRect(),
        my = b.top + (on.moon ?? b.height * on.my);
      if (Math.hypot(e.clientX - b.left - b.width * 0.85, e.clientY - my) < 44) wake();
    });
  return (dialView = {
    lay(el, how) {
      const part = el.closest('[data-s]')?.dataset.s;
      if (part && lens && !part.split(' ').includes(lens)) return; // a block of another page of the same route
      on = { my: 0.316, tone: 1, ...how };
      el.append(cv);
      const box = cv.getBoundingClientRect(),
        t = [...(el.parentElement.querySelector('.sc-t, .ms-s > div')?.children || [])]
          .map(x => {
            const q = document.createRange();
            q.selectNodeContents(x);
            return q.getBoundingClientRect();
          })
          .filter(b => b.width);
      words = t.length
        ? [
            Math.min(...t.map(b => b.left)) - box.left,
            Math.min(...t.map(b => b.top)) - box.top,
            Math.max(...t.map(b => b.right)) - box.left,
            Math.max(...t.map(b => b.bottom)) - box.top,
          ]
        : [0, 0, 0, 0];
      paint();
      view.querySelector('.dl-b')?.remove();
      if (!ask || felt || no || STILL.matches || !el.parentElement.matches('.hero')) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dl-b';
      b.textContent = 'Wake the dial';
      b.onclick = wake;
      el.after(b);
    },
  });
}
// a card with nothing in it yet: a small drawing, and what to do
const EMPTY = { goal: 'M12 42V8M12 9h22l-6 7 6 7H12', pos: 'M6 38l12-14 9 8 15-20M33 12h9v9', card: 'M6 12h36v25H6zM6 20h36M12 30h9' };
const emptyCard = (i, text, act = '', label = '') =>
  `<div class="em"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23"/><path d="${EMPTY[i]}" transform="translate(9.6 9.6) scale(.6)"/></svg><p>${text}</p>${act ? `<button type="button" class="small" data-do="${act}">${label}</button>` : ''}</div>`;
view.addEventListener('click', e => {
  const d = e.target.closest('[data-do]')?.dataset.do;
  if (d === 'goal') $('#gl-new')?.click();
  else if (d) addAct(d);
});
// one sentence under the title: what the page says, in words
const say = (t, attr = '') => (t ? `<p class="say" ${attr}>${t}</p>` : '');
const ct = t => String(t).replace(/\.\d\d$/, c => `<sub class="ct">${c}</sub>`); // quiet cents
// the main figure stays in the top bar once it has left the screen (phone)
let stuck = false;
function stick() {
  if (!PHONE.matches) return;
  const el = [...view.querySelectorAll('.hero .big, #scene .big, #hero .big, .ret-t .big, .cl-l b')].find(e => e.offsetParent),
    t = $('#brand-t'),
    on = !!el && el.getBoundingClientRect().bottom < 62;
  if (!on && !stuck) return;
  stuck = on;
  if (!on) {
    t.textContent = SITE[place.split(' ')[0]][0];
    return;
  }
  const from = el.closest('.sc-t')?.querySelector('span') || el.parentElement.querySelector('small, span') || el.previousElementSibling,
    lab = (
      from
        ? [...from.childNodes]
            .filter(n => n.nodeName !== 'U')
            .map(n => n.textContent)
            .join('')
        : ''
    )
      .replace(/[‹›]/g, '')
      .trim(),
    html = `<small>${esc(lab)}</small> ${el.innerHTML}`;
  if (t.dataset.h !== html || !t.querySelector('small')) {
    t.innerHTML = html;
    t.dataset.h = html;
  }
}
addEventListener('scroll', stick, { passive: true });
// the bar loses the colour of the tab as the top of the page goes away
let barP = 100;
addEventListener(
  'scroll',
  () => {
    const p = Math.round(100 * (1 - Math.min(1, Math.max(0, scrollY) / 260)));
    if (p !== barP) $('.topbar').style.setProperty('--tp', `${(barP = p)}%`);
  },
  { passive: true },
);
// hold a figure: the same one a month earlier. data-cmp = { t: title, n: [label, value], w: [label, value], bad: more is worse } or { cat }
const cmp = o => ` data-cmp="${esc(JSON.stringify(o))}"`;
let hold = 0,
  held = false,
  holdAt = null;
async function showCmp(el, e) {
  let o = JSON.parse(el.dataset.cmp);
  if (o.cat) o = await catCmp(o.cat);
  if (!o || !hold) return;
  const [a, b] = [o.n[1], o.w[1]].map(Math.round),
    d = a - b,
    top = Math.max(1, Math.abs(a), Math.abs(b)),
    bar = (l, v, c) =>
      `<div class="cp"><span>${l}</span><i style="--w:${((Math.abs(v) / top) * 100).toFixed(0)}%" class="${c}"></i><b>${eur(v)}</b></div>`;
  held = true;
  tip.touch = true;
  navigator.vibrate?.(8);
  showTip(
    e,
    `<div class="cp-t">${esc(o.t)}</div>${bar(o.n[0], a, 'n')}${bar(o.w[0], b, '')}<div class="cp-d ${Math.abs(d) < 0.5 ? '' : d > 0 === !o.bad ? 'pos' : o.bad ? 'lime' : 'neg'}">${Math.abs(d) < 0.5 ? 'No change' : `${eur(Math.abs(d))} ${d > 0 ? 'more' : 'less'}`}</div>`,
  );
  if (PHONE.matches) {
    tip.style.left = Math.max(8, (innerWidth - tip.offsetWidth) / 2) + 'px';
    tip.style.top = Math.max(64, e.clientY - tip.offsetHeight - 26) + 'px';
  }
}
view.addEventListener('pointerdown', e => {
  held = false;
  const el = e.target.closest('[data-cmp]');
  if (!el || e.button) return;
  clearTimeout(hold);
  holdAt = [e.clientX, e.clientY];
  hold = setTimeout(() => showCmp(el, e), 420);
});
for (const t of ['pointerup', 'pointercancel', 'pointermove'])
  addEventListener(t, e => {
    if (!hold || (t === 'pointermove' && Math.hypot(e.clientX - holdAt[0], e.clientY - holdAt[1]) < 10)) return;
    clearTimeout(hold);
    hold = 0;
  });
view.addEventListener(
  'click',
  e => {
    if (held) {
      held = false;
      e.preventDefault();
      e.stopPropagation();
    }
  },
  true,
);
view.addEventListener('contextmenu', e => {
  if (e.target.closest('[data-cmp]') && PHONE.matches) e.preventDefault();
});
// a category this month against the month before, up to the same day while the month is running
async function catCmp(c) {
  const m = budgetMonthSel || budgetNow(),
    b = addMonths(m, -1),
    [x, y] = await Promise.all([m, b].map(k => api('budget/month/' + k))),
    sum = l => l.entries.filter(e => e.category === c && e.day <= (x.isNow ? x.day : 31)).reduce((a, e) => a + e.amount, 0),
    save = c === 'PS' || c === 'Investment';
  return {
    t: cat(c),
    n: [MON[+m.slice(5) - 1], sum(x)],
    w: [MON[+b.slice(5) - 1] + (x.isNow ? ` to day ${x.day}` : ''), sum(y)],
    bad: !save,
  };
}

// opening a page: it slides in and its main figure counts up to its value
const STILL = matchMedia('(prefers-reduced-motion: reduce)');
let lastAt = 0;
function enter() {
  if (!entering) return;
  entering = false;
  if (STILL.matches) return;
  const at =
    Object.keys(SITE).indexOf(place.split(' ')[0]) * 10 +
    Math.max(
      0,
      [...$('#subnav').children].findIndex(a => a.classList.contains('on')),
    );
  view.classList.remove('in-l', 'in-r');
  void view.offsetWidth;
  if (at !== lastAt || enter.dir) view.classList.add(enter.dir || (at > lastAt ? 'in-r' : 'in-l'));
  lastAt = at;
  enter.dir = '';
  if (quiet) return;
  view.querySelectorAll('[data-up]').forEach(el => {
    // only a plain amount or a percentage
    const end = el.textContent,
      m = end.match(/^([+−]?€?)(\d[\d,]*)(%?)$/);
    if (!m || !el.offsetParent) return;
    const v = Number(m[2].replace(/,/g, '')),
      t0 = performance.now();
    if (v < 10) return;
    const step = t => {
      if (!el.isConnected) return;
      if (quiet) {
        if (!el.querySelector('x-soft')) el.textContent = end;
        return;
      }
      const k = Math.min(1, (t - t0) / 650),
        e = 1 - (1 - k) ** 3;
      el.textContent = k < 1 ? m[1] + Math.round(v * e).toLocaleString('en-US') + m[3] : end;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
view.addEventListener('animationend', e => {
  if (e.target === view) view.classList.remove('in-l', 'in-r');
});

// ──────────────────────────────────────────────────────────────────────────
// 9. Home: where I stand, what to do, what is next
// ──────────────────────────────────────────────────────────────────────────
const badgeRing = (b, small) =>
  `<div class="bg ${b.on ? 'on' : ''}" title="${esc(b.tip || '')}"><div class="bg-i" style="--p:${b.on ? 100 : Math.max(0, Math.min(99, b.p * 100)).toFixed(0)}%"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${b.icon}"/></svg></div><${small ? 'div' : 'b'}>${small ? `<b>${b.name}</b><span>${b.sub}</span></div>` : `${b.name}</b><span>${b.sub}</span>`}</div>`;
const HOME3 = ['trading', 'cash', 'savings']; // the three parts of net worth: their changes add up to the change of the month
const homePick = () => {
  try {
    const l = JSON.parse(localStorage.getItem('ledger.home'));
    return Array.isArray(l) && l.length === 3 && l.join() !== 'trading,budget,debts' ? l : HOME3;
  } catch {
    return HOME3;
  }
};
function chooseHome(figs) {
  let l = homePick().filter(k => figs[k]);
  const s = openSheet('<div id="hp"></div>', 'Home figures');
  const draw = () => {
    $('#hp').innerHTML = `<h2>Home figures</h2><p class="muted">Tap three, in the order you want</p><div class="hp-g">${Object.entries(figs)
      .map(
        ([k, f]) =>
          `<button type="button" data-k="${k}" class="${l.includes(k) ? 'on' : ''}" aria-pressed="${l.includes(k)}"><span>${f.name}</span><b class="${cls0(f.small)}">${f.small[0] || '–'}</b>${l.includes(k) ? `<i>${l.indexOf(k) + 1}</i>` : ''}</button>`,
      )
      .join('')}</div><button type="button" id="hp-ok" ${l.length === 3 ? '' : 'disabled'}>Done</button>`;
  };
  draw();
  s.onclick = e => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k) {
      l = l.includes(k) ? l.filter(x => x !== k) : l.length < 3 ? [...l, k] : l;
      return draw();
    }
    if (e.target.id === 'hp-ok') {
      localStorage.setItem('ledger.home', JSON.stringify(l));
      closeSheet();
      render();
    }
  };
}
// ---- goals reached and not celebrated yet; the first time, what is already reached counts as seen
function newlyDone(keys, mark) {
  let seen = null;
  try {
    seen = JSON.parse(localStorage.getItem('ledger.done'));
  } catch {}
  const l = Array.isArray(seen) ? keys.filter(k => !seen.includes(k)) : [];
  if (mark || !Array.isArray(seen)) localStorage.setItem('ledger.done', JSON.stringify([...new Set([...(seen || []), ...keys])]));
  return l;
}
function celebrate(names, n) {
  const box = view.querySelector('.ms-s');
  if (!box || !names.length) return;
  const img = box.querySelector('img'),
    to = img.src,
    calm = STILL.matches;
  box.insertAdjacentHTML(
    'beforeend',
    `<div class="won-t" role="status"><small>Reached</small><b>${esc(names.join(', '))}</b></div>${calm ? '' : Array.from({ length: 18 }, (_, i) => `<em style="left:${28 + ((i * 37) % 46)}%;top:${18 + ((i * 23) % 48)}%;--d:${(i * 0.09).toFixed(2)}s;--x:${(i % 2 ? 1 : -1) * (14 + ((i * 11) % 60))}px;--s:${6 + ((i * 7) % 15)}px"></em>`).join('')}`,
  );
  box.classList.add('won');
  if (!calm && n > 0) {
    img.src = `statue/${n - 1}.webp`;
    setTimeout(() => {
      if (img.isConnected) img.src = to;
    }, 900);
  }
  setTimeout(() => {
    box.classList.remove('won');
    box.querySelectorAll('em').forEach(e => e.remove());
  }, 5200);
  setTimeout(() => box.querySelector('.won-t')?.remove(), 9000);
}
// the budget flow of the year of month m, with the year next to it when m is January or December: the month before and after are always known
async function budgetFlowAt(m) {
  const y = +m.slice(0, 4),
    near = m.endsWith('-01') ? y - 1 : m.endsWith('-12') && `${y + 1}-01` <= budgetNow() ? y + 1 : 0,
    [fl, x] = await Promise.all([api('budget/flow/' + y), near ? api('budget/flow/' + near) : null]);
  return x ? { ...fl, months: [...fl.months, ...x.months].sort((a, b) => a.month.localeCompare(b.month)) } : fl;
}
const closed = (x, c) => (x && x.total != null && c ? { ...x, ...c, total: x.trading + c.cash + c.savings } : x); // a month with its cash and savings of the 23rd
routes.home = async function home() {
  const [w, o, fl] = await Promise.all([api('wealth'), api('overview'), budgetFlowAt(budgetNow())]);
  if (current !== 'home') return;
  // cash and savings close on the 23rd, as in Budget (server.js, closeOf); trading goes to the end of the month
  const now = closed(w.now, w.close),
    k = o.kpi,
    f = fl.months.find(m => m.month === budgetNow()),
    T = debtTotals(w),
    prev = closed(w.history.at(-1), w.history.at(-1)?.close),
    next = milestones(w, T)
      .filter(b => !b.on)
      .sort((a, b) => b.p - a.p)[0];
  const tile = f => `<a href="#/${f.to}"${f.cmp || ''}><small>${f.name}</small><b class="${cls0(f.small)}">${f.small[0] || '–'}</b></a>`; // only what changed: the amounts are on their own pages, or by a long press
  const pm = fl.months.find(m => m.month === addMonths(budgetNow(), -1)),
    lab = [MON[+today().slice(5, 7) - 1], prev && MON[+prev.month.slice(5) - 1]];
  const vs = (t, a, b, bad) => (b == null ? '' : cmp({ t, n: [lab[0], a], w: [lab[1], b], bad })),
    bLab = [budgetNow(), addMonths(budgetNow(), -1)].map(m => MON[+m.slice(5) - 1]); // the budget has its own month
  const vsB = (t, a, b, bad) => (b == null ? '' : cmp({ t, n: [bLab[0], a], w: [bLab[1], b], bad }));
  // under each figure, always the same thing: the change since the last month, green when it is good news
  const was = prev && o.months.find(m => m.month === prev.month),
    d = (a, b, bad) => {
      if (a == null || b == null) return ['', 0];
      const v = Math.round(a - b);
      return [signed(v), bad ? -v : v];
    };
  // rounded so that the three parts add up exactly to the big figure
  const part = {};
  if (prev?.total != null) {
    const raw = ['trading', 'cash', 'savings'].map(x => [x, now[x] - prev[x]]);
    for (const [x, v] of raw) part[x] = Math.round(v);
    const rest = Math.round(now.total - prev.total) - raw.reduce((a, [x]) => a + part[x], 0);
    if (Math.abs(rest) <= 2)
      for (let i = 0; i < Math.abs(rest); i++) {
        const [x] = raw.sort((a, b) => Math.sign(rest) * (b[1] - part[b[0]] - (a[1] - part[a[0]])))[0];
        part[x] += Math.sign(rest);
      }
  }
  // loans: from the last statement known on the 23rd of a month to the one known on the 23rd of the next, as the cash: a repayment counts in one month only
  const owedOn = date => {
      const st = w.debts.find(x => x.date <= date);
      return st ? st.items.reduce((a, i) => a + Math.max(0, i.remaining), 0) : null;
    },
    owedNow = owedOn(`${today().slice(0, 7)}-23`),
    owedWas = prev ? owedOn(`${prev.month}-23`) : null;
  const dv = d(owedNow, owedWas, true),
    vsDebt = owedWas == null ? '' : cmp({ t: 'Debts', n: [lab[0], owedNow], w: [lab[1], owedWas], bad: true });
  const debts = homePick().includes('debts')
    ? ''
    : `<a class="hd-l" href="#/wealth/debts"${vsDebt}><small>Debts</small><b class="${cls0(dv)}">${dv[0] || '–'}</b></a>`;
  const figs = {
      trading: { to: 'trading', name: 'Trading', small: d(part.trading, 0), cmp: vs('Trading', now.trading, prev?.trading) },
      budget: { to: 'budget', name: 'Budget', small: f ? d(f.left, pm?.left) : ['–', 0], cmp: f ? vsB('Left', f.left, pm?.left) : '' },
      debts: { to: 'wealth/debts', name: 'Debts', small: dv, cmp: vsDebt },
      savings: { to: 'wealth/overview', name: 'Savings', small: d(part.savings, 0), cmp: vs('Savings', now.savings, prev?.savings) },
      cash: { to: 'wealth/overview', name: 'Cash', small: d(part.cash, 0), cmp: vs('Cash', now.cash, prev?.cash) },
      equity: { to: 'trading/performance/return', name: 'Total equity', small: d(k.equity, was?.H) },
      loss: { to: 'trading/performance/risk', name: 'Open loss', small: d(k.unrealised, was && was.H - was.RT, true) },
      out: {
        to: 'budget',
        name: 'Spent',
        small: f ? d(f.expenses, pm?.expenses, true) : ['–', 0],
        cmp: f ? vsB('Spent', f.expenses, pm?.expenses, true) : '',
      },
      in: {
        to: 'budget',
        name: 'Income',
        small: f ? d(f.income, pm?.income) : ['–', 0],
        cmp: f ? vsB('Income', f.income, pm?.income) : '',
      },
    },
    reached = milestones(w, T).filter(b => b.on),
    won = reached.filter(b => newlyDone(reached.map(x => x.name)).includes(b.name));
  // what each month changed; the last point is the big figure
  const ends = w.history.map(h => closed(h, h.close)),
    moves = [...ends, { month: today().slice(0, 7), ...now }]
      .map((h, i, l) => ({ m: h.month, v: i && h.total != null && l[i - 1].total != null ? Math.round(h.total - l[i - 1].total) : null }))
      .filter(r => r.v != null)
      .slice(-12);
  view.innerHTML = `<h1 class="sr">Home</h1>${prev?.total == null ? heroHtml('', 'Net worth', eur(w.now.total), '') : heroHtml(moves.length > 1 ? 'cv' : '', new Date(today() + 'T12:00:00').toLocaleDateString('en-GB', { month: 'long' }), signed(Math.round(now.total - prev.total)), '', cls(Math.round(now.total - prev.total)))}
    <div class="t3">${homePick()
      .map(x => figs[x] || figs.trading)
      .map(tile)
      .join('')}</div>${debts}${won.map(b => `<a class="won-a" href="#/wealth/goals"><b>${esc(b.name)}</b> reached</a>`).join('')}
    <div class="pg">${prev?.total == null ? '' : `<button type="button" class="card lt-c" id="lt-open"><svg viewBox="0 0 74 52" aria-hidden="true"><rect x=".5" y=".5" width="73" height="51" rx="3" fill="#efe6d2"/><path d="M1 50L30 25M73 50L44 25" stroke="#c9b78f" fill="none"/><path d="M1 2l36 29L73 2" fill="#e6dabf" stroke="#c9b78f"/><g transform="translate(25 18) scale(.3)">${SEAL.replace(/<\/?svg[^>]*>/g, '')}</g></svg><h2>Your ${MONTH_L(today())} letter</h2></button>`}${next ? `<a class="card nx" href="#/wealth/goals"><div class="card-head"><h2>Next hallmark</h2><span class="muted">Goals</span></div>${badgeRing(next, true)}</a>` : ''}</div><button type="button" class="link-btn hp-b" id="hp-open">Choose the three figures</button>`;
  heroBg(false, {
    pts: moves,
    label: `Change of the net worth, last ${moves.length} months`,
    name: r => fmonth(r.m),
    read: r => [signed(r.v), '', cls(r.v)],
    tips: r => [['Net worth', signed(r.v)]],
  });
  if ($('#lt-open'))
    $('#lt-open').onclick = () =>
      openLetter({
        prev: prev.month,
        total: Math.round(now.total - prev.total),
        trading: part.trading,
        debt: owedWas == null || owedNow == null ? 0 : Math.round(owedNow - owedWas),
        left: f?.left,
        next: next?.name,
      });
  $('#hp-open').onclick = () => chooseHome(figs);
};
// the letter of the month: what changed, in a few sentences, as a private bank would write it
const SEAL =
  '<svg class="sl" viewBox="0 0 80 80" aria-hidden="true"><path d="M40 4c7 0 9 5 15 7s11 1 15 8 0 11 3 18 5 10 1 17-9 5-14 11-6 11-14 12-10-4-17-4-13 2-18-4-3-11-7-17-6-9-2-17 7-9 10-15 6-13 14-14 7-2 14-2z" fill="#8d1730"/><circle cx="40" cy="40" r="25" fill="#761026" stroke="#b33a54" stroke-width="1.6"/><path d="M31 25h14v2.200c-3 .2-3.700 1-3.700 3.700v18.400c0 2.500.6 3.200 3 3.200h1.700c4.600 0 6.300-1.800 7.300-6.700h1.900l-.7 9.200H31v-2c2.700-.2 3.300-1 3.300-3.700V30.900c0-2.700-.6-3.500-3.300-3.700z" fill="#c95a72"/></svg>';
const MONTH_L = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { month: 'long' });
const hello = () => {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? 'Good evening' : h < 12 ? 'Good morning' : 'Good afternoon';
};
function openLetter(x) {
  const n = v => `<b class="${v < 0 ? 'dn' : 'up'}">${eur(Math.abs(v))}</b>`,
    was = MONTH_L(x.prev + '-15'),
    P = [];
  P.push(
    x.total
      ? `Since ${was}, your net worth has ${x.total > 0 ? 'grown' : 'fallen'} by ${n(x.total)}.`
      : `Your net worth has not moved since ${was}.`,
  );
  if (x.trading) P.push(`Trading ${x.trading > 0 ? 'brought' : 'took'} ${n(x.trading)}, open losses included.`);
  if (x.debt) P.push(`Your debts are ${x.debt < 0 ? 'lighter' : 'heavier'} by ${n(-x.debt)}.`);
  if (x.left != null)
    P.push(x.left >= 0 ? `This budget month still leaves you ${n(x.left)}.` : `This budget month is over by ${n(x.left)}.`);
  if (x.next) P.push(`Next hallmark: <b>${esc(hush(x.next))}</b>.`);
  openPanel(
    `<article class="letter"><button class="icon close" aria-label="Close" onclick="closePanel()">✕</button>${$('#brand svg').outerHTML.replace('<svg', '<svg class="mono"')}<h2>${MONTH_L(today())}</h2><p class="d">${new Date(today() + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p><p>${hello()},</p>${P.map(p => `<p>${p}</p>`).join('')}<p class="sg">Ledger</p>${SEAL}</article>`,
  );
}
const cls0 = ([, v]) => (v ? cls(v) : '');

// ──────────────────────────────────────────────────────────────────────────
// 10. "+": everything that can be entered
// ──────────────────────────────────────────────────────────────────────────
function closeAdd() {
  const el = document.getElementById('adds');
  if (el && !el.hidden) {
    el.hidden = true;
    document.body.classList.remove('drawer-open');
  }
}
async function openAdd() {
  let el = document.getElementById('adds');
  if (!el) {
    el = document.createElement('div');
    el.id = 'adds';
    document.body.append(el);
    addEventListener('keydown', e => {
      if (e.key === 'Escape') closeAdd();
    });
  }
  const acts = [
    ['expense', 'Expense', 'card'],
    ['trade', 'Trade', 'trading'],
    ['position', 'Position', 'pos'],
    ['day', 'Day check', 'day'],
    ['balances', 'Balances', 'wealth'],
    ['debts', 'Debts', 'loan'],
  ];
  el.innerHTML = `<div class="adds-bg"></div><div class="adds" role="dialog" aria-label="Add"><u></u><h2>Add</h2><div class="adds-g">${acts.map(([k, t, i]) => `<button type="button" data-add="${k}">${icon(i)}<b>${t}</b></button>`).join('')}</div><p class="muted" id="adds-l">&nbsp;</p></div>`;
  el.hidden = false;
  document.body.classList.add('drawer-open');
  el.onclick = e => {
    const b = e.target.closest('[data-add]');
    if (b) {
      closeAdd();
      addAct(b.dataset.add);
    } else if (e.target.classList.contains('adds-bg')) closeAdd();
  };
  const m = budgetNow(),
    of = async x =>
      (await api('budget/month/' + x)).entries
        .filter(e => e.kind === 'expense' && e.source !== 'regul' && e.amount > 0 && e.category !== 'Adjustment')
        .sort((a, b) => b.id - a.id)[0];
  const last = (await of(m).catch(() => null)) || (await of(addMonths(m, -1)).catch(() => null)),
    p = $('#adds-l');
  if (!last || !p) return;
  const paid = last.full ?? last.amount;
  p.innerHTML = `Last: ${esc(cat(last.category))}, ${eur(paid, 2)}, ${esc(last.account)} <button type="button" class="link-btn">Repeat</button>`;
  p.querySelector('button').onclick = () => {
    closeAdd();
    repeatEntry(last);
  };
}
async function addAct(k) {
  if (k === 'expense') return openLog('budget');
  if (k === 'trade') {
    quick.tab = 'trade';
    return openLog('amount');
  }
  if (k === 'day') return openLog('unrealised_loss');
  if (k === 'position') {
    const [d, o] = await Promise.all([api('positions'), api('overview')]);
    return newPosition(
      d,
      o.kpi.realtime,
      d.instruments.reduce((a, i) => a + (i.margin || 0), 0),
      stressBuffer(d, o.kpi.equity),
    );
  }
  const [to, id] = k === 'balances' ? ['#/wealth/overview', '#bal-edit'] : ['#/wealth/debts', '#debt-edit'],
    page = to.slice(2).replace('/', ' ');
  if (place !== page) {
    location.hash = to;
    for (let n = 0; n < 100 && !(place === page && !entering && $(id)); n++) await new Promise(r => setTimeout(r, 60));
  }
  const b = $(id);
  if (!b || b.hidden) return;
  b.closest('[data-fd]')?.classList.add('open');
  if (!PHONE.matches) b.scrollIntoView({ block: 'center' });
  b.click();
}

// ──────────────────────────────────────────────────────────────────────────
// 11. Positions
// ──────────────────────────────────────────────────────────────────────────
// Positions › Open, three levels: a summary bar (each figure opens its detail on demand), one line per instrument
// (opens its positions), one line per position (opens its breakdown). What is open is remembered.
const posUi = { kpi: null, open: new Set(JSON.parse(localStorage.getItem('ledger.posOpen') || '[]')), rows: new Set(), more: new Set() };
routes.positions = async function positions() {
  const d = await api('positions');
  const k = kpiCache && Date.now() - kpiAt < 30e3 ? kpiCache : await api('overview').catch(() => null);
  if (current !== 'positions') return;
  const rt = k?.kpi?.realtime ?? null,
    eq = k?.kpi?.equity ?? null;
  const active = d.instruments.filter(i => i.positions.length),
    idle = d.instruments.filter(i => !i.positions.length);
  const sum = f => active.reduce((a, i) => a + (i[f] || 0), 0);
  const totalPnl = sum('pnl'),
    totalMargin = sum('margin'),
    perNight = sum('perNight'),
    n = active.reduce((a, i) => a + i.positions.length, 0);
  const sh = rt > 0 ? totalMargin / rt : null,
    meter = sh == null ? '' : sh > 0.8 ? 'crit' : sh > 0.5 ? 'warn' : 'good';
  const quoted = d.instruments
    .map(i => i.quotedAt)
    .filter(Boolean)
    .sort()
    .at(-1);
  const ref = i => (i.side === 'sell' ? 'ref.' : 'ATH');
  // stress: equity (before the open loss, which the stress loss already contains) − Σ stress levels
  const sList = active.filter(i => i.stress.level != null),
    sLvl = sList.reduce((a, i) => a + i.stress.level, 0);
  const buf = eq == null || !sList.length ? null : eq - sLvl,
    use = eq > 0 ? sLvl / eq : null;
  const tone = buf == null ? '' : buf < 0 ? 'crit' : use > 0.8 ? 'warn' : 'good';
  const maxPos = i => {
    if (buf == null || buf <= 0 || !i.price) return 0;
    const u = (i.price / i.refLevel) * i.unitMargin;
    return buf / stressPerMargin(i, i.price) / u;
  };
  const moveBar = m =>
    m == null
      ? ''
      : `<span class="mv"><i class="${m < 0 ? 'neg' : 'pos'}" style="${m < 0 ? 'right' : 'left'}:50%;width:${Math.min(50, (Math.abs(m) / 0.15) * 50).toFixed(1)}%"></i></span>`;
  const kv = (label, value, title = '') =>
    `<div class="kv"${title ? ` title="${esc(title)}"` : ''}><span>${label}</span><b>${value}</b></div>`;

  const near = active
    .filter(i => i.stress?.price && i.price)
    .map(i => [i.name, Math.abs(i.stress.price / i.price - 1)])
    .sort((a, b) => a[1] - b[1])[0];
  // level 1: summary bar; each figure toggles its own detail panel
  const kpis = [
    { id: 'pnl', label: 'Open P/L', value: `<span class="${cls(totalPnl)}">${signed(totalPnl)}</span>`, sub: `${n} positions` },
    {
      id: 'stress',
      label: 'Left after stress',
      value: `<span class="${cls(buf)}">${signed(buf)}</span>`,
      sub:
        buf == null ? 'No stress price' : buf < 0 ? '<span class="neg">Margin call in the stress test</span>' : 'Survives the stress test',
      tone,
    },
    {
      id: 'margin',
      label: 'Free margin',
      value: rt == null ? '–' : `<span class="${rt - totalMargin < 0 ? 'neg' : ''}">${eur(rt - totalMargin)}</span>`,
      sub: sh == null ? '' : `${pct(sh, 0)} of live equity used`,
    },
    {
      id: 'night',
      label: 'Overnight fees',
      value: `${eur(-perNight, 2)}<small class="unit"> / night</small>`,
      sub: `${eur(sum('overnight'))} paid so far`,
    },
  ];
  const detail = {
    pnl: () =>
      `<div class="dt-grid">${kv('Price', signed(sum('pricePnl')))}${kv('Rollover', eur(sum('rollover')))}${kv('Overnight fees', eur(sum('overnight')))}${active.map(i => kv(i.id, `<span class="${cls(i.pnl)}">${signed(i.pnl)}</span>`)).join('')}</div>`,
    stress: () =>
      !sList.length
        ? '<p class="muted">Set a stress price in an instrument\'s settings.</p>'
        : `
      <p class="muted tiny">Equity ${eur(eq)} − stress level ${eur(sLvl)} = ${signed(buf)}. Stress level = loss of the open positions at the stress price + 50% of their margin. Equity is taken before the open loss, which the stress loss already contains.</p>
      <table class="st-table"><thead><tr><th>Instrument</th><th class="r">Stress price</th><th class="r">Stress level</th><th class="r" title="Positions you can still open at the current price while keeping the buffer above €0">Max new positions</th><th class="r" title="Price at which Plus500 would close positions if only this instrument moved">Margin call at</th></tr></thead>
      <tbody>${sList.map(i => `<tr><td><b>${esc(i.id)}</b></td><td class="r">${px(i.stress.price)} <small class="muted">${i.side === 'sell' ? num(i.stress.input) + ' $ + ' + pct(i.stress.safety, 1) : 'ATH −' + pct(i.stress.input + i.stress.safety, 1)}</small></td><td class="r"><b>${eur(i.stress.level)}</b></td><td class="r">${num(Math.floor(maxPos(i) * 10) / 10, 1)}</td><td class="r">${mcText(i, mcPrice(i, d, eq))}</td></tr>`).join('')}</tbody></table>`,
    margin:
      () => `<div class="dt-grid">${kv('Margin used', eur(totalMargin))}${kv('Live equity', eur(rt))}${kv('Used', pct(sh, 0))}${active.map(i => kv(i.id, eur(i.margin))).join('')}</div>
      ${rt ? `<div class="bar-meter" title="Marks at 50% and 80% of live equity"><span style="width:${Math.min(100, sh * 100).toFixed(1)}%;background:var(--${meter})"></span><i style="left:50%"></i><i style="left:80%"></i></div>` : ''}`,
    night: () =>
      `<div class="dt-grid">${kv('Per night', eur(-perNight, 2))}${kv('30 nights', eur(-perNight * 30))}${kv('Paid so far', eur(sum('overnight')))}${active.map(i => kv(i.id, eur(-i.perNight, 2) + ' / night')).join('')}</div>`,
  };

  // level 2 and 3: one line per instrument, its positions on demand, each position's breakdown on demand
  const group = i => {
    const on = posUi.open.has(i.id),
      more = posUi.more.has(i.id),
      be = i.breakEven;
    const rows = [...i.positions].sort((a, b) => b.open_date.localeCompare(a.open_date) || b.id - a.id);
    return `<section class="frame inst grp ${on ? '' : 'folded'}" data-grp="${i.id}">
      <button type="button" class="face" data-fold="${i.id}" aria-expanded="${on}">${instFace(i, on ? 'Hide' : 'Details')}</button>${priceRule(i)}
      <div class="grp-body">
        <div class="grp-line">
          <span>Average entry <b>${px(i.avg)}</b></span><span title="Price at which these positions together, fees included, are back to €0">Break-even <b>${be ? num(Math.round(be)) : '–'}</b></span>
          <span>${spct(i.fromAnchor)} vs ${ref(i)}</span>
          <button class="link-btn" data-more="${i.id}">${more ? 'Less' : 'More'}</button></div>
        ${
          more
            ? `<div class="grp-more">
          <div class="dt-grid">${kv('Net units', num(Math.abs(i.netQty), 2) + (i.positions.some(p => p.dir !== i.positions[0].dir) ? ' (buys − sells)' : ''))}${kv('Margin', eur(i.margin, 2))}${kv('Price P/L', signed(i.pricePnl))}${kv('Rollover', eur(i.rollover))}${kv('Overnight fees', eur(i.overnight) + ' · ' + eur(-i.perNight, 2) + '/night')}${kv('Stress level', i.stress.level == null ? '–' : eur(i.stress.level) + ' at ' + px(i.stress.price))}${kv('Margin call at', mcText(i, mcPrice(i, d, eq)))}</div>
          <div class="grp-set">
            <form class="unit-margin stress-set" data-stress="${i.id}" title="${i.side === 'sell' ? 'Stress price (e.g. 120 $ a barrel); ' + pct(i.stress.safety, 1) + ' safety is added on top' : 'Fall from the ATH ' + px(i.anchor) + ' (e.g. 25%); ' + pct(i.stress.safety, 1) + ' safety is added on top'}">
              <span class="label">Stress</span>${i.side === 'sell' ? `<input name="value" inputmode="decimal" size="5" value="${i.stress.input ?? ''}"><span class="muted">$</span>` : `<span class="muted">−</span><input name="value" inputmode="decimal" size="4" value="${+((i.stress.input ?? 0.25) * 100).toFixed(1)}"><span class="muted">% ATH</span>`}<button class="ghost small">Save</button></form>
            <form class="unit-margin" data-um="${i.id}" title="Margin Plus500 asks for 1 position when the price is at ${num(i.refLevel)}. Sets the margin and P/L of every ${esc(i.id)} position.">
              <span class="label">1 position @ ${num(i.refLevel)}</span><span class="eur-in">€<input name="margin" inputmode="decimal" size="6" value="${+i.unitMargin.toFixed(2)}"></span><button class="ghost small">Save</button></form></div></div>`
            : ''
        }
        <table class="pos-table">
          <thead><tr><th>Opened</th><th class="r">Qty</th><th class="r">Entry</th><th>Move</th><th class="r">Net P/L</th><th></th></tr></thead>
          <tbody>${rows
            .map(
              p => `<tr class="prow ${posUi.rows.has(p.id) ? 'on' : ''}" data-row="${p.id}" title="Click for the breakdown">
            <td>${fdate(p.open_date)} <small class="muted">${p.days} d</small>${p.dir !== (i.side === 'sell' ? -1 : 1) ? ` <span class="side-tag ${p.dir < 0 ? 'sell' : 'buy'}">${p.dir < 0 ? 'Sell' : 'Buy'}</span>` : ''}</td>
            <td class="r">${num(p.qty, 2)}</td><td class="r">${px(p.entry_price)}</td>
            <td class="mvc">${moveBar(p.move)}<span class="${cls(p.move)}">${spct(p.move)}</span></td>
            <td class="r ${cls(p.pnl)}"><b>${signed(p.pnl, 2)}</b><small class="ph">${spct(p.move)}</small></td>
            <td class="r"><button class="ghost small" data-close="${p.id}" data-inst="${i.id}">Close</button></td></tr>
            ${
              posUi.rows.has(p.id)
                ? `<tr class="pdet"><td colspan="6"><div class="dt-grid">
              ${kv(`vs ${ref(i)}`, p.entry_price ? spct(p.entry_price / i.anchor - 1) : '–')}${kv('Margin', eur(p.margin, 2))}${kv('Price P/L', `<span class="${cls(p.pricePnl)}">${signed(p.pricePnl, 2)}</span>`)}${kv('Rollover', eur(p.rollover, 2))}
              ${kv('Overnight fees', `<button class="link-btn" data-ovn="${p.id}" data-val="${Math.abs(p.overnight).toFixed(2)}" title="${p.overnightFromBroker ? 'From Plus500 (' + fdate(p.overnight_asof) + ') + nights since' : 'Estimated from the daily rate'} · click to set the Plus500 amount">${eur(p.overnight, 2)}</button> <small class="muted">${eur(-p.perNight, 2)}/night</small>`)}<button class="ghost small ph" data-close="${p.id}" data-inst="${i.id}">Close</button></div></td></tr>`
                : ''
            }`,
            )
            .join('')}</tbody>
          <tfoot><tr><td>Total</td><td class="r">${num(Math.abs(i.netQty), 2)}</td><td class="r">${px(i.avg)}</td><td></td><td class="r ${cls(i.pnl)}"><b>${signed(i.pnl, 2)}</b></td><td></td></tr></tfoot>
        </table></div></section>`;
  };

  view.innerHTML = `
    <div class="head"><h1>Positions</h1>${tabsHtml}<div class="row"><button class="ghost" id="refresh" title="${quoted ? `Prices of ${new Date(quoted).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}">Refresh prices</button><button id="new-pos">+ New position</button></div></div>
    <div class="card flush sumbar">
      <div class="sb-row">${kpis.map(x => `<button class="sb ${posUi.kpi === x.id ? 'on' : ''} ${x.tone ? 'tone-' + x.tone : ''}" data-kpi="${x.id}"><span class="label">${x.label} <i>›</i></span><b>${x.value}</b><small>${x.sub}</small></button>`).join('')}</div>
      ${posUi.kpi ? `<div class="sb-detail">${detail[posUi.kpi]()}</div>` : ''}</div>
    ${active.length ? `<div class="grp-grid">${active.map(group).join('')}</div>` : `<div class="card" style="margin-top:30px">${emptyCard('pos', 'No open position', 'position', 'Open a position')}</div>`}
    ${idle.length ? `<div class="idle-row"><span class="label">No position</span>${idle.map(i => `<a href="#/trading/markets/prices" title="${esc(i.name)} · ${px(i.price)}"><b>${esc(i.id)}</b> <span class="${cls(i.fromAnchor)}">${spct(i.fromAnchor)}</span></a>`).join('')}</div>` : ''}`;

  drawInst(view, active);
  const redraw = () => {
    const y = scrollY;
    routes.positions().then(() => scrollTo(0, y));
  };
  view.querySelectorAll('[data-kpi]').forEach(
    b =>
      (b.onclick = () => {
        posUi.kpi = posUi.kpi === b.dataset.kpi ? null : b.dataset.kpi;
        redraw();
      }),
  );
  view.querySelectorAll('[data-fold]').forEach(
    h =>
      (h.onclick = () => {
        const id = h.dataset.fold;
        posUi.open.has(id) ? posUi.open.delete(id) : posUi.open.add(id);
        localStorage.setItem('ledger.posOpen', JSON.stringify([...posUi.open]));
        h.closest('.grp').classList.toggle('folded');
        h.setAttribute('aria-expanded', posUi.open.has(id));
        h.querySelector('.go').textContent = posUi.open.has(id) ? 'Hide' : 'Details';
      }),
  );
  view.querySelectorAll('[data-more]').forEach(
    b =>
      (b.onclick = () => {
        const id = b.dataset.more;
        posUi.more.has(id) ? posUi.more.delete(id) : posUi.more.add(id);
        redraw();
      }),
  );
  view.querySelectorAll('[data-row]').forEach(
    r =>
      (r.onclick = e => {
        if (e.target.closest('button')) return;
        const id = +r.dataset.row;
        posUi.rows.has(id) ? posUi.rows.delete(id) : posUi.rows.add(id);
        redraw();
      }),
  );
  $('#refresh').onclick = refreshPrices;
  $('#new-pos').onclick = () => newPosition(d, rt, totalMargin, stressBuffer(d, eq));
  view.querySelectorAll('[data-stress]').forEach(
    f =>
      (f.onsubmit = async e => {
        e.preventDefault();
        try {
          await api(`instruments/${f.dataset.stress}/stress`, { method: 'PUT', body: { value: clean(f.value.value) } });
          toast('Stress updated');
          render();
        } catch (err) {
          toast(err.message);
        }
      }),
  );
  view.querySelectorAll('[data-um]').forEach(
    f =>
      (f.onsubmit = async e => {
        e.preventDefault();
        try {
          await api(`instruments/${f.dataset.um}/margin`, { method: 'PUT', body: { margin: clean(f.margin.value) } });
          toast('Margin updated');
          kpiAt = 0;
          render();
        } catch (err) {
          toast(err.message);
        }
      }),
  );
  view.querySelectorAll('[data-ovn]').forEach(
    b =>
      (b.onclick = async () => {
        const v = prompt(
          'Overnight fees charged so far on this position, as shown by Plus500 (€).\nLeave empty to go back to the estimate:',
          b.dataset.val,
        );
        if (v === null) return;
        try {
          await api(`positions/${b.dataset.ovn}/overnight`, { method: 'PUT', body: { amount: clean(v) } });
          toast('Overnight fees updated');
          kpiAt = 0;
          render();
        } catch (err) {
          toast(err.message);
        }
      }),
  );
  // Close only removes the line: no trade is recorded (the day's P/L goes in the Log). A second tap within 3 s confirms.
  view.querySelectorAll('[data-close]').forEach(
    b =>
      (b.onclick = async () => {
        if (!b.classList.contains('sure')) {
          b.classList.add('sure');
          b.textContent = 'Sure?';
          clearTimeout(b.t);
          b.t = setTimeout(() => {
            b.classList.remove('sure');
            b.textContent = 'Close';
          }, 3000);
          return;
        }
        clearTimeout(b.t);
        b.disabled = true;
        try {
          await api(`positions/${b.dataset.close}/close`, { method: 'POST', body: { date: today(), pnl: '' } });
          toast('Position closed');
          kpiAt = 0;
          render();
        } catch (err) {
          b.disabled = false;
          toast(err.message);
        }
      }),
  );
};

// stress added by 1 € of new margin opened at 'entry': leverage × adverse move to the stress price + 0.5 (50% margin)
const stressPerMargin = (i, entry) => {
  if (!i.stress?.price || !entry) return 0.5;
  const mv = (i.side === 'sell' ? 1 : -1) * (i.stress.price / entry - 1);
  return i.leverage * Math.max(0, mv) + 0.5;
};
const stressBuffer = (d, eq) => {
  const l = d.instruments.filter(i => i.positions.length && i.stress.level != null);
  return eq == null || !l.length ? null : eq - l.reduce((a, i) => a + i.stress.level, 0);
};
// margin-call price if only this instrument moves: Plus500 closes positions when the live equity
// (equity + unclosed P/L of every position) falls under 50% of the margin used. 0 = never reached.
const mcPrice = (i, d, eq) => {
  if (eq == null || !i.price || !i.positions.length || Math.abs(i.netQty) < 1e-9) return null;
  const rtEst = eq + d.instruments.reduce((a, x) => a + (x.pnl || 0), 0),
    half = d.instruments.reduce((a, x) => a + (x.margin || 0), 0) / 2;
  return Math.max(0, i.price - (rtEst - half) / (i.netQty * i.perPoint));
};
const mcText = (i, p) =>
  p == null ? '–' : p === 0 ? 'never' : `${num(Math.round(p))} <small class="muted">${spct(p / i.price - 1, 0)}</small>`;
// next grid level beyond the current price, in the grid direction
const nextGrid = i => {
  if (!i?.ladderStart || !i.step || !i.price) return null;
  const g = 1 + i.step,
    buy = i.side !== 'sell';
  const cur = buy ? Math.log(i.ladderStart / i.price) / Math.log(g) + 1 : Math.log(i.price / i.ladderStart) / Math.log(g) + 1,
    n = Math.floor(cur) + 1;
  return { n, price: Math.round((buy ? i.ladderStart / g ** (n - 1) : i.ladderStart * g ** (n - 1)) * 100) / 100 };
};

// effect of opening q positions of i at price e: margin, stress buffer left, positions still possible after that
function openImpact(i, q, e, buffer) {
  const margin = (e / i.refLevel) * i.unitMargin * q,
    r = { margin, buffer: null, left: null };
  if (buffer == null || !i.stress?.price) return r;
  r.buffer = buffer - margin * stressPerMargin(i, e);
  const price = i.price || e;
  r.left = r.buffer > 0 ? r.buffer / ((price / i.refLevel) * i.unitMargin * stressPerMargin(i, price)) : 0;
  return r;
}

// side panel shared by "New position" and "Close"
function openPanel(html) {
  let w = document.getElementById('panel');
  if (!w) {
    w = document.createElement('div');
    w.id = 'panel';
    w.className = 'drawer-wrap';
    w.innerHTML = '<div class="drawer-bg"></div><aside class="drawer" role="dialog"></aside>';
    document.body.appendChild(w);
    w.querySelector('.drawer-bg').onclick = closePanel;
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !w.hidden) closePanel();
    });
  }
  w.querySelector('.drawer').innerHTML = html;
  w.hidden = false;
  document.body.classList.add('drawer-open');
  return w.querySelector('.drawer');
}
function closePanel() {
  const w = document.getElementById('panel');
  if (w) w.hidden = true;
  document.body.classList.remove('drawer-open');
}

function newPosition(d, rt, used, buffer, preset = {}) {
  const box = openPanel(`
    <div class="drawer-head"><div><div class="eyebrow">Positions</div><h2>New position</h2></div><button class="icon close" title="Close (Esc)" onclick="closePanel()">✕</button></div>
    <form class="form np" id="np">
      <label class="field wide">Instrument<select name="instrument">${d.instruments.map(i => `<option value="${i.id}" ${i.id === (preset.instrument || 'NSQ') ? 'selected' : ''}>${i.id} · ${esc(i.name)} (${i.side === 'sell' ? 'sell' : 'buy'})</option>`).join('')}</select></label>
      <label class="field">Positions<input name="qty" inputmode="decimal" required placeholder="e.g. 1"></label>
      <label class="field">Entry price<input name="entry_price" inputmode="decimal" required></label>
      <div class="wide np-grid" id="np-grid"></div>
      <label class="field wide">Date<input type="date" name="open_date" value="${today()}" max="${today()}" required></label>
      <div class="np-out wide" id="np-out"></div>
      <button class="wide">Add position</button></form>
    <p class="muted tiny">The margin is calculated from the entry price and the margin of 1 position set in the instrument details.</p>`);
  const f = box.querySelector('#np'),
    out = box.querySelector('#np-out');
  const inst = () => d.instruments.find(x => x.id === f.instrument.value);
  const fill = () => {
    const i = inst(),
      g = nextGrid(i);
    f.entry_price.placeholder = i?.price ? px(i.price) : '';
    box.querySelector('#np-grid').innerHTML =
      (i?.price ? `<button type="button" class="ghost small" data-px="${i.price}">Market ${px(i.price)}</button>` : '') +
      (g ? `<button type="button" class="ghost small" data-px="${g.price}">Next grid level ${g.n} · ${px(g.price)}</button>` : '');
    box.querySelectorAll('#np-grid [data-px]').forEach(
      b =>
        (b.onclick = () => {
          f.entry_price.value = b.dataset.px;
          calc();
        }),
    );
  };
  const calc = () => {
    const i = inst(),
      q = Number(clean(f.qty.value)),
      e = Number(clean(f.entry_price.value) || i?.price);
    if (!i || !(q > 0) || !(e > 0)) {
      out.innerHTML = '<div class="muted">Enter the number of positions and the entry price.</div>';
      return;
    }
    const hit = openImpact(i, q, e, buffer),
      m = hit.margin,
      after = used + m,
      night = e * i.perPoint * q * (i.ovRate || 0);
    out.innerHTML = `<div><span>Margin</span><b>${eur(m, 2)}</b></div>
      <div><span>vs ${i.side === 'sell' ? 'reference' : 'ATH'}</span><b>${spct(e / i.anchor - 1)}</b></div>
      <div><span>€ per point</span><b>${num(i.perPoint * q, 4)}</b></div>
      ${rt ? `<div><span>Margin used after</span><b>${eur(after)} <small class="muted">${pct(after / rt, 0)} of RT equity</small></b></div>` : ''}
      ${night ? `<div><span>Overnight fees</span><b>≈ ${eur(-night, 2)} / night</b></div>` : ''}
      ${
        hit.buffer != null
          ? (() => {
              const { buffer: after, left } = hit;
              return `<div class="np-stress ${after < 0 ? 'bad' : ''}"><span>Left after stress</span><b class="${cls(after)}">${signed(after)}</b></div>
          <div><span>Positions still possible</span><b>${num(Math.floor(left * 10) / 10, 1)}</b></div>${after < 0 ? '<div class="np-warn">This position would put the account in margin call in the stress scenario.</div>' : ''}`;
            })()
          : ''
      }`;
  };
  f.instrument.onchange = () => {
    fill();
    calc();
  };
  if (preset.price) f.entry_price.value = preset.price;
  if (preset.qty) f.qty.value = preset.qty;
  f.oninput = calc;
  fill();
  calc();
  f.qty.focus();
  f.onsubmit = async e => {
    e.preventDefault();
    const b = formData(f);
    b.qty = clean(b.qty);
    b.entry_price = clean(b.entry_price) || String(inst()?.price ?? '');
    const add = f.querySelector('button.wide');
    add.disabled = true; // two quick taps: one position
    try {
      const { id } = await api('positions', { method: 'POST', body: b });
      toast('Position added', undoAdd('positions', id));
      closePanel();
      kpiAt = 0;
      render();
    } catch (err) {
      add.disabled = false;
      toast(err.message);
    }
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 12. Journal
// ──────────────────────────────────────────────────────────────────────────
const INSTR_OPTS =
  '<option value="NSQ">NSQ</option><option value="OIL">OIL</option><option value="DAX">DAX</option><option value="JPN">JPN</option><option value="CAC">CAC</option><option value="UK">UK</option><option value="DOW">DOW</option><option value="SPX">SPX</option><option value="">–</option>';
const journalHead = () => `<div class="head"><h1>Journal</h1>${tabsHtml}</div>`;

// Daily: one row per trading day, latest trades
routes.journalDaily = async function journalDaily() {
  const [days, trades] = await Promise.all([api('journal/day?limit=5000'), api('trades?limit=300')]);
  if (current !== 'journalDaily') return;
  view.innerHTML =
    '<div class="split"><div class="main">' +
    journalHead() +
    `
    <section id="cal"></section>
    <section class="j-dots" id="j-dots"></section>
    <div class="grid g2">
      <section data-fd="days"><h2>Days</h2><div class="table-wrap"><table>
        <thead><tr><th>Date</th><th class="r">Trades</th><th class="r">In / out</th><th class="r">Open loss</th><th class="r">Equity</th></tr></thead>
        <tbody>${days
          .slice(0, 250)
          .map(
            d => `<tr title="Live equity ${eur(d.RT)}"><td>${sdate(d.key)}</td><td class="r muted">${d.trades || ''}</td>
          <td class="r">${[d.dep ? '+' + eur(d.dep) : '', d.wd ? '−' + eur(d.wd) : ''].filter(Boolean).join(' ')}</td><td class="r muted">${eur(d.Z)}</td><td class="r">${eur(d.H)}</td></tr>`,
          )
          .join('')}</tbody></table></div></section>
      <section data-fd="trades"><h2>Latest trades</h2><div class="table-wrap"><table>
        <thead><tr><th>Date</th><th>Instrument</th><th class="r">P/L</th></tr></thead>
        <tbody>${trades.map(t => `<tr data-tr="${t.id}" tabindex="0" title="Details"><td>${sdate(t.date)}</td><td>${esc(t.instrument || '–')}</td><td class="r ${cls(t.amount)}">${ct(signed(t.amount, 2))}</td></tr>`).join('')}</tbody></table></div></section>
    </div></div></div>`;
  // trades of the last sessions, one dot per trade, stacked from the bottom; colour: the day's result
  {
    const ses = days
        .filter(d => d.trades > 0)
        .slice(0, 14)
        .reverse(),
      box = $('#j-dots');
    if (ses.length) {
      const max = Math.max(...ses.map(d => d.trades)),
        per = Math.max(1, Math.ceil(max / 14)),
        avg = ses.reduce((a, d) => a + d.trades, 0) / ses.length,
        lastN = ses.at(-1).trades;
      box.innerHTML = `<div class="jd-head"><b>${avg.toLocaleString(LOCALE, { maximumFractionDigits: 1 })}</b><span>trades a day</span></div>
        <p class="muted">Over the last ${ses.length} sessions${lastN > avg * 1.3 ? `, and ${lastN} on ${sdate(ses.at(-1).key)}: more than usual` : lastN < avg * 0.7 ? `, and ${lastN} on ${sdate(ses.at(-1).key)}: fewer than usual` : ''}.${per > 1 ? ` One dot: ${per} trades.` : ''}</p>
        <div class="jd">${ses.map(d => `<div class="jd-c ${d.pl < 0 ? 'neg' : 'pos'}" title="${fdate(d.key)} · ${d.trades} trades · ${signed(d.pl, 2)}"><div class="jd-s">${'<i></i>'.repeat(Math.ceil(d.trades / per))}</div><span>${'MTWTFSS'[(new Date(d.key + 'T12:00:00').getDay() + 6) % 7]}<br>${+d.key.slice(8)}</span></div>`).join('')}</div>`;
    }
  }
  renderCalendar(days);
  view.querySelectorAll('[data-tr]').forEach(r => {
    const t = trades.find(x => x.id === +r.dataset.tr);
    r.onclick = () => tradeSheet(t);
    r.onkeydown = e => {
      if (e.key === 'Enter') tradeSheet(t);
    };
  });
};

// ──────────────────────────────────────────────────────────────────────────
// 13. Quick log
// ──────────────────────────────────────────────────────────────────────────
// side panel over the current page: trading (trade + daily input) on top, budget below; one date for all
let logDate = null;
async function openLog(focus = 'amount') {
  let d = document.getElementById('logdrawer');
  if (!d) {
    d = document.createElement('div');
    d.id = 'logdrawer';
    d.className = 'drawer-wrap';
    d.innerHTML = '<div class="drawer-bg"></div><aside class="drawer" role="dialog" aria-label="Log today"></aside>';
    document.body.appendChild(d);
    d.querySelector('.drawer-bg').onclick = closeLog;
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !d.hidden) closeLog();
    });
  }
  d.hidden = false;
  document.body.classList.add('drawer-open');
  logDate = logDate || today();
  await fillLog(focus);
}
// one day back or forward in the Log, never past today
const logLabel = k =>
  k === today()
    ? 'Today'
    : k === dayBefore(today())
      ? 'Yesterday'
      : new Date(k + 'T12:00:00').toLocaleDateString('en-GB', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          ...(k.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }),
        });
function stepLog(n) {
  const d = new Date(logDate + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  const k = d.toISOString().slice(0, 10);
  if (k > today()) return;
  logDate = k;
  fillLog();
}
document.addEventListener('keydown', e => {
  const dr = document.getElementById('logdrawer');
  if (
    !dr ||
    dr.hidden ||
    PHONE.matches ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    !['ArrowLeft', 'ArrowRight'].includes(e.key) ||
    e.target.closest?.('input, select, textarea, [contenteditable]')
  )
    return;
  e.preventDefault();
  stepLog(e.key === 'ArrowLeft' ? -1 : 1);
});
function closeLog() {
  const d = document.getElementById('logdrawer');
  if (d) d.hidden = true;
  document.body.classList.remove('drawer-open');
}
async function fillLog(focus) {
  if (PHONE.matches) return fillQuick(focus);
  const box = document.querySelector('#logdrawer .drawer'),
    k = logDate;
  box.onclick = null;
  const [day, tr, meta, mo] = await Promise.all([
    api('day-inputs/' + k),
    api(`trades?from=${k}&to=${k}`),
    api('budget/meta'),
    api('budget/month/' + budgetMonthOf(k)),
  ]);
  const cur = day.current || {},
    bud = mo.entries.filter(e => e.date === k),
    tot = tr.reduce((a, t) => a + t.amount, 0);
  box.innerHTML = `
    <div class="drawer-head"><div><div class="eyebrow">Log</div><div class="lg-nav"><button type="button" class="icon" data-step="-1" title="Previous day (←)">‹</button><h2 title="${fdate(k)}">${logLabel(k)}</h2><button type="button" class="icon" data-step="1" title="Next day (→)" ${k >= today() ? 'disabled' : ''}>›</button></div></div>
      <span class="lg-cal"><button type="button" class="icon" id="lg-pick" title="Pick a date"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg></button><input type="date" id="lg-date" value="${k}" max="${today()}" tabindex="-1" aria-label="Date"></span><button class="icon close" title="Close (Esc)" onclick="closeLog()">✕</button></div>
    <section><h3>Trading</h3>
      <form class="form" id="lg-trade">
        <label class="field">P/L (€)<input name="amount" inputmode="decimal" required size="8" placeholder="e.g. 12.50"></label>
        <label class="field">Instrument<select name="instrument">${INSTR_OPTS}</select></label>
        <button>Add trade</button></form>
      <div class="lg-list">${tr.map(t => `<div><span>${esc(t.instrument || '–')}<small class="muted"> · ${esc(t.source)}</small></span><b class="num ${cls(t.amount)}">${signed(t.amount, 2)}</b>${t.source === 'manual' ? `<button class="icon" title="Delete" data-dt="${t.id}">✕</button>` : '<i></i>'}</div>`).join('')}
        <div class="tot"><span>Day total<small class="muted"> · ${tr.length} trade${tr.length === 1 ? '' : 's'}</small></span><b class="num ${cls(tot)}">${signed(tot, 2)}</b><i></i></div></div>
      <form class="form" id="lg-day">
        <label class="field">Open loss (€)<input name="unrealised_loss" inputmode="decimal" size="8" value="${cur.unrealised_loss ?? ''}" placeholder="${day.carriedUnrealised}"></label>
        <label class="field">Deposit<input name="deposit" inputmode="decimal" size="7" value="${cur.deposit || ''}"></label>
        <label class="field">Capital withdrawal<input name="capital_withdrawal" inputmode="decimal" size="7" value="${cur.capital_withdrawal || ''}"></label>
        <label class="field">Profit withdrawal<input name="profit_withdrawal" inputmode="decimal" size="7" value="${cur.profit_withdrawal || ''}"></label>
        <button>Save day</button></form>
      <p class="muted tiny">Empty open loss = ${day.carriedFrom === 'positions' ? 'follow the open positions (' + eur(day.carriedUnrealised) + ', rounded up to €50)' : 'keep the last value (' + eur(day.carriedUnrealised) + (day.carriedFrom ? ', ' + fdate(day.carriedFrom) : '') + ')'}.</p></section>
    <section><h3>Budget</h3>
      <form class="form" id="lg-bud">
        <label class="field">Type<select name="kind"><option value="exp">Expense</option><option value="inc">Income</option></select></label>
        <label class="field">Amount (€)<input name="amount" inputmode="decimal" required size="7"></label>
        <label class="field">Account<select name="account">${meta.accounts.map(a => `<option>${esc(a)}</option>`).join('')}</select></label>
        <label class="field">Category<select name="category">${catOptions(meta.groups, 'Groceries')}</select></label>
        <label class="field wide">Label<input name="label"></label>
        <button>Add transaction</button></form>
      <div class="lg-list">${bud.map(e => `<div><span>${esc(cat(e.category))}<small class="muted"> · ${esc(e.account)}${e.label ? ' · ' + esc(e.label) : ''}${e.full != null ? ' · mine ' + eur(Math.abs(e.amount), 2) : ''}</small></span><b class="num ${e.amount < 0 ? 'pos' : ''}">${e.amount < 0 ? '+' : ''}${eur(Math.abs(e.full ?? e.amount), 2)}</b>${e.source === 'regul' ? '<span class="muted tiny">auto</span>' : `<button class="icon" title="Delete" data-db="${e.id}">✕</button>`}</div>`).join('') || '<div class="muted tiny">No transaction this day</div>'}</div></section>`;
  const q = s => box.querySelector(s),
    after = async (msg, f, undo) => {
      toast(msg, undo);
      kpiAt = 0;
      await fillLog(f);
      render();
    };
  q('#lg-date').onchange = e => {
    if (e.target.value) {
      logDate = e.target.value;
      fillLog();
    }
  };
  box.querySelectorAll('.lg-nav [data-step]').forEach(b => (b.onclick = () => stepLog(+b.dataset.step)));
  q('#lg-pick').onclick = () => {
    const i = q('#lg-date');
    try {
      i.showPicker();
    } catch {
      i.focus();
      i.click();
    }
  };
  q('#lg-trade').onsubmit = async e => {
    e.preventDefault();
    const b = formData(e.target);
    b.amount = clean(b.amount);
    b.date = k;
    try {
      const { id } = await api('trades', { method: 'POST', body: b });
      await after('Trade added', 'amount', undoAdd('trades', id));
    } catch (err) {
      toast(err.message);
    }
  };
  q('#lg-day').onsubmit = async e => {
    e.preventDefault();
    const b = formData(e.target);
    for (const x of ['unrealised_loss', 'deposit', 'capital_withdrawal', 'profit_withdrawal']) b[x] = clean(b[x]);
    b.date = k;
    try {
      await api('day-inputs/' + k, { method: 'PUT', body: b });
      await after('Day saved', null);
    } catch (err) {
      toast(err.message);
    }
  };
  q('#lg-bud').onsubmit = async e => {
    e.preventDefault();
    const b = formData(e.target);
    let a = Math.abs(Number(clean(b.amount)));
    if (b.kind === 'inc') a = -a;
    b.amount = a;
    b.date = k;
    try {
      const { id } = await api('budget', { method: 'POST', body: b });
      await after('Transaction added', 'budget', undoAdd('budget', id));
      duck(id, budgetMonthOf(k));
    } catch (err) {
      toast(err.message);
    }
  };
  box.querySelectorAll('[data-dt]').forEach(
    b =>
      (b.onclick = () =>
        dropEntry(
          'trades',
          tr.find(t => t.id === +b.dataset.dt),
        )),
  );
  box.querySelectorAll('[data-db]').forEach(
    b =>
      (b.onclick = () =>
        dropEntry(
          'budget',
          bud.find(e => e.id === +b.dataset.db),
        )),
  );
  const f =
    focus === 'amount'
      ? q('#lg-trade [name=amount]')
      : focus === 'budget'
        ? q('#lg-bud [name=amount]')
        : focus
          ? q(`#lg-day [name=${focus}]`)
          : null;
  if (f) {
    f.scrollIntoView({ block: 'center' });
    f.focus();
  }
}

// ---- the duck: looks at an expense just added, and speaks only when it doubts or when the budget is exceeded
const DUCK_CATS = { Everyday: ['Groceries', 'Transport'], Lifestyle: ['Outfood', 'Entertainment', 'Shopping', 'Trip'] }; // never the bills, the loans, health, taxes, family and gifts
// what it thinks of entry id of the month mo, or null
function duckThinks(mo, id) {
  const e = mo.entries.find(x => x.id === id),
    fam = e && Object.keys(DUCK_CATS).find(k => DUCK_CATS[k].includes(e.category)),
    paid = e ? (e.full ?? e.amount) : 0;
  if (!fam || !mo.isNow || !(e.amount > 0) || (e.category === 'Transport' && paid >= 30)) return null; // a transport pass is a bill
  if (!mo.entries.some(x => x.category === 'Income' && x.account !== 'Edenred' && x.amount < 0)) return null; // no budget before the pay is in
  const budget = mo.plan?.groups?.[fam],
    spent = mo.cats.filter(c => FAM_GROUPS[fam].includes(c.group)).reduce((a, c) => a + c.total, 0);
  if (!(budget > 0)) return null;
  const time = mo.day / mo.days,
    over = spent > budget,
    was = spent - e.amount;
  if (!over && spent / budget <= time + 0.1) return null; // 10 points of margin, or it would speak every day early in the month
  if (e.amount < 10 && !(over && was <= budget)) return null; // small amounts pass, unless this one exceeds the budget
  const n = mo.days - mo.day,
    what = `${cat(e.category)}, ${eur(paid, paid % 1 ? 2 : 0)}`;
  return {
    mood: over ? 'shock' : 'doubt',
    title: over ? `${what}!` : `${what}. Really?`,
    used: spent / budget,
    time,
    line: over
      ? `${fam}: ${eur(Math.max(1, spent - budget))} over the month’s budget`
      : `${fam}: only ${eur(budget - spent)} left, ${n ? `${n} day${n === 1 ? '' : 's'} to go` : 'last day of the month'}`,
  };
}
async function duck(id, month) {
  try {
    const t = duckThinks(await api('budget/month/' + month), id);
    if (!t) return;
    const log = document.getElementById('logdrawer'),
      up = PHONE.matches && log && !log.hidden,
      el = document.createElement('div'); // above the number pad while logging
    document.querySelector('.duck')?.remove();
    el.className = `duck ${t.mood}${up ? ' duck-top' : ''}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `<div class="duck-i" aria-hidden="true">${duckSvg(t.mood)}</div><b>${esc(t.title)}</b><p>${t.line}</p><div class="duck-b"><i style="width:${Math.min(100, t.used * 100).toFixed(1)}%"></i><u style="left:${(t.time * 100).toFixed(1)}%"></u></div><small>White mark: today in the month</small>`;
    document.body.append(el);
    if (!up) $('#toast').hidden = true;
    el.onclick = () => el.remove();
    if (up) log.addEventListener('pointerdown', () => el.remove(), { once: true }); // the next entry needs the amount it covers
    setTimeout(() => el.remove(), 7000);
  } catch {
    /* the expense is saved: the duck never gets in the way */
  }
}
function duckSvg(mood) {
  const O = mood === 'shock',
    tilt = O ? 3 : -9,
    y = O ? 112 : 124,
    q = O ? 119 : 113,
    px = O ? 0 : -7,
    py = O ? 1 : 3,
    ink = '#181613',
    f = n => n.toFixed(1);
  let sd = 11,
    feathers = '',
    marks = '';
  const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const head =
    'M100 22C130 20 158 38 162 70C166 92 158 112 140 122C134 150 140 178 158 226L42 226C60 178 66 150 60 122C42 112 34 92 38 70C42 38 70 20 100 22Z';
  for (let i = 0; i < 160; i++) {
    const x = 36 + R() * 128,
      v = 22 + R() * 200,
      a = Math.PI / 2 + ((x - 100) / 95) * (v < 110 ? 1 : -0.35) + (R() - 0.5) * 0.35,
      n = 6 + R() * 13;
    feathers += `<path d="M${f(x)} ${f(v)}q${f((Math.cos(a) * n) / 2 + 1.5)} ${f((Math.sin(a) * n) / 2)} ${f(Math.cos(a) * n)} ${f(Math.sin(a) * n)}" stroke="${['#211e1b', '#211e1b', '#caaa5f', '#9f7f35'][i % 4]}" stroke-width="${f(0.7 + R() * 1.1)}" opacity="${f(0.35 + R() * 0.5)}"/>`;
  }
  for (let i = 0; i < 18; i++) {
    const x = 62 + R() * 76;
    marks += `<path d="M${f(x)} ${f((y + q) / 2 - 4 + ((1 - Math.abs(x - 100) / 60) * (q - y)) / 2 - R() * 8)}q4 0 ${f(5 + R() * 6)} ${f(((x < 100 ? 1 : -1) * (q - y)) / 18)}" stroke="#a84e0c" opacity=".55"/>`;
  }
  const hair = [
    [100, 26, -26, -14],
    [100, 26, -12, -26],
    [100, 26, 2, -30],
    [100, 26, 15, -22],
    [100, 26, 25, -10],
    [40, 60, -18, -6],
    [38, 78, -20, 4],
    [42, 98, -16, 12],
    [160, 62, 18, -8],
    [163, 80, 20, 2],
    [158, 100, 16, 12],
  ]
    .map(([x, v, a, b]) => `<path d="M${x} ${v}q${a / 2} ${b / 2 - 5} ${a} ${b}"/>`)
    .join('');
  const eye = (k, x, v, r, lid, ang) =>
    `<clipPath id="dk${k}"><circle cx="${x}" cy="${v}" r="${r}"/></clipPath><circle cx="${x}" cy="${v}" r="${r + 3.5}" fill="#23201c"/><circle cx="${x}" cy="${v}" r="${r}" fill="#fff3d6"/><g clip-path="url(#dk${k})"><circle cx="${x + px}" cy="${v + py}" r="${r * (O ? 0.36 : 0.5)}" fill="#c8741c"/><circle cx="${x + px}" cy="${v + py}" r="${r * (O ? 0.19 : 0.31)}" fill="#0e0d0c"/><circle cx="${x + px + 3.4}" cy="${v + py - 4}" r="${r * 0.11}" fill="#fff"/>${lid ? `<g transform="rotate(${ang} ${x} ${v})"><rect x="${x - 40}" y="${v - r - 20}" width="80" height="${20 + r * 2 * lid}" fill="#413c35"/><path d="M${x - 40} ${v - r + r * 2 * lid}h80" stroke="${ink}" stroke-width="3.4"/></g>` : ''}</g>`;
  return `<svg viewBox="0 -6 200 232" fill="none" stroke-linecap="round" stroke-linejoin="round"><defs><linearGradient id="dkh" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#a18036"/><stop offset=".55" stop-color="#705a25"/><stop offset="1" stop-color="#2e2b25"/></linearGradient><linearGradient id="dkb" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffcf5e"/><stop offset=".6" stop-color="#f59a1f"/><stop offset="1" stop-color="#d0650f"/></linearGradient><clipPath id="dkc"><path d="${head}"/></clipPath></defs>
    <g transform="rotate(${tilt} 100 190)"><g stroke="#dccea9" stroke-width="1.5" opacity=".85">${hair}</g><path d="${head}" fill="url(#dkh)" stroke="${ink}" stroke-width="2.5"/><g clip-path="url(#dkc)">${feathers}<path d="M30 236L66 178L76 190L86 172L98 188L110 170L121 190L133 176L170 236Z" fill="#f2e4c4"/><path d="M38 70C34 92 42 112 60 122C66 150 60 178 42 226" stroke="#ffb45a" stroke-width="3" opacity=".8"/></g>
    ${eye('l', 71, 66, 24, O ? 0 : 0.6, 10)}${eye('r', 128, 62, 27, O ? 0 : 0.06, 14)}
    ${O ? `<path d="M62 118C66 158 134 158 138 118Z" fill="#3a0f14" stroke="${ink}" stroke-width="2.5"/><path d="M78 140C88 130 112 130 122 140C114 149 86 149 78 140Z" fill="#e0645c"/><path d="M60 119C64 164 136 164 140 119C132 153 68 153 60 119Z" fill="url(#dkb)" stroke="${ink}" stroke-width="2.2"/>` : ''}
    <path d="M100 77C108 76 113 82 118 92C132 98 152 ${y - 10} 166 ${y - 3}C173 ${y + 2} 171 ${y + 12} 162 ${y + 12}C146 ${y + 11} 124 ${q + 6} 100 ${q + 6}C76 ${q + 6} 54 ${y + 11} 38 ${y + 12}C29 ${y + 12} 27 ${y + 2} 34 ${y - 3}C48 ${y - 10} 68 98 82 92C87 82 92 76 100 77Z" fill="url(#dkb)" stroke="${ink}" stroke-width="2.6"/>${marks}<path d="M92 88q2 5 0 8M108 88q-2 5 0 8" stroke="#5a2708" stroke-width="3.4"/></g></svg>`;
}

// ---- quick log on a phone: number pad and one-tap choices, most used first (the computer keeps the full form)
const quick = {
  tab: localStorage.getItem('qkTab') === 'trade' ? 'trade' : 'expense',
  amount: '',
  plus: false,
  category: null,
  account: null,
  picked: false,
  instrument: null,
  label: '',
  busy: false,
};
const countBy = (list, f) => {
  const m = new Map();
  for (const x of list) {
    const v = f(x);
    if (v) m.set(v, (m.get(v) || 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]).map(([v]) => v);
};
const dayBefore = k => {
  const d = new Date(k + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};
async function fillQuick(focus) {
  const box = document.querySelector('#logdrawer .drawer'),
    k = logDate,
    m = budgetMonthOf(k),
    prev = addMonths(m, -1);
  if (focus === 'budget') quick.tab = 'expense';
  else if (focus && focus !== 'amount') quick.tab = 'day';
  const [day, tr, all, meta, mo, old] = await Promise.all([
    api('day-inputs/' + k),
    api(`trades?from=${k}&to=${k}`),
    api('trades?limit=200'),
    api('budget/meta'),
    api('budget/month/' + m),
    api('budget/month/' + prev),
  ]);
  const past = [...mo.entries, ...old.entries].filter(e => e.source !== 'regul' && e.category !== 'Adjustment'),
    bud = mo.entries.filter(e => e.date === k),
    cur = day.current || {};
  const income = meta.groups.Income || [],
    top = [
      ...new Set([
        ...countBy(
          past.filter(e => e.kind === 'expense'),
          e => e.category,
        ),
        'Groceries',
        'Outfood',
        'Transport',
        'Shopping',
        'Health',
        'Entertainment',
        'Trip',
      ]),
    ].slice(0, 7);
  const accounts = [...new Set([...countBy(past, e => e.account), ...meta.accounts])].filter(a => meta.accounts.includes(a)),
    usual = c =>
      countBy(
        past.filter(e => e.category === c),
        e => e.account,
      ).find(a => accounts.includes(a)) || accounts[0];
  const instruments = [...new Set([...countBy(all, t => t.instrument), 'NSQ', 'OIL', 'DAX', 'JPN'])].slice(0, 5);
  quick.category ||= top[0];
  quick.instrument ??= instruments[0];
  if (!quick.account || !quick.picked) quick.account = usual(quick.category);
  const chip = (g, v, text, on) =>
      `<button type="button" class="qk-c${on ? ' on' : ''}" data-${g}="${esc(v)}" aria-pressed="${on}">${esc(text)}</button>`,
    tot = tr.reduce((a, t) => a + t.amount, 0),
    yest = dayBefore(today());
  const draw = () => {
    const y = box.scrollTop,
      T = quick.tab,
      value = Number(quick.amount.replace(',', '.')) || 0,
      trade = T === 'trade',
      minus = trade ? quick.plus : false,
      shown = `${trade ? (minus ? '−' : '+') : quick.plus ? '+' : ''}€${quick.amount || '0'}`;
    const list = trade
      ? tr.map(t => [t.instrument || '–', '', signed(t.amount, 2), cls(t.amount), t.source === 'manual' && 'dt', t.id])
      : bud.map(e => [
          cat(e.category),
          [e.account, e.label].filter(Boolean).join(' · '),
          (e.amount < 0 ? '+' : '') + eur(Math.abs(e.full ?? e.amount), 2),
          e.amount < 0 ? 'pos' : '',
          e.source !== 'regul' && 'db',
          e.id,
        ]);
    box.innerHTML = `<div class="qk">
      <div class="qk-h"><button type="button" class="qk-c qk-ar" data-step="-1" aria-label="Previous day">‹</button><label class="qk-c qk-d on">${logLabel(k)}<input type="date" id="qk-date" value="${k}" max="${today()}" aria-label="Pick a date"></label><button type="button" class="qk-c qk-ar" data-step="1" aria-label="Next day" ${k >= today() ? 'disabled' : ''}>›</button><button type="button" class="icon close" aria-label="Close">✕</button></div>
      <div class="qk-t">${[
        ['expense', 'Expense'],
        ['trade', 'Trade'],
        ['day', 'Day'],
      ]
        .map(([v, t]) => `<button type="button" data-tab="${v}" class="${v === T ? 'on' : ''}">${t}</button>`)
        .join('')}</div>
      ${
        T === 'day'
          ? `<form class="form" id="qk-day">
        <label class="field">Open loss (€)<input name="unrealised_loss" inputmode="decimal" value="${cur.unrealised_loss ?? ''}" placeholder="${day.carriedUnrealised}"></label>
        <label class="field">Deposit<input name="deposit" inputmode="decimal" value="${cur.deposit || ''}"></label>
        <label class="field">Capital withdrawal<input name="capital_withdrawal" inputmode="decimal" value="${cur.capital_withdrawal || ''}"></label>
        <label class="field">Profit withdrawal<input name="profit_withdrawal" inputmode="decimal" value="${cur.profit_withdrawal || ''}"></label>
        <button class="qk-go">Save day</button></form><p class="muted tiny">Empty open loss = ${day.carriedFrom === 'positions' ? 'follow the open positions' : 'keep the last value'} (${eur(day.carriedUnrealised)}).</p>`
          : `
      <output class="qk-a ${trade ? (minus ? 'neg' : 'pos') : quick.plus ? 'pos' : ''}${quick.amount ? '' : ' zero'}">${shown}</output>
      ${
        trade
          ? `<div class="qk-w">${instruments.map(i => chip('ins', i, i, i === quick.instrument)).join('')}${chip('ins', '', 'Other', quick.instrument === '')}</div>`
          : `
      <div class="qk-w">${top.map(c => chip('cat', c, cat(c), c === quick.category)).join('')}<label class="qk-c qk-d${top.includes(quick.category) ? '' : ' on'}">${top.includes(quick.category) ? 'More' : esc(cat(quick.category))}<select id="qk-more" aria-label="Category">${catOptions(meta.groups, quick.category)}</select></label></div>
      <div class="qk-r">${accounts.map(a => chip('acc', a, a, a === quick.account)).join('')}</div>
      <input id="qk-label" placeholder="Label (optional)" value="${esc(quick.label)}" autocomplete="off" enterkeyhint="done">`
      }
      <div class="qk-k">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'].map(x => `<button type="button" data-k="${x}"${x === '⌫' ? ' aria-label="Delete last digit"' : ''}>${x}</button>`).join('')}</div>
      <div class="qk-b"><button type="button" id="qk-sign" aria-pressed="${quick.plus}">${trade ? 'Loss' : 'Money in'}</button><button type="button" class="qk-go" id="qk-add"${value && !quick.busy ? '' : ' disabled'}>${quick.busy ? 'Saving…' : `Add ${shown}`}</button></div>
      <div class="lg-list">${list.map(([a, s, v, c, d, id]) => `<div><span>${esc(a)}${s ? `<small class="muted"> · ${esc(s)}</small>` : ''}</span><b class="num ${c}">${v}</b>${d ? `<button type="button" class="icon" aria-label="Delete" data-${d}="${id}">✕</button>` : '<i></i>'}</div>`).join('')}${trade && tr.length ? `<div class="tot"><span>Day total<small class="muted"> · ${tr.length} trade${tr.length > 1 ? 's' : ''}</small></span><b class="num ${cls(tot)}">${signed(tot, 2)}</b><i></i></div>` : ''}</div>`
      }</div>`;
    box.scrollTop = y;
    const r = box.querySelector('.qk-r'),
      on = r?.querySelector('.on');
    if (on) r.scrollLeft = Math.max(0, on.offsetLeft - r.offsetLeft - 60);
    const lab = box.querySelector('#qk-label');
    if (lab) {
      lab.oninput = () => {
        quick.label = lab.value;
      };
      lab.onkeydown = e => {
        if (e.key === 'Enter') lab.blur();
      };
    }
    const more = box.querySelector('#qk-more');
    if (more) more.onchange = () => setCat(more.value);
    box.querySelector('#qk-date').onchange = e => {
      if (e.target.value && e.target.value <= today()) {
        logDate = e.target.value;
        fillQuick();
      }
    };
    const f = box.querySelector('#qk-day');
    if (f)
      f.onsubmit = async e => {
        e.preventDefault();
        const b = formData(f);
        for (const x of Object.keys(b)) b[x] = clean(b[x]);
        b.date = k;
        const btn = f.querySelector('button');
        btn.disabled = true;
        try {
          await api('day-inputs/' + k, { method: 'PUT', body: b });
          await done('Day saved');
        } catch (err) {
          btn.disabled = false;
          toast(err.message);
        }
      };
  };
  const setCat = c => {
    quick.category = c;
    quick.plus = income.includes(c);
    if (!quick.picked) quick.account = usual(c);
    draw();
  };
  const done = async (msg, undo) => {
    toast(msg, undo);
    kpiAt = 0;
    await fillQuick();
    render();
  };
  const add = async () => {
    const n = Number(quick.amount.replace(',', '.'));
    if (!n || quick.busy) return;
    quick.busy = true;
    draw();
    try {
      let id = null;
      if (quick.tab === 'trade')
        ({ id } = await api('trades', { method: 'POST', body: { date: k, amount: quick.plus ? -n : n, instrument: quick.instrument } }));
      else
        ({ id } = await api('budget', {
          method: 'POST',
          body: { date: k, amount: quick.plus ? -n : n, account: quick.account, category: quick.category, label: quick.label.trim() },
        }));
      Object.assign(quick, { amount: '', plus: false, label: '', picked: false, busy: false });
      if (income.includes(quick.category)) quick.category = null;
      const trade = quick.tab === 'trade';
      await done(trade ? 'Trade added' : 'Transaction added', undoAdd(trade ? 'trades' : 'budget', id));
      if (!trade) duck(id, m);
    } catch (err) {
      quick.busy = false;
      draw();
      toast(err.message);
    }
  };
  const press = x => {
    let a = quick.amount;
    if (x === '⌫') a = a.slice(0, -1);
    else if (x === ',') {
      if (!a.includes(',')) a = (a || '0') + ',';
    } else if (/,\d\d$/.test(a) || a.replace(',', '').length >= 8) return;
    else a = a === '0' ? x : a + x;
    quick.amount = a;
    draw();
  };
  box.onclick = async e => {
    const b = e.target.closest('button');
    if (!b || b.disabled || quick.busy) return;
    const d = b.dataset;
    if (b.classList.contains('close')) return closeLog();
    if (d.step) return stepLog(+d.step);
    if (d.k) return press(d.k);
    if (d.cat) return setCat(d.cat);
    if (d.acc) {
      quick.account = d.acc;
      quick.picked = true;
      return draw();
    }
    if (d.ins !== undefined) {
      quick.instrument = d.ins;
      return draw();
    }
    if (d.tab) {
      quick.tab = d.tab;
      quick.plus = d.tab === 'expense' && income.includes(quick.category);
      if (d.tab !== 'day') localStorage.setItem('qkTab', d.tab);
      return draw();
    }
    if (d.day) {
      logDate = d.day;
      return fillQuick();
    }
    if (b.id === 'qk-sign') {
      quick.plus = !quick.plus;
      return draw();
    }
    if (b.id === 'qk-add') return add();
    if (d.dt)
      return dropEntry(
        'trades',
        tr.find(t => t.id === +d.dt),
      );
    if (d.db)
      return dropEntry(
        'budget',
        bud.find(e => e.id === +d.db),
      );
  };
  draw();
}

// P/L calendar: one month, Monday first, a week total on the right; click a day to see its trades and pick it in the forms
let calMonth = null,
  calDay = null,
  calRange = null; // calRange: [from, to] picked by dragging over the days
function renderCalendar(days) {
  const byDay = Object.fromEntries(days.map(d => [d.key, d]));
  calMonth ||= today().slice(0, 7);
  const [y, m] = calMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1),
    nDays = new Date(y, m, 0).getDate(),
    lead = (first.getDay() + 6) % 7;
  const iso = n => `${calMonth}-${String(n).padStart(2, '0')}`;
  const inMonth = Array.from({ length: nDays }, (_, i) => byDay[iso(i + 1)]).filter(Boolean);
  const total = inMonth.reduce((a, r) => a + r.pl, 0),
    ses = inMonth.filter(r => r.trades > 0 || r.pl !== 0);
  const maxAbs = Math.max(1, ...ses.map(r => Math.abs(r.pl)));
  const cell = n => {
    const k = iso(n),
      r = byDay[k],
      a = r && r.pl ? 0.12 + Math.min(1, Math.abs(r.pl) / maxAbs) * 0.5 : 0;
    const inR = calRange && k >= calRange[0] && k <= calRange[1];
    return `<button class="cal-day${k === today() ? ' today' : ''}${k === calDay && !calRange ? ' sel' : ''}${inR ? ' rng' : ''}${r && (r.dep || r.wd) ? ' mv' : ''}" data-d="${k}" ${a ? `style="background:${r.pl > 0 ? `rgba(31,157,107,${(a * 0.75).toFixed(2)})` : `rgba(185,47,71,${(a * 0.9).toFixed(2)})`}"` : ''}
      title="${fdate(k)}${r ? ` · ${signed(r.pl, 2)} · ${r.trades} trades` : ''}${r?.dep ? ` · deposit ${eur(r.dep)}` : ''}${r?.wd ? ` · withdrawal ${eur(r.wd)}` : ''}"><span class="n">${n}</span>${r && (r.pl || r.trades) ? `<b>${signed(r.pl)}</b><small>${r.trades} tr</small>` : ''}</button>`;
  };
  const cells = [...Array(lead).fill(null), ...Array.from({ length: nDays }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  let rows = '';
  for (let w = 0; w < cells.length / 7; w++) {
    const wk = cells.slice(w * 7, w * 7 + 7),
      wt = wk.filter(Boolean).reduce((a, n) => a + (byDay[iso(n)]?.pl || 0), 0);
    rows +=
      wk.map(n => (n ? cell(n) : '<div class="cal-day empty"></div>')).join('') +
      `<div class="cal-week ${cls(wt)}">${wt ? signed(wt) : ''}</div>`;
  }
  $('#cal').innerHTML =
    `<div class="card-head"><div><h2 title="${ses.length} sessions, ${ses.filter(r => r.pl > 0).length} winning days">${MONTHS[m - 1]} ${y} <span class="${cls(total)}" style="margin-left:12px">${signed(total)}</span></h2></div>
      <div class="row"><button class="ghost" data-nav="-1">‹</button><button class="ghost" data-nav="0">Today</button><button class="ghost" data-nav="1">›</button></div></div>
    <div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Week'].map(h => `<div class="cal-h">${h}</div>`).join('')}${rows}</div>
    <div class="cal-sum" id="cal-sum" hidden></div>
    <div id="cal-trades"></div>`;
  calSum(days);
  $('#cal')
    .querySelectorAll('[data-nav]')
    .forEach(
      b =>
        (b.onclick = () => {
          calRange = null;
          const step = +b.dataset.nav;
          if (!step) calMonth = today().slice(0, 7);
          else {
            const t = new Date(y, m - 1 + step, 1);
            calMonth = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
          }
          renderCalendar(days);
        }),
    );
  // a click shows the day; a drag (on a phone: hold, then slide) picks a range of days
  const grid = $('#cal .cal');
  let start = null,
    moved = false,
    hold = null,
    armed = false;
  const dayAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-d]')?.dataset.d;
  const mark = (a, b) => {
    calRange = a <= b ? [a, b] : [b, a];
    grid.querySelectorAll('[data-d]').forEach(c => {
      const k = c.dataset.d;
      c.classList.toggle('rng', k >= calRange[0] && k <= calRange[1]);
      c.classList.remove('sel');
    });
    calSum(days);
  };
  grid.onpointerdown = e => {
    const d = e.target.closest('[data-d]')?.dataset.d;
    if (!d || e.button > 0) return;
    start = d;
    moved = false;
    armed = e.pointerType === 'mouse';
    clearTimeout(hold);
    if (!armed)
      hold = setTimeout(() => {
        armed = true;
        navigator.vibrate?.(10);
        mark(start, start);
        moved = true;
      }, 350);
  };
  grid.onpointermove = e => {
    if (!start) return;
    if (!armed) {
      clearTimeout(hold);
      start = null;
      return;
    }
    const d = dayAt(e.clientX, e.clientY);
    if (d && (d !== start || moved)) {
      moved = true;
      mark(start, d);
    }
  };
  grid.addEventListener(
    'touchmove',
    e => {
      if (armed && start) e.preventDefault();
    },
    { passive: false },
  );
  const end = () => {
    clearTimeout(hold);
    if (start && !moved) {
      calRange = null;
      calDay = start;
      start = null;
      return renderCalendar(days);
    }
    start = null;
    armed = false;
  };
  grid.onpointerup = end;
  grid.onpointercancel = () => {
    clearTimeout(hold);
    start = null;
    armed = false;
  };
  grid.oncontextmenu = e => {
    if (armed) e.preventDefault();
  };
  if (calDay && calDay.startsWith(calMonth)) showCalDay(calDay);
}
// the pill under the calendar: what the picked days add up to
function calSum(days) {
  const box = $('#cal-sum');
  if (!box) return;
  if (!calRange) {
    box.hidden = true;
    return;
  }
  const l = days.filter(d => d.key >= calRange[0] && d.key <= calRange[1]),
    pl = l.reduce((a, d) => a + d.pl, 0),
    n = l.filter(d => d.trades > 0 || d.pl).length,
    tr = l.reduce((a, d) => a + d.trades, 0);
  box.hidden = false;
  box.innerHTML = `<span class="muted">${calRange[0] === calRange[1] ? fdate(calRange[0]) : `${sdate(calRange[0])} – ${sdate(calRange[1])}`} · ${n} session${n === 1 ? '' : 's'}, ${tr} trade${tr === 1 ? '' : 's'}</span><b class="${cls(pl)}">${signed(pl, 2)}</b><button class="icon" title="Clear" aria-label="Clear the selection">✕</button>`;
  box.querySelector('button').onclick = () => {
    calRange = null;
    renderCalendar(days);
  };
}
async function showCalDay(k) {
  for (const f of ['#f-trade', '#f-day']) {
    const i = $(f + ' [name=date]');
    if (i && i.value !== k) {
      i.value = k;
      i.dispatchEvent(new Event('change'));
    }
  }
  const list = await api(`trades?from=${k}&to=${k}`);
  const box = $('#cal-trades');
  if (!box) return;
  box.innerHTML =
    `<h2 style="margin:16px 0 8px;font-size:15px">${fdate(k)} · ${list.length} trade${list.length === 1 ? '' : 's'}</h2>` +
    (list.length
      ? `<div class="activity">${list.map(t => `<div class="act"><span class="act-ic ${cls(t.amount)}">${t.amount >= 0 ? '↗' : '↘'}</span><span><b>${esc(t.instrument || 'Trade')}</b> <span class="muted tiny">${esc(t.source)}</span></span><span class="num ${cls(t.amount)}">${money(t.amount)}</span></div>`).join('')}</div>`
      : '<p class="muted">No trade this day.</p>');
}

// Weekly / Monthly / Annually: same layout, different grouping
const PERIODS = {
  week: {
    title: 'Weekly',
    unit: 'week',
    time: g => g.key,
    name: g => g.label,
    range: g => `${fdate(g.from)} – ${fdate(g.to)}`,
    short: g => g.label.slice(0, 3),
  },
  month: {
    title: 'Monthly',
    unit: 'month',
    time: g => g.key + '-01',
    name: g => fmonth(g.key),
    range: () => '',
    short: g => MONTHS[+g.key.slice(5) - 1],
  },
  year: { title: 'Yearly', unit: 'year', time: g => g.key + '-01-01', name: g => g.key, range: () => '', short: g => g.key },
};
// Weekly chart ranges: 6M, last 4 weeks, current year
let weekRange = '6M';
const weekRows = (rows, key) => {
  if (key === '4W') return rows.slice(0, 4);
  if (key === '6M') {
    const t = new Date();
    t.setMonth(t.getMonth() - 6);
    const cut = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    return rows.filter(g => g.to >= cut);
  }
  const y = key;
  return rows.filter(g => g.to >= y + '-01-01' && g.from <= y + '-12-31');
};
// draws now, then again whenever the width changes (window resized, phone turned)
function onWidth(el, draw) {
  let w = el.clientWidth;
  draw();
  const ro = new ResizeObserver(() => {
    if (!el.isConnected) return ro.disconnect();
    if (el.clientWidth !== w) {
      w = el.clientWidth;
      draw();
    }
  });
  ro.observe(el);
}
// Live P/L of each day of the cycle = closed trades less the change in the open loss,
// every day included (the loss also moves on days without a trade), so the days add up to the total profit.
function realDays(o) {
  let un = 0;
  return o.series
    .filter(r => r.date >= o.cycle)
    .map(r => {
      const n = r.H - r.RT,
        real = r.pl - (n - un);
      un = n;
      return { date: r.date, pl: r.pl, n: r.n, real };
    });
}
// the same, month by month
function realMonths(o) {
  const by = new Map();
  for (const r of realDays(o)) {
    const m = r.date.slice(0, 7),
      real = r.real;
    if (!by.has(m)) by.set(m, { m, real: 0, pl: 0, end: 0, days: new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), day: [0] });
    const g = by.get(m),
      d = +r.date.slice(8);
    g.real += real;
    g.pl += r.pl;
    g.day[d] = (g.day[d] || 0) + real;
    g.end = d;
  }
  return [...by.values()].filter(g => Math.abs(g.pl) >= 0.005 || g.day.some(x => Math.abs(x) >= 0.005));
}
// Journal › Monthly: a cloth with one fold per month, four at a time. The edge of a fold is the live P/L through the month (same scale for all),
// a thread takes the colour of its day: gold up, red down, blue for quiet days, days to come and one thread in six.
let clothBack = 0; // months back from the latest one
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
// white dot on the cloth and on the clock: a tap sends mouseleave at once, so there the dot goes away with the tooltip
const dotOff = (hit, dot) => {
  clearTimeout(hit.t);
  if (TAP === 'tap')
    hit.t = setTimeout(() => {
      dot.hidden = true;
    }, 2500);
};
function clothChart(el, all) {
  const W = el.clientWidth;
  if (!W) return;
  const ph = W < 560,
    last = Math.max(4, all.length - clothBack),
    M = all.slice(last - 4, last),
    gap = ph ? 112 : 104,
    amp = ph ? 112 : 104,
    first = ph ? 178 : 160;
  const rnd = i => {
    const z = Math.sin(i * 127.1 + 11.7) * 43758.5453;
    return z - Math.floor(z);
  };
  const F = M.map(g => {
    let t = 0;
    const v = [0];
    for (let d = 1; d <= g.days; d++) v[d] = t += g.day[d] || 0;
    return { ...g, v, lo: Math.min(...v), hi: Math.max(...v) };
  });
  const k = amp / Math.max(1, ...F.map(f => f.hi - f.lo));
  F.forEach((f, i) => {
    // edge of the fold, lightly rounded; lean of the threads from a smoother copy
    const blur = (get, n, s) => {
      const r = Math.ceil(s * 3),
        w = Array.from({ length: 2 * r + 1 }, (_, j) => Math.exp(-(((j - r) / s) ** 2) / 2));
      return Float32Array.from({ length: n }, (_, x) => {
        let a = 0,
          t = 0;
        for (let j = -r; j <= r; j++) {
          a += w[j + r] * get(lim(x + j, 0, n - 1));
          t += w[j + r];
        }
        return a / t;
      });
    };
    const at = x => {
      const q = (x / W) * f.days,
        a = Math.floor(q);
      return f.v[a] + ((f.v[a + 1] ?? f.v[a]) - f.v[a]) * (q - a);
    };
    const e = blur(at, W + 1, (W / f.days) * 1.1);
    f.y = e.map(v => first + i * gap - (v - (f.hi + f.lo) / 2) * k);
    const z = blur(x => f.y[x], W + 1, W / 16);
    f.s = z.map((_, x) => ((z[Math.min(W, x + 4)] - z[Math.max(0, x - 4)]) / 8) * Math.max(1, W / 720));
    if (i) {
      const min = 62 - Math.min(...f.y.map((y, x) => y - F[i - 1].y[x]));
      f.y = f.y.map(y => y + min);
    }
  });
  if (F.length) {
    const up = 118 - Math.min(...F[0].y);
    if (up > 0)
      F.forEach(f => {
        f.y = f.y.map(y => y + up);
      });
  }
  const H = Math.ceil(Math.max(...F.at(-1).y) + 78),
    R = Math.min(3, devicePixelRatio || 1),
    cv = document.createElement('canvas'),
    g = cv.getContext('2d');
  cv.width = W * R;
  cv.height = H * R;
  cv.style.height = H + 'px';
  g.scale(R, R);
  g.fillStyle = '#0c0b0a';
  g.fillRect(0, 0, W, H);
  const gold = [
      [250, 196, 84],
      [255, 226, 150],
      [244, 164, 72],
      [255, 250, 235],
    ],
    red = [
      [232, 84, 92],
      [250, 122, 104],
      [190, 60, 84],
    ],
    blue = [
      [185, 148, 62],
      [135, 108, 45],
      [202, 171, 97],
    ],
    N = Math.round(W / (ph ? 2.3 : 3.1));
  g.lineWidth = ph ? 1.3 : 1.8;
  for (let i = -20; i < N + 20; i++) {
    const u = (i * W) / N,
      U = lim(Math.round(u), 0, W),
      r = rnd(i),
      h = rnd(i + 500),
      b = blue[(r * 3) | 0],
      calm = b.map(c => c * 0.62);
    let px = u,
      py = 0;
    const tone = F.map(f => {
      const v = f.day[lim(Math.ceil((U / W) * f.days), 1, f.days)] || 0;
      return Math.abs(v) < 0.5 ? calm : h < 1 / 6 ? b : v > 0 ? gold[(r * 4) | 0] : red[(r * 3) | 0];
    });
    for (let y = 0, st = 1; y <= H; y += st) {
      let x = u,
        n = 0;
      for (const f of F) {
        const d = f.y[U] - y;
        x += 30 * Math.tanh(f.s[U] * 1.5) * Math.exp(-((d / (d > 0 ? 46 : 30)) ** 2));
      }
      const X = lim(Math.round(x), 0, W);
      while (n < F.length && y >= F[n].y[X]) n++;
      const d = n < F.length ? F[n].y[X] - y : 1e3,
        un = n ? y - F[n - 1].y[X] : 1e3,
        lit = d < 26 ? (d / 26) ** 0.8 : Math.exp(-(((d - 26) / 32) ** 2));
      let q = (0.2 + 0.16 * r) * (n ? 1 - Math.exp(-un / 26) : 0.9) + (n < F.length ? lit * (0.62 + 0.5 * h) : 0);
      if (n) q *= Math.min(1, un / 5 + 0.1);
      q = Math.min(1, q);
      const c = n < F.length ? tone[n] : b;
      g.strokeStyle = `rgb(${(4 + (c[0] - 4) * q) | 0},${(14 + (c[1] - 14) * q) | 0},${(26 + (c[2] - 26) * q) | 0})`;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(x, y + 0.6);
      g.stroke();
      px = x;
      py = y;
      st = d < 9 || un < 9 ? 1 : 3;
    }
  }
  const fade = (y0, y1, a, b) => {
    const q = g.createLinearGradient(0, y0, 0, y1);
    q.addColorStop(0, `rgba(19,18,15,${a})`);
    q.addColorStop(1, `rgba(19,18,15,${b})`);
    g.fillStyle = q;
    g.fillRect(0, y0, W, y1 - y0);
  };
  fade(0, 90, 0.92, 0);
  fade(H - 75, H, 0, 0.95);
  const xl = Math.min(W - 1, 30),
    xr = Math.max(0, W - 45),
    year = today().slice(0, 4);
  for (const f of F)
    for (const [x, y] of [
      [62, f.y[xl] + 17],
      [W - 58, f.y[xr] + 19],
    ]) {
      g.save();
      g.translate(x, y);
      g.scale(78, 18);
      const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      q.addColorStop(0, 'rgba(12,11,10,.8)');
      q.addColorStop(0.5, 'rgba(12,11,10,.6)');
      q.addColorStop(1, 'rgba(12,11,10,0)');
      g.fillStyle = q;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
  const name = f =>
    new Date(+f.m.slice(0, 4), +f.m.slice(5) - 1, 1).toLocaleString('en-GB', { month: 'long' }) +
    (f.m.startsWith(year) ? '' : ' ' + f.m.slice(0, 4));
  el.innerHTML =
    F.map(
      f =>
        `<span style="top:${(f.y[xl] + 7).toFixed(1)}px">${name(f)}</span><b class="${f.real < 0 ? 'neg' : ''}" style="top:${(f.y[xr] + 6).toFixed(1)}px">${signed(f.real)}</b>`,
    ).join('') + '<i hidden></i><div class="cl-hit"></div>';
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Live P/L per month: ' + F.map(f => `${name(f)} ${signed(f.real)}`).join(', '));
  el.prepend(cv);
  const hit = el.querySelector('.cl-hit'),
    dot = el.querySelector('i');
  hit.onmousemove = hit.onclick = e => {
    // a month reaches from its fold down to its own name
    const b = hit.getBoundingClientRect(),
      x = lim(Math.round(e.clientX - b.left), 0, W),
      y = e.clientY - b.top,
      f = F.find(f => y < f.y[x] + 26) || F.at(-1),
      d = lim(Math.ceil((x / W) * f.days), 1, Math.max(1, f.end));
    const X = lim(Math.round(((d - 0.5) / f.days) * W), 0, W),
      v = f.day[d] || 0;
    dot.hidden = false;
    dot.style.left = X + 'px';
    dot.style.top = f.y[X] + 'px';
    dotOff(hit, dot);
    hit.dataset.tip = `${d} ${name(f)}: ${signed(v, 2)}\nMonth so far: ${signed(f.v[d])}\nFull month: ${signed(f.real)}\nClosed trades: ${signed(f.pl)}`;
  };
  hit.onmouseleave = () => {
    if (TAP !== 'tap') dot.hidden = true;
  };
}
// from the coldest loss to the warmest gain, as in thermal binoculars: the core of a zone glows, the calm stays dark
const HEAT = [
  [-1, 255, 205, 160],
  [-0.78, 240, 84, 72],
  [-0.48, 168, 30, 58],
  [-0.2, 66, 18, 34],
  [0, 17, 19, 25],
  [0.2, 12, 52, 42],
  [0.48, 22, 120, 82],
  [0.78, 70, 214, 140],
  [1, 222, 255, 214],
];
const heatOf = t => {
  const v = Math.max(-1, Math.min(1, t)),
    k = Math.max(
      1,
      HEAT.findIndex(h => h[0] >= v),
    ),
    [a, ...x] = HEAT[k - 1],
    [b, ...y] = HEAT[k],
    f = (v - a) / (b - a);
  return x.map((c, i) => c + (y[i] - c) * f);
};
// Live P/L since the restart, one surface a year: a line a month, from its first to its last trading day. Green where the trend gains, red where it loses,
// each with its own median: a place is as strong as its rank among those of its colour, the median in the middle. One huge day would wash out a scale from the lowest to the highest
function dayHeat(box, own, cycle) {
  const months = [];
  for (let m = cycle.slice(0, 7); m <= today().slice(0, 7); m = addMonths(m, 1)) months.push(m);
  let j = 0;
  // what is written on a closed day goes with the trading day before it, as in Months compared
  const days = months.flatMap(m => tradingDays(m).filter(d => d >= cycle && d <= today())),
    by = new Map(
      days.map((d, i) => {
        let v = null;
        while (j < own.length && (!days[i + 1] || own[j].date < days[i + 1])) v = (v || 0) + own[j++].real;
        return [d, Math.abs(v) < 0.005 ? null : v]; // a still day has no colour
      }),
    );
  const size = l => l.sort((x, y) => x - y),
    vals = [...by.values()].filter(v => v != null),
    up = size(vals.filter(v => v >= 0)),
    down = size(vals.filter(v => v < 0).map(v => -v)),
    mid = l => (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2,
    rank = (l, v) => (l.length < 2 ? 0.5 : (l.indexOf(v) + l.lastIndexOf(v)) / 2 / (l.length - 1)); // from 0, the smallest, to 1, the biggest
  if (!vals.length) return box.closest('.card').remove();
  // the trend, in euros: each day takes something of the days around it, in the order of time, across the ends of the months.
  // Smoothing the ranks instead would let ten small gains hide a heavy loss
  const SX = 1.5, // days
    SY = 0.5, // months
    trend = days.map((_, i) => {
      let s = 0,
        w = 0;
      for (let k = Math.max(0, i - 6); k <= Math.min(days.length - 1, i + 6); k++) {
        const g = Math.exp(-((k - i) ** 2) / (2 * SX * SX));
        s += g * (by.get(days[k]) || 0);
        w += g;
      }
      return s / w;
    }),
    tUp = size(trend.filter(v => v > 0)),
    tDown = size(trend.filter(v => v < 0).map(v => -v)),
    soft = new Map(days.map((d, i) => [d, trend[i] < 0 ? -rank(tDown, -trend[i]) : trend[i] ? rank(tUp, trend[i]) : 0]));
  const years = [...new Set(months.map(m => m.slice(0, 4)))],
    seg = $('#dh-y');
  let year = years.findLast(y => days.some(d => d.startsWith(y) && by.get(d) != null)), // the latest with a result
    lines = []; // the trading days of each month shown
  const paint = () => {
    const cv = box.querySelector('canvas'),
      W = Math.round(cv.clientWidth / 1.5),
      H = Math.round(cv.clientHeight / 1.5),
      rows = lines.length;
    if (!W || !H) return;
    cv.width = W;
    cv.height = H;
    // a line as wide as the surface; dark where there is no day yet
    const wide = lines.map(l =>
      Array.from({ length: W }, (_, x) => {
        const p = Math.max(0, Math.min(l.length - 1, ((x + 0.5) / W) * l.length - 0.5)),
          n = Math.floor(p),
          f = p - n,
          s = l[n],
          t = l[Math.min(n + 1, l.length - 1)],
          a = soft.has(s) ? 1 - f : 0,
          b = soft.has(t) ? f : 0;
        return a * (soft.get(s) || 0) + b * (soft.get(t) || 0);
      }),
    );
    const g = cv.getContext('2d'),
      img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      const q = ((y + 0.5) / H) * rows - 0.5,
        near = [];
      for (let m = Math.max(0, Math.floor(q) - 1); m <= Math.min(rows - 1, Math.floor(q) + 2); m++)
        near.push([wide[m], Math.exp(-((m - q) ** 2) / (2 * SY * SY))]);
      const all = near.reduce((s, n) => s + n[1], 0);
      for (let x = 0; x < W; x++) {
        let v = 0;
        for (const [l, k] of near) v += l[x] * k;
        const c = heatOf(v / all),
          o = (y * W + x) * 4;
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  };
  const show = () => {
    seg.innerHTML = years
      .map(y => `<button type="button" class="${y === year ? 'on' : ''}" aria-pressed="${y === year}">${y}</button>`)
      .join('');
    const own = months.filter(m => m.startsWith(year));
    lines = own.map(tradingDays);
    box.innerHTML = `<div class="dh-m">${own.map(m => `<small>${MON[+m.slice(5) - 1]}</small>`).join('')}</div><div class="dh-s"><canvas></canvas><i hidden></i></div>`;
    paint();
  };
  show();
  onWidth(box, paint);
  seg.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    year = b.textContent;
    show();
    rest();
  };
  box.setAttribute('aria-label', `Live P/L of ${vals.length} days since ${fdate(cycle)}: ${up.length} gains, ${down.length} losses`);
  const out = $('#dh-r'),
    rest = () => {
      box.querySelector('i').hidden = true;
      out.innerHTML = `Median ${[up.length && `<b class="pos">${signed(mid(up))}</b>`, down.length && `<b class="neg">${signed(-mid(down))}</b>`].filter(Boolean).join(' ')}`;
    };
  rest();
  box.onpointerdown = box.onpointermove = e => {
    const b = box.querySelector('canvas').getBoundingClientRect(),
      m = Math.floor(((e.clientY - b.top) / b.height) * lines.length),
      l = lines[m],
      n = l && Math.floor(((e.clientX - b.left) / b.width) * l.length),
      d = l?.[n];
    if (!by.has(d)) return;
    const v = by.get(d),
      dot = box.querySelector('i');
    dot.hidden = false;
    dot.style.left = `${((n + 0.5) / l.length) * 100}%`;
    dot.style.top = `${((m + 0.5) / lines.length) * 100}%`;
    out.innerHTML = `${fdate(d)} <b class="${v ? cls(v) : ''}">${v == null ? '€0' : signed(v, 2)}</b>`;
    readOff = rest;
  };
  box.onpointerleave = e => {
    if (e.pointerType === 'mouse') rest();
  };
}
async function journalPeriod(period) {
  const P = PERIODS[period];
  const page = current,
    [rows, ov] = await Promise.all([api(`journal/${period}?limit=2000`), api('overview')]);
  if (current !== page) return;
  const traded = rows.filter(r => r.sessions > 0 && r.to >= ov.cycle); // the figures above the chart count from the restart
  const recent = traded.slice(0, period === 'year' ? traded.length : 12);
  const avg = recent.length ? recent.reduce((a, r) => a + r.pl, 0) / recent.length : null;
  const winShare = recent.length ? recent.filter(r => r.pl > 0).length / recent.length : null;
  const ret = g => (period !== 'year' ? g.ret : g.startH + g.dep > 0 ? g.pl / (g.startH + g.dep) : null); // a year: over the equity at the start plus the deposits, or a year begun near zero shows thousands of %
  const best = traded.reduce((b, r) => (b == null || r.pl > b.pl ? r : b), null);
  const isWeek = period === 'week',
    wKeys = [today().slice(0, 4), '6M', '4W'];
  if (isWeek && !wKeys.includes(weekRange)) weekRange = '6M';
  let chartRows = (isWeek ? weekRows(rows, weekRange) : rows.filter(r => r.to >= ov.cycle)).reverse();
  const live = period === 'year' ? realDays(ov) : [];
  if (period === 'year') {
    // live P/L since the restart: its first year counts from that day
    const by = {};
    for (const x of live) {
      const y = (by[x.date.slice(0, 4)] ||= { pl: 0, closed: 0, trades: 0 });
      y.pl += x.real;
      y.closed += x.pl;
      y.trades += x.n;
    }
    chartRows = chartRows.filter(r => by[r.key.slice(0, 4)]).map(r => ({ ...r, ...by[r.key.slice(0, 4)] }));
  }
  const cloth = period === 'month' ? realMonths(ov) : [];
  clothBack = Math.max(0, Math.min(clothBack, cloth.length - 4));
  view.innerHTML =
    journalHead() +
    `${cloth.length ? `<div class="card cl-card"><div class="cl-h"><h2>Trades, month by month</h2>${cloth.length > 4 ? '<div><button class="icon" data-cl="1" aria-label="Earlier months">‹</button><button class="icon" data-cl="-1" aria-label="Later months">›</button></div>' : ''}</div><div id="cloth" class="cl-b"></div></div>` : ''}
    <div class="strip">
      <div title="${period === 'year' ? 'Years since the restart' : `Last ${recent.length} ${P.unit}s traded`}"><div class="label">Average</div><div class="value">${signed(avg)}</div><div class="foot">${pct(winShare, 0)} positive${period === 'year' ? '' : `, last ${recent.length} ${P.unit}s`}</div></div>
      <div><div class="label">Best</div><div class="value">${signed(best?.pl)}</div><div class="foot">${best ? `${P.name(best)}, since restart` : ''}</div></div>
    </div>
    <div class="card" style="margin-top:30px"><div class="card-head"><div><h2>${period === 'year' ? 'Live P/L' : 'P/L'} per ${P.unit}</h2><span class="muted tiny" id="jch-sub"></span></div>
      ${isWeek ? `<div class="seg sm" id="wrange">${wKeys.map(k => `<button class="${k === weekRange ? 'on' : ''}">${k}</button>`).join('')}</div>` : `<span class="muted tiny">Since restart</span>`}</div><div id="jch"></div></div>
    ${period === 'year' ? '<div class="card" style="margin-top:30px"><div class="card-head"><div><h2>Live P/L per day</h2><span class="muted tiny" id="dh-r"></span></div><div class="seg sm" id="dh-y"></div></div><div class="dh" id="dh" role="img" data-noswipe></div></div>' : ''}
    <div class="card flush" style="margin-top:30px"><h2>By ${P.unit}</h2><div class="table-wrap"><table class="j-tbl">
      <thead><tr><th>${P.title.replace(/ly$/, '').replace('Annual', 'Year')}</th><th class="r">Days</th><th class="r">Trades</th><th class="r">${period === 'year' ? 'Closed' : 'P/L'}</th><th class="r" title="${period === 'year' ? 'P/L over the equity at the start of the year plus its deposits' : 'P/L over the equity at the start'}">Return</th><th class="r">Days won</th><th class="r">Best day</th><th class="r">Worst day</th><th class="r">Deposits</th><th class="r">Withdrawals</th><th class="r">Equity</th><th class="r">Live equity</th></tr></thead>
      <tbody>${rows
        .map(
          g => `<tr><td><b>${esc(P.name(g))}</b>${P.range(g) ? ` <span class="muted tiny">${P.range(g)}</span>` : ''}</td>
        <td class="r">${g.sessions || ''}</td><td class="r">${g.trades || ''}</td><td class="r ${cls(g.pl)}">${g.pl ? signed(g.pl, 2) : '–'}</td><td class="r ${cls(ret(g))}">${ret(g) == null || !g.pl ? '–' : pct(ret(g))}</td>
        <td class="r">${share(g.wins, g.sessions)}</td><td class="r ${cls(g.best)}">${g.best == null ? '–' : signed(g.best, 2)}</td><td class="r ${cls(g.worst)}">${g.worst == null ? '–' : signed(g.worst, 2)}</td>
        <td class="r">${g.dep ? eur(g.dep) : ''}</td><td class="r">${g.wd ? eur(g.wd) : ''}</td><td class="r">${eur(g.H)}</td><td class="r">${eur(g.RT)}</td></tr>`,
        )
        .join('')}</tbody></table></div></div>`;
  const draw = () => {
    if (isWeek) {
      const tot = chartRows.reduce((a, r) => a + r.pl, 0);
      $('#jch-sub').innerHTML = chartRows.length
        ? `${chartRows.length} weeks · ${fdate(chartRows[0].from)} – ${fdate(chartRows.at(-1).to)} · <b class="${cls(tot)}">${signed(tot, 2)}</b>`
        : 'No week in this range';
    }
    barChart($('#jch'), {
      x: chartRows.map(P.time),
      values: chartRows.map(r => r.pl),
      title: (_, i) => P.name(chartRows[i]) + (P.range(chartRows[i]) ? ' · ' + P.range(chartRows[i]) : ''),
      extra: i =>
        (chartRows[i].closed == null ? '' : tipLine('', 'Closed', signed(chartRows[i].closed))) +
        tipLine('', 'Trades', chartRows[i].trades) +
        tipLine('', 'Equity', eur(chartRows[i].H)),
    });
  };
  if (cloth.length) {
    const nav = view.querySelectorAll('[data-cl]'),
      show = () => {
        clothChart($('#cloth'), cloth);
        nav.forEach(b => {
          b.disabled = +b.dataset.cl > 0 ? clothBack >= cloth.length - 4 : !clothBack;
        });
      };
    nav.forEach(
      b =>
        (b.onclick = () => {
          clothBack = Math.max(0, Math.min(cloth.length - 4, clothBack + +b.dataset.cl));
          show();
        }),
    );
    onWidth($('#cloth'), show);
  }
  draw();
  if (period === 'year') dayHeat($('#dh'), live, ov.cycle);
  routes[current].redraw = draw;
  if (isWeek)
    $('#wrange').onclick = e => {
      if (e.target.tagName !== 'BUTTON') return;
      weekRange = e.target.textContent;
      $('#wrange')
        .querySelectorAll('button')
        .forEach(b => b.classList.toggle('on', b === e.target));
      chartRows = weekRows(rows, weekRange).reverse();
      draw();
    };
}
routes.journalWeek = () => journalPeriod('week');
routes.journalMonth = () => journalPeriod('month');
routes.journalYear = () => journalPeriod('year');

// ──────────────────────────────────────────────────────────────────────────
// 14. Budget
// ──────────────────────────────────────────────────────────────────────────
let budgetView = 'month',
  budgetMonthSel = null,
  budgetYearSel = null,
  budgetFilter = { cat: '', q: '' },
  budgetOpen = {},
  budgetChart = localStorage.getItem('bdChart') === 'cal' ? 'cal' : 'curve';
const WDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayName = d => {
  const t = new Date(d + 'T12:00:00');
  return `${WDAYS[t.getDay()]} ${t.getDate()} ${MONTHS[t.getMonth()]}`;
};
const options = (list, sel, name = x => x) =>
  [...list, ...(sel && !list.includes(sel) ? [sel] : [])]
    .map(v => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(name(v))}</option>`)
    .join('');
// fields shared by "add" and "edit"; the amount typed is always the full amount paid
const entryFields = (meta, e) => `
  <label class="field">Amount (€)<input name="amount" inputmode="decimal" required autocomplete="off" value="${e.paid ?? ''}"></label>
  <label class="field">Type<select name="kind"><option value="exp">Out</option><option value="inc"${e.inc ? ' selected' : ''}>In</option></select></label>
  <label class="field">Category<select name="category">${catOptions(meta.groups, e.category)}</select></label>
  <label class="field">Account<select name="account">${options(meta.accounts, e.account)}</select></label>
  <label class="field">Date<input type="date" name="date" value="${e.date}" required></label>
  <label class="field">Label<input name="label" autocomplete="off" placeholder="optional" value="${esc(e.label || '')}"></label>`;
const readEntryForm = f => {
  const b = formData(f),
    a = Math.abs(Number(clean(b.amount)));
  return { date: b.date, account: b.account, category: b.category, label: b.label.trim(), amount: b.kind === 'inc' ? -a : a };
};

// ---- Budget: what came in, where it went (by family), against the targets (shares of each month's income)
const FAM = {
  carry: ['Last month’s deficit', '--neg-fill'],
  Fixed: ['Fixed', '--s1'],
  Everyday: ['Everyday', '--s3'],
  Lifestyle: ['Lifestyle', '--s2'],
  Savings: ['Personal saving', '--sv'],
  Trading: ['Trading deposits', '--tr'],
  left: ['Left', '--pos-fill'],
  over: ['Excess', '--neg-fill'],
};
const FAM_GROUPS = { Fixed: ['Fixed'], Everyday: ['Everyday', 'Adjustment'], Lifestyle: ['Leisure', 'Occasional'] };
const TARGET_FAMS = [
  ['Fixed', ['Fixed'], 'Rent, bills, subscriptions, loans'],
  ['Everyday', ['Everyday'], 'Groceries, transport, health'],
  ['Lifestyle', ['Lifestyle'], 'Eating out, going out, shopping, travel, family, taxes'],
  ['Saving', ['Savings', 'Trading'], 'Personal saving and trading deposits'],
];
const famName = n => (n === 'Saving' && !PHONE.matches ? 'Saving and investments' : n);
const famVal = (m, keys) => keys.reduce((t, k) => t + m.families[k], 0);
// spending above its target is bad; saving below its target is bad
const gapOf = (name, v, target) => {
  const d = v - target,
    sv = name === 'Saving',
    bad = sv ? d < -0.5 : d > 0.5;
  return { d, bad, txt: sv ? (d >= 0 ? `${eur(d)} ahead` : `${eur(-d)} short`) : d > 0 ? `${eur(d)} over` : `${eur(-d)} under` };
};
// the year and its months: a dot says if the month ended with money left (green) or an excess (red)
const budgetNav = (
  fl,
  sel,
) => `<div class="card bx-navc"><div class="row bx-yr"><button class="ghost small" data-y="-1" aria-label="Previous year" ${fl.years.includes(fl.year - 1) ? '' : 'disabled'}>‹</button><h2>${fl.year}</h2><button class="ghost small" data-y="1" aria-label="Next year" ${fl.years.includes(fl.year + 1) ? '' : 'disabled'}>›</button></div>
  <div class="bx-strip">${Array.from({ length: 12 }, (_, n) => {
    const m = `${fl.year}-${String(n + 1).padStart(2, '0')}`,
      f = fl.months.find(x => x.month === m);
    return f
      ? `<button class="bx-m ${f.left >= 0 ? 'up' : 'dn'}${m === sel ? ' sel' : ''}" data-m="${m}" aria-pressed="${m === sel}" title="${fmonth(m)}: ${f.left >= 0 ? `${eur(f.left)} left` : `${eur(-f.left)} over`}"><span>${MONTHS[n]}</span><i></i></button>`
      : `<button class="bx-m none" disabled><span>${MONTHS[n]}</span><i></i></button>`;
  }).join('')}</div></div>`;
// Budget › Year: one sphere per month. Outer ring = share of the income spent (one turn = all of it, then a second turn), rays = the days, the first at the top.
const spentShare = f => (f.income > 0 ? f.expenses / f.income : f.expenses > 0 ? 9 : 0);
const budgetSpheres =
  fl => `<div class="card bx-navc orb-card"><div class="row bx-yr"><button class="ghost small" data-y="-1" aria-label="Previous year" ${fl.years.includes(fl.year - 1) ? '' : 'disabled'}>‹</button><h2>${fl.year}</h2><button class="ghost small" data-y="1" aria-label="Next year" ${fl.years.includes(fl.year + 1) ? '' : 'disabled'}>›</button></div>
  <div class="orb-g">${MONTHS.map((t, n) => {
    const m = `${fl.year}-${String(n + 1).padStart(2, '0')}`,
      f = fl.months.find(x => x.month === m),
      r = f && spentShare(f),
      say = f && `${fmonth(m)}: ${eur(f.expenses)} spent, income ${eur(f.income)}`;
    return f
      ? `<button class="orb${r > 1 ? ' over' : ''}" data-m="${m}" title="${say}" aria-label="${say}"><i><canvas></canvas><b>${f.income > 0 ? pct(r, 0) : '–'}</b></i><span>${t}</span></button>`
      : `<button class="orb" disabled><i><canvas></canvas></i><span>${t}</span></button>`;
  }).join('')}</div></div>`;
function drawSpheres(el, fl) {
  const max = Math.max(1, ...fl.months.flatMap(f => f.daily || []));
  el.querySelectorAll('.orb').forEach((b, n) => {
    const cv = b.querySelector('canvas'),
      w = cv.clientWidth,
      D = Math.min(3, Math.max(2, devicePixelRatio || 1)),
      f = fl.months.find(x => x.month === b.dataset.m);
    if (!w) return;
    cv.width = cv.height = Math.round(w * D);
    const g = cv.getContext('2d'),
      R = 45.8,
      r = f ? spentShare(f) : 0,
      days = f?.daily || [],
      c1 = !f ? [187, 150, 62] : r > 1 ? [240, 128, 84] : [200, 168, 91],
      c2 = !f ? [133, 107, 44] : r > 1 ? [176, 58, 34] : [171, 137, 57],
      rgb = (c, a) => `rgba(${c.join()},${a})`; // drawn on 119 units, centre at 0
    g.scale(cv.width / 119, cv.width / 119);
    g.translate(59.5, 59.5);
    g.globalCompositeOperation = 'lighter';
    let sd = n * 97 + 13;
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647,
      arc = (rad, a, z) => {
        g.beginPath();
        g.arc(0, 0, rad, a, z);
        g.stroke();
      },
      T = 2 * Math.PI,
      up = -Math.PI / 2;
    g.strokeStyle = 'rgba(187,150,62,.3)';
    g.lineWidth = 0.8;
    arc(R, 0, T);
    if (!f) return;
    days.forEach((v, i) => {
      const k = Math.pow(Math.max(0, v) / max, 0.42),
        L = R * (0.6 + 0.24 * k);
      g.save();
      g.rotate(up + ((i + 0.5) / days.length) * T);
      const line = (x0, x1, y, col, wd, dash) => {
        g.strokeStyle = col;
        g.lineWidth = wd;
        g.setLineDash(dash);
        g.beginPath();
        g.moveTo(x0, y);
        g.lineTo(x1, y);
        g.stroke();
      };
      line(R * 0.57, R * 0.86, 0, rgb(c2, 0.28), 0.6, []);
      if (v >= 1) {
        for (const y of [-0.9, 0, 0.9]) line(R * 0.57, L, y, rgb(y ? c2 : c1, y ? 0.6 : 0.95), y ? 0.7 : 1.1, y ? [1.2, 1.4] : [2.6, 0.9]);
        g.setLineDash([]);
        if (v > max * 0.02) {
          const o = 1 + 1.5 * k;
          g.strokeStyle = rgb(c1, 0.9);
          g.lineWidth = 0.7;
          g.beginPath();
          g.ellipse(L + o, 0, o * 0.7, o, 0, 0, T);
          g.stroke();
        }
      }
      g.restore();
    });
    for (let t = 0; t < Math.min(3, Math.ceil(r - 0.001)); t++) {
      const part = Math.min(1, r - t),
        rad = R + t * 4.6,
        end = up + part * T;
      for (let s = 0; s < 3; s++) {
        g.strokeStyle = rgb(t ? [255, 190, 120] : c1, s === 1 ? 1 : 0.75);
        g.shadowColor = rgb(c1, 0.9);
        g.shadowBlur = t || s === 1 ? (2.7 * cv.width) / 119 : 0;
        g.lineWidth = 0.95;
        g.setLineDash([5 + s * 2, 0.8, 2.2, 0.7]);
        arc(rad + (s - 1) * 1.35, up, end - 0.001);
      }
      g.setLineDash([]);
      g.shadowBlur = 0;
      if (part < 1) {
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(Math.cos(end) * rad, Math.sin(end) * rad, 1.7, 0, T);
        g.fill();
      }
    }
  });
}
// one long bar: last month's deficit, each family, then what is left (or the excess, past the income mark)
// ---- the month in two lines on one scale: what came in, what went out; the gap is what is left (or the excess)
const IN_SRC = [
  ['salary', 'Work income', '--pos-fill'],
  ['vouchers', 'Meal vouchers', '--mv'],
  ['tradingIncome', 'Trading profit', '--s1'],
  ['borrowed', 'Borrowed', '--warn'],
  ['savingsBack', 'Taken from savings', '--sv'],
  ['tradingBack', 'Capital from trading', '--tr'],
];
function ioBars(f) {
  const ins = IN_SRC.map(([k, n, c]) => [k, n, Math.max(0, f[k] || 0), c]).filter(x => x[2] > 0.5);
  if (f.carry > 0.5) ins.push(['kept', 'Left from last month', f.carry, '--pos-fill']);
  const outs = [
    ...(f.carry < -0.5 ? [['carry', 'Last month’s deficit', -f.carry, FAM.carry[1], 'Deficit']] : []),
    ...['Fixed', 'Everyday', 'Lifestyle', 'Savings', 'Trading']
      .filter(k => f.families[k] > 0.5)
      .map(k => [k, FAM[k][0], f.families[k], FAM[k][1]]),
  ];
  const tIn = ins.reduce((s, x) => s + x[2], 0),
    tOut = outs.reduce((s, x) => s + x[2], 0),
    base = Math.max(1, tIn);
  if (f.left > 0.5) outs.push(['left', 'Left', f.left, '--pos-fill']);
  else if (f.left < -0.5) ins.push(['over', 'Excess: money missing', -f.left, '--neg-fill']);
  const piece = ([k, n, v, c, short = n]) =>
    `<i class="${k}" style="flex:${v.toFixed(2)} 1 0;--c:var(${c})" data-tip="${esc(n)}: ${eur(v)}" aria-label="${esc(n)} ${eur(v)}"><span><b>${esc(short)}</b> ${pct(v / base, 0)}</span></i>`;
  return `<div class="bx-io">
    <div class="bx-row"><span class="bx-rl">In</span><div class="bx-bar">${ins.map(piece).join('')}</div></div>
    <div class="bx-row"><span class="bx-rl">Out</span><div class="bx-bar">${outs.map(piece).join('')}</div></div>
    </div>`;
}
// one tooltip for every piece: mouse over, or tap on a phone
if (!window.bxTip) {
  window.bxTip = true;
  const tip = document.createElement('div');
  tip.className = 'bx-tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  const show = (el, x, y) => {
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)) + 'px';
    tip.style.top = Math.max(6, y - tip.offsetHeight - 12) + 'px';
  };
  document.addEventListener('mousemove', e => {
    const el = e.target.closest?.('[data-tip]');
    if (el) show(el, e.clientX, e.clientY);
    else tip.hidden = true;
  });
  document.addEventListener('click', e => {
    const el = e.target.closest?.('[data-tip]');
    if (!el) {
      tip.hidden = true;
      return;
    }
    show(el, e.clientX, e.clientY);
    clearTimeout(tip.t);
    tip.t = setTimeout(() => (tip.hidden = true), 2500);
  });
  addEventListener('scroll', () => (tip.hidden = true), { passive: true, capture: true });
}

// ---- the traveller: what the year's trips cost, month after month
function travelCard(year, ms, inc) {
  const v = Array.from({ length: 12 }, (_, i) => ms.find(m => +m.month.slice(5) === i + 1)?.cats.Trip || 0),
    tot = v.reduce((a, x) => a + x, 0),
    max = Math.max(...v);
  if (tot < 1) return '';
  const ph = PHONE.matches,
    W = ph ? 351 : 720,
    H = ph ? 122 : 230,
    k = ph ? 1 : 1.7,
    pt = v.map((_, i) => [22 * k + (i * (W - 44 * k)) / 11, H * 0.5 + Math.sin(i * 0.95 + 0.4) * H * 0.14]);
  // amounts of the biggest months, never two side by side
  const top = v
    .map((x, i) => [x, i])
    .sort((a, b) => b[0] - a[0])
    .reduce((l, [x, i]) => (x >= 1 && l.length < 3 && l.every(j => Math.abs(j - i) > 1) ? [...l, i] : l), []);
  const road = pt
    .map(([x, y], i) => {
      if (!i) return `M${x} ${y}`;
      const [a, b] = pt[i - 1],
        m = (a + x) / 2;
      return `C${m} ${b} ${m} ${y} ${x} ${y}`;
    })
    .join('');
  return `<section class="card tv"><figure class="land deep" aria-hidden="true"></figure><div class="tv-a"><canvas width="600" height="1120" role="img" aria-label="A traveller with a bag and a rolled map"></canvas><div class="tv-t"><span>Travel in ${year}</span><b>${eur(tot)}</b>${inc > 0 ? `<span>${pct(tot / inc, 0)} of the year’s income</span>` : ''}<hr><b>${eur(tot / ms.length)}</b><span>a month to set aside for the next journey</span></div></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Travel month by month"><path d="${road}"/>${pt
      .map(([x, y], i) => {
        const on = v[i] >= 1,
          r = k * (on ? 4 + Math.sqrt(v[i] / max) * 10 : 2.6);
        return `<circle class="${on ? 'on' : ''}" cx="${x}" cy="${y}" r="${r}"/>${top.includes(i) ? `<text class="v" x="${Math.max(24 * k, Math.min(W - 24 * k, x))}" y="${y - r - 7}">${eur(v[i])}</text>` : ''}<text class="${on ? 'on' : ''}" x="${x}" y="${H - 10}">${ph ? MONTHS[i][0] : MONTHS[i]}</text><rect x="${x - W / 24}" width="${W / 12}" height="${H}" data-tip="${MONTHS[i]} ${year}: ${on ? eur(v[i]) : v[i] <= -1 ? `${eur(-v[i])} refunded` : 'no trip'}"/>`;
      })
      .join('')}</svg></section>`;
}
// the traveller, drawn on a 600 x 1120 canvas (300 x 560 units)
function walker(cv) {
  const g = cv.getContext('2d'),
    K = cv.width / 300;
  g.scale(K, K);
  let sd = 7,
    p;
  const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647,
    rr = (a, b) => a + R() * (b - a);
  const P = (d, f) => {
    const p = new Path2D(d);
    if (f) {
      g.fillStyle = f;
      g.fill(p);
    }
    return p;
  };
  const L = (x1, y1, x2, y2, c) => {
    const q = g.createLinearGradient(x1, y1, x2, y2);
    c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k));
    return q;
  };
  // cloth: short woven strokes, lit from the left, inside a shape
  const cloth = (p, box, n, lit, a0 = 1.45, len = 5) => {
    g.save();
    g.clip(p);
    g.lineWidth = 0.8;
    const [x0, y0, x1, y1] = box;
    for (let i = 0; i < n; i++) {
      const x = rr(x0, x1),
        y = rr(y0, y1),
        u = (x - x0) / (x1 - x0),
        v = Math.max(0, Math.min(1, lit(u, (y - y0) / (y1 - y0)) + rr(-0.22, 0.22))),
        a = a0 + (R() > 0.5 ? 1.5 : 0) + rr(-0.3, 0.3),
        l = rr(2, len);
      g.strokeStyle = `rgba(${(40 + v * 135) | 0},${(82 + v * 135) | 0},${(120 + v * 118) | 0},.5)`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    g.restore();
  };
  const stitch = (d, c = 'rgba(240,234,218,.55)', w = 1) => {
    g.save();
    g.setLineDash([3, 3]);
    g.strokeStyle = c;
    g.lineWidth = w;
    g.stroke(new Path2D(d));
    g.restore();
  };
  // soft shadow: Safari has no canvas blur, so the shape is drawn far outside and only its shadow falls here
  const soft = (d, blur, c) => {
    g.shadowColor = c;
    g.shadowBlur = blur * 2 * K;
    g.shadowOffsetX = 2000 * K;
    g.translate(-2000, 0);
    P(d, '#000');
  };
  const shade = (p, d, blur, c) => {
    g.save();
    g.clip(p);
    soft(d, blur, c);
    g.restore();
  };
  g.lineCap = g.lineJoin = 'round';
  // ground shadow
  g.save();
  soft('M45 546a120 10 0 1 0 240 0a120 10 0 1 0 -240 0', 9, 'rgba(6,6,5,.75)');
  g.restore();
  // ---- backpack and bedroll
  p = P('M176 214C214 200 246 208 250 236L258 392C258 420 226 428 196 420L176 404Z', L(176, 0, 258, 0, ['#33302a', '#8a6e2e', '#2b2823']));
  cloth(p, [176, 205, 260, 425], 1500, (u, v) => 0.5 - Math.abs(u - 0.55) * 0.7 - v * 0.12);
  shade(p, 'M170 200H200V430H170Z', 8, 'rgba(12,11,10,.8)');
  p = P('M200 252L246 250L248 296L202 298Z', L(200, 250, 248, 298, ['#7a5a34', '#4e3820']));
  stitch('M203 255L243 253L245 293L205 295Z', 'rgba(255,226,170,.6)');
  p = P('M196 330C214 322 240 322 252 330L254 398C240 414 208 414 196 400Z', L(196, 0, 254, 0, ['#413c35', '#9d7e34', '#36322c']));
  cloth(p, [194, 322, 256, 412], 700, u => 0.62 - Math.abs(u - 0.5) * 0.8);
  stitch('M200 336V396M250 336V394');
  P('M194 326C212 318 242 318 254 327L254 350C238 358 210 358 195 350Z', L(0, 318, 0, 358, ['#94703f', '#5e4427']));
  stitch('M198 346C212 353 238 353 251 346', 'rgba(255,226,170,.6)');
  P('M221 346h8v22h-8z', '#6b4d2b');
  g.strokeStyle = '#f4d77a';
  g.lineWidth = 2;
  g.strokeRect(219, 357, 12, 9);
  p = P(
    'M168 172C190 152 236 150 250 170C264 192 256 222 232 226C206 230 180 222 170 204Z',
    L(170, 150, 250, 228, ['#b4903c', '#6e5825', '#272420']),
  );
  cloth(p, [166, 150, 262, 230], 1100, (u, v) => 0.72 - v * 0.6);
  g.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    g.strokeStyle = i % 2 ? '#26231f' : '#cfb270';
    g.beginPath();
    g.ellipse(228, 189, 31 - i * 6, 34 - i * 6.6, 0.15, 0, 7);
    g.stroke();
  }
  P('M223 186a5 6 0 1 0 10 1a5 6 0 1 0 -10 -1', '#0f0e0d');
  // charms hanging from the bag
  for (const [x, y, l, k] of [
    [258, 250, 96, 1],
    [266, 262, 142, 1.15],
    [274, 256, 70, 0.85],
  ]) {
    g.strokeStyle = '#b08d57';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(250, 238);
    g.quadraticCurveTo(x + 4, y, x, y + l);
    g.stroke();
    const b = (yy, r, c) => {
      const q = g.createRadialGradient(x - r * 0.4, yy - r * 0.4, 0.5, x, yy, r);
      q.addColorStop(0, '#fff6da');
      q.addColorStop(0.4, c);
      q.addColorStop(1, '#4a3513');
      g.fillStyle = q;
      g.beginPath();
      g.arc(x, yy, r, 0, 7);
      g.fill();
    };
    b(y + l, 4 * k, '#d9caa3');
    b(y + l + 10 * k, 8 * k, '#f4d77a');
    b(y + l + 21 * k, 4 * k, '#d79a45');
  }
  // ---- legs and boots
  P('M110 470L128 470L126 520L112 520Z', '#211f1b');
  P('M146 470L164 470L163 522L149 522Z', '#272420');
  for (const [x, y, s] of [
    [92, 0, 1],
    [128, 3, 1.08],
  ]) {
    g.save();
    g.translate(x, 502 + y);
    g.scale(s, s);
    p = P(
      'M18 -6C28 -10 38 -8 41 -4L43 24C46 34 44 40 42 41L-8 41C-16 36 -14 20 0 17C10 15 17 10 18 -6Z',
      L(-10, 0, 45, 40, ['#b98a50', '#7c5a32', '#3c2a17']),
    );
    g.strokeStyle = '#2a1c0e';
    g.lineWidth = 1;
    g.stroke(p);
    P('M-13 37H45C47 43 45 45 43 45H-10C-14 45 -15 41 -13 37Z', '#2c1e10');
    g.strokeStyle = 'rgba(255,226,170,.75)';
    g.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(13 + i * 2.2 - 3, 14 - i * 5.4);
      g.lineTo(24 + i, 11 - i * 5.4);
      g.stroke();
    }
    stitch('M2 21C10 22 14 28 13 36', 'rgba(255,226,170,.55)');
    g.restore();
  }
  // ---- far arm, coat
  p = P('M92 196C78 226 66 280 58 336L84 344L104 260Z', L(58, 0, 104, 0, ['#7d642a', '#2f2c26']));
  cloth(p, [56, 196, 106, 346], 800, u => 0.42 - u * 0.3);
  p = P(
    'M96 176C118 160 158 160 176 182C188 220 194 300 204 380L214 484C176 498 112 498 70 486C74 420 80 330 86 260Z',
    L(70, 0, 214, 0, ['#997b33', '#846a2c', '#3d3932', '#282621']),
  );
  cloth(p, [68, 162, 216, 498], 7500, (u, v) => 0.74 - Math.abs(u - 0.3) * 0.8 - v * 0.1);
  shade(p, 'M196 180L222 180V500H190Z', 12, 'rgba(11,10,9,.75)');
  shade(p, 'M66 470H220V505H66Z', 9, 'rgba(11,10,9,.6)');
  shade(p, 'M121 230L126 230L129 498L113 498Z', 2.5, 'rgba(11,10,9,.75)');
  g.strokeStyle = 'rgba(232,222,198,.35)';
  g.lineWidth = 1.2;
  g.stroke(new Path2D('M119 226L111 492'));
  stitch('M72 478C112 490 176 490 212 476');
  for (const y of [268, 322, 376]) {
    P(`M139 ${y}a8 8 0 1 0 .1 0`, '#3f2b14');
    P(`M139 ${y + 1}a6.6 6.6 0 1 0 .1 0`, L(132, y, 146, y + 14, ['#e0b56d', '#7d5a2c']));
    g.fillStyle = '#23170a';
    for (const [a, b] of [
      [-2, 5],
      [2, 5],
      [-2, 9],
      [2, 9],
    ]) {
      g.beginPath();
      g.arc(139 + a, y + 1 + b - 0.5, 1, 0, 7);
      g.fill();
    }
  }
  // strap and purse
  g.strokeStyle = '#3a2814';
  g.lineWidth = 10;
  g.stroke(new Path2D('M108 206C132 236 160 268 184 306'));
  g.strokeStyle = '#94703f';
  g.lineWidth = 7.5;
  g.stroke(new Path2D('M108 206C132 236 160 268 184 306'));
  stitch('M108 206C132 236 160 268 184 306', 'rgba(255,226,170,.6)');
  g.strokeStyle = '#b08d57';
  g.lineWidth = 1.6;
  g.stroke(new Path2D('M108 206C98 236 94 262 92 288'));
  p = P('M92 286C108 286 114 304 112 318C110 334 78 334 75 316C73 300 80 286 92 286Z', L(74, 286, 112, 334, ['#c79a5b', '#6e4f2a']));
  stitch('M77 306C88 312 102 312 111 306', 'rgba(255,240,205,.75)');
  // rolled map under the far arm
  p = P('M34 318L76 316L72 474C60 480 38 480 28 474Z', L(28, 0, 76, 0, ['#d9bd84', '#ffe9b8', '#d8b878', '#8a6a3a']));
  g.save();
  g.clip(p);
  g.strokeStyle = 'rgba(90,58,20,.6)';
  g.lineWidth = 0.9;
  for (let i = 0; i < 7; i++) {
    let x = rr(30, 60),
      y = 326 + i * 21;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 9; k++) g.lineTo((x += rr(-3, 7)), (y += rr(-5, 6)));
    g.stroke();
  }
  g.setLineDash([3, 3]);
  g.strokeStyle = '#c23b34';
  g.lineWidth = 1.6;
  g.stroke(new Path2D('M40 460C70 430 30 410 56 384C74 364 40 352 58 334'));
  g.restore();
  P('M55 318a21 4 0 1 0 .1 0', '#8a6a3a');
  g.fillStyle = '#ffe9b8';
  g.beginPath();
  g.ellipse(55, 317, 20.5, 4.4, -0.04, 0, 7);
  g.fill();
  g.strokeStyle = '#8a6a3a';
  g.lineWidth = 1;
  for (const k of [15, 9, 4]) {
    g.beginPath();
    g.ellipse(55, 317, k, k / 4.6, -0.04, 0, 7);
    g.stroke();
  }
  P('M46 384C38 384 28 386 27 391C27 397 36 397 46 396C48 392 48 388 46 384Z', '#a8703f');
  g.strokeStyle = '#5b3717';
  g.lineWidth = 1;
  g.stroke(new Path2D('M28 389H44M28 393H44'));
  // near arm
  p = P(
    'M158 186C184 180 194 214 196 252C200 300 202 330 200 362L164 366C158 320 152 260 150 220Z',
    L(150, 0, 202, 0, ['#846a2c', '#b28e3b', '#3a362f']),
  );
  cloth(p, [148, 184, 204, 368], 2300, u => 0.78 - Math.abs(u - 0.42) * 1.05);
  shade(p, 'M190 190H210V370H194Z', 6, 'rgba(11,10,9,.6)');
  g.strokeStyle = 'rgba(15,14,13,.8)';
  g.lineWidth = 1.6;
  g.stroke(new Path2D('M150 222C152 262 158 320 164 366'));
  stitch('M166 350L199 346');
  P('M172 364L194 362C197 380 193 396 186 398C176 398 171 382 172 364Z', L(172, 362, 194, 398, ['#c98a55', '#7a4a26']));
  g.strokeStyle = '#5b3717';
  g.stroke(new Path2D('M180 376L181 396M187 375L188 396'));
  // ---- collar behind the head
  p = P(
    'M92 150C84 172 88 190 104 200C128 212 160 206 178 190C186 176 182 150 174 142C150 160 118 166 92 150Z',
    L(88, 140, 182, 206, ['#c29e49', '#846a2c', '#2f2c26']),
  );
  cloth(p, [86, 140, 186, 208], 1500, (u, v) => 0.82 - u * 0.5 - v * 0.1);
  g.strokeStyle = 'rgba(236,228,208,.4)';
  g.lineWidth = 1.6;
  g.stroke(new Path2D('M92 150C118 166 150 160 174 142'));
  // ---- head, tilted
  g.save();
  g.translate(134, 108);
  g.rotate(-0.13);
  const strand = (x, y, a, l, w, c, curl) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    const b = a + curl,
      x1 = x + Math.cos(a) * l * 0.55,
      y1 = y + Math.sin(a) * l * 0.55;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(
      x1,
      y1,
      x1 + Math.cos(b) * l * 0.35,
      y1 + Math.sin(b) * l * 0.35,
      x1 + Math.cos(b + curl) * l * 0.5,
      y1 + Math.sin(b + curl) * l * 0.5,
    );
    g.stroke();
  };
  const tint = v => `rgba(${(120 + v * 125) | 0},${(155 + v * 95) | 0},${(180 + v * 72) | 0},${0.45 + v * 0.45})`;
  for (let i = 0; i < 620; i++) {
    const a = rr(Math.PI * 0.93, Math.PI * 2.07),
      k = i / 620;
    strand(
      Math.cos(a) * rr(16, 34),
      -10 + Math.sin(a) * rr(16, 32),
      a + rr(-0.35, 0.35),
      rr(28, 72) * (1 - k * 0.25),
      rr(0.5, 1.3),
      tint(k * 0.7 + R() * 0.3),
      rr(-0.8, 0.8),
    );
  }
  for (const s of [-1, 1]) {
    P(
      `M${s * 34} -2C${s * 50} -10 ${s * 52} 14 ${s * 40} 20C${s * 34} 22 ${s * 32} 14 ${s * 32} 8Z`,
      L(-50, 0, 50, 0, ['#d99a68', '#a86a3e']),
    );
    g.strokeStyle = '#6b3d1f';
    g.lineWidth = 1.2;
    g.stroke(new Path2D(`M${s * 38} 3C${s * 45} 0 ${s * 45} 10 ${s * 39} 14`));
  }
  p = P('M-34 -8C-34 -36 34 -36 35 -8C37 14 30 34 0 36C-30 34 -37 14 -34 -8Z', L(-34, -30, 36, 34, ['#eab586', '#cf8f5e', '#8a5430']));
  g.strokeStyle = 'rgba(90,48,22,.55)';
  g.lineWidth = 1;
  for (const d of [
    'M-22 -23C-8 -28 8 -28 22 -22',
    'M-19 -18C-7 -22 7 -22 19 -17',
    'M-31 8L-25 10M-31 13L-25 13M-30 18L-25 16',
    'M31 8L25 10M31 13L25 13M30 18L25 16',
  ])
    g.stroke(new Path2D(d));
  for (const s of [-1, 1]) {
    const x = s * 17;
    g.fillStyle = 'rgba(80,38,16,.45)';
    g.beginPath();
    g.ellipse(x, 1, 11, 9, 0, 0, 7);
    g.fill();
    g.fillStyle = '#fff6e4';
    g.beginPath();
    g.ellipse(x, 1, 8, 5.6, 0, 0, 7);
    g.fill();
    g.fillStyle = '#aa8839';
    g.beginPath();
    g.arc(x + 1.5, 1, 4.1, 0, 7);
    g.fill();
    g.fillStyle = '#0f0e0d';
    g.beginPath();
    g.arc(x + 1.5, 1, 2.1, 0, 7);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x + 3, -0.8, 1.1, 0, 7);
    g.fill();
    P(`M${x - 10} 0C${x - 6} -9 ${x + 6} -9 ${x + 10} 0C${x + 5} -4 ${x - 5} -4 ${x - 10} 0Z`, '#d09463');
    g.strokeStyle = 'rgba(80,38,16,.8)';
    g.lineWidth = 1.2;
    g.stroke(new Path2D(`M${x - 9} 0C${x - 5} -4 ${x + 5} -4 ${x + 9} 0M${x - 8} 8C${x - 3} 11 ${x + 3} 11 ${x + 8} 7`));
    for (let i = 0; i < 34; i++)
      strand(
        x + rr(-10, 10),
        -10 + rr(-2, 2),
        s > 0 ? rr(-0.7, 0.3) : Math.PI - rr(-0.7, 0.3),
        rr(6, 13),
        1,
        tint(rr(0.5, 1)),
        rr(-0.4, 0.4),
      );
  }
  // beard then nose
  for (let i = 0; i < 620; i++) {
    const k = i / 620,
      x = rr(-27, 27),
      a = Math.PI / 2 - x * 0.008 + rr(-0.13, 0.13);
    strand(
      x,
      24 + Math.abs(x) * -0.28 + rr(-3, 5),
      a,
      rr(28, 84) * (1 - Math.abs(x) / 60),
      rr(0.6, 1.4),
      tint(k * 0.65 + R() * 0.35),
      rr(-0.22, 0.22),
    );
  }
  g.strokeStyle = '#5b2c17';
  g.lineWidth = 2;
  g.stroke(new Path2D('M-9 35C-3 38 5 38 11 33'));
  for (let i = 0; i < 150; i++) {
    const s = R() > 0.5 ? 1 : -1;
    strand(s * rr(0, 6), 25 + rr(-2, 3), s > 0 ? rr(0.1, 0.6) : Math.PI - rr(0.1, 0.6), rr(14, 30), 1.1, tint(rr(0.5, 1)), s * 0.35);
  }
  g.save();
  g.shadowColor = 'rgba(50,20,4,.7)';
  g.shadowBlur = 3.5 * K;
  g.shadowOffsetY = 1.5 * K;
  const q = g.createRadialGradient(-5, 8, 1, 0, 14, 22);
  q.addColorStop(0, '#ffdcb8');
  q.addColorStop(0.45, '#e09c6c');
  q.addColorStop(1, '#a05c34');
  P('M-5 -12C-3 -15 4 -15 6 -12C8 0 18 6 17 17C15 31 -15 31 -16 17C-17 6 -7 0 -5 -12Z', q);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.4)';
  g.beginPath();
  g.ellipse(-5, 11, 3.4, 5, 0.4, 0, 7);
  g.fill();
  g.restore();
  // the blue of the night over the whole figure, stronger at the feet
  const nt = g.createLinearGradient(0, 0, 0, 560);
  nt.addColorStop(0, 'rgba(118,94,39,.2)');
  nt.addColorStop(1, 'rgba(32,30,26,.5)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = nt;
  g.fillRect(0, 0, 300, 560);
  g.globalCompositeOperation = 'source-over';
}

// ---- Year view: the year to date against the targets, then month by month
async function budgetYearPage() {
  budgetMonthSel = budgetMonthSel || budgetNow();
  const year = budgetYearSel || +(budgetMonthSel === budgetNow() ? today() : budgetMonthSel).slice(0, 4),
    fl = await api('budget/flow/' + year);
  if (current !== 'budget' || budgetView !== 'year') return;
  const T = fl.targets,
    ms = fl.months,
    inc = ms.reduce((t, m) => t + m.income, 0),
    last = ms.at(-1)?.month;
  const span = ms.length
    ? `${MONTHS[+ms[0].month.slice(5) - 1]}${ms.length > 1 ? ` to ${MONTHS[+last.slice(5) - 1]}` : ''} ${year}${year === +fl.now.slice(0, 4) ? ', to date' : ''}`
    : '';
  const rows = TARGET_FAMS.map(([name, keys, hint]) => {
    const v = ms.reduce((t, m) => t + famVal(m, keys), 0),
      tgt = ms.reduce((t, m) => t + m.income * T[name], 0);
    return { name, keys, hint, v, tgt, g: gapOf(name, v, tgt) };
  });
  const top = Math.max(1, ...rows.map(r => Math.max(r.v, r.tgt))),
    gap = v => (PHONE.matches ? signed(v).replace('€', '') : signed(v)); // seven columns on a phone
  view.innerHTML = `
    <h1 class="sr">Budget, year</h1>
    ${budgetSpheres(fl)}
    ${
      !ms.length
        ? '<div class="card bx-macro"><div class="empty">No transactions</div></div>'
        : `<div class="card bx-macro"><div class="card-head" title="White mark: target, a share of each month’s income (50/30/20: needs 35 + 15, wants 30, saving 20). Saving = personal saving + trading deposits, less what was taken back."><h2>The year in full</h2><span class="muted tiny">${span} · income ${eur(inc)}</span></div>
      ${rows
        .map(
          r => `<div class="bx-mr" style="--c:var(${FAM[r.keys[0]][1]})"><span class="bx-fn"><i></i>${famName(r.name)} · ${pct(T[r.name], 0)}<small class="muted">${r.hint}</small></span>
        <span class="bx-cum" title="${eur(r.v)} for a target of ${eur(r.tgt)}"><i class="${r.g.bad ? 'bad' : ''}" style="width:${((Math.max(0, r.v) / top) * 100).toFixed(1)}%;--at:${(r.v > r.tgt ? (r.tgt / r.v) * 100 : 100).toFixed(1)}%"></i><u style="left:${((r.tgt / top) * 100).toFixed(1)}%"></u></span>
        <b>${eur(r.v)}</b><span class="bx-gap ${r.g.bad ? 'bad' : 'ok'}">${r.g.txt}</span></div>`,
        )
        .join('')}
</div>
    ${travelCard(year, ms, inc)}
    <div class="card flush bx-mt" data-fd="mbm"><div class="card-head"><h2>Month by month</h2><span class="muted tiny">Over or under each target${PHONE.matches ? ', in €' : ''} · ${TAP} a month</span></div>
      <div class="scroll-box"><table class="bx-tbl"><thead><tr><th>Month</th><th class="r">Income</th>${TARGET_FAMS.map(([n]) => `<th class="r">${n === 'Saving' && PHONE.matches ? 'Saving' : famName(n)}</th>`).join('')}<th class="r">Left</th></tr></thead>
      <tbody>${ms
        .map(
          m =>
            `<tr data-go="${m.month}" tabindex="0"><td>${MONTHS[+m.month.slice(5) - 1]}</td><td class="r">${eur(m.income)}</td>${TARGET_FAMS.map(
              ([n, keys]) => {
                const v = famVal(m, keys),
                  g = gapOf(n, v, m.income * T[n]);
                return `<td class="r ${g.bad ? 'lime' : ''}" title="${n}: ${eur(v)} for a target of ${eur(m.income * T[n])}">${Math.abs(g.d) < 0.5 ? '=' : gap(g.d)}</td>`;
              },
            ).join(
              '',
            )}<td class="r ${m.left < 0 ? 'neg' : 'pos'}" title="${m.carry < -0.5 ? `After last month’s deficit of ${eur(-m.carry)}` : ''}">${gap(m.left)}</td></tr>`,
        )
        .join('')}</tbody></table></div></div>`
    }`;
  const tv = view.querySelector('.tv canvas');
  if (tv) {
    walker(tv);
    landBg();
  }
  view.querySelectorAll('[data-y]').forEach(
    b =>
      (b.onclick = () => {
        budgetYearSel = year + +b.dataset.y;
        render();
      }),
  );
  const go = m => {
    budgetMonthSel = m;
    budgetYearSel = null;
    budgetFilter = { cat: '', q: '' };
    location.hash = '#/budget/month';
  };
  view.querySelectorAll('[data-m]').forEach(b => (b.onclick = () => go(b.dataset.m)));
  onWidth($('.orb-g'), () => drawSpheres(view, fl));
  view.querySelectorAll('tr[data-go]').forEach(r => {
    r.onclick = () => go(r.dataset.go);
    r.onkeydown = e => {
      if (e.key === 'Enter') go(r.dataset.go);
    };
  });
}

// Budget › Spending pace: the month's running total against the 3 previous months and the plan, then what was spent each day without the fixed costs
function paceChart(el, mo) {
  const W = el.clientWidth;
  if (!W) return;
  const ph = W < 480,
    H = ph ? 320 : 380,
    L = 38,
    D = mo.days,
    T = mo.day,
    y1 = Math.round(H * 0.56),
    y2 = H - 24,
    P = mo.pace,
    plan = mo.income > 0 ? mo.plan?.monthly || 0 : 0;
  const mx = Math.max(100, plan, ...P.flatMap(p => [p.spent || 0, p.avg || 0])) * 1.06,
    X = d => +(L + ((d - 0.5) / D) * (W - L)).toFixed(1),
    Y = v => +(y1 - (Math.max(0, v) / mx) * (y1 - 14)).toFixed(1);
  const step = [50, 100, 250, 500, 1000, 2000, 5000, 10000].find(k => mx / k <= 4) || 20000,
    line = k => supple(P.map((p, i) => [X(i + 1), p[k] == null ? null : Y(p[k])]).filter(p => p[1] != null));
  const fam = {};
  for (const c of mo.cats) fam[c.category] = Object.keys(FAM_GROUPS).find(k => FAM_GROUPS[k].includes(c.group));
  const day = Array.from({ length: D + 1 }, () => ({ Fixed: 0, Everyday: 0, Lifestyle: 0 }));
  for (const e of mo.entries) if (e.kind === 'expense') day[e.day][fam[e.category] || 'Lifestyle'] += e.amount;
  const up = d => Math.max(0, day[d].Everyday) + Math.max(0, day[d].Lifestyle),
    bm = Math.max(1, ...day.map((_, d) => up(d))),
    B = v => (Math.max(0, v) / bm) * (y2 - y1 - 44),
    bw = Math.max(3, ((W - L) / D) * 0.36);
  // the three biggest days, without two amounts side by side
  const top = [];
  for (const d of day
    .map((_, d) => d)
    .filter(d => up(d) >= 1)
    .sort((a, b) => up(b) - up(a)))
    if (top.length < 3 && top.every(t => Math.abs(t - d) >= (ph ? 4 : 2))) top.push(d);
  const spent = line('spent');
  let s = '';
  for (let v = 0; v <= mx; v += step)
    s += `<path class="gr" d="M${L} ${Y(v)}H${W}"/><text x="0" y="${Y(v) + 4}">${quiet ? '€' + DOTS : v >= 1000 ? '€' + v / 1000 + 'k' : '€' + v}</text>`;
  if (plan) s += `<path class="pl" d="M${L} ${Y(plan)}H${W}"/><text class="pl" x="${L + 4}" y="${Y(plan) - 6}">Plan ${eur(plan)}</text>`;
  s += `<path class="ar" d="${spent}V${Y(0)}H${X(1)}Z"/>${thread(line('avg'), true)}${thread(spent)}<text x="${L}" y="${y1 + 20}">Per day, without fixed costs</text>`;
  for (let d = 1; d <= D; d++) {
    const x = X(d),
      a = B(day[d].Everyday),
      b = B(day[d].Lifestyle),
      p = P[d - 1],
      date = sdate(p.date);
    s +=
      d > T
        ? `<circle class="fu" cx="${x}" cy="${y2}" r="1.2"/>`
        : `<rect class="ev" x="${x - bw / 2}" y="${y2 - a}" width="${bw}" height="${a}" rx="${bw / 3}"/><rect class="li" x="${x - bw / 2}" y="${y2 - a - b}" width="${bw}" height="${b}" rx="${bw / 3}"/>`;
    if (top.includes(d)) s += `<text class="v" x="${x}" y="${y2 - a - b - 6}">${eur(up(d))}</text>`;
    const l =
      d > T
        ? [date, p.avg == null ? '' : `Usual total by then ${eur(p.avg)}`]
        : [
            `${date}: ${eur(day[d].Fixed + day[d].Everyday + day[d].Lifestyle)}`,
            ...['Fixed', 'Everyday', 'Lifestyle'].filter(k => Math.abs(day[d][k]) >= 0.5).map(k => `${k} ${eur(day[d][k])}`),
            `Since the start ${eur(p.spent)}${p.avg == null ? '' : ` · usually ${eur(p.avg)}`}`,
          ];
    s += `<rect class="hit" x="${x - (W - L) / D / 2}" width="${(W - L) / D}" height="${H}" data-tip="${esc(l.filter(Boolean).join('\n'))}"/>`;
  }
  for (const d of [1, 8, 15, 22, 29]) if (d <= D) s += `<text class="m" x="${X(d)}" y="${H - 4}">${+P[d - 1].date.slice(8)}</text>`;
  el.innerHTML = `<svg class="pace" width="${W}" height="${H}" role="img" aria-label="Spending this month against a usual month"><defs><linearGradient id="pace-g" x2="0" y2="1"><stop stop-color="#cfb270" stop-opacity=".28"/><stop offset="1" stop-color="#cfb270" stop-opacity="0"/></linearGradient></defs>${s}</svg>`;
}

// one picture and one colour per category
const CAT_ICON = {
  Rent: ICONS.home,
  Bills: 'M13 3L5 14h6l-1 7 8-11h-6z',
  Subscriptions: 'M4 5h16v14H4zM10 9l5 3-5 3z',
  Debt: 'M4 7l6 6 4-4 6 7M20 11v5h-5',
  Groceries: 'M3 5h3l2 11h10l2-8H7M9 20h.01M17 20h.01',
  Outfood: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-3 8 0 10',
  Transport: 'M5 16V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8zM5 12h14M8 20l1-4M16 20l-1-4',
  Health: 'M12 20C5 15 3 11 5 8s6-2 7 1c1-3 5-4 7-1s0 7-7 12z',
  Entertainment: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  Shopping: 'M5 8h14l1 13H4zM8 8a4 4 0 0 1 8 0',
  Trip: 'M3 13l18-9-7 17-3-7z',
  Support: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-5 0-5-4-2-4 2 0 2 4 2 4s0-4 2-4c3 0 3 4-2 4',
  Taxes: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7',
  PS: 'M12 4v11M7 11l5 5 5-5M4 20h16',
  CS: 'M12 4v11M7 11l5 5 5-5M4 20h16',
  Income: 'M12 20V8M7 12l5-5 5 5M4 4h16',
  IncomeTrading: ICONS.trading,
  Investment: ICONS.trading,
  Borrowed: ICONS.card,
  Adjustment: 'M4 8h14l-4-4M20 16H6l4 4',
};
const catIcon = (c, meta) => {
  const g = Object.keys(GROUP_COL).find(g => meta.groups[g]?.includes(c));
  return `<i class="ci" style="--c:var(${g ? GROUP_COL[g] : /Income/.test(c) ? '--pos' : '--ink-2'})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CAT_ICON[c] || CAT_ICON.Adjustment}"/></svg></i>`;
};

routes.budget = async function budget() {
  if (budgetView === 'year') return budgetYearPage();
  budgetMonthSel = budgetMonthSel || budgetNow();
  const my = +budgetMonthSel.slice(0, 4),
    year = budgetYearSel || my;
  const [meta, mo, flM, flB] = await Promise.all([
    api('budget/meta'),
    api('budget/month/' + budgetMonthSel),
    budgetFlowAt(budgetMonthSel),
    api('budget/flow/' + (+budgetMonthSel.slice(0, 4) - 1)).catch(() => ({ months: [] })),
  ]);
  const fl = year === my ? flM : await api('budget/flow/' + year);
  if (current !== 'budget' || budgetView !== 'month') return;
  const reload = async () => {
    const y = scrollY;
    await render();
    scrollTo(0, y);
  };
  const nowM = budgetNow(),
    title = fmonth(budgetMonthSel),
    f = flM.months.find(x => x.month === budgetMonthSel) || null,
    T = flM.targets;
  const markDay = () => {};

  // ---- categories against their usual level (3 previous months; same day of the month for the current one)
  const scale = Math.max(1, ...mo.cats.map(c => Math.max(c.total, c.avg || 0)));
  const catRow = c => {
    const ref = mo.isNow ? c.avgToDate : c.avg,
      d = ref == null ? null : c.total - ref;
    // ten segments = the usual level at this date; the status says how far above it the category is
    const ratio = ref > 0 && c.group !== 'Adjustment' ? Math.max(0, c.total) / ref : null,
      st = ratio == null ? null : ratio <= 1.05 ? ['ok', 'On track'] : ratio <= 1.25 ? ['mid', 'Above usual'] : ['hi', 'Well above'];
    const fill = ratio == null ? Math.round((Math.max(0, c.total) / scale) * 10) : Math.min(10, Math.round(ratio * 10));
    const segs = `<span class="bd-seg ${st ? st[0] : ''}" style="--gc:var(${GROUP_COL[c.group] || '--ink-2'})">${Array.from({ length: 10 }, (_, k) => `<i class="${k < fill ? 'f' : ''}"></i>`).join('')}</span>`;
    return `<button class="bd-cat" data-cat="${esc(c.category)}"${cmp({ cat: c.category })} title="${c.avg == null ? '' : `3-month average: ${eur(c.avg)}${mo.isNow ? `, ${eur(c.avgToDate)} by this day of the month` : ''}`}">
      <span class="bd-cn">${esc(cat(c.category))}</span>${segs}
      <b>${eur(c.total)}</b><span class="bd-d ${d > 0.5 ? 'up' : ''}">${d == null ? '' : Math.abs(d) < 0.5 ? '=' : signed(d)}</span><span class="bd-st ${st ? st[0] : ''}">${st ? st[1] : ''}</span></button>`;
  };
  // ---- families against their target: share of this month's income; open one to see its categories
  const famBody = name =>
    name === 'Saving'
      ? [
          ['PS', 'Personal saving', f.families.Savings, 'taken out'],
          ['Investment', 'Trading deposits', f.families.Trading, 'taken back'],
        ]
          .map(
            ([c, n, v, back]) =>
              `<button class="bd-cat bx-sv" data-cat="${c}"${cmp({ cat: c })}><span class="bd-cn">${n}</span><span></span><b class="${v < -0.5 ? 'neg' : ''}">${v < -0.5 ? `${eur(-v)} ${back}` : eur(v)}</b></button>`,
          )
          .join('')
      : mo.cats
          .filter(c => FAM_GROUPS[name].includes(c.group))
          .map(catRow)
          .join('') || '<div class="empty">Nothing this month</div>';
  const famCard = !f
    ? ''
    : `<div class="card bx-fams"><div class="card-head" title="Open a family to see its categories; click a category to see its transactions."><h2>Where the money went</h2><span class="muted tiny">${PHONE.matches ? 'Open, then hold to compare' : ''}</span></div>
    ${TARGET_FAMS.map(([name, keys, hint]) => {
      const v = famVal(f, keys),
        tgt = f.income * T[name],
        g = gapOf(name, v, tgt),
        fill = tgt > 0 ? Math.max(0, v) / tgt : 0;
      return `<details class="bx-fam" data-fam="${name}" style="--c:var(${FAM[keys[0]][1]})" ${budgetOpen['f' + name] ? 'open' : ''}><summary>
        <span class="bx-fn"><i></i>${famName(name)}<small class="muted">${hint}</small></span>
        <span class="bx-tb" title="Target: ${pct(T[name], 0)} of the income, ${eur(tgt)}"><i class="${g.bad ? 'bad' : ''}" style="width:${Math.min(100, (fill / 1.5) * 100).toFixed(1)}%;--at:${(100 / Math.max(1, Math.min(1.5, fill))).toFixed(1)}%"></i><u style="left:${(100 / 1.5).toFixed(2)}%"></u></span>
        <b>${eur(v)}</b><span class="bx-pc">${f.income > 0 ? pct(v / f.income, 0) : '–'}<small class="muted"> / ${pct(T[name], 0)}</small></span>
        <span class="bx-gap ${g.bad ? 'bad' : 'ok'}">${g.txt}</span></summary>
        <div class="bx-fb">${famBody(name)}</div></details>`;
    }).join('')}</div>`;
  const now = mo.pace[mo.day - 1],
    gapP = now?.avg == null || now.spent == null ? null : now.spent - now.avg;
  const paceCard =
    !f || !mo.entries.some(e => e.kind === 'expense')
      ? ''
      : `<div class="card pace-card" data-fd="pace"><div class="card-head" title="Usual month: average of the previous months, 3 at most"><h2>Your pace</h2>${gapP == null ? '' : `<b class="${Math.abs(gapP) < 1 ? '' : gapP > 0 ? 'lime' : 'pos'}">${Math.abs(gapP) < 1 ? 'As usual' : `${eur(Math.abs(gapP))} ${gapP > 0 ? 'more' : 'less'} than usual`}</b>`}</div><div id="pace"></div>
    <div class="pace-k"><span><i class="sp"></i>${mo.isNow ? 'This month' : title}</span>${gapP == null ? '' : '<span><i class="us"></i>Usual month</span>'}<span><i class="ev"></i>Everyday</span><span><i class="li"></i>Lifestyle</span></div></div>`;
  const at = flM.months.findIndex(x => x.month === budgetMonthSel),
    stepM = (n, t, l) => {
      const m = flM.months[at + n]?.month;
      return `<button class="st" ${m ? `data-m="${m}"` : 'disabled'} aria-label="${l}">${t}</button>`;
    };
  const step = `<span class="stp">${stepM(-1, '‹', 'Previous month')}${title}${stepM(1, '›', 'Next month')}</span>`;
  const dayN = mo.isNow ? mo.day : 31,
    was = flM.months[at - 1],
    ml = m => MON[+m.slice(5) - 1],
    upTo = m => (m.daily || []).slice(0, dayN).reduce((a, v) => a + v, 0);
  // what was left at the end of each month, up to the one on the page
  const lefts = [...new Map([...flB.months, ...flM.months].map(m => [m.month, m])).values()]
    .filter(m => m.present && m.left != null && m.month <= budgetMonthSel)
    .sort((x, y) => x.month.localeCompare(y.month))
    .slice(-12)
    .map(m => ({ m: m.month, v: m.left }));
  const hero = !f
    ? `<div class="card" data-s="month">${step}${emptyCard('card', `No transactions in ${title}`, 'expense', 'Add an expense')}</div>`
    : `<div data-s="month">${heroHtml(lefts.length > 1 ? 'cv' : '', step, signed(f.left).replace(/^\+/, ''), f.cash != null ? `${f.left >= 0 ? 'left today' : 'missing today'}${f.amexDue ? ', after the Amex bill' : ''}` : f.left >= 0 ? 'left at the end' : 'missing at the end', f.left < 0 ? 'neg' : '')}
    <div class="t3"><div${was ? cmp({ t: 'Money in', n: [ml(f.month), f.income], w: [ml(was.month), was.income] }) : ''} title="Work, meal vouchers and trading profit"><small>In</small><b>${eur(f.income)}</b></div><div${was?.daily ? cmp({ t: 'Money out', n: [ml(f.month), upTo(f)], w: [ml(was.month) + (mo.isNow ? ` to day ${mo.day}` : ''), upTo(was)], bad: true }) : ''} title="${f.amex > 0.5 ? `Amex purchases included: ${eur(f.amex)}` : 'No Amex purchase'}"><small>Out</small><b>${eur(f.expenses)}</b></div><div title="Against the average of the previous months, 3 at most"><small>Vs usual</small><b class="${gapP > 1 ? 'lime' : ''}">${gapP == null ? '–' : signed(gapP)}</b></div></div>
    <div class="card bx-hero">${ioBars(f)}<p class="muted tiny">${f.cash != null ? `Cash ${eur(f.cash, 2)}${f.amexDue ? ` − Amex due ${eur(f.amexDue, 2)}` : ''}` : 'All money in − all money out, with last month’s balance'}</p></div></div>`;
  const share = mo.joint.full
    ? `<span title="${mo.joint.half ? '50/50 until Oct 2026' : 'Since Nov 2026, every month uses each one’s part of all the joint deposits up to today'}. You count ${eur(mo.joint.mine)} of the ${eur(mo.joint.full)} paid.">Joint Revolut in ${title}: you ${pct(mo.joint.share, 1)}, Partner ${pct(1 - mo.joint.share, 1)}</span>`
    : 'Your share of every expense';
  view.innerHTML = `
    <h1 class="sr">Budget</h1>
    ${hero}
    ${meta.toSort ? `<details class="card bd-sort" data-s="month transactions" id="bd-sort" ${budgetOpen.sort ? 'open' : ''}><summary><b>To sort</b> <span class="muted">${meta.toSort} payment${meta.toSort > 1 ? 's' : ''} without a label: check the category once</span></summary><div id="bd-sortl"></div></details>` : ''}
    <div class="pg" data-s="month">${famCard}${paceCard}<div class="full">${budgetNav(fl, budgetMonthSel)}</div></div>
    <div data-s="transactions"><div class="card flush">
        <div class="bd-tools"><h2>${step}</h2><input id="bd-q" type="search" placeholder="Search label, account, amount" aria-label="Search transactions" value="${esc(budgetFilter.q)}"><span id="bd-n" class="muted tiny"></span><button type="button" class="ghost small" id="bd-new">+ Add</button></div>
        <p class="muted tiny bd-sh">${share}</p><div id="bd-list"></div></div></div>`;
  applyLens();
  heroBg(monthDone(mo.month), {
    pts: lefts,
    tip: mo.isNow,
    label: `Money left, last ${lefts.length} months`,
    name: r => fmonth(r.m),
    read: r => [
      signed(r.v).replace(/^\+/, ''),
      r.m === budgetNow() ? (r.v < 0 ? 'missing today' : 'left today') : r.v < 0 ? 'missing at the end' : 'left at the end',
      r.v < 0 ? 'neg' : '',
    ],
    tips: r => [[r.v < 0 ? 'Missing' : 'Left', eur(Math.abs(r.v))]],
  });
  $('#bd-new').onclick = () => {
    logDate = budgetMonthSel === nowM ? today() : budgetMonthSel + '-01';
    openLog('budget');
  };
  if ($('#pace')) {
    const el = $('#pace');
    onWidth(el, () => paceChart(el, mo));
  }
  view.querySelectorAll('.bx-fam').forEach(
    d =>
      (d.ontoggle = () => {
        budgetOpen['f' + d.dataset.fam] = d.open;
      }),
  );

  // ---- transactions, by day
  const list = () => {
    const c = budgetFilter.cat,
      day = budgetFilter.day,
      q = budgetFilter.q.trim().toLowerCase().replace(',', '.');
    const rows = mo.entries.filter(
      e =>
        (!c || e.category === c) &&
        (!day || e.date === day) &&
        (!q ||
          [cat(e.category), e.source === 'regul' ? 'regul' : e.account, e.label || '', Math.abs(e.full ?? e.amount).toFixed(2)]
            .join(' ')
            .toLowerCase()
            .includes(q)),
    );
    $('#bd-n').innerHTML =
      `${c ? `<button class="bd-chip" id="bd-x" title="Show every category">${esc(cat(c))} ✕</button> ` : ''}${day ? `<button class="bd-chip" id="bd-xd" title="Show every day">${sdate(day)} ✕</button> ` : ''}${rows.length} transaction${rows.length === 1 ? '' : 's'}${
        c || q || day
          ? ` · my share ${eur(
              rows.reduce((a, e) => a + e.amount, 0),
              2,
            )}`
          : ''
      }`;
    if (day)
      $('#bd-xd').onclick = () => {
        budgetFilter.day = '';
        list();
      };
    markDay();
    if (c)
      $('#bd-x').onclick = () => {
        budgetFilter.cat = '';
        list();
      };
    view.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b.dataset.cat === c));
    $('#bd-list').innerHTML =
      [...new Set(rows.map(e => e.date))]
        .map(d => {
          const l = rows.filter(e => e.date === d),
            out = l.filter(e => e.kind === 'expense').reduce((a, e) => a + e.amount, 0);
          return (
            `<div class="bd-day"><span>${dayName(d)}</span><span title="Expenses of the day, your share">${out ? eur(out, 2) : ''}</span></div>` +
            l
              .map(
                e => `<div class="bd-w"${e.source === 'regul' ? '' : ' data-row="' + e.id + '"'}><button class="bd-line" data-id="${e.id}" ${e.source === 'regul' ? 'disabled title="Recalculated when you update the balances in Wealth"' : 'title="Details"'}>
        ${catIcon(e.category, meta)}<span class="bd-what">${esc(e.source === 'regul' ? 'Cash correction' : e.category === 'Income' && e.account === 'Edenred' ? 'Meal vouchers' : cat(e.category))}<small class="muted">${e.source === 'regul' ? 'automatic' : `${esc(e.account)}${e.label ? ' · ' + esc(e.label) : ''}`}</small></span>
        <span class="bd-am"><b class="${e.amount < 0 ? 'pos' : ''}">${e.amount < 0 ? '+' : ''}${ct(eur(Math.abs(e.full ?? e.amount), 2))}</b>${e.full != null ? `<small class="muted" title="Your share, the part counted in the budget">mine ${eur(Math.abs(e.amount), 2)}</small>` : ''}</span></button></div>`,
              )
              .join('')
          );
        })
        .join('') ||
      emptyCard('card', c || q || day ? 'Nothing matches' : 'No transactions this month', c || q || day ? '' : 'expense', 'Add an expense');
    $('#bd-list').onclick = e => {
      const w = e.target.closest('[data-row]'),
        a = e.target.closest('[data-sw]')?.dataset.sw;
      if (!w) return;
      const x = mo.entries.find(y => y.id === +w.dataset.row);
      if (a === 'del') return dropEntry('budget', x);
      if (!a && w.classList.contains('sw')) {
        w.classList.remove('sw');
        return w.style.setProperty('--x', '0px');
      }
      entrySheet(x, a === 'edit');
    };
  };
  list();
  $('#bd-q').oninput = e => {
    budgetFilter.q = e.target.value;
    list();
  };
  view.querySelectorAll('[data-cat]').forEach(
    b =>
      (b.onclick = () => {
        budgetFilter = { cat: b.dataset.cat, q: '' };
        location.hash = '#/budget/transactions';
      }),
  );

  // ---- actions
  view.querySelectorAll('[data-m]').forEach(
    b =>
      (b.onclick = () => {
        budgetMonthSel = b.dataset.m;
        budgetYearSel = null;
        budgetFilter = { cat: '', q: '' };
        reload();
      }),
  );
  view.querySelectorAll('[data-y]').forEach(
    b =>
      (b.onclick = () => {
        budgetYearSel = year + +b.dataset.y;
        reload();
      }),
  );
  // ---- payments to confirm after the change of categories
  const so = $('#bd-sort');
  const showSort = async () => {
    const l = await api('budget/review'),
      box = $('#bd-sortl');
    if (!box) return;
    const what = g => (g.n === 1 ? fdate(g.from) : `${g.n} payments, ${fmonth(g.from.slice(0, 7))} to ${fmonth(g.to.slice(0, 7))}`),
      groups = Object.fromEntries(CAT_GROUPS.slice(0, 4).map(n => [n, meta.groups[n]]));
    box.innerHTML = l
      .map(
        g =>
          `<div data-g="${esc(g.grp)}"><b>${g.max - g.min < 0.01 ? eur(g.max, 2) : `${eur(g.min)} to ${eur(g.max)}`}</b><span>${what(g)}<small class="muted"> · ${esc(g.accounts.join(', '))}${g.label ? ' · ' + esc(g.label) : ''}${g.n > 1 ? ` · ${eur(g.total)} in all` : ''}</small></span><select aria-label="Category">${catOptions(groups, g.suggested)}</select><button class="small">OK</button></div>`,
      )
      .join('');
    box.querySelectorAll('button').forEach(
      b =>
        (b.onclick = async () => {
          const r = b.parentElement;
          b.disabled = true;
          try {
            const { n } = await api('budget/review', {
              method: 'POST',
              body: { grp: r.dataset.g, category: r.querySelector('select').value },
            });
            toast(`${n} transaction${n > 1 ? 's' : ''} in ${cat(r.querySelector('select').value)}`);
            await reload();
          } catch (e) {
            b.disabled = false;
            toast(e.message);
          }
        }),
    );
  };
  if (so) {
    so.ontoggle = () => {
      budgetOpen.sort = so.open;
      if (so.open && !$('#bd-sortl').firstChild) showSort();
    };
    if (so.open) await showSort();
  }
};

// ──────────────────────────────────────────────────────────────────────────
// 15. Net worth
// ──────────────────────────────────────────────────────────────────────────
const NW_SERIES = {
  total: ['Net worth', 'var(--accent)'],
  trading: ['Trading', 'var(--accent)'],
  savings: ['Savings', 'var(--s3)'],
  cash: ['Cash', 'var(--s2)'],
  debt: ['Net debt', 'var(--s8)'],
  all: ['All', 'var(--accent)'],
};
const NW_RANGES = { month: { '6M': 7, '1Y': 13, All: Infinity }, day: { '30D': 31, '3M': 92, '1Y': 366, All: Infinity } };
let nwSeries = 'total',
  nwStep = 'month';
const nwRange = { month: '1Y', day: '3M' },
  nwHide = new Set();
const nwOpen = new Set();
// "FLOA (6000-2054,85)": the first number is the amount borrowed, kept to show the progress
// the amount borrowed at the start is kept in the name: "Loan (6000)"
const debtName = (label, full) => {
  const v = clean(full);
  if (v !== '' && !(Number(v) >= 0)) throw new Error(`Invalid starting amount for ${label}`);
  return Number(v) > 0 ? `${label} (${Number(v)})` : label;
};
const debtOf = i => {
  const m = i.name.match(/^(.*?)\s*\((\d[\d.,]*)/),
    full = m ? Number(m[2].replace(',', '.')) : null;
  return { ...i, label: m ? m[1] : i.name, full: full > 0 ? full : null };
};
const BANKS = [
  [/^sg/i, 'sg', 'Société Générale'],
  [/^(rvt|revolut)/i, 'rev', 'Revolut'],
  [/^ca$/i, 'ca', 'Crédit Agricole'],
  [/amex/i, 'amex', 'American Express'],
  [/edenred/i, 'eden', 'Edenred'],
  [/boursorama|bourso/i, 'bourso', 'Boursorama'],
];
// fixed card order, whatever the balances; a new account goes last
const CARDS = ['SG joint', 'Revolut joint', 'SG', 'RVT', 'CA', 'Edenred'];

// ---- Goals: how long the debts last, and what a monthly extra changes
let payExtra = Math.max(0, Number(localStorage.getItem('payExtra')) || 0);
// one line per debt: payment and monthly rate. Typed values win; otherwise the payment comes from Budget and the rate from what the payments did not repay between two statements.
function loanList(owed, date, before, payments, typed) {
  const gap = before ? Math.round((Date.parse(date) - Date.parse(before)) / 864e5 / 30.4375) : 0;
  return owed.map(i => {
    const t = typed[i.label] || {},
      less = i.before != null ? i.before - i.remaining : 0,
      known = t.pay ?? payments[i.label.toLowerCase()] ?? null,
      pay = known ?? (gap > 0 && less > 0 ? less / gap : 0);
    const auto = known > 0 && gap > 0 && i.before > 0 && less > 0 ? Math.max(0, known * gap - less) / (i.before * gap) : null;
    return {
      label: i.label,
      remaining: i.remaining,
      pay: Math.round(pay * 100) / 100,
      known: known != null,
      rate: t.rate != null ? t.rate / 1200 : (auto ?? 0),
      rateKnown: t.rate != null || auto != null,
    };
  });
}
// month by month from the last statement. The extra starts next month, goes to the highest rate first, then moves to the next debt; finished instalments are not reused.
function payoff(loans, date, extra) {
  const first = +date.slice(8) < 10 ? date.slice(0, 7) : addMonths(date.slice(0, 7), 1),
    from = addMonths(today().slice(0, 7), 1);
  const st = loans.map(l => ({ ...l, left: l.remaining, end: null, interest: 0 })),
    order = [...st].sort((a, b) => b.rate - a.rate || a.left - b.left);
  st.total = {}; // what is left of all the debts at the end of each month
  for (let n = 0; n < 600 && st.some(l => l.left > 0); n++) {
    const m = addMonths(first, n);
    let pool = m >= from ? extra : 0;
    for (const l of st)
      if (l.left > 0) {
        const i = l.left * l.rate;
        l.interest += i;
        l.left = Math.max(0, l.left + i - l.pay);
      }
    for (const l of order)
      if (l.left > 0 && pool > 0) {
        const x = Math.min(pool, l.left);
        l.left -= x;
        pool -= x;
      }
    for (const l of st)
      if (l.left < 0.005 && !l.end) {
        l.left = 0;
        l.end = m;
      }
    st.total[m] = st.reduce((a, l) => a + l.left, 0);
  }
  return st;
}

// Net worth › Debts: the power reserve of a watch. The arc fills with the share already repaid, one ruby per debt at the point reached when it ends (its name and date in the tooltip).
// full: everything borrowed (debts paid off since the first statement included), left: what remains, st: result of payoff()
function debtDial(el, full, left, st) {
  const W = el.clientWidth;
  if (!W || !(full > 0)) return;
  const R = Math.min(W / 2 - 26, 168),
    H = Math.round(R * 2 + 44),
    cx = W / 2,
    cy = R + 22,
    done = Math.min(1, Math.max(0, 1 - left / full)),
    at = (t, r) => {
      const a = (0.75 + 1.5 * t) * Math.PI; // three quarters of a turn, from the bottom left to the bottom right
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    },
    p = (t, r) =>
      at(t, r)
        .map(v => v.toFixed(1))
        .join(' '),
    arc = (a, b, r) => `M${p(a, r)}A${r} ${r} 0 ${b - a > 2 / 3 ? 1 : 0} 1 ${p(b, r)}`,
    ends = st.filter(l => l.end).sort((a, b) => a.end.localeCompare(b.end)),
    open = st.filter(l => !l.end),
    last = open.length
      ? `${open.length === 1 ? open[0].label : `${open.length} debts`}: no date`
      : ends.length
        ? fmonth(ends.at(-1).end)
        : '';
  let ticks = '',
    long = '';
  for (let k = 0; k <= 100; k++) {
    if (k % 10) ticks += `M${p(k / 100, R - 15)}L${p(k / 100, R - 20)}`;
    else long += `M${p(k / 100, R - 14)}L${p(k / 100, R - 25)}`;
  }
  const rubies = ends
    .map(l => {
      const t = Math.min(1, 1 - st.total[l.end] / full),
        [x, y] = at(t, R);
      return `<g class="rb" data-tip="${esc(`${l.label}: paid off in ${fmonth(l.end)}\n${pct(t, 0)} repaid by then`)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5"/><path d="M${(x - 2.4).toFixed(1)} ${(y - 1.6).toFixed(1)}a3 3 0 0 1 3-1.8"/><circle class="hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16"/></g>`;
    })
    .join('');
  const box = `width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"`;
  el.innerHTML = `<div class="hero-bg" aria-hidden="true"><svg ${box}><circle class="pl" cx="${cx}" cy="${cy}" r="${R + 13}" fill="url(#dd-f)"/><g mask="url(#dd-k)"><path class="gu" d="${guilloche(W, H, cx, cy, 30, R - 28)}"/></g></svg></div><svg ${box} role="img" aria-label="${pct(done, 0)} of the debts repaid, ${eur(left)} left"><defs><radialGradient id="dd-f"><stop class="a"/><stop class="b" offset="1"/></radialGradient><radialGradient id="dd-m"><stop offset=".48" stop-color="#000"/><stop offset=".8" stop-color="#fff"/></radialGradient><radialGradient id="dd-t"><stop offset=".7"/><stop offset="1" stop-opacity="0"/></radialGradient><mask id="dd-k"><circle cx="${cx}" cy="${cy}" r="${R - 30}" fill="url(#dd-m)"/><ellipse cx="${cx}" cy="${(cy + R * 0.72).toFixed(1)}" rx="64" ry="38" fill="url(#dd-t)"/></mask></defs>
    <path class="tk" d="${ticks}"/><path class="tk l" d="${long}"/>
    <path class="to" d="${arc(0, 1, R)}"/>${done > 0.001 ? `<path class="way" d="${arc(0, done, R)}"/>` : ''}<path class="hand" d="M${p(done, R + 9)}L${p(done, R - 34)}"/>${rubies}
    <text x="${cx}" y="${(cy + R * 0.7).toFixed(1)}"><tspan class="n">Debt-free</tspan><tspan class="${open.length ? 'no' : ''}" x="${cx}" dy="18">${esc(last)}</tspan></text></svg>
    <div class="dd-v" style="top:${cy}px"><span>Left to repay</span><b>${eur(left)}</b><em>${pct(done, 0)} repaid</em><span>${eur(full - left)} of ${eur(full)}</span></div>`;
  liveDial()?.lay(el.firstChild, { plate: [cx, cy, R + 12] });
}

// ---- the statue of the milestones: one more part out of the stone each time one is reached (public/statue/0 to 5)
const carved = (n, of) =>
  `<div class="ms-s" role="img" aria-label="${n} of ${of} milestones reached"><figure class="land deep" aria-hidden="true"></figure><img src="statue/${Math.min(5, Math.round((n / of) * 5))}.webp" width="600" height="800" alt=""><div><span>Reached</span><b>${n}<small> of ${of}</small></b></div></div>`;

// loans still to repay, and all that was borrowed (the paid off ones included)
function debtTotals(w) {
  // a debt is paid off when it leaves the list and the list gets shorter (same count: the debts were only renamed)
  const owed = (w.debts[0]?.items || []).map(debtOf).filter(i => i.remaining > 0);
  const paidOff = (() => {
    const out = [];
    for (let s = w.debts.length - 1; s > 0; s--) {
      const was = w.debts[s].items.filter(i => i.remaining > 0),
        is = w.debts[s - 1].items.filter(i => i.remaining > 0),
        gone = was.filter(i => !is.some(x => debtOf(x).label === debtOf(i).label));
      for (const i of gone.sort((a, b) => a.remaining - b.remaining).slice(0, Math.max(0, was.length - is.length)))
        out.push({ label: debtOf(i).label, date: w.debts[s - 1].date, full: debtOf(i).full || i.remaining });
    }
    return out;
  })();
  const left = owed.reduce((a, i) => a + i.remaining, 0),
    full = owed.reduce((a, i) => a + Math.max(i.full || 0, i.remaining), 0) + paidOff.reduce((a, i) => a + i.full, 0);
  return { left, full };
}
// always the situation of today: one that is no longer true is unticked
function milestones(w, { left, full }) {
  const now = w.now,
    D = w.debts[0],
    hist = [...w.history, { month: today().slice(0, 7), ...now }];
  const best = k => hist.reduce((a, h) => (h[k] != null && h[k] > (a?.[k] ?? -Infinity) ? h : a), null);
  // profit left in the account ÷ total equity, as on Overview. Only the profit still in the account counts
  const part = now.equity > 0 ? (now.equity - now.capital) / now.equity : 0,
    need80 = now.capital / 0.2;
  const ICON = {
    pie: 'M12 3a9 9 0 1 0 9 9h-9zM15.5 3.7a9 9 0 0 1 4.8 4.8h-4.8z',
    loan: 'M4 12l5 5L20 6',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    save: 'M5 10h14v9H5zM8 10V7a4 4 0 0 1 8 0v3',
    peak: 'M3 18l6-7 4 4 8-9',
  };
  return [
    {
      name: 'Total equity €20k',
      icon: ICON.peak,
      on: now.equity >= 20000,
      p: now.equity / 20000,
      sub: now.equity >= 20000 ? 'Reached' : `${eur(20000 - now.equity)} to go`,
      tip: `Total equity: ${eur(now.equity)}, open loss not deducted`,
    },
    {
      name: 'Debt-free',
      icon: ICON.loan,
      on: !!D && left < 0.5,
      p: full > 0 ? 1 - left / full : 0,
      sub: !D ? 'No debt statement' : left < 0.5 ? 'Reached' : `${eur(left)} to go`,
      tip: 'Loans only, without the Amex card',
    },
    {
      name: 'Net worth €20k',
      icon: ICON.star,
      on: now.total >= 20000,
      p: now.total / 20000,
      sub: now.total >= 20000 ? 'Reached' : `${eur(20000 - now.total)} to go`,
      tip: `Highest: ${eur(best('total')?.total || 0)}`,
    },
    {
      name: 'Savings €10k',
      icon: ICON.save,
      on: now.savings >= 10000,
      p: now.savings / 10000,
      sub: now.savings >= 10000 ? 'Reached' : `${eur(10000 - now.savings)} to go`,
      tip: `Highest: ${eur(best('savings')?.savings || 0)}`,
    },
    {
      name: 'Profit above 80%',
      icon: ICON.pie,
      on: part > 0.8,
      p: part / 0.8,
      sub: `${pct(part, 0)} of total equity`,
      tip: `Profit left in the account: ${eur(now.equity - now.capital)} of ${eur(now.equity)}.${part > 0.8 ? '' : ` With the same capital, 80% means a total equity of ${eur(need80)}`}`,
    },
  ];
}
let nwTile = null; // tile of Wealth opened on the phone
routes.patrimoine = async function patrimoine() {
  const [w, moves, byr] = await Promise.all([
    api('wealth'),
    api('movements?limit=1000'),
    Promise.all([1, 0].map(n => api('budget/year/' + (+budgetNow().slice(0, 4) - n)).catch(() => null))).then(l => ({
      months: l.flatMap(y => y?.months || []).filter(m => m.month >= addMonths(budgetNow(), -12)),
    })),
  ]); // the last 12 budget months
  if (current !== 'patrimoine') return;
  const { now, live } = w,
    month = today().slice(0, 7),
    past = w.history,
    prev = past.at(-1),
    hist = [...past, { month, ...now }];
  // month by month, cash and savings close on the 23rd and the next month starts at once: the last point is always the real figure of today
  const curve = [
      ...past.map(h => closed(h, h.close)),
      closed({ month, ...now }, w.close),
      ...(w.close ? [{ month: addMonths(month, 1), ...now }] : []),
    ],
    lastM = curve.at(-1).month,
    from = curve[past.length - 1],
    mine = curve[past.length];
  const worth = curve
    .filter(r => r.total != null)
    .slice(-12)
    .map(r => ({ m: r.month, v: r.total, w: r.debt == null ? null : r.total - r.debt }));
  const lastBal = w.balances[0],
    own = now.trading + now.savings + now.cash;
  const bank = a => {
    const b = BANKS.find(([re]) => re.test(a));
    return b ? { cls: b[1], name: b[2] } : { cls: 'other', name: a };
  };
  const cardPos = i => CARDS.indexOf(i.account) + 1 || 99,
    cards = (live?.items || []).slice().sort((a, b) => cardPos(a) - cardPos(b) || a.account.localeCompare(b.account));
  const pill = k => {
    if (prev?.[k] == null) return '';
    const d = mine[k] - from[k];
    return Math.abs(d) < 1
      ? '<span class="nw-pill">= no change</span>'
      : `<span class="nw-pill ${d > 0 ? 'up' : 'dn'}" title="Since the end of ${fmonth(prev.month)}">${d > 0 ? '↑' : '↓'} ${eur(Math.abs(d))}</span>`;
  };
  const kpi = (k, label, foot, extra = '', act = '') =>
    `<div class="card nw-k${k === nwTile ? ' show' : ''}" data-k="${k}"><div class="nw-kt"><span>${label}</span>${pill(k)}</div><div class="nw-v ${now[k] < 0 ? 'neg' : ''}">${money(now[k], { sign: false })}</div>${extra}<p class="muted tiny">${foot}</p>${act ? `<div class="nw-act">${act}</div>` : ''}</div>`;
  // where the net worth is: one thin bar, the shares only (the amounts are in the tiles)
  const split = (() => {
    const p = ['trading', 'savings', 'cash'].map(k => ({ k, label: NW_SERIES[k][0], v: Math.max(0, now[k]), color: NW_SERIES[k][1] })),
      t = p.reduce((a, x) => a + x.v, 0);
    if (!t) return '';
    return `<div class="nw-split">${p
      .filter(x => x.v / t >= 0.005)
      .map(x => `<i style="flex:${x.v / t};background:${x.color}" title="${x.label} ${pct(x.v / t, 0)}"></i>`)
      .join(
        '',
      )}</div><div class="nw-lg">${p.map(x => `<div><i style="background:${x.color}"></i><span>${x.label}</span><b>${pct(x.v / t, 0)}</b></div>`).join('')}</div>`;
  })();
  const last12 = curve.slice(-13),
    mini = k =>
      `<div class="nw-sp" title="${fmonth(last12[0].month)}: ${eur(last12[0][k])}, today: ${eur(now[k])}. Lowest ${eur(Math.min(...last12.map(h => h[k])))}, highest ${eur(Math.max(...last12.map(h => h[k])))}">${miniBars(last12.map(h => h[k]))}</div>`;
  // one bar a month: blue, red when the month went down
  const miniBars = v => {
    const hi = Math.max(0, ...v),
      lo = Math.min(0, ...v),
      span = hi - lo || 1,
      z = (hi / span) * 40,
      bw = 180 / v.length;
    return `<svg class="nw-mb" viewBox="0 0 180 40" preserveAspectRatio="none" aria-hidden="true">${v
      .map((x, i) => {
        const hh = Math.max(1.5, (Math.abs(x) / span) * 40),
          y0 = x >= 0 ? z - hh : z,
          dn = i && x < v[i - 1] - 0.5;
        return `<rect x="${(i * bw + 1.5).toFixed(1)}" y="${y0.toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${hh.toFixed(1)}" rx="2" class="${dn ? 'dn' : ''}${i === v.length - 1 ? ' now' : ''}"/>`;
      })
      .join('')}</svg>`;
  };

  // ---- debts: the last statement, against the one before
  const D = w.debts[0],
    P = w.debts[1],
    seen = new Set(),
    items = (D?.items || []).map((i, n) => {
      const o = P?.items.find(x => debtOf(x).label === debtOf(i).label) || (P?.items.length === D.items.length ? P.items[n] : null);
      if (o) seen.add(o);
      return { ...debtOf(i), before: o?.remaining ?? null };
    });
  const owed = items.filter(i => i.remaining > 0).sort((a, b) => b.remaining - a.remaining),
    due = items.filter(i => i.remaining < 0);
  const owe = owed.reduce((a, i) => a + i.remaining, 0) + (w.amex?.bills || []).reduce((a, b) => a + b.amount, 0);
  // Amex bills not paid yet count as a debt until their payment day; they are not part of the debt statements
  const amexRow = () => {
    const l = (w.amex?.bills || []).filter(b => b.amount > 0.004);
    if (!l.length) return '';
    const t = l.reduce((a, b) => a + b.amount, 0);
    return `<div class="nw-d-amex" title="Purchases up to the ${l[0].closes.slice(8)}th are paid on the last day of the month"><div><span>Amex</span><b>${ct(eur(t, 2))}</b></div><div class="muted tiny"><span>${l.map(b => `${eur(b.amount, 2)} paid on ${sdate(b.due)}`).join(' · ')}</span></div></div>`;
  };
  const debtRow = i => {
    const done = i.full && i.full > i.remaining ? 1 - i.remaining / i.full : 0,
      less = i.before != null ? i.before - i.remaining : 0;
    return `<div class="nw-d" data-name="${esc(i.name)}" data-sign="${Math.sign(i.remaining) || 1}" data-v="${Math.abs(i.remaining)}"><div><span>${esc(i.label)}</span><b class="nw-dv">${ct(eur(Math.abs(i.remaining), 2))}</b></div>${i.remaining > 0 ? `<div class="nw-bar" ${i.full ? '' : 'style="visibility:hidden"'}><i style="width:${(done * 100).toFixed(1)}%"></i></div><div class="muted tiny"><span>${done ? `${pct(done, 0)} of ${eur(i.full)} repaid` : i.full ? 'Nothing repaid yet' : ''}</span><span class="nd-e" data-end="${esc(i.label)}"></span></div>` : ''}</div>`;
  };

  const loans = D && w.goals ? loanList(owed, D.date, P?.date, w.loanPayments, w.goals.loans) : [];
  // ---- milestones: always the situation of today, one that is no longer true is unticked
  if (loans.length) {
    const e = Object.fromEntries(payoff(loans, D.date, payExtra).map(l => [l.label, l.end || '9999']));
    owed.sort((a, b) => e[a.label].localeCompare(e[b.label]));
  }
  const { left, full } = debtTotals(w),
    badges = milestones(w, { left, full });
  // ---- joint account: who paid in
  const paid = p => w.joint.filter(j => j.person === p).reduce((a, j) => a + j.amount, 0),
    me = paid('me'),
    other = paid('other');
  const fold = (id, title, note, html) =>
    `<details class="nw-f" data-f="${id}" ${nwOpen.has(id) ? 'open' : ''}><summary><b>${title}</b><span class="muted tiny">${note}</span></summary>${html}</details>`;
  const recent = moves.slice(0, 7),
    lastPs = w.savingsMoves[0];

  view.innerHTML = `
    <h1 class="sr">Wealth</h1><div data-s="overview">${heroHtml(worth.length > 1 ? 'cv' : '', 'Net worth', eur(now.total), `<span class="nw-af">${eur(own - now.debt)} once your debts are paid</span>`)}
    <div class="t3 nw-t3">${['trading', 'savings', 'cash'].map(k => `<button type="button" data-t="${k}"${prev?.[k] == null ? '' : cmp({ t: NW_SERIES[k][0], n: [MON[+month.slice(5) - 1], mine[k]], w: [MON[+prev.month.slice(5) - 1], from[k]] })} aria-expanded="${k === nwTile}"><small>${NW_SERIES[k][0]}</small><b>${eur(now[k])}</b></button>`).join('')}</div></div>
    <div class="nw-ks" data-s="overview">
      ${kpi('trading', 'Trading', `Live equity, after ${eur(w.unrealised)} of open losses`, mini('trading'), `<button class="ghost small" onclick="openLog('deposit')">↓ Deposit</button><button class="ghost small" onclick="openLog('capital_withdrawal')">↑ Withdraw</button>`)}
      ${kpi('savings', 'Savings', lastPs ? `Last move: ${signed(lastPs.amount)} on ${sdate(lastPs.date)}` : 'Follows your Savings entries', mini('savings'), `<button class="ghost small" data-save="1">↓ Put in</button><button class="ghost small" data-save="-1">↑ Take out</button>`)}
      ${kpi('cash', 'Cash', `${cards.filter(i => i.amount).length} accounts, joint ones at your share`, mini('cash'))}
    </div>
    <div class="nw-main" data-s="overview">
      <div class="card"><div class="card-head"><h2>Made over time</h2><div class="row"><div class="seg sm" id="nw-p"><button data-p="month" class="${nwStep === 'month' ? 'on' : ''}">Monthly</button><button data-p="day" class="${nwStep === 'day' ? 'on' : ''}">Daily</button></div><div class="seg sm" id="nw-s">${Object.entries(
        NW_SERIES,
      )
        .map(([k, [l]]) => `<button data-s="${k}" class="${k === nwSeries ? 'on' : ''}">${l}</button>`)
        .join('')}</div><div class="seg sm" id="nw-r"></div></div></div>
        <div id="nw-chart"></div><div class="nw-key" id="nw-key" hidden></div><div class="nw-strip" id="nw-tiles"></div><div class="nw-day" id="nw-day" hidden></div><p class="muted tiny" id="nw-note" hidden>Between two bank statements, cash is estimated from your transactions.</p></div>
      <div class="card nw-al" data-fd="mv"><h2>Movements</h2><div class="nw-mv">${recent.map(m => `<div><span class="muted">${sdate(m.date)}</span><span>${esc(m.account === 'Trading' ? m.type : m.account)}${/Partner/.test(m.type) ? ' · Partner' : /\(me\)/.test(m.type) ? ' · me' : ''}</span><b class="${cls(m.amount)}">${signed(m.amount)}</b></div>`).join('') || '<div class="empty">No movement</div>'}</div></div>
    </div>
    <div class="card" data-s="overview" data-fd="acc"><div class="card-head"><h2>Accounts</h2><span class="muted tiny">Entered on ${fdate(lastBal?.date)}${live?.items.some(i => i.moved) ? ', updated with your transactions since' : ''}</span><button class="ghost small" id="bal-edit" ${lastBal ? '' : 'hidden'}>Update balances</button></div>
      <div class="bank-cards nw-cards" id="nw-cards">${cards
        .map(i => {
          const b = bank(i.account),
            pays = i.account === w.amex.account && w.amex.bills.some(x => x.amount > 0.004);
          return `<div class="bank ${b.cls} ${i.amount ? '' : 'zero'} ${pays ? 'payer' : ''}"${pays ? ' title="Pays the Amex bill"' : ''}>
        <div class="bank-top"><span>${esc(b.name)}</span>${i.joint ? '<span class="joint">Joint</span>' : ''}${pays ? '<span class="bank-ok" aria-label="Pays the Amex bill">✓</span>' : ''}</div><div class="chip-ic"></div>
        <div class="bank-v" data-acc="${esc(i.account)}" data-joint="${i.joint ? 1 : 0}" data-amt="${i.amount}">${money(i.amount, { sign: false })}</div><div class="bank-n" ${i.moved ? `title="${eur(i.base, 2)} on ${fdate(live.date)}, ${signed(i.moved, 2)} since"` : ''}>${esc(i.account)}${i.moved ? ` · ${signed(i.moved, 2)}` : ''}${pays ? '<span class="bank-pays"> · pays Amex</span>' : ''}</div></div>`;
        })
        .join(
          '',
        )}</div><div class="nw-cbar" id="nw-cbar" hidden><i></i></div>${w.amex.bills.length ? `<div class="nw-ax"><span class="nw-axl">Amex</span><div>${w.amex.bills.map(b => `<div><span class="muted tiny">${today() <= b.closes ? `${b.n} purchase${b.n === 1 ? '' : 's'} so far, closes on ${sdate(b.closes)}` : `closed on ${sdate(b.closes)}`}. The bill is in Debts.</span></div>`).join('')}</div><label class="muted tiny">Paid from <select id="ax-acc"><option value="">Choose…</option>${cards.map(i => `<option value="${esc(i.account)}" ${i.account === w.amex.account ? 'selected' : ''}>${esc(i.account)}</option>`).join('')}</select></label></div>` : ''}<div id="bal-form"></div></div>
    <div class="card" data-s="debts"><div class="card-head"><h2>Debts</h2><span class="muted tiny">${D ? fdate(D.date) : 'Nothing entered'}</span><button class="ghost small" id="debt-edit">Update debts</button></div>
      <div class="nw-dg">${loans.length ? `<div class="nw-cl"><div class="debt-dial" id="debt-dial" title="Amex and money owed to you are left out"></div><div class="gl-x"><label for="cl-in">Pay extra</label><input type="range" id="cl-in" min="0" max="500" step="10" value="${Math.min(500, payExtra)}"><b id="cl-v"></b></div></div>` : ''}<div class="nw-ds"><div><div class="eyebrow">You owe ${eur(owe)}</div><div class="nw-dl">${owed.map(debtRow).join('') + amexRow() || '<div class="empty">No debt</div>'}</div></div>
        <div>${due.length ? `<div class="eyebrow">Owed to you</div>${due.map(debtRow).join('')}` : ''}<div class="nw-net"><span>Net debt</span><b>${eur(now.debt)}</b></div></div></div></div><div id="debt-form"></div></div>
    <div class="card" data-s="goals"><div class="card-head"><h2>Hallmarks</h2></div><div class="ms-g">${carved(badges.filter(b => b.on).length, badges.length)}<div class="bg-l">${[
      ...badges,
    ]
      .sort((a, b) => a.on - b.on || b.p - a.p)
      .map(b => badgeRing(b))
      .join('')}</div></div></div>
    <div class="card hs" data-s="goals" id="health"></div>
    <div class="card" data-s="debts goals" id="goals"></div>
    <div class="card nw-fs" data-s="overview" data-fd="det"><h2>History</h2>
      ${fold(
        'pos',
        'Month by month',
        `${curve.length} months`,
        `<div class="scroll-box"><table><thead><tr><th>Month</th><th class="r">Trading</th><th class="r">Savings</th><th class="r">Cash</th><th class="r">Net worth</th><th class="r">Change</th><th class="r">Net debt</th></tr></thead><tbody>${curve
          .map((r, i) => ({ ...r, d: i && curve[i - 1].total != null && r.total != null ? r.total - curve[i - 1].total : null }))
          .reverse()
          .map(
            r =>
              `<tr><td>${fmonth(r.month)}${r.month === lastM ? ' <span class="muted">(today)</span>' : ''}</td><td class="r">${eur(r.trading)}</td><td class="r">${eur(r.savings)}</td><td class="r">${eur(r.cash)}</td><td class="r"><b>${eur(r.total)}</b></td><td class="r ${cls(r.d)}">${signed(r.d)}</td><td class="r">${eur(r.debt)}</td></tr>`,
          )
          .join('')}</tbody></table></div>`,
      )}
      ${fold('chk', 'Bank balance checks', `${w.balances.length} checks, bank against expected`, `<div class="scroll-box"><table><thead><tr><th>Date</th><th class="r">Real</th><th class="r">Expected</th><th class="r">Gap</th></tr></thead><tbody>${w.balances.map(b => `<tr title="${esc(b.items.map(i => `${i.account}: ${eur(i.amount, 2)}`).join('\n'))}"><td>${fdate(b.date)}</td><td class="r">${eur(b.total, 2)}</td><td class="r">${eur(b.expected, 2)}</td><td class="r ${cls(b.total - (b.expected ?? b.total))}">${b.expected == null ? '–' : signed(b.total - b.expected, 2)}</td></tr>`).join('')}</tbody></table></div>`)}
      ${fold('mov', 'All movements', `${moves.length} trading, joint and other movements${w.taxes.length ? ` · ${w.taxes.map(t => `${t.year} tax reserve paid ${fdate(t.paid_date)}`).join(', ')}` : ''}`, `<div class="scroll-box">${movementsTable(moves)}</div>`)}
    </div>`;

  applyLens();
  heroBg(false, {
    pts: worth,
    label: `Net worth, and once the debts are paid, last ${worth.length} months`,
    name: r => (r.m === lastM ? 'Today' : fmonth(r.m)),
    read: r => [eur(r.v), r.w == null ? '' : `${eur(r.w)} once your debts are paid`],
    tips: r => [['Net worth', eur(r.v)], ...(r.w == null ? [] : [['After debts', eur(r.w)]])],
  });
  view.querySelectorAll('[data-t]').forEach(
    b =>
      (b.onclick = () => {
        nwTile = nwTile === b.dataset.t ? null : b.dataset.t;
        view.querySelectorAll('[data-t]').forEach(x => x.setAttribute('aria-expanded', x.dataset.t === nwTile));
        view.querySelectorAll('.nw-k').forEach(c => c.classList.toggle('show', c.dataset.k === nwTile));
      }),
  );
  view.querySelectorAll('.nw-f').forEach(
    d =>
      (d.ontoggle = () => {
        d.open ? nwOpen.add(d.dataset.f) : nwOpen.delete(d.dataset.f);
      }),
  );

  // ---- financial health: four parts of 25 points, from your own figures
  {
    const done = (byr?.months || []).filter(m => m.month < budgetNow() && m.income > 0).slice(-3),
      inc = done.reduce((t, m) => t + m.income, 0),
      saveRate = inc ? done.reduce((t, m) => t + m.net, 0) / inc : null,
      target = 0.25;
    const ys = (byr?.months || []).filter(m => m.month < budgetNow()),
      under = ys.filter(m => m.income > 0 && m.expenses <= m.income * 0.75).length;
    const yearInc = done.length ? (inc / done.length) * 12 : null,
      eqAll = now.trading + (w.unrealised || 0),
      uShare = eqAll > 0 ? (w.unrealised || 0) / eqAll : null,
      cl = x => Math.max(0, Math.min(1, x));
    const parts = [
      {
        n: 'Savings rate',
        v: saveRate == null ? null : cl(saveRate / target),
        why:
          saveRate == null
            ? 'No complete month yet'
            : `${pct(saveRate, 0)} of income kept over the last ${done.length} months, target ${pct(target, 0)}`,
      },
      {
        n: 'Debts',
        v: yearInc ? cl(1 - now.debt / yearInc) : null,
        why: yearInc ? `Net debt ${eur(now.debt)}, ${pct(now.debt / yearInc, 0)} of a year of income` : 'No income yet',
      },
      {
        n: 'Months on budget',
        v: ys.length ? under / ys.length : null,
        why: ys.length ? `${under} of ${ys.length} months within 75% of their income` : 'No complete month yet',
      },
      {
        n: 'Open losses',
        v: uShare == null ? null : cl(1 - uShare / 0.65),
        why: uShare == null ? 'No trading equity' : `Open loss ${pct(uShare, 0)} of equity; alert at 65%`,
      },
    ].filter(p => p.v != null);
    const score = parts.length ? Math.round((parts.reduce((t, p) => t + p.v, 0) / parts.length) * 100) : null,
      tone = score >= 70 ? 'pos' : 'warn';
    const box = $('#health');
    if (box) {
      if (score == null) box.remove();
      else {
        const n = 24,
          arc = Array.from({ length: n }, (_, i) => {
            const t = Math.PI * (1 + i / (n - 1)),
              c = Math.cos(t),
              s2 = Math.sin(t);
            return `<line x1="${(100 + 64 * c).toFixed(1)}" y1="${(96 + 64 * s2).toFixed(1)}" x2="${(100 + 84 * c).toFixed(1)}" y2="${(96 + 84 * s2).toFixed(1)}" class="${i < Math.round((score / 100) * n) ? 'f' : ''}"/>`;
          }).join('');
        box.innerHTML = `<div class="card-head"><h2>In working order</h2><span class="muted tiny">${TAP === 'tap' ? 'Tap' : 'Click'} the gauge for the details</span></div>
        <button class="hs-g ${tone}" type="button" aria-expanded="false"><svg viewBox="0 0 200 104" aria-hidden="true">${arc}</svg><b>${score}</b><span>out of 100</span></button>
        <div class="hs-l" hidden>${parts.map(p => `<div title="${esc(p.why)}"><span>${p.n}</span><i><u style="width:${(p.v * 100).toFixed(0)}%" class="${p.v >= 0.7 ? 'pos' : 'warn'}"></u></i><b>${Math.round(p.v * 25)}/25</b><small class="muted">${esc(p.why)}</small></div>`).join('')}</div>`;
        const g = box.querySelector('.hs-g'),
          l = box.querySelector('.hs-l');
        g.onclick = () => {
          l.hidden = !l.hidden;
          g.setAttribute('aria-expanded', String(!l.hidden));
        };
      }
    }
  }

  // ---- goals: savings on the left, end of the debts on the right
  const G = w.goals,
    monthsTo = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  const saveGoals = async (g, msg) => {
    await api('goals', { method: 'PUT', body: g });
    toast(msg);
    const y = scrollY;
    await render();
    scrollTo(0, y);
  };
  const drawDial = st => {
    const el = $('#debt-dial');
    if (!el) return;
    debtDial(el, full, left, st);
    $('#cl-v').textContent = payExtra ? `+${eur(payExtra)}/mo` : '€0/mo';
  };
  const drawLoans = () => {
    const a = payoff(loans, D.date, 0),
      b = payoff(loans, D.date, payExtra),
      on = payExtra > 0,
      ends = a.filter(l => l.end),
      last = r =>
        r
          .filter((l, i) => a[i].end)
          .map(l => l.end)
          .sort()
          .at(-1),
      sum = r => r.reduce((t, l, i) => t + (a[i].end ? l.interest : 0), 0);
    drawDial(b);
    const e0 = last(a),
      e1 = last(b),
      won = e0 ? monthsTo(e1, e0) : 0;
    const less = Math.max(0, sum(a) - sum(b));
    $('#gl-sum').innerHTML = !e0
      ? '<span class="muted">Add the monthly payments</span>'
      : `<b title="Last loan paid off. Debts without a payment are left out.">${fmonth(e1)}</b>${won > 0 ? `<span class="nw-pill up">−${won} months</span>` : ''}<span class="${on ? 'pos' : 'muted'}" title="Estimate${on ? ', compared with no extra' : ''}">${on ? `−${eur(less)} interest` : a.some(l => l.end && !l.rateKnown) ? '<i class="lime">rates missing</i>' : `${eur(sum(a))} interest left`}</span>`;
    // the end of each loan, on its own line
    a.forEach((l, i) => {
      const k = b[i],
        el = view.querySelector(`[data-end="${CSS.escape(l.label)}"]`);
      if (!el) return;
      const end = on ? k.end : l.end,
        gain = on && l.end && k.end ? monthsTo(k.end, l.end) : 0,
        row = el.closest('.nw-d');
      el.className = 'nd-e' + (end ? '' : ' lime');
      el.innerHTML = `${gain > 0 ? `<small class="pos">−${gain} mo</small> ` : ''}${end ? fmonth(end) : l.pay ? 'never ends' : 'payment missing'}`;
      if (!PHONE.matches)
        row.onmousemove = e =>
          showTip(
            e,
            `<b>${esc(l.label)}</b>` +
              tipLine('', 'Per month', l.pay ? (l.known ? '' : '≈ ') + eur(l.pay) : '–') +
              tipLine('', 'Yearly rate', l.rateKnown ? pct(l.rate * 12, 1) + (G.loans[l.label]?.rate != null ? '' : ' est.') : '–') +
              (on ? tipLine('', 'Without the extra', l.end ? fmonth(l.end) : '–') : ''),
          );
      row.onmouseleave = hideTip;
      row.onclick = e => {
        if (e.target.closest('input, button, form')) return;
        const o = owed.find(x => x.label === l.label),
          s = openSheet(
            `<div class="sh-h"><i class="ci" style="--c:var(--accent)">${icon('loan')}</i><b>${esc(l.label)}</b></div><div class="sh-v">${ct(eur(l.remaining, 2))}</div>${o?.full ? `<div class="nw-bar"><i style="width:${Math.max(0, (1 - l.remaining / o.full) * 100).toFixed(1)}%"></i></div>` : ''}<div class="sh-r">${o?.full ? shRow('Repaid', `${pct(Math.max(0, 1 - l.remaining / o.full), 0)} of ${eur(o.full)}`) : ''}${shRow('Per month', l.pay ? (l.known ? '' : '≈ ') + eur(l.pay, 2) : '<span class="lime">missing</span>')}${shRow('Yearly rate', l.rateKnown ? pct(l.rate * 12, 1) : '<span class="lime">missing</span>')}${shRow('Ends', l.end ? fmonth(l.end) : '–')}${on && k.end && l.end ? shRow('With the extra', fmonth(k.end)) : ''}</div>${shActs(
              [
                ['edit', 'Amount left', A_EDIT[2]],
                ['pay', 'Payment, rate', ICONS.loan],
              ],
            )}`,
            l.label,
          );
        s.onclick = c => {
          const a = c.target.closest('[data-a]')?.dataset.a;
          if (!a) return;
          closeSheet();
          const b = $(a === 'edit' ? '#debt-edit' : '#gl-edit');
          if (!PHONE.matches || a === 'pay') b?.scrollIntoView({ block: 'center' });
          b?.click();
        };
      };
    });
  };
  const drawGoals = () => {
    if (!G) {
      $('#goals').innerHTML = '<h2>Savings goals</h2><div class="empty">Restart Ledger to use the goals</div>';
      return;
    }
    // the savings balance fills the goals in date order; pace = average change of the balance over the last 3 months
    const base = hist.at(-4),
      pace = base ? (now.savings - base.savings) / 3 : 0,
      list = G.savings.map((g, i) => ({ ...g, i })).sort((a, b) => a.date.localeCompare(b.date));
    let pot = Math.max(0, now.savings),
      due = 0;
    const rows = list
      .map(g => {
        const got = Math.min(pot, g.amount);
        pot -= got;
        due += g.amount;
        const left = g.amount - got,
          n = Math.max(0, monthsTo(month, g.date)),
          done = left < 0.5,
          ok = now.savings + pace * n >= due - 0.5;
        const [tone, word] = done
          ? ['up', 'Reached']
          : g.date < today()
            ? ['dn', 'Date passed']
            : ok
              ? ['up', 'On track']
              : ['dn', 'Behind'];
        return `<div class="gl-g"><div><b>${esc(g.name)}</b><span class="nw-pill ${tone}">${word}</span><button class="icon" data-del="${g.i}" title="Delete this goal" aria-label="Delete ${esc(g.name)}">✕</button></div><div class="nw-bar"><i style="width:${((got / g.amount) * 100).toFixed(1)}%"></i></div>
        <div class="muted tiny"><span>${pct(got / g.amount, 0)} of ${eur(g.amount)} · ${fdate(g.date)}</span><span>${done || g.date < today() ? '' : `${eur(left / Math.max(1, n))}/mo`}</span></div></div>`;
      })
      .join('');
    $('#goals').innerHTML = `<div class="card-head"><h2>Savings goals</h2></div><div class="gl-cols"><div>
        <div class="gl-top"><div class="eyebrow">Savings</div><button class="ghost small" id="gl-new">+ Add</button></div>${rows ? `<div title="${eur(now.savings)} saved, filling the nearest date first. Pace: ${signed(pace)} a month over the last 3 months.">${rows}</div>` : `<div id="gl-none">${emptyCard('goal', 'No savings goal yet', 'goal', 'Add a goal')}</div>`}
        <form class="gl-add" id="gl-add" hidden><label class="field">Goal<input name="name" maxlength="60" placeholder="Name" required></label><label class="field">Amount (€)<input name="amount" inputmode="decimal" required></label><label class="field">By<input type="date" name="date" min="${today()}" required></label><button>Add</button></form></div>
      <div>${
        loans.length
          ? `<div class="gl-top"><div class="eyebrow" title="Estimate from the ${fdate(D.date)} statement">End of the debts</div><button class="ghost small" id="gl-edit">Payments and rates</button></div><div class="gl-sum" id="gl-sum"></div>
        <div class="gl-x" title="Goes to the highest rate first, then to the next debt. Check the early repayment terms of each loan."><label for="gl-in">Pay extra</label><input type="range" id="gl-rg" min="0" max="500" step="10" value="${Math.min(500, payExtra)}" aria-label="Extra per month"><span><input id="gl-in" inputmode="decimal" value="${payExtra || ''}" placeholder="0" aria-label="Extra per month in euros"> €/mo</span></div>
        `
          : '<div class="eyebrow">End of the debts</div><p class="muted tiny">No debt</p>'
      }</div></div>`;
    $('#gl-new').onclick = () => {
      const f = $('#gl-add');
      f.hidden = !f.hidden;
      if (!f.hidden) f.elements.name.focus();
    };
    $('#gl-add').onsubmit = async e => {
      e.preventDefault();
      const f = formData(e.target),
        b = e.target.querySelector('button');
      b.disabled = true;
      try {
        await saveGoals({ ...G, savings: [...G.savings, { name: f.name, amount: clean(f.amount), date: f.date }] }, 'Goal added');
      } catch (err) {
        b.disabled = false;
        toast(err.message);
      }
    };
    $('#goals')
      .querySelectorAll('[data-del]')
      .forEach(
        b =>
          (b.onclick = async () => {
            const g = G.savings[+b.dataset.del],
              was = G;
            try {
              await saveGoals({ ...G, savings: G.savings.filter(x => x !== g) }, 'Goal deleted');
              toast('Goal deleted', () => saveGoals(was, 'Goal back'));
            } catch (err) {
              toast(err.message);
            }
          }),
      );
    if (!loans.length) return;
    const setExtra = v => {
      payExtra = v;
      localStorage.setItem('payExtra', v);
      for (const id of ['#gl-rg', '#cl-in']) $(id).value = Math.min(500, v);
      drawLoans();
    };
    $('#cl-in').oninput = e => {
      $('#gl-in').value = +e.target.value || '';
      setExtra(+e.target.value);
    };
    $('#gl-in').oninput = e => {
      const v = Number(clean(e.target.value));
      if (v >= 0) {
        $('#gl-rg').value = Math.min(500, v);
        setExtra(v);
      }
    };
    $('#gl-rg').oninput = e => {
      $('#gl-in').value = +e.target.value || '';
      setExtra(+e.target.value);
    };
    $('#gl-edit').onclick = () => {
      const box =
        openPanel(`<div class="drawer-head"><div><div class="eyebrow">Goals</div><h2>Payments and rates</h2></div><button class="icon close" title="Close (Esc)" onclick="closePanel()">✕</button></div>
        <form class="form np">${loans
          .map((l, i) => {
            const t = G.loans[l.label] || {};
            return `<label class="field">${esc(l.label)}, per month (€)<input name="p${i}" inputmode="decimal" value="${t.pay ?? ''}" placeholder="${l.pay || 'none'}"></label><label class="field">Yearly rate (%)<input name="r${i}" inputmode="decimal" value="${t.rate ?? ''}" placeholder="${l.rateKnown ? (l.rate * 1200).toFixed(1) : 'unknown'}"></label>`;
          })
          .join('')}<button class="wide">Save</button></form>
        <p class="muted tiny">Leave a field empty to keep the estimate shown in grey: the payment comes from Budget, the rate from what your payments did not repay between the last two statements.</p>`);
      const f = box.querySelector('form');
      f.onsubmit = async e => {
        e.preventDefault();
        const v = formData(f),
          m = { ...G.loans };
        loans.forEach((l, i) => {
          m[l.label] = { pay: clean(v['p' + i]), rate: clean(v['r' + i]) };
        });
        try {
          await saveGoals({ ...G, loans: m }, 'Payments saved');
          closePanel();
        } catch (err) {
          toast(err.message);
        }
      };
    };
    onWidth($('#debt-dial'), drawLoans);
  };
  drawGoals();

  // ---- chart and changes for the chosen figure, by month or by day
  let daily = null;
  const monthEnd = m => {
    if (m === month) return today();
    const [y, mm] = m.split('-').map(Number);
    return `${m}-${new Date(y, mm, 0).getDate()}`;
  };
  const draw = async () => {
    const step = nwStep,
      day = step === 'day';
    if (day && !daily) {
      try {
        daily = await api('wealth/daily');
      } catch (e) {
        toast(e.message);
        return;
      }
      if (current !== 'patrimoine' || nwStep !== step || !$('#nw-chart')) return;
    }
    const k = nwSeries,
      all = day ? daily : curve.map(r => ({ ...r, date: monthEnd(r.month) })),
      rows = all.slice(-NW_RANGES[step][nwRange[step]]),
      vals = rows.map(r => r[k] ?? null),
      [name, color] = NW_SERIES[k];
    $('#nw-r').innerHTML = Object.keys(NW_RANGES[step])
      .map(r => `<button data-r="${r}" class="${r === nwRange[step] ? 'on' : ''}">${r}</button>`)
      .join('');
    $('#nw-note').hidden = !day || !['total', 'cash', 'all'].includes(k);
    $('#nw-key').hidden = k !== 'all';
    $('#nw-day').hidden = true;
    const before = all[all.length - rows.length - 1] || null;
    if (k === 'all') {
      nwDecor(stackChart($('#nw-chart'), rows, !day), rows, before, 'total', day);
      return;
    }
    const chart = wealthChart($('#nw-chart'), {
      x: rows.map(r => r.date),
      values: vals,
      name,
      color: ['total', 'trading'].includes(k) ? 'var(--accent)' : color,
      months: !day,
      ahead: !day && lastM > month,
    });
    nwDecor(chart, rows, before, k, day);
  };
  // under the chart, one tile per point, right below it: green = better, red = worse (for debts, less is better); text when wide enough.
  // Behind the chart, each month is lightly green or red as the figure rose or fell. A click on a point or a tile shows what moved.
  const nwDecor = (chart, rows, before, k, day) => {
    const strip = $('#nw-tiles'),
      el = $('#nw-chart');
    if (!strip) return;
    strip.innerHTML = '';
    strip.onclick = null;
    if (!chart || !rows.length) return;
    const box = el.firstChild,
      ts = chart.timeScale(),
      good = d => (k === 'debt' ? d < 0 : d > 0),
      val = r => r?.[k] ?? null;
    const deltas = rows.map((r, i) => {
      const p = i ? rows[i - 1] : before;
      return val(r) != null && val(p) != null ? val(r) - val(p) : null;
    });
    const months = [];
    rows.forEach((r, i) => {
      const m = r.date.slice(0, 7);
      if (months.at(-1)?.m === m) months.at(-1).b = i;
      else months.push({ m, a: i, b: i });
    });
    months.forEach((g, j) => {
      const end = val(rows[g.b]),
        start = j ? val(rows[months[j - 1].b]) : val(before);
      g.d = end != null && start != null ? end - start : null;
    });
    const band = document.createElement('div');
    band.className = 'nw-band';
    box.prepend(band);
    const place = () => {
      if (!box.isConnected || !liveCharts.has(chart)) return;
      const X = i => ts.timeToCoordinate(rows[i].date),
        xs = rows.map((_, i) => X(i)),
        seen = xs.map((x, i) => [x, i]).filter(([x]) => x != null);
      const gap = seen.length > 1 ? (seen.at(-1)[0] - seen[0][0]) / (seen.at(-1)[1] - seen[0][1]) : 60,
        plot = box.clientWidth - (chart.priceScale('right').width() || 0);
      band.style.height = box.clientHeight - (ts.height() || 0) + 'px';
      band.innerHTML = months
        .map(g => {
          if (g.d == null || Math.abs(g.d) < 1 || xs[g.a] == null) return '';
          const l = Math.max(0, xs[g.a] - gap / 2),
            r = Math.min(plot, xs[g.b] + gap / 2);
          return r > l ? `<i class="${good(g.d) ? 'up' : 'down'}" style="left:${l.toFixed(1)}px;width:${(r - l).toFixed(1)}px"></i>` : '';
        })
        .join('');
      const vis = seen.filter(([x]) => x > -gap && x < plot + gap),
        max = Math.max(1, ...vis.map(([, i]) => Math.abs(deltas[i] || 0))),
        wide = gap >= 46,
        // in thousands when the whole amount would be cut
        amt = d => (gap < 62 && !quiet && Math.abs(d) >= 999.5 ? `${d < 0 ? '−' : '+'}€${num(Math.abs(d) / 1000, 1)}k` : signed(d));
      strip.classList.toggle('thin', !wide);
      strip.innerHTML = vis
        .map(([x, i]) => {
          const r = rows[i],
            d = deltas[i],
            flat = d == null || Math.abs(d) < 1,
            when = day ? fdate(r.date) : fmonth(r.date.slice(0, 7)),
            mo = MON[+r.date.slice(5, 7) - 1];
          return `<button type="button" data-i="${i}" title="${esc(NW_SERIES[k][0])}, ${when}: ${d == null ? '–' : signed(d)}" style="left:${(x - gap / 2 + 1).toFixed(1)}px;width:${Math.max(2, gap - 2).toFixed(1)}px${flat ? '' : `;background:color-mix(in srgb, ${good(d) ? 'var(--accent)' : 'var(--crit)'} ${Math.round(14 + 46 * Math.sqrt(Math.abs(d) / max))}%, transparent)`}">${wide ? `<b>${d == null ? '–' : flat ? '=' : amt(d)}</b>` : ''}</button>`;
        })
        .join('');
    };
    place();
    requestAnimationFrame(place);
    setTimeout(place, 320);
    ts.subscribeVisibleLogicalRangeChange(place);
    new ResizeObserver(() => setTimeout(place, 60)).observe(box); // full screen: once the curve has taken its new width
    strip.onclick = e => {
      const b = e.target.closest('[data-i]');
      if (b) nwDay(rows, +b.dataset.i, before, day);
    };
    chart.subscribeClick(p => {
      if (p.time == null) return;
      const i = rows.findIndex(r => r.date === timeKey(p.time));
      if (i >= 0) nwDay(rows, i, before, day);
    });
  };
  // what moved on that day (or in that month): each part's change, the trading P/L, then the transactions, biggest first
  const nwDay = async (rows, i, before, day) => {
    const r = rows[i],
      p = i ? rows[i - 1] : before,
      out = $('#nw-day');
    if (!out) return;
    const from = day ? r.date : r.date.slice(0, 7) + '-01',
      when = day ? fdate(r.date) : fmonth(r.date.slice(0, 7));
    out.hidden = false;
    out.innerHTML = `<div class="nd-h"><b>${when}</b></div><div class="empty">Loading…</div>`;
    const M = r.date.slice(0, 7),
      late = !day && M > '2026-12',
      start = late ? `${addMonths(M, -1)}-24` : from; // the budget month
    let mv;
    try {
      mv = await api(`wealth/moves?from=${start}&to=${r.date > today() ? today() : r.date}`);
    } catch (e) {
      out.innerHTML = `<div class="empty">${esc(e.message)}</div>`;
      return;
    }
    if (out.hidden) return;
    if (!day && M >= '2026-12') {
      mv = { trades: mv.trades.filter(t => t.date.slice(0, 7) === M), entries: mv.entries.filter(e => budgetMonthOf(e.date) === M) };
    }
    const d = key => (p && r[key] != null && p[key] != null ? r[key] - p[key] : null),
      net = mv.trades.reduce((a, t) => a + t.dep - t.cw - t.pw, 0),
      pl = d('trading') != null ? d('trading') - net : null;
    const parts = ['trading', 'savings', 'cash', 'debt'].map(key => [key, d(key)]).filter(([, v]) => v != null && Math.abs(v) >= 1);
    const list = [
      ...mv.trades.flatMap(t =>
        [
          ['Deposit to trading', t.dep],
          ['Capital withdrawn', -t.cw],
          ['Profit withdrawn', -t.pw],
        ]
          .filter(([, v]) => v)
          .map(([n, v]) => ({ date: t.date, name: n, sub: 'Trading account', v })),
      ),
      ...mv.entries.map(e => ({
        date: e.date,
        name: e.label || cat(e.category),
        sub: `${e.label ? cat(e.category) + ' · ' : ''}${e.account}${e.account === 'Amex' ? ', paid at month end' : ''}`,
        v: -e.mine,
      })),
    ].sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    const top = day ? 40 : 12,
      tot = total =>
        total == null ? '' : `<span class="nd-t">Net worth <b class="${total >= 0 ? 'pos' : 'neg'}">${signed(total)}</b></span>`;
    out.innerHTML = `<div class="nd-h"><b>${when}</b>${tot(d('total'))}<button type="button" class="ghost small" data-x aria-label="Close">×</button></div>
      <div class="nd-p">${parts.map(([key, v]) => `<span><i style="--c:${NW_SERIES[key][1]}"></i>${NW_SERIES[key][0]} <b class="${(key === 'debt' ? v < 0 : v > 0) ? 'pos' : 'neg'}">${signed(v)}</b></span>`).join('')}${pl != null && Math.abs(pl) >= 1 ? `<span class="nd-pl">Trading P/L <b class="${pl > 0 ? 'pos' : 'neg'}">${signed(pl)}</b></span>` : ''}</div>
      <div class="nd-l">${
        list
          .slice(0, top)
          .map(
            x =>
              `<div><span>${esc(x.name)}<small class="muted">${day ? '' : sdate(x.date) + ' · '}${esc(x.sub)}</small></span><b class="${x.v > 0 ? 'pos' : ''}">${signed(x.v, 2)}</b></div>`,
          )
          .join('') || '<div class="empty">No transaction</div>'
      }</div>
      ${list.length > top ? `<p class="muted tiny">The ${top} biggest of ${list.length} moves</p>` : ''}`;
    out.querySelector('[data-x]').onclick = () => {
      out.hidden = true;
    };
    out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  // All: trading, then savings, then cash stacked on top (the top edge is the net worth); debts, not stacked, as a dotted line
  // by month: one stacked bar per month; by day: stacked areas. A click on the legend hides or shows a layer.
  const stackChart = (el, rows, bars) => {
    const ALL = ['trading', 'savings', 'cash'],
      P = ALL.filter(p => !nwHide.has(p)),
      sum = (r, n) => P.slice(0, n).reduce((a, p) => a + Math.max(0, r[p] ?? 0), 0);
    const parts = P.map((p, n) => ({
      name: NW_SERIES[p][0],
      color: NW_SERIES[p][1],
      ...(bars ? { bar: true } : { area: true, fill: 0.94, edge: '#171513', zero: true }),
      noLast: true,
      values: rows.map(r => Math.round(sum(r, n + 1) * 100) / 100),
      raw: rows.map(r => r[p] ?? null),
    })).reverse();
    const debt = nwHide.has('debt')
      ? []
      : [{ name: 'Net debt', color: NW_SERIES.debt[1], dotted: true, noLast: true, values: rows.map(r => r.debt ?? null) }];
    const key = $('#nw-key');
    key.innerHTML =
      [...ALL.map(p => [p, NW_SERIES[p][0], '']), ['debt', 'Net debt (not stacked)', 'dl']]
        .map(
          ([k, n, d]) =>
            `<button type="button" data-h="${k}" class="${d}${nwHide.has(k) ? ' off' : ''}" aria-pressed="${!nwHide.has(k)}" title="${nwHide.has(k) ? 'Show' : 'Hide'} ${n.replace(/ \(.*/, '')}"><i style="--c:${NW_SERIES[k][1]}"></i>${n}</button>`,
        )
        .join('') +
      `<span class="muted">${P.length === ALL.length ? `${bars ? 'Top of each bar' : 'Top edge'} = net worth` : 'Click a name to hide or show it'}</span>`;
    key.onclick = e => {
      const b = e.target.closest('[data-h]');
      if (!b) return;
      const k = b.dataset.h;
      nwHide.has(k) ? nwHide.delete(k) : nwHide.add(k);
      draw();
    };
    return lineChart(el, {
      x: rows.map(r => r.date),
      height: 335,
      nav: false,
      range: { from: rows[0].date, to: rows.at(-1).date },
      series: [...parts, ...debt],
    });
  };
  if (lens === 'overview') draw();
  routes.patrimoine.redraw = draw;
  const pick = (id, key, set) => {
    $(id).onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      set(b.dataset[key]);
      $(id)
        .querySelectorAll('button')
        .forEach(x => x.classList.toggle('on', x === b));
      draw();
    };
  };
  pick('#nw-p', 'p', v => {
    nwStep = v;
  });
  pick('#nw-s', 's', v => {
    nwSeries = v;
  });
  pick('#nw-r', 'r', v => {
    nwRange[nwStep] = v;
  });

  // accounts carousel: the bar shows where you are, only when the row scrolls
  const row = $('#nw-cards'),
    bar = $('#nw-cbar');
  if (row && bar) {
    const move = () => {
      const over = row.scrollWidth - row.clientWidth > 4;
      bar.hidden = !over;
      if (!over) return;
      const w = row.clientWidth / row.scrollWidth;
      bar.firstChild.style.width = `${w * 100}%`;
      bar.firstChild.style.marginLeft = `${(row.scrollLeft / row.scrollWidth) * 100}%`;
    };
    row.onscroll = move;
    requestAnimationFrame(move);
    new ResizeObserver(move).observe(row);
  }
  // Savings: put money in or take it out, a PS entry in Budget
  view.querySelectorAll('[data-save]').forEach(
    b =>
      (b.onclick = async () => {
        const sign = Number(b.dataset.save),
          meta = await api('budget/meta'),
          def = meta.accounts.includes(w.amex.account) ? w.amex.account : meta.accounts[0];
        const box =
            openPanel(`<div class="ed"><div class="drawer-head"><div><div class="eyebrow">Savings</div><h2>${sign > 0 ? 'Put into savings' : 'Take from savings'}</h2></div><button class="icon close" title="Close" aria-label="Close" onclick="closePanel()">✕</button></div>
      <form class="form" id="sv-f"><label class="field">Amount (€)<input name="amount" inputmode="decimal" required autocomplete="off"></label><label class="field">${sign > 0 ? 'From' : 'To'}<select name="account">${meta.accounts.map(a => `<option ${a === def ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label><label class="field">Date<input type="date" name="date" value="${today()}" max="${today()}"></label><button>${sign > 0 ? '↓ Put in' : '↑ Take out'}</button></form>
      <p class="muted tiny">Saved as a Savings entry in Budget.</p></div>`),
          f = box.querySelector('form');
        f.amount.focus();
        f.onsubmit = async e => {
          e.preventDefault();
          const n = Math.abs(Number(clean(f.amount.value)));
          if (!n) return toast('Invalid amount');
          try {
            await api('budget', {
              method: 'POST',
              body: { date: f.date.value, amount: sign * n, account: f.account.value, category: 'PS', label: '' },
            });
            closePanel();
            toast(sign > 0 ? `${eur(n)} put into savings` : `${eur(n)} taken from savings`);
            kpiAt = 0;
            const y = scrollY;
            await render();
            scrollTo(0, y);
          } catch (err) {
            toast(err.message);
          }
        };
      }),
  );
  const ax = $('#ax-acc');
  if (ax)
    ax.onchange = async () => {
      try {
        await api('amex', { method: 'PUT', body: { account: ax.value } });
        toast(ax.value ? `Amex bills will leave ${ax.value} on the payment day` : 'Amex account cleared');
        const y = scrollY;
        await render();
        scrollTo(0, y);
      } catch (e) {
        toast(e.message);
      }
    };

  // ---- on a phone, balances and debts are updated in a full-screen list
  const editRow = (name, tag, attrs, value, minus) =>
    `<div class="ed-r"><label><span>${esc(name)}</span>${tag ? `<small>${esc(tag)}</small>` : ''}</label>${minus ? '<button type="button" class="ed-pm" title="Change the sign" aria-label="Change the sign">±</button>' : ''}<input inputmode="decimal" enterkeyhint="done" autocomplete="off" aria-label="${esc(name)}${tag ? ' ' + esc(tag) : ''}" value="${value}" ${attrs}></div>`;
  const editPanel = (title, html, foot, save) => {
    const box = openPanel(
        `<div class="ed"><div class="drawer-head"><div><div class="eyebrow">Wealth</div><h2>${title}</h2></div><button class="icon close" title="Close" aria-label="Close" onclick="closePanel()">✕</button></div><form>${html}<div class="ed-go">${foot}<button class="qk-go">Save</button></div></form></div>`,
      ),
      form = box.querySelector('form');
    box.scrollTop = 0;
    form.addEventListener('focusin', e => {
      if (e.target.matches('.ed-r input')) setTimeout(() => e.target.select(), 0);
    });
    form.addEventListener('click', e => {
      const r = e.target.closest('.ed-r');
      if (!r || e.target.matches('input, select')) return;
      const i = r.querySelector('.ed-v') || r.querySelector('input');
      if (!i) return;
      if (e.target.closest('.ed-pm')) {
        const v = i.value.trim();
        i.value = v.startsWith('-') ? v.slice(1) : '-' + v;
        i.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (e.target !== i) i.focus();
    });
    form.onsubmit = async e => {
      e.preventDefault();
      const b = form.querySelector('.qk-go');
      if (b.disabled) return;
      b.disabled = true;
      try {
        const msg = await save(form);
        closePanel();
        toast(msg);
        const y = scrollY;
        await render();
        scrollTo(0, y);
      } catch (err) {
        b.disabled = false;
        toast(err.message);
      }
    };
    return form;
  };
  const noted = w.joint[0]
    ? `<p class="muted tiny" id="jd-last">Last one noted: ${w.joint[0].person === 'me' ? 'me' : 'Partner'} ${eur(w.joint[0].amount)}, ${fdate(w.joint[0].date)}. Only add newer ones.</p>`
    : ''; // a deposit already added in Joint must not be typed twice
  const phoneBalances = () => {
    const read = f => {
      const v = formData(f);
      return {
        date: v.date,
        depositMe: clean(v.depositMe),
        depositOther: clean(v.depositOther),
        items: [...f.querySelectorAll('[data-acc]')].map(i => ({
          account: i.dataset.acc,
          joint: i.dataset.joint === '1',
          amount: clean(i.value),
        })),
      };
    };
    const form = editPanel(
      'Update balances',
      `<p class="muted tiny">Enter what each bank app shows now.</p>${cards.map(i => editRow(bank(i.account).name, i.account, `data-acc="${esc(i.account)}" data-joint="${i.joint ? 1 : 0}"`, i.amount, true)).join('')}
      <div class="ed-r"><label for="ed-date"><span>Date</span></label><input type="date" id="ed-date" name="date" value="${today()}" min="${lastBal.date}" max="${today()}" required></div>
      ${cards.some(i => i.joint) ? `<details class="nw-f"><summary><b>New joint deposits</b></summary>${noted}${editRow('Me', '', 'name="depositMe" placeholder="0"', '')}${editRow('Partner', '', 'name="depositOther" placeholder="0"', '')}</details>` : ''}`,
      '<p class="muted tiny" id="ed-prev"></p>',
      async f => {
        const c = await api('balances', { method: 'POST', body: read(f) });
        return `Balances saved · Cash correction ${eur(c.regul, 2)}`;
      },
    );
    let n = 0;
    const preview = async () => {
      const k = ++n,
        p = $('#ed-prev');
      let t;
      try {
        const c = await api('balances/preview', { method: 'POST', body: read(form) });
        t = `Cash <b>${eur(c.total, 2)}</b> · expected ${eur(c.expected, 2)}<br>Cash correction ${fmonth(c.month)}: <b>${c.regul < 0 ? '+' + eur(-c.regul, 2) + ' income' : eur(c.regul, 2) + ' spending'}</b>`;
      } catch (e) {
        t = esc(e.message);
      }
      if (k === n && p.isConnected) p.innerHTML = t;
    };
    form.oninput = preview;
    preview();
  };
  const phoneDebts = () => {
    const row = i =>
      `<div class="ed-r"><div class="ed-l"><span>${esc(i.label)}</span><small>of <input class="ed-f" inputmode="decimal" enterkeyhint="done" autocomplete="off" aria-label="${esc(i.label)}, amount at the start" placeholder="start" value="${i.full ?? ''}"></small></div><input class="ed-v" inputmode="decimal" enterkeyhint="done" autocomplete="off" aria-label="${esc(i.label)} remaining" value="${Math.abs(i.remaining)}" data-debt="${esc(i.label)}" data-sign="${Math.sign(i.remaining) || 1}"></div>`;
    editPanel(
      'Update debts',
      `<p class="muted tiny">Enter what is left to repay, and under the name the amount at the start. At 0, the debt leaves the list.</p>${owed.length ? `<div class="eyebrow">You owe</div>${owed.map(row).join('')}` : ''}${due.length ? `<div class="eyebrow">Owed to you</div>${due.map(row).join('')}` : ''}
      <div class="ed-r"><label for="ed-date"><span>Date</span></label><input type="date" id="ed-date" name="date" value="${today()}" ${D ? `min="${D.date}"` : ''} max="${today()}" required></div>
      <details class="nw-f"><summary><b>Add a debt</b></summary><div class="ed-r"><label for="ed-name"><span>Name</span></label><input id="ed-name" name="name" maxlength="60" autocomplete="off"></div>${editRow('Amount', '', 'name="amount" placeholder="0"', '')}<div class="ed-r"><label for="ed-kind"><span>Type</span></label><select id="ed-kind" name="kind"><option value="1">I owe it</option><option value="-1">Owed to me</option></select></div></details>`,
      '',
      async form => {
        const f = formData(form),
          items = [...form.querySelectorAll('[data-debt]')].map(i => {
            const v = clean(i.value);
            return {
              name: debtName(i.dataset.debt, i.closest('.ed-r').querySelector('.ed-f').value),
              remaining: v === '' ? '' : Number(v) * +i.dataset.sign,
            };
          }),
          extra = clean(f.amount),
          name = (f.name || '').trim().replace(/[()]/g, '');
        if (name || extra) items.push({ name: name ? `${name} (${extra})` : '', remaining: extra === '' ? '' : Number(extra) * +f.kind });
        await api('debts', { method: 'POST', body: { date: f.date, items } });
        return 'Debts saved';
      },
    );
  };

  // ---- update the balances
  $('#bal-edit').onclick = () => {
    if (PHONE.matches) return phoneBalances();
    $('#bal-edit').hidden = true;
    view.querySelectorAll('.bank-v').forEach(v => {
      v.innerHTML = `<input inputmode="decimal" aria-label="${esc(v.dataset.acc)} balance" value="${v.dataset.amt}">`;
      v.closest('.bank').classList.remove('zero');
    });
    $('#bal-form').innerHTML =
      `<form class="form bal-form"><label class="field">Date<input type="date" name="date" value="${today()}" min="${lastBal.date}" max="${today()}" required></label>
      <label class="field">New joint deposits, me (€)<input name="depositMe" inputmode="decimal" size="8" placeholder="0"></label>
      <label class="field">New joint deposits, Partner (€)<input name="depositOther" inputmode="decimal" size="8" placeholder="0"></label>
      <button>Save balances</button><button type="button" class="ghost" id="bal-cancel">Cancel</button></form>${noted}<p class="muted" id="bal-prev"></p>`;
    const form = $('#bal-form form'),
      read = () => {
        const f = formData(form);
        return {
          date: f.date,
          depositMe: clean(f.depositMe),
          depositOther: clean(f.depositOther),
          items: [...view.querySelectorAll('.bank-v')].map(v => ({
            account: v.dataset.acc,
            joint: v.dataset.joint === '1',
            amount: clean(v.querySelector('input').value),
          })),
        };
      };
    let n = 0;
    const preview = async () => {
      const k = ++n,
        p = $('#bal-prev');
      try {
        const c = await api('balances/preview', { method: 'POST', body: read() });
        if (k === n && p.isConnected)
          p.innerHTML = `Cash <b>${eur(c.total, 2)}</b> · expected from your transactions ${eur(c.expected, 2)} · <b>Cash correction ${fmonth(c.month)}: ${c.regul < 0 ? '+' + eur(-c.regul, 2) + ' income' : eur(c.regul, 2) + ' spending'}</b> · your joint share ${pct(c.share, 1)}`;
      } catch (e) {
        if (k === n && p.isConnected) p.textContent = e.message;
      }
    };
    $('#bal-form').oninput = preview;
    view.querySelector('.bank-cards').oninput = preview;
    $('#bal-cancel').onclick = () => render();
    view.querySelector('.bank-cards').onkeydown = e => {
      if (e.key === 'Enter') form.requestSubmit();
      if (e.key === 'Escape') render();
    };
    form.onsubmit = async e => {
      e.preventDefault();
      const b = form.querySelector('button');
      if (b.disabled) return;
      b.disabled = true;
      try {
        const c = await api('balances', { method: 'POST', body: read() });
        toast(`Balances saved · Cash correction ${eur(c.regul, 2)}`);
        await render();
      } catch (err) {
        b.disabled = false;
        toast(err.message);
      }
    };
    preview();
    const i = view.querySelector('.bank-v input');
    i.focus({ preventScroll: true });
    i.select();
  };

  // ---- update the debts: what is left on each, saved as a new statement
  $('#debt-edit').onclick = () => {
    if (PHONE.matches) return phoneDebts();
    $('#debt-edit').hidden = true;
    view.querySelectorAll('.nw-d').forEach(d => {
      d.querySelector('.nw-dv').innerHTML =
        `<input inputmode="decimal" aria-label="${esc(d.dataset.name)} remaining" value="${d.dataset.v}"> of <input inputmode="decimal" class="nw-df" aria-label="${esc(d.dataset.name)}, amount at the start" placeholder="start" value="${debtOf({ name: d.dataset.name }).full ?? ''}">`;
    });
    $('#debt-form').innerHTML =
      `<form class="form bal-form"><label class="field">Date<input type="date" name="date" value="${today()}" max="${today()}" required></label>
      <label class="field">New debt (optional)<input name="name" size="14" placeholder="Name"></label><label class="field">Amount (€)<input name="amount" inputmode="decimal" size="8" placeholder="0"></label>
      <label class="field">Type<select name="kind"><option value="1">I owe it</option><option value="-1">Owed to me</option></select></label>
      <button>Save debts</button><button type="button" class="ghost" id="debt-cancel">Cancel</button></form><p class="muted tiny">Enter what is left to repay. At 0, the debt leaves the list.</p>`;
    const form = $('#debt-form form');
    $('#debt-cancel').onclick = () => render();
    view.querySelector('.nw-ds').onkeydown = e => {
      if (e.key === 'Enter') form.requestSubmit();
      if (e.key === 'Escape') render();
    };
    form.onsubmit = async e => {
      e.preventDefault();
      const b = form.querySelector('button'),
        f = formData(form);
      if (b.disabled) return;
      b.disabled = true;
      const list = [...view.querySelectorAll('.nw-d')].map(d => {
        const t = debtOf({ name: d.dataset.name }),
          v = clean(d.querySelector('input').value);
        return { name: debtName(t.label, d.querySelector('.nw-df').value), remaining: v === '' ? '' : Number(v) * +d.dataset.sign };
      });
      const extra = clean(f.amount);
      if ((f.name || '').trim() || extra)
        list.push({
          name: (f.name || '').trim() ? `${f.name.trim().replace(/[()]/g, '')} (${extra})` : '',
          remaining: extra === '' ? '' : Number(extra) * +f.kind,
        });
      try {
        await api('debts', { method: 'POST', body: { date: f.date, items: list } });
        toast('Debts saved');
        const y = scrollY;
        await render();
        scrollTo(0, y);
      } catch (err) {
        b.disabled = false;
        toast(err.message);
      }
    };
    const i = view.querySelector('.nw-d input') || form.elements.name;
    i.focus({ preventScroll: true });
    i.select();
  };
  if (lens === 'goals') {
    let pot = Math.max(0, now.savings);
    const on = badges.filter(b => b.on).map(b => b.name),
      saved = (G?.savings || [])
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .filter(g => (pot -= g.amount) > -0.5)
        .map(g => g.name),
      l = newlyDone([...on, ...saved], true);
    if (l.length) celebrate(l, l.some(x => on.includes(x)) ? Math.min(5, Math.round((on.length / badges.length) * 5)) : 0);
  }
};

// ──────────────────────────────────────────────────────────────────────────
// 16. Plus500
// ──────────────────────────────────────────────────────────────────────────
routes.plus500 = async function plus500() {
  const p = await api('plus500');
  if (current !== 'plus500') return;
  const total = p.byInstrument.reduce((a, r) => a + r.net, 0),
    n = p.byInstrument.reduce((a, r) => a + r.n, 0),
    wins = p.byInstrument.reduce((a, r) => a + r.wins, 0);
  view.innerHTML = `
    <div class="head"><div><h1>Plus500 history</h1><p class="sub">Closed positions imported from Plus500 statements</p></div></div>
    <div class="grid g3">
      <div class="card tile"><div class="label">Cumulative net result</div><div class="value ${cls(total)}">${signed(total)}</div></div>
      <div class="card tile"><div class="label">Positions</div><div class="value">${nf0.format(n)}</div></div>
      <div class="card tile"><div class="label">Win rate</div><div class="value">${share(wins, n)}</div></div>
    </div>
    <div class="card" style="margin-top:30px"><h2>Net result by month</h2><div id="p5m"></div></div>
    <div class="card flush" style="margin-top:30px"><h2>By instrument</h2><div class="table-wrap"><table class="p5-i">
      <thead><tr><th>Instrument</th><th class="r">Positions</th><th class="r">Winners</th><th class="r">Net</th><th class="r">Average</th><th class="r">Overnight</th><th class="r">Average duration</th></tr></thead>
      <tbody>${p.byInstrument.map(r => `<tr><td>${esc(r.instrument)}</td><td class="r">${r.n}</td><td class="r">${share(r.wins, r.n)}</td><td class="r ${cls(r.net)}">${signed(r.net, 2)}</td><td class="r">${signed(r.avg, 2)}</td><td class="r">${eur(r.overnight, 2)}</td><td class="r">${num(r.hours, 1)} h</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card flush" style="margin-top:30px"><h2>Latest positions</h2><div class="table-wrap"><table class="p5-l">
      <thead><tr><th>Closed</th><th>Instrument</th><th>Side</th><th class="r">Qty</th><th class="r">Open</th><th class="r">Close</th><th class="r">Net</th><th>Reason</th></tr></thead>
      <tbody>${p.recent.map(r => `<tr><td>${esc(r.close_time.slice(0, 16))}</td><td>${esc(r.instrument)}</td><td>${esc(r.side)}</td><td class="r">${num(r.qty, 2)}</td><td class="r">${px(r.open_rate)}</td><td class="r">${px(r.close_rate)}</td><td class="r ${cls(r.net)}">${signed(r.net, 2)}</td><td class="muted">${esc(r.close_reason || '')}</td></tr>`).join('')}</tbody></table></div></div>`;
  const draw = () =>
    barChart($('#p5m'), {
      x: p.byMonth.map(m => m.month + '-01'),
      values: p.byMonth.map(m => m.net),
      title: (_, i) => fmonth(p.byMonth[i].month),
      extra: i => tipLine('', 'Positions', p.byMonth[i].n),
    });
  draw();
  routes.plus500.redraw = draw;
};

// ──────────────────────────────────────────────────────────────────────────
// 17. Analysis
// ──────────────────────────────────────────────────────────────────────────
const analysisHead = () =>
  `<div class="head"><h1>${current === 'outlook' ? 'Outlook' : 'Performance'}</h1>${tabsHtml}${current === 'outlook' ? '<div class="row"><button class="ghost" id="rc">Refresh calendar</button></div>' : ''}</div>`;
function bindAnalysisButtons() {
  const rq = $('#rq');
  if (rq) rq.onclick = refreshPrices;
  const rc = $('#rc');
  if (rc)
    rc.onclick = async e => {
      e.target.disabled = true;
      try {
        const r = await api('calendar/refresh', { method: 'POST' });
        toast(`${r.count} events updated`);
      } catch (err) {
        toast('Calendar unavailable: ' + err.message);
      }
      render();
    };
}

// Positions › Markets: daily candles per instrument, with the grid's ATH / reference and the average entry of open positions
let marketOpen = false,
  gridOpen = false,
  marketSym = null,
  chartRange = '1Y',
  planOpen = false;
let sparkCache = {}; // symbol -> 30 daily closes for the Markets cards

// Positions › Scenario: move each instrument's price and see the account (unclosed P/L, live equity,
// free margin, margin level and distance to the margin call). Positions and margins are today's.
const scen = {};
// the network: what is left before the margin call in the middle, one branch per instrument, one dot per open position at the scenario's prices
function scenarioNet(el, act, gap, gap0, d0) {
  const W = el.clientWidth;
  if (!W) return;
  const ph = W < 520,
    H = ph ? 350 : Math.min(580, Math.max(440, W * 0.74)),
    cx = W / 2,
    cy = H / 2 + (ph ? 10 : 0),
    R = ph ? 64 : Math.min(100, W * 0.14),
    tone = v => (v < 0 ? 'dn' : 'up');
  const pos = act.flatMap(i =>
      i.positions.map(q => ({ i, q, pl: (q.pnl || 0) + q.dir * q.qty * i.perPoint * i.price * (scen[i.id] || 0) })),
    ),
    mx = Math.max(1, ...pos.map(a => Math.abs(a.pl)));
  let s = '',
    t = '';
  [0, 1].forEach(right => {
    const list = act.filter((_, k) => k % 2 === right),
      sec = (Math.PI * 0.8) / Math.max(1, list.length);
    list.forEach((i, k) => {
      const L = pos.filter(a => a.i === i),
        sum = L.reduce((a, x) => a + x.pl, 0),
        off = (k - (list.length - 1) / 2) * sec,
        at = (o, r) => [cx + (right ? 1 : -1) * Math.cos(o) * r, cy + Math.sin(o) * r];
      const hr = R + (ph ? 32 : (W / 2 - R) * 0.32),
        [hx, hy] = at(off, hr),
        [rx, ry] = at(off, R),
        ex = W / 2 - (ph ? 16 : 34),
        ey = H / 2 - (ph ? 24 : 32);
      s += `<path class="br ${tone(sum)}" d="M${rx} ${ry}L${hx} ${hy}"/>`;
      const gapPx = L.length > 1 ? (sec * Math.min(ex, ey)) / (L.length - 1) : 99;
      L.forEach((a, n) => {
        const o = off + (L.length > 1 ? (n / (L.length - 1) - 0.5) * sec * (list.length > 1 ? 0.86 : 1) : 0),
          x = cx + (right ? 1 : -1) * Math.cos(o) * ex,
          y = cy + Math.sin(o) * ey,
          r = Math.min(gapPx * 0.62, (ph ? 3.5 : 5) + Math.sqrt(Math.abs(a.pl) / mx) * (ph ? 8 : 13));
        const m = scen[i.id] || 0,
          tip = [
            `${i.id} · ${a.q.dir < 0 ? 'sell' : 'buy'} ${num(a.q.qty, 2)} at ${px(a.q.entry_price)}`,
            `${signed(a.pl)}${m ? ` (today ${signed(a.q.pnl)})` : ''}`,
          ].join('\n');
        s += `<g class="nd ${tone(a.pl)}"><path d="M${hx} ${hy}Q${hx + (x - hx) * 0.15} ${y * 0.75 + hy * 0.25} ${x} ${y}"/><circle class="gw" cx="${x}" cy="${y}" r="${r * 1.8}"/><circle class="ri" cx="${x}" cy="${y}" r="${r}"/><circle class="co" cx="${x}" cy="${y}" r="${r * 0.4}"/><circle class="hit" cx="${x}" cy="${y}" r="${Math.max(r, 11)}" data-tip="${esc(tip)}"/></g>`;
      });
      s += `<circle class="hub ${tone(sum)}" cx="${hx}" cy="${hy}" r="${ph ? 6 : 8}"/>`;
      const m = scen[i.id] || 0,
        lx = right ? W : 0,
        ly = k ? H - 24 - (list.length - 1 - k) * 44 : 16;
      t += `<g class="nm ${right ? 'r' : ''}"><text x="${lx}" y="${ly}"><tspan class="id">${esc(i.id)}</tspan> ${m ? `${m > 0 ? '+' : '−'}${quiet ? DOTS : num(Math.abs(m * 100), 1)}%` : 'today'}</text><text class="am ${tone(sum)}" x="${lx}" y="${ly + (ph ? 19 : 23)}">${signed(sum)}</text></g>`;
    });
  });
  const left = gap0 > 0 ? Math.max(0, Math.min(1, gap / gap0)) : 0,
    C = 2 * Math.PI * (R - 5),
    mc = gap < 0;
  s += `<g class="ce ${mc ? 'bad' : left < 0.5 ? 'warn' : ''}"><circle class="bg" cx="${cx}" cy="${cy}" r="${R}"/><circle class="tr" cx="${cx}" cy="${cy}" r="${R - 5}"/>${left > 0 ? `<circle class="rg" cx="${cx}" cy="${cy}" r="${R - 5}" stroke-dasharray="${C * left} ${C}" transform="rotate(-90 ${cx} ${cy})"/>` : ''}
    <text x="${cx}" y="${cy - (ph ? 15 : 20)}">${mc ? 'Margin call' : 'Room left'}</text><text class="big" x="${cx}" y="${cy + (ph ? 10 : 13)}">${eur(gap)}</text><text class="${Math.abs(d0) >= 0.5 ? tone(d0) : ''}" x="${cx}" y="${cy + (ph ? 29 : 38)}">${Math.abs(d0) >= 0.5 ? signed(d0) : 'today'}</text></g>`;
  el.innerHTML = `<svg class="net" width="${W}" height="${H}" role="img" aria-label="${mc ? 'Margin call reached' : `${eur(gap)} left before the margin call`}">${s}${t}</svg>`;
}
routes.scenario = async function scenario() {
  const [d, ov] = await Promise.all([api('positions'), api('overview')]);
  if (current !== 'scenario') return;
  const act = d.instruments.filter(i => i.positions.length && i.price && Math.abs(i.netQty) > 1e-9);
  const used = d.instruments.reduce((a, i) => a + (i.margin || 0), 0),
    pnl0 = d.instruments.reduce((a, i) => a + (i.pnl || 0), 0),
    gap0 = ov.kpi.realtime - used / 2;
  const presets = {
    Today: () => 0,
    'Stress test': i => (i.stress?.price ? i.stress.price / i.price - 1 : 0),
    'Indices −10%': i => (i.side === 'sell' ? scen[i.id] || 0 : -0.1),
    'Oil +20%': i => (i.side === 'sell' ? 0.2 : scen[i.id] || 0),
  };
  view.innerHTML =
    `<div class="head"><h1>Positions</h1>${tabsHtml}</div>` +
    (!act.length
      ? `<div class="card">${emptyCard('pos', 'No open position', 'position', 'Open a position')}</div>`
      : `<div class="sc-grid">
    <div class="card sc-net"><div class="seg" id="sc-pre">${Object.keys(presets)
      .map(k => `<button>${k}</button>`)
      .join(
        '',
      )}</div><div id="sc-net" title="Plus500 closes positions when the live equity falls under 50% of the margin used (${eur(used / 2)})"></div><p class="muted tiny">Room left before the margin call · 1 dot = 1 open position, bigger = weighs more</p></div>
    <div class="card sc-side"><div class="card-head"><h2>Shock test</h2></div>
      <div class="sc-rows">${act
        .map(
          i => `<div class="sc-row" data-i="${i.id}">
        <div><b>${esc(i.id)}</b> <span class="muted tiny">${esc(i.name)} · ${i.side === 'sell' ? 'sell' : 'buy'} ${num(Math.abs(i.netQty), 2)}</span></div>
        <span class="sc-d"></span>
        <input type="range" min="-60" max="60" step="0.5" name="r" aria-label="Price move of ${esc(i.name)}, slider">
        <span class="sc-pct"><input name="p" inputmode="decimal" size="5" aria-label="Price move of ${esc(i.name)}, in %"> %</span>
        <span class="sc-px"><small class="muted">${px(i.price)} →</small> <b></b></span></div>`,
        )
        .join('')}</div>
      <div class="sc-kv" id="sc-kv"></div></div></div>`);
  if (!act.length) return;
  const out = () => {
    let d0 = 0;
    for (const i of act) {
      const m = scen[i.id] || 0,
        row = view.querySelector(`.sc-row[data-i="${i.id}"]`),
        np = i.price * (1 + m),
        dl = i.netQty * i.perPoint * (np - i.price);
      d0 += dl;
      row.querySelector('[name=r]').value = m * 100;
      if (document.activeElement !== row.querySelector('[name=p]')) row.querySelector('[name=p]').value = +(m * 100).toFixed(1);
      row.querySelector('.sc-px b').textContent = px(np);
      row.querySelector('.sc-d').innerHTML = `<span class="${cls(dl)}">${signed(dl)}</span>`;
    }
    const un = pnl0 + d0,
      rt = ov.kpi.realtime + d0,
      free = rt - used,
      gap = gap0 + d0;
    $('#sc-pre')
      .querySelectorAll('button')
      .forEach(b => b.classList.toggle('on', b.textContent === 'Today' ? act.every(i => !scen[i.id]) : b.textContent === scenOn));
    scenarioNet($('#sc-net'), act, gap, gap0, d0);
    $('#sc-kv').innerHTML = [
      ['Open P/L', signed(un), cls(un)],
      ['Live equity', eur(rt), rt < 0 ? 'neg' : ''],
      ['Free margin', eur(free), free < 0 ? 'neg' : ''],
      ['Margin level', used ? pct(rt / used, 0) : '–', gap < 0 ? 'neg' : ''],
    ]
      .map(([k, v, c]) => `<div><span>${k}</span><b class="${c}">${v}</b></div>`)
      .join('');
  };
  let scenOn = '';
  view.querySelectorAll('.sc-row').forEach(r => {
    const id = r.dataset.i;
    r.querySelector('[name=r]').oninput = e => {
      scen[id] = e.target.value / 100;
      scenOn = '';
      out();
    };
    r.querySelector('[name=p]').oninput = e => {
      const v = Number(clean(e.target.value));
      if (Number.isFinite(v)) {
        scen[id] = Math.max(-0.99, v / 100);
        scenOn = '';
        out();
      }
    };
  });
  $('#sc-pre').onclick = e => {
    if (e.target.tagName !== 'BUTTON') return;
    scenOn = e.target.textContent;
    for (const i of act) scen[i.id] = presets[scenOn](i);
    out();
  };
  onWidth($('#sc-net'), out);
};

// Grid ladder: one row per grid level around the price (buy grid: level 1 = ATH, each level step % lower;
// sell grid: each level step % higher), with the open quantity at each level, the next level, break-even and stress price.
function gridLadder(i, mc) {
  if (!i?.ladderStart || !i.step || !i.price) return '<div class="empty">No grid for this instrument</div>';
  const buy = i.side !== 'sell',
    g = 1 + i.step;
  const lvlOf = p => (buy ? Math.log(i.ladderStart / p) / Math.log(g) + 1 : Math.log(p / i.ladderStart) / Math.log(g) + 1);
  const pxOf = n => (buy ? i.ladderStart / g ** (n - 1) : i.ladderStart * g ** (n - 1));
  const cur = lvlOf(i.price),
    qty = new Map();
  for (const p of i.positions) {
    const n = Math.round(lvlOf(p.entry_price));
    const q = qty.get(n) || { buy: 0, sell: 0 };
    q[p.dir < 0 ? 'sell' : 'buy'] += p.qty;
    qty.set(n, q);
  }
  const ns = [...qty.keys()],
    lo = Math.min(Math.floor(cur) - 2, ...ns),
    hi = Math.max(Math.ceil(cur) + 14, ...ns);
  const maxQ = Math.max(1, ...[...qty.values()].map(q => q.buy + q.sell));
  const next = buy ? Math.floor(cur) + 1 : Math.floor(cur) + 1; // first level beyond the price, in the grid direction
  const marks = [
    { p: i.price, cls: 'now', t: 'Price' },
    ...(i.breakEven ? [{ p: i.breakEven, cls: 'be', t: 'Break-even' }] : []),
    ...(i.stress?.price ? [{ p: i.stress.price, cls: 'st', t: 'Stress' }] : []),
    ...(mc ? [{ p: mc, cls: 'mc', t: 'Margin call' }] : []),
  ];
  const rows = [];
  for (let n = lo; n <= hi; n++) rows.push({ n, p: pxOf(n) });
  rows.sort((a, b) => b.p - a.p); // highest price on top
  const out = [],
    top = rows[0].p,
    bottom = rows.at(-1).p;
  for (const m of marks) if (m.p > top) out.push(`<div class="ld-mark ${m.cls}">▲ ${m.t} ${px(m.p)}</div>`);
  rows.forEach((r, k) => {
    const below = rows[k + 1]?.p ?? -Infinity;
    const q = qty.get(r.n),
      tot = q ? q.buy + q.sell : 0;
    out.push(`<div class="ld-row ${r.n === next ? 'next' : ''} ${tot ? 'has' : ''}" data-lp="${Math.round(r.p * 100) / 100}" title="Level ${r.n}${tot ? ' · ' + num(tot, 2) + ' open' : ''} · click to open a position at this price"><span class="ld-n">${r.n}</span><span class="ld-p">${px(r.p)}</span>
      <span class="ld-bar">${tot ? `<i style="width:${((tot / maxQ) * 100).toFixed(0)}%" class="${q.sell > q.buy ? 'sell' : 'buy'}"></i>` : ''}</span><span class="ld-q">${tot ? num(tot, 2) : r.n === next ? '<em>next</em>' : ''}</span></div>`);
    for (const m of marks)
      if (m.p <= r.p && m.p > below && m.p >= bottom) out.push(`<div class="ld-mark ${m.cls}">${m.t} ${px(m.p)}</div>`);
  });
  for (const m of marks) if (m.p < bottom) out.push(`<div class="ld-mark ${m.cls}">▼ ${m.t} ${px(m.p)}</div>`);
  return `<div class="ld-head"><span>Level</span><span>Price</span><span></span><span>Qty</span></div><div class="ld-body">${out.join('')}</div>`;
}

routes.markets = async function markets() {
  const pos = await api('positions');
  marketSym = marketSym || (pos.instruments.find(i => i.positions.length) || pos.instruments[0])?.symbol;
  const inst = pos.instruments.find(i => i.symbol === marketSym);
  if (current !== 'markets') return;
  const adj = inst?.adjust || 1,
    all = (await api(`bars?symbol=${encodeURIComponent(marketSym)}&limit=1400`)).map(b => ({
      ...b,
      open: b.open == null ? null : b.open * adj,
      high: b.high == null ? null : b.high * adj,
      low: b.low == null ? null : b.low * adj,
      close: b.close * adj,
    }));
  if (current !== 'markets') return; // the user left while the history was loading
  const ov = kpiCache && Date.now() - kpiAt < 30e3 ? kpiCache : await api('overview').catch(() => null);
  const eq = ov?.kpi?.equity ?? null,
    rtq = ov?.kpi?.realtime ?? null,
    usedM = pos.instruments.reduce((a, i) => a + (i.margin || 0), 0);
  const mc = inst ? mcPrice(inst, pos, eq) : null,
    inline = PHONE.matches,
    open = !inline || marketOpen,
    y0 = scrollY;
  const lastClose = all.at(-1)?.close,
    prevClose = all.at(-2)?.close;
  const price = inst?.price ?? lastClose;
  const yr = all.filter(b => b.date >= new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10));
  const hi = yr.length ? Math.max(...yr.map(b => b.close)) : null,
    lo = yr.length ? Math.min(...yr.map(b => b.close)) : null;
  view.innerHTML =
    `<div class="head"><h1>Markets</h1>${tabsHtml}<div class="row"><button class="ghost" id="rq">Refresh prices</button></div></div>` +
    `
    <div class="mk-2"><div class="card mk-l" id="syms"></div>
    <div class="card" id="mk-card" ${open ? '' : 'hidden'}><div class="card-head mk-h"><h2>${esc(inst?.name || marketSym)}</h2></div>
      <div class="mk-line">
        <span class="muted" title="${inst?.side === 'sell' ? 'Reference' : 'ATH'} ${px(inst?.anchor)} · 52 weeks ${num(lo, 0)} – ${num(hi, 0)}">${spct(inst?.fromAnchor)} vs ${inst?.side === 'sell' ? 'ref.' : 'ATH'}</span></div>
      <div class="card-head" style="margin-bottom:4px"><div class="legend lg-min"><span><i class="sq" style="background:var(--pos-fill)"></i>Up</span><span><i class="sq" style="background:var(--neg-fill)"></i>Down</span><span><i style="background:var(--ink-2)"></i>${inst?.side === 'sell' ? 'Reference' : 'ATH'}</span>${inst?.positions?.length ? '<span><i style="background:var(--accent)"></i>Entries</span><span><i style="background:var(--s2)"></i>Average entry</span><span><i style="background:var(--good)"></i>Break-even</span>' : ''}${inst?.stress?.price ? '<span><i style="background:var(--crit)"></i>Stress</span>' : ''}</div>
        <div class="seg" id="crange">${['3M', '6M', '1Y', '2Y', '5Y'].map(r => `<button class="${r === chartRange ? 'on' : ''}">${r}</button>`).join('')}</div></div>
      <div class="mk-split"><div id="bars"></div><details class="mk-g" ${inline && !gridOpen ? '' : 'open'} title="Grid levels, ${inst ? pct(inst.step, 2) : ''} apart. Click a level to open a position there."><summary>Grid levels</summary><div class="ladder" id="ladder">${gridLadder(inst, mc)}</div><div class="ld-plan" id="plan"></div></details></div></div>
</div>`;
  const toNow = () => {
    const r = $('#ladder .ld-mark.now'),
      b = r?.closest('.ld-body');
    if (b) b.scrollTop += r.getBoundingClientRect().top - b.getBoundingClientRect().top - b.clientHeight / 2;
  };
  $('.mk-g').ontoggle = e => {
    if (inline) gridOpen = e.target.open;
    toNow();
  };
  const RANGE_DAYS = { '3M': 92, '6M': 183, '1Y': 366, '2Y': 731, '5Y': 1827 };
  let pc;
  const draw = () => {
    if (!open) return;
    pc = candleChart($('#bars'), {
      bars: all,
      days: RANGE_DAYS[chartRange],
      lines: [
        ...(inst ? [{ price: inst.anchor, color: 'var(--ink-2)', title: inst.side === 'sell' ? 'Ref' : 'ATH' }] : []),
        ...(inst?.positions || []).map(p => ({
          price: p.entry_price,
          color: p.dir < 0 ? 'var(--s2)' : 'var(--accent)',
          alpha: 0.45,
          label: false,
          solid: true,
        })),
        ...(inst?.avg ? [{ price: inst.avg, color: 'var(--s2)', title: 'Average entry' }] : []),
        ...(inst?.breakEven ? [{ price: inst.breakEven, color: 'var(--good)', title: 'Break-even', width: 2 }] : []),
        ...(inst?.stress?.price ? [{ price: inst.stress.price, color: 'var(--crit)', title: 'Stress', width: 2 }] : []),
        ...(mc ? [{ price: mc, color: 'var(--s8)', title: 'Margin call', solid: true }] : []),
      ],
    });
  };
  // instrument cards: drawn at once from the cached closes, then again when the 30-day history arrives
  $('#syms').innerHTML = pos.instruments
    .map(
      i =>
        `<button class="mk ${i.symbol === marketSym && open ? 'on' : ''}" data-s="${esc(i.symbol)}"${inline ? ` aria-expanded="${i.symbol === marketSym && open}"` : ''}></button>`,
    )
    .join('');
  if (inline && open) $('#syms .on')?.after($('#mk-card'));
  const cards = () => {
    for (const i of pos.instruments) {
      const b = $('#syms')?.querySelector(`[data-s="${CSS.escape(i.symbol)}"]`);
      if (!b) return;
      const c = (sparkCache[i.symbol] || []).map(b => b.close),
        last = i.price ?? c.at(-1),
        prev = c.length > 1 ? c.at(-2) : null,
        d = i.dayChange ?? (prev ? last / prev - 1 : null),
        m = c.length > 1 ? last / c[0] - 1 : null,
        n = i.positions.length;
      b.innerHTML = `<span class="mk-id"><b>${esc(i.id)}</b><small class="${n ? 'has' : ''}">${n ? `${n} open` : esc(i.name)}</small></span><span class="mk-s" title="Last 30 days: ${spct(m)}">${spark(c, 92, 30, n ? 'var(--accent)' : 'var(--ink-2)')}</span><strong data-pxk="${esc(i.id)}" data-pxv="${last}">${ct(px(last))}</strong><em class="chg ${cls(d)}">${d == null ? '' : spct(d, 2)}</em>`;
    }
  };
  cards();
  toNow();
  draw();
  routes.markets.redraw = draw;
  if (scrollY !== y0) scrollTo(0, y0);
  // plan: cost of buying the next N grid levels (N levels × Q positions): margin and stress buffer left
  const plan = () => {
    const el = $('#plan'),
      i = pos.instruments.find(x => x.symbol === marketSym),
      g = nextGrid(i);
    if (!el || !i || !g) {
      if (el) el.innerHTML = '';
      return;
    }
    const n = Math.max(1, Math.min(30, +(el.querySelector('[name=n]')?.value || 5))),
      q =
        Number(clean(el.querySelector('[name=q]')?.value || '')) ||
        [...i.positions].sort((a, b) => b.open_date.localeCompare(a.open_date))[0]?.qty ||
        0.5;
    const gr = 1 + i.step,
      buy = i.side !== 'sell';
    let m = 0,
      st = 0;
    for (let k = 0; k < n; k++) {
      const p = buy ? g.price / gr ** k : g.price * gr ** k,
        mm = (p / i.refLevel) * i.unitMargin * q;
      m += mm;
      st += mm * stressPerMargin(i, p);
    }
    const buf = stressBuffer(pos, eq),
      after = buf == null ? null : buf - st,
      last = buy ? g.price / gr ** (n - 1) : g.price * gr ** (n - 1);
    const keep = document.activeElement?.closest('#plan') ? document.activeElement.name : null;
    if (!planOpen) {
      el.innerHTML = `<button class="link-btn" id="plan-open">Plan the next levels ›</button>`;
      $('#plan-open').onclick = () => {
        planOpen = true;
        plan();
      };
      return;
    }
    el.innerHTML = `<div class="label">Plan <button class="link-btn" id="plan-close" style="float:right">Hide</button></div><div class="ld-in">Next <input name="n" inputmode="numeric" value="${n}"> levels × <input name="q" inputmode="decimal" value="${q}"> pos.</div>
      <div class="np-out"><div><span>Down to</span><b>${num(Math.round(last * 100) / 100)}</b></div><div><span>Margin</span><b>${eur(m)}</b></div>
      ${rtq != null ? `<div><span>Margin used after</span><b>${eur(usedM + m)} <small class="muted">${pct((usedM + m) / rtq, 0)} of RT</small></b></div>` : ''}
      ${after != null ? `<div><span>Left after stress</span><b class="${cls(after)}">${signed(after)}</b></div>` : ''}</div>`;
    $('#plan-close').onclick = () => {
      planOpen = false;
      plan();
    };
    if (keep) {
      const k = el.querySelector(`[name=${keep}]`);
      k.focus();
      k.setSelectionRange(k.value.length, k.value.length);
    }
  };
  plan();
  $('#plan').oninput = plan;
  $('#ladder').onclick = e => {
    const r = e.target.closest('[data-lp]');
    if (r && inst) newPosition(pos, rtq, usedM, stressBuffer(pos, eq), { instrument: inst.id, price: r.dataset.lp });
  };
  routes.markets.tick = async () => {
    const p = await api('positions');
    if (current !== 'markets') return;
    pos.instruments = p.instruments;
    cards();
    const ni = p.instruments.find(x => x.symbol === marketSym);
    const l = $('#ladder');
    if (ni && l) {
      const st = l.querySelector('.ld-body')?.scrollTop;
      l.innerHTML = gridLadder(ni, mcPrice(ni, p, eq));
      const b = l.querySelector('.ld-body');
      if (b && st != null) b.scrollTop = st;
    }
    if (!document.activeElement?.closest('#plan')) plan();
  };
  api('sparks')
    .then(s => {
      sparkCache = s;
      if (current === 'markets') cards();
    })
    .catch(() => {});
  $('#syms').onclick = async e => {
    const b = e.target.closest('button[data-s]');
    if (!b) return;
    const y = b.getBoundingClientRect().top,
      same = b.dataset.s === marketSym;
    marketOpen = !(same && marketOpen);
    marketSym = b.dataset.s;
    if (same && !inline) return;
    await render();
    const n = $('#syms')?.querySelector(`[data-s="${CSS.escape(marketSym)}"]`);
    if (n && inline) scrollBy(0, n.getBoundingClientRect().top - y);
  };
  $('#crange').onclick = e => {
    if (e.target.tagName !== 'BUTTON') return;
    chartRange = e.target.textContent;
    $('#crange')
      .querySelectorAll('button')
      .forEach(b => b.classList.toggle('on', b === e.target));
    if (pc)
      showDays(
        pc,
        all.map(b => b.date),
        RANGE_DAYS[chartRange],
      );
  };
  bindAnalysisButtons();
};

// Analysis › Performance: the two returns, monthly results, drawdown, open loss, P/L by instrument.
// One range for the two returns; the other charts have their own buttons.
const perfRanges = { dd: 'Since restart', z: 'Since restart', inst: 'Since restart', wd: 'Since restart' };
// Money-weighted monthly rate r: start × (1+r)^T + Σ deposits and withdrawals × (1+r)^(months left) = end value
const monthsBetween = (x, y) => (Date.parse(y) - Date.parse(x)) / 864e5 / 30.4375;
function moneyWeighted({ start, t0, flows, end, endV }) {
  const T = monthsBetween(t0, end),
    invested = start + flows.reduce((x, f) => x + f.v, 0);
  if (T <= 0 || invested <= 0) return null;
  const fv = r => start * Math.pow(1 + r, T) + flows.reduce((x, f) => x + f.v * Math.pow(1 + r, monthsBetween(f.d, end)), 0);
  let lo = -0.99,
    hi = 5;
  if (fv(lo) > endV || fv(hi) < endV) return null;
  for (let i = 0; i < 200; i++) {
    const m = (lo + hi) / 2;
    if (fv(m) > endV) hi = m;
    else lo = m;
  }
  return { monthly: lo, invested, endV, months: T };
}
// The two returns shown in Overview and Performance, money-weighted (each deposit and withdrawal counted from its date):
// 'RT' = with the open loss (live equity), 'H' = without it (equity, closed trades only).
// total = over the period, yearly / monthly = the same rate per year / month.
// days = the path to that total: exp(gain so far ÷ one constant capital) − 1, so every euro weighs the same and deposits never move the curve.
function moneyReturn(series, restart, key, kind) {
  const { from, to } = rangeOf(key, restart),
    first = from === restart,
    before = [...series].reverse().find(r => r.date < from),
    rows = series.filter(r => r.date >= from && r.date <= to);
  if (!rows.length) return null;
  const start = before ? (first ? before.H : before[kind]) : 0,
    t0 = first || !before ? restart : before.date,
    flows = []; // at the restart, no open loss is carried in
  let prev = before,
    put = start;
  const days = rows.map(r => {
    const v = r.H - (prev ? prev.H : 0) - r.pl;
    if (Math.abs(v) > 0.005) flows.push({ d: r.date, v });
    put += v;
    prev = r;
    return { date: r.date, gain: r[kind] - put };
  });
  const gain = days.at(-1).gain,
    m = moneyWeighted({ start, t0, flows, end: rows.at(-1).date, endV: rows.at(-1)[kind] });
  if (!m) return { gain, days, total: null, yearly: null, monthly: null };
  const log = m.months * Math.log(1 + m.monthly),
    capital = gain / log,
    ok = isFinite(capital) && capital > 0;
  return {
    gain,
    months: m.months,
    monthly: m.monthly,
    yearly: Math.pow(1 + m.monthly, 12) - 1,
    total: Math.exp(log) - 1,
    days: days.map(r => ({ ...r, total: ok ? Math.exp(r.gain / capital) - 1 : null })),
  };
}
const RETURN_KINDS = [
  ['RT', 'With open loss', 'With open losses'],
  ['H', 'Without open loss', 'Closed trades only'],
];
let retKind = localStorage.getItem('retKind') === 'H' ? 'H' : 'RT';
const returnView = { RT: { range: 'Since restart', unit: '%' }, H: { range: 'Since restart', unit: '%' } };
let monthYear = null; // year shown by the monthly bars
// One bar per month of the year. val = bar, tick = optional short line, fmt = label.
// Each chart and year has its own scale.
function monthBars(list, year, { val, tick, fmt, height = 190 }) {
  const rows = MONTHS.map((_, k) => list.find(r => r.month === `${year}-${String(k + 1).padStart(2, '0')}`)),
    vals = rows
      .filter(Boolean)
      .flatMap(r => [val(r), tick ? tick(r) : 0])
      .filter(v => v != null);
  const hi = Math.max(0, ...vals),
    lo = Math.min(0, ...vals),
    k = height / (hi - lo || 1),
    zero = 22 + hi * k;
  return `<div class="mb" style="--z:${zero.toFixed(1)}px;--h:${height + 46}px">${rows
    .map((r, i) => {
      const v = r ? val(r) : null;
      if (v == null) return `<div class="mb-c"><div class="mb-p"></div><span>${MONTHS[i]}</span></div>`;
      const h = Math.max(1, Math.abs(v) * k),
        up = v >= 0,
        yT = tick ? zero - tick(r) * k : zero,
        top = up ? zero - h : zero,
        lab = up ? Math.min(top, yT) - 20 : Math.max(zero + h, yT) + 3;
      const t = `${fmonth(r.month)}: live P/L ${signed(r.real)}, closed P/L ${signed(r.realised)}, ${r.sessions} session${r.sessions === 1 ? '' : 's'}`;
      return `<div class="mb-c" title="${t}"><div class="mb-p"><i class="${up ? 'up' : 'down'}" style="top:${top.toFixed(1)}px;height:${h.toFixed(1)}px"></i>${tick ? `<u style="top:${(yT - 1).toFixed(1)}px"></u>` : ''}<b style="top:${lab.toFixed(1)}px">${fmt(v)}</b></div><span>${MONTHS[i]}</span></div>`;
    })
    .join('')}</div>`;
}
let keptRange = 'Since restart',
  goalRange = 'Since restart';
const allRange = { eq: 'All', pl: 'All' }; // zoom of the two charts since the first trade
// ---- Light and shadow: a face drawn by the closed trades, one thread each, the oldest on the left. The latest ones, which only pay for the open losses, are in the shadow
function threadFace(cv, W, H, n, dark) {
  const g = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2)),
    sm = (a, b, x) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
  // how bright the face is at a point: x from -1.3 to 1.3, y from -1.2 (top) to 1.7
  const light = (x, y) => {
    const ax = Math.abs(x),
      hw =
        y < 0.1
          ? 0.72 * Math.sqrt(Math.max(0, 1 - ((y - 0.1) / 1.12) ** 2))
          : 0.72 - 0.1 * sm(0.1, 0.6, y) - 0.34 * sm(0.45, 1.06, y) - 0.3 * sm(0.96, 1.12, y);
    let b =
      0.5 +
      0.34 * g(x, y, 0, -0.55, 0.5, 0.34) +
      0.36 * g(ax, y, 0.36, 0.27, 0.2, 0.2) +
      0.5 * g(x, y, 0, 0.08, 0.075, 0.3) +
      0.34 * g(x, y, 0, 0.27, 0.11, 0.09) +
      0.4 * g(x, y, 0, 0.93, 0.2, 0.12); // forehead, cheeks, nose, chin
    b +=
      0.25 * g(ax, y, 0.3, -0.2, 0.22, 0.05) -
      0.62 * g(ax, y, 0.29, -0.02, 0.17, 0.095) -
      0.12 * g(ax, y, 0.13, 0.12, 0.05, 0.2) +
      0.16 * g(ax, y, 0.29, 0, 0.1, 0.035); // eyes
    b -= 0.75 * g(ax, y, 0.075, 0.395, 0.075, 0.04) + 0.3 * g(ax, y, 0.17, 0.33, 0.035, 0.07) + 0.2 * g(x, y, 0, 0.49, 0.03, 0.05); // under the nose
    b -=
      0.85 * g(x, y, 0, 0.6 + (ax < 0.2 ? 0.03 * Math.cos(ax * 16) : 0), 0.25, 0.045) -
      0.42 * g(x, y, 0, 0.695, 0.17, 0.04) +
      0.6 * g(x, y, 0, 0.79, 0.17, 0.04) +
      0.3 * g(ax, y, 0.62, 0.5, 0.14, 0.4); // lips
    const neck = y > 0.95 && y < 1.6 ? 0.1 * sm(0.05, -0.08, ax - 0.36) : 0,
      body = sm(1.32, 1.6, y + 0.12 - 0.16 * ax) * (0.34 * sm(0.15, 0.6, ax) + 0.08);
    return Math.min(1, Math.max(y > 1.12 ? 0 : Math.max(0, b) * sm(-0.02, 0.13, hw - ax), neck, body, 0.012));
  };
  let seed = 7;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // same face each time
  const d = devicePixelRatio || 1,
    c = cv.getContext('2d'),
    z = H / 2.92,
    X = x => W / 2 + x * z,
    Y = y => (y + 1.2) * z,
    L = [],
    S = 0.017;
  cv.width = Math.round(W * d);
  cv.height = Math.round(H * d);
  cv.style.width = W + 'px';
  cv.style.height = H + 'px';
  c.scale(d, d);
  c.lineCap = 'round';
  while (L.length < n) {
    const x = R() * 2.6 - 1.3,
      y = R() * 2.9 - 1.15;
    if (R() < light(x, y) ** 1.3) L.push([x, y, x + (R() - 0.5) * 0.16]);
  }
  L.sort((a, b) => a[2] - b[2]);
  const cut = !dark ? 9 : dark >= n ? -9 : L[n - dark][2],
    fade = (k, x) => (k ? sm(cut - 0.12, cut + 0.06, x) : 1 - 0.93 * sm(cut - 0.05, cut + 0.13, x)),
    P = [0, 1].map(() => Array.from({ length: 9 }, () => new Path2D()));
  L.forEach(([x0, y0], i) => {
    const k = i >= n - dark ? 1 : 0;
    for (const dir of [0, Math.PI]) {
      let x = x0,
        y = y0,
        a = R() * 7 + dir,
        w = (R() - 0.5) * 7,
        dw = (R() - 0.5) * 0.5;
      const len = 26 + R() * 34;
      for (let j = 0; j < len; j++) {
        const nx = x + Math.cos(a) * S,
          ny = y + Math.sin(a) * S,
          p = P[k][Math.min(8, Math.floor(light(x, y) ** 1.5 * (1 - (0.35 * j) / len) * fade(k, x) * 9))];
        p.moveTo(X(x), Y(y));
        p.lineTo(X(nx), Y(ny));
        x = nx;
        y = ny;
        a += w * S;
        w += dw;
        if (Math.abs(w) > 7) dw = -dw;
      }
    }
  });
  const todo = [1, 0].flatMap(k => P[k].map((p, l) => [k, l, p]));
  cv.style.opacity = 0;
  cv.style.transition = 'opacity .4s'; // one shade per image: painting all the threads at once would freeze the page
  const next = () => {
    if (!cv.isConnected || cv.job !== todo) return;
    const [k, l, p] = todo.shift();
    c.lineWidth = 0.65;
    c.strokeStyle = k ? `rgba(183,146,61,${0.02 + l * 0.05})` : `rgba(247,243,234,${0.04 + l * 0.085})`;
    c.stroke(p);
    if (todo.length) requestAnimationFrame(next);
    else cv.style.opacity = 1;
  };
  cv.job = todo;
  requestAnimationFrame(next);
}
const lightCard = (l, s) => {
  // how long the trades in the shadow took: whole months, or days under a month
  const span = from => {
    const a = from.split('-').map(Number),
      b = today().split('-').map(Number),
      m = (b[0] - a[0]) * 12 + b[1] - a[1] - (b[2] < a[2] ? 1 : 0),
      n = m >= 1 ? m : Math.max(1, Math.round((Date.parse(today()) - Date.parse(from)) / 864e5) + 1);
    return `${n} ${m >= 1 ? 'month' : 'day'}${n === 1 ? '' : 's'}`;
  };
  const loss = Math.max(0, s.unrealised || 0),
    real = s.realised - loss,
    lit = l.n - l.dark,
    part = lit / l.n,
    row = (c, name, n, v) =>
      `<div class="lt-r"><i style="background:${c}"></i><span>${name}</span><span class="muted">${n} trade${n === 1 ? '' : 's'}</span><b>${v}</b></div>`;
  return `<div class="card" id="pf-lt" style="margin-top:30px"><div class="card-head"><h2>Profit kept</h2><span class="muted tiny">One thread = one closed trade</span></div><div class="lt">
    <div class="lt-f" role="img" aria-label="${pct(part, 0)} of the profit is kept"><canvas></canvas></div>
    <div><span class="muted">Left after the open losses</span><div class="lt-v">${pct(part, 0)}</div>
      ${real > 0 ? row('#f7f3ea', 'Kept', lit, eur(real)) : ''}${loss > 0 ? row('#b18e3b', `Offset, <span class="nb">${span(l.since)} of trading</span>`, l.dark, eur(loss)) : ''}</div></div></div>`;
};

// Performance: a clock of the closed positions, midnight at the top (closing times of the Plus500 report, Paris).
// Each ring adds the same number of trades, oldest at the centre: the further it stretches towards an hour, the more trades closed at that hour.
function hoursCard(l) {
  if (!l || l.length < 60) return '';
  return `<div class="card cl-card hr-card"><div class="cl-h"><h2>When you close trades</h2><small class="muted">to ${fdate(l.at(-1)[0].slice(0, 10))}</small></div><div id="pf-hr" class="cl-b"></div></div>`;
}
function hoursChart(el, l) {
  const W = el.clientWidth;
  if (!W) return;
  const ph = W < 560,
    H = ph ? 470 : 540,
    A = 288,
    cx = W * (ph ? 0.56 : 0.5),
    cy = ph ? 206 : 262,
    top = ph ? 178 : 214,
    step = Math.max(20, Math.ceil(l.length / 70)),
    sum = new Float64Array(A),
    rings = [];
  const by = Array.from({ length: 24 }, () => ({ n: 0, net: 0, low: 0 })),
    bell = Array.from({ length: 49 }, (_, j) => Math.exp(-(((j - 24) / 6.5) ** 2) / 2)),
    area = bell.reduce((a, x) => a + x, 0) / 12;
  l.forEach(([t, net], i) => {
    const h = by[+t.slice(11, 13)],
      a = Math.floor((+t.slice(11, 13) * 60 + +t.slice(14, 16)) / 5);
    h.n++;
    h.net += net;
    h.low = Math.min(h.low, net);
    bell.forEach((w, j) => {
      sum[(a + j - 24 + A) % A] += w / area;
    });
    if ((i + 1) % step === 0 || i === l.length - 1) rings.push(Float64Array.from(sum));
  });
  const n = rings.length,
    k = (top - 8 - n * 0.5) / Math.max(...sum),
    out = ph ? 66 : 110,
    more = Math.max(2.2, (W / 2 / out) * 0.8); // rings after the last one are only a setting, fading away
  const rad = Array.from({ length: n + out }, (_, i) =>
    Float64Array.from(
      { length: A },
      (_, a) => 7 + i * 0.5 + rings[Math.min(i, n - 1)][a] * k + (i < n ? 0 : (i - n + 1) * (more + (sum[a] / n) * 2.6 * k)),
    ),
  );
  const dir = Array.from({ length: A }, (_, a) => [Math.sin((a / A) * 2 * Math.PI), -Math.cos((a / A) * 2 * Math.PI)]),
    at = (i, a) => {
      const r = i < 0 ? 3 : rad[i][a];
      return [cx + dir[a][0] * r, cy + dir[a][1] * r];
    };
  const R = Math.min(3, devicePixelRatio || 1),
    cv = document.createElement('canvas'),
    g = cv.getContext('2d');
  cv.width = W * R;
  cv.height = H * R;
  cv.style.height = H + 'px';
  g.scale(R, R);
  g.fillStyle = '#0b0a09';
  g.fillRect(0, 0, W, H);
  const ring = (i, line) => {
    for (let a = 0; a < A; a++) {
      const b = (a + 1) % A,
        [x1, y1] = at(i, a),
        [x2, y2] = at(i, b);
      if (Math.max(x1, x2) < -20 || Math.min(x1, x2) > W + 20 || Math.max(y1, y2) < -20 || Math.min(y1, y2) > H + 20) continue;
      const gap = rad[i][a] - (i ? rad[i - 1][a] : 3),
        dx = x2 - x1,
        dy = y2 - y1,
        lit = ((dy * -0.55 + dx * 0.83) / (Math.hypot(dx, dy) || 1)) * 0.5 + 0.5,
        far = i < n ? 1 : Math.max(0, 0.5 * (1 - (i - n) / out));
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      if (line) {
        g.strokeStyle = `rgba(246,226,192,${((0.3 + 0.7 * lit ** 1.3) * far).toFixed(3)})`;
        g.lineWidth = Math.min(1.25, 0.35 + gap * 0.24);
        g.stroke();
        continue;
      }
      const [x3, y3] = at(i - 1, b),
        [x4, y4] = at(i - 1, a),
        m = (0.12 + 0.88 * Math.max(0, Math.min(1, (gap - 1.3) / 2.6))) * (0.4 + 0.6 * lit) * far;
      g.lineTo(x3, y3);
      g.lineTo(x4, y4);
      g.closePath();
      g.fillStyle =
        g.strokeStyle = `rgb(${(8 + (150 + 60 * lit) * m) | 0},${(7 + (112 + 52 * lit) * m) | 0},${(5 + (52 + 40 * lit) * m) | 0})`;
      g.lineWidth = 0.5;
      g.fill();
      g.stroke();
    }
  };
  const fade = (y0, y1, stops) => {
    const q = g.createLinearGradient(0, y0, 0, y1);
    stops.forEach(([p, a]) => q.addColorStop(p, `rgba(14,13,11,${a})`));
    g.fillStyle = q;
    g.fillRect(0, y0, W, y1 - y0);
  };
  const all = n + out;
  let job = 0;
  cv.style.opacity = 0;
  cv.style.transition = 'opacity .5s'; // drawn in small slices once it comes near the screen, so that the page never stops
  const slice = () => {
    if (!cv.isConnected) return;
    const t0 = performance.now();
    while (job < all * 2 && performance.now() - t0 < 5) {
      ring(all - 1 - (job % all), job >= all);
      job++;
    }
    if (job < all * 2) return requestAnimationFrame(slice);
    fade(0, 80, [
      [0, 0.95],
      [1, 0],
    ]);
    fade(H - 110, H, [
      [0, 0],
      [0.6, 0.92],
      [1, 0.97],
    ]);
    cv.style.opacity = 1;
  };
  const near = new IntersectionObserver(
    e => {
      if (e.some(x => x.isIntersecting)) {
        near.disconnect();
        requestAnimationFrame(slice);
      }
    },
    { rootMargin: '700px' },
  );
  const SPAN = 8,
    count = h => {
      let c = 0;
      for (let j = 0; j < SPAN; j++) c += by[(h + j) % 24].n;
      return c;
    },
    from = by.reduce((m, _, h) => (count(h) > count(m) ? h : m), 0),
    best = by.reduce((m, x, h) => (x.net > by[m].net ? h : m), 0);
  el.innerHTML =
    [0, 3, 6, 9, 12, 15, 18, 21]
      .map(h => {
        const a = h * 12,
          r = Math.max(46, rad[n - 1][a] + 17);
        return `<span class="hr-n" style="left:${lim(cx + dir[a][0] * r, 20, W - 20).toFixed(1)}px;top:${(cy + dir[a][1] * r).toFixed(1)}px">${h}h</span>`;
      })
      .join('') +
    `<div class="hr-f"><div><b>${pct(count(from) / l.length, 0)}</b><small>of trades, ${from}h to ${(from + SPAN) % 24}h</small></div><div><b>${signed(by[best].net)}</b><small>best hour, ${best}h</small></div></div><i hidden></i><div class="cl-hit"></div>`;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Closed trades by hour: ' + by.map((x, h) => `${h}h ${x.n}`).join(', '));
  el.prepend(cv);
  near.observe(el);
  const hit = el.querySelector('.cl-hit'),
    dot = el.querySelector('i');
  hit.onmousemove = hit.onclick = e => {
    const b = hit.getBoundingClientRect(),
      h = Math.floor(((Math.atan2(e.clientX - b.left - cx, cy - (e.clientY - b.top)) / (2 * Math.PI) + 1) % 1) * 24),
      x = by[h],
      [px, py] = at(n - 1, h * 12 + 6);
    dot.hidden = false;
    dot.style.left = px + 'px';
    dot.style.top = py + 'px';
    dotOff(hit, dot);
    hit.dataset.tip = `${h}h to ${(h + 1) % 24}h: ${x.n} trade${x.n === 1 ? '' : 's'}\nNet: ${signed(x.net)}${x.net < 0 ? `\nBiggest loss: ${signed(x.low)}` : ''}`;
  };
  hit.onmouseleave = () => {
    if (TAP !== 'tap') dot.hidden = true;
  };
}
// Kelly: the share of the equity to risk at most on one bet, from the live P/L since the restart. Not from the closed trades: the losers stay open,
// so nearly all of them win. f = win rate − loss rate ÷ (average gain ÷ average loss)
const KELLY = { day: 'Day', week: 'Week', month: 'Month' };
let kellyBy = 'day';
function kellyOf(vals) {
  const mean = l => l.reduce((t, v) => t + v, 0) / l.length,
    up = vals.filter(v => v > 0),
    down = vals.filter(v => v < 0);
  if (up.length < 5 || down.length < 5) return null; // too few to say anything
  const p = up.length / (up.length + down.length),
    gain = mean(up),
    loss = -mean(down),
    R = gain / loss;
  return { p, gain, loss, R, f: p - (1 - p) / R };
}
function kellyCard(el, ov) {
  const by = {
      day: d => d,
      week: d => {
        const t = new Date(d + 'T12:00:00Z');
        t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
        return t.toISOString().slice(0, 10); // its Monday
      },
      month: d => d.slice(0, 7),
    },
    days = realDays(ov),
    { realtime: live, equity, unrealised: open } = ov.kpi;
  const calc = k => {
    const m = new Map();
    for (const x of days) m.set(by[k](x.date), (m.get(by[k](x.date)) || 0) + x.real);
    return kellyOf([...m.values()].map(v => Math.round(v * 100) / 100));
  };
  const draw = () => {
    const k = calc(kellyBy),
      f = k ? Math.max(0, k.f) : null,
      now = equity > 0 ? Math.max(0, open) / equity : 0;
    el.innerHTML = `<div class="psh-t"><h2>Kelly</h2><div class="seg sm" id="kl-k">${Object.entries(KELLY)
      .map(([v, t]) => `<button data-k="${v}" class="${v === kellyBy ? 'on' : ''}" aria-pressed="${v === kellyBy}">${t}</button>`)
      .join('')}</div></div>
      ${
        !k
          ? emptyCard('pos', 'Not enough history yet')
          : `<div class="kl-r" title="From the live P/L per ${kellyBy} since the restart: ${pct(k.p, 0)} won, average gain ${eur(k.gain)}, average loss ${eur(k.loss)}"><div><small>Most to risk on one bet</small><b class="psh-b">${pct(f, 0)}</b></div><div><small>Kelly</small><b>${eur(f * live)}</b></div><div><small>Half</small><b>${eur((f * live) / 2)}</b></div><div><small>Open loss</small><b class="${now > f ? 'neg' : ''}">${eur(open)}</b></div></div><div id="kl-g"></div>`
      }`;
    el.querySelectorAll('[data-k]').forEach(
      b =>
        (b.onclick = () => {
          kellyBy = b.dataset.k;
          draw();
        }),
    );
    const box = $('#kl-g');
    if (!box) return;
    // how fast the account grows for each share risked: the top of the curve is Kelly, under the line the account shrinks
    const W = box.clientWidth,
      H = PHONE.matches ? 200 : 240,
      T = 30,
      B = 26,
      P = 8,
      end = Math.min(0.95, Math.max(0.2, f * 2.6, now * 1.15)),
      g = x => k.p * Math.log(1 + x * k.R) + (1 - k.p) * Math.log(1 - x),
      hi = Math.max(g(f), -g(end) * 0.25, 1e-6),
      lo = Math.max(g(end), -hi * 4),
      X = x => P + (x / end) * (W - P * 2),
      Y = v => T + ((hi - v) / (hi - lo)) * (H - T - B),
      line = 'M' + Array.from({ length: 121 }, (_, i) => `${X((i / 120) * end).toFixed(1)} ${Y(g((i / 120) * end)).toFixed(1)}`).join('L'),
      st = end > 0.6 ? 0.2 : end > 0.3 ? 0.1 : 0.05,
      note = (x, y, t, c = '') => {
        const half = Math.max(12, t.length * 3.9);
        return `<text class="${c}" x="${Math.max(half, Math.min(W - half, x)).toFixed(1)}" y="${y.toFixed(1)}">${t}</text>`;
      },
      z = Y(0);
    let ticks = '';
    for (let i = 0; i * st <= end + 1e-9; i++) ticks += note(X(i * st), H - 6, pct(i * st, 0));
    box.innerHTML = `<svg class="kl-s" width="${W}" height="${H}" role="img" aria-label="Kelly ${pct(f, 0)} of the equity, open loss ${pct(now, 0)}">
      <clipPath id="kl-a"><rect width="${W}" height="${z.toFixed(1)}"/></clipPath><clipPath id="kl-b"><rect y="${z.toFixed(1)}" width="${W}" height="${(H - B - z).toFixed(1)}"/></clipPath>
      <line x1="0" x2="${W}" y1="${z.toFixed(1)}" y2="${z.toFixed(1)}"/>${ticks}
      <g clip-path="url(#kl-a)">${thread(line)}</g><path class="bad" clip-path="url(#kl-b)" d="${line}"/>
      ${f > 0 ? `<path class="mk" d="M${X(f).toFixed(1)} ${(Y(g(f)) + 6).toFixed(1)}V${H - B}"/><circle cx="${X(f).toFixed(1)}" cy="${Y(g(f)).toFixed(1)}" r="4.5"/>${note(X(f), Y(g(f)) - 12, 'Kelly', 'on')}` : ''}
      ${now > 0 ? `<path class="mk" d="M${X(now).toFixed(1)} ${T}V${H - B}"/>${note(X(now), T - 8, 'Open loss', 'on')}` : ''}</svg>`;
  };
  onWidth(el, draw);
}
routes.performance = async function performance() {
  const [d, ov] = await Promise.all([api('performance'), api('overview')]); // since the restart
  if (current !== 'performance') return;
  const restart = d.cycle;
  const cache = new Map([['Since restart', d]]);
  const dataFor = async key => {
    if (!cache.has(key)) {
      const r = rangeOf(key, restart);
      cache.set(key, await api(`performance?from=${r.from}&to=${r.to}`));
    }
    return cache.get(key);
  };
  for (const v of Object.values(returnView)) if (!yearKeys(restart).includes(v.range)) v.range = 'Since restart';
  const head = (title, id, extra = '') =>
    `<div class="card-head"><h2>${title}</h2>${rangeButtons(id, restart, perfRanges[id.slice(3)], ['This week']).replace('class="seg"', 'class="seg sm"')}</div>${extra}`;
  const shown = k => (k === retKind ? '' : ' off');
  view.innerHTML =
    analysisHead() +
    `
    <div class="pg" data-s="return">
      ${RETURN_KINDS.map(([k]) => `<div class="card full${shown(k)}" data-kind="${k}" title="Money-weighted: each deposit and withdrawal counts from its date"><div class="seg ret-k" role="group" aria-label="Kind of return">${RETURN_KINDS.map(([x, , t]) => `<button data-to="${x}" class="${x === k ? 'on' : ''}">${t}</button>`).join('')}</div><div class="ret-f">${yearButtons('pf-range-' + k, restart, returnView[k].range).replace('class="seg"', 'class="seg sm"')}<div class="seg sm" id="pf-unit-${k}" role="group" aria-label="Unit">${['%', '€'].map(u => `<button class="${u === returnView[k].unit ? 'on' : ''}">${u}</button>`).join('')}</div></div><div id="pf-r${k}"></div></div>`).join('')}
      <div class="card" id="pf-goal" data-fd="goal"></div><div class="card" id="pf-kept" data-fd="kept"></div>
      <div class="card" id="pf-all-eq" data-fd="alleq" title="Transfers: deposits minus withdrawals, added up"></div><div class="card" id="pf-all-pl" data-fd="allpl"></div>
    </div>
    <div class="pg" data-s="habits">
      ${d.light?.n ? lightCard(d.light, d.summary) : ''}${hoursCard(d.hours)}
      <div class="card" data-fd="wd">${head('P/L by weekday', 'pr-wd', '')}<div id="pf-wd"></div></div>
      <div class="card" data-fd="inst">${head('Instruments', 'pr-inst', '')}<div id="pf-inst"></div></div>
    </div>
    <div class="pg" data-s="risk">
      <div class="card">${head('Drop from the peak', 'pr-dd', '<p class="muted tiny" id="pf-dd-sum" style="margin:0 0 6px">Live P/L below its best level</p>')}<div id="pf-dd"></div></div>
      <div class="card">${head('Open loss', 'pr-z', `<p class="muted tiny" style="margin:0 0 6px">Share of equity · alerts at ${pct(d.alertWarn, 0)} and ${pct(d.alertCrit, 0)}</p>`)}<div id="pf-z"></div></div>
      <div class="card full" id="kelly"></div>
    </div>`;
  applyLens();
  view.querySelectorAll('[data-to]').forEach(
    b =>
      (b.onclick = () => {
        retKind = b.dataset.to;
        localStorage.setItem('retKind', retKind);
        view.querySelectorAll('[data-kind]').forEach(c => c.classList.toggle('off', c.dataset.kind !== retKind));
        drawReturn(retKind);
      }),
  );
  if (lens === 'risk') kellyCard($('#kelly'), ov);
  if (lens === 'habits') {
    if ($('#pf-hr')) onWidth($('#pf-hr'), () => hoursChart($('#pf-hr'), d.hours));
    const lt = $('#pf-lt .lt-f');
    if (lt) onWidth(lt, () => threadFace(lt.firstElementChild, lt.clientWidth, lt.clientHeight, d.light.n, d.light.dark));
  }
  // each chart has its own period and its own unit: % (money-weighted return) or € (gain added up over the period)
  const drawReturn = kind => {
    const el = $('#pf-r' + kind),
      old = el.querySelector('.pf-curve')?._lwc;
    if (old) {
      liveCharts.delete(old);
      try {
        old.remove();
      } catch {}
    }
    const { range, unit } = returnView[kind],
      euro = unit === '€',
      r = moneyReturn(ov.series, restart, range, kind),
      all = range === 'Since restart',
      stat = (l, v, t) => `<div><span>${l}</span><b class="${cls(v)}">${t}</b></div>`;
    if (!r || (!euro && (r.total == null || r.days.at(-1).total == null))) {
      el.innerHTML = '<div class="empty">Not enough data</div>';
      return;
    }
    const month = r.months ? r.gain / r.months : null,
      gain = stat('Gain', r.gain, signed(r.gain));
    const figures = euro
      ? month == null
        ? ''
        : (all ? stat('Average per year', month, signed(month * 12)) : '') + stat('Average per month', month, signed(month))
      : (all ? stat('Per year', r.yearly, spct(r.yearly, 0)) : '') + stat('Per month', r.monthly, spct(r.monthly, 1)) + gain;
    const sum = euro ? r.gain : (r.total ?? r.days.at(-1).total);
    el.innerHTML = `<div class="ret-t"><b class="big ${cls(sum)}" data-up>${euro ? signed(sum) : spct(sum, 0)}</b><span class="muted">${euro ? 'Gain' : 'Return'} ${all ? 'since the restart' : 'in ' + range}</span></div><div class="mb-head">${figures}</div><div class="pf-curve"></div>`;
    lineChart(el.querySelector('.pf-curve'), {
      x: r.days.map(x => x.date),
      height: 300,
      nav: false,
      fmt: euro ? v => eur(v) : v => spct(v, 0),
      series: [
        {
          name: euro ? 'Gain' : 'Return',
          color: 'var(--neg-fill)',
          baseline: true,
          values: r.days.map(x => (euro ? Math.round(x.gain * 100) / 100 : x.total)),
        },
      ],
    });
  };
  const drawReturns = () => drawReturn(retKind);
  for (const [kind] of RETURN_KINDS)
    for (const part of ['range', 'unit'])
      $(`#pf-${part}-${kind}`).onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        returnView[kind][part] = b.textContent;
        b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        drawReturn(kind);
      };
  const drawDD = async () => {
    const p = await dataFor(perfRanges.dd),
      s = p.series;
    $('#pf-dd-sum').textContent =
      `Live P/L below its best level · worst ${signed(p.summary.maxDD)}${p.summary.maxDDDate ? ' on ' + fdate(p.summary.maxDDDate) : ''}`;
    lineChart($('#pf-dd'), {
      x: s.map(r => r.date),
      height: 240,
      series: [{ name: 'Drop from the peak', color: 'var(--neg-fill)', baseline: true, values: s.map(r => r.dd) }],
    });
  };
  const drawZ = async () => {
    const p = await dataFor(perfRanges.z),
      s = p.series;
    lineChart($('#pf-z'), {
      x: s.map(r => r.date),
      height: 240,
      fmt: v => pct(v, 0),
      series: [
        {
          name: 'Open loss / equity',
          color: 'var(--s2)',
          values: s.map(r => r.zShare),
          levels: [
            { price: d.alertWarn, color: 'var(--warn)', title: 'Warn' },
            { price: d.alertCrit, color: 'var(--neg-fill)', title: 'Critical' },
          ],
        },
      ],
    });
  };
  const drawInst = async () => {
    const p = await dataFor(perfRanges.inst),
      li = p.instruments,
      max = Math.max(1, ...li.map(i => Math.abs(i.pl)));
    $('#pf-inst').innerHTML = li.length
      ? `<div class="in-list">${li.map((i, n) => `<div class="in-row" title="${esc(i.instrument)}: ${signed(i.pl, 2)}"><span class="in-n">${n + 1}</span><div class="in-t"><b>${esc(i.instrument)}</b><div><span class="in-tag" style="--w:${((i.wins / i.n) * 100).toFixed(0)}%">${share(i.wins, i.n)} won</span><span class="muted tiny">${i.n}<em class="in-w"> position${i.n === 1 ? '' : 's'}</em></span></div></div><span class="in-v ${cls(i.pl)}" style="--k:${(0.12 + (Math.abs(i.pl) / max) * 0.4).toFixed(2)}">${i.pl < 0 ? '−' : '+'}${shortNum(Math.abs(i.pl))}</span></div>`).join('')}</div>`
      : '<div class="empty">No closed positions in this range</div>';
  };
  // P/L by weekday: one pill per day, gains filled from the top, losses hatched under; the best day labelled
  const drawWd = async () => {
    const r = rangeOf(perfRanges.wd, restart),
      rows = ov.series.filter(x => x.date >= r.from && x.date <= r.to && x.pl);
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(name => ({ name, up: 0, down: 0, n: 0 }));
    for (const x of rows) {
      const d = days[(new Date(x.date + 'T12:00:00').getDay() + 6) % 7];
      d.n++;
      if (x.pl > 0) d.up += x.pl;
      else d.down += x.pl;
    }
    const shown = days.filter((d, k) => k < 5 || d.n);
    if (!rows.length) {
      $('#pf-wd').innerHTML = '<div class="empty">No trading day in this range</div>';
      return;
    }
    const top = Math.max(1, ...shown.map(d => Math.max(d.up, -d.down))),
      net = d => d.up + d.down,
      best = shown.reduce((a, d) => (net(d) > net(a) ? d : a)),
      worst = shown.reduce((a, d) => (net(d) < net(a) ? d : a));
    $('#pf-wd').innerHTML = `<div class="wd">${shown
      .map(
        d => `<div class="wd-c${d === best && net(d) > 0 ? ' best' : ''}" title="${d.name}: ${signed(net(d), 2)} · gains ${eur(d.up)}, losses ${eur(-d.down)} · ${d.n} day${d.n === 1 ? '' : 's'}">
      <div class="wd-up"><i style="height:${((d.up / top) * 100).toFixed(1)}%"></i></div><div class="wd-dn"><i style="height:${((-d.down / top) * 100).toFixed(1)}%"></i></div>
      ${(d === best && net(d) > 0) || (d === worst && net(d) < 0) ? `<b class="wd-v ${cls(net(d))}">${signed(net(d))}</b>` : ''}<span>${d.name}</span></div>`,
      )
      .join('')}</div>`;
  };
  // the whole history. Equity = net transfers + closed P/L, so the transfers are the difference between the two
  const allCharts = {},
    zoomAll = k => {
      if (!allCharts[k]) return; // nothing to draw yet
      if (allRange[k] === 'All') allCharts[k].timeScale().fitContent();
      else
        showRange(
          allCharts[k],
          ov.series.map(r => r.date),
          rangeOf(allRange[k], restart),
        );
    }; // each chart has its own zoom
  const drawAll = () => {
    const s = ov.series,
      x = s.map(r => r.date),
      r2 = v => Math.round(v * 100) / 100;
    let c = 0;
    const pl = s.map(r => r2((c += r.pl))),
      net = s.map((r, i) => r2(r.H - pl[i])),
      after = s.map((r, i) => r2(pl[i] - (r.H - r.RT)));
    const low = Math.min(...pl);
    const lg = (col, t) => `<span><i style="background:var(--${col})"></i>${t}</span>`;
    const fill = (k, title, stats, legend) => {
      const el = $('#pf-all-' + k),
        old = el.querySelector('.pf-curve')?._lwc;
      if (old) {
        liveCharts.delete(old);
        try {
          old.remove();
        } catch {}
      }
      el.innerHTML = `<div class="card-head"><h2>${title}</h2><div class="seg sm">${['All', 'Since restart', today().slice(0, 4)].map(t => `<button class="${t === allRange[k] ? 'on' : ''}">${t}</button>`).join('')}</div></div><div class="mb-head">${stats}<div class="legend">${legend}</div></div><div class="pf-curve"></div>`;
      return el.querySelector('.pf-curve');
    };
    allCharts.eq = lineChart(fill('eq', 'Equity and transfers', '', lg('accent', 'Equity') + lg('ink-2', 'Transfers')), {
      x,
      height: 300,
      series: [
        { name: 'Equity', color: 'var(--accent)', area: true, values: s.map(r => r.H) },
        { name: 'Transfers', color: 'var(--ink-2)', step: true, values: net },
      ],
    });
    allCharts.pl = lineChart(
      fill('pl', 'Closed P/L', '', lg('ink-2', 'Closed') + lg('neg-fill', 'Live P/L') + (low < 0 ? lg('ink', 'Lowest closed') : '')),
      {
        x,
        height: 300,
        gap: [1, 0, 'rgba(240,135,90,.06)', 'rgba(240,135,90,.14)'],
        series: [
          { name: 'Live P/L', color: 'var(--neg-fill)', baseline: true, noFill: true, values: after },
          {
            name: 'Closed P/L',
            color: 'var(--ink-2)',
            dash: true,
            last: true,
            values: pl,
            levels: low < 0 ? [{ price: low, color: 'var(--ink)', title: '' }] : [],
          },
        ],
      },
    );
    for (const k of ['eq', 'pl']) if (allRange[k] !== 'All') zoomAll(k);
    $('#pf-all-pl').title = `Lowest closed P/L: ${signed(low)} on ${fdate(x[pl.indexOf(low)])}`;
  };
  for (const k of ['eq', 'pl'])
    $('#pf-all-' + k).onclick = e => {
      const b = e.target.closest('.seg button');
      if (!b) return;
      allRange[k] = b.textContent;
      b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      zoomAll(k);
    };
  // closed P/L left in the account and the capital put in. The server sends H = closed P/L + capital (opening balance included) − profit withdrawn, so the profit kept is H − capital
  let keptChart = null;
  const keptRows = ov.series.filter(r => r.date >= restart && r.L != null),
    keptX = keptRows.map(r => r.date),
    zoomKept = () => showRange(keptChart, keptX, rangeOf(keptRange, restart));
  const drawKept = () => {
    const el = $('#pf-kept'),
      old = el.querySelector('.pf-curve')?._lwc;
    if (old) {
      liveCharts.delete(old);
      try {
        old.remove();
      } catch {}
    }
    if (!keptRows.length) {
      el.innerHTML = '<div class="empty">No data</div>';
      return;
    }
    const r2 = v => Math.round(v * 100) / 100;
    let c = 0;
    const pl = keptRows.map(r => r2((c += r.pl))),
      kept = keptRows.map(r => r2(r.H - r.L)),
      out = r2(pl.at(-1) - kept.at(-1));
    el.innerHTML = `<div class="card-head"><h2>Profit and capital</h2><div class="seg sm">${yearKeys(restart)
      .map(t => `<button class="${t === keptRange ? 'on' : ''}">${t}</button>`)
      .join('')}</div></div>
      <div class="mb-head"><div class="legend"><span><i style="background:var(--accent)"></i>Profit left in the account</span><span><i style="background:var(--ink-2)"></i>Capital</span></div></div><div class="pf-curve"></div>`;
    el.title = `Closed P/L ${signed(pl.at(-1))}, profit withdrawn ${eur(out)}`;
    keptChart = lineChart(el.querySelector('.pf-curve'), {
      x: keptX,
      height: 300,
      series: [
        { name: 'Profit left in the account', color: 'var(--accent)', area: true, values: kept },
        { name: 'Capital', color: 'var(--ink-2)', step: true, values: keptRows.map(r => r.L) },
      ],
    });
    if (keptRange !== 'Since restart') zoomKept();
  };
  $('#pf-kept').onclick = e => {
    const b = e.target.closest('.seg button');
    if (!b) return;
    keptRange = b.textContent;
    b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    zoomKept();
  };
  // equity at the end of each month against the target, since the restart (the current month: today)
  let goalChart = null;
  const goalLine = targetLine(ov.series, restart),
    goalRows = ov.series
      .map((r, i) => ({ date: r.date, H: r.H, t: goalLine[i] }))
      .filter((r, i, a) => r.t != null && a[i + 1]?.date.slice(0, 7) !== r.date.slice(0, 7)),
    zoomGoal = () =>
      showRange(
        goalChart,
        goalRows.map(r => r.date),
        rangeOf(goalRange, restart),
      );
  const drawGoal = () => {
    const el = $('#pf-goal'),
      old = el.querySelector('.pf-curve')?._lwc;
    if (old) {
      liveCharts.delete(old);
      try {
        old.remove();
      } catch {}
    }
    if (!goalRows.length) {
      el.innerHTML = '<div class="empty">No data</div>';
      return;
    }
    el.innerHTML = `<div class="card-head"><h2 title="End of each month. Target: + ${TARGET_RATE * 100}% each month on the target of the month before, plus capital deposited, minus capital withdrawn">Equity against the target</h2><div class="seg sm">${yearKeys(
      restart,
    )
      .map(t => `<button class="${t === goalRange ? 'on' : ''}">${t}</button>`)
      .join('')}</div></div>
      <div class="mb-head"><div class="legend"><span><i style="background:var(--accent)"></i>Equity</span><span><i style="background:repeating-linear-gradient(90deg,var(--silver) 0 3px,transparent 3px 6px)"></i>Target</span></div></div><div class="pf-curve"></div>`;
    goalChart = lineChart(el.querySelector('.pf-curve'), {
      x: goalRows.map(r => r.date),
      height: 300,
      nav: false,
      title: t => fmonth(t.slice(0, 7)),
      series: [
        { name: 'Equity', color: 'var(--accent)', values: goalRows.map(r => r.H) },
        { name: 'Target', color: 'var(--silver)', dots: true, dotted: true, values: goalRows.map(r => r.t) },
      ],
    });
    if (goalRange !== 'Since restart') zoomGoal();
  };
  $('#pf-goal').onclick = e => {
    const b = e.target.closest('.seg button');
    if (!b) return;
    goalRange = b.textContent;
    b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    zoomGoal();
  };
  const drawers = { dd: drawDD, z: drawZ, inst: drawInst, wd: drawWd };
  for (const [k, fn] of Object.entries(drawers))
    $('#pr-' + k).onclick = async e => {
      if (e.target.tagName !== 'BUTTON') return;
      perfRanges[k] = e.target.textContent;
      $('#pr-' + k)
        .querySelectorAll('button')
        .forEach(b => b.classList.toggle('on', b === e.target));
      try {
        await fn();
      } catch (err) {
        toast(err.message);
      }
    };
  const draw = () => {
    if (lens === 'return') {
      drawReturns();
      drawAll();
      drawGoal();
      drawKept();
      return;
    }
    return Promise.all((lens === 'risk' ? ['dd', 'z'] : ['inst', 'wd']).map(k => drawers[k]()));
  };
  await draw();
  routes.performance.redraw = draw;
  bindAnalysisButtons();
};

// Outlook: latest strategy verdicts and the economic calendar
const checkName = t =>
  t
    .replace('Down-trend day risk', 'Risk of a one-way fall')
    .replace('at this VXN', 'at this volatility')
    .replace('US releases', 'US news')
    .replace('Daily momentum (RSI 14)', 'Momentum (RSI 14)'); // the labels saved with the readings
routes.outlook = async function outlook() {
  const [pos, cal] = await Promise.all([api('positions'), api('calendar')]);
  if (current !== 'outlook') return;
  const od = new Date(Date.now() - 2 * 864e5),
    old = `${od.getFullYear()}-${String(od.getMonth() + 1).padStart(2, '0')}-${String(od.getDate()).padStart(2, '0')}`;
  const VERD = { go: 'Go', wait: 'Wait', nogo: 'No-go' };
  const days = {};
  for (const e of cal) {
    const d = new Date(e.ts * 1000);
    const k = d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
    (days[k] ||= []).push(e);
  }
  view.innerHTML =
    analysisHead('Strategy verdicts and upcoming economic events') +
    say(
      (x =>
        !x ? '' : x.date < old ? `The ${esc(x.instrument)} strategy was last read on <b>${fdate(x.date)}</b>: do not rely on it.` : '')(
        pos.strategy[0],
      ),
    ) +
    `
    ${
      pos.strategy.length
        ? pos.strategy
            .map(
              s => `<div class="card" style="margin-bottom:30px"><div class="card-head"><h2>${esc(s.instrument)} strategy ${s.payload?.regime ? `<span class="muted">· ${esc(s.payload.regime)} market</span>` : ''}</h2>${s.date < old ? `<span class="badge" title="This reading is not updated any more">Outdated · was ${VERD[s.verdict] || s.verdict} on ${fdate(s.date)}</span>` : `<span class="badge ${s.verdict}">${VERD[s.verdict] || s.verdict} · ${fdate(s.date)}</span>`}</div>
      <div class="checks"${s.date < old ? ' style="opacity:.5"' : ''}>${(s.payload?.checks || [])
        .filter(c => !/^(margin used|stress test)$/i.test(c.label))
        .map(
          c =>
            `<div class="check" title="${esc(hush(c.rule || ''))}"><b>${esc(checkName(c.label))}</b><span class="badge ${c.light}">${esc(hush(c.value))}</span></div>`,
        )
        .join('')}</div>
      </div>`,
            )
            .join('')
        : '<div class="card empty" style="margin-bottom:16px">No strategy reading saved.</div>'
    }
    <div class="card"><h2 title="Medium and high impact">Economic calendar</h2>
      ${
        Object.keys(days).length
          ? Object.entries(days)
              .map(
                ([d, evs]) =>
                  `<h2 class="muted" style="margin:14px 0 6px;font-size:13px">${esc(d)}</h2><table><tbody>${evs.map(e => `<tr><td style="width:60px">${new Date(e.ts * 1000).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}</td><td style="width:50px"><b>${esc(e.country)}</b></td><td>${esc(e.title)}</td><td><span class="badge ${e.impact === 'High' ? 'nogo' : 'wait'}">${esc(e.impact)}</span></td><td class="r muted">fcst ${esc(e.forecast || '–')} · prev ${esc(e.previous || '–')}</td></tr>`).join('')}</tbody></table>`,
              )
              .join('')
          : `<div class="empty">No upcoming events saved. ${TAP === 'tap' ? 'Tap ↻ above' : 'Click “Refresh calendar”'}.</div>`
      }</div>`;
  bindAnalysisButtons();
};

// ──────────────────────────────────────────────────────────────────────────
// 18. Startup
// ──────────────────────────────────────────────────────────────────────────
$('#btn-backup').onclick = async e => {
  const btn = e.currentTarget;
  btn.disabled = true;
  try {
    const r = await api('backup', { method: 'POST' });
    toast('Backup: ' + r.file);
    loadStatus();
  } catch (err) {
    toast(err.message);
  }
  btn.disabled = false;
};
async function loadStatus() {
  try {
    const s = await api('status');
    $('#status').textContent = 'Last backup: ' + (s.latestBackup || 'none') + syncText(s.sync);
    if (s.sync && !loadStatus.on) {
      loadStatus.on = true;
      setInterval(loadStatus, 60e3);
    }
  } catch {}
}
const syncText = y =>
  !y
    ? ''
    : ' · iPhone: ' +
      (y.error
        ? 'not synced (' + y.error + ')'
        : y.at
          ? 'synced ' + new Date(y.at).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })
          : 'syncing…') +
      (y.failed ? ` · ${y.failed} not applied` : '');
// full-screen charts: a button at the top right of every card that holds a chart
const ZOOM_CH = '.tv-lightweight-charts, .mb, #nw-chart, #pf-wd > .wd, .jd, .bd-bub';
const ZOOM_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';
const ZOOM_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
// Safari: the chart library measures its drawings on the screen. In a card turned on its side, width and height would be swapped and the
// chart stretched and blurred. Without that measure it takes the real size of the drawing.
const onScreen = HTMLCanvasElement.prototype.getClientRects;
HTMLCanvasElement.prototype.getClientRects = function () {
  return this.closest('.zoomed') ? [] : onScreen.call(this);
};
let zoomed = null;
function addZooms() {
  view.querySelectorAll(ZOOM_CH).forEach(ch => {
    const card = ch.closest('.card, .frame, main section');
    if (!card || card === zoomed || card.querySelector(':scope > .zoom-btn')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'zoom-btn';
    b.title = 'Full screen';
    b.setAttribute('aria-label', 'Full screen');
    b.innerHTML = ZOOM_IC;
    b.onclick = e => {
      e.stopPropagation();
      zoomed === card ? unzoom() : zoomIn(card);
    };
    card.classList.add('has-zoom');
    card.appendChild(b);
  });
}
function zoomIn(card) {
  if (zoomed) unzoom();
  card.querySelectorAll(ZOOM_CH).forEach(ch => {
    const box = ch.classList.contains('tv-lightweight-charts') ? ch.parentElement : ch;
    box.classList.add('zbox');
    for (let p = box.parentElement; p && p !== card; p = p.parentElement) p.classList.add('zgrow');
  });
  card._ph = document.createComment('zoom');
  card.before(card._ph);
  document.body.appendChild(card);
  card.classList.add('zoomed');
  document.body.classList.add('zoom-on');
  zoomed = card;
  const b = card.querySelector(':scope > .zoom-btn');
  b.innerHTML = ZOOM_X;
  b.title = 'Close';
  b.setAttribute('aria-label', 'Close full screen');
}
function unzoom() {
  const card = zoomed;
  if (!card) return;
  zoomed = null;
  card.classList.remove('zoomed');
  document.body.classList.remove('zoom-on');
  card.querySelectorAll('.zbox, .zgrow').forEach(e => e.classList.remove('zbox', 'zgrow'));
  const b = card.querySelector(':scope > .zoom-btn');
  b.innerHTML = ZOOM_IC;
  b.title = 'Full screen';
  b.setAttribute('aria-label', 'Full screen');
  if (card._ph?.isConnected) card._ph.replaceWith(card);
  else card.remove();
}
addEventListener('keydown', e => {
  if (e.key === 'Escape' && zoomed) {
    e.preventDefault();
    unzoom();
  }
});
// ---- Budget › Joint: the page to share. Whole amounts, nothing personal; Share sends a picture, nothing goes online
let jointSel = null;
const JT_COL = c => css(`var(${FAM[Object.keys(FAM_GROUPS).find(k => FAM_GROUPS[k].includes(c.group))]?.[1] || '--s2'})`);
const jtMonth = m => new Date(m + '-15T12:00:00').toLocaleString('en-US', { month: 'long', year: 'numeric' });
routes.joint = async function joint() {
  const d = await api('joint' + (jointSel ? `?month=${jointSel}` : ''));
  if (current !== 'joint') return;
  const at = d.months.indexOf(d.month),
    top = Math.max(1, ...d.cats.map(c => c.total)),
    both = d.me + d.other;
  const ends = (d.ends || []).map(x => ({ m: x.month, v: x.v })),
    cv = ends.length > 1;
  const part = v => pct(d.income.total ? v / d.income.total : null),
    paidIn = d.deposits.filter(j => {
      const s = j.person === 'me' ? d.income.mine : d.income.theirs;
      return j.date >= s.from && j.date <= s.to;
    }); // the deposits of this month only, each one with their own dates
  view.innerHTML = `
    <h1 class="sr">Joint account</h1><div class="jt-g"><div>
      ${heroHtml(cv ? 'duo cv' : 'duo', `<span class="stp"><button class="st" data-j="-1" aria-label="Previous month" ${at > 0 ? '' : 'disabled'}>‹</button>${jtMonth(d.month)}<button class="st" data-j="1" aria-label="Next month" ${at < d.months.length - 1 ? '' : 'disabled'}>›</button></span>`, eur(d.total), `spent together${d.cats[0] && d.total > 0 ? `, ${pct(d.cats[0].total / d.total, 0)} on ${esc(cat(d.cats[0].category)).toLowerCase()}` : ''}`)}
      <div class="jt-s1"><div class="t3"><div><small>Deposits</small><b>${eur(d.income.total)}</b><button type="button" id="jt-add" class="jt-a" aria-label="Add a deposit">+ Add</button></div><div><small>Paid by me</small><b class="jt-me">${eur(d.income.me)}</b><span>${part(d.income.me)}</span></div><div><small>Paid by Partner</small><b class="jt-ot">${eur(d.income.other)}</b><span>${part(d.income.other)}</span></div></div>
        ${d.income.next ? `<p class="muted tiny jt-pd">${eur(d.income.next)} already for next month</p>` : ''}
        ${both > 0 || d.left != null ? `<div class="card">${both > 0 ? `<p class="muted tiny jt-al">All deposits since the start${cv ? `<svg width="49" height="30" viewBox="-31 -31 96 62" aria-hidden="true">${rings(0, 0)}</svg>` : ''}</p><div class="jt-p"><i style="flex:${Math.max(0, d.me)}"></i><i style="flex:${Math.max(0, d.other)}"></i></div><div class="jt-2 muted tiny"><span>Me ${eur(d.me)} · ${pct(Math.max(0, d.me) / both, 0)}</span><span>Partner ${eur(d.other)} · ${pct(Math.max(0, d.other) / both, 0)}</span></div>` : ''}${d.left == null ? '' : `<div class="jt-2 jt-lf"><span>Left on the account</span><b>${eur(d.left)}</b></div>`}</div>` : ''}</div></div><div>
      <div class="card jt-c"><div class="card-head"><h2>Where the money went</h2><button id="jt-share" class="jt-s">Share</button></div>
        ${d.cats.map(c => `<div class="jt-r" title="${esc(cat(c.category))}: ${eur(c.total, 2)}"><span>${esc(cat(c.category))}</span><i><u style="width:${((Math.max(0, c.total) / top) * 100).toFixed(1)}%;background:${JT_COL(c)}"></u></i><b>${eur(c.total)}</b></div>`).join('') || '<div class="empty">No transactions</div>'}</div>
      <div class="card" data-fd="jdep"><div class="card-head"><h2>Deposits</h2><span class="muted tiny">${TAP} a deposit to change it</span></div><div class="scroll-box"><table><thead><tr><th>Date</th><th>Who</th><th class="r">Deposit</th></tr></thead><tbody>${paidIn.map((j, i) => `<tr data-dep="${i}" tabindex="0" title="Change or delete"><td>${fdate(j.date)}</td><td>${j.person === 'me' ? 'Me' : 'Partner'}</td><td class="r">${eur(j.amount, 2)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">No deposits this month</td></tr>'}</tbody></table></div></div>
    </div></div>`;
  heroBg(monthDone(d.month), {
    pts: ends,
    mark: at < ends.length - 1 ? at : -1, // the whole thread on every month, with a point on the one of the page
    label: 'Left on the joint accounts, month by month since November',
    name: r => jtMonth(r.m),
    read: r => [eur(r.v), r.m === budgetNow() ? 'left today' : 'left at the end', r.v < 0 ? 'neg' : ''],
    tips: r => [['Left on the account', eur(r.v)]],
  });
  view.querySelectorAll('[data-j]').forEach(
    b =>
      (b.onclick = () => {
        jointSel = d.months[at + +b.dataset.j];
        render();
      }),
  );
  $('#jt-add').onclick = () => depositForm();
  view.querySelectorAll('[data-dep]').forEach(r => {
    r.onclick = () => depositForm(paidIn[+r.dataset.dep]);
    r.onkeydown = e => {
      if (e.key === 'Enter') r.onclick();
    };
  });
  const btn = $('#jt-share');
  btn.disabled = true;
  await document.fonts?.ready;
  const blob = await new Promise(r => jointPicture(d).toBlob(r, 'image/png'));
  if (!btn.isConnected || !blob) return; // ready before the tap: Safari only shares straight from a tap
  const file = new File([blob], `joint-account-${d.month}.png`, { type: 'image/png' });
  btn.disabled = false;
  btn.onclick = async () => {
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast('Picture saved');
  };
};
// a year of the tax reserve: what is left to pay, or the year paid. A payment without an amount covers the whole reserve
const taxLeft = t => (t.paid ? (t.sum == null ? 0 : Math.max(0, t.amount - t.sum)) : t.amount);
const taxLine = t => {
  const done = t.paid && taxLeft(t) < 1;
  return `<button type="button" class="${done ? 'done' : ''}" data-tx="${t.year}"><b>${t.year}</b><span>${t.pl > 0 ? `${pct(t.rate, t.rate === 0.3 ? 0 : 1)} of <span class="nb">${signed(t.pl)}</span> closed` : 'No gain to tax'}${t.paid ? `<small>Paid ${t.sum == null ? '' : `${eur(t.sum)}, `}${fdate(t.paid)}</small>` : ''}</span><b>${eur(done ? (t.sum ?? t.amount) : taxLeft(t))}</b></button>`;
};
// the tax paid for a year, its date and its amount: only noted, no balance and no trade changes
function taxForm(taxes, year) {
  const box =
      openPanel(`<div class="ed"><div class="drawer-head"><div><div class="eyebrow">Tax reserve</div><h2>Pay tax</h2></div><button class="icon close" title="Close" aria-label="Close" onclick="closePanel()">✕</button></div>
    <form class="form" id="tx-f"><label class="field">Gains of<select name="year">${taxes.map(t => `<option ${t.year === year ? 'selected' : ''}>${t.year}</option>`).join('')}</select></label><label class="field">Amount (€)<input name="amount" inputmode="decimal" required autocomplete="off"></label><label class="field">Date<input type="date" name="date" max="${today()}" required></label><button>Save</button><button type="button" class="ghost" id="tx-del">Not paid</button></form></div>`),
    f = box.querySelector('form'),
    del = $('#tx-del'),
    now = () => taxes.find(t => t.year === +f.year.value);
  const fill = () => {
    const t = now();
    f.amount.value = (t.sum ?? t.amount) || '';
    f.date.value = t.paid || today();
    del.hidden = !t.paid;
  };
  fill();
  f.year.onchange = fill;
  const put = (y, b) => api('taxes/' + y, { method: 'PUT', body: b }),
    save = async (msg, b) => {
      const t = now(),
        was = t.paid ? { date: t.paid, amount: t.sum ?? t.amount } : { date: null };
      f.querySelectorAll('button').forEach(x => (x.disabled = true));
      try {
        await put(t.year, b);
        closePanel();
        await refreshAll();
        toast(msg, () => put(t.year, was));
      } catch (err) {
        f.querySelectorAll('button').forEach(x => (x.disabled = false));
        toast(err.message);
      }
    };
  f.onsubmit = e => {
    e.preventDefault();
    const amount = Number(clean(f.amount.value));
    if (!(amount > 0)) return toast('Invalid amount');
    save('Tax payment saved', { date: f.date.value, amount });
  };
  del.onclick = () => save('Tax payment removed', { date: null });
}
// who, how much, when: the deposit is only noted, the balances of the accounts are updated in Wealth. j = the deposit to change
function depositForm(j) {
  const box =
      openPanel(`<div class="ed"><div class="drawer-head"><div><div class="eyebrow">Joint account</div><h2>${j ? 'Change the deposit' : 'Add a deposit'}</h2></div><button class="icon close" title="Close" aria-label="Close" onclick="closePanel()">✕</button></div>
    <form class="form" id="jd-f"><label class="field">Who<select name="person"><option value="me">Me</option><option value="other" ${j && j.person !== 'me' ? 'selected' : ''}>Partner</option></select></label><label class="field">Amount (€)<input name="amount" inputmode="decimal" required autocomplete="off" value="${j ? j.amount : ''}"></label><label class="field">Date<input type="date" name="date" value="${j ? j.date : today()}" max="${today()}" required></label><button>${j ? 'Save' : 'Add'}</button>${j ? '<button type="button" class="ghost" id="jd-del">Delete</button>' : ''}</form>
    <p class="muted tiny">Then update the balances in Wealth.</p></div>`),
    f = box.querySelector('form'),
    all = f.querySelectorAll('button');
  if (!j) f.amount.focus();
  const change = (from, to) => api('joint/deposits/change', { method: 'POST', body: { from, to } }),
    add = b => api('joint/deposits', { method: 'POST', body: b });
  const go = async (msg, act) => {
    all.forEach(b => {
      b.disabled = true;
    });
    try {
      const undo = await act();
      closePanel();
      await refreshAll();
      toast(msg, undo);
    } catch (err) {
      all.forEach(b => {
        b.disabled = false;
      });
      toast(err.message);
    }
  };
  const was = j && { date: j.date, person: j.person, amount: j.amount };
  f.onsubmit = e => {
    e.preventDefault();
    const amount = Number(clean(f.amount.value)),
      b = { date: f.date.value, person: f.person.value, amount };
    if (!amount) return toast('Invalid amount');
    if (j)
      go('Deposit changed', async () => {
        await change(was, b);
        return () => change(b, was);
      });
    else go('Deposit added', async () => undoAdd('joint/deposits', (await add(b)).id));
  };
  if (j)
    $('#jd-del').onclick = () =>
      go('Deposit deleted', async () => {
        await change(was, null);
        return () => add(was);
      });
}
function jointPicture(d) {
  const was = quiet;
  quiet = false;
  try {
    return jointDraw(d);
  } finally {
    quiet = was;
  } // a picture to send always has its amounts
}
function jointDraw(d) {
  const W = 393,
    P = 32,
    rows = d.cats.length,
    H = 66 + 128 + rows * 30 + 12 + 132 + (d.left == null ? 0 : 74) + 8,
    cv = document.createElement('canvas'),
    g = cv.getContext('2d'),
    top = Math.max(1, ...d.cats.map(c => c.total)),
    both = d.me + d.other;
  cv.width = W * 3;
  cv.height = H * 3;
  g.scale(3, 3);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1f1d1a');
  bg.addColorStop(1, '#0c0b0a');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const box = (x, y, w, h, r, fill, line) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
    if (line) {
      g.strokeStyle = line;
      g.stroke();
    }
  };
  const txt = (t, x, y, size, col, right, wt = 400) => {
      g.font = `${wt} ${size}px ${css('var(--display)')}`;
      g.textAlign = right ? 'right' : 'left';
      g.fillStyle = col;
      g.fillText(t, x, y);
    },
    dim = '#d6c59b',
    ink = '#f9f6f0',
    blue = '#cfb270',
    gold = '#f4d77a';
  const card = (y, h) => box(14, y, W - 28, h, 20, 'rgba(50,47,41,.62)', 'rgba(218,202,163,.14)');
  txt('Joint account', 20, 42, 24, ink, false, 600);
  let y = 62,
    h = 116 + rows * 30;
  card(y, h);
  txt(`${jtMonth(d.month)}, spent together`, P, y + 32, 13, dim);
  txt(eur(d.total), P, y + 76, 40, ink, false, 600);
  d.cats.forEach((c, i) => {
    const b = y + 118 + i * 30;
    txt(cat(c.category), P, b, 14, ink);
    if (c.total > 0) box(162, b - 9, Math.max(4, (c.total / top) * 128), 8, 4, JT_COL(c));
    txt(eur(c.total), W - P, b, 14, ink, true, 500);
  });
  y += h + 12;
  card(y, 120);
  txt('Total paid in by each', P, y + 30, 13, dim);
  if (both > 0) {
    const w = W - 2 * P - 3,
      m = Math.min(1, Math.max(0, d.me / both)) * w;
    if (m > 0) box(P, y + 44, m, 12, 6, blue);
    if (m < w) box(P + m + 3, y + 44, w - m, 12, 6, gold);
  }
  txt('Me', P, y + 78, 13, dim);
  txt(eur(d.me), P, y + 101, 20, blue, false, 600);
  txt('Partner', W - P, y + 78, 13, dim, true);
  txt(eur(d.other), W - P, y + 101, 20, gold, true, 600);
  if (d.left != null) {
    y += 132;
    card(y, 62);
    txt('Left on the account', P, y + 36, 13, dim);
    txt(eur(d.left), W - P, y + 38, 20, ink, true, 600);
  }
  return cv;
}
// a table with more to read on the right or below fades on that side (.fx, .fy in style.css)
const fadeEdges = el => {
  el.classList.toggle('fx', el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  el.classList.toggle('fy', el.scrollHeight - el.clientHeight - el.scrollTop > 4);
};
const tableEdges = () => view.querySelectorAll('.scroll-box, .table-wrap').forEach(fadeEdges);
view.addEventListener('scroll', e => e.target.matches?.('.scroll-box, .table-wrap') && fadeEdges(e.target), {
  passive: true,
  capture: true,
});
addEventListener('resize', tableEdges);
view.addEventListener('click', () => requestAnimationFrame(tableEdges)); // a card just unfolded
addEventListener('hashchange', () => {
  if (zoomed) unzoom();
});
// one piece of stitched leather signs each page: the coloured strip of figures, or else the first card
function signature() {
  const seen = e => e.offsetParent && !e.closest('.scene, .land') && !e.matches('.scene, .land, .tv, .nw-k'),
    first = [...view.querySelectorAll('.t3, .strip')].find(seen) || [...view.querySelectorAll('.card, .split > * > section')].find(seen);
  for (const e of view.querySelectorAll('.sig')) if (e !== first) e.classList.remove('sig');
  first?.classList.add('sig');
}
{
  let pend = 0;
  new MutationObserver(() => {
    if (!pend)
      pend = requestAnimationFrame(() => {
        pend = 0;
        addZooms();
        fitT3();
        tableEdges();
        signature();
      });
  }).observe(view, { childList: true, subtree: true });
}
loadStatus();
render();

// ──────────────────────────────────────────────────────────────────────────
// 19. Search: pages, figures and transactions from one field
// ──────────────────────────────────────────────────────────────────────────
const FIND = [
  ['Net worth', 'wealth/overview', 'wealth total patrimoine made over time'],
  ['Live equity', 'trading/now', 'trading account money real-time'],
  ['Total profit', 'trading/performance/results', 'gain capital realised closed'],
  ['Risk and stress test', 'trading/now', 'power reserve shock margin unrealised open loss buffer'],
  ['Open positions', 'trading/positions/open', 'in motion overnight'],
  ['What if', 'trading/positions/scenario', 'scenario calculator stress shock test'],
  ['Market prices', 'trading/markets/prices', 'market pulse grid levels chart nasdaq oil dax'],
  ['Market hours', 'trading/markets/hours', 'open close session'],
  ['Economic calendar', 'trading/markets/outlook', 'news events strategy outlook'],
  ['Results calendar', 'trading/journal/daily', 'journal days trades'],
  ['Weekly results', 'trading/journal/weekly', 'journal'],
  ['Monthly results', 'trading/journal/monthly', 'journal fabric'],
  ['Yearly results', 'trading/journal/annually', 'journal annual'],
  ['Return', 'trading/performance/return', 'performance percent'],
  ['Habits', 'trading/performance/habits', 'hours weekday instrument best day'],
  ['Drop from the peak', 'trading/performance/risk', 'drawdown peak risk'],
  ['Kelly', 'trading/performance/risk', 'kelly size bet risk'],
  ['Budget of the month', 'budget/month', 'left spending your pace plan'],
  ['Budget of the year', 'budget/year', 'spending targets year path travel'],
  ['Transactions', 'budget/transactions', 'expenses list'],
  ['Joint account', 'budget/joint', 'couple shared'],
  ['Debts', 'wealth/debts', 'loans credit repay amex'],
  ['Hallmarks', 'wealth/goals', 'milestones goals badges'],
  ['In working order', 'wealth/goals', 'financial health score'],
  ['Savings goals', 'wealth/goals', 'saving'],
  ['Accounts', 'wealth/overview', 'balances bank cash movements'],
];
function closeFind() {
  const el = document.getElementById('find-w');
  if (el && !el.hidden) {
    el.hidden = true;
    document.body.classList.remove('drawer-open');
  }
}
async function openFind() {
  let el = document.getElementById('find-w');
  if (!el) {
    el = document.createElement('div');
    el.id = 'find-w';
    document.body.append(el);
  }
  el.innerHTML = `<div class="adds-bg"></div><div class="fd" role="dialog" aria-label="Search"><div class="fd-t"><input id="fd-q" type="search" placeholder="Groceries, 45.90, Revolut, debts" aria-label="Search everywhere" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><button type="button" class="link-btn" id="fd-x">Close</button></div><div id="fd-l"></div></div>`;
  el.hidden = false;
  document.body.classList.add('drawer-open');
  const q = $('#fd-q'),
    box = $('#fd-l');
  q.focus(); // straight from the tap, or the keyboard stays closed
  const [ov, w, meta] = await Promise.all([api('overview').catch(() => null), api('wealth').catch(() => null), api('budget/meta')]);
  if (el.hidden || !box.isConnected) return;
  const now = w?.now,
    T = w && debtTotals(w),
    figs = { 'Net worth': now?.total, 'Live equity': ov?.kpi.realtime, Debts: T?.left },
    all = Object.values(meta.groups).flat();
  let hits = [],
    n = 0,
    timer = 0;
  const norm = t =>
    String(t)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  const show = async () => {
    const t = norm(q.value.trim()),
      k = ++n,
      words = t.split(/\s+/),
      pages = FIND.filter(([a, , more]) => !t || words.every(x => norm(a + ' ' + more).includes(x))).slice(0, t ? 5 : 8),
      cats = t ? all.filter(c => norm(cat(c)).includes(t)) : [];
    const r =
      t.length > 1
        ? await api(
            `budget/search?q=${encodeURIComponent(t.replace(/(\d),(\d)/g, '$1.$2').replace('€', ''))}&cats=${cats.map(encodeURIComponent).join(',')}`,
          ).catch(() => null)
        : null;
    if (k !== n) return;
    hits = r?.entries || [];
    box.innerHTML =
      (r?.n
        ? `<h2>Totals</h2><div class="fd-s"><div><span>${fmonth(r.month)}</span><b>${eur(r.monthTotal)}</b></div><div><span>${r.month.slice(0, 4)}</span><b>${eur(r.yearTotal)}</b></div><div><span>Transactions</span><b>${r.n}</b></div></div>`
        : '') +
        (pages.length
          ? `<h2>${t ? 'Pages' : 'Go to'}</h2>${pages.map(([a, to]) => `<a class="fd-p" href="#/${to}">${icon(to.split('/')[0])}<span>${a}</span>${figs[a] != null ? `<b>${eur(figs[a])}</b>` : ''}</a>`).join('')}`
          : '') +
        (hits.length
          ? `<h2>Transactions</h2>${hits.map((e, i) => `<button type="button" class="bd-line" data-h="${i}">${catIcon(e.category, meta)}<span class="bd-what">${esc(cat(e.category))}<small class="muted">${fdate(e.date)} · ${esc(e.account)}${e.label ? ' · ' + esc(e.label) : ''}</small></span><span class="bd-am"><b class="${e.amount < 0 ? 'pos' : ''}">${e.amount < 0 ? '+' : ''}${ct(eur(Math.abs(e.full ?? e.amount), 2))}</b></span></button>`).join('')}${r.n > hits.length ? `<p class="muted tiny">The ${hits.length} most recent of ${r.n}</p>` : ''}`
          : '') || '<div class="empty">Nothing found</div>';
  };
  q.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(show, 140);
  };
  q.onkeydown = e => {
    if (e.key === 'Enter') {
      if (PHONE.matches) q.blur();
      else box.querySelector('a, button')?.click();
    }
  };
  el.onclick = e => {
    if (e.target.classList.contains('adds-bg') || e.target.id === 'fd-x') return closeFind();
    const a = e.target.closest('a');
    if (a) return closeFind();
    const b = e.target.closest('[data-h]');
    if (b) {
      closeFind();
      const x = hits[+b.dataset.h];
      if (x.source !== 'regul') entrySheet(x);
    }
  };
  show();
}
$('#find').onclick = openFind;
addEventListener('keydown', e => {
  if (e.key === 'Escape') closeFind();
  else if (
    ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !e.target.closest('input, textarea, select'))) &&
    !document.body.classList.contains('drawer-open')
  ) {
    e.preventDefault();
    openFind();
  }
});
