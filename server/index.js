import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { generatePuzzle } from './puzzle.js';
import { getCampaignConfig } from './campaign.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3000;

app.use(express.static(join(__dirname, '..', 'public')));

// GET /api/puzzle?N=5&difficulty=easy
app.get('/api/puzzle', (req, res) => {
  const N = parseInt(req.query.N) || 5;
  if (N < 4 || N > 9) return res.status(400).json({ error: 'N must be 4-9' });
  const difficulty = req.query.difficulty || null;

  const puzzle = generatePuzzle(N, difficulty);
  if (!puzzle) return res.status(500).json({ error: 'Generation failed' });

  res.json({
    N: puzzle.N,
    colorBoard: puzzle.colorBoard,
    cowPositions: puzzle.cowPositions, // TODO: server-side validation instead
    difficulty: puzzle.difficulty,
    profile: puzzle.profile,
  });
});

// GET /api/campaign?level=3
app.get('/api/campaign', (req, res) => {
  const level = parseInt(req.query.level) || 1;
  res.json(getCampaignConfig(level));
});

app.listen(PORT, () => {
  console.log(`Cow Puzzle server running at http://localhost:${PORT}`);
  console.log(`  Play:  http://localhost:${PORT}/`);
  console.log(`  Debug: http://localhost:${PORT}/debug.html`);
});
