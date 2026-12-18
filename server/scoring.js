/**
 * Placeholder scoring algorithm for multiplayer rounds.
 * Easily swappable later without changing room or UI logic.
 */
function calculateScore({ won, guessesUsed, timeTakenMs = 0 }) {
  if (!won) return 0;

  const guessScore = Math.max(1, 7 - guessesUsed) * 100;
  const timePenalty = Math.floor(Math.max(0, timeTakenMs) / 5000);
  return Math.max(50, guessScore - Math.min(guessScore - 50, timePenalty));
}

module.exports = { calculateScore };
