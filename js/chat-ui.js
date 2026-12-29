/**
 * Starken Flow — Chat IA (NVIDIA Nemotron)
 */
(function () {
  'use strict';

  const ENDPOINT = '/api/chat';
  let history = [];
  let panel = null;
  let messagesEl = null;
  let inputEl = null;
  let sendBtn = null;
  let isOpen = false;

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function formatMessage(text) {
    return text
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/`(.*?)`/g, '<code>$1</code>')
      .replace(/\n/g, '<br>');
  }

  function sanitize(s) {
    return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E\n]/g, '');
  }

  function getBoardContext() {
    const Store = window.StarkenFlow?.Store;
    if (!Store) return '';
    const board = Store.getActiveBoard();
    if (!board) return '';
    const state = Store.getState();
    const cards = state.cards.filter(c => c.boardId === board.id);
    const members = state.teamMembers || [];
    const getMember = id => { const m = members.find(x => x.id === id); return m ? m.initials || m.name : ''; };
    const detail = board.columns.map(col => {
      const colCards = cards.filter(c => c.columnId === col.id);
      if (!colCards.length) return `${col.name}: vacia`;
      const list = colCards.map(c => {
        const assignee = getMember(c.assigneeId);
        const prio = c.priority || '';
        const blocked = c.blocked ? ' [BLOQUEADA]' : '';
        return `  - ${c.code} "${sanitize(c.title)}" (${prio}${assignee ? ', asignado a ' + assignee : ''}${blocked})`;
      }).join('\n');
      return `${col.name} (${colCards.length}):\n${list}`;
    }).join('\n');
    return `\n[Tablero activo: "${sanitize(board.name)}"]\n${detail}`;
  }

  function createPanel() {
    panel = document.createElement('div');
    panel.className = 'chat-panel';
    panel.innerHTML = `
      <div class="chat-header">
        <div class="chat-header-left">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          <span>Asistente IA</span>
        </div>
        <button type="button" class="chat-close" title="Cerrar chat">&times;</button>
      </div>
      <div class="chat-messages" role="log" aria-live="polite"></div>
      <form class="chat-input-row" autocomplete="off">
        <input type="text" class="chat-input" placeholder="Escribe tu mensaje…" maxlength="2000" />
        <button type="submit" class="chat-send" title="Enviar" disabled>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
        </button>
      </form>`;
    document.body.appendChild(panel);

    messagesEl = panel.querySelector('.chat-messages');
    inputEl = panel.querySelector('.chat-input');
    sendBtn = panel.querySelector('.chat-send');

    panel.querySelector('.chat-close').addEventListener('click', toggleChat);
    inputEl.addEventListener('input', () => {
      sendBtn.disabled = !inputEl.value.trim();
    });
    panel.querySelector('.chat-input-row').addEventListener('submit', (e) => {
      e.preventDefault();
      sendMessage();
    });

    addBotMessage('¡Hola! Soy el asistente IA de Starken Flow. Puedo ayudarte a gestionar tu tablero Kanban, priorizar tareas y resolver dudas operativas. ¿En qué te puedo ayudar?');
  }

  function addBotMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-msg chat-msg-bot';
    div.innerHTML = `<div class="chat-bubble chat-bubble-bot">${formatMessage(text)}</div>`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addUserMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-msg chat-msg-user';
    div.innerHTML = `<div class="chat-bubble chat-bubble-user">${esc(text)}</div>`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addLoading() {
    const div = document.createElement('div');
    div.className = 'chat-msg chat-msg-bot chat-loading';
    div.innerHTML = '<div class="chat-bubble chat-bubble-bot"><span class="chat-dots"><span>.</span><span>.</span><span>.</span></span></div>';
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return div;
  }

  async function sendMessage() {
    const text = inputEl.value.trim();
    if (!text) return;

    inputEl.value = '';
    sendBtn.disabled = true;
    addUserMessage(text);

    const context = getBoardContext();
    const userMsg = { role: 'user', content: text + context };
    history.push(userMsg);

    const loader = addLoading();

    try {
      const ac = new AbortController();
      const tid = setTimeout(() => ac.abort(), 15000);
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.slice(-10) }),
        signal: ac.signal
      });
      clearTimeout(tid);

      loader.remove();

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        addBotMessage(`Error: ${err.error || 'No se pudo conectar con el asistente.'}`);
        return;
      }

      const data = await res.json();
      const reply = data.choices?.[0]?.message?.content || 'Sin respuesta.';
      history.push({ role: 'assistant', content: reply });
      addBotMessage(reply);
    } catch (e) {
      loader.remove();
      addBotMessage(e.name === 'AbortError' ? 'La respuesta tardó demasiado. Intenta de nuevo.' : 'Error de conexión. Verifica tu red e intenta de nuevo.');
    }
  }

  function toggleChat() {
    if (!panel) createPanel();
    isOpen = !isOpen;
    panel.classList.toggle('chat-open', isOpen);
    if (isOpen) {
      inputEl.focus();
    }
  }

  window.StarkenFlow = window.StarkenFlow || {};
  window.StarkenFlow.ChatUI = { toggle: toggleChat };
})();
