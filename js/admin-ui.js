/**
 * Starken Flow — Panel de Administración de Usuarios
 * Modal para gestionar miembros, roles e invitaciones por tablero.
 */
(function (global) {
  'use strict';

  const AC = () => global.StarkenFlow.AccessControl;
  const SB = () => global.StarkenFlow.SupabaseClient;
  const Store = () => global.StarkenFlow.Store;

  function roleTag(role) {
    const info = AC().getRoleInfo(role);
    return `<span class="role-tag" style="background:${info.color}15;color:${info.color};border:1px solid ${info.color}30">${info.label}</span>`;
  }

  function roleBadge(role) {
    const info = AC().getRoleInfo(role);
    return `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${info.color};margin-right:6px"></span>`;
  }

  async function renderMembersPanel(boardId) {
    const members = await AC().getMembers(boardId);
    const user = await SB().getUser();
    const myRole = AC().getCurrentRole();
    const isAdmin = myRole === 'admin';
    const board = Store().getState().boards.find(b => b.id === boardId);
    const boardName = board ? board.name : boardId;

    let html = `
      <div class="modal-head">
        <h2>Equipo — ${esc(boardName)}</h2>
        <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="modal-body" style="max-height:60vh;overflow-y:auto">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
          <div style="font-size:13px;color:var(--ink-3)">
            ${members.length + 1} miembro${members.length ? 's' : ''} · Tu rol: ${roleTag(myRole)}
          </div>
        </div>

        <!-- Owner -->
        <div class="member-row" style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border)">
          <div class="member-avatar" style="width:36px;height:36px;border-radius:50%;background:var(--brand);color:white;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:14px">
            ${user && board ? (board.name || 'O').charAt(0).toUpperCase() : 'O'}
          </div>
          <div style="flex:1;min-width:0">
            <div style="font-weight:600;font-size:14px">${user ? esc(user.email) : 'Owner'}</div>
            <div style="font-size:12px;color:var(--ink-3)">Propietario del tablero</div>
          </div>
          ${roleTag('admin')}
        </div>

        <!-- Members list -->
        ${members.map(m => `
          <div class="member-row" style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border)" data-member-id="${m.id}">
            <div class="member-avatar" style="width:36px;height:36px;border-radius:50%;background:${AC().getRoleInfo(m.role).color}20;color:${AC().getRoleInfo(m.role).color};display:flex;align-items:center;justify-content:center;font-weight:600;font-size:14px">
              ${(m.display_name || m.email).charAt(0).toUpperCase()}
            </div>
            <div style="flex:1;min-width:0">
              <div style="font-weight:600;font-size:14px">${esc(m.display_name || m.email.split('@')[0])}</div>
              <div style="font-size:12px;color:var(--ink-3)">${esc(m.email)}${m.accepted ? '' : ' · <em>Pendiente</em>'}</div>
            </div>
            ${isAdmin ? `
              <select class="input" style="width:auto;padding:4px 8px;font-size:12px" data-action="change-role" data-member-id="${m.id}">
                <option value="admin" ${m.role === 'admin' ? 'selected' : ''}>Admin</option>
                <option value="editor" ${m.role === 'editor' ? 'selected' : ''}>Editor</option>
                <option value="viewer" ${m.role === 'viewer' ? 'selected' : ''}>Viewer</option>
              </select>
              <button type="button" class="icon-btn" style="color:var(--danger)" data-action="remove-member" data-member-id="${m.id}" title="Eliminar miembro">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
              </button>
            ` : roleTag(m.role)}
          </div>
        `).join('')}

        ${members.length === 0 ? `
          <div style="text-align:center;padding:24px;color:var(--ink-3);font-size:13px">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin:0 auto 8px;display:block;opacity:0.4"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4-4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>
            Aún no has invitado a nadie.<br>Usa el formulario para agregar miembros.
          </div>
        ` : ''}

        <!-- Invite form (solo admins) -->
        ${isAdmin ? `
          <div style="margin-top:20px;padding-top:16px;border-top:2px solid var(--border)">
            <h3 style="font-size:14px;font-weight:700;margin:0 0 12px">Invitar miembro</h3>
            <form id="inviteForm" style="display:flex;gap:8px;flex-wrap:wrap">
              <input type="email" class="input" id="inviteEmail" placeholder="correo@ejemplo.cl" required style="flex:1;min-width:200px"/>
              <input type="text" class="input" id="inviteName" placeholder="Nombre (opcional)" style="width:140px"/>
              <select class="input" id="inviteRole" style="width:auto">
                <option value="editor">Editor</option>
                <option value="viewer">Visualizador</option>
                <option value="admin">Administrador</option>
              </select>
              <button type="submit" class="btn btn-primary" style="white-space:nowrap">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px"><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4-4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
                Invitar
              </button>
            </form>
            <div id="inviteStatus" style="font-size:12px;min-height:20px;margin-top:6px"></div>
          </div>
        ` : `
          <div style="margin-top:16px;padding:12px;background:var(--surface-2);border-radius:8px;font-size:12px;color:var(--ink-3);text-align:center">
            Solo los administradores pueden invitar o gestionar miembros.
          </div>
        `}

        <!-- Permissions reference -->
        <details style="margin-top:16px">
          <summary style="font-size:12px;color:var(--ink-3);cursor:pointer">¿Qué puede hacer cada rol?</summary>
          <div style="font-size:12px;padding:8px 0;line-height:1.8">
            <div>${roleBadge('admin')}<strong>Admin</strong> — Todo: editar, mover, eliminar tarjetas, gestionar miembros, configurar tablero y reglas</div>
            <div>${roleBadge('editor')}<strong>Editor</strong> — Editar, mover y eliminar tarjetas, gestionar reglas de automatización</div>
            <div>${roleBadge('viewer')}<strong>Viewer</strong> — Solo ver tableros y exportar datos</div>
          </div>
        </details>
      </div>
    `;

    return html;
  }

  function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

  function showMembersModal(boardId) {
    const backdrop = document.getElementById('modalBackdrop');
    const content = document.getElementById('modalContent');
    if (!backdrop || !content) return;

    content.innerHTML = '<div class="modal-body" style="text-align:center;padding:32px"><div class="spinner"></div> Cargando equipo…</div>';
    backdrop.classList.add('open');

    renderMembersPanel(boardId).then(html => {
      content.innerHTML = html;
      bindModalEvents(boardId, content);
    });
  }

  function bindModalEvents(boardId, container) {
    // Invite form
    const form = container.querySelector('#inviteForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = container.querySelector('#inviteEmail').value.trim();
        const name = container.querySelector('#inviteName').value.trim();
        const role = container.querySelector('#inviteRole').value;
        const status = container.querySelector('#inviteStatus');

        status.textContent = 'Enviando invitación…';
        status.style.color = 'var(--ink-3)';

        const result = await AC().inviteMember(boardId, email, role, name);
        if (result.error) {
          status.textContent = result.error;
          status.style.color = 'var(--danger)';
        } else {
          status.textContent = `${email} invitado como ${AC().getRoleInfo(role).label}`;
          status.style.color = 'var(--ok)';
          form.reset();
          // Refrescar la lista
          setTimeout(() => showMembersModal(boardId), 800);
        }
      });
    }

    // Change role
    container.querySelectorAll('[data-action="change-role"]').forEach(sel => {
      sel.addEventListener('change', async (e) => {
        const memberId = e.target.dataset.memberId;
        const newRole = e.target.value;
        const result = await AC().updateMemberRole(memberId, newRole);
        if (result.error) {
          alert('Error: ' + result.error);
          showMembersModal(boardId);
        } else {
          showMembersModal(boardId);
        }
      });
    });

    // Remove member
    container.querySelectorAll('[data-action="remove-member"]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const memberId = btn.dataset.memberId;
        if (!confirm('¿Eliminar este miembro del tablero?')) return;
        const result = await AC().removeMember(memberId);
        if (result.error) {
          alert('Error: ' + result.error);
        }
        showMembersModal(boardId);
      });
    });
  }

  async function renderInvitationsBanner() {
    const invitations = await AC().getMyInvitations();
    if (!invitations.length) return '';

    return invitations.map(inv => `
      <div class="invitation-banner" style="background:var(--brand-light);border:1px solid var(--brand);border-radius:8px;padding:10px 14px;margin-bottom:8px;display:flex;align-items:center;gap:10px;font-size:13px">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
        <div style="flex:1">
          Invitación a <strong>${esc(inv.boards?.name || inv.board_id)}</strong> como ${roleTag(inv.role)}
        </div>
        <button class="btn btn-primary btn-sm" data-action="accept-invite" data-board-id="${inv.board_id}">Aceptar</button>
        <button class="btn btn-ghost btn-sm" data-action="decline-invite" data-member-id="${inv.id}">Rechazar</button>
      </div>
    `).join('');
  }

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.AdminUI = {
    showMembersModal,
    renderInvitationsBanner,
    roleTag
  };
})(window);
