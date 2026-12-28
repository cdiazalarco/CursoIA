/**
 * Starken Flow — Drag & Drop fluido (HTML5 + Pointer visual polish)
 * Con indicador exacto de inserción, auto-scroll horizontal y respeto
 * a límites WIP estrictos. Siempre complementado con alternativa de
 * teclado/clic único (WCAG 2.2 SC 2.5.7).
 */
(function (global) {
  'use strict';

  function setupBoardDnD(container, onMove) {
    let draggedCardId = null;
    let draggedEl = null;
    let indicator = document.createElement('div');
    indicator.className = 'drop-indicator';
    let currentTargetColId = null;
    let currentTargetIndex = null;

    function clearVisuals() {
      if (indicator.parentNode) indicator.parentNode.removeChild(indicator);
      container.querySelectorAll('.col-drop-active').forEach((el) => el.classList.remove('col-drop-active'));
      if (draggedEl) draggedEl.classList.remove('is-dragging');
      draggedCardId = null;
      draggedEl = null;
      currentTargetColId = null;
      currentTargetIndex = null;
    }

    container.addEventListener('dragstart', (e) => {
      const cardEl = e.target.closest('[data-card-id][draggable="true"]');
      if (!cardEl) return;
      if (e.target.closest('button, input, textarea, select, a')) {
        e.preventDefault();
        return;
      }
      draggedCardId = cardEl.dataset.cardId;
      draggedEl = cardEl;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', draggedCardId);
      requestAnimationFrame(() => {
        if (draggedEl) draggedEl.classList.add('is-dragging');
      });
    });

    container.addEventListener('dragend', () => {
      clearVisuals();
    });

    container.addEventListener('dragover', (e) => {
      if (!draggedCardId) return;
      const listEl = e.target.closest('.column-cards');
      if (!listEl) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';

      container.querySelectorAll('.col-drop-active').forEach((el) => {
        if (el !== listEl) el.classList.remove('col-drop-active');
      });
      listEl.classList.add('col-drop-active');

      // Auto-scroll horizontal si se acerca al borde del canvas
      const boardScroll = container.closest('.board-scroll');
      if (boardScroll) {
        const rect = boardScroll.getBoundingClientRect();
        if (e.clientX > rect.right - 72) boardScroll.scrollLeft += 14;
        if (e.clientX < rect.left + 72) boardScroll.scrollLeft -= 14;
      }

      const cards = Array.from(listEl.querySelectorAll('.kanban-card')).filter(
        (el) => el.dataset.cardId !== draggedCardId
      );

      let insertBeforeEl = null;
      let idx = cards.length;
      for (let i = 0; i < cards.length; i++) {
        const r = cards[i].getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) {
          insertBeforeEl = cards[i];
          idx = i;
          break;
        }
      }

      currentTargetColId = listEl.dataset.columnId;
      currentTargetIndex = idx;

      if (insertBeforeEl) {
        listEl.insertBefore(indicator, insertBeforeEl);
      } else {
        listEl.appendChild(indicator);
      }
    });

    container.addEventListener('drop', (e) => {
      if (!draggedCardId) return;
      const listEl = e.target.closest('.column-cards');
      if (!listEl) {
        clearVisuals();
        return;
      }
      e.preventDefault();
      const cardId = draggedCardId;
      const colId = currentTargetColId || listEl.dataset.columnId;
      const idx = currentTargetIndex !== null ? currentTargetIndex : undefined;
      clearVisuals();
      onMove(cardId, colId, idx);
    });
  }

  global.StarkenFlow = global.StarkenFlow || {};
  global.StarkenFlow.DnD = { setupBoardDnD };
})(window);
