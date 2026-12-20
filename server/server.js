const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
require('dotenv').config();

const {
  ANSWERS_LIST,
  VALID_GUESSES,
  getRandomWord,
  isValidWord,
  getFeedback
} = require('./wordleEngine');
const { createRoomManager } = require('./roomManager');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Solo REST routes
app.post('/api/game/start', (req, res) => {
  const word = getRandomWord();
  const gameId = Math.random().toString(36).substring(7);
  // Temporary debug log for testing
  console.log(`[DEBUG] New game started (${gameId}) - Answer: ${word}`);
  res.json({
    gameId,
    word,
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

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

const clientBuildPath = path.join(__dirname, '../client/build');
if (fs.existsSync(clientBuildPath)) {
  app.use(express.static(clientBuildPath));

  app.get('/{*splat}', (req, res) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'Not found' });
    }
    return res.sendFile(path.join(clientBuildPath, 'index.html'));
  });
}

function attachSocketHandlers(io, roomManager) {
  function handleLeave(socket) {
    const roomId = socket.data.roomId;
    if (!roomId) return;

    socket.leave(roomId);
    socket.data.roomId = null;

    const leaveRes = roomManager.leaveRoom({ roomId, playerId: socket.id });
    if (leaveRes.roomDeleted) return;

    io.to(roomId).emit('room:state', leaveRes.state);
    io.to(roomId).emit('room:leaderboard', leaveRes.leaderboard);
  }

  io.on('connection', (socket) => {
    socket.on('room:create', (payload = {}, ack) => {
      try {
        if (socket.data.roomId) {
          handleLeave(socket);
        }
        const { hostName, word } = payload;
        const created = roomManager.createRoom({
          hostId: socket.id,
          hostName,
          word
        });
        socket.join(created.roomId);
        socket.data.roomId = created.roomId;

        if (typeof ack === 'function') {
          ack({
            ok: true,
            roomId: created.roomId,
            playerId: socket.id,
            state: created.state
          });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message });
        }
      }
    });

    socket.on('room:join', (payload = {}, ack) => {
      try {
        if (socket.data.roomId) {
          handleLeave(socket);
        }
        const { roomId, playerName } = payload;
        const joined = roomManager.joinRoom({
          roomId,
          playerId: socket.id,
          playerName
        });
        socket.join(joined.roomId);
        socket.data.roomId = joined.roomId;

        io.to(joined.roomId).emit('room:state', joined.state);
        if (typeof ack === 'function') {
          ack({
            ok: true,
            roomId: joined.roomId,
            playerId: socket.id,
            state: joined.state
          });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message });
        }
      }
    });

    socket.on('room:guess', (payload = {}, ack) => {
      try {
        const roomId = payload.roomId || socket.data.roomId;
        const result = roomManager.submitGuess({
          roomId,
          playerId: socket.id,
          guess: payload.guess
        });

        io.to(roomId).emit('room:leaderboard', result.leaderboard);
        if (typeof ack === 'function') {
          ack({ ok: true, result });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message });
        }
      }
    });

    socket.on('room:ready', (payload = {}, ack) => {
      try {
        const roomId = payload.roomId || socket.data.roomId;
        const readyRes = roomManager.setPlayerReady({
          roomId,
          playerId: socket.id,
          ready: payload.ready !== undefined ? payload.ready : true
        });

        io.to(roomId).emit('room:state', readyRes.state);
        io.to(roomId).emit('room:leaderboard', readyRes.leaderboard);
        if (typeof ack === 'function') {
          ack({ ok: true, ...readyRes });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message });
        }
      }
    });

    socket.on('room:nextRoundLobby', (payload = {}, ack) => {
      try {
        const roomId = payload.roomId || socket.data.roomId;
        const lobbyRes = roomManager.enterNextRoundLobby({
          roomId,
          playerId: socket.id
        });

        io.to(roomId).emit('room:state', lobbyRes.state);
        io.to(roomId).emit('room:leaderboard', lobbyRes.leaderboard);
        if (typeof ack === 'function') {
          ack({ ok: true, ...lobbyRes });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message });
        }
      }
    });

    const handleStartRound = (payload = {}, ack) => {
      try {
        const roomId = payload.roomId || socket.data.roomId;
        const nextRes = roomManager.startRoundByHost({
          roomId,
          requesterId: socket.id
        });

        io.to(roomId).emit('room:roundStarted', {
          round: nextRes.round,
          state: nextRes.state
        });
        if (typeof ack === 'function') {
          ack({ ok: true, ...nextRes });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message });
        }
      }
    };

    socket.on('room:startRound', handleStartRound);
    socket.on('room:startNextRound', handleStartRound);

    socket.on('room:leave', (ack) => {
      handleLeave(socket);
      if (typeof ack === 'function') {
        ack({ ok: true });
      }
    });

    socket.on('disconnect', () => {
      handleLeave(socket);
    });
  });
}

function createAppServer() {
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*' }
  });
  const roomManager = createRoomManager();
  attachSocketHandlers(io, roomManager);
  return { httpServer, io, roomManager };
}

if (require.main === module) {
  console.log(`Loaded ${ANSWERS_LIST.length} possible answers`);
  console.log(`Loaded ${VALID_GUESSES.length} valid guesses`);
  const { httpServer } = createAppServer();
  httpServer.listen(PORT, () => {
    console.log(`Wordle server running on http://localhost:${PORT}`);
  });
}

module.exports = { app, createAppServer };
