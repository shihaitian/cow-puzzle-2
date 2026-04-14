import { REGION_COLORS } from './constants.js';
import { state } from './game.js';

export function getCellEl(r, c) {
  return document.querySelector(`.cell[data-row="${r}"][data-col="${c}"]`);
}

export function updateCell(r, c) {
  const el = getCellEl(r, c);
  if (!el) return;
  el.classList.remove('marked', 'revealed-cow', 'error-marked');
  const s = state.cellStates[r][c];
  if (s === 'marked') el.classList.add('marked');
  if (s === 'error-marked') el.classList.add('error-marked');
  if (s === 'revealed') el.classList.add('revealed-cow');
}

export function renderHearts() {
  const heartsEl = document.getElementById('hearts');
  if (!heartsEl) return;
  heartsEl.innerHTML = '';
  if (state.currentModeType === 'survival') {
    const tag = document.createElement('span');
    tag.style.cssText = 'font-size:12px;color:#E57373;padding:4px 10px;background:rgba(229,115,115,0.15);border-radius:10px;';
    tag.textContent = '0容错';
    heartsEl.appendChild(tag);
  } else {
    for (let i = 0; i < state.maxErrors; i++) {
      const h = document.createElement('span');
      h.className = 'heart' + (i < state.maxErrors - state.errors ? '' : ' lost');
      h.textContent = '\u2764';
      heartsEl.appendChild(h);
    }
  }
}

export function renderBoard() {
  const { N, colorBoard } = state.currentPuzzle;
  const boardEl = document.getElementById('board');
  const containerWidth = Math.min(window.innerWidth - 24, 480);
  const cellSize = Math.floor((containerWidth - 6 - (N - 1) * 2) / N);

  boardEl.style.gridTemplateColumns = `repeat(${N}, ${cellSize}px)`;
  boardEl.style.gridTemplateRows = `repeat(${N}, ${cellSize}px)`;
  boardEl.innerHTML = '';

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.row = r;
      cell.dataset.col = c;
      const colorIdx = colorBoard[r][c];
      cell.style.backgroundColor = REGION_COLORS[colorIdx % REGION_COLORS.length];
      cell.style.fontSize = `${Math.max(cellSize * 0.4, 14)}px`;

      const borderColor = 'rgba(0,0,0,0.15)';
      const borderWidth = '1.5px';
      if (r === 0 || colorBoard[r - 1][c] !== colorIdx)
        cell.style.borderTop = `${borderWidth} solid ${borderColor}`;
      if (r === N - 1 || colorBoard[r + 1]?.[c] !== colorIdx)
        cell.style.borderBottom = `${borderWidth} solid ${borderColor}`;
      if (c === 0 || colorBoard[r][c - 1] !== colorIdx)
        cell.style.borderLeft = `${borderWidth} solid ${borderColor}`;
      if (c === N - 1 || colorBoard[r][c + 1] !== colorIdx)
        cell.style.borderRight = `${borderWidth} solid ${borderColor}`;

      if (state.cellStates[r][c] === 'marked') cell.classList.add('marked');
      if (state.cellStates[r][c] === 'error-marked') cell.classList.add('error-marked');
      if (state.cellStates[r][c] === 'revealed') cell.classList.add('revealed-cow');

      boardEl.appendChild(cell);
    }
  }
}

export function revealAllCows() {
  state.currentPuzzle.cowPositions.forEach(p => {
    if (state.cellStates[p.row][p.col] !== 'revealed') {
      state.cellStates[p.row][p.col] = 'revealed';
      updateCell(p.row, p.col);
    }
  });
}
