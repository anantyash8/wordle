const fs = require('fs');
const path = require('path');

let ANSWERS_LIST = [];
let VALID_GUESSES = [];

try {
  const wordsPath = path.join(__dirname, 'valid_words.txt');
  if (fs.existsSync(wordsPath)) {
    VALID_GUESSES = fs
      .readFileSync(wordsPath, 'utf8')
      .split('\n')
      .map(word => word.trim().toUpperCase())
      .filter(word => word.length === 5 && /^[A-Z]{5}$/.test(word));
  }

  const answersPath = path.join(__dirname, 'answers.txt');
  if (fs.existsSync(answersPath)) {
    ANSWERS_LIST = fs
      .readFileSync(answersPath, 'utf8')
      .split('\n')
      .map(word => word.trim().toUpperCase())
      .filter(word => word.length === 5 && /^[A-Z]{5}$/.test(word));
  }

  if (ANSWERS_LIST.length === 0) {
    ANSWERS_LIST = VALID_GUESSES;
  }
} catch (err) {
  console.error('Error loading word lists:', err);
}

// Build a Set for O(1) lookup and ensure every answer is also a valid guess
const VALID_GUESSES_SET = new Set(VALID_GUESSES);
for (const word of ANSWERS_LIST) {
  VALID_GUESSES_SET.add(word);
}

function getRandomWord() {
  if (ANSWERS_LIST.length === 0) {
    return 'SLATE';
  }
  return ANSWERS_LIST[Math.floor(Math.random() * ANSWERS_LIST.length)];
}

function isValidWord(word) {
  if (!word || typeof word !== 'string') return false;
  return VALID_GUESSES_SET.has(word.trim().toUpperCase());
}

function getFeedback(guess, answer) {
  const feedback = ['grey', 'grey', 'grey', 'grey', 'grey'];
  const answerChars = answer.toUpperCase().split('');
  const guessChars = guess.toUpperCase().split('');

  // First pass: mark exact position matches (green)
  for (let i = 0; i < 5; i++) {
    if (guessChars[i] === answerChars[i]) {
      feedback[i] = 'green';
      answerChars[i] = null;
      guessChars[i] = null;
    }
  }

  // Second pass: mark out-of-position matches (yellow)
  for (let i = 0; i < 5; i++) {
    if (guessChars[i] !== null) {
      const index = answerChars.indexOf(guessChars[i]);
      if (index !== -1) {
        feedback[i] = 'yellow';
        answerChars[index] = null;
      }
    }
  }

  return feedback;
}

module.exports = {
  ANSWERS_LIST,
  VALID_GUESSES,
  VALID_GUESSES_SET,
  getRandomWord,
  isValidWord,
  getFeedback
};
