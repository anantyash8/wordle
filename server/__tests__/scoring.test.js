const { calculateScore } = require('../scoring');

describe('scoring', () => {
  test('returns 0 when player did not win', () => {
    expect(calculateScore({ won: false, guessesUsed: 6, timeTakenMs: 12000 })).toBe(0);
  });

  test('awards higher score for fewer guesses', () => {
    const scoreIn2 = calculateScore({ won: true, guessesUsed: 2, timeTakenMs: 10000 });
    const scoreIn5 = calculateScore({ won: true, guessesUsed: 5, timeTakenMs: 10000 });
    expect(scoreIn2).toBeGreaterThan(scoreIn5);
  });

  test('always returns positive score for a win even after long time', () => {
    const slowWin = calculateScore({ won: true, guessesUsed: 6, timeTakenMs: 6000000 });
    expect(slowWin).toBeGreaterThan(0);
  });
});
