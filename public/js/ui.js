import { DIFF_LABELS } from './constants.js';
import { fetchPuzzle, fetchPuzzleByScore, fetchPuzzleHybrid, prefetchPuzzle, prefetchPuzzleByScore, getPrefetched } from './api.js';
import { state, loadProgress, saveProgress, initGameState, undoLastAction, buildLevelResult } from './game.js';
import { renderBoard, renderHearts, revealAllCows, updateCell } from './board.js';
import { setupBoardInteraction, setGameOverCallback } from './interaction.js';
import { computeNextLevel, updatePlayerState, getFallbacks, scoreToDiffLabel } from './campaign-engine.js';

let survivalTimerHandle = null;

// Wire up game-over callback
setGameOverCallback((success) => endGame(success));

export function showMenu() {
  document.getElementById('menu-screen').style.display = 'flex';
  document.getElementById('game-screen').style.display = 'none';
  document.getElementById('mode-screen').style.display = 'none';
  document.getElementById('result-overlay').classList.remove('show');
  clearSurvivalTimer();
  state._freePlayN = null;
  loadProgress();
  const ps = state.playerState;
  const nextLvl = computeNextLevel(ps);
  document.getElementById('progress-info').textContent =
    `第 ${ps.campaignLevel} 关 · ${nextLvl.phaseName || ''}`;
}

export async function showModeScreen(mode) {
  state.currentModeType = mode;
  document.getElementById('menu-screen').style.display = 'none';
  document.getElementById('mode-screen').style.display = 'flex';

  const grid = document.getElementById('size-grid');
  const title = document.getElementById('mode-title');
  grid.innerHTML = '';

  if (mode === 'campaign') {
    title.textContent = '闯关模式';
    const ps = state.playerState;
    const cfg = computeNextLevel(ps);
    const hintLabel = DIFF_LABELS[cfg.difficultyHint] || cfg.difficultyHint;
    const btn = document.createElement('button');
    btn.className = 'menu-btn primary';
    btn.style.width = '100%';
    btn.style.gridColumn = '1 / -1';
    btn.innerHTML = `第 ${ps.campaignLevel} 关<br><span style="font-size:13px;opacity:0.7">${cfg.N}x${cfg.N} ${hintLabel}${cfg.isRest ? ' (休息)' : ''}</span><br><span style="font-size:11px;opacity:0.5">${cfg.phaseLabel || ''}</span>`;
    btn.onclick = () => startCampaignLevel(cfg);
    grid.appendChild(btn);
    grid.style.gridTemplateColumns = '1fr';
  } else if (mode === 'survival') {
    title.textContent = '生存模式';
    const btn = document.createElement('button');
    btn.className = 'menu-btn secondary';
    btn.style.width = '100%';
    btn.style.gridColumn = '1 / -1';
    btn.innerHTML = `开始挑战<br><span style="font-size:13px;opacity:0.7">从 4x4 入门到 9x9 噩梦，零容错</span>`;
    btn.onclick = () => startSurvival();
    grid.appendChild(btn);
    grid.style.gridTemplateColumns = '1fr';
  } else {
    title.textContent = '自由模式';
    grid.style.gridTemplateColumns = 'repeat(3, 1fr)';
    // Free play: pick board size, then pick difficulty
    if (!state._freePlayN) {
      // Step 1: choose board size
      for (let n = 4; n <= 9; n++) {
        const btn = document.createElement('button');
        btn.className = 'size-btn';
        btn.innerHTML = `${n}x${n}`;
        btn.onclick = () => { state._freePlayN = n; showModeScreen('free'); };
        grid.appendChild(btn);
      }
    } else {
      // Step 2: choose difficulty
      const n = state._freePlayN;
      title.textContent = `${n}x${n} 选择难度`;
      grid.style.gridTemplateColumns = 'repeat(2, 1fr)';
      const diffs = [
        { d: 'easy', label: '入门' }, { d: 'medium', label: '进阶' },
        { d: 'hard', label: '烧脑' }, { d: 'hard+', label: '挑战' },
        { d: 'expert', label: '地狱' }, { d: 'nightmare', label: '噩梦' },
      ];
      for (const { d, label } of diffs) {
        const btn = document.createElement('button');
        btn.className = 'size-btn';
        btn.innerHTML = `${label}`;
        btn.onclick = () => { state._freePlayN = null; startGame(n, d, getFallbacks(d)); };
        grid.appendChild(btn);
      }
      // Back button
      const backBtn = document.createElement('button');
      backBtn.className = 'size-btn';
      backBtn.style.gridColumn = '1 / -1';
      backBtn.style.opacity = '0.6';
      backBtn.innerHTML = '← 返回选棋盘';
      backBtn.onclick = () => { state._freePlayN = null; showModeScreen('free'); };
      grid.appendChild(backBtn);
    }
  }
}

