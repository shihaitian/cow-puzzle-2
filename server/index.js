import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { generatePuzzle, generatePuzzleByScore, generatePuzzleHybrid } from './puzzle.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3000;

app.use(express.static(join(__dirname, '..', 'public')));

// GET /api/puzzle?N=5&difficulty=easy&fallbacks=medium,hard
// GET /api/puzzle?N=7&targetScore=25&tolerance=0.25
app.get('/api/puzzle', (req, res) => {
  const N = parseInt(req.query.N) || 5;
  if (N < 4 || N > 9) return res.status(400).json({ error: 'N must be 4-9' });

  let puzzle;
  if (req.query.difficulty && req.query.targetScore) {
    // Hybrid: label + score refinement
    puzzle = generatePuzzleHybrid(N, req.query.difficulty, parseFloat(req.query.targetScore));
  } else if (req.query.targetScore) {
    // Pure score matching
    const targetScore = parseFloat(req.query.targetScore);
    const tolerance = parseFloat(req.query.tolerance) || 0.25;
    puzzle = generatePuzzleByScore(N, targetScore, tolerance);
  } else {
    // Pure label matching
    const difficulty = req.query.difficulty || null;
    const fallbacks = req.query.fallbacks ? req.query.fallbacks.split(',') : undefined;
    puzzle = generatePuzzle(N, difficulty, fallbacks);
  }

  if (!puzzle) return res.status(500).json({ error: 'Generation failed' });

  res.json({
    N: puzzle.N,
    colorBoard: puzzle.colorBoard,
    cowPositions: puzzle.cowPositions,
    difficulty: puzzle.difficulty,
    profile: puzzle.profile,
  });
});

app.listen(PORT, () => {
  console.log(`Cow Puzzle server running at http://localhost:${PORT}`);
  console.log(`  Play:  http://localhost:${PORT}/`);
  console.log(`  Debug: http://localhost:${PORT}/debug.html`);
});
