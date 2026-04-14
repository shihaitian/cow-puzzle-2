const DIFF_LABELS = { easy: '入门', medium: '进阶', hard: '烧脑', expert: '地狱' };

const curve = [
  { N: 4, d: 'easy' },     // 1
  { N: 5, d: 'easy' },     // 2
  { N: 5, d: 'easy' },     // 3
  { N: 6, d: 'easy' },     // 4
  { N: 7, d: 'easy' },     // 5
  { N: 5, d: 'medium' },   // 6
  { N: 5, d: 'medium' },   // 7
  { N: 6, d: 'medium' },   // 8
  { N: 7, d: 'medium' },   // 9
  { N: 8, d: 'easy' },     // 10
  { N: 7, d: 'medium' },   // 11
  { N: 8, d: 'medium' },   // 12
  { N: 5, d: 'hard' },     // 13
  { N: 6, d: 'hard' },     // 14
  { N: 6, d: 'hard' },     // 15
  { N: 9, d: 'easy' },     // 16
  { N: 7, d: 'hard' },     // 17
  { N: 7, d: 'hard' },     // 18
  { N: 8, d: 'hard' },     // 19
  { N: 5, d: 'expert' },   // 20
  { N: 6, d: 'expert' },   // 21
  { N: 7, d: 'expert' },   // 22
  { N: 8, d: 'hard' },     // 23
  { N: 8, d: 'expert' },   // 24
  { N: 9, d: 'hard' },     // 25
  { N: 9, d: 'expert' },   // 26
];

const endless = [
  { N: 7, d: 'expert' }, { N: 8, d: 'hard' },
  { N: 9, d: 'hard' }, { N: 8, d: 'expert' }, { N: 9, d: 'expert' },
];

export function getCampaignConfig(level) {
  const cfg = level <= curve.length ? curve[level - 1] : endless[(level - curve.length - 1) % endless.length];
  return { N: cfg.N, difficulty: cfg.d, difficultyLabel: DIFF_LABELS[cfg.d] || '' };
}
