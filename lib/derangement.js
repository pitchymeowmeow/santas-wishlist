const crypto = require('crypto');

// Uniformly random permutation (Fisher-Yates with a CSPRNG)
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Random derangement via rejection sampling: shuffle until no element maps to itself.
// This yields a uniform derangement, and every index is used exactly once as a receiver,
// so recipients can never repeat. Expected ~e (≈2.7) attempts regardless of n.
function randomDerangement(n) {
  if (!Number.isInteger(n) || n < 2) throw new Error('A derangement needs at least 2 participants.');
  for (;;) {
    const p = shuffle([...Array(n).keys()]);
    if (p.every((v, i) => v !== i)) return p; // giver i -> receiver p[i]
  }
}

function uniqueSecretNumbers(n, min = 100000, max = 1000000) {
  if (max - min < n * 3) throw new Error('Number range too small');
  const set = new Set();
  while (set.size < n) set.add(crypto.randomInt(min, max));
  return shuffle([...set]);
}

module.exports = { randomDerangement, uniqueSecretNumbers, shuffle };
