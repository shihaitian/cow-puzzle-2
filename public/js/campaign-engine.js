// Adaptive campaign engine v2
// Driven by a single parameter: peakLevel (the level at which difficulty reaches ceiling).
// The curve shape is fixed; peakLevel only stretches/compresses it horizontally.

// ── Constants ──────────────────────────────────────────────────────
const DIFF_ORDER = ['easy', 'medium', 'hard', 'hard+', 'expert', 'nightmare'];
function diffIndex(d) { return DIFF_ORDER.indexOf(d); }

// Score range calibrated from actual generation data:
// Lowest generatable: 4×4 easy ≈ 1.5
// Highest reliably generatable: 9×9 nightmare p90 ≈ 35, max ≈ 52
// Use conservative ceiling so target is achievable
const MIN_SCORE = 1.5;
const MAX_SCORE = 38;

// Phase definitions: each phase introduces a new technique tier.
// Proportions: what fraction of peakLevel this phase occupies.
// Levels within each phase are generated dynamically from the score curve.
const PHASES = [
  { name: '初识棋盘', proportion: 0.10, boards: [4,5,5,6,6,7],       techCeil: 'easy' },
  { name: '行列法则', proportion: 0.12, boards: [5,5,6,6,7,7,7],     techCeil: 'medium' },
  { name: '区域交互', proportion: 0.16, boards: [5,6,6,7,7,7,8,8],   techCeil: 'hard' },
  { name: '初试排除', proportion: 0.19, boards: [5,6,6,7,7,8,8,8,9], techCeil: 'hard+' },
  { name: '深入推理', proportion: 0.22, boards: [6,7,7,7,8,8,8,9,9], techCeil: 'expert' },
  { name: '极限挑战', proportion: 0.21, boards: [6,7,7,8,8,8,9,9,9], techCeil: 'nightmare' },
];

// Breathing pattern: every BREATH_CYCLE levels, level at index BREATH_REST is a rest level.
const BREATH_CYCLE = 6;
const BREATH_REST = 5;  // 0-indexed: the 6th level in each cycle is rest
const BREATH_FACTOR = 0.55; // rest level score = current target × this

// ── Score curve ──────────────────────────────────────────────────
// Maps a level number to a target difficulty score, given peakLevel.
function targetScoreAt(level, peakLevel) {
  if (level <= 0) return MIN_SCORE;
  const progress = Math.min(level / peakLevel, 1.0);
  // Gentle S-curve: mostly linear with soft ease-in/ease-out at extremes.
  // smoothstep gives t*t*(3-2t) — linear in the middle, gentle at edges.
  const curved = progress * progress * (3 - 2 * progress);
  const baseScore = MIN_SCORE + (MAX_SCORE - MIN_SCORE) * curved;

  // Breathing: every BREATH_CYCLE levels, one rest level
  const cyclePos = (level - 1) % BREATH_CYCLE;
  if (cyclePos === BREATH_REST) {
    return baseScore * BREATH_FACTOR;
  }
  return baseScore;
}

// ── Phase detection ──────────────────────────────────────────────
// Given a level number and peakLevel, determine which phase and progress within phase.
function getPhaseInfo(level, peakLevel) {
  let accumulated = 0;
  for (let i = 0; i < PHASES.length; i++) {
    const phaseLen = Math.max(Math.round(peakLevel * PHASES[i].proportion), 3);
    if (level <= accumulated + phaseLen) {
      const progress = level - accumulated;     // 1-based position within phase
      const total = phaseLen;
      return { phaseIndex: i, phase: PHASES[i], progress, total };
    }
    accumulated += phaseLen;
  }
  // Beyond all phases: endgame
  return { phaseIndex: PHASES.length, phase: null, progress: level - accumulated, total: 0 };
}

// ── Board size selection ──────────────────────────────────────────
// Pick a board size appropriate for the current phase and progress.
function selectBoardSize(phaseInfo) {
  if (!phaseInfo.phase) {
    // Endgame: cycle through 7, 8, 9
    const endgameBoards = [7, 8, 9, 8, 9, 9];
    return endgameBoards[(phaseInfo.progress - 1) % endgameBoards.length];
  }
  const boards = phaseInfo.phase.boards;
  const idx = Math.min(
    Math.floor((phaseInfo.progress - 1) / phaseInfo.total * boards.length),
    boards.length - 1
  );
  return boards[idx];
}

// ── Default player state ──────────────────────────────────────────
export function createPlayerState() {
  return {
    version: 3,
    campaignLevel: 1,
    peakLevel: 100,          // default: difficulty peaks at level 100 (~5 days at 20/day)
    history: [],             // last 40 level results
  };
}