async function startCampaignLevel(cfg) {
  // cfg: { N, targetScore, mode, difficulty, phaseName, phaseLabel, isRest, difficultyHint }
  state._currentCampaignCfg = cfg;

  document.getElementById('mode-screen').style.display = 'none';
  document.getElementById('game-screen').style.display = 'none';
  document.getElementById('generating').classList.add('show');

  let puzzle = await getPrefetched();
  if (!puzzle || puzzle.N !== cfg.N) {
    try {
      puzzle = await fetchCampaignPuzzle(cfg);
    } catch (e) { puzzle = null; }
  }

  document.getElementById('generating').classList.remove('show');

  if (!puzzle) {
    alert('关卡生成失败，请重试');
    showMenu();
    return;
  }

  initGameState(puzzle, state.currentModeType);

  const badge = document.getElementById('level-badge');
  const dl = DIFF_LABELS[puzzle.difficulty] || puzzle.difficulty;
  badge.textContent = `第 ${state.playerState.campaignLevel} 关 · ${dl}`;
  document.getElementById('remaining-cows').textContent = state.remainingCows;
  renderHearts();
  renderBoard();
  document.getElementById('game-screen').style.display = 'flex';
  setupBoardInteraction();

  prefetchNext();

  if (window.__onGameStart) window.__onGameStart();
}

// Dispatch to the right generation API based on campaign engine's mode
async function fetchCampaignPuzzle(cfg) {
  switch (cfg.mode) {
    case 'label':
      return fetchPuzzle(cfg.N, cfg.difficulty, getFallbacks(cfg.difficulty));
    case 'hybrid':
      return fetchPuzzleHybrid(cfg.N, cfg.difficulty, cfg.targetScore);
    case 'score':
      return fetchPuzzleByScore(cfg.N, cfg.targetScore);
    default:
      return fetchPuzzle(cfg.N, cfg.difficulty, getFallbacks(cfg.difficulty));
  }
}

async function startGame(N, targetDifficulty, fallbacks) {
  document.getElementById('mode-screen').style.display = 'none';
  document.getElementById('game-screen').style.display = 'none';
  document.getElementById('generating').classList.add('show');

  let puzzle = await getPrefetched();
  if (!puzzle || puzzle.N !== N || (targetDifficulty && puzzle.difficulty !== targetDifficulty)) {
    try { puzzle = await fetchPuzzle(N, targetDifficulty, fallbacks); } catch (e) { puzzle = null; }
  }

  document.getElementById('generating').classList.remove('show');

  if (!puzzle) {
    alert('关卡生成失败，请重试');
    showMenu();
    return;
  }

  initGameState(puzzle, state.currentModeType);

  // Render
  const badge = document.getElementById('level-badge');
  if (state.currentModeType === 'campaign') {
    const dl = DIFF_LABELS[puzzle.difficulty] || puzzle.difficulty;
    const cfg = state._currentCampaignCfg;
    badge.textContent = `第 ${state.playerState.campaignLevel} 关 · ${dl}`;
  } else if (state.currentModeType === 'survival') {
    const sCfg = getSurvivalConfig(state.survivalRound);
    const sDl = DIFF_LABELS[sCfg.d] || sCfg.d;
    badge.textContent = `生存 R${state.survivalRound + 1} · ${sDl}`;
  } else {
    badge.textContent = `${N}x${N} 自由`;
  }
  document.getElementById('remaining-cows').textContent = state.remainingCows;
  renderHearts();
  renderBoard();
  document.getElementById('game-screen').style.display = 'flex';
  setupBoardInteraction();

  // Prefetch next puzzle in background
  prefetchNext();

  // Notify debug module if present
  if (window.__onGameStart) window.__onGameStart();
}

