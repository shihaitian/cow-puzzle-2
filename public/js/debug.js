import { state, setLogger } from './game.js';

let gameLog = [];
let gameStartTime = 0;
let playerFeedback = null;

function logAction(type, data) {
  const t = Date.now() - gameStartTime;
  const prev = gameLog.length > 0 ? gameLog[gameLog.length - 1] : null;
  const gap = prev ? t - prev.t : 0;
  gameLog.push({ t, gap, type, ...data });
}

function initLog() {
  gameLog = [];
  gameStartTime = Date.now();
  playerFeedback = null;
  document.querySelectorAll('.fb-btn').forEach(b => b.classList.remove('active'));
}

export function initDebug() {
  setLogger(logAction);
  window.__onGameStart = () => {
    initLog();
    showFeedbackPanel(true);
  };
}

function setFeedback(level) {
  playerFeedback = level;
  document.querySelectorAll('.fb-btn.fb-easy,.fb-btn.fb-ok,.fb-btn.fb-hard').forEach(b => b.classList.remove('active'));
  const cls = { easy: 'fb-easy', ok: 'fb-ok', hard: 'fb-hard' }[level];
  document.querySelector(`.fb-btn.${cls}`)?.classList.add('active');
}

function showFeedbackPanel(show) {
  const panel = document.getElementById('feedback-panel');
  if (panel) panel.classList.toggle('show', show);
}

function buildBoardASCII() {
  if (!state.currentPuzzle) return '';
  const { N, colorBoard, cowPositions } = state.currentPuzzle;
  const cowSet = new Set(cowPositions.map(p => p.row + ',' + p.col));
  let s = '   ';
  for (let c = 0; c < N; c++) s += c + ' ';
  s += '\n';
  for (let r = 0; r < N; r++) {
    s += (r + '').padStart(2) + ' ';
    for (let c = 0; c < N; c++) {
      const color = colorBoard[r][c].toString(16).toUpperCase();
      s += (cowSet.has(r + ',' + c) ? '*' : color) + ' ';
    }
    s += '\n';
  }
  return s;
}

function getRegionSizes() {
  if (!state.currentPuzzle) return [];
  const { N, colorBoard } = state.currentPuzzle;
  const counts = {};
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const k = colorBoard[r][c];
      counts[k] = (counts[k] || 0) + 1;
    }
  return Object.values(counts).sort((a, b) => a - b);
}

function analyzeStuckPoints() {
  const stuck = [];
  for (let i = 0; i < gameLog.length; i++) {
    const entry = gameLog[i];
    if (entry.gap >= 5000) {
      const before = gameLog.slice(0, i);
      let revealed = 0, marked = 0, errMarked = 0;
      const st = {};
      for (const a of before) {
        if (a.type === 'mark' || a.type === 'drag-mark') st[a.r + ',' + a.c] = 'marked';
        if (a.type === 'unmark' || a.type === 'drag-unmark') st[a.r + ',' + a.c] = 'hidden';
        if (a.type === 'found') st[a.r + ',' + a.c] = 'revealed';
        if (a.type === 'error') st[a.r + ',' + a.c] = 'error-marked';
      }
      for (const v of Object.values(st)) {
        if (v === 'revealed') revealed++;
        if (v === 'marked') marked++;
        if (v === 'error-marked') errMarked++;
      }
      stuck.push({
        atAction: i,
        pauseSec: (entry.gap / 1000).toFixed(1),
        thenDid: entry.type + (entry.r !== undefined ? ` (${entry.r},${entry.c})` : ''),
        boardState: `${revealed} found, ${marked} marked, ${errMarked} errors`
      });
    }
  }
  return stuck;
}

