# Wordle Game

A modern Wordle game built with React and Node.js. Guess the 5-letter word in 5 tries with real-time feedback.

## Features

- ✅ 5 tries to guess the word
- 🎨 Color-coded feedback (Green = correct position, Yellow = wrong position, Grey = not in word)
- 🔄 Auto-restart with popup after game ends (win or lose)
- 📱 Responsive design with beautiful UI
- ⚡ Real-time validation
- 🎮 Smooth animations and transitions

## Setup & Installation

### Prerequisites
- Node.js (v14 or higher)
- npm

### 1. Install Dependencies

From the root directory:
```bash
npm install-all
```

This will install both server and client dependencies.

### 2. Run the Application

**Option A: Run both server and client simultaneously**
```bash
npm run dev
```

**Option B: Run separately in different terminals**

Terminal 1 - Start the backend server:
```bash
npm run server
```

Terminal 2 - Start the frontend:
```bash
npm run client
```

The application will start:
- **Backend Server**: http://localhost:5000
- **Frontend**: http://localhost:3000

## How to Play

1. The game randomly selects a 5-letter word
2. You have 5 tries to guess the word
3. Enter your guess and click "Guess" or press Enter
4. Color feedback:
   - 🟩 **Green**: Letter is in the correct position
   - 🟨 **Yellow**: Letter is in the word but wrong position
   - ⬜ **Grey**: Letter is not in the word
5. Win by guessing the word correctly
6. After game ends (win or lose), a popup appears asking to play again

## Project Structure

```
wordle_making/
├── server/
│   └── server.js          # Express API backend
├── client/
│   ├── public/
│   │   └── index.html     # HTML entry point
│   └── src/
│       ├── App.js         # Main React component
│       ├── index.js       # React DOM render
│       └── index.css      # Styling
├── package.json           # Root package.json
└── README.md             # This file
```

## API Endpoints

### POST `/api/game/start`
Starts a new game and returns a random word.

**Response:**
```json
{
  "gameId": "abc123",
  "word": "REACT",
  "tries": 5
}
```

### POST `/api/game/guess`
Submits a guess and returns feedback.

**Request:**
```json
{
  "word": "REACT",
  "guess": "STONE"
}
```

**Response:**
```json
{
  "feedback": ["grey", "grey", "yellow", "green", "grey"],
  "isCorrect": false
}
```

## Game Rules

- Valid words are common 5-letter English words
- Each letter in a guess counts only once for yellow/green feedback
- Invalid words will show an error message
- The game automatically restarts after winning or running out of tries

## Troubleshooting

**"Failed to start game" error:**
- Make sure the backend server is running on port 5000
- Run `npm run server` in a separate terminal

**Frontend not loading:**
- Ensure the backend is running first
- Check that port 3000 is not in use
- Clear browser cache and try again

**Word not in word list:**
- Only valid English 5-letter words are accepted
- Try common words like: REACT, WATER, ABOUT, SMILE, etc.

## Technologies Used

- **Frontend**: React 18, CSS3
- **Backend**: Node.js, Express
- **Styling**: Custom CSS with gradients and animations
- **Communication**: REST API with CORS

## License

MIT

## Author

Created with ❤️ for Wordle lovers
