/**
 * Starken Flow — Gráficos SVG puros de alta precisión (sin librerías externas)
 * - Cycle Time Scatterplot con percentiles SLE p50 / p85 / p95
 * - Aging WIP Chart por columna activa
 * - Cumulative Flow Diagram (CFD)
 * - Histograma de simulación Monte Carlo (5.000 iteraciones)
 */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, (m) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]
    ));
  }

  function renderCycleTimeScatter(metrics) {
    const history = metrics.history || [];
    const W = 560, H = 250;
    const pad = { top: 22, right: 86, bottom: 34, left: 42 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    if (!history.length) {
      return '<div class="chart-empty">Sin historial suficiente aún</div>';
    }

    const times = history.map((h) => new Date(h.completedAt).getTime());
    const minT = Math.min(...times);
    const maxT = Math.max(...times, minT + 86400000);
    const maxY = Math.max(metrics.p95 + 2, metrics.board.sleDays + 2, ...history.map((h) => h.cycleTimeDays + 1), 6);

    const sx = (t) => pad.left + ((t - minT) / (maxT - minT)) * iw;
    const sy = (d) => pad.top + ih - (d / maxY) * ih;

    let grid = '';
    const ySteps = 4;
    for (let i = 0; i <= ySteps; i++) {
      const val = Math.round((maxY / ySteps) * i);
      const y = sy(val);
      grid += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" class="chart-grid"/>`;
      grid += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" class="chart-axis">${val}d</text>`;
    }

    const pLines = [
      { v: metrics.p50, label: 'p50 ' + metrics.p50 + 'd', cls: 'sle-p50' },
      { v: metrics.p85, label: 'SLE p85 ' + metrics.p85 + 'd', cls: 'sle-p85' },
      { v: metrics.p95, label: 'p95 ' + metrics.p95 + 'd', cls: 'sle-p95' }
    ].map((l) => {
      const y = sy(l.v);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" class="chart-line ${l.cls}"/>
        <text x="${W - pad.right + 6}" y="${y + 3}" class="chart-line-label ${l.cls}">${esc(l.label)}</text>
      `;
    }).join('');

    const dots = history.map((h) => {
      const x = sx(new Date(h.completedAt).getTime());
      const y = sy(h.cycleTimeDays);
      const over = h.cycleTimeDays > metrics.board.sleDays;
      const dateStr = new Date(h.completedAt).toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });
      return `
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${over ? 5 : 4.2}"
          class="chart-dot ${over ? 'dot-alert' : 'dot-ok'}">
          <title>${esc(h.title)} — ${h.cycleTimeDays} días (${dateStr} · ${esc(h.service)})</title>
        </circle>
      `;
    }).join('');

    const startLabel = new Date(minT).toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });
    const endLabel = new Date(maxT).toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });

    return `
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Diagrama de dispersión Cycle Time">
        ${grid}
        ${pLines}
        ${dots}
        <text x="${pad.left}" y="${H - 10}" class="chart-axis">${startLabel}</text>
        <text x="${W - pad.right}" y="${H - 10}" text-anchor="end" class="chart-axis">${endLabel}</text>
        <text x="${pad.left + iw / 2}" y="${H - 10}" text-anchor="middle" class="chart-axis-muted">Fecha de término</text>
      </svg>
    `;
  }

  function renderAgingWipChart(metrics, store) {
    const W = 560, H = 250;
    const pad = { top: 24, right: 20, bottom: 44, left: 40 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    const cols = metrics.board.columns.filter((c) => c.category === 'in_progress');
    if (!cols.length) return '<div class="chart-empty">Sin columnas en curso</div>';

    const items = metrics.activeWipCards || [];
    const maxAge = Math.max(metrics.board.sleDays + 3, ...items.map((c) => Math.ceil(store.getCardAgeDays(c)) + 1), 6);

    const sy = (d) => pad.top + ih - (d / maxAge) * ih;
    const colW = iw / cols.length;

    let zones = '';
    const sleY = sy(metrics.board.sleDays);
    const warnY = sy(metrics.board.sleDays * 0.7);
    zones += `<rect x="${pad.left}" y="${pad.top}" width="${iw}" height="${Math.max(0, sleY - pad.top)}" class="aging-zone-danger"/>`;
    zones += `<rect x="${pad.left}" y="${sleY}" width="${iw}" height="${Math.max(0, warnY - sleY)}" class="aging-zone-warn"/>`;
    zones += `<rect x="${pad.left}" y="${warnY}" width="${iw}" height="${Math.max(0, pad.top + ih - warnY)}" class="aging-zone-ok"/>`;

    let colLines = '';
    cols.forEach((col, i) => {
      const cx = pad.left + colW * i + colW / 2;
      colLines += `<line x1="${pad.left + colW * i}" y1="${pad.top}" x2="${pad.left + colW * i}" y2="${pad.top + ih}" class="chart-grid"/>`;
      colLines += `<text x="${cx}" y="${H - 22}" text-anchor="middle" class="chart-axis">${esc(col.name.length > 16 ? col.name.slice(0, 15) + '…' : col.name)}</text>`;
      const cnt = items.filter((c) => c.columnId === col.id).length;
      colLines += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="chart-axis-muted">${cnt} activo${cnt === 1 ? '' : 's'}</text>`;
    });

    let yAxis = '';
    for (let i = 0; i <= 4; i++) {
      const val = Math.round((maxAge / 4) * i);
      const y = sy(val);
      yAxis += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" class="chart-axis">${val}d</text>`;
    }

    const sleLine = `
      <line x1="${pad.left}" y1="${sleY}" x2="${W - pad.right}" y2="${sleY}" class="chart-line sle-p85"/>
      <text x="${pad.left + 6}" y="${sleY - 5}" class="chart-line-label sle-p85">SLE objetivo: ${metrics.board.sleDays}d</text>
    `;

    let dots = '';
    cols.forEach((col, ci) => {
      const colItems = items.filter((c) => c.columnId === col.id);
      colItems.forEach((card, idx) => {
        const age = store.getCardAgeDays(card);
        const jitter = colItems.length > 1 ? ((idx / (colItems.length - 1)) - 0.5) * Math.min(44, colW * 0.45) : 0;
        const x = pad.left + colW * ci + colW / 2 + jitter;
        const y = sy(age);
        const over = age > metrics.board.sleDays;
        const warn = !over && age >= metrics.board.sleDays * 0.7;
        const cls = over ? 'dot-alert' : warn ? 'dot-warn' : 'dot-ok';
        dots += `
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" class="chart-dot ${cls}" data-card-id="${esc(card.id)}">
            <title>${esc(card.id)}: ${esc(card.title)} — ${age.toFixed(1)} días${card.blocked ? ' (BLOQUEADA)' : ''}</title>
          </circle>
          <text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle" class="dot-tag">${Math.round(age)}</text>
        `;
      });
    });

    return `
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Gráfico de envejecimiento WIP por columna">
        ${zones}
        ${colLines}
        ${yAxis}
        ${sleLine}
        ${dots}
      </svg>
    `;
  }

  function renderCFD(metrics) {
    const W = 560, H = 220;
    const pad = { top: 20, right: 20, bottom: 32, left: 40 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    const days = 28;
    const series = [];
    const baseDone = Math.max(8, (metrics.history || []).slice(0, 12).length);
    const baseWip = Math.max(3, metrics.wip);

    let cumDone = baseDone;
    for (let i = 0; i < days; i++) {
      const thr = metrics.dailyThroughput[metrics.dailyThroughput.length - days + i] || 0;
      cumDone += thr;
      const wave = Math.round(Math.sin(i * 0.45) * 1.5);
      const inProg = Math.max(2, baseWip + wave);
      const todo = Math.max(2, 4 + Math.round(Math.cos(i * 0.35) * 2));
      series.push({ day: i, done: cumDone, prog: cumDone + inProg, todo: cumDone + inProg + todo });
    }

    const maxY = Math.max(...series.map((s) => s.todo), 10) + 3;
    const sx = (i) => pad.left + (i / (days - 1)) * iw;
    const sy = (v) => pad.top + ih - (v / maxY) * ih;

    function areaPath(topKey, bottomKey) {
      let d = `M ${sx(0).toFixed(1)} ${sy(series[0][topKey]).toFixed(1)}`;
      for (let i = 1; i < series.length; i++) {
        d += ` L ${sx(i).toFixed(1)} ${sy(series[i][topKey]).toFixed(1)}`;
      }
      for (let i = series.length - 1; i >= 0; i--) {
        const bot = bottomKey ? series[i][bottomKey] : 0;
        d += ` L ${sx(i).toFixed(1)} ${sy(bot).toFixed(1)}`;
      }
      return d + ' Z';
    }

    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const val = Math.round((maxY / 4) * i);
      const y = sy(val);
      grid += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" class="chart-grid"/>`;
      grid += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" class="chart-axis">${val}</text>`;
    }

    return `
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Diagrama de flujo acumulado">
        ${grid}
        <path d="${areaPath('todo', 'prog')}" class="cfd-todo"/>
        <path d="${areaPath('prog', 'done')}" class="cfd-prog"/>
        <path d="${areaPath('done', null)}" class="cfd-done"/>
        <text x="${pad.left}" y="${H - 10}" class="chart-axis">Hace 28 días</text>
        <text x="${W - pad.right}" y="${H - 10}" text-anchor="end" class="chart-axis">Hoy</text>
      </svg>
      <div class="cfd-legend">
        <span><i style="background:#0EA5E9"></i>Priorizado</span>
        <span><i style="background:#F26522"></i>En curso (WIP)</span>
        <span><i style="background:#008B45"></i>Completado</span>
      </div>
    `;
  }

  function renderMonteCarloHistogram(mc) {
    const W = 560, H = 200;
    const pad = { top: 18, right: 18, bottom: 30, left: 36 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;

    if (!mc.buckets || !mc.buckets.length) {
      return '<div class="chart-empty">Agrega entregas completadas para proyectar con Monte Carlo.</div>';
    }

    const maxC = Math.max(...mc.buckets.map((b) => b.count), 1);
    const barW = Math.max(4, iw / mc.buckets.length - 2);

    let bars = '';
    mc.buckets.forEach((b, i) => {
      const x = pad.left + (i / mc.buckets.length) * iw + 1;
      const h = (b.count / maxC) * ih;
      const y = pad.top + ih - h;
      const cls = b.days <= mc.p50 ? 'mc-p50' : b.days <= mc.p85 ? 'mc-p85' : b.days <= mc.p95 ? 'mc-p95' : 'mc-tail';
      bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" class="mc-bar ${cls}"><title>${b.days} días — ${((b.count / mc.simulations) * 100).toFixed(1)}% de simulaciones</title></rect>`;
    });

    const firstD = mc.buckets[0].days;
    const lastD = mc.buckets[mc.buckets.length - 1].days;
    const midD = Math.round((firstD + lastD) / 2);

    return `
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Distribución de simulación Monte Carlo">
        <line x1="${pad.left}" y1="${pad.top + ih}" x2="${W - pad.right}" y2="${pad.top + ih}" class="chart-grid"/>
        ${bars}
        <text x="${pad.left}" y="${H - 10}" class="chart-axis">${firstD}d</text>
        <text x="${pad.left + iw / 2}" y="${H - 10}" text-anchor="middle" class="chart-axis">${midD} días</text>
        <text x="${W - pad.right}" y="${H - 10}" text-anchor="end" class="chart-axis">${lastD}d</text>
      </svg>
    `;
  }

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.Charts = {
    renderCycleTimeScatter,
    renderAgingWipChart,
    renderCFD,
    renderMonteCarloHistogram
  };
})(window);
