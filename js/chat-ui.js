/**
 * Starken Flow — Chat IA with Voice (NVIDIA Nemotron + STT/TTS)
 */
(function () {
  'use strict';

  const ENDPOINT = '/api/chat';
  let history = [];
  let panel = null;
  let messagesEl = null;
  let inputEl = null;
  let sendBtn = null;
  let micBtn = null;
  let voiceToggle = null;
  let isOpen = false;
  let voiceMode = false;
  let isListening = false;
  let autoSendTimeout = null;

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
    const members = state.users || [];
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
        <div class="chat-header-right">
          <button type="button" class="voice-toggle" title="Activar lectura automatica de respuestas">
            <svg class="voice-off-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
            <svg class="voice-on-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" style="display:none"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
            <span class="voice-toggle-label">Auto-voz</span>
          </button>
          <button type="button" class="voice-options-btn" title="Opciones de voz">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </button>
          <button type="button" class="chat-close" title="Cerrar chat">&times;</button>
        </div>
      </div>
      <div class="voice-options-panel" style="display:none">
        <div class="voice-opt-row">
          <label>Velocidad de lectura</label>
          <input type="range" class="voice-speed" min="0.5" max="1.5" step="0.1" value="0.95" />
          <span class="voice-speed-val">0.95x</span>
        </div>
        <div class="voice-opt-row">
          <label>Leer respuestas automaticamente</label>
          <label class="switch"><input type="checkbox" class="voice-auto-read" /><span class="slider"></span></label>
        </div>
      </div>
      </div>
      <div class="chat-messages" role="log" aria-live="polite"></div>
      <form class="chat-input-row" autocomplete="off">
        <input type="text" class="chat-input" placeholder="Escribe o habla tu mensaje..." maxlength="2000" />
        <button type="button" class="chat-mic" title="Hablar">
          <svg class="mic-idle" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
          <div class="mic-pulse" style="display:none"><span></span><span></span><span></span></div>
          <svg class="mic-processing" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" style="display:none"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
        </button>
        <button type="submit" class="chat-send" title="Enviar" disabled>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
        </button>
      </form>`;
    document.body.appendChild(panel);

    messagesEl = panel.querySelector('.chat-messages');
    inputEl = panel.querySelector('.chat-input');
    sendBtn = panel.querySelector('.chat-send');
    micBtn = panel.querySelector('.chat-mic');
    voiceToggle = panel.querySelector('.voice-toggle');

    panel.querySelector('.chat-close').addEventListener('click', toggleChat);
    inputEl.addEventListener('input', () => { sendBtn.disabled = !inputEl.value.trim(); });
    panel.querySelector('.chat-input-row').addEventListener('submit', (e) => { e.preventDefault(); sendMessage(); });

    voiceToggle.addEventListener('click', () => {
      voiceMode = !voiceMode;
      const Voice = window.StarkenFlow?.Voice;
      if (Voice) Voice.enabled = voiceMode;
      voiceToggle.querySelector('.voice-off-icon').style.display = voiceMode ? 'none' : '';
      voiceToggle.querySelector('.voice-on-icon').style.display = voiceMode ? '' : 'none';
      voiceToggle.classList.toggle('active', voiceMode);
      voiceToggle.title = voiceMode ? 'Desactivar lectura automatica' : 'Activar lectura automatica';
      const autoCheck = panel.querySelector('.voice-auto-read');
      if (autoCheck) autoCheck.checked = voiceMode;
    });

    // Voice options panel
    const optBtn = panel.querySelector('.voice-options-btn');
    const optPanel = panel.querySelector('.voice-options-panel');
    optBtn.addEventListener('click', () => {
      const show = optPanel.style.display === 'none';
      optPanel.style.display = show ? '' : 'none';
      optBtn.classList.toggle('active', show);
    });

    const speedSlider = panel.querySelector('.voice-speed');
    const speedVal = panel.querySelector('.voice-speed-val');
    speedSlider.addEventListener('input', () => {
      const v = parseFloat(speedSlider.value);
      speedVal.textContent = v.toFixed(2) + 'x';
      const Voice = window.StarkenFlow?.Voice;
      if (Voice) Voice.rate = v;
    });

    const autoReadCheck = panel.querySelector('.voice-auto-read');
    autoReadCheck.addEventListener('change', () => {
      voiceMode = autoReadCheck.checked;
      const Voice = window.StarkenFlow?.Voice;
      if (Voice) Voice.enabled = voiceMode;
      voiceToggle.querySelector('.voice-off-icon').style.display = voiceMode ? 'none' : '';
      voiceToggle.querySelector('.voice-on-icon').style.display = voiceMode ? '' : 'none';
      voiceToggle.classList.toggle('active', voiceMode);
    });

    micBtn.addEventListener('click', toggleMic);

    addBotMessage('Hola! Soy el asistente IA de Starken Flow. Puedo ayudarte a gestionar tu tablero Kanban. Usa el microfono para hablar o escribe tu mensaje.');
  }

  function toggleMic() {
    const Voice = window.StarkenFlow?.Voice;
    if (!Voice || !Voice.sttAvailable) {
      addSystemMessage('Tu navegador no soporta reconocimiento de voz. Usa Chrome o Edge.');
      return;
    }
    if (isListening) {
      Voice.stopListening();
      setMicState('idle');
      isListening = false;
      return;
    }
    Voice.stopSpeaking();
    isListening = true;
    Voice.startListening(
      (text, isFinal) => {
        inputEl.value = text;
        sendBtn.disabled = !text.trim();
        if (autoSendTimeout) clearTimeout(autoSendTimeout);
        if (isFinal && text.trim()) {
          autoSendTimeout = setTimeout(() => { sendMessage(); setMicState('idle'); isListening = false; }, 1200);
        }
      },
      (state) => { setMicState(state); if (state === 'idle') isListening = false; }
    );
  }

  function setMicState(state) {
    if (!micBtn) return;
    micBtn.querySelector('.mic-idle').style.display = state === 'idle' ? '' : 'none';
    micBtn.querySelector('.mic-pulse').style.display = state === 'listening' ? '' : 'none';
    micBtn.querySelector('.mic-processing').style.display = state === 'processing' ? '' : 'none';
    micBtn.classList.toggle('listening', state === 'listening');
    micBtn.classList.toggle('processing', state === 'processing');
  }

  function addSystemMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-msg chat-msg-system';
    div.innerHTML = `<div class="chat-bubble chat-bubble-system">${esc(text)}</div>`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addBotMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-msg chat-msg-bot';
    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble chat-bubble-bot';
    bubble.innerHTML = formatMessage(text);

    const actionsRow = document.createElement('div');
    actionsRow.className = 'bubble-actions';

    const listenBtn = document.createElement('button');
    listenBtn.type = 'button';
    listenBtn.className = 'bubble-listen-btn';
    listenBtn.title = 'Leer en voz alta';
    listenBtn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg><span>Leer en voz alta</span>';
    let playing = false;
    listenBtn.addEventListener('click', () => {
      const Voice = window.StarkenFlow?.Voice;
      if (!Voice) return;
      if (playing) {
        Voice.stopSpeaking();
        listenBtn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg><span>Leer en voz alta</span>';
        listenBtn.classList.remove('playing');
        playing = false;
      } else {
        Voice.speak(text,
          () => {
            listenBtn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg><span>Detener</span>';
            listenBtn.classList.add('playing');
            playing = true;
          },
          () => {
            listenBtn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg><span>Leer en voz alta</span>';
            listenBtn.classList.remove('playing');
            playing = false;
          }
        );
      }
    });
    actionsRow.appendChild(listenBtn);
    bubble.appendChild(actionsRow);
    div.appendChild(bubble);
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    if (voiceMode && window.StarkenFlow?.Voice) window.StarkenFlow.Voice.speak(text);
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
    if (autoSendTimeout) { clearTimeout(autoSendTimeout); autoSendTimeout = null; }

    inputEl.value = '';
    sendBtn.disabled = true;
    addUserMessage(text);

    const context = getBoardContext();
    const voiceFlag = voiceMode ? '\n[MODO VOZ ACTIVO: responde conversacionalmente, oraciones cortas, sin markdown complejo]' : '';
    const userMsg = { role: 'user', content: text + context + voiceFlag };
    history.push(userMsg);

    const loader = addLoading();

    try {
      const ac = new AbortController();
      const tid = setTimeout(() => ac.abort(), 25000);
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
      addBotMessage(e.name === 'AbortError' ? 'La respuesta tardo demasiado. Intenta de nuevo.' : 'Error de conexion. Verifica tu red e intenta de nuevo.');
    }
  }

  function toggleChat() {
    if (!panel) createPanel();
    isOpen = !isOpen;
    panel.classList.toggle('chat-open', isOpen);
    if (isOpen) inputEl.focus();
  }

  window.StarkenFlow = window.StarkenFlow || {};
  window.StarkenFlow.ChatUI = { toggle: toggleChat };
})();
