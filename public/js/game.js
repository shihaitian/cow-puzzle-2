import { sfxMark, sfxUnmark, sfxCowFound, sfxError, sfxWin, sfxLose } from './audio.js';

// Logger hook — debug.js injects a real logger; play version uses no-op
let logger = () => {};
export function setLogger(fn) { logger = fn; }

export const state = {
  currentPuzzle: null,
  gameState: 'idle',
  errors: 0,
  maxErrors: 3,
  remainingCows: 0,
  cellStates: [],
  actionHistory: [],
  currentModeType: 'campaign',
  campaignLevel: 1,
  survivalRound: 0,
  survivalTime: 0,
  survivalTimer: null,
};

export function loadProgress() {
  try {
    const data = JSON.parse(localStorage.getItem('cowpuzzle_save') || '{}');
    state.campaignLevel = data.campaignLevel || 1;
  } catch (e) { state.campaignLevel = 1; }
}

export function saveProgress() {
  localStorage.setItem('cowpuzzle_save', JSON.stringify({ campaignLevel: state.campaignLevel }));
}

export function initGameState(puzzle, modeType) {
  state.currentPuzzle = puzzle;
  state.errors = 0;
  state.maxErrors = modeType === 'survival' ? 0 : 3;
  state.remainingCows = puzzle.N;
  state.gameState = 'playing';
  state.actionHistory = [];
  state.currentModeType = modeType;
  state.cellStates = Array.from({ length: puzzle.N }, () => new Array(puzzle.N).fill('hidden'));
}

// Returns the previous state for undo support
export function toggleMark(r, c) {
  if (state.gameState !== 'playing') return null;
  const s = state.cellStates[r][c];
  if (s === 'revealed' || s === 'error-marked') return null;
  if (s === 'marked') {
    state.cellStates[r][c] = 'hidden';
    state.actionHistory.push({ type: 'unmark', r, c });
    logger('unmark', { r, c });
    sfxUnmark();
  } else {
    state.cellStates[r][c] = 'marked';
    state.actionHistory.push({ type: 'mark', r, c });
    logger('mark', { r, c });
    sfxMark();
  }
  return state.cellStates[r][c];
}

export function dragMark(r, c, action) {
  if (state.gameState !== 'playing') return false;
  const s = state.cellStates[r][c];
  if (s === 'revealed' || s === 'error-marked') return false;
  if (action === 'mark' && s === 'hidden') {
    state.cellStates[r][c] = 'marked';
    state.actionHistory.push({ type: 'mark', r, c });
    logger('drag-mark', { r, c });
    sfxMark();
    return true;
  } else if (action === 'unmark' && s === 'marked') {
    state.cellStates[r][c] = 'hidden';
    state.actionHistory.push({ type: 'unmark', r, c });
    logger('drag-unmark', { r, c });
    sfxUnmark();
    return true;
  }
  return false;
}

// Returns { result: 'found'|'error'|'ignore', gameOver: bool }
export function selectCow(r, c) {
  if (state.gameState !== 'playing') return { result: 'ignore' };
  const s = state.cellStates[r][c];
  if (s === 'revealed' || s === 'error-marked') return { result: 'ignore' };

  if (s === 'marked') {
    state.cellStates[r][c] = 'hidden';
  }

  const hasCow = state.currentPuzzle.cowPositions.some(p => p.row === r && p.col === c);

  if (hasCow) {
    state.cellStates[r][c] = 'revealed';
    state.remainingCows--;
    state.actionHistory.push({ type: 'found', r, c });
    logger('found', { r, c, remaining: state.remainingCows });
    sfxCowFound();
    const won = state.remainingCows === 0;
    if (won) {
      state.gameState = 'success';
      logger('win', {});
      sfxWin();
    }
    return { result: 'found', gameOver: won };
  } else {
    state.errors++;
    state.cellStates[r][c] = 'error-marked';
    state.actionHistory.push({ type: 'error', r, c });
    logger('error', { r, c, errorsNow: state.errors });
    sfxError();
    const lost = state.currentModeType === 'survival' || state.errors >= state.maxErrors;
    if (lost) {
      state.gameState = 'fail';
      logger('lose', {});
      sfxLose();
    }
    return { result: 'error', gameOver: lost };
  }
}

export function undoLastAction() {
  if (state.actionHistory.length === 0 || state.gameState !== 'playing') return null;
  const last = state.actionHistory.pop();
  if (last.type === 'mark') {
    state.cellStates[last.r][last.c] = 'hidden';
    return last;
  } else if (last.type === 'unmark') {
    state.cellStates[last.r][last.c] = 'marked';
    return last;
  }
  return null;
}
