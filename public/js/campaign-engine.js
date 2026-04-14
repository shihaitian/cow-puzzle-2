// Adaptive campaign engine
// Computes the next level based on player performance history.
// All logic is client-side and deterministic given the player state.

// 6-tier difficulty order (for comparison)
const DIFF_ORDER = ['easy', 'medium', 'hard', 'hard+', 'expert', 'nightmare'];
function diffIndex(d) { return DIFF_ORDER.indexOf(d); }

// ── Base progression path ──────────────────────────────────────────
// Each phase introduces a new technique tier on small boards first,
// then scales up board size. Phases also include "breather" levels
// where the board gets bigger but technique drops.
const PHASES = [
  { // Phase 0: Learning the board (T1 only)
    name: '初识棋盘',
    levels: [
      { N: 4, d: 'easy' },
      { N: 5, d: 'easy' },
      { N: 5, d: 'easy' },
      { N: 6, d: 'easy' },
      { N: 6, d: 'easy' },
      { N: 7, d: 'easy' },
    ],
  },
  { // Phase 1: Discovering row/col (T2)
    name: '行列法则',
    levels: [
      { N: 5, d: 'medium' },
      { N: 5, d: 'medium' },
      { N: 6, d: 'medium' },
      { N: 6, d: 'medium' },
      { N: 7, d: 'medium' },
      { N: 8, d: 'easy' },    // board bump, technique breather
    ],
  },
  { // Phase 2: Region-line interaction (T3)
    name: '区域交互',
    levels: [
      { N: 5, d: 'hard' },
      { N: 6, d: 'hard' },
      { N: 6, d: 'hard' },
      { N: 7, d: 'hard' },
      { N: 7, d: 'hard' },
      { N: 8, d: 'medium' },  // board bump breather
      { N: 9, d: 'easy' },    // largest board intro
    ],
  },
  { // Phase 3: Shallow trial (T4)
    name: '初试排除',
    levels: [
      { N: 5, d: 'hard+' },
      { N: 6, d: 'hard+' },
      { N: 6, d: 'hard+' },
      { N: 7, d: 'hard+' },
      { N: 8, d: 'hard' },    // board bump breather
      { N: 8, d: 'hard+' },
      { N: 9, d: 'medium' },  // board bump breather
    ],
  },
  { // Phase 4: Multi-step trial (T5)
    name: '深入推理',
    levels: [
      { N: 5, d: 'expert' },
      { N: 6, d: 'expert' },
      { N: 7, d: 'expert' },
      { N: 7, d: 'expert' },
      { N: 8, d: 'hard+' },   // breather
      { N: 8, d: 'expert' },
      { N: 9, d: 'hard' },    // breather
      { N: 9, d: 'expert' },
    ],
  },
  { // Phase 5: Deep reasoning (T6)
    name: '极限挑战',
    levels: [
      { N: 6, d: 'nightmare' },
      { N: 7, d: 'nightmare' },
      { N: 7, d: 'nightmare' },
      { N: 8, d: 'expert' },  // breather
      { N: 8, d: 'nightmare' },
      { N: 9, d: 'expert' },  // breather
      { N: 9, d: 'nightmare' },
    ],
  },
];

// Endgame cycle (after all phases)
const ENDGAME = [
  { N: 8, d: 'nightmare' },
  { N: 9, d: 'nightmare' },
  { N: 9, d: 'expert' },
  { N: 7, d: 'nightmare' },
  { N: 8, d: 'expert' },
  { N: 9, d: 'nightmare' },
];

// Total base milestones before endgame
const TOTAL_BASE = PHASES.reduce((s, p) => s + p.levels.length, 0);

// ── Default player state ──────────────────────────────────────────
export function createPlayerState() {
  return {
    version: 2,
    campaignLevel: 1,         // display level number (1-based)
    phase: 0,                 // current phase index
    phaseProgress: 0,         // index within phase
    floorDiff: 0,             // floor difficulty index (never decreases in normal flow)
    history: [],              // last 40 level results
    phaseExpansions: {},      // {phaseIndex: count} extra consolidation levels inserted
    phaseSkips: {},           // {phaseIndex: count} levels skipped
  };
}

// ── Performance metrics ──────────────────────────────────────────
function recentResults(history, count) {
  return history.slice(-count);
}

function winRate(results) {
  if (results.length === 0) return 0.5;
  return results.filter(r => r.result === 'win').length / results.length;
}

function avgErrors(results) {
  if (results.length === 0) return 0;
  return results.reduce((s, r) => s + (r.errors || 0), 0) / results.length;
}

function isStruggling(history) {
  const recent = recentResults(history, 3);
  return recent.length >= 3 && winRate(recent) < 0.4;
}

function isCruising(history) {
  const recent = recentResults(history, 3);
  return recent.length >= 3 && recent.every(r => r.result === 'win' && (r.errors || 0) === 0);
}

function isComfortable(history) {
  const recent = recentResults(history, 5);
  return recent.length >= 3 && winRate(recent) >= 0.6;
}

