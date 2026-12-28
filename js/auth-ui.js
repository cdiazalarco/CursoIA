/**
 * Starken Flow — UI de Autenticación
 * Modal de login/signup con fallback a modo local (sin Supabase).
 */
(function (global) {
  'use strict';

  const SB = () => global.StarkenFlow.SupabaseClient;
  const Store = () => global.StarkenFlow.Store;

  function renderAuthModal(mode) {
    const isLogin = mode !== 'signup';
    return `
      <div class="modal-head">
        <h2>${isLogin ? 'Iniciar sesión' : 'Crear cuenta'} — Starken Flow</h2>
        <button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <form class="modal-body" id="authForm" autocomplete="on">
        <p style="font-size:13px;color:var(--ink-3);margin:0 0 12px">
          ${isLogin
            ? 'Inicia sesión para sincronizar tus tableros en la nube.'
            : 'Crea una cuenta para guardar y compartir tus tableros.'}
        </p>
        <div class="field" style="margin-bottom:10px">
          <label for="authEmail">Correo electrónico</label>
          <input type="email" class="input" id="authEmail" name="email" required autocomplete="email" placeholder="tu@starken.cl"/>
        </div>
        <div class="field" style="margin-bottom:10px">
          <label for="authPassword">Contraseña</label>
          <input type="password" class="input" id="authPassword" name="password" required autocomplete="${isLogin ? 'current-password' : 'new-password'}" minlength="6" placeholder="Mínimo 6 caracteres"/>
        </div>
        <div id="authError" style="color:var(--danger);font-size:12px;min-height:18px"></div>
        <div class="modal-foot" style="flex-direction:column;gap:8px">
          <button type="submit" class="btn btn-primary" style="width:100%">
            ${isLogin ? 'Entrar' : 'Registrarme'}
          </button>
          <button type="button" class="btn btn-ghost" style="width:100%;font-size:12px" data-action="auth-toggle">
            ${isLogin ? '¿Sin cuenta? Regístrate aquí' : '¿Ya tienes cuenta? Inicia sesión'}
          </button>
          <button type="button" class="btn btn-sm btn-ghost" style="width:100%;color:var(--ink-3)" data-action="auth-skip">
            Continuar sin cuenta (modo local)
          </button>
        </div>
      </form>
    `;
  }

  function showAuthModal(mode) {
    const backdrop = document.getElementById('modalBackdrop');
    const content = document.getElementById('modalContent');
    if (!backdrop || !content) return;

    content.innerHTML = renderAuthModal(mode || 'login');
    backdrop.classList.add('open');

    const form = document.getElementById('authForm');
    const errEl = document.getElementById('authError');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.textContent = '';
      const email = document.getElementById('authEmail').value.trim();
      const password = document.getElementById('authPassword').value;

      const fn = mode === 'signup' ? SB().signUpWithEmail : SB().signInWithEmail;
      const { data, error } = await fn(email, password);

      if (error) {
        errEl.textContent = error.message || 'Error de autenticación';
        return;
      }

      backdrop.classList.remove('open');

      if (data?.user) {
        // Intentar sincronizar datos desde la nube
        const cloud = await SB().pullState();
        if (cloud && cloud.boards && cloud.boards.length) {
          // Hay datos en la nube → preguntar
          if (confirm('Se encontraron tableros guardados en la nube. ¿Deseas cargarlos? (Si no, se conservarán los datos locales)')) {
            const current = Store().getState();
            cloud.currentUserId = current.currentUserId;
            cloud.users = current.users;
            cloud.agents = current.agents;
            cloud.events = current.events || [];
            cloud.seqCounter = current.seqCounter || 0;
            cloud.cardCounter = current.cardCounter || 400;
            cloud.theme = current.theme;
            Store().importJSON(JSON.stringify(cloud));
          }
        }
        // Push estado local a la nube
        await SB().pushState(Store().getState());
        updateSyncPill(true);
      }
    });

    content.addEventListener('click', (e) => {
      const act = e.target.closest('[data-action]');
      if (!act) return;
      if (act.dataset.action === 'auth-toggle') {
        showAuthModal(mode === 'signup' ? 'login' : 'signup');
      }
      if (act.dataset.action === 'auth-skip') {
        backdrop.classList.remove('open');
        updateSyncPill(false);
      }
    });
  }

  function updateSyncPill(online) {
    const pill = document.querySelector('.local-first-pill');
    if (!pill) return;
    const dot = pill.querySelector('.status-dot');
    const label = pill.querySelector('span:not(.status-dot)');
    if (online) {
      if (dot) dot.style.background = 'var(--brand)';
      if (label) label.textContent = 'Cloud sync · Supabase';
      pill.title = 'Los cambios se sincronizan con Supabase en la nube';
    } else {
      if (dot) dot.style.background = 'var(--ok)';
      if (label) label.textContent = 'Local-first · O(1) sync';
      pill.title = 'Todos los cambios se guardan al instante en el navegador (0 ms latencia)';
    }
  }

  // Auto-sync: escuchar cambios del Store y sincronizar con debounce
  let syncTimer = null;
  function setupAutoSync() {
    if (!SB().isOnline) return;

    Store().subscribe(async () => {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(async () => {
        const user = await SB().getUser();
        if (user) {
          await SB().pushState(Store().getState());
        }
      }, 2000); // debounce 2 segundos
    });
  }

  // Inicialización
  async function initAuth() {
    SB().init();

    if (!SB().isOnline) {
      // Sin Supabase → modo local silencioso
      return;
    }

    // Escuchar cambios de sesión
    SB().onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        updateSyncPill(true);
        setupAutoSync();
      } else if (event === 'SIGNED_OUT') {
        updateSyncPill(false);
      }
    });

    // ¿Ya hay sesión activa?
    const user = await SB().getUser();
    if (user) {
      updateSyncPill(true);
      setupAutoSync();
    } else {
      // Mostrar modal de login al arrancar (solo si Supabase está configurado)
      showAuthModal('login');
    }
  }

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.AuthUI = {
    initAuth,
    showAuthModal,
    updateSyncPill,
    setupAutoSync
  };
})(window);
