let prefetchedPuzzle = null;
let prefetchPromise = null;

export async function fetchPuzzle(N, difficulty) {
  const params = new URLSearchParams({ N });
  if (difficulty) params.set('difficulty', difficulty);
  const res = await fetch('/api/puzzle?' + params);
  if (!res.ok) throw new Error('Failed to fetch puzzle');
  return res.json();
}

export function prefetchPuzzle(N, difficulty) {
  prefetchedPuzzle = null;
  prefetchPromise = fetchPuzzle(N, difficulty).then(p => { prefetchedPuzzle = p; }).catch(() => {});
}

export async function getPrefetched() {
  if (prefetchPromise) await prefetchPromise;
  const p = prefetchedPuzzle;
  prefetchedPuzzle = null;
  prefetchPromise = null;
  return p;
}

export async function fetchCampaignConfig(level) {
  const res = await fetch('/api/campaign?level=' + level);
  return res.json();
}