// ── Core: compute next level ──────────────────────────────────────
export function computeNextLevel(state) {
  const { phase, phaseProgress } = state;

  // Past all phases → endgame cycle
  if (phase >= PHASES.length) {
    const idx = (state.campaignLevel - 1) % ENDGAME.length;
    const lvl = ENDGAME[idx];
    return {
      N: lvl.N,
      difficulty: lvl.d,
      phaseName: '无尽',
      phaseLabel: `无尽 · 第 ${state.campaignLevel} 关`,
    };
  }

  const currentPhase = PHASES[phase];

  // Within current phase
  if (phaseProgress < currentPhase.levels.length) {
    const lvl = currentPhase.levels[phaseProgress];

    // Adaptation: if struggling, insert a consolidation level (easier version)
    if (phaseProgress > 0 && isStruggling(state.history)) {
      const expansions = state.phaseExpansions[phase] || 0;
      if (expansions < 3) {
        // Consolidation: same technique or lower, smaller board
        const consolN = Math.max(lvl.N - 1, 4);
        const consolDiffIdx = Math.max(diffIndex(lvl.d) - 1, 0);
        return {
          N: consolN,
          difficulty: DIFF_ORDER[consolDiffIdx],
          phaseName: currentPhase.name,
          phaseLabel: `${currentPhase.name} · 巩固`,
          isConsolidation: true,
        };
      }
    }

    return {
      N: lvl.N,
      difficulty: lvl.d,
      phaseName: currentPhase.name,
      phaseLabel: `${currentPhase.name} · ${phaseProgress + 1}/${currentPhase.levels.length}`,
    };
  }

  // Phase completed → check readiness for next phase
  if (phase + 1 < PHASES.length) {
    // Advance
    return computeNextLevel({ ...state, phase: phase + 1, phaseProgress: 0 });
  }

  // Enter endgame
  return computeNextLevel({ ...state, phase: PHASES.length, phaseProgress: 0 });
}

// ── Update state after a level is completed ──────────────────────
export function updatePlayerState(state, levelResult) {
  // levelResult: { N, difficulty, result: 'win'|'lose', errors, timeMs }
  const newState = { ...state };
  newState.history = [...state.history, levelResult].slice(-40);
  newState.campaignLevel = state.campaignLevel + 1;

  const { phase, phaseProgress } = state;

  // If we're in endgame, just increment
  if (phase >= PHASES.length) {
    return newState;
  }

  const currentPhase = PHASES[phase];

  // Was this a consolidation level?
  if (levelResult.isConsolidation) {
    newState.phaseExpansions = { ...state.phaseExpansions };
    newState.phaseExpansions[phase] = (state.phaseExpansions[phase] || 0) + 1;
    // Don't advance phaseProgress — retry the same milestone
    return newState;
  }

  // Advance within phase
  let nextProgress = phaseProgress + 1;

  // Skip logic: if cruising and not the intro level of a phase, skip ahead
  if (isCruising(newState.history) && nextProgress < currentPhase.levels.length) {
    const nextLvl = currentPhase.levels[nextProgress];
    const afterLvl = currentPhase.levels[nextProgress + 1];
    // Only skip "consolidation-like" levels (same difficulty as current or breather)
    if (afterLvl && diffIndex(nextLvl.d) <= diffIndex(currentPhase.levels[phaseProgress].d)) {
      nextProgress += 1;
      newState.phaseSkips = { ...state.phaseSkips };
      newState.phaseSkips[phase] = (state.phaseSkips[phase] || 0) + 1;
    }
  }

  // Check phase completion
  if (nextProgress >= currentPhase.levels.length) {
    if (isComfortable(newState.history)) {
      // Advance to next phase
      newState.phase = phase + 1;
      newState.phaseProgress = 0;
      // Update floor
      const phasePeakDiff = Math.max(...currentPhase.levels.map(l => diffIndex(l.d)));
      if (phasePeakDiff > state.floorDiff) {
        newState.floorDiff = phasePeakDiff;
      }
    } else {
      // Not ready — repeat last 2 levels of this phase
      newState.phaseProgress = Math.max(0, currentPhase.levels.length - 2);
    }
  } else {
    newState.phaseProgress = nextProgress;
  }

  return newState;
}

// ── Migration from v1 save ──────────────────────────────────────
export function migrateFromV1(oldLevel) {
  const state = createPlayerState();
  state.campaignLevel = oldLevel;
  // Map old level ranges to phases
  if (oldLevel <= 5) { state.phase = 0; state.phaseProgress = Math.min(oldLevel - 1, 5); }
  else if (oldLevel <= 12) { state.phase = 1; state.phaseProgress = Math.min(oldLevel - 6, 5); }
  else if (oldLevel <= 19) { state.phase = 2; state.phaseProgress = Math.min(oldLevel - 13, 6); }
  else if (oldLevel <= 24) { state.phase = 3; state.phaseProgress = Math.min(oldLevel - 20, 6); }
  else if (oldLevel <= 26) { state.phase = 4; state.phaseProgress = Math.min(oldLevel - 25, 7); }
  else { state.phase = 5; state.phaseProgress = 0; }
  state.floorDiff = Math.min(state.phase, DIFF_ORDER.length - 1);
  return state;
}

// ── Fallback list for puzzle generation ──────────────────────────
// When requesting a specific difficulty, these are acceptable alternatives
export function getFallbacks(difficulty) {
  const idx = diffIndex(difficulty);
  const fallbacks = [];
  // Prefer adjacent difficulties: one step up, then one step down
  if (idx + 1 < DIFF_ORDER.length) fallbacks.push(DIFF_ORDER[idx + 1]);
  if (idx - 1 >= 0) fallbacks.push(DIFF_ORDER[idx - 1]);
  return fallbacks;
}

export { PHASES, ENDGAME, DIFF_ORDER };
