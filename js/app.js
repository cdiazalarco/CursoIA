/**
 * Starken Flow — Orquestador principal de aplicación
 * Gestiona vistas, filtros, modales, Drawer, Command Palette (Ctrl+K),
 * Triaje IA, popover de movimiento accesible (WCAG 2.2 SC 2.5.7),
 * navegación 2D por teclado, Undo/Redo y notificaciones toast/aria-live.
 */
(function () {
  'use strict';

  const Store = window.StarkenFlow.Store;
  const Views = window.StarkenFlow.Views;
  const DnD = window.StarkenFlow.DnD;
  const AITriage = window.StarkenFlow.AITriage;
  const esc = Views.esc;

  const ui = {
    view: 'kanban',
    search: '',
    priority: '',
    zone: '',
    onlyBlocked: false,
    focusMode: false,
    swimlaneBy: 'none',
    openPolicies: new Set(),
    collapsedLanes: new Set(),
    quickAddColId: null,
    selectedCardId: null,
    mcMode: 'how_many_days',
    mcTarget: 12,
    mcDays: 14,
    cmdIndex: 0
  };

  let activePopover = null;
  let cmdResults = [];
  let intakeItems = [];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function announce(msg) {
    const live = $('#ariaLive');
    if (live) {
      live.textContent = '';
      setTimeout(() => { live.textContent = msg; }, 20);
    }
  }

  function toast(msg, type = 'default', duration = 3400) {
    const wrap = $('#toastContainer');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = msg;
    wrap.appendChild(el);
    announce(msg);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, duration);
  }

  function handleRuleToasts(rules) {
    if (rules && rules.length) {
      toast('Regla activada: ' + rules.join(' · '), 'rule', 4000);
    }
  }

  function applyTheme() {
    const theme = Store.getState().theme || 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const icon = $('#themeIcon');
    if (icon) {
      icon.innerHTML = theme === 'dark'
        ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
        : '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';
    }
  }

  function getFilteredCards(board) {
    const q = ui.search.trim().toLowerCase();
    return Store.getState().cards.filter((c) => {
      if (c.boardId !== board.id) return false;
      if (ui.priority && c.priority !== ui.priority) return false;
      if (ui.zone && c.zone !== ui.zone) return false;
      if (ui.onlyBlocked && !c.blocked) return false;
      if (q) {
        const hay = [c.id, c.title, c.ofNumber, c.description, c.zone, c.service, (c.tags || []).join(' ')].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderSidebar() {
    const state = Store.getState();
    const boardList = $('#boardList');
    boardList.innerHTML = state.boards.map((b) => {
      const cnt = state.cards.filter((c) => c.boardId === b.id).length;
      return `
        <button type="button" class="nav-item ${b.id === state.activeBoardId ? 'active' : ''}" data-board-id="${esc(b.id)}">
          <span class="board-code-pill">${esc(b.code)}</span>
          <span class="nav-label" style="overflow:hidden;text-overflow:ellipsis">${esc(b.name)}</span>
          <span class="nav-badge">${cnt}</span>
        </button>
      `;
    }).join('');

    $('#navRulesCount').textContent = state.automationRules.filter((r) => r.enabled).length;

    const u = Store.getCurrentUser();
    $('#userChip').innerHTML = `
      <span class="avatar" style="background:${esc(u.color)}">${esc(u.initials)}</span>
      <div class="user-info" style="min-width:0">
        <div style="font-size:12px;font-weight:700;overflow:hidden;text-overflow:ellipsis">${esc(u.name)}</div>
        <div style="font-size:10.5px;color:var(--ink-3);overflow:hidden;text-overflow:ellipsis">${esc(u.role)}</div>
      </div>
    `;

    $$('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === ui.view);
    });
  }

  function renderTopbar(board) {
    $('#topBoardName').textContent = board.name;
    $('#topBoardSub').textContent = board.subtitle;
    $('#topSleChip').textContent = 'SLE ' + board.sleDays + 'd';
    $('#btnUndo').disabled = !Store.canUndo();
    $('#btnRedo').disabled = !Store.canRedo();

    const showToolbar = ui.view === 'kanban' || ui.view === 'table';
    $('#filterToolbar').style.display = showToolbar ? 'flex' : 'none';
    $('#swimlaneSelect').style.display = ui.view === 'kanban' ? 'inline-block' : 'none';
    $('#btnOnlyBlocked').classList.toggle('btn-active', ui.onlyBlocked);
    $('#btnFocusMode').classList.toggle('btn-active', ui.focusMode);

    const hasFilter = ui.search || ui.priority || ui.zone || ui.onlyBlocked || ui.focusMode;
    $('#btnClearFilters').style.display = hasFilter ? 'inline-flex' : 'none';

    const m = Store.getFlowMetrics(board.id);
    $('#toolbarKpis').innerHTML = `
      <span class="kpi-mini" title="Tarjetas actualmente en columnas de trabajo en curso">WIP <strong>${m.wip}</strong></span>
      <span class="kpi-mini ${m.overSleCount ? 'alert' : ''}" title="Tarjetas activas que superan el SLE de ${board.sleDays} días">Sobre SLE <strong>${m.overSleCount}</strong></span>
      <span class="kpi-mini ${m.blockedCount ? 'alert' : ''}" title="Tarjetas marcadas como bloqueadas">Bloqueadas <strong>${m.blockedCount}</strong></span>
    `;
  }

  function renderMain() {
    applyTheme();
    const board = Store.getActiveBoard();
    renderSidebar();
    renderTopbar(board);

    const viewport = $('#mainViewport');
    const filtered = getFilteredCards(board);

    if (ui.view === 'kanban') {
      viewport.innerHTML = Views.renderKanbanView(board, filtered, Store, ui);
      DnD.setupBoardDnD(viewport, (cardId, colId, idx) => {
        const res = Store.moveCard(cardId, colId, idx);
        if (res.error) {
          toast(res.error, 'error', 4200);
        } else {
          const col = Store.getColumn(board.id, colId);
          toast(`${cardId} movida a "${col.name}"`, 'ok', 2200);
          if (res.wipWarning) toast(res.wipWarning, 'warn', 4200);
          handleRuleToasts(res.rules);
        }
      });
      if (ui.quickAddColId) {
        const ta = viewport.querySelector('.quick-add-input');
        if (ta) ta.focus();
      }
    } else if (ui.view === 'table') {
      viewport.innerHTML = Views.renderTableView(board, filtered, Store);
    } else if (ui.view === 'analytics') {
      viewport.innerHTML = Views.renderAnalyticsView(board, Store, ui);
    } else if (ui.view === 'automations') {
      viewport.innerHTML = Views.renderAutomationsView(board, Store);
    }

    // Refrescar drawer si está abierto
    if (ui.selectedCardId) {
      const card = Store.getState().cards.find((c) => c.id === ui.selectedCardId);
      if (card) {
        const activeTag = document.activeElement?.getAttribute('data-field');
        if (!activeTag) {
          $('#cardDrawer').innerHTML = Views.renderCardDrawer(card, Store);
        }
      } else {
        closeDrawer();
      }
    }
  }

  // === DRAWER ===
  function openDrawer(cardId) {
    const card = Store.getState().cards.find((c) => c.id === cardId);
    if (!card) return;
    ui.selectedCardId = cardId;
    $('#cardDrawer').innerHTML = Views.renderCardDrawer(card, Store);
    $('#drawerBackdrop').classList.add('open');
  }

  function closeDrawer() {
    ui.selectedCardId = null;
    $('#drawerBackdrop').classList.remove('open');
  }

  // === POPOVER MOVER (WCAG 2.2 SC 2.5.7) ===
  function closePopover() {
    if (activePopover) {
      activePopover.remove();
      activePopover = null;
    }
  }

  function openMovePopover(cardId, anchorEl) {
    closePopover();
    const card = Store.getState().cards.find((c) => c.id === cardId);
    if (!card) return;
    const board = Store.getActiveBoard();

    const pop = document.createElement('div');
    pop.className = 'popover';
    pop.setAttribute('role', 'menu');
    pop.innerHTML = `
      <div class="popover-label">Mover ${esc(card.id)} a…</div>
      ${board.columns.map((col) => {
        const isCurrent = col.id === card.columnId;
        const cnt = Store.getCardsInColumn(board.id, col.id).length;
        const fullHard = !isCurrent && col.wipLimit > 0 && col.wipMode === 'hard' && cnt >= col.wipLimit;
        return `
          <button type="button" class="popover-item" role="menuitem"
            data-target-col="${esc(col.id)}" ${isCurrent || fullHard ? 'disabled' : ''}>
            <span class="col-dot" style="background:${esc(col.color)}"></span>
            <span style="flex:1">${esc(col.name)}</span>
            <span class="mono" style="font-size:10px;color:var(--ink-3)">${isCurrent ? 'actual' : fullHard ? 'WIP lleno' : cnt}</span>
          </button>
        `;
      }).join('')}
    `;

    document.body.appendChild(pop);
    const rect = anchorEl.getBoundingClientRect();
    const top = Math.min(window.innerHeight - pop.offsetHeight - 12, rect.bottom + 6);
    const left = Math.min(window.innerWidth - pop.offsetWidth - 12, Math.max(12, rect.left - 160));
    pop.style.top = top + 'px';
    pop.style.left = left + 'px';
    activePopover = pop;

    const firstEnabled = pop.querySelector('button:not(:disabled)');
    if (firstEnabled) firstEnabled.focus();

    pop.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-target-col]');
      if (!btn) return;
      const targetColId = btn.dataset.targetCol;
      closePopover();
      const res = Store.moveCard(cardId, targetColId, 0);
      if (res.error) {
        toast(res.error, 'error', 4200);
      } else {
        toast(`${cardId} movida a "${Store.getColumn(board.id, targetColId).name}"`, 'ok', 2200);
        if (res.wipWarning) toast(res.wipWarning, 'warn', 4200);
        handleRuleToasts(res.rules);
      }
    });
  }

  // === MODALES ===
  function openModal(html, onReady) {
    $('#modalContent').innerHTML = html;
    $('#modalBackdrop').classList.add('open');
    if (onReady) onReady($('#modalContent'));
  }

  function closeModal() {
    $('#modalBackdrop').classList.remove('open');
  }

  function openNewCardModal(defaultColId) {
    const board = Store.getActiveBoard();
    const state = Store.getState();
    openModal(`
      <div class="modal-head">
        <h2>Nueva tarjeta · ${esc(board.name)}</h2>
        <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${Views.ICONS.close}</button>
      </div>
      <form id="newCardForm">
        <div class="modal-body">
          <div class="field">
            <label>Título</label>
            <input type="text" class="input" name="title" required placeholder="Ej: Ajustar salida Express CD Lo Espejo → Temuco"/>
          </div>
          <div class="field-grid">
            <div class="field">
              <label>Columna</label>
              <select class="select" name="columnId">
                ${board.columns.map((c) => `<option value="${esc(c.id)}" ${c.id === defaultColId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>N° Orden de Flete (opcional)</label>
              <input type="text" class="input mono" name="ofNumber" placeholder="Ej: 948320114"/>
            </div>
            <div class="field">
              <label>Prioridad</label>
              <select class="select" name="priority">
                <option value="urgente">Urgente</option>
                <option value="alta">Alta</option>
                <option value="media" selected>Media</option>
                <option value="baja">Baja</option>
              </select>
            </div>
            <div class="field">
              <label>Servicio</label>
              <select class="select" name="service">
                <option value="Normal">Normal</option>
                <option value="Express">Express</option>
                <option value="Incidencia">Incidencia</option>
                <option value="Red Sucursales">Red Sucursales</option>
                <option value="TI / API">TI / API</option>
              </select>
            </div>
            <div class="field">
              <label>Zona</label>
              <select class="select" name="zone">
                <option value="RM / Central">RM / Central</option>
                <option value="Norte">Norte</option>
                <option value="Centro-Sur">Centro-Sur</option>
                <option value="Sur-Austral">Sur-Austral</option>
                <option value="Nacional">Nacional</option>
              </select>
            </div>
            <div class="field">
              <label>Responsable</label>
              <select class="select" name="assigneeId">
                ${state.users.map((u) => `<option value="${esc(u.id)}" ${u.id === state.currentUserId ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field">
            <label>Delegar a Agente IA (opcional)</label>
            <select class="select" name="delegatedAgent">
              <option value="">Sin agente</option>
              ${state.agents.map((a) => `<option value="${esc(a.id)}">${esc(a.id)} — ${esc(a.desc)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Etiquetas (separadas por coma)</label>
            <input type="text" class="input" name="tags" placeholder="Express, SLA, Flota"/>
          </div>
          <div class="field">
            <label>Descripción</label>
            <textarea class="textarea" name="description" placeholder="Contexto, acuerdos y criterio de término…"></textarea>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">Crear tarjeta</button>
        </div>
      </form>
    `, (modal) => {
      modal.querySelector('[name="title"]').focus();
      modal.querySelector('#newCardForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const res = Store.createCard({
          boardId: board.id,
          columnId: fd.get('columnId'),
          title: fd.get('title'),
          ofNumber: fd.get('ofNumber'),
          priority: fd.get('priority'),
          service: fd.get('service'),
          zone: fd.get('zone'),
          assigneeId: fd.get('assigneeId'),
          delegatedAgent: fd.get('delegatedAgent') || null,
          tags: String(fd.get('tags') || '').split(',').map((s) => s.trim()).filter(Boolean),
          description: fd.get('description')
        });
        if (res.error) {
          toast(res.error, 'error', 4200);
          return;
        }
        closeModal();
        toast(`Tarjeta ${res.card.id} creada`, 'ok', 2500);
        handleRuleToasts(res.rules);
      });
    });
  }

  function openIntakeModal() {
    intakeItems = [];
    const board = Store.getActiveBoard();
    openModal(`
      <div class="modal-head">
        <h2>✨ Triaje Inteligente IA — Entrada sin fricción</h2>
        <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${Views.ICONS.close}</button>
      </div>
      <div class="modal-body">
        <p style="margin:0;font-size:12.5px;color:var(--ink-2)">
          Pega un correo, minuta de reunión o mensaje operativo. El analizador local detecta automáticamente <strong>OF, zona geográfica, servicio Express/Normal, prioridad, bloqueos y delegación a Agente IA</strong> antes de crear las tarjetas en <strong>${esc(board.columns[0].name)}</strong>.
        </p>
        <div class="field">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <label>Texto de entrada</label>
            <button type="button" class="btn btn-sm btn-ghost" id="btnLoadSampleIntake">Cargar ejemplo Starken</button>
          </div>
          <textarea class="textarea" id="intakeText" style="min-height:115px" placeholder="- Revisar retraso crítico OF 948312771 en ruta Santiago a Puerto Montt servicio Express @Constanza"></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end">
          <button type="button" class="btn btn-accent" id="btnAnalyzeIntake">Analizar texto</button>
        </div>
        <div id="intakePreview" style="display:flex;flex-direction:column;gap:8px"></div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn" data-close-modal>Cerrar</button>
        <button type="button" class="btn btn-primary" id="btnCommitIntake" disabled>Crear seleccionadas en ${esc(board.columns[0].name)}</button>
      </div>
    `, (modal) => {
      const ta = modal.querySelector('#intakeText');
      const prev = modal.querySelector('#intakePreview');
      const commitBtn = modal.querySelector('#btnCommitIntake');

      function renderPreview() {
        if (!intakeItems.length) {
          prev.innerHTML = '';
          commitBtn.disabled = true;
          return;
        }
        const selectedCount = intakeItems.filter((i) => i.selected).length;
        commitBtn.disabled = selectedCount === 0;
        commitBtn.textContent = `Crear ${selectedCount} tarjeta${selectedCount === 1 ? '' : 's'} en ${board.columns[0].name}`;

        prev.innerHTML = `
          <div style="font-size:11.5px;font-weight:700;color:var(--ink-3)">Vista previa detectada (${intakeItems.length})</div>
          ${intakeItems.map((it, idx) => `
            <div class="intake-preview-item">
              <input type="checkbox" ${it.selected ? 'checked' : ''} data-intake-idx="${idx}" style="margin-top:3px;width:16px;height:16px;accent-color:var(--brand)"/>
              <div style="flex:1;min-width:0">
                <div style="font-weight:700;font-size:13px">${esc(it.title)}</div>
                <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:5px">
                  ${it.ofNumber ? `<span class="of-pill">OF ${esc(it.ofNumber)}</span>` : ''}
                  <span class="pill pill-normal">${esc(it.service)}</span>
                  <span class="pill pill-tag">${esc(it.zone)}</span>
                  <span class="priority-badge prio-${it.priority}">● ${esc(it.priority)}</span>
                  ${it.blocked ? `<span class="pill pill-blocked">Bloqueada</span>` : ''}
                  ${it.delegatedAgent ? `<span class="pill pill-agent">IA sugerida</span>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        `;
      }

      modal.querySelector('#btnLoadSampleIntake').addEventListener('click', () => {
        ta.value = AITriage.SAMPLE_NOTES;
        intakeItems = AITriage.parseIntakeText(ta.value, Store.getState().users);
        renderPreview();
      });

      modal.querySelector('#btnAnalyzeIntake').addEventListener('click', () => {
        intakeItems = AITriage.parseIntakeText(ta.value, Store.getState().users);
        if (!intakeItems.length) {
          toast('Pega al menos una línea para analizar.', 'warn');
          return;
        }
        renderPreview();
      });

      prev.addEventListener('change', (e) => {
        const idx = e.target.getAttribute('data-intake-idx');
        if (idx !== null) {
          intakeItems[Number(idx)].selected = e.target.checked;
          renderPreview();
        }
      });

      commitBtn.addEventListener('click', () => {
        const selected = intakeItems.filter((i) => i.selected);
        let created = 0;
        selected.forEach((item) => {
          const res = Store.createCard({ ...item, boardId: board.id, columnId: board.columns[0].id });
          if (res.card) created++;
        });
        closeModal();
        ui.view = 'kanban';
        renderMain();
        toast(`${created} tarjetas enviadas a "${board.columns[0].name}"`, 'ok', 3400);
      });

      ta.focus();
    });
  }

  function openColumnModal(colId) {
    const board = Store.getActiveBoard();
    const col = board.columns.find((c) => c.id === colId);
    if (!col) return;
    openModal(`
      <div class="modal-head">
        <h2>Política y Límite WIP · ${esc(col.name)}</h2>
        <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${Views.ICONS.close}</button>
      </div>
      <form id="colConfigForm">
        <div class="modal-body">
          <div class="field">
            <label>Nombre de columna</label>
            <input type="text" class="input" name="name" value="${esc(col.name)}" required/>
          </div>
          <div class="field-grid">
            <div class="field">
              <label>Límite WIP (0 = sin límite)</label>
              <input type="number" class="input tabular" name="wipLimit" min="0" max="50" value="${col.wipLimit || 0}"/>
            </div>
            <div class="field">
              <label>Modo de límite</label>
              <select class="select" name="wipMode">
                <option value="soft" ${col.wipMode === 'soft' ? 'selected' : ''}>Blando (avisa visualmente)</option>
                <option value="hard" ${col.wipMode === 'hard' ? 'selected' : ''}>Estricto (bloquea ingresos)</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label>Política explícita (DoR / DoD)</label>
            <textarea class="textarea" name="policy">${esc(col.policy || '')}</textarea>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">Guardar política</button>
        </div>
      </form>
    `, (modal) => {
      modal.querySelector('#colConfigForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        Store.updateColumn(board.id, col.id, {
          name: String(fd.get('name')).trim(),
          wipLimit: Math.max(0, Number(fd.get('wipLimit')) || 0),
          wipMode: fd.get('wipMode'),
          policy: String(fd.get('policy')).trim()
        });
        closeModal();
        toast(`Política actualizada en "${col.name}"`, 'ok');
      });
    });
  }

  function openNewBoardModal() {
    openModal(`
      <div class="modal-head">
        <h2>Crear nuevo tablero Kanban</h2>
        <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${Views.ICONS.close}</button>
      </div>
      <form id="newBoardForm">
        <div class="modal-body">
          <div class="field">
            <label>Nombre del tablero</label>
            <input type="text" class="input" name="name" required placeholder="Ej: Flota & Mantenimiento Norte"/>
          </div>
          <div class="field-grid">
            <div class="field">
              <label>Código corto (3–4 letras)</label>
              <input type="text" class="input mono" name="code" maxlength="5" placeholder="FLT"/>
            </div>
            <div class="field">
              <label>SLE Objetivo (días p85)</label>
              <input type="number" class="input tabular" name="sleDays" min="1" max="60" value="5"/>
            </div>
          </div>
          <div class="field">
            <label>Descripción breve</label>
            <input type="text" class="input" name="subtitle" placeholder="Propósito y equipo responsable"/>
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">Crear tablero</button>
        </div>
      </form>
    `, (modal) => {
      modal.querySelector('[name="name"]').focus();
      modal.querySelector('#newBoardForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const b = Store.createBoard(fd.get('name'), fd.get('code'), fd.get('sleDays'), fd.get('subtitle'));
        closeModal();
        ui.view = 'kanban';
        renderMain();
        toast(`Tablero "${b.name}" creado`, 'ok');
      });
    });
  }

  function openNewRuleModal() {
    const board = Store.getActiveBoard();
    openModal(`
      <div class="modal-head">
        <h2>Nueva regla de automatización</h2>
        <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${Views.ICONS.close}</button>
      </div>
      <form id="newRuleForm">
        <div class="modal-body">
          <div class="field">
            <label>Nombre de la regla</label>
            <input type="text" class="input" name="name" required placeholder="Ej: Etiquetar prioridad Sur-Austral"/>
          </div>
          <div class="field-grid">
            <div class="field">
              <label>Cuando ocurre (Trigger)</label>
              <select class="select" name="trigger">
                <option value="CARD_CREATED">Al crear tarjeta</option>
                <option value="CARD_MOVED">Al mover tarjeta</option>
                <option value="CARD_BLOCKED">Al bloquearse</option>
                <option value="CARD_COMPLETED">Al completarse</option>
              </select>
            </div>
            <div class="field">
              <label>Condición sobre campo</label>
              <select class="select" name="conditionField">
                <option value="service">Servicio</option>
                <option value="zone">Zona</option>
                <option value="priority">Prioridad</option>
                <option value="columnId">Columna destino (ID)</option>
              </select>
            </div>
            <div class="field">
              <label>Valor de condición (o "any")</label>
              <input type="text" class="input" name="conditionValue" value="Express" placeholder="Express / Norte / any"/>
            </div>
            <div class="field">
              <label>Acción a ejecutar</label>
              <select class="select" name="actionType">
                <option value="ADD_TAG">Agregar etiqueta</option>
                <option value="SET_PRIORITY">Cambiar prioridad</option>
                <option value="DELEGATE_AGENT">Delegar a Agente IA</option>
                <option value="CLEAR_BLOCKED">Limpiar bloqueo</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label>Valor de la acción</label>
            <input type="text" class="input" name="actionValue" required placeholder="Ej: Prioritario / urgente / Agente Tracking MCP"/>
          </div>
          <div style="font-size:11px;color:var(--ink-3)">
            IDs de columnas del tablero actual: ${board.columns.map((c) => `<span class="mono">${esc(c.id)}</span>`).join(', ')}
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">Guardar regla</button>
        </div>
      </form>
    `, (modal) => {
      modal.querySelector('[name="name"]').focus();
      modal.querySelector('#newRuleForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        Store.addAutomationRule({
          name: fd.get('name'),
          trigger: fd.get('trigger'),
          conditionField: fd.get('conditionField'),
          conditionValue: String(fd.get('conditionValue')).trim() || 'any',
          actionType: fd.get('actionType'),
          actionValue: String(fd.get('actionValue')).trim()
        });
        closeModal();
        toast('Regla activada en el motor de eventos', 'ok');
      });
    });
  }

  function openShortcutsModal() {
    openModal(`
      <div class="modal-head">
        <h2>Atajos de teclado &amp; Accesibilidad WCAG 2.2 AA</h2>
        <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">${Views.ICONS.close}</button>
      </div>
      <div class="modal-body" style="gap:10px">
        <div class="field-grid">
          <div class="section-box"><div class="section-box-title"><span>Paleta de comandos</span><span class="kbd-hint">Ctrl/⌘ + K</span></div><div style="font-size:11.5px;color:var(--ink-3)">Busca tarjetas, OFs y acciones.</div></div>
          <div class="section-box"><div class="section-box-title"><span>Nueva tarjeta</span><span class="kbd-hint">N</span></div><div style="font-size:11.5px;color:var(--ink-3)">Crea tarea en el tablero activo.</div></div>
          <div class="section-box"><div class="section-box-title"><span>Mover tarjeta (SC 2.5.7)</span><span class="kbd-hint">M</span></div><div style="font-size:11.5px;color:var(--ink-3)">Alternativa sin arrastre en tarjeta enfocada.</div></div>
          <div class="section-box"><div class="section-box-title"><span>Navegar 2D</span><span class="kbd-hint">↑ ↓ ← →</span></div><div style="font-size:11.5px;color:var(--ink-3)">Muévete entre tarjetas y columnas.</div></div>
          <div class="section-box"><div class="section-box-title"><span>Deshacer / Rehacer</span><span class="kbd-hint">Ctrl+Z</span></div><div style="font-size:11.5px;color:var(--ink-3)">Historial por patrón Command.</div></div>
          <div class="section-box"><div class="section-box-title"><span>Modo Foco</span><span class="kbd-hint">F</span></div><div style="font-size:11.5px;color:var(--ink-3)">Oculta completadas y atenúa ruido.</div></div>
          <div class="section-box"><div class="section-box-title"><span>Filtrar rápido</span><span class="kbd-hint">/</span></div><div style="font-size:11.5px;color:var(--ink-3)">Enfoca el buscador del tablero.</div></div>
          <div class="section-box"><div class="section-box-title"><span>Abrir detalle</span><span class="kbd-hint">Enter</span></div><div style="font-size:11.5px;color:var(--ink-3)">Abre el panel lateral editable.</div></div>
        </div>
        <div class="section-box" style="background:var(--brand-soft);border-color:var(--brand)">
          <div class="section-box-title" style="color:var(--brand)">Estándares implementados (Dic 2026)</div>
          <div style="font-size:12px;color:var(--ink-2)">
            • <strong>Fractional Indexing O(1)</strong> en strings (sin índices enteros ni pérdida de precisión float64)<br/>
            • <strong>WCAG 2.2 AA</strong>: SC 2.5.7 (movimiento por teclado), SC 2.4.11 (foco no oscurecido), SC 2.5.8 (targets ≥ 26px), <code>aria-live="polite"</code><br/>
            • <strong>Local-first + Event Sourcing ligero</strong> (<code>board_events</code> + Undo/Redo + Motor de reglas)<br/>
            • <strong>Métricas ProKanban</strong>: Cycle Time, Throughput, WIP, Aging vs SLE, CFD y <strong>Monte Carlo (5.000 iteraciones)</strong>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-primary" data-close-modal>Entendido</button>
      </div>
    `);
  }

  // === COMMAND PALETTE ===
  function openCmdPalette() {
    $('#cmdBackdrop').classList.add('open');
    const input = $('#cmdInput');
    input.value = '';
    ui.cmdIndex = 0;
    renderCmdList('');
    input.focus();
  }

  function closeCmdPalette() {
    $('#cmdBackdrop').classList.remove('open');
  }

  function renderCmdList(query) {
    const q = query.trim().toLowerCase();
    const state = Store.getState();
    const actions = [
      { group: 'Acciones', title: 'Nueva tarjeta', hint: 'N', run: () => openNewCardModal() },
      { group: 'Acciones', title: 'Abrir Triaje Inteligente IA', hint: 'IA', run: () => openIntakeModal() },
      { group: 'Acciones', title: 'Activar / desactivar Modo Foco', hint: 'F', run: () => { ui.focusMode = !ui.focusMode; renderMain(); } },
      { group: 'Acciones', title: 'Cambiar tema Claro / Oscuro', hint: 'Tema', run: () => Store.setTheme(state.theme === 'dark' ? 'light' : 'dark') },
      { group: 'Acciones', title: 'Deshacer última acción', hint: 'Ctrl+Z', run: () => { const l = Store.undo(); toast(l ? 'Deshecho: ' + l : 'Nada que deshacer'); } },
      { group: 'Vistas', title: 'Ir a Tablero Kanban', hint: 'Vista', run: () => { ui.view = 'kanban'; renderMain(); } },
      { group: 'Vistas', title: 'Ir a Vista Tabla', hint: 'Vista', run: () => { ui.view = 'table'; renderMain(); } },
      { group: 'Vistas', title: 'Ir a Flujo & Simulador Monte Carlo', hint: 'Métricas', run: () => { ui.view = 'analytics'; renderMain(); } },
      { group: 'Vistas', title: 'Ir a Reglas de Automatización & Eventos', hint: 'Log', run: () => { ui.view = 'automations'; renderMain(); } },
      { group: 'Acciones', title: 'Exportar respaldo JSON', hint: 'Backup', run: () => downloadBackup() }
    ];

    state.boards.forEach((b) => {
      actions.push({
        group: 'Tableros',
        title: `Cambiar a ${b.name} (${b.code})`,
        hint: 'Tablero',
        run: () => { Store.setActiveBoard(b.id); ui.view = 'kanban'; renderMain(); }
      });
    });

    const cardItems = state.cards
      .filter((c) => !q || [c.id, c.title, c.ofNumber, c.zone, c.service].join(' ').toLowerCase().includes(q))
      .slice(0, 8)
      .map((c) => ({
        group: 'Tarjetas',
        title: `${c.id} · ${c.title}`,
        hint: c.ofNumber ? 'OF ' + c.ofNumber : c.zone,
        run: () => {
          if (c.boardId !== state.activeBoardId) Store.setActiveBoard(c.boardId);
          openDrawer(c.id);
        }
      }));

    const matchedActions = actions.filter((a) => !q || a.title.toLowerCase().includes(q) || a.group.toLowerCase().includes(q));
    cmdResults = [...matchedActions, ...cardItems];
    if (ui.cmdIndex >= cmdResults.length) ui.cmdIndex = 0;

    if (!cmdResults.length) {
      $('#cmdList').innerHTML = '<div style="padding:20px;text-align:center;color:var(--ink-3)">Sin coincidencias.</div>';
      return;
    }

    let html = '';
    let lastGroup = '';
    cmdResults.forEach((item, i) => {
      if (item.group !== lastGroup) {
        html += `<div class="cmd-group-label">${esc(item.group)}</div>`;
        lastGroup = item.group;
      }
      html += `
        <button type="button" class="cmd-item ${i === ui.cmdIndex ? 'selected' : ''}" data-cmd-idx="${i}">
          <span class="cmd-item-left"><span class="cmd-item-title">${esc(item.title)}</span></span>
          <span class="kbd-hint">${esc(item.hint)}</span>
        </button>
      `;
    });
    $('#cmdList').innerHTML = html;
  }

  function downloadBackup() {
    const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `starken-flow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Respaldo JSON descargado', 'ok');
  }

  // === EVENTOS GLOBALES ===
  function bindEvents() {
    Store.subscribe(renderMain);

    // Sidebar toggle
    $('#btnToggleSidebar').addEventListener('click', () => {
      $('#appShell').classList.toggle('sidebar-collapsed');
    });

    // Vistas
    $$('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.view = btn.dataset.view;
        renderMain();
      });
    });

    // Cambio de tablero
    $('#boardList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-board-id]');
      if (!btn) return;
      Store.setActiveBoard(btn.dataset.boardId);
      ui.quickAddColId = null;
      if (ui.view === 'kanban' || ui.view === 'table' || ui.view === 'analytics' || ui.view === 'automations') {
        renderMain();
      }
    });

    // Botones Topbar / Sidebar
    $('#btnNewBoard').addEventListener('click', openNewBoardModal);
    $('#btnNewCard').addEventListener('click', () => openNewCardModal());
    $('#btnOpenIntake').addEventListener('click', openIntakeModal);
    $('#btnOpenIntakeSidebar').addEventListener('click', openIntakeModal);
    $('#btnShortcuts').addEventListener('click', openShortcutsModal);
    $('#btnCommandPalette').addEventListener('click', openCmdPalette);
    $('#btnTheme').addEventListener('click', () => {
      Store.setTheme(Store.getState().theme === 'dark' ? 'light' : 'dark');
    });
    $('#btnUndo').addEventListener('click', () => {
      const l = Store.undo();
      if (l) toast('Deshecho: ' + l, 'default', 2200);
    });
    $('#btnRedo').addEventListener('click', () => {
      const l = Store.redo();
      if (l) toast('Rehecho: ' + l, 'default', 2200);
    });

    // Filtros
    $('#searchInput').addEventListener('input', (e) => { ui.search = e.target.value; renderMain(); });
    $('#filterPriority').addEventListener('change', (e) => { ui.priority = e.target.value; renderMain(); });
    $('#filterZone').addEventListener('change', (e) => { ui.zone = e.target.value; renderMain(); });
    $('#swimlaneSelect').addEventListener('change', (e) => { ui.swimlaneBy = e.target.value; ui.quickAddColId = null; renderMain(); });
    $('#btnOnlyBlocked').addEventListener('click', () => { ui.onlyBlocked = !ui.onlyBlocked; renderMain(); });
    $('#btnFocusMode').addEventListener('click', () => {
      ui.focusMode = !ui.focusMode;
      toast(ui.focusMode ? 'Modo Foco activo: ruido atenuado' : 'Modo Foco desactivado', 'default', 2000);
      renderMain();
    });
    $('#btnClearFilters').addEventListener('click', () => {
      ui.search = ''; ui.priority = ''; ui.zone = ''; ui.onlyBlocked = false; ui.focusMode = false;
      $('#searchInput').value = '';
      $('#filterPriority').value = '';
      $('#filterZone').value = '';
      renderMain();
    });

    // Delegación en mainViewport
    const vp = $('#mainViewport');
    vp.addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        const act = actionEl.dataset.action;
        if (act === 'move-menu') {
          e.stopPropagation();
          openMovePopover(actionEl.dataset.cardId, actionEl);
          return;
        }
        if (act === 'toggle-policy') {
          const cid = actionEl.dataset.columnId;
          if (ui.openPolicies.has(cid)) ui.openPolicies.delete(cid); else ui.openPolicies.add(cid);
          renderMain();
          return;
        }
        if (act === 'edit-column') { openColumnModal(actionEl.dataset.columnId); return; }
        if (act === 'open-quick-add') { ui.quickAddColId = actionEl.dataset.columnId; renderMain(); return; }
        if (act === 'cancel-quick-add') { ui.quickAddColId = null; renderMain(); return; }
        if (act === 'toggle-lane') {
          const k = actionEl.dataset.laneKey;
          if (ui.collapsedLanes.has(k)) ui.collapsedLanes.delete(k); else ui.collapsedLanes.add(k);
          renderMain();
          return;
        }
        if (act === 'mc-mode') { ui.mcMode = actionEl.dataset.mode; renderMain(); return; }
        if (act === 'mc-rerun') { renderMain(); toast('Simulación Monte Carlo recalculada (5.000 corridas)', 'ok', 2000); return; }
        if (act === 'open-new-rule') { openNewRuleModal(); return; }
        if (act === 'toggle-rule') { Store.toggleAutomationRule(actionEl.dataset.ruleId); return; }
        if (act === 'delete-rule') { Store.deleteAutomationRule(actionEl.dataset.ruleId); toast('Regla eliminada'); return; }
        if (act === 'copy-mcp') {
          navigator.clipboard?.writeText($('#mcpSpecBlock').textContent).then(() => toast('Especificación MCP copiada', 'ok'));
          return;
        }
        if (act === 'export-json') { downloadBackup(); return; }
        if (act === 'import-json') { $('#importFileInput').click(); return; }
        if (act === 'reset-demo') {
          if (confirm('¿Restablecer todos los tableros, eventos y métricas a los datos demo de Starken?')) {
            Store.resetDemo();
            toast('Datos demo restablecidos', 'ok');
          }
          return;
        }
      }

      // Click en tarjeta Kanban, fila de tabla o punto en Aging WIP
      const cardEl = e.target.closest('[data-card-id]');
      if (cardEl && !e.target.closest('button, select, input, textarea')) {
        openDrawer(cardEl.dataset.cardId);
      }
    });

    vp.addEventListener('change', (e) => {
      if (e.target.dataset.action === 'inline-col') {
        const res = Store.moveCard(e.target.dataset.cardId, e.target.value);
        if (res.error) toast(res.error, 'error', 4000);
        else { if (res.wipWarning) toast(res.wipWarning, 'warn', 4000); handleRuleToasts(res.rules); }
      }
      if (e.target.dataset.action === 'mc-target') {
        ui.mcTarget = Number(e.target.value);
        renderMain();
        const r = vp.querySelector('[data-action="mc-target"]');
        if (r) r.focus();
      }
      if (e.target.dataset.action === 'mc-days') {
        ui.mcDays = Number(e.target.value);
        renderMain();
        const r = vp.querySelector('[data-action="mc-days"]');
        if (r) r.focus();
      }
    });

    vp.addEventListener('input', (e) => {
      if (e.target.dataset.action === 'mc-target' || e.target.dataset.action === 'mc-days') {
        const valSpan = e.target.closest('label')?.querySelector('span');
        if (valSpan) {
          valSpan.textContent = e.target.dataset.action === 'mc-days' ? e.target.value + ' días' : e.target.value;
        }
      }
    });

    vp.addEventListener('submit', (e) => {
      const form = e.target.closest('[data-action="quick-add-form"]');
      if (!form) return;
      e.preventDefault();
      const title = form.querySelector('[name="title"]').value.trim();
      if (!title) return;
      const res = Store.createCard({
        boardId: Store.getActiveBoard().id,
        columnId: form.dataset.columnId,
        title
      });
      if (res.error) {
        toast(res.error, 'error', 4000);
      } else {
        ui.quickAddColId = null;
        toast(`${res.card.id} creada`, 'ok', 2000);
        handleRuleToasts(res.rules);
      }
    });

    vp.addEventListener('keydown', (e) => {
      // Quick add Enter submit / Esc cancel
      if (e.target.classList.contains('quick-add-input')) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          e.target.closest('form').requestSubmit();
        } else if (e.key === 'Escape') {
          ui.quickAddColId = null;
          renderMain();
        }
        return;
      }

      // Navegación 2D por teclado en tarjetas Kanban
      const cardEl = e.target.closest('.kanban-card');
      if (!cardEl) return;

      if (e.key === 'Enter' || e.key === ' ') {
        if (!e.target.closest('button')) {
          e.preventDefault();
          openDrawer(cardEl.dataset.cardId);
        }
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        openMovePopover(cardEl.dataset.cardId, cardEl.querySelector('.card-move-btn') || cardEl);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const colList = cardEl.closest('.column-cards');
        const list = Array.from(colList.querySelectorAll('.kanban-card'));
        const idx = list.indexOf(cardEl);
        const next = list[e.key === 'ArrowDown' ? idx + 1 : idx - 1];
        if (next) next.focus();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const cols = Array.from(vp.querySelectorAll('.kanban-column'));
        const curCol = cardEl.closest('.kanban-column');
        const colIdx = cols.indexOf(curCol);
        const step = e.key === 'ArrowRight' ? 1 : -1;
        for (let i = colIdx + step; i >= 0 && i < cols.length; i += step) {
          const targetCard = cols[i].querySelector('.kanban-card');
          if (targetCard) { targetCard.focus(); break; }
        }
      }
    });

    // === DRAWER EVENTS ===
    const drawer = $('#cardDrawer');
    $('#drawerBackdrop').addEventListener('click', (e) => {
      if (e.target === $('#drawerBackdrop')) closeDrawer();
    });

    drawer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const act = btn.dataset.action;
      const cid = btn.dataset.cardId;
      if (act === 'close-drawer') closeDrawer();
      else if (act === 'drawer-toggle-block') {
        const card = Store.getState().cards.find((c) => c.id === cid);
        const res = Store.updateCard(cid, { blocked: !card.blocked });
        toast(card.blocked ? `${cid} bloqueada` : `${cid} desbloqueada`, card.blocked ? 'warn' : 'ok');
        handleRuleToasts(res?.rules);
        openDrawer(cid);
      } else if (act === 'drawer-delete') {
        if (confirm(`¿Eliminar ${cid}? (Puedes revertirlo con Ctrl+Z)`)) {
          Store.deleteCard(cid);
          closeDrawer();
          toast(`${cid} eliminada`, 'default');
        }
      } else if (act === 'remove-check') {
        const card = Store.getState().cards.find((c) => c.id === cid);
        Store.updateCard(cid, { checklist: (card.checklist || []).filter((i) => i.id !== btn.dataset.checkId) });
        openDrawer(cid);
      }
    });

    drawer.addEventListener('change', (e) => {
      const el = e.target;
      const cid = el.dataset.cardId;
      if (!cid) return;

      if (el.dataset.action === 'drawer-move') {
        const res = Store.moveCard(cid, el.value);
        if (res.error) toast(res.error, 'error');
        else { if (res.wipWarning) toast(res.wipWarning, 'warn'); handleRuleToasts(res.rules); }
        openDrawer(cid);
        return;
      }

      if (el.dataset.action === 'toggle-check') {
        const card = Store.getState().cards.find((c) => c.id === cid);
        const list = (card.checklist || []).map((i) => i.id === el.dataset.checkId ? { ...i, done: el.checked } : i);
        Store.updateCard(cid, { checklist: list }, 'Toggle subtarea');
        openDrawer(cid);
        return;
      }

      const field = el.dataset.field;
      if (!field) return;
      let val = el.value;
      if (field === 'tags') {
        val = val.split(',').map((s) => s.trim()).filter(Boolean);
      }
      Store.updateCard(cid, { [field]: val });
      if (field === 'delegatedAgent') openDrawer(cid);
    });

    drawer.addEventListener('submit', (e) => {
      const form = e.target.closest('[data-action="add-check"]');
      if (!form) return;
      e.preventDefault();
      const input = form.querySelector('[name="text"]');
      const text = input.value.trim();
      if (!text) return;
      const cid = form.dataset.cardId;
      const card = Store.getState().cards.find((c) => c.id === cid);
      Store.updateCard(cid, { checklist: [...(card.checklist || []), { id: 'ck_' + Date.now(), text, done: false }] });
      openDrawer(cid);
    });

    // === MODAL BACKDROP ===
    $('#modalBackdrop').addEventListener('click', (e) => {
      if (e.target === $('#modalBackdrop') || e.target.closest('[data-close-modal]')) closeModal();
    });

    // === COMMAND PALETTE ===
    $('#cmdBackdrop').addEventListener('click', (e) => {
      if (e.target === $('#cmdBackdrop')) closeCmdPalette();
    });
    $('#cmdInput').addEventListener('input', (e) => {
      ui.cmdIndex = 0;
      renderCmdList(e.target.value);
    });
    $('#cmdInput').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        ui.cmdIndex = Math.min(cmdResults.length - 1, ui.cmdIndex + 1);
        renderCmdList(e.target.value);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        ui.cmdIndex = Math.max(0, ui.cmdIndex - 1);
        renderCmdList(e.target.value);
      } else if (e.key === 'Enter' && cmdResults[ui.cmdIndex]) {
        e.preventDefault();
        const run = cmdResults[ui.cmdIndex].run;
        closeCmdPalette();
        run();
      }
    });
    $('#cmdList').addEventListener('click', (e) => {
      const item = e.target.closest('[data-cmd-idx]');
      if (!item) return;
      const run = cmdResults[Number(item.dataset.cmdIdx)].run;
      closeCmdPalette();
      run();
    });

    // Import JSON file
    $('#importFileInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          Store.importJSON(String(reader.result));
          toast('Respaldo importado correctamente', 'ok');
        } catch (err) {
          toast('Error al importar JSON: ' + err.message, 'error');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Cerrar popover al clicar fuera
    document.addEventListener('click', (e) => {
      if (activePopover && !activePopover.contains(e.target) && !e.target.closest('[data-action="move-menu"]')) {
        closePopover();
      }
    });

    // Atajos globales
    document.addEventListener('keydown', (e) => {
      const mod = e.metaKey || e.ctrlKey;
      const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);

      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if ($('#cmdBackdrop').classList.contains('open')) closeCmdPalette(); else openCmdPalette();
        return;
      }

      if (e.key === 'Escape') {
        if (activePopover) { closePopover(); return; }
        if ($('#cmdBackdrop').classList.contains('open')) { closeCmdPalette(); return; }
        if ($('#modalBackdrop').classList.contains('open')) { closeModal(); return; }
        if ($('#drawerBackdrop').classList.contains('open')) { closeDrawer(); return; }
      }

      if (mod && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) {
          const l = Store.redo();
          if (l) toast('Rehecho: ' + l, 'default', 2200);
        } else {
          const l = Store.undo();
          if (l) toast('Deshecho: ' + l, 'default', 2200);
        }
        return;
      }

      if (inInput) return;

      if (e.key === '/') {
        e.preventDefault();
        $('#searchInput').focus();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openNewCardModal();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        ui.focusMode = !ui.focusMode;
        toast(ui.focusMode ? 'Modo Foco activo' : 'Modo Foco desactivado', 'default', 1800);
        renderMain();
      }
    });
  }

  // Arranque
  bindEvents();
  renderMain();

  // Inicializar Supabase Auth (se ejecuta después del render inicial)
  if (window.StarkenFlow.AuthUI) {
    // Esperar a que el SDK de Supabase cargue (defer)
    window.addEventListener('load', () => {
      window.StarkenFlow.AuthUI.initAuth();
    });
  }

  // Botón de chat IA
  const chatFab = document.getElementById('chatFab');
  if (chatFab && window.StarkenFlow.ChatUI) {
    chatFab.addEventListener('click', () => window.StarkenFlow.ChatUI.toggle());
  }

  // Botón de equipo/permisos en sidebar
  const membersBtn = document.getElementById('btnMembers');
  if (membersBtn) {
    membersBtn.addEventListener('click', () => {
      const AC = window.StarkenFlow.AccessControl;
      const AdminUI = window.StarkenFlow.AdminUI;
      if (!AC || !AdminUI) {
        toast('Supabase no configurado.', 'warn', 3000);
        return;
      }
      const boardId = Store.getState().activeBoardId;
      AdminUI.showMembersModal(boardId);
    });
  }

  // Cargar permisos del usuario tras autenticación
  if (window.StarkenFlow.AccessControl) {
    window.addEventListener('load', async () => {
      const AC = window.StarkenFlow.AccessControl;
      const SB = window.StarkenFlow.SupabaseClient;
      if (SB && SB.isOnline) {
        const user = await SB.getUser();
        if (user) {
          const boardId = Store.getState().activeBoardId;
          await AC.getUserRole(boardId);
          AC.applyPermissions();
        }
      }
    });
  }

  // Botón de sesión en sidebar
  const authBtn = document.getElementById('btnAuth');
  if (authBtn) {
    authBtn.addEventListener('click', async () => {
      const SB = window.StarkenFlow.SupabaseClient;
      if (!SB || !SB.isOnline) {
        toast('Supabase no configurado. Edita env-config.js con tus credenciales.', 'warn', 4000);
        return;
      }
      const user = await SB.getUser();
      if (user) {
        if (confirm('¿Cerrar sesión de ' + user.email + '?')) {
          await SB.signOut();
          window.StarkenFlow.AuthUI.updateSyncPill(false);
          toast('Sesión cerrada', 'default');
        }
      } else {
        window.StarkenFlow.AuthUI.showAuthModal('login');
      }
    });
  }
})();
