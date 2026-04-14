import { solvePuzzle } from './solver.js';

const MAX_GEN_ATTEMPTS = 8000;

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function generateCowPositions(N) {
  const positions = new Array(N).fill(-1);
  const colUsed = new Array(N).fill(false);
  function backtrack(row) {
    if (row === N) return true;
    const cols = shuffle([...Array(N).keys()]);
    for (const col of cols) {
      if (colUsed[col]) continue;
      if (row > 0 && Math.abs(positions[row - 1] - col) <= 1) continue;
      positions[row] = col;
      colUsed[col] = true;
      if (backtrack(row + 1)) return true;
      positions[row] = -1;
      colUsed[col] = false;
    }
    return false;
  }
  if (!backtrack(0)) return null;
  return positions.map((col, row) => ({ row, col }));
}

function growRegions(N, cowPositions) {
  const board = Array.from({ length: N }, () => new Array(N).fill(-1));
  const frontiers = [];
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  cowPositions.forEach((pos, i) => {
    board[pos.row][pos.col] = i;
    frontiers.push({ r: pos.row, c: pos.col, color: i });
  });
  shuffle(frontiers);
  while (frontiers.length > 0) {
    const idx = Math.floor(Math.random() * frontiers.length);
    const cell = frontiers[idx];
    frontiers.splice(idx, 1);
    const neighbors = [];
    for (const [dr, dc] of DIRS) {
      const nr = cell.r + dr, nc = cell.c + dc;
      if (nr >= 0 && nr < N && nc >= 0 && nc < N && board[nr][nc] === -1) neighbors.push([nr, nc]);
    }
    if (neighbors.length > 0) {
      const [tr, tc] = neighbors[Math.floor(Math.random() * neighbors.length)];
      board[tr][tc] = cell.color;
      frontiers.push({ r: tr, c: tc, color: cell.color });
      if (neighbors.length > 1) frontiers.push(cell);
    }
  }
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      if (board[r][c] === -1) return null;
  return board;
}

function countSolutions(N, colorBoard) {
  const placement = new Array(N).fill(-1);
  const usedCols = new Set();
  const usedColors = new Set();
  let count = 0;
  function backtrack(row) {
    if (count >= 2) return;
    if (row === N) { count++; return; }
    for (let col = 0; col < N; col++) {
      if (usedCols.has(col)) continue;
      const color = colorBoard[row][col];
      if (usedColors.has(color)) continue;
      if (row > 0 && Math.abs(placement[row - 1] - col) <= 1) continue;
      placement[row] = col;
      usedCols.add(col);
      usedColors.add(color);
      backtrack(row + 1);
      placement[row] = -1;
      usedCols.delete(col);
      usedColors.delete(color);
    }
  }
  backtrack(0);
  return count;
}

// Generate a puzzle with target difficulty.
// fallbacks: ordered list of acceptable alternative difficulties (tried if exact match not found).
export function generatePuzzle(N, targetDifficulty, fallbacks) {
  let exactMatch = null;
  let fallbackMatch = null;
  let anyValid = null;
  const fallbackSet = new Set(fallbacks || []);

  for (let attempt = 0; attempt < MAX_GEN_ATTEMPTS; attempt++) {
    const cows = generateCowPositions(N);
    if (!cows) continue;
    const colorBoard = growRegions(N, cows);
    if (!colorBoard) continue;
    if (countSolutions(N, colorBoard) !== 1) continue;
    const result = solvePuzzle(N, colorBoard);
    if (!result.solved) continue;
    const puzzle = { N, colorBoard, cowPositions: cows, difficulty: result.difficulty, profile: result.profile };

    if (!targetDifficulty) return puzzle;
    if (result.difficulty === targetDifficulty) return puzzle;
    if (!fallbackMatch && fallbackSet.has(result.difficulty)) fallbackMatch = puzzle;
    if (!anyValid) anyValid = puzzle;
  }
  return fallbackMatch || anyValid;
}

// Generate a puzzle matching a target score range.
// Returns the puzzle whose score is closest to targetScore within tolerance.
export function generatePuzzleByScore(N, targetScore, tolerance) {
  const minScore = targetScore * (1 - (tolerance || 0.25));
  const maxScore = targetScore * (1 + (tolerance || 0.25));
  let bestPuzzle = null;
  let bestDist = Infinity;
  let anyValid = null;

  for (let attempt = 0; attempt < MAX_GEN_ATTEMPTS; attempt++) {
    const cows = generateCowPositions(N);
    if (!cows) continue;
    const colorBoard = growRegions(N, cows);
    if (!colorBoard) continue;
    if (countSolutions(N, colorBoard) !== 1) continue;
    const result = solvePuzzle(N, colorBoard);
    if (!result.solved) continue;
    const puzzle = { N, colorBoard, cowPositions: cows, difficulty: result.difficulty, profile: result.profile };
    const score = result.profile.score;

    if (!anyValid) anyValid = puzzle;
    if (score >= minScore && score <= maxScore) {
      const dist = Math.abs(score - targetScore);
      if (dist < bestDist) { bestDist = dist; bestPuzzle = puzzle; }
      if (dist < targetScore * 0.05) return bestPuzzle; // close enough, stop early
    }
  }
  return bestPuzzle || anyValid;
}

// Hybrid: match by difficulty label first, then pick the one with score closest to target.
// Best of both worlds: label guarantees correct technique tier, score refines within tier.
export function generatePuzzleHybrid(N, targetDifficulty, targetScore) {
  let bestPuzzle = null;
  let bestDist = Infinity;
  let labelMatch = null;

  for (let attempt = 0; attempt < MAX_GEN_ATTEMPTS; attempt++) {
    const cows = generateCowPositions(N);
    if (!cows) continue;
    const colorBoard = growRegions(N, cows);
    if (!colorBoard) continue;
    if (countSolutions(N, colorBoard) !== 1) continue;
    const result = solvePuzzle(N, colorBoard);
    if (!result.solved) continue;
    if (result.difficulty !== targetDifficulty) continue; // strict label filter

    const puzzle = { N, colorBoard, cowPositions: cows, difficulty: result.difficulty, profile: result.profile };
    if (!labelMatch) labelMatch = puzzle;

    if (targetScore != null) {
      const dist = Math.abs(result.profile.score - targetScore);
      if (dist < bestDist) { bestDist = dist; bestPuzzle = puzzle; }
      if (dist < 1.0) return bestPuzzle; // close enough
    } else {
      return puzzle; // no score preference, return first label match
    }
  }
  return bestPuzzle || labelMatch;
}
