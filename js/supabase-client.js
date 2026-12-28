/**
 * Starken Flow — Cliente Supabase con fallback a localStorage.
 *
 * Carga la configuración desde window.__STARKEN_ENV__ (inyectado por env-config.js)
 * o desde meta tags. Si no hay URL/key, opera en modo local-only.
 *
 * Dependencia: Supabase JS v2 UMD (cargado vía CDN en index.html)
 */
(function (global) {
  'use strict';

  const ENV = global.__STARKEN_ENV__ || {};
  const SUPABASE_URL = ENV.SUPABASE_URL || '';
  const SUPABASE_ANON_KEY = ENV.SUPABASE_ANON_KEY || '';

  let client = null;
  let isOnline = false;

  function init() {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      console.info('[StarkenFlow] Sin credenciales Supabase → modo local-only.');
      return null;
    }
    if (typeof global.supabase === 'undefined' || !global.supabase.createClient) {
      console.warn('[StarkenFlow] SDK Supabase no cargado → modo local-only.');
      return null;
    }
    try {
      client = global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true
        }
      });
      isOnline = true;
      console.info('[StarkenFlow] Supabase conectado:', SUPABASE_URL);
      return client;
    } catch (err) {
      console.error('[StarkenFlow] Error inicializando Supabase:', err);
      return null;
    }
  }

  // === AUTH helpers ===
  async function signInWithEmail(email, password) {
    if (!client) return { error: { message: 'Supabase no configurado.' } };
    return client.auth.signInWithPassword({ email, password });
  }

  async function signUpWithEmail(email, password) {
    if (!client) return { error: { message: 'Supabase no configurado.' } };
    return client.auth.signUp({ email, password });
  }

  async function signOut() {
    if (!client) return;
    return client.auth.signOut();
  }

  async function getUser() {
    if (!client) return null;
    const { data } = await client.auth.getUser();
    return data?.user || null;
  }

  function onAuthStateChange(callback) {
    if (!client) return { data: { subscription: { unsubscribe: () => {} } } };
    return client.auth.onAuthStateChange(callback);
  }

  // === DATA helpers (CRUD genérico) ===
  async function fetchAll(table, filters) {
    if (!client) return { data: null, error: { message: 'offline' } };
    let q = client.from(table).select('*');
    if (filters) {
      for (const [col, val] of Object.entries(filters)) {
        q = q.eq(col, val);
      }
    }
    return q;
  }

  async function upsertRow(table, row) {
    if (!client) return { data: null, error: { message: 'offline' } };
    return client.from(table).upsert(row, { onConflict: 'id' });
  }

  async function upsertRows(table, rows) {
    if (!client) return { data: null, error: { message: 'offline' } };
    return client.from(table).upsert(rows, { onConflict: 'id' });
  }

  async function deleteRow(table, id) {
    if (!client) return { data: null, error: { message: 'offline' } };
    return client.from(table).delete().eq('id', id);
  }

  // === SYNC: push full state to Supabase ===
  async function pushState(state) {
    if (!client) return false;
    const user = await getUser();
    if (!user) return false;
    const uid = user.id;

    try {
      // Boards (con columns como JSONB)
      const boardRows = state.boards.map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        subtitle: b.subtitle || '',
        sle_days: b.sleDays,
        sle_pctile: b.slePercentile || 85,
        icon: b.icon || 'layers',
        columns: JSON.stringify(b.columns),
        owner_id: uid
      }));
      await upsertRows('boards', boardRows);

      // Cards
      const cardRows = state.cards.map((c) => ({
        id: c.id,
        board_id: c.boardId,
        column_id: c.columnId,
        rank: c.rank,
        title: c.title,
        description: c.description || '',
        of_number: c.ofNumber || '',
        zone: c.zone || 'RM / Central',
        service: c.service || 'Normal',
        priority: c.priority || 'media',
        assignee_id: c.assigneeId || null,
        delegated_agent: c.delegatedAgent || null,
        agent_status: c.agentStatus || null,
        tags: c.tags || [],
        blocked: Boolean(c.blocked),
        blocked_reason: c.blockedReason || '',
        created_at: c.createdAt,
        started_at: c.startedAt || null,
        completed_at: c.completedAt || null,
        entered_col_at: c.enteredColumnAt,
        checklist: JSON.stringify(c.checklist || []),
        owner_id: uid
      }));
      await upsertRows('cards', cardRows);

      // Automation Rules
      const ruleRows = state.automationRules.map((r) => ({
        id: r.id,
        board_id: state.activeBoardId,
        name: r.name,
        enabled: r.enabled,
        trigger_event: r.trigger,
        condition_field: r.conditionField || 'any',
        condition_value: r.conditionValue || 'any',
        action_type: r.actionType,
        action_value: r.actionValue || '',
        executions: r.executions || 0,
        owner_id: uid
      }));
      await upsertRows('automation_rules', ruleRows);

      // Historical completions
      const histRows = state.historicalCompletions.map((h) => ({
        id: h.id,
        board_id: h.boardId,
        title: h.title,
        cycle_time_days: h.cycleTimeDays,
        completed_at: h.completedAt,
        zone: h.zone || '',
        service: h.service || '',
        owner_id: uid
      }));
      if (histRows.length) await upsertRows('historical_completions', histRows);

      console.info('[StarkenFlow] Estado sincronizado a Supabase');
      return true;
    } catch (err) {
      console.error('[StarkenFlow] Error en pushState:', err);
      return false;
    }
  }

  // === SYNC: pull state from Supabase ===
  async function pullState() {
    if (!client) return null;
    const user = await getUser();
    if (!user) return null;

    try {
      const [boardsRes, cardsRes, rulesRes, histRes] = await Promise.all([
        fetchAll('boards'),
        fetchAll('cards'),
        fetchAll('automation_rules'),
        fetchAll('historical_completions')
      ]);

      if (boardsRes.error || !boardsRes.data?.length) return null;

      const boards = boardsRes.data.map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        subtitle: b.subtitle,
        sleDays: b.sle_days,
        slePercentile: b.sle_pctile,
        icon: b.icon,
        columns: typeof b.columns === 'string' ? JSON.parse(b.columns) : b.columns
      }));

      const cards = (cardsRes.data || []).map((c) => ({
        id: c.id,
        boardId: c.board_id,
        columnId: c.column_id,
        rank: c.rank,
        title: c.title,
        description: c.description,
        ofNumber: c.of_number,
        zone: c.zone,
        service: c.service,
        priority: c.priority,
        assigneeId: c.assignee_id,
        delegatedAgent: c.delegated_agent,
        agentStatus: c.agent_status,
        tags: c.tags || [],
        blocked: c.blocked,
        blockedReason: c.blocked_reason,
        createdAt: c.created_at,
        startedAt: c.started_at,
        completedAt: c.completed_at,
        enteredColumnAt: c.entered_col_at,
        checklist: typeof c.checklist === 'string' ? JSON.parse(c.checklist) : (c.checklist || [])
      }));

      const automationRules = (rulesRes.data || []).map((r) => ({
        id: r.id,
        name: r.name,
        enabled: r.enabled,
        trigger: r.trigger_event,
        conditionField: r.condition_field,
        conditionValue: r.condition_value,
        actionType: r.action_type,
        actionValue: r.action_value,
        executions: r.executions
      }));

      const historicalCompletions = (histRes.data || []).map((h) => ({
        id: h.id,
        boardId: h.board_id,
        title: h.title,
        cycleTimeDays: h.cycle_time_days,
        completedAt: h.completed_at,
        zone: h.zone,
        service: h.service
      }));

      return {
        version: 1,
        boards,
        cards,
        automationRules,
        historicalCompletions,
        activeBoardId: boards[0]?.id || 'b_ops'
      };
    } catch (err) {
      console.error('[StarkenFlow] Error en pullState:', err);
      return null;
    }
  }

  // Public API
  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.SupabaseClient = {
    init,
    get client() { return client; },
    get isOnline() { return isOnline; },
    signInWithEmail,
    signUpWithEmail,
    signOut,
    getUser,
    onAuthStateChange,
    fetchAll,
    upsertRow,
    upsertRows,
    deleteRow,
    pushState,
    pullState
  };
})(window);
