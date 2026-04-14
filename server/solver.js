// Human-like solver with rich difficulty profiling
// Assumes the player does NOT know the row/col uniqueness rule.
// T1: region naked singles (no row/col knowledge needed)
// T2: row/col naked singles (requires discovering row/col uniqueness)
// T3: region-line interaction
// T4: trial & contradiction — shallow (0 extra cows before contradiction)
// T5: trial & contradiction — medium (1-2 extra cows before contradiction)
// T6: trial & contradiction — deep (3+ extra cows before contradiction)

export function solvePuzzle(N, colorBoard) {
  const possible = Array.from({ length: N }, () => new Array(N).fill(true));
  const found = Array.from({ length: N }, () => new Array(N).fill(false));
  let cowsFound = 0;
  const stepTechs = [];
  let techFloor = 1;
  let rowColActive = false;

  const regions = Array.from({ length: N }, () => []);
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      regions[colorBoard[r][c]].push([r, c]);

  const hasFreeStart = regions.some(reg => reg.length === 1);

  function eliminate(r, c) {
    if (!possible[r][c] || found[r][c]) return false;
    possible[r][c] = false;
    return true;
  }

  function placeCow(r, c) {
    if (found[r][c]) return false;
    found[r][c] = true;
    possible[r][c] = true;
    cowsFound++;
    stepTechs.push(techFloor);
    techFloor = 1;
    // Always: eliminate same region + adjacent 8 cells
    const color = colorBoard[r][c];
    for (const [rr, cc] of regions[color]) if (rr !== r || cc !== c) eliminate(rr, cc);
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < N && nc >= 0 && nc < N) eliminate(nr, nc);
      }
    // Row/col elimination only when the player "knows" the rule
    if (rowColActive) {
      for (let cc = 0; cc < N; cc++) if (cc !== c) eliminate(r, cc);
      for (let rr = 0; rr < N; rr++) if (rr !== r) eliminate(rr, c);
    }
    return true;
  }

  function isCandidate(r, c) { return possible[r][c] && !found[r][c]; }

  // Activate row/col knowledge: retroactively eliminate rows/cols for all placed cows
  function activateRowCol() {
    if (rowColActive) return false;
    rowColActive = true;
    let changed = false;
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++)
        if (found[r][c]) {
          for (let cc = 0; cc < N; cc++) if (cc !== c) if (eliminate(r, cc)) changed = true;
          for (let rr = 0; rr < N; rr++) if (rr !== r) if (eliminate(rr, c)) changed = true;
        }
    return changed;
  }

  // T1: Region naked singles only (no row/col knowledge)
  function applyT1() {
    let changed = false;
    for (let color = 0; color < N; color++) {
      let hf = false;
      for (const [r, c] of regions[color]) if (found[r][c]) { hf = true; break; }
      if (hf) continue;
      const cands = regions[color].filter(([r, c]) => isCandidate(r, c));
      if (cands.length === 0) return 'contradiction';
      if (cands.length === 1) { placeCow(cands[0][0], cands[0][1]); changed = true; }
    }
    return changed;
  }

  // T2: Row/col naked singles (activates row/col elimination on first use)
  function applyT2() {
    let changed = false;
    if (!rowColActive) {
      if (activateRowCol()) changed = true;
    }
    for (let r = 0; r < N; r++) {
      if (found[r].some(f => f)) continue;
      const cands = [];
      for (let c = 0; c < N; c++) if (isCandidate(r, c)) cands.push(c);
      if (cands.length === 0) return 'contradiction';
      if (cands.length === 1) { techFloor = Math.max(techFloor, 2); placeCow(r, cands[0]); changed = true; }
    }
    for (let c = 0; c < N; c++) {
      let hf = false;
      for (let r = 0; r < N; r++) if (found[r][c]) { hf = true; break; }
      if (hf) continue;
      const cands = [];
      for (let r = 0; r < N; r++) if (isCandidate(r, c)) cands.push(r);
      if (cands.length === 0) return 'contradiction';
      if (cands.length === 1) { techFloor = Math.max(techFloor, 2); placeCow(cands[0], c); changed = true; }
    }
    if (changed) techFloor = Math.max(techFloor, 2);
    return changed;
  }

  // T3: Region-line interaction (requires row/col knowledge)
  function applyT3() {
    if (!rowColActive) activateRowCol();
    let changed = false;
    for (let color = 0; color < N; color++) {
      let hf = false;
      for (const [r, c] of regions[color]) if (found[r][c]) { hf = true; break; }
      if (hf) continue;
      const cands = regions[color].filter(([r, c]) => isCandidate(r, c));
      if (cands.length <= 1) continue;
      const rows = new Set(cands.map(([r]) => r));
      if (rows.size === 1) {
        const row = cands[0][0];
        for (let cc = 0; cc < N; cc++)
          if (colorBoard[row][cc] !== color && isCandidate(row, cc)) { eliminate(row, cc); changed = true; }
      }
      const cols = new Set(cands.map(([, c]) => c));
      if (cols.size === 1) {
        const col = cands[0][1];
        for (let rr = 0; rr < N; rr++)
          if (colorBoard[rr][col] !== color && isCandidate(rr, col)) { eliminate(rr, col); changed = true; }
      }
    }
    for (let r = 0; r < N; r++) {
      if (found[r].some(f => f)) continue;
      const cands = [];
      for (let c = 0; c < N; c++) if (isCandidate(r, c)) cands.push(c);
      const groups = {};
      for (const c of cands) { const k = colorBoard[r][c]; (groups[k] = groups[k] || []).push(c); }
      for (const [ks] of Object.entries(groups)) {
        const k = +ks;
        let hf = false;
        for (const [rr, cc] of regions[k]) if (found[rr][cc]) { hf = true; break; }
        if (hf) continue;
        if (regions[k].filter(([rr, cc]) => isCandidate(rr, cc)).every(([rr]) => rr === r)) {
          for (const c of cands) if (colorBoard[r][c] !== k && isCandidate(r, c)) { eliminate(r, c); changed = true; }
        }
      }
    }
    for (let c = 0; c < N; c++) {
      let hf = false;
      for (let r = 0; r < N; r++) if (found[r][c]) { hf = true; break; }
      if (hf) continue;
      const cands = [];
      for (let r = 0; r < N; r++) if (isCandidate(r, c)) cands.push(r);
      const groups = {};
      for (const r of cands) { const k = colorBoard[r][c]; (groups[k] = groups[k] || []).push(r); }
      for (const [ks] of Object.entries(groups)) {
        const k = +ks;
        let hf2 = false;
        for (const [rr, cc] of regions[k]) if (found[rr][cc]) { hf2 = true; break; }
        if (hf2) continue;
        if (regions[k].filter(([rr, cc]) => isCandidate(rr, cc)).every(([, cc]) => cc === c)) {
          for (const r of cands) if (colorBoard[r][c] !== k && isCandidate(r, c)) { eliminate(r, c); changed = true; }
        }
      }
    }
    if (changed) techFloor = Math.max(techFloor, 3);
    return changed;
  }

  // T4/T5/T6: Trial & contradiction with depth tracking
  function applyTrial() {
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++) {
        if (!isCandidate(r, c)) continue;
        const sp = possible.map(row => [...row]);
        const sf = found.map(row => [...row]);
        const sc = cowsFound;
        const st = stepTechs.length;
        const stf = techFloor;
        const sra = rowColActive;
        placeCow(r, c);
        const cowsAfterPlace = cowsFound;
        let contra = false, prog = true;
        while (prog) {
          prog = false;
          const r1 = applyT1();
          if (r1 === 'contradiction') { contra = true; break; }
          if (r1) { prog = true; continue; }
          const r2 = applyT2();
          if (r2 === 'contradiction') { contra = true; break; }
          if (r2) { prog = true; continue; }
          const r3 = applyT3();
          if (r3) { prog = true; continue; }
        }
        const extraCows = cowsFound - cowsAfterPlace;
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { possible[i][j] = sp[i][j]; found[i][j] = sf[i][j]; }
        cowsFound = sc;
        stepTechs.length = st;
        techFloor = stf;
        rowColActive = sra;
        if (contra) {
          let depth;
          if (extraCows === 0) depth = 4;       // shallow: pure elimination contradiction
          else if (extraCows <= 2) depth = 5;    // medium: 1-2 forced placements then contradiction
          else depth = 6;                         // deep: 3+ forced placements then contradiction
          techFloor = Math.max(techFloor, depth);
          eliminate(r, c);
          return true;
        }
      }
    return false;
  }

  let progress = true;
  while (progress && cowsFound < N) {
    progress = false;
    const r1 = applyT1();
    if (r1 === 'contradiction') return { solved: false };
    if (r1) { progress = true; continue; }
    const r2 = applyT2();
    if (r2 === 'contradiction') return { solved: false };
    if (r2) { progress = true; continue; }
    const r3 = applyT3();
    if (r3) { progress = true; continue; }
    const r4 = applyTrial();
    if (r4) { progress = true; continue; }
  }

  if (cowsFound !== N) return { solved: false };

  const t1Steps = stepTechs.filter(t => t === 1).length;
  const t2Steps = stepTechs.filter(t => t === 2).length;
  const t3Steps = stepTechs.filter(t => t === 3).length;
  const t4Steps = stepTechs.filter(t => t === 4).length;
  const t5Steps = stepTechs.filter(t => t === 5).length;
  const t6Steps = stepTechs.filter(t => t === 6).length;
  const firstNonT1 = stepTechs.findIndex(t => t > 1);
  let longestT1Start = 0;
  for (let i = 0; i < stepTechs.length; i++) { if (stepTechs[i] === 1) longestT1Start++; else break; }

  // Numeric difficulty score
  const BOARD_W = [0, 0, 0, 0, 1.0, 1.3, 1.6, 2.0, 2.5, 3.0];
  const TECH_W = [0, 1.0, 2.0, 3.5, 5.0, 7.5, 11.0];
  const maxTech = Math.max(...stepTechs);
  const trialSteps = t4Steps + t5Steps + t6Steps;
  const trialMod = 1 + 0.15 * trialSteps;
  const startMod = (hasFreeStart ? 0.85 : 1.0) * (1 - 0.03 * longestT1Start);
  const score = Math.round(BOARD_W[N] * TECH_W[maxTech] * trialMod * startMod * 100) / 100;

  const profile = {
    hasFreeStart,
    totalSteps: N,
    stepTechs: [...stepTechs],
    t1Steps, t2Steps, t3Steps, t4Steps, t5Steps, t6Steps,
    firstNonT1AtStep: firstNonT1 === -1 ? N : firstNonT1,
    longestT1Start,
    score,
  };

  let difficulty;
  if (t2Steps === 0 && t3Steps === 0 && t4Steps === 0 && t5Steps === 0 && t6Steps === 0) difficulty = 'easy';
  else if (t3Steps === 0 && t4Steps === 0 && t5Steps === 0 && t6Steps === 0 && firstNonT1 >= Math.floor(N / 2)) difficulty = 'easy';
  else if (t3Steps === 0 && t4Steps === 0 && t5Steps === 0 && t6Steps === 0) difficulty = 'medium';
  else if (t4Steps === 0 && t5Steps === 0 && t6Steps === 0) difficulty = 'hard';
  else if (t5Steps === 0 && t6Steps === 0) difficulty = 'hard+';
  else if (t6Steps === 0) {
    if (hasFreeStart && firstNonT1 >= 2) difficulty = 'hard+';
    else difficulty = 'expert';
  } else {
    if (hasFreeStart && firstNonT1 >= 2) difficulty = 'expert';
    else difficulty = 'nightmare';
  }

  return { solved: true, difficulty, profile };
}