function prefetchNext() {
  if (state.currentModeType === 'campaign' && state.playerState) {
    const speculativeResult = {
      N: state.currentPuzzle.N,
      difficulty: state.currentDifficulty,
      result: 'win', errors: 0, timeMs: 30000,
    };
    const nextState = updatePlayerState(state.playerState, speculativeResult);
    const nextCfg = computeNextLevel(nextState);
    // Prefetch using the same mode dispatch
    if (nextCfg.mode === 'label') {
      prefetchPuzzle(nextCfg.N, nextCfg.difficulty, getFallbacks(nextCfg.difficulty));
    } else if (nextCfg.mode === 'hybrid') {
      // For hybrid prefetch, use label matching (good enough for prefetch)
      prefetchPuzzle(nextCfg.N, nextCfg.difficulty, getFallbacks(nextCfg.difficulty));
    } else {
      prefetchPuzzleByScore(nextCfg.N, nextCfg.targetScore);
    }
  }
}

function startSurvival() {
  state.survivalRound = 0;
  state.survivalTime = 60;
  startSurvivalRound();
}

// Survival difficulty curve: board size and difficulty increase with rounds
const SURVIVAL_CURVE = [
  { N: 4, d: 'easy' },      // R1
  { N: 5, d: 'easy' },      // R2
  { N: 5, d: 'medium' },    // R3
  { N: 6, d: 'medium' },    // R4
  { N: 6, d: 'hard' },      // R5
  { N: 7, d: 'hard' },      // R6
  { N: 7, d: 'hard+' },     // R7
  { N: 8, d: 'hard' },      // R8
  { N: 8, d: 'hard+' },     // R9
  { N: 8, d: 'expert' },    // R10
  { N: 9, d: 'hard+' },     // R11
  { N: 9, d: 'expert' },    // R12
  { N: 9, d: 'nightmare' }, // R13+
];

function getSurvivalConfig(round) {
  if (round < SURVIVAL_CURVE.length) return SURVIVAL_CURVE[round];
  return SURVIVAL_CURVE[SURVIVAL_CURVE.length - 1];
}

function startSurvivalRound() {
  const cfg = getSurvivalConfig(state.survivalRound);
  state.currentModeType = 'survival';
  startGame(cfg.N, cfg.d, getFallbacks(cfg.d)).then(() => startSurvivalTimer());
}

function startSurvivalTimer() {
  clearSurvivalTimer();
  updateTimerDisplay();
  survivalTimerHandle = setInterval(() => {
    state.survivalTime--;
    updateTimerDisplay();
    if (state.survivalTime <= 0) {
      clearSurvivalTimer();
      endGame(false);
    }
  }, 1000);
}

function clearSurvivalTimer() {
  if (survivalTimerHandle) { clearInterval(survivalTimerHandle); survivalTimerHandle = null; }
}

function updateTimerDisplay() {
  const badge = document.getElementById('level-badge');
  if (state.currentModeType === 'survival') {
    const sCfg = getSurvivalConfig(state.survivalRound);
    const sDl = DIFF_LABELS[sCfg.d] || sCfg.d;
    badge.textContent = `R${state.survivalRound + 1} · ${sDl} | ${state.survivalTime}s`;
  }
}

