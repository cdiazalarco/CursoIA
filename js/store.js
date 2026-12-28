/**
 * Starken Flow — Store Local-First con Event Sourcing ligero,
 * Undo/Redo por patrón Command y Motor de Reglas de Automatización.
 * Persistencia instantánea en localStorage + exportar/importar JSON.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'starken_flow_state_v1';
  const FI = () => global.StarkenFlow.FractionalIndex;

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadInitialState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.boards && parsed.cards && parsed.version === 1) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('No se pudo leer estado previo de localStorage:', e);
    }
    return global.StarkenFlow.SeedData.createSeedState();
  }

  class Store {
    constructor() {
      this.state = loadInitialState();
      this.listeners = new Set();
      this.undoStack = [];
      this.redoStack = [];
      this.maxHistory = 40;
      this.lastRuleNotifications = [];
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit() {
      this.persist();
      for (const fn of this.listeners) fn(this.state);
    }

    persist() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch (e) {
        console.warn('Error guardando estado local:', e);
      }
    }

    getState() {
      return this.state;
    }

    getActiveBoard() {
      return this.state.boards.find((b) => b.id === this.state.activeBoardId) || this.state.boards[0];
    }

    getUser(id) {
      return this.state.users.find((u) => u.id === id) || null;
    }

    getCurrentUser() {
      return this.getUser(this.state.currentUserId) || this.state.users[0];
    }

    getColumn(boardId, columnId) {
      const b = this.state.boards.find((x) => x.id === boardId);
      if (!b) return null;
      return b.columns.find((c) => c.id === columnId) || null;
    }

    getCardsInColumn(boardId, columnId) {
      return this.state.cards
        .filter((c) => c.boardId === boardId && c.columnId === columnId)
        .sort((a, b) => FI().compareKeys(a.rank, b.rank));
    }

    appendEvent(eventType, boardId, cardId, payload) {
      this.state.seqCounter = (this.state.seqCounter || 0) + 1;
      const evt = {
        eventId: 'evt_' + Date.now() + '_' + this.state.seqCounter,
        sequenceNo: this.state.seqCounter,
        boardId: boardId || this.state.activeBoardId,
        cardId: cardId || null,
        eventType,
        actor: this.getCurrentUser() ? this.getCurrentUser().name : 'Sistema',
        timestamp: new Date().toISOString(),
        payload: payload || {}
      };
      this.state.events.unshift(evt);
      if (this.state.events.length > 250) {
        this.state.events.length = 250;
      }
      return evt;
    }

    evaluateAutomationRules(eventType, card, extra) {
      const triggered = [];
      for (const rule of this.state.automationRules) {
        if (!rule.enabled) continue;
        if (rule.trigger !== eventType) continue;

        let match = false;
        if (rule.conditionValue === 'any') {
          match = true;
        } else if (rule.conditionField === 'columnId') {
          match = card.columnId === rule.conditionValue;
        } else if (rule.conditionField === 'service') {
          match = card.service === rule.conditionValue;
        } else if (rule.conditionField === 'priority') {
          match = card.priority === rule.conditionValue;
        } else if (rule.conditionField === 'zone') {
          match = card.zone === rule.conditionValue;
        } else if (rule.conditionField === 'blocked') {
          match = String(Boolean(card.blocked)) === String(rule.conditionValue);
        }

        if (!match) continue;

        let applied = false;
        if (rule.actionType === 'ADD_TAG') {
          if (!card.tags.includes(rule.actionValue)) {
            card.tags = [...card.tags, rule.actionValue].slice(0, 5);
            applied = true;
          }
        } else if (rule.actionType === 'SET_PRIORITY') {
          if (card.priority !== rule.actionValue) {
            card.priority = rule.actionValue;
            applied = true;
          }
        } else if (rule.actionType === 'DELEGATE_AGENT') {
          if (!card.delegatedAgent) {
            card.delegatedAgent = rule.actionValue;
            card.agentStatus = 'Activado por regla';
            applied = true;
          }
        } else if (rule.actionType === 'CLEAR_BLOCKED') {
          if (card.blocked) {
            card.blocked = false;
            card.blockedReason = '';
            applied = true;
          }
        } else if (rule.actionType === 'ASSIGN_USER') {
          if (card.assigneeId !== rule.actionValue) {
            card.assigneeId = rule.actionValue;
            applied = true;
          }
        }

        if (applied) {
          rule.executions = (rule.executions || 0) + 1;
          triggered.push(rule.name);
          this.appendEvent('RULE_EXECUTED', card.boardId, card.id, {
            ruleId: rule.id,
            ruleName: rule.name,
            action: rule.actionType + ': ' + rule.actionValue,
            sourceEvent: eventType,
            extra: extra || null
          });
        }
      }
      this.lastRuleNotifications = triggered;
      return triggered;
    }

    pushHistory(command) {
      this.undoStack.push(command);
      if (this.undoStack.length > this.maxHistory) {
        this.undoStack.shift();
      }
      this.redoStack = [];
    }

    canUndo() {
      return this.undoStack.length > 0;
    }

    canRedo() {
      return this.redoStack.length > 0;
    }

    undo() {
      const cmd = this.undoStack.pop();
      if (!cmd) return null;
      cmd.undo();
      this.redoStack.push(cmd);
      this.appendEvent('UNDO_EXECUTED', this.state.activeBoardId, cmd.cardId || null, { label: cmd.label });
      this.emit();
      return cmd.label;
    }

    redo() {
      const cmd = this.redoStack.pop();
      if (!cmd) return null;
      cmd.redo();
      this.undoStack.push(cmd);
      this.appendEvent('REDO_EXECUTED', this.state.activeBoardId, cmd.cardId || null, { label: cmd.label });
      this.emit();
      return cmd.label;
    }

    // === Mutaciones principales ===
    setTheme(theme) {
      this.state.theme = theme;
      this.emit();
    }

    setActiveBoard(boardId) {
      if (this.state.boards.some((b) => b.id === boardId)) {
        this.state.activeBoardId = boardId;
        this.emit();
      }
    }

    createBoard(name, code, sleDays, subtitle) {
      const id = 'b_' + Date.now();
      const board = {
        id,
        name: name.trim(),
        code: (code || name.slice(0, 4)).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'FLW',
        subtitle: subtitle || 'Tablero Kanban personalizado Starken Flow',
        sleDays: Math.max(1, Number(sleDays) || 5),
        slePercentile: 85,
        icon: 'layers',
        columns: [
          { id: id + '_triage', name: 'Triaje', category: 'backlog', wipLimit: 0, wipMode: 'soft', policy: 'Entrada única de solicitudes.', color: '#64748B' },
          { id: id + '_todo', name: 'Priorizado', category: 'todo', wipLimit: 5, wipMode: 'soft', policy: 'DoR: dueño y objetivo claros.', color: '#0EA5E9' },
          { id: id + '_prog', name: 'En Curso', category: 'in_progress', wipLimit: 4, wipMode: 'soft', policy: 'Controlar envejecimiento vs SLE.', color: '#008B45' },
          { id: id + '_rev', name: 'Revisión', category: 'in_progress', wipLimit: 3, wipMode: 'soft', policy: 'Validación final antes de cierre.', color: '#F26522' },
          { id: id + '_done', name: 'Completado', category: 'done', wipLimit: 0, wipMode: 'soft', policy: 'DoD cumplido y verificado.', color: '#10B981' }
        ]
      };
      this.state.boards.push(board);
      this.state.activeBoardId = id;
      this.appendEvent('BOARD_CREATED', id, null, { name: board.name, code: board.code });
      this.emit();
      return board;
    }

    createCard(data, options) {
      const board = this.state.boards.find((b) => b.id === (data.boardId || this.state.activeBoardId)) || this.getActiveBoard();
      const colId = data.columnId || board.columns[0].id;
      const col = board.columns.find((c) => c.id === colId) || board.columns[0];

      // Hard WIP enforcement (a menos que sea bypass explícito de importación)
      if (!options?.skipWip && col.wipLimit > 0 && col.wipMode === 'hard') {
        const count = this.getCardsInColumn(board.id, col.id).length;
        if (count >= col.wipLimit) {
          return { error: 'Límite WIP estricto alcanzado en "' + col.name + '" (' + count + '/' + col.wipLimit + '). Completa o mueve una tarjeta antes.' };
        }
      }

      const existing = this.getCardsInColumn(board.id, col.id);
      const firstRank = existing.length ? existing[0].rank : null;
      const lastRank = existing.length ? existing[existing.length - 1].rank : null;
      const rank = options?.atTop
        ? FI().generateKeyBetween(null, firstRank)
        : FI().generateKeyBetween(lastRank, null);

      this.state.cardCounter = (this.state.cardCounter || 400) + 1;
      const id = 'STKN-' + this.state.cardCounter;
      const now = new Date().toISOString();

      const card = {
        id,
        boardId: board.id,
        columnId: col.id,
        rank,
        title: (data.title || 'Nueva tarea').trim(),
        description: data.description || '',
        ofNumber: (data.ofNumber || '').trim(),
        zone: data.zone || 'RM / Central',
        service: data.service || 'Normal',
        priority: data.priority || 'media',
        assigneeId: data.assigneeId || this.state.currentUserId,
        delegatedAgent: data.delegatedAgent || null,
        agentStatus: data.delegatedAgent ? (data.agentStatus || 'En cola') : null,
        tags: Array.isArray(data.tags) ? data.tags.slice(0, 5) : [],
        blocked: Boolean(data.blocked),
        blockedReason: data.blockedReason || '',
        createdAt: now,
        startedAt: col.category === 'in_progress' || col.category === 'done' ? now : null,
        completedAt: col.category === 'done' ? now : null,
        enteredColumnAt: now,
        checklist: Array.isArray(data.checklist) ? data.checklist : []
      };

      const doAdd = () => {
        if (!this.state.cards.some((c) => c.id === card.id)) {
          this.state.cards.push(card);
        }
      };
      const doRemove = () => {
        this.state.cards = this.state.cards.filter((c) => c.id !== card.id);
      };

      doAdd();
      this.appendEvent('CARD_CREATED', board.id, card.id, {
        columnId: col.id,
        title: card.title,
        rank: card.rank,
        ofNumber: card.ofNumber
      });
      const rules = this.evaluateAutomationRules('CARD_CREATED', card);
      if (card.blocked) {
        rules.push(...this.evaluateAutomationRules('CARD_BLOCKED', card));
      }

      if (!options?.skipHistory) {
        this.pushHistory({
          label: 'Crear ' + card.id,
          cardId: card.id,
          redo: doAdd,
          undo: doRemove
        });
      }

      this.emit();
      return { card, rules };
    }

    moveCard(cardId, targetColumnId, targetIndex) {
      const card = this.state.cards.find((c) => c.id === cardId);
      if (!card) return { error: 'Tarjeta no encontrada.' };

      const board = this.state.boards.find((b) => b.id === card.boardId);
      const fromCol = board.columns.find((c) => c.id === card.columnId);
      const toCol = board.columns.find((c) => c.id === targetColumnId);
      if (!toCol) return { error: 'Columna destino inválida.' };

      const isSameCol = fromCol.id === toCol.id;
      const colCards = this.getCardsInColumn(board.id, targetColumnId).filter((c) => c.id !== cardId);

      // Límite WIP estricto (solo si ingresa desde otra columna)
      if (!isSameCol && toCol.wipLimit > 0 && toCol.wipMode === 'hard' && colCards.length >= toCol.wipLimit) {
        return {
          error: 'WIP estricto en "' + toCol.name + '" (' + colCards.length + '/' + toCol.wipLimit + '). Finaliza un ítem o cambia la política.'
        };
      }

      let insertIdx = typeof targetIndex === 'number' ? targetIndex : colCards.length;
      insertIdx = Math.max(0, Math.min(colCards.length, insertIdx));

      const prevCard = insertIdx > 0 ? colCards[insertIdx - 1] : null;
      const nextCard = insertIdx < colCards.length ? colCards[insertIdx] : null;
      const newRank = FI().generateKeyBetween(prevCard ? prevCard.rank : null, nextCard ? nextCard.rank : null);

      const before = {
        columnId: card.columnId,
        rank: card.rank,
        startedAt: card.startedAt,
        completedAt: card.completedAt,
        enteredColumnAt: card.enteredColumnAt,
        blocked: card.blocked,
        blockedReason: card.blockedReason,
        tags: [...card.tags],
        priority: card.priority
      };

      const now = new Date().toISOString();
      const applyMove = (snapshot) => {
        const target = this.state.cards.find((c) => c.id === cardId);
        if (!target) return;
        Object.assign(target, clone(snapshot));
      };

      card.columnId = targetColumnId;
      card.rank = newRank;
      if (!isSameCol) {
        card.enteredColumnAt = now;
        if (toCol.category === 'in_progress' && !card.startedAt) {
          card.startedAt = now;
        }
        if (toCol.category === 'done') {
          if (!card.startedAt) card.startedAt = card.createdAt;
          card.completedAt = now;
          const ctDays = Math.max(1, Math.round((new Date(now) - new Date(card.startedAt)) / (24 * 60 * 60 * 1000)));
          this.state.historicalCompletions.push({
            id: 'H-' + card.id + '-' + Date.now(),
            boardId: board.id,
            title: card.title,
            cycleTimeDays: ctDays,
            completedAt: now,
            zone: card.zone,
            service: card.service
          });
        } else if (fromCol.category === 'done') {
          card.completedAt = null;
        }
      }

      const after = {
        columnId: card.columnId,
        rank: card.rank,
        startedAt: card.startedAt,
        completedAt: card.completedAt,
        enteredColumnAt: card.enteredColumnAt,
        blocked: card.blocked,
        blockedReason: card.blockedReason,
        tags: [...card.tags],
        priority: card.priority
      };

      this.appendEvent(
        !isSameCol && toCol.category === 'done' ? 'CARD_COMPLETED' : 'CARD_MOVED',
        board.id,
        card.id,
        {
          from: fromCol.name,
          to: toCol.name,
          rank: newRank,
          complexity: 'O(1) fractional'
        }
      );

      let rules = [];
      if (!isSameCol) {
        rules = this.evaluateAutomationRules('CARD_MOVED', card, { from: fromCol.id, to: toCol.id });
        if (toCol.category === 'done') {
          rules.push(...this.evaluateAutomationRules('CARD_COMPLETED', card));
        }
      }

      after.blocked = card.blocked;
      after.blockedReason = card.blockedReason;
      after.tags = [...card.tags];
      after.priority = card.priority;

      this.pushHistory({
        label: 'Mover ' + card.id + ' → ' + toCol.name,
        cardId: card.id,
        undo: () => applyMove(before),
        redo: () => applyMove(after)
      });

      const wipWarning =
        !isSameCol && toCol.wipLimit > 0 && colCards.length + 1 > toCol.wipLimit
          ? 'Aviso WIP blando: "' + toCol.name + '" ahora tiene ' + (colCards.length + 1) + '/' + toCol.wipLimit + ' ítems.'
          : null;

      this.emit();
      return { card, rules, wipWarning };
    }

    updateCard(cardId, patch, eventLabel) {
      const card = this.state.cards.find((c) => c.id === cardId);
      if (!card) return null;

      const before = clone(card);
      Object.assign(card, patch);
      if ('delegatedAgent' in patch && patch.delegatedAgent && !patch.agentStatus) {
        card.agentStatus = 'En cola de ejecución';
      }
      if ('delegatedAgent' in patch && !patch.delegatedAgent) {
        card.agentStatus = null;
      }
      const after = clone(card);

      let rules = [];
      if ('blocked' in patch && patch.blocked && !before.blocked) {
        this.appendEvent('CARD_BLOCKED', card.boardId, card.id, { reason: card.blockedReason || 'Marcada como bloqueada' });
        rules = this.evaluateAutomationRules('CARD_BLOCKED', card);
      } else if ('delegatedAgent' in patch && patch.delegatedAgent && patch.delegatedAgent !== before.delegatedAgent) {
        this.appendEvent('AGENT_DELEGATED', card.boardId, card.id, { agent: card.delegatedAgent, status: card.agentStatus });
      } else {
        this.appendEvent('CARD_UPDATED', card.boardId, card.id, { fields: Object.keys(patch) });
      }

      const finalAfter = clone(card);
      this.pushHistory({
        label: eventLabel || 'Editar ' + card.id,
        cardId: card.id,
        undo: () => {
          const target = this.state.cards.find((c) => c.id === cardId);
          if (target) Object.assign(target, clone(before));
        },
        redo: () => {
          const target = this.state.cards.find((c) => c.id === cardId);
          if (target) Object.assign(target, clone(finalAfter));
        }
      });

      this.emit();
      return { card, rules, after };
    }

    deleteCard(cardId) {
      const idx = this.state.cards.findIndex((c) => c.id === cardId);
      if (idx === -1) return false;
      const snapshot = clone(this.state.cards[idx]);
      this.state.cards.splice(idx, 1);
      this.appendEvent('CARD_DELETED', snapshot.boardId, snapshot.id, { title: snapshot.title });

      this.pushHistory({
        label: 'Eliminar ' + snapshot.id,
        cardId: snapshot.id,
        undo: () => {
          if (!this.state.cards.some((c) => c.id === snapshot.id)) {
            this.state.cards.push(clone(snapshot));
          }
        },
        redo: () => {
          this.state.cards = this.state.cards.filter((c) => c.id !== snapshot.id);
        }
      });

      this.emit();
      return true;
    }

    updateColumn(boardId, columnId, patch) {
      const col = this.getColumn(boardId, columnId);
      if (!col) return;
      const before = clone(col);
      Object.assign(col, patch);
      const after = clone(col);
      this.appendEvent('POLICY_UPDATED', boardId, null, { column: col.name, changes: patch });
      this.pushHistory({
        label: 'Política ' + col.name,
        undo: () => Object.assign(col, clone(before)),
        redo: () => Object.assign(col, clone(after))
      });
      this.emit();
    }

    updateBoardSettings(boardId, patch) {
      const board = this.state.boards.find((b) => b.id === boardId);
      if (!board) return;
      Object.assign(board, patch);
      this.appendEvent('BOARD_SETTINGS_UPDATED', boardId, null, patch);
      this.emit();
    }

    addAutomationRule(rule) {
      const newRule = {
        id: 'rule_' + Date.now(),
        name: rule.name.trim(),
        enabled: true,
        trigger: rule.trigger,
        conditionField: rule.conditionField,
        conditionValue: rule.conditionValue,
        actionType: rule.actionType,
        actionValue: rule.actionValue,
        executions: 0
      };
      this.state.automationRules.unshift(newRule);
      this.appendEvent('RULE_CREATED', this.state.activeBoardId, null, { ruleName: newRule.name });
      this.emit();
      return newRule;
    }

    toggleAutomationRule(ruleId) {
      const r = this.state.automationRules.find((x) => x.id === ruleId);
      if (!r) return;
      r.enabled = !r.enabled;
      this.appendEvent('RULE_TOGGLED', this.state.activeBoardId, null, { ruleName: r.name, enabled: r.enabled });
      this.emit();
    }

    deleteAutomationRule(ruleId) {
      this.state.automationRules = this.state.automationRules.filter((x) => x.id !== ruleId);
      this.emit();
    }

    exportJSON() {
      return JSON.stringify(this.state, null, 2);
    }

    importJSON(rawText) {
      const parsed = JSON.parse(rawText);
      if (!parsed || !Array.isArray(parsed.boards) || !Array.isArray(parsed.cards)) {
        throw new Error('Formato JSON inválido para Starken Flow.');
      }
      this.state = parsed;
      this.undoStack = [];
      this.redoStack = [];
      this.appendEvent('STATE_IMPORTED', this.state.activeBoardId, null, { cards: this.state.cards.length });
      this.emit();
    }

    resetDemo() {
      this.state = global.StarkenFlow.SeedData.createSeedState();
      this.undoStack = [];
      this.redoStack = [];
      this.emit();
    }

    // === Métricas de Flujo (ProKanban) ===
    getCardAgeDays(card) {
      if (card.completedAt && card.startedAt) {
        return Math.max(0.5, (new Date(card.completedAt) - new Date(card.startedAt)) / (24 * 60 * 60 * 1000));
      }
      const ref = card.startedAt || card.createdAt;
      return Math.max(0.2, (Date.now() - new Date(ref)) / (24 * 60 * 60 * 1000));
    }

    getFlowMetrics(boardId) {
      const board = this.state.boards.find((b) => b.id === boardId) || this.getActiveBoard();
      const boardCards = this.state.cards.filter((c) => c.boardId === board.id);
      const colMap = new Map(board.columns.map((c) => [c.id, c]));

      const activeWipCards = boardCards.filter((c) => colMap.get(c.columnId)?.category === 'in_progress');
      const blockedCards = boardCards.filter((c) => c.blocked && colMap.get(c.columnId)?.category !== 'done');
      const history = this.state.historicalCompletions
        .filter((h) => h.boardId === board.id)
        .sort((a, b) => new Date(a.completedAt) - new Date(b.completedAt));

      const cts = history.map((h) => h.cycleTimeDays).sort((a, b) => a - b);
      const percentile = (arr, p) => {
        if (!arr.length) return 0;
        const idx = Math.ceil((p / 100) * arr.length) - 1;
        return arr[Math.max(0, Math.min(arr.length - 1, idx))];
      };

      const p50 = percentile(cts, 50);
      const p85 = percentile(cts, 85);
      const p95 = percentile(cts, 95);

      // Throughput diario de los últimos 56 días
      const dailyThroughput = [];
      const now = Date.now();
      for (let d = 55; d >= 0; d--) {
        const start = now - (d + 1) * 86400000;
        const end = now - d * 86400000;
        const count = history.filter((h) => {
          const t = new Date(h.completedAt).getTime();
          return t >= start && t < end;
        }).length;
        dailyThroughput.push(count);
      }

      const weeklyThroughput = ((dailyThroughput.slice(-28).reduce((s, n) => s + n, 0)) / 4).toFixed(1);
      const overSleCount = activeWipCards.filter((c) => this.getCardAgeDays(c) > board.sleDays).length;

      return {
        board,
        wip: activeWipCards.length,
        activeWipCards,
        blockedCount: blockedCards.length,
        overSleCount,
        p50,
        p85,
        p95,
        weeklyThroughput: Number(weeklyThroughput),
        dailyThroughput,
        history,
        totalCards: boardCards.length
      };
    }

    runMonteCarlo(dailyThroughput, targetItems, simulations = 5000) {
      const sample = dailyThroughput.length ? dailyThroughput : [1];
      const hasThroughput = sample.some((n) => n > 0);
      if (!hasThroughput) {
        return { p50: 0, p70: 0, p85: 0, p95: 0, buckets: [] };
      }
      const results = new Array(simulations);
      for (let i = 0; i < simulations; i++) {
        let done = 0;
        let days = 0;
        while (done < targetItems && days < 365) {
          done += sample[Math.floor(Math.random() * sample.length)];
          days++;
        }
        results[i] = days;
      }
      results.sort((a, b) => a - b);
      const pct = (p) => results[Math.min(results.length - 1, Math.floor((p / 100) * results.length))];

      const counts = new Map();
      for (const d of results) counts.set(d, (counts.get(d) || 0) + 1);
      const minD = Math.min(...counts.keys());
      const maxD = Math.min(minD + 40, Math.max(...counts.keys()));
      const buckets = [];
      for (let d = minD; d <= maxD; d++) {
        buckets.push({ days: d, count: counts.get(d) || 0 });
      }
      return {
        p50: pct(50),
        p70: pct(70),
        p85: pct(85),
        p95: pct(95),
        buckets,
        simulations
      };
    }

    runMonteCarloWhen(dailyThroughput, daysBudget, simulations = 5000) {
      const sample = dailyThroughput.length ? dailyThroughput : [1];
      const results = new Array(simulations);
      for (let i = 0; i < simulations; i++) {
        let done = 0;
        for (let d = 0; d < daysBudget; d++) {
          done += sample[Math.floor(Math.random() * sample.length)];
        }
        results[i] = done;
      }
      results.sort((a, b) => a - b);
      // Para "¿cuántos ítems?" el 85% de confianza significa >= valor en percentil 15
      const pctAtLeast = (conf) => results[Math.max(0, Math.floor(((100 - conf) / 100) * results.length))];
      return {
        c50: pctAtLeast(50),
        c70: pctAtLeast(70),
        c85: pctAtLeast(85),
        c95: pctAtLeast(95)
      };
    }
  }

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.Store = new Store();
})(window);
