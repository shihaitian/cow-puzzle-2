import { DIFF_LABELS } from './constants.js';
import { fetchPuzzle, prefetchPuzzle, getPrefetched } from './api.js';
import { state, loadProgress, saveProgress, initGameState, undoLastAction, buildLevelResult } from './game.js';
import { renderBoard, renderHearts, revealAllCows, updateCell } from './board.js';
import { setupBoardInteraction, setGameOverCallback } from './interaction.js';
import { computeNextLevel, updatePlayerState, getFallbacks } from './campaign-engine.js';

let survivalTimerHandle = null;

// Wire up game-over callback
setGameOverCallback((success) => endGame(success));

export function showMenu() {
  document.getElementById('menu-screen').style.display = 'flex';
  document.getElementById('game-screen').style.display = 'none';
  document.getElementById('mode-screen').style.display = 'none';
  document.getElementById('result-overlay').classList.remove('show');
  clearSurvivalTimer();
  loadProgress();
  const ps = state.playerState;
  const nextLvl = computeNextLevel(ps);
  const label = DIFF_LABELS[nextLvl.difficulty] || nextLvl.difficulty;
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
    const dl = DIFF_LABELS[cfg.difficulty] || cfg.difficulty;
    const btn = document.createElement('button');
    btn.className = 'menu-btn primary';
    btn.style.width = '100%';
    btn.style.gridColumn = '1 / -1';
    btn.innerHTML = `第 ${ps.campaignLevel} 关<br><span style="font-size:13px;opacity:0.7">${cfg.N}x${cfg.N} ${dl}</span><br><span style="font-size:11px;opacity:0.5">${cfg.phaseLabel || ''}</span>`;
    btn.onclick = () => startCampaignLevel(cfg);
    grid.appendChild(btn);
    grid.style.gridTemplateColumns = '1fr';
  } else if (mode === 'survival') {
    title.textContent = '生存模式';
    const btn = document.createElement('button');
    btn.className = 'menu-btn secondary';
    btn.style.width = '100%';
    btn.style.gridColumn = '1 / -1';
    btn.innerHTML = `开始挑战<br><span style="font-size:13px;opacity:0.7">从 4x4 开始，逐渐变大</span>`;
    btn.onclick = () => startSurvival();
    grid.appendChild(btn);
    grid.style.gridTemplateColumns = '1fr';
  } else {
    title.textContent = '选择棋盘大小';
    grid.style.gridTemplateColumns = 'repeat(3, 1fr)';
    const labels = { 4: '入门', 5: '简单', 6: '中等', 7: '进阶', 8: '困难', 9: '专家' };
    for (let n = 4; n <= 9; n++) {
      const btn = document.createElement('button');
      btn.className = 'size-btn';
      btn.innerHTML = `${n}x${n}<div class="label">${labels[n]}</div>`;
      btn.onclick = () => startGame(n);
      grid.appendChild(btn);
    }
  }
}

async function startCampaignLevel(cfg) {
  // cfg comes from computeNextLevel: { N, difficulty, phaseName, phaseLabel, isConsolidation }
  state._currentCampaignCfg = cfg;
  await startGame(cfg.N, cfg.difficulty, getFallbacks(cfg.difficulty));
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
    badge.textContent = `生存 R${state.survivalRound + 1}`;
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
    // Speculatively compute next level assuming a win
    const speculativeResult = {
      N: state.currentPuzzle.N,
      difficulty: state.currentDifficulty,
      result: 'win', errors: 0, timeMs: 30000,
    };
    const cfg = state._currentCampaignCfg;
    if (cfg && cfg.isConsolidation) speculativeResult.isConsolidation = true;
    const nextState = updatePlayerState(state.playerState, speculativeResult);
    const nextCfg = computeNextLevel(nextState);
    prefetchPuzzle(nextCfg.N, nextCfg.difficulty, getFallbacks(nextCfg.difficulty));
  }
}

function startSurvival() {
  state.survivalRound = 0;
  state.survivalTime = 60;
  startSurvivalRound();
}

function startSurvivalRound() {
  const N = Math.min(4 + state.survivalRound, 9);
  state.currentModeType = 'survival';
  startGame(N).then(() => startSurvivalTimer());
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
  if (state.currentModeType === 'survival')
    badge.textContent = `生存 R${state.survivalRound + 1} | ${state.survivalTime}s`;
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
      const dl = DIFF_LABELS[nextCfg.difficulty] || nextCfg.difficulty;
      detail.textContent = `下一关: 第 ${ps.campaignLevel} 关 (${nextCfg.N}x${nextCfg.N} ${dl})`;
      btn.textContent = '下一关';
      btn.onclick = () => { overlay.classList.remove('show'); showModeScreen('campaign'); };
    } else if (state.currentModeType === 'survival') {
      state.survivalRound++;
      state.survivalTime += 15;
      const nextN = Math.min(4 + state.survivalRound, 9);
      detail.textContent = `+15秒! 下一轮: ${nextN}x${nextN} | 剩余: ${state.survivalTime}s`;
      btn.textContent = '继续挑战';
      btn.onclick = () => { overlay.classList.remove('show'); startSurvivalRound(); };
    } else {
      detail.textContent = `难度: ${DIFF_LABELS[state.currentPuzzle.difficulty] || state.currentPuzzle.difficulty}`;
      btn.textContent = '再来一局';
      btn.onclick = () => { overlay.classList.remove('show'); startGame(state.currentPuzzle.N); };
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
