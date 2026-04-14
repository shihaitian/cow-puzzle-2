import { sfxMark, sfxUnmark, sfxCowFound, sfxError, sfxWin, sfxLose } from './audio.js';
import { createPlayerState, migrateFromV1, migrateFromV2 } from './campaign-engine.js';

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
  // Adaptive campaign state
  playerState: null,
  // Performance tracking
  levelStartTime: 0,
  currentDifficulty: null,
};

export function loadProgress() {
  try {
    const raw = localStorage.getItem('cowpuzzle_save');
    if (!raw) {
      state.playerState = createPlayerState();
      state.campaignLevel = 1;
      return;
    }
    const data = JSON.parse(raw);
    if (data.version === 3) {
      state.playerState = data;
      state.campaignLevel = data.campaignLevel || 1;
    } else if (data.version === 2) {
      state.playerState = migrateFromV2(data);
      state.campaignLevel = data.campaignLevel || 1;
    } else {
      const oldLevel = data.campaignLevel || 1;
      state.playerState = migrateFromV1(oldLevel);
      state.campaignLevel = oldLevel;
    }
  } catch (e) {
    state.playerState = createPlayerState();
    state.campaignLevel = 1;
  }
}

export function saveProgress() {
  if (state.playerState) {
    localStorage.setItem('cowpuzzle_save', JSON.stringify(state.playerState));
  }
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
  state.levelStartTime = Date.now();
  state.currentDifficulty = puzzle.difficulty;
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

// Build a level result object for the adaptive engine
export function buildLevelResult(success) {
  return {
    N: state.currentPuzzle?.N,
    difficulty: state.currentDifficulty,
    result: success ? 'win' : 'lose',
    errors: state.errors,
    timeMs: Date.now() - state.levelStartTime,
  };
}
