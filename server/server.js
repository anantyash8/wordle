const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Load word lists from files
let ANSWERS_LIST = [];
let VALID_GUESSES = [];

try {
  // Load valid guesses (the full 14,855-word list from tabatkins/wordle-list)
  const wordsPath = path.join(__dirname, 'valid_words.txt');
  if (fs.existsSync(wordsPath)) {
    VALID_GUESSES = fs
      .readFileSync(wordsPath, 'utf8')
      .split('\n')
      .map(word => word.trim().toUpperCase())
      .filter(word => word.length === 5 && /^[A-Z]{5}$/.test(word));
  }

  // Load answer words (curated subset of common words)
  const answersPath = path.join(__dirname, 'answers.txt');
  if (fs.existsSync(answersPath)) {
    ANSWERS_LIST = fs
      .readFileSync(answersPath, 'utf8')
      .split('\n')
      .map(word => word.trim().toUpperCase())
      .filter(word => word.length === 5 && /^[A-Z]{5}$/.test(word));
  }

  // Fallback: if no answers file, use valid guesses as answers too
  if (ANSWERS_LIST.length === 0) {
    ANSWERS_LIST = VALID_GUESSES;
  }

  console.log(`Loaded ${ANSWERS_LIST.length} possible answers`);
  console.log(`Loaded ${VALID_GUESSES.length} valid guesses`);
} catch (err) {
  console.error('Error loading word lists:', err);
}

// Function to get a random word
function getRandomWord() {
  if (ANSWERS_LIST.length === 0) {
    return 'SLATE'; // Fallback if lists don't load
  }
  return ANSWERS_LIST[Math.floor(Math.random() * ANSWERS_LIST.length)];
}

// Build a Set for O(1) lookup and ensure every answer is also a valid guess
// (NYT Wordle model: answers ⊂ valid guesses)
const VALID_GUESSES_SET = new Set(VALID_GUESSES);
for (const word of ANSWERS_LIST) {
  VALID_GUESSES_SET.add(word);
}

// Function to check if a word is valid
function isValidWord(word) {
  return VALID_GUESSES_SET.has(word.toUpperCase());
}

// Function to get feedback for a guess
function getFeedback(guess, answer) {
  const feedback = ['grey', 'grey', 'grey', 'grey', 'grey'];
  const answerChars = answer.toUpperCase().split('');
  const guessChars = guess.toUpperCase().split('');

  // First pass: mark correct positions (green)
  for (let i = 0; i < 5; i++) {
    if (guessChars[i] === answerChars[i]) {
      feedback[i] = 'green';
      answerChars[i] = null;
      guessChars[i] = null;
    }
  }

  // Second pass: mark wrong positions but correct letters (yellow)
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

// Routes
app.post('/api/game/start', (req, res) => {
  const word = getRandomWord();
  const gameId = Math.random().toString(36).substring(7);
  // Temporary debug log for testing
  console.log(`[DEBUG] New game started (${gameId}) - Answer: ${word}`);
  res.json({
    gameId,
    word: word,
    tries: 6
  });
});

app.post('/api/game/guess', (req, res) => {
  const { word, guess } = req.body;

  if (!word || typeof word !== 'string' || word.length !== 5) {
    return res.status(400).json({ error: 'Target word must be 5 letters' });
  }

  if (!guess || typeof guess !== 'string' || guess.length !== 5) {
    return res.status(400).json({ error: 'Guess must be 5 letters' });
  }

  if (!isValidWord(guess)) {
    return res.status(400).json({ error: 'Not in word list' });
  }

  const feedback = getFeedback(guess, word);
  const isCorrect = guess.toUpperCase() === word.toUpperCase();

  res.json({
    feedback,
    isCorrect
  });
});

app.listen(PORT, () => {
  console.log(`Wordle server running on http://localhost:${PORT}`);
});
