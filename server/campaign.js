// Legacy campaign config — kept for backward compatibility.
// New adaptive campaign logic lives in public/js/campaign-engine.js (client-side).
const DIFF_LABELS = { easy: '入门', medium: '进阶', hard: '烧脑', 'hard+': '挑战', expert: '地狱', nightmare: '噩梦' };

export function getCampaignConfig(level) {
  // Return a minimal config for legacy callers
  return { N: 5, difficulty: 'easy', difficultyLabel: DIFF_LABELS['easy'] || '' };
}
