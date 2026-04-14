import { generatePuzzle } from '../server/puzzle.js';

export default function handler(req, res) {
  const N = parseInt(req.query.N) || 5;
  if (N < 4 || N > 9) return res.status(400).json({ error: 'N must be 4-9' });
  const difficulty = req.query.difficulty || null;

  const puzzle = generatePuzzle(N, difficulty);
  if (!puzzle) return res.status(500).json({ error: 'Generation failed' });

  res.json({
    N: puzzle.N,
    colorBoard: puzzle.colorBoard,
    cowPositions: puzzle.cowPositions,
    difficulty: puzzle.difficulty,
    profile: puzzle.profile,
  });
}
