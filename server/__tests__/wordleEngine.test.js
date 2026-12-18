const request = require('supertest');
const {
  ANSWERS_LIST,
  VALID_GUESSES_SET,
  getRandomWord,
  isValidWord,
  getFeedback
} = require('../wordleEngine');
const { app } = require('../server');

describe('wordleEngine', () => {
  test('loads NYT Wordle answers as a subset of valid guesses', () => {
    expect(ANSWERS_LIST.length).toBeGreaterThan(2000);
    expect(VALID_GUESSES_SET.size).toBeGreaterThanOrEqual(ANSWERS_LIST.length);

    for (const answer of ANSWERS_LIST) {
      expect(VALID_GUESSES_SET.has(answer)).toBe(true);
    }
  });

  test('getRandomWord returns a 5-letter word from ANSWERS_LIST', () => {
    const word = getRandomWord();
    expect(word).toMatch(/^[A-Z]{5}$/);
    expect(ANSWERS_LIST).toContain(word);
  });

  test('isValidWord validates case-insensitively against VALID_GUESSES_SET', () => {
    expect(isValidWord('crane')).toBe(true);
    expect(isValidWord('AAHED')).toBe(true);
    expect(isValidWord('zzzzz')).toBe(false);
    expect(isValidWord('car')).toBe(false);
  });

  test('getFeedback handles green, yellow, grey, and duplicate letters', () => {
    expect(getFeedback('CRANE', 'CRANE')).toEqual([
      'green',
      'green',
      'green',
      'green',
      'green'
    ]);

    expect(getFeedback('BABES', 'ABBEY')).toEqual([
      'yellow',
      'yellow',
      'green',
      'green',
      'grey'
    ]);

    expect(getFeedback('ROBOT', 'FLOOR')).toEqual([
      'yellow',
      'yellow',
      'grey',
      'green',
      'grey'
    ]);
  });
});

describe('Solo REST API', () => {
  test('POST /api/game/start returns a random word and 6 tries', async () => {
    const res = await request(app).post('/api/game/start');
    expect(res.status).toBe(200);
    expect(res.body.gameId).toBeTruthy();
    expect(res.body.word).toMatch(/^[A-Z]{5}$/);
    expect(res.body.tries).toBe(6);
  });

  test('POST /api/game/guess returns feedback for valid guess', async () => {
    const res = await request(app)
      .post('/api/game/guess')
      .send({ word: 'CRANE', guess: 'AAHED' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      feedback: ['yellow', 'grey', 'grey', 'yellow', 'grey'],
      isCorrect: false
    });
  });

  test('POST /api/game/guess rejects invalid words with 400', async () => {
    const res = await request(app)
      .post('/api/game/guess')
      .send({ word: 'CRANE', guess: 'ZZZZZ' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Not in word list');
  });

  test('POST /api/game/guess rejects malformed payloads with 400', async () => {
    const shortGuess = await request(app)
      .post('/api/game/guess')
      .send({ word: 'CRANE', guess: 'CAR' });
    expect(shortGuess.status).toBe(400);

    const missingWord = await request(app)
      .post('/api/game/guess')
      .send({ guess: 'CRANE' });
    expect(missingWord.status).toBe(400);
  });
});
