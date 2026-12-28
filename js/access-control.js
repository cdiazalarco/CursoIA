/**
 * Starken Flow — Control de Acceso Multi-usuario
 * Gestiona roles (admin/editor/viewer), invitaciones y permisos por tablero.
 */
(function (global) {
  'use strict';

  const SB = () => global.StarkenFlow.SupabaseClient;

  const ROLES = {
    admin:  { label: 'Administrador', level: 3, color: '#D32F2F' },
    editor: { label: 'Editor',        level: 2, color: '#1976D2' },
    viewer: { label: 'Visualizador',  level: 1, color: '#757575' }
  };

  const PERMISSIONS = {
    admin:  ['view', 'edit_cards', 'move_cards', 'delete_cards', 'manage_board', 'manage_members', 'manage_rules', 'export'],
    editor: ['view', 'edit_cards', 'move_cards', 'delete_cards', 'manage_rules', 'export'],
    viewer: ['view', 'export']
  };

  let _currentRole = null;
  let _members = [];

  async function getUserRole(boardId) {
    if (!SB().isOnline) return 'admin'; // modo local = permisos completos
    const user = await SB().getUser();
    if (!user) return null;

    const { data } = await SB().client
      .rpc('get_user_role', { p_board_id: boardId });

    _currentRole = data || null;
    return _currentRole;
  }

  function can(permission) {
    if (!SB().isOnline) return true;
    if (!_currentRole) return false;
    return (PERMISSIONS[_currentRole] || []).includes(permission);
  }

  function getCurrentRole() {
    if (!SB().isOnline) return 'admin';
    return _currentRole;
  }

  function getRoleInfo(role) {
    return ROLES[role] || ROLES.viewer;
  }

  async function getMembers(boardId) {
    if (!SB().isOnline) return [];
    const { data, error } = await SB().client
      .from('workspace_members')
      .select('*')
      .eq('board_id', boardId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('[AccessControl] Error fetching members:', error);
      return [];
    }
    _members = data || [];
    return _members;
  }

  async function inviteMember(boardId, email, role, displayName) {
    if (!can('manage_members')) return { error: 'Sin permisos para invitar' };

    const user = await SB().getUser();
    if (!user) return { error: 'No autenticado' };

    // Buscar si el email ya tiene cuenta en Supabase
    // (no podemos consultar auth.users directamente, así que creamos la membresía con email)
    const memberId = 'wm_' + Date.now().toString(36);

    const { data, error } = await SB().client
      .from('workspace_members')
      .insert({
        id: memberId,
        board_id: boardId,
        user_id: user.id, // temporal, se actualiza cuando el invitado acepta
        email: email.toLowerCase().trim(),
        display_name: displayName || email.split('@')[0],
        role: role || 'viewer',
        invited_by: user.id,
        accepted: false
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') return { error: 'Este usuario ya es miembro del tablero' };
      return { error: error.message };
    }

    // Log de invitación
    await SB().client.from('invitation_log').insert({
      id: 'inv_' + Date.now().toString(36),
      board_id: boardId,
      email: email.toLowerCase().trim(),
      role: role,
      invited_by: user.id,
      status: 'pending'
    });

    return { data };
  }

  async function updateMemberRole(memberId, newRole) {
    if (!can('manage_members')) return { error: 'Sin permisos' };
    if (!ROLES[newRole]) return { error: 'Rol inválido' };

    const { data, error } = await SB().client
      .from('workspace_members')
      .update({ role: newRole, updated_at: new Date().toISOString() })
      .eq('id', memberId)
      .select()
      .single();

    return error ? { error: error.message } : { data };
  }

  async function removeMember(memberId) {
    if (!can('manage_members')) return { error: 'Sin permisos' };

    const { error } = await SB().client
      .from('workspace_members')
      .delete()
      .eq('id', memberId);

    return error ? { error: error.message } : { success: true };
  }

  async function acceptInvitation(boardId) {
    const user = await SB().getUser();
    if (!user) return { error: 'No autenticado' };

    const { data, error } = await SB().client
      .from('workspace_members')
      .update({
        user_id: user.id,
        accepted: true,
        updated_at: new Date().toISOString()
      })
      .eq('board_id', boardId)
      .eq('email', user.email)
      .select()
      .single();

    if (error) return { error: error.message };

    // Actualizar log
    await SB().client.from('invitation_log')
      .update({ status: 'accepted' })
      .eq('board_id', boardId)
      .eq('email', user.email)
      .eq('status', 'pending');

    return { data };
  }

  async function getMyInvitations() {
    if (!SB().isOnline) return [];
    const user = await SB().getUser();
    if (!user) return [];

    const { data } = await SB().client
      .from('workspace_members')
      .select('*, boards(name, code, icon)')
      .eq('email', user.email)
      .eq('accepted', false);

    return data || [];
  }

  async function getSharedBoards() {
    if (!SB().isOnline) return [];
    const user = await SB().getUser();
    if (!user) return [];

    const { data } = await SB().client
      .from('workspace_members')
      .select('board_id, role, boards(id, name, code, subtitle, icon, sle_days, sle_pctile, columns)')
      .eq('user_id', user.id)
      .eq('accepted', true);

    return (data || []).map(m => ({
      ...m.boards,
      columns: typeof m.boards.columns === 'string' ? JSON.parse(m.boards.columns) : m.boards.columns,
      _role: m.role,
      _shared: true
    }));
  }

  function applyPermissions() {
    const role = getCurrentRole();
    document.body.dataset.role = role || 'viewer';

    // Deshabilitar elementos según permisos
    const editElements = document.querySelectorAll('[data-requires="edit"]');
    const adminElements = document.querySelectorAll('[data-requires="admin"]');

    const canEdit = can('edit_cards');
    const canAdmin = can('manage_members');

    editElements.forEach(el => {
      el.disabled = !canEdit;
      el.style.opacity = canEdit ? '' : '0.5';
      el.style.pointerEvents = canEdit ? '' : 'none';
      if (!canEdit) el.title = 'Solo lectura — no tienes permisos de edición';
    });

    adminElements.forEach(el => {
      el.style.display = canAdmin ? '' : 'none';
    });
  }

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.AccessControl = {
    ROLES,
    PERMISSIONS,
    getUserRole,
    can,
    getCurrentRole,
    getRoleInfo,
    getMembers,
    inviteMember,
    updateMemberRole,
    removeMember,
    acceptInvitation,
    getMyInvitations,
    getSharedBoards,
    applyPermissions
  };
})(window);
