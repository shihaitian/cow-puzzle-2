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
let lastDragRow = -1;
let lastDragCol = -1;
let attached = false;

// Callback for game-over events (set by ui.js)
let onGameOver = null;
export function setGameOverCallback(fn) { onGameOver = fn; }

// Interpolate all grid cells between (r0,c0) and (r1,c1) inclusive
function interpolateCells(r0, c0, r1, c1) {
  const cells = [];
  let dr = r1 - r0, dc = c1 - c0;
  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  if (steps === 0) return [{ r: r0, c: c0 }];
  for (let i = 0; i <= steps; i++) {
    const r = r0 + Math.round(dr * i / steps);
    const c = c0 + Math.round(dc * i / steps);
    cells.push({ r, c });
  }
  return cells;
}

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
    lastDragRow = sr;
    lastDragCol = sc;
    dragAction = (state.cellStates[sr][sc] === 'marked') ? 'unmark' : 'mark';
    board.setPointerCapture(e.pointerId);
  });

  board.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const cell = el?.closest?.('.cell');
    if (!cell) return; // hit gap or outside — skip, don't update lastDrag
    if (cell !== startCell) {
      if (!dragDidMove) {
        dragDidMove = true;
        if (pendingClickTimer) { clearTimeout(pendingClickTimer); pendingClickTimer = null; pendingClickRC = null; }
        applyDragMark(startCell);
      }
      const curRow = +cell.dataset.row, curCol = +cell.dataset.col;
      if (curRow !== lastDragRow || curCol !== lastDragCol) {
        // Interpolate from last known cell to current cell
        const path = interpolateCells(lastDragRow, lastDragCol, curRow, curCol);
        for (const { r, c } of path) {
          applyDragMarkRC(r, c);
        }
        lastDragRow = curRow;
        lastDragCol = curCol;
      }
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
    lastDragRow = -1;
    lastDragCol = -1;
  });

  board.addEventListener('pointercancel', () => {
    isDragging = false;
    dragMarkedCells = [];
    startCell = null;
    lastDragRow = -1;
    lastDragCol = -1;
  });

  board.addEventListener('contextmenu', (e) => e.preventDefault());
  board.addEventListener('touchstart', (e) => { if (e.target.closest('.cell')) e.preventDefault(); }, { passive: false });
}

function applyDragMark(cell) {
  applyDragMarkRC(+cell.dataset.row, +cell.dataset.col);
}

function applyDragMarkRC(r, c) {
  if (r < 0 || r >= state.currentPuzzle.N || c < 0 || c >= state.currentPuzzle.N) return;
  const key = r + ',' + c;
  if (dragMarkedCells.includes(key)) return;
  dragMarkedCells.push(key);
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