function exportLog() {
  if (!state.currentPuzzle) { alert('没有可导出的数据'); return; }
  const { N, colorBoard, cowPositions, difficulty } = state.currentPuzzle;
  const totalTime = gameLog.length > 0 ? ((gameLog[gameLog.length - 1].t) / 1000).toFixed(1) : '0';
  const regionSizes = getRegionSizes();
  const stuckPoints = analyzeStuckPoints();
  const counts = {};
  for (const a of gameLog) counts[a.type] = (counts[a.type] || 0) + 1;

  const timeline = gameLog.map((a) => {
    let desc = '';
    if (a.type === 'mark') desc = `标记 (${a.r},${a.c})`;
    else if (a.type === 'unmark') desc = `取消 (${a.r},${a.c})`;
    else if (a.type === 'found') desc = `找到牛 (${a.r},${a.c})`;
    else if (a.type === 'error') desc = `找错! (${a.r},${a.c})`;
    else if (a.type === 'drag-mark') desc = `拖动标记 (${a.r},${a.c})`;
    else if (a.type === 'drag-unmark') desc = `拖动取消 (${a.r},${a.c})`;
    else desc = a.type;
    const pause = a.gap >= 2000 ? ` [停顿${(a.gap/1000).toFixed(1)}s]` : '';
    return `  ${(a.t/1000).toFixed(1)}s${pause} ${desc}`;
  }).join('\n');

  const profileStr = state.currentPuzzle.profile
    ? ` (T1=${state.currentPuzzle.profile.t1Steps} T2=${state.currentPuzzle.profile.t2Steps} T3=${state.currentPuzzle.profile.t3Steps} 开局T1链=${state.currentPuzzle.profile.longestT1Start} 首次非T1在第${state.currentPuzzle.profile.firstNonT1AtStep}步 白送=${state.currentPuzzle.profile.hasFreeStart})`
    : '';

  const regionDetail = (() => {
    const regionCells = {};
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++) {
        const k = colorBoard[r][c];
        if (!regionCells[k]) regionCells[k] = [];
        regionCells[k].push(`(${r},${c})`);
      }
    return Object.entries(regionCells).map(([k, cells]) => {
      const cowHere = cowPositions.find(p => cells.includes(`(${p.row},${p.col})`));
      return `  区域${k}: ${cells.length}格 ${cells.join(' ')}${cowHere ? ' [牛在(' + cowHere.row + ',' + cowHere.col + ')]' : ''}`;
    }).join('\n');
  })();

  const log = `===== 找小牛 游戏LOG =====
日期: ${new Date().toLocaleString()}
模式: ${state.currentModeType}${state.currentModeType === 'campaign' ? ' 第' + state.campaignLevel + '关' : ''}
结果: ${state.gameState === 'success' ? '通关' : state.gameState === 'fail' ? '失败' : '进行中'}
玩家评价: ${playerFeedback === 'easy' ? '简单' : playerFeedback === 'hard' ? '难' : playerFeedback === 'ok' ? '正常' : '未评价'}

--- 关卡设计 ---
棋盘: ${N}x${N}
体感难度: ${difficulty}${profileStr}
牛的位置: ${cowPositions.map(p => `(${p.row},${p.col})`).join(' ')}
区域大小分布: [${regionSizes.join(', ')}]${regionSizes[0] === 1 ? ' (有单格白送区域)' : ' (无单格白送)'}
棋盘布局 (*=牛, 0-F=颜色区域):
${buildBoardASCII()}
颜色区域详情:
${regionDetail}

--- 玩家数据 ---
总用时: ${totalTime}s
操作次数: ${gameLog.length} (标记${counts.mark||0} 取消${counts.unmark||0} 找到${counts.found||0} 找错${counts.error||0})
错误次数: ${state.errors}/${state.maxErrors}

--- 卡住点 (停顿>=5s) ---
${stuckPoints.length === 0 ? '  无明显卡顿' : stuckPoints.map(s =>
  `  第${s.atAction}步前停顿${s.pauseSec}s, 当时${s.boardState}, 然后${s.thenDid}`
).join('\n')}

--- 操作时间线 ---
${timeline || '  无操作'}
===========================`;

  navigator.clipboard.writeText(log).then(() => {
    alert('LOG已复制到剪贴板');
  }).catch(() => {
    const ta = document.createElement('textarea');
    ta.value = log;
    ta.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:9999;font-size:11px;background:#111;color:#eee;padding:12px;';
    document.body.appendChild(ta);
    ta.select();
    ta.addEventListener('click', () => { document.body.removeChild(ta); });
  });
}

// Expose for HTML onclick
window.setFeedback = setFeedback;
window.exportLog = exportLog;
