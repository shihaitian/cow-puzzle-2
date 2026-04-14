import { DOUBLE_CLICK_MS } from './constants.js';
import { state, toggleMark, dragMark, selectCow } from './game.js';
import { updateCell, renderHearts } from './board.js';

let isDragging = false;
let dragDidMove = false;
let dragMarkedCells = [];
let dragAction = 'mark';
let pendingClickRC = null;
let pendingClickTimer = null;
let startCell = null;
let attached = false;

// Callback for game-over events (set by ui.js)
let onGameOver = null;
export function setGameOverCallback(fn) { onGameOver = fn; }

export function setupBoardInteraction() {
  if (attached) return;
  attached = true;
  const board = document.getElementById('board');

  board.addEventListener('pointerdown', (e) => {
    if (state.gameState !== 'playing') return;
    const cell = e.target.closest('.cell');
    if (!cell) return;
    e.preventDefault();
    isDragging = true;
    dragDidMove = false;
    dragMarkedCells = [];
    startCell = cell;
    const sr = +cell.dataset.row, sc = +cell.dataset.col;
    dragAction = (state.cellStates[sr][sc] === 'marked') ? 'unmark' : 'mark';
    board.setPointerCapture(e.pointerId);
  });

  board.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const cell = el?.closest?.('.cell');
    if (!cell) return;
    if (cell !== startCell) {
      if (!dragDidMove) {
        dragDidMove = true;
        if (pendingClickTimer) { clearTimeout(pendingClickTimer); pendingClickTimer = null; pendingClickRC = null; }
        applyDragMark(startCell);
      }
      applyDragMark(cell);
    }
  });

  board.addEventListener('pointerup', (e) => {
    if (!isDragging) { isDragging = false; return; }
    isDragging = false;

    if (!dragDidMove && startCell) {
      const r = +startCell.dataset.row, c = +startCell.dataset.col;
      const cellKey = r + ',' + c;

      if (pendingClickTimer && pendingClickRC === cellKey) {
        clearTimeout(pendingClickTimer);
        pendingClickTimer = null;
        pendingClickRC = null;
        doSelectCow(r, c);
      } else {
        if (pendingClickTimer) { clearTimeout(pendingClickTimer); pendingClickTimer = null; }
        pendingClickRC = cellKey;
        const savedR = r, savedC = c;
        pendingClickTimer = setTimeout(() => {
          pendingClickTimer = null;
          pendingClickRC = null;
          const result = toggleMark(savedR, savedC);
          if (result !== null) updateCell(savedR, savedC);
        }, DOUBLE_CLICK_MS);
      }
    }

    dragMarkedCells = [];
    startCell = null;
  });

  board.addEventListener('pointercancel', () => {
    isDragging = false;
    dragMarkedCells = [];
    startCell = null;
  });

  board.addEventListener('contextmenu', (e) => e.preventDefault());
  board.addEventListener('touchstart', (e) => { if (e.target.closest('.cell')) e.preventDefault(); }, { passive: false });
}

function applyDragMark(cell) {
  const key = cell.dataset.row + ',' + cell.dataset.col;
  if (dragMarkedCells.includes(key)) return;
  dragMarkedCells.push(key);
  const r = +cell.dataset.row, c = +cell.dataset.col;
  if (dragMark(r, c, dragAction)) updateCell(r, c);
}

function doSelectCow(r, c) {
  const { result, gameOver } = selectCow(r, c);
  if (result === 'ignore') return;
  updateCell(r, c);
  if (result === 'found') {
    document.getElementById('remaining-cows').textContent = state.remainingCows;
    if (state.currentModeType === 'survival') {
      state.survivalTime += 5;
    }
  }
  if (result === 'error') {
    renderHearts();
  }
  if (gameOver && onGameOver) {
    onGameOver(result === 'found');
  }
}