// ── Core: compute next level ──────────────────────────────────────
export function computeNextLevel(state) {
  const { campaignLevel, peakLevel } = state;
  const score = targetScoreAt(campaignLevel, peakLevel);
  const phaseInfo = getPhaseInfo(campaignLevel, peakLevel);
  const N = selectBoardSize(phaseInfo);
  const isRest = (campaignLevel - 1) % BREATH_CYCLE === BREATH_REST;

  const phaseName = phaseInfo.phase ? phaseInfo.phase.name : '无尽';
  const phaseLabel = phaseInfo.phase
    ? `${phaseName} · ${phaseInfo.progress}/${phaseInfo.total}`
    : `无尽 · 第 ${campaignLevel} 关`;

  // Determine matching mode:
  // Phase 0-2: label matching (guarantees correct technique tier)
  // Phase 3-5: hybrid (label + score refinement within tier)
  // Endgame: pure score matching (continuous progression within nightmare)
  let mode, diffLabel, restDiffLabel;
  const pi = phaseInfo.phaseIndex;
  if (pi <= 2) {
    // Label matching for early phases
    diffLabel = phaseInfo.phase.techCeil;
    restDiffLabel = pi > 0 ? PHASES[pi - 1].techCeil : 'easy';
    mode = 'label';
  } else if (pi <= 5) {
    // Hybrid for mid-late phases
    diffLabel = phaseInfo.phase.techCeil;
    restDiffLabel = PHASES[pi - 1].techCeil;
    mode = 'hybrid';
  } else {
    // Pure score for endgame
    diffLabel = null;
    restDiffLabel = null;
    mode = 'score';
  }

  return {
    N,
    targetScore: Math.round(score * 100) / 100,
    mode,
    difficulty: isRest ? restDiffLabel : diffLabel,
    phaseName,
    phaseLabel,
    isRest,
    difficultyHint: isRest ? (restDiffLabel || scoreToDiffLabel(score)) : (diffLabel || scoreToDiffLabel(score)),
  };
}

// Map score to approximate difficulty label (for display)
// Calibrated from actual generation data:
//   easy: 1.5-4.3  medium: 1.7-5.0  hard: 3.5-10.5
//   hard+: 5.8-26   expert: 8.6-38   nightmare: 16.5-53
function scoreToDiffLabel(score) {
  if (score < 3.5) return 'easy';
  if (score < 5.5) return 'medium';
  if (score < 9) return 'hard';
  if (score < 15) return 'hard+';
  if (score < 25) return 'expert';
  return 'nightmare';
}

// ── Update state after level completion ──────────────────────────
export function updatePlayerState(state, levelResult) {
  const newState = { ...state };
  newState.history = [...state.history, levelResult].slice(-40);
  newState.campaignLevel = state.campaignLevel + 1;

  // Adaptive peakLevel adjustment (subtle, based on rolling performance)
  const recent = newState.history.slice(-10);
  if (recent.length >= 5) {
    const wr = recent.filter(r => r.result === 'win').length / recent.length;
    const avgErr = recent.reduce((s, r) => s + (r.errors || 0), 0) / recent.length;

    if (wr >= 0.95 && avgErr < 0.3) {
      // Cruising: shorten peakLevel slightly (accelerate, min 80)
      newState.peakLevel = Math.max(Math.round(state.peakLevel * 0.97), 80);
    } else if (wr < 0.35) {
      // Struggling: lengthen peakLevel slightly (decelerate, max 400)
      newState.peakLevel = Math.min(Math.round(state.peakLevel * 1.04), 400);
    }
  }

  return newState;
}

// ── Migration from older saves ──────────────────────────────────
export function migrateFromV1(oldLevel) {
  const state = createPlayerState();
  state.campaignLevel = oldLevel;
  return state;
}

export function migrateFromV2(oldState) {
  // v2 had phase/phaseProgress — just keep campaignLevel, reset to v3
  const state = createPlayerState();
  state.campaignLevel = oldState.campaignLevel || 1;
  // Try to estimate appropriate peakLevel from history
  if (oldState.history && oldState.history.length > 0) {
    state.history = oldState.history.slice(-40);
  }
  return state;
}

// ── Utility exports ──────────────────────────────────────────────
export function getFallbacks(difficulty) {
  const idx = diffIndex(difficulty);
  const fb = [];
  if (idx + 1 < DIFF_ORDER.length) fb.push(DIFF_ORDER[idx + 1]);
  if (idx - 1 >= 0) fb.push(DIFF_ORDER[idx - 1]);
  return fb;
}

export { PHASES, DIFF_ORDER, targetScoreAt, scoreToDiffLabel };
