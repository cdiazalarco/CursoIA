/**
 * Starken Flow — Renderizadores de vistas
 * Kanban (con Swimlanes colapsables sticky, WIP, aging vs SLE, focus mode),
 * Tabla interactiva, Métricas de Flujo + Monte Carlo, Automatizaciones/Eventos y Drawer.
 */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (m) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]
    ));
  }

  const ICONS = {
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    move: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    chevronDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
    bot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="12" rx="3"/><path d="M12 8V4M8 4h8M9 13h.01M15 13h.01M9 17h6"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
  };

  function servicePillClass(service) {
    if (service === 'Express') return 'pill-express';
    if (service === 'TI / API') return 'pill-ti';
    if (service === 'Incidencia') return 'pill-inc';
    if (service === 'Red Sucursales') return 'pill-net';
    return 'pill-normal';
  }

  function priorityMeta(p) {
    const map = {
      urgente: { label: 'Urgente', dot: '●', cls: 'prio-urgente', order: 0 },
      alta: { label: 'Alta', dot: '▲', cls: 'prio-alta', order: 1 },
      media: { label: 'Media', dot: '◆', cls: 'prio-media', order: 2 },
      baja: { label: 'Baja', dot: '▼', cls: 'prio-baja', order: 3 }
    };
    return map[p] || map.media;
  }

  function relativeTime(iso) {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'ahora';
    if (mins < 60) return 'hace ' + mins + 'm';
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return 'hace ' + hrs + 'h';
    const days = Math.floor(hrs / 24);
    return 'hace ' + days + 'd';
  }

  function formatAge(days) {
    if (days < 1) return Math.max(1, Math.round(days * 24)) + 'h';
    return (days < 10 ? days.toFixed(1).replace('.0', '') : Math.round(days)) + 'd';
  }

  function renderCard(card, col, board, store, ui) {
    const user = store.getUser(card.assigneeId);
    const currentUser = store.getCurrentUser();
    const ageDays = store.getCardAgeDays(card);
    const isDone = col.category === 'done';
    const isActive = col.category === 'in_progress';
    const sle = board.sleDays || 7;
    const ageRatio = Math.min(1, ageDays / sle);
    const overSle = !isDone && isActive && ageDays > sle;
    const warnSle = !isDone && isActive && !overSle && ageDays >= sle * 0.7;

    const dimmed = ui.focusMode && !isDone && !card.blocked && card.assigneeId !== currentUser.id;
    const prio = priorityMeta(card.priority);

    const checkTotal = (card.checklist || []).length;
    const checkDone = (card.checklist || []).filter((i) => i.done).length;
    const checkPct = checkTotal ? Math.round((checkDone / checkTotal) * 100) : 0;

    const cardClasses = [
      'kanban-card',
      card.blocked ? 'is-blocked' : '',
      overSle ? 'is-aging-over' : warnSle ? 'is-aging-warn' : '',
      dimmed ? 'focus-dimmed' : ''
    ].filter(Boolean).join(' ');

    const ageFillColor = overSle ? 'var(--danger)' : warnSle ? 'var(--warn)' : 'var(--brand)';

    const pills = [];
    if (card.blocked) pills.push(`<span class="pill pill-blocked">${ICONS.alert}Bloqueada</span>`);
    pills.push(`<span class="pill ${servicePillClass(card.service)}">${esc(card.service)}</span>`);
    if (card.delegatedAgent) {
      pills.push(`<span class="pill pill-agent" title="Delegada a ${esc(card.delegatedAgent)} (responsable humano: ${esc(user ? user.name : '')})">${ICONS.bot}IA</span>`);
    }
    (card.tags || [])
      .filter((t) => t.toLowerCase() !== String(card.service || '').toLowerCase())
      .slice(0, 2)
      .forEach((t) => {
        pills.push(`<span class="pill pill-tag">${esc(t)}</span>`);
      });

    const a11yLabel = `${card.id}: ${card.title}. Columna ${col.name}. Prioridad ${prio.label}. ${card.blocked ? 'Bloqueada. ' : ''}Edad ${formatAge(ageDays)}. Presiona Enter para abrir o M para mover.`;

    return `
      <article class="${cardClasses}"
        draggable="true"
        tabindex="0"
        role="listitem"
        data-card-id="${esc(card.id)}"
        data-column-id="${esc(col.id)}"
        aria-label="${esc(a11yLabel)}">
        <div class="card-top-row">
          <div class="card-ids">
            <span class="card-id">${esc(card.id)}</span>
            ${card.ofNumber ? `<span class="of-pill" title="Orden de Flete Starken">OF ${esc(card.ofNumber)}</span>` : ''}
          </div>
          <button type="button" class="card-move-btn" data-action="move-menu" data-card-id="${esc(card.id)}"
            title="Mover tarjeta (Atajo: M)" aria-label="Mover ${esc(card.id)} a otra columna">
            ${ICONS.move}
          </button>
        </div>

        <h4 class="card-title">${esc(card.title)}</h4>

        <div class="card-pills">${pills.join('')}</div>

        ${checkTotal ? `
          <div class="card-progress" title="Subtareas completadas">
            <div class="progress-track"><div class="progress-fill" style="width:${checkPct}%"></div></div>
            <span>${checkDone}/${checkTotal}</span>
          </div>
        ` : ''}

        ${isActive ? `
          <div class="card-aging-bar" title="Envejecimiento respecto al SLE (${sle} días)">
            <div class="card-aging-fill" style="width:${Math.round(ageRatio * 100)}%;background:${ageFillColor}"></div>
          </div>
        ` : ''}

        <div class="card-footer">
          <div class="card-meta-left">
            <span class="priority-badge ${prio.cls}" title="Prioridad ${prio.label}">${prio.dot} ${prio.label}</span>
            <span class="age-badge ${overSle ? 'over' : warnSle ? 'warn' : ''}" title="${isDone ? 'Cycle Time' : 'Edad actual (Work Item Age)'}">${formatAge(ageDays)}</span>
            <span class="zone-label" title="Zona operativa">· ${esc(card.zone)}</span>
          </div>
          ${user ? `
            <span class="avatar sm ${card.delegatedAgent ? 'has-agent' : ''}"
              style="background:${esc(user.color)}"
              title="${esc(user.name)}${card.delegatedAgent ? ' (delega a ' + esc(card.delegatedAgent) + ')' : ''}">
              ${esc(user.initials)}
            </span>
          ` : ''}
        </div>
      </article>
    `;
  }

  function renderColumn(col, cards, board, store, ui, quickAddColId) {
    const allInCol = store.getCardsInColumn(board.id, col.id).length;
    const isOver = col.wipLimit > 0 && allInCol > col.wipLimit;
    const isAt = col.wipLimit > 0 && allInCol === col.wipLimit;
    const showPolicy = ui.openPolicies.has(col.id);
    const isAdding = quickAddColId === col.id;

    const countCls = isOver ? 'wip-danger' : isAt ? 'wip-warn' : '';
    const wipLabel = col.wipLimit > 0 ? `${allInCol}/${col.wipLimit}` : `${allInCol}`;

    return `
      <section class="kanban-column ${isOver ? 'wip-over' : ''} ${showPolicy ? 'show-policy' : ''}"
        data-column-id="${esc(col.id)}" aria-label="Columna ${esc(col.name)}">
        <header class="column-header">
          <div class="column-header-top">
            <span class="col-dot" style="background:${esc(col.color)}"></span>
            <h3 class="col-title">${esc(col.name)}</h3>
            <span class="col-count ${countCls}" title="${col.wipLimit > 0 ? 'WIP ' + (col.wipMode === 'hard' ? 'estricto' : 'blando') + ' límite ' + col.wipLimit : 'Sin límite WIP'}">${wipLabel}</span>
            ${col.wipLimit > 0 && col.wipMode === 'hard' ? '<span class="col-wip-tag" title="Bloquea nuevos ingresos al alcanzar el límite">MAX</span>' : ''}
            <div class="col-actions">
              <button type="button" class="icon-btn" style="width:26px;height:26px"
                data-action="toggle-policy" data-column-id="${esc(col.id)}"
                title="Ver política explícita (DoR/DoD)" aria-label="Política de ${esc(col.name)}">
                ${ICONS.info}
              </button>
              <button type="button" class="icon-btn" style="width:26px;height:26px"
                data-action="edit-column" data-column-id="${esc(col.id)}"
                title="Configurar límite WIP y política" aria-label="Configurar ${esc(col.name)}">
                ${ICONS.sliders}
              </button>
            </div>
          </div>
          <div class="col-policy-bar">${esc(col.policy || 'Sin política definida.')}</div>
        </header>

        <div class="column-cards" role="list" data-column-id="${esc(col.id)}" aria-label="Tarjetas en ${esc(col.name)}">
          ${cards.length
            ? cards.map((c) => renderCard(c, col, board, store, ui)).join('')
            : `<div class="empty-col-state">Suelta tarjetas aquí o usa <strong>+ Añadir</strong></div>`}
        </div>

        ${ui.swimlaneBy === 'none' ? `
          <div class="quick-add-wrap">
            ${isAdding ? `
              <form class="quick-add-form" data-action="quick-add-form" data-column-id="${esc(col.id)}">
                <textarea class="quick-add-input" name="title" placeholder="Escribe título (Enter para crear, Esc cancela)…" required></textarea>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <span style="font-size:10px;color:var(--ink-3)">Alta rápida · O(1)</span>
                  <div style="display:flex;gap:4px">
                    <button type="button" class="btn btn-sm btn-ghost" data-action="cancel-quick-add">Cancelar</button>
                    <button type="submit" class="btn btn-sm btn-primary">Añadir</button>
                  </div>
                </div>
              </form>
            ` : `
              <button type="button" class="quick-add-btn" data-action="open-quick-add" data-column-id="${esc(col.id)}">
                ${ICONS.plus} Añadir tarjeta
              </button>
            `}
          </div>
        ` : ''}
      </section>
    `;
  }

  function groupSwimlanes(cards, groupBy, store) {
    if (groupBy === 'priority') {
      return ['urgente', 'alta', 'media', 'baja'].map((p) => ({
        key: 'prio_' + p,
        label: 'Prioridad ' + priorityMeta(p).label,
        cards: cards.filter((c) => c.priority === p)
      }));
    }
    if (groupBy === 'zone') {
      const zones = ['RM / Central', 'Norte', 'Centro-Sur', 'Sur-Austral', 'Nacional'];
      return zones.map((z) => ({
        key: 'zone_' + z,
        label: 'Zona: ' + z,
        cards: cards.filter((c) => c.zone === z)
      }));
    }
    if (groupBy === 'service') {
      const services = ['Express', 'Normal', 'Incidencia', 'Red Sucursales', 'TI / API'];
      return services.map((s) => ({
        key: 'srv_' + s,
        label: 'Servicio: ' + s,
        cards: cards.filter((c) => c.service === s)
      })).filter((g) => g.cards.length > 0);
    }
    if (groupBy === 'assignee') {
      return store.getState().users.map((u) => ({
        key: 'usr_' + u.id,
        label: u.name + ' (' + u.role + ')',
        cards: cards.filter((c) => c.assigneeId === u.id)
      })).filter((g) => g.cards.length > 0);
    }
    return [];
  }

  function renderKanbanView(board, filteredCards, store, ui) {
    const visibleCols = ui.focusMode
      ? board.columns.filter((c) => c.category !== 'done')
      : board.columns;

    if (ui.swimlaneBy === 'none') {
      const colHtml = visibleCols.map((col) => {
        const cards = filteredCards
          .filter((c) => c.columnId === col.id)
          .sort((a, b) => global.StarkenFlow.FractionalIndex.compareKeys(a.rank, b.rank));
        return renderColumn(col, cards, board, store, ui, ui.quickAddColId);
      }).join('');
      return `<div class="board-scroll" role="region" aria-label="Tablero Kanban ${esc(board.name)}"><div class="kanban-columns">${colHtml}</div></div>`;
    }

    const lanes = groupSwimlanes(filteredCards, ui.swimlaneBy, store);
    const lanesHtml = lanes.map((lane) => {
      const collapsed = ui.collapsedLanes.has(lane.key);
      const blockedCount = lane.cards.filter((c) => c.blocked).length;
      return `
        <div class="swimlane-block ${collapsed ? 'collapsed' : ''}">
          <div class="swimlane-header">
            <button type="button" class="swimlane-toggle" data-action="toggle-lane" data-lane-key="${esc(lane.key)}" aria-expanded="${!collapsed}">
              ${ICONS.chevronDown}
              <span>${esc(lane.label)}</span>
            </button>
            <div class="swimlane-stats tabular">
              <span>${lane.cards.length} tarjeta${lane.cards.length === 1 ? '' : 's'}</span>
              ${blockedCount ? `<span style="color:var(--danger)">· ${blockedCount} blq.</span>` : ''}
            </div>
          </div>
          ${collapsed ? '' : `
            <div class="kanban-columns">
              ${visibleCols.map((col) => {
                const cards = lane.cards
                  .filter((c) => c.columnId === col.id)
                  .sort((a, b) => global.StarkenFlow.FractionalIndex.compareKeys(a.rank, b.rank));
                return renderColumn(col, cards, board, store, ui, null);
              }).join('')}
            </div>
          `}
        </div>
      `;
    }).join('');

    return `<div class="board-scroll" role="region" aria-label="Tablero Kanban por swimlanes">${lanesHtml}</div>`;
  }

  function renderTableView(board, filteredCards, store) {
    const colMap = new Map(board.columns.map((c) => [c.id, c]));
    const rows = filteredCards.map((c) => {
      const col = colMap.get(c.columnId);
      const user = store.getUser(c.assigneeId);
      const age = store.getCardAgeDays(c);
      const prio = priorityMeta(c.priority);
      const overSle = col && col.category === 'in_progress' && age > board.sleDays;
      return `
        <tr data-card-id="${esc(c.id)}">
          <td class="mono" style="font-weight:700;color:var(--ink-3)">${esc(c.id)}</td>
          <td style="font-weight:650;min-width:240px">
            ${c.blocked ? `<span class="pill pill-blocked" style="margin-right:6px">BLQ</span>` : ''}
            ${esc(c.title)}
            ${c.ofNumber ? `<span class="of-pill" style="margin-left:6px">OF ${esc(c.ofNumber)}</span>` : ''}
          </td>
          <td>
            <select class="select-pill" data-action="inline-col" data-card-id="${esc(c.id)}" onclick="event.stopPropagation()">
              ${board.columns.map((colOpt) => `<option value="${esc(colOpt.id)}" ${colOpt.id === c.columnId ? 'selected' : ''}>${esc(colOpt.name)}</option>`).join('')}
            </select>
          </td>
          <td><span class="pill ${servicePillClass(c.service)}">${esc(c.service)}</span></td>
          <td><span class="priority-badge ${prio.cls}">${prio.dot} ${prio.label}</span></td>
          <td>${esc(c.zone)}</td>
          <td>
            <span class="age-badge ${overSle ? 'over' : ''}">${formatAge(age)}</span>
          </td>
          <td>
            ${user ? `<div style="display:flex;align-items:center;gap:6px"><span class="avatar sm ${c.delegatedAgent ? 'has-agent' : ''}" style="background:${esc(user.color)}">${esc(user.initials)}</span><span>${esc(user.name.split(' ')[0])}</span></div>` : '—'}
          </td>
          <td class="mono" style="font-size:10.5px;color:var(--ink-3)" title="Clave de ordenamiento Fractional Indexing O(1)">${esc(c.rank)}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="page-scroll">
        <div class="panel-card" style="overflow-x:auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Título / Orden de Flete</th>
                <th>Estado</th>
                <th>Servicio</th>
                <th>Prioridad</th>
                <th>Zona</th>
                <th>Edad</th>
                <th>Responsable</th>
                <th>Rank O(1)</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="9" style="text-align:center;padding:28px;color:var(--ink-3)">Sin tarjetas que coincidan con el filtro actual.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderAnalyticsView(board, store, ui) {
    const m = store.getFlowMetrics(board.id);
    const Charts = global.StarkenFlow.Charts;
    const mcMode = ui.mcMode || 'how_many_days';
    const mcTarget = ui.mcTarget || 12;
    const mcDays = ui.mcDays || 14;
    const mc = store.runMonteCarlo(m.dailyThroughput, mcTarget, 5000);
    const mcWhen = store.runMonteCarloWhen(m.dailyThroughput, mcDays, 5000);

    const fmtDate = (daysAhead) => {
      const d = new Date(Date.now() + daysAhead * 86400000);
      return d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short' });
    };

    return `
      <div class="page-scroll">
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label"><span>SLE Objetivo (p85)</span><span class="sle-chip">${m.board.sleDays}d meta</span></div>
            <div class="kpi-value" style="color:var(--brand)">${m.p85}<span style="font-size:15px;font-weight:600;color:var(--ink-3)"> días</span></div>
            <div class="kpi-foot">p50: <strong>${m.p50}d</strong> · p95: <strong>${m.p95}d</strong> (${m.history.length} muestras)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label"><span>Throughput Semanal</span><span style="color:var(--info);font-weight:700">Últ. 28d</span></div>
            <div class="kpi-value">${m.weeklyThroughput}<span style="font-size:15px;font-weight:600;color:var(--ink-3)"> ítems/sem</span></div>
            <div class="kpi-foot">Motor del pronóstico Monte Carlo</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label"><span>WIP Activo</span><span style="color:var(--accent);font-weight:700">Ley de Little</span></div>
            <div class="kpi-value">${m.wip}<span style="font-size:15px;font-weight:600;color:var(--ink-3)"> tarjetas</span></div>
            <div class="kpi-foot">Bloqueadas actualmente: <strong>${m.blockedCount}</strong></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label"><span>Riesgo de Envejecimiento</span></div>
            <div class="kpi-value" style="color:${m.overSleCount ? 'var(--danger)' : 'var(--ok)'}">${m.overSleCount}<span style="font-size:15px;font-weight:600;color:var(--ink-3)"> sobre SLE</span></div>
            <div class="kpi-foot">${m.overSleCount ? 'Requieren swarming hoy mismo' : 'Todo el WIP fluye dentro del SLE'}</div>
          </div>
        </div>

        <div class="charts-grid">
          <div class="chart-card">
            <div class="chart-head">
              <div>
                <h3 class="chart-title">Cycle Time Scatterplot</h3>
                <p class="chart-desc">Historial real de entrega vs. líneas percentiles p50, p85 (SLE) y p95</p>
              </div>
              <span class="sle-chip">Histórico 56d</span>
            </div>
            ${Charts.renderCycleTimeScatter(m)}
          </div>
          <div class="chart-card">
            <div class="chart-head">
              <div>
                <h3 class="chart-title">Aging WIP por columna</h3>
                <p class="chart-desc">Indicador adelantado: tarjetas activas sobre la zona roja necesitan acción hoy</p>
              </div>
              <span class="pill pill-express">Live</span>
            </div>
            ${Charts.renderAgingWipChart(m, store)}
          </div>
        </div>

        <div class="charts-grid">
          <div class="chart-card">
            <div class="chart-head">
              <div>
                <h3 class="chart-title">Simulador Monte Carlo (5.000 corridas)</h3>
                <p class="chart-desc">Pronóstico probabilístico real basado en tu Throughput histórico — sin story points</p>
              </div>
              <button type="button" class="btn btn-sm" data-action="mc-rerun">Recalcular</button>
            </div>
            <div class="mc-controls">
              <div style="display:flex;gap:4px">
                <button type="button" class="btn btn-sm ${mcMode === 'how_many_days' ? 'btn-active' : ''}" data-action="mc-mode" data-mode="how_many_days">¿Cuándo estará?</button>
                <button type="button" class="btn btn-sm ${mcMode === 'how_many_items' ? 'btn-active' : ''}" data-action="mc-mode" data-mode="how_many_items">¿Cuántos en X días?</button>
              </div>
              ${mcMode === 'how_many_days' ? `
                <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700">
                  Tarjetas: <span class="mono" style="color:var(--brand)">${mcTarget}</span>
                  <input type="range" min="3" max="40" value="${mcTarget}" data-action="mc-target" style="accent-color:var(--brand)"/>
                </label>
              ` : `
                <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:700">
                  Plazo: <span class="mono" style="color:var(--brand)">${mcDays} días</span>
                  <input type="range" min="5" max="60" value="${mcDays}" data-action="mc-days" style="accent-color:var(--brand)"/>
                </label>
              `}
            </div>
            ${mcMode === 'how_many_days' ? `
              <div class="mc-results-grid">
                <div class="mc-stat">
                  <div class="mc-stat-label">50% Confianza</div>
                  <div class="mc-stat-val">${mc.p50}d</div>
                  <div class="mc-stat-sub">${fmtDate(mc.p50)} (riesgoso)</div>
                </div>
                <div class="mc-stat">
                  <div class="mc-stat-label">70% Confianza</div>
                  <div class="mc-stat-val">${mc.p70}d</div>
                  <div class="mc-stat-sub">${fmtDate(mc.p70)}</div>
                </div>
                <div class="mc-stat highlight">
                  <div class="mc-stat-label">85% Estándar</div>
                  <div class="mc-stat-val" style="color:var(--brand)">${mc.p85}d</div>
                  <div class="mc-stat-sub">${fmtDate(mc.p85)} (recomendado)</div>
                </div>
                <div class="mc-stat">
                  <div class="mc-stat-label">95% Seguro</div>
                  <div class="mc-stat-val">${mc.p95}d</div>
                  <div class="mc-stat-sub">${fmtDate(mc.p95)}</div>
                </div>
              </div>
              ${Charts.renderMonteCarloHistogram(mc)}
            ` : `
              <div class="mc-results-grid">
                <div class="mc-stat">
                  <div class="mc-stat-label">50% Confianza</div>
                  <div class="mc-stat-val">${mcWhen.c50}</div>
                  <div class="mc-stat-sub">ítems o más</div>
                </div>
                <div class="mc-stat">
                  <div class="mc-stat-label">70% Confianza</div>
                  <div class="mc-stat-val">${mcWhen.c70}</div>
                  <div class="mc-stat-sub">ítems o más</div>
                </div>
                <div class="mc-stat highlight">
                  <div class="mc-stat-label">85% Estándar</div>
                  <div class="mc-stat-val" style="color:var(--brand)">${mcWhen.c85}</div>
                  <div class="mc-stat-sub">ítems comprometibles</div>
                </div>
                <div class="mc-stat">
                  <div class="mc-stat-label">95% Seguro</div>
                  <div class="mc-stat-val">${mcWhen.c95}</div>
                  <div class="mc-stat-sub">ítems garantizados</div>
                </div>
              </div>
              <p style="font-size:12px;color:var(--ink-3);margin:4px 0 0">
                Con un horizonte de <strong>${mcDays} días calendario</strong> (${fmtDate(mcDays)}), la recomendación estándar de la industria (85%) es comprometer <strong>${mcWhen.c85} tarjetas</strong>.
              </p>
            `}
          </div>

          <div class="chart-card">
            <div class="chart-head">
              <div>
                <h3 class="chart-title">Cumulative Flow Diagram (CFD)</h3>
                <p class="chart-desc">Estabilidad de flujo en los últimos 28 días: bandas paralelas = flujo saludable</p>
              </div>
            </div>
            ${Charts.renderCFD(m)}
          </div>
        </div>
      </div>
    `;
  }

  function renderAutomationsView(board, store) {
    const state = store.getState();
    const triggerLabels = {
      CARD_CREATED: 'Al crear tarjeta',
      CARD_MOVED: 'Al mover tarjeta',
      CARD_BLOCKED: 'Al bloquearse',
      CARD_COMPLETED: 'Al completarse'
    };
    const actionLabels = {
      ADD_TAG: 'Agregar etiqueta',
      SET_PRIORITY: 'Cambiar prioridad',
      DELEGATE_AGENT: 'Delegar a Agente IA',
      CLEAR_BLOCKED: 'Limpiar bloqueo',
      ASSIGN_USER: 'Asignar responsable'
    };

    const mcpSpec = JSON.stringify({
      server: 'starken-flow-mcp/v1',
      transport: 'Streamable HTTP (OAuth)',
      tools: [
        { name: 'list_cards', input: '{ boardId, columnId?, blocked?, zone? }' },
        { name: 'move_card', input: '{ cardId, targetColumnId, rankO1 }' },
        { name: 'triage_note', input: '{ rawText, boardId }' },
        { name: 'forecast_monte_carlo', input: '{ boardId, targetItems, runs: 5000 }' }
      ]
    }, null, 2);

    return `
      <div class="page-scroll">
        <div class="two-col-layout">
          <div class="panel-card">
            <div style="padding:14px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:10px">
              <div>
                <h3 class="chart-title">Motor de Reglas de Automatización</h3>
                <p class="chart-desc">Se ejecutan automáticamente en cada evento del tablero (<span class="mono">board_events</span>)</p>
              </div>
              <button type="button" class="btn btn-sm btn-primary" data-action="open-new-rule">${ICONS.plus} Nueva regla</button>
            </div>
            <div>
              ${state.automationRules.map((r) => `
                <div class="rule-item">
                  <div class="rule-meta">
                    <div class="rule-name">${esc(r.name)}</div>
                    <div class="rule-flow">
                      <span class="pill pill-ti">${esc(triggerLabels[r.trigger] || r.trigger)}</span>
                      <span>si ${esc(r.conditionField)} = <strong>${esc(r.conditionValue)}</strong></span>
                      <span>→</span>
                      <span class="pill pill-net">${esc(actionLabels[r.actionType] || r.actionType)}: ${esc(r.actionValue)}</span>
                      <span class="mono" style="margin-left:4px">(${r.executions || 0}×)</span>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px">
                    <button type="button" class="switch ${r.enabled ? 'on' : ''}" data-action="toggle-rule" data-rule-id="${esc(r.id)}" aria-label="Activar o desactivar regla ${esc(r.name)}" aria-checked="${r.enabled}" role="switch"></button>
                    <button type="button" class="icon-btn" data-action="delete-rule" data-rule-id="${esc(r.id)}" title="Eliminar regla">${ICONS.trash}</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="chart-card">
            <div class="chart-head">
              <div>
                <h3 class="chart-title">Contrato MCP & Respaldo Local-First</h3>
                <p class="chart-desc">Especificación lista para conectar agentes externos (Linear/Jira 2026 pattern)</p>
              </div>
              <button type="button" class="btn btn-sm" data-action="copy-mcp">${ICONS.copy} Copiar</button>
            </div>
            <pre class="code-block" id="mcpSpecBlock">${esc(mcpSpec)}</pre>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px">
              <button type="button" class="btn btn-sm" data-action="export-json">Exportar JSON</button>
              <button type="button" class="btn btn-sm" data-action="import-json">Importar JSON</button>
              <button type="button" class="btn btn-sm btn-danger" data-action="reset-demo">Restablecer demo</button>
            </div>
          </div>
        </div>

        <div class="panel-card">
          <div style="padding:14px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between">
            <div>
              <h3 class="chart-title">Auditoría Inmutable — Log de Eventos (<span class="mono">board_events</span>)</h3>
              <p class="chart-desc">Event Sourcing ligero: orden estricto por <span class="mono">sequenceNo</span> para trazabilidad, SLA y Cycle Time</p>
            </div>
            <span class="sle-chip">${state.events.length} eventos</span>
          </div>
          <div style="overflow-x:auto;max-height:360px">
            <table class="data-table">
              <thead>
                <tr>
                  <th># Seq</th>
                  <th>Evento</th>
                  <th>Tarjeta</th>
                  <th>Actor</th>
                  <th>Cuándo</th>
                  <th>Payload (JSON)</th>
                </tr>
              </thead>
              <tbody>
                ${state.events.slice(0, 40).map((e) => `
                  <tr>
                    <td class="mono" style="font-weight:700">${e.sequenceNo}</td>
                    <td><span class="pill ${e.eventType === 'RULE_EXECUTED' ? 'pill-agent' : e.eventType === 'CARD_BLOCKED' ? 'pill-inc' : 'pill-normal'}">${esc(e.eventType)}</span></td>
                    <td class="mono">${esc(e.cardId || '—')}</td>
                    <td>${esc(e.actor)}</td>
                    <td class="mono" style="font-size:11px;color:var(--ink-3)">${relativeTime(e.timestamp)}</td>
                    <td class="mono" style="font-size:10.5px;color:var(--ink-3);max-width:340px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(JSON.stringify(e.payload))}">${esc(JSON.stringify(e.payload))}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function renderCardDrawer(card, store) {
    const state = store.getState();
    const board = state.boards.find((b) => b.id === card.boardId);
    const col = board.columns.find((c) => c.id === card.columnId);
    const ageDays = store.getCardAgeDays(card);
    const events = state.events.filter((e) => e.cardId === card.id).slice(0, 12);
    const checkTotal = (card.checklist || []).length;
    const checkDone = (card.checklist || []).filter((i) => i.done).length;

    return `
      <div class="drawer-head">
        <div style="display:flex;align-items:center;gap:8px">
          <span class="card-id" style="font-size:12.5px">${esc(card.id)}</span>
          <span class="age-badge ${ageDays > board.sleDays && col.category === 'in_progress' ? 'over' : ''}">Edad: ${formatAge(ageDays)}</span>
          <span class="mono" style="font-size:10px;color:var(--ink-3)" title="Clave de ordenamiento Fractional Index O(1)">rank:${esc(card.rank)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:4px">
          <button type="button" class="btn btn-sm ${card.blocked ? 'btn-danger' : ''}" data-action="drawer-toggle-block" data-card-id="${esc(card.id)}">
            ${card.blocked ? 'Desbloquear' : 'Marcar bloqueo'}
          </button>
          <button type="button" class="icon-btn" data-action="drawer-delete" data-card-id="${esc(card.id)}" title="Eliminar tarjeta">${ICONS.trash}</button>
          <button type="button" class="icon-btn" data-action="close-drawer" aria-label="Cerrar detalle">${ICONS.close}</button>
        </div>
      </div>

      <div class="drawer-body">
        <div>
          <input type="text" class="drawer-title-input" value="${esc(card.title)}" data-field="title" data-card-id="${esc(card.id)}" aria-label="Título de tarjeta"/>
          <div style="font-size:11px;color:var(--ink-3);margin-top:2px">Auto-guardado local instantáneo · Atajo Undo: <span class="kbd-hint">Ctrl+Z</span></div>
        </div>

        ${card.blocked ? `
          <div class="section-box" style="background:var(--danger-soft);border-color:color-mix(in srgb, var(--danger) 40%, transparent)">
            <div class="section-box-title" style="color:var(--danger)"><span>${ICONS.alert} Tarjeta bloqueada — requiere Swarm</span></div>
            <input type="text" class="input" value="${esc(card.blockedReason || '')}" placeholder="Motivo del bloqueo…" data-field="blockedReason" data-card-id="${esc(card.id)}"/>
          </div>
        ` : ''}

        <div class="field-grid">
          <div class="field">
            <label>Columna (Estado)</label>
            <select class="select" data-action="drawer-move" data-card-id="${esc(card.id)}">
              ${board.columns.map((c) => `<option value="${esc(c.id)}" ${c.id === card.columnId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Prioridad</label>
            <select class="select" data-field="priority" data-card-id="${esc(card.id)}">
              ${['urgente', 'alta', 'media', 'baja'].map((p) => `<option value="${p}" ${card.priority === p ? 'selected' : ''}>${priorityMeta(p).label}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Responsable humano</label>
            <select class="select" data-field="assigneeId" data-card-id="${esc(card.id)}">
              ${state.users.map((u) => `<option value="${esc(u.id)}" ${card.assigneeId === u.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Servicio</label>
            <select class="select" data-field="service" data-card-id="${esc(card.id)}">
              ${['Express', 'Normal', 'Incidencia', 'Red Sucursales', 'TI / API'].map((s) => `<option value="${s}" ${card.service === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Zona geográfica</label>
            <select class="select" data-field="zone" data-card-id="${esc(card.id)}">
              ${['RM / Central', 'Norte', 'Centro-Sur', 'Sur-Austral', 'Nacional'].map((z) => `<option value="${z}" ${card.zone === z ? 'selected' : ''}>${z}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>N° Orden de Flete (OF)</label>
            <input type="text" class="input mono" value="${esc(card.ofNumber || '')}" placeholder="Ej: 948271034" data-field="ofNumber" data-card-id="${esc(card.id)}"/>
          </div>
        </div>

        <div class="field">
          <label>Etiquetas (separadas por coma)</label>
          <input type="text" class="input" value="${esc((card.tags || []).join(', '))}" placeholder="Express, SLA, Cliente VIP" data-field="tags" data-card-id="${esc(card.id)}"/>
        </div>

        <div class="field">
          <label>Descripción / Contexto operativo</label>
          <textarea class="textarea" data-field="description" data-card-id="${esc(card.id)}" placeholder="Detalle, acuerdos y criterios de salida…">${esc(card.description || '')}</textarea>
        </div>

        <div class="section-box" style="background:var(--agent-soft);border-color:color-mix(in srgb, var(--agent) 30%, transparent)">
          <div class="section-box-title" style="color:var(--agent)">
            <span>${ICONS.bot} Delegación a Agente IA (modelo Linear)</span>
            <span style="font-size:10px;opacity:0.85">Humano sigue responsable</span>
          </div>
          <div class="field-grid">
            <select class="select" data-field="delegatedAgent" data-card-id="${esc(card.id)}">
              <option value="">Sin agente delegado</option>
              ${state.agents.map((a) => `<option value="${esc(a.id)}" ${card.delegatedAgent === a.id ? 'selected' : ''}>${esc(a.id)}</option>`).join('')}
            </select>
            <input type="text" class="input" value="${esc(card.agentStatus || '')}" placeholder="Estado del agente…" data-field="agentStatus" data-card-id="${esc(card.id)}" ${card.delegatedAgent ? '' : 'disabled'}/>
          </div>
        </div>

        <div class="section-box">
          <div class="section-box-title">
            <span>Checklist / Subtareas</span>
            <span class="mono">${checkDone}/${checkTotal}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${(card.checklist || []).map((item) => `
              <div class="check-item ${item.done ? 'done' : ''}">
                <input type="checkbox" ${item.done ? 'checked' : ''} data-action="toggle-check" data-card-id="${esc(card.id)}" data-check-id="${esc(item.id)}"/>
                <span style="flex:1">${esc(item.text)}</span>
                <button type="button" class="icon-btn" style="width:24px;height:24px" data-action="remove-check" data-card-id="${esc(card.id)}" data-check-id="${esc(item.id)}" aria-label="Quitar subtarea">${ICONS.close}</button>
              </div>
            `).join('')}
          </div>
          <form style="display:flex;gap:6px;margin-top:4px" data-action="add-check" data-card-id="${esc(card.id)}">
            <input type="text" class="input" name="text" placeholder="Añadir subtarea…" style="padding:5px 9px;font-size:12.5px"/>
            <button type="submit" class="btn btn-sm">Añadir</button>
          </form>
        </div>

        <div class="section-box">
          <div class="section-box-title"><span>Trazabilidad inmutable</span><span class="mono">${events.length} eventos</span></div>
          <div class="timeline">
            ${events.length ? events.map((e) => `
              <div class="timeline-item">
                <strong>${esc(e.eventType)}</strong> · ${esc(e.actor)}
                <div class="timeline-time">${relativeTime(e.timestamp)} · seq #${e.sequenceNo}</div>
              </div>
            `).join('') : '<div class="timeline-item" style="color:var(--ink-3)">Creada en almacenamiento local-first.</div>'}
          </div>
        </div>
      </div>
    `;
  }

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.Views = {
    ICONS,
    esc,
    renderKanbanView,
    renderTableView,
    renderAnalyticsView,
    renderAutomationsView,
    renderCardDrawer,
    priorityMeta
  };
})(window);
