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

export function prefetchPuzzle(N, difficulty, fallbacks) {
  prefetchedPuzzle = null;
  prefetchPromise = fetchPuzzle(N, difficulty, fallbacks).then(p => { prefetchedPuzzle = p; }).catch(() => {});
}

export async function getPrefetched() {
  if (prefetchPromise) await prefetchPromise;
  const p = prefetchedPuzzle;
  prefetchedPuzzle = null;
  prefetchPromise = null;
  return p;
}