function endGame(success) {
  state.gameState = success ? 'success' : 'fail';
  clearSurvivalTimer();

  // Record result for adaptive campaign
  if (state.currentModeType === 'campaign' && state.playerState) {
    const result = buildLevelResult(success);
    const cfg = state._currentCampaignCfg;
    if (cfg && cfg.isConsolidation) result.isConsolidation = true;
    state.playerState = updatePlayerState(state.playerState, result);
    saveProgress();
  }

  if (!success) revealAllCows();
  setTimeout(() => showResult(success), success ? 400 : 800);
}

function showResult(success) {
  const overlay = document.getElementById('result-overlay');
  const icon = document.getElementById('result-icon');
  const title = document.getElementById('result-title');
  const detail = document.getElementById('result-detail');
  const btn = document.getElementById('result-btn');

  if (success) {
    icon.textContent = '\uD83C\uDF89';
    title.textContent = '恭喜过关!';
    title.style.color = '#81C784';

    if (state.currentModeType === 'campaign') {
      const ps = state.playerState;
      const nextCfg = computeNextLevel(ps);
      const nextDl = DIFF_LABELS[nextCfg.difficultyHint] || nextCfg.difficultyHint;
      detail.textContent = `下一关: 第 ${ps.campaignLevel} 关 (${nextCfg.N}x${nextCfg.N} ${nextDl})`;
      btn.textContent = '下一关';
      btn.onclick = () => { overlay.classList.remove('show'); showModeScreen('campaign'); };
    } else if (state.currentModeType === 'survival') {
      state.survivalRound++;
      state.survivalTime += 15;
      const nextSCfg = getSurvivalConfig(state.survivalRound);
      const nextSDl = DIFF_LABELS[nextSCfg.d] || nextSCfg.d;
      detail.textContent = `+15秒! 下一轮: ${nextSCfg.N}x${nextSCfg.N} ${nextSDl} | 剩余: ${state.survivalTime}s`;
      btn.textContent = '继续挑战';
      btn.onclick = () => { overlay.classList.remove('show'); startSurvivalRound(); };
    } else {
      const freeDl = DIFF_LABELS[state.currentPuzzle.difficulty] || state.currentPuzzle.difficulty;
      detail.textContent = `${state.currentPuzzle.N}x${state.currentPuzzle.N} · ${freeDl}`;
      btn.textContent = '再来一局';
      btn.onclick = () => {
        overlay.classList.remove('show');
        startGame(state.currentPuzzle.N, state.currentPuzzle.difficulty, getFallbacks(state.currentPuzzle.difficulty));
      };
    }
  } else {
    icon.textContent = '\uD83D\uDE22';
    title.textContent = '挑战失败';
    title.style.color = '#E57373';
    detail.textContent = state.currentModeType === 'survival' ? `到达第 ${state.survivalRound + 1} 轮` : '再接再厉!';
    btn.textContent = '重新挑战';
    btn.onclick = () => {
      overlay.classList.remove('show');
      if (state.currentModeType === 'campaign') showModeScreen('campaign');
      else if (state.currentModeType === 'survival') showModeScreen('survival');
      else startGame(state.currentPuzzle.N);
    };
  }
  overlay.classList.add('show');
}

export function confirmExit() {
  if (state.gameState === 'playing') {
    if (!confirm('确定要退出当前关卡吗？')) return;
  }
  clearSurvivalTimer();
  document.getElementById('game-screen').style.display = 'none';
  showMenu();
}

export function doUndo() {
  const undone = undoLastAction();
  if (undone) updateCell(undone.r, undone.c);
}

export function showRules() {
  document.getElementById('rules-overlay').classList.add('show');
}

export function hideRules() {
  document.getElementById('rules-overlay').classList.remove('show');
}

// Resize handler
window.addEventListener('resize', () => {
  if (state.gameState === 'playing' || state.gameState === 'success' || state.gameState === 'fail') {
    renderBoard();
  }
});

// Expose for HTML onclick attributes
window.showMenu = showMenu;
window.showModeScreen = showModeScreen;
window.confirmExit = confirmExit;
window.doUndo = doUndo;
window.showRules = showRules;
window.hideRules = hideRules;
