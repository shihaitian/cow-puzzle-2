let prefetchedPuzzle = null;
let prefetchPromise = null;

export async function fetchPuzzle(N, difficulty, fallbacks) {
  const params = new URLSearchParams({ N });
  if (difficulty) params.set('difficulty', difficulty);
  if (fallbacks && fallbacks.length) params.set('fallbacks', fallbacks.join(','));
  const res = await fetch('/api/puzzle?' + params);
  if (!res.ok) throw new Error('Failed to fetch puzzle');
  return res.json();
}

export async function fetchPuzzleByScore(N, targetScore, tolerance) {
  const params = new URLSearchParams({ N, targetScore, tolerance: tolerance || 0.25 });
  const res = await fetch('/api/puzzle?' + params);
  if (!res.ok) throw new Error('Failed to fetch puzzle');
  return res.json();
}

export async function fetchPuzzleHybrid(N, difficulty, targetScore) {
  const params = new URLSearchParams({ N, difficulty, targetScore });
  const res = await fetch('/api/puzzle?' + params);
  if (!res.ok) throw new Error('Failed to fetch puzzle');
  return res.json();
}

export function prefetchPuzzle(N, difficulty, fallbacks) {
  prefetchedPuzzle = null;
  prefetchPromise = fetchPuzzle(N, difficulty, fallbacks).then(p => { prefetchedPuzzle = p; }).catch(() => {});
}

export function prefetchPuzzleByScore(N, targetScore, tolerance) {
  prefetchedPuzzle = null;
  prefetchPromise = fetchPuzzleByScore(N, targetScore, tolerance).then(p => { prefetchedPuzzle = p; }).catch(() => {});
}

export async function getPrefetched() {
  if (prefetchPromise) await prefetchPromise;
  const p = prefetchedPuzzle;
  prefetchedPuzzle = null;
  prefetchPromise = null;
  return p;
}
