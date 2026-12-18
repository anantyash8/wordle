const { getRandomWord, isValidWord, getFeedback } = require('./wordleEngine');
const { calculateScore } = require('./scoring');

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomId(existingRooms) {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existingRooms.has(code)) {
      return code;
    }
  }
  throw new Error('Unable to generate unique room ID');
}

function createPlayerState(id, name, inLobby = true) {
  return {
    id,
    name: name.trim(),
    guesses: [],
    feedback: [],
    won: false,
    finished: false,
    finishedAt: null,
    timeTakenMs: null,
    score: 0,
    readyForNextRound: false,
    inLobby
  };
}

function sanitizePlayerForLeaderboard(player) {
  return {
    id: player.id,
    name: player.name,
    won: player.won,
    finished: player.finished,
    guessesUsed: player.guesses.length,
    timeTakenMs: player.timeTakenMs,
    score: player.score,
    readyForNextRound: player.readyForNextRound,
    inLobby: player.inLobby
  };
}

function createRoomManager() {
  const rooms = new Map();

  function getLeaderboard(roomId) {
    const room = rooms.get(roomId);
    if (!room) throw new Error('Room not found');

    return Array.from(room.players.values())
      .map(sanitizePlayerForLeaderboard)
      .sort((a, b) => {
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        if (b.score !== a.score) return b.score - a.score;
        if (a.won !== b.won) return a.won ? -1 : 1;
        if (a.guessesUsed !== b.guessesUsed) return a.guessesUsed - b.guessesUsed;
        const aTime = a.timeTakenMs ?? Number.MAX_SAFE_INTEGER;
        const bTime = b.timeTakenMs ?? Number.MAX_SAFE_INTEGER;
        if (aTime !== bTime) return aTime - bTime;
        return a.name.localeCompare(b.name);
      });
  }

  function areNonHostPlayersReady(room) {
    if (room.players.size < 2) {
      return false;
    }
    for (const player of room.players.values()) {
      if (player.id !== room.hostId && !player.readyForNextRound) {
        return false;
      }
    }
    return true;
  }

  function getPublicState(room) {
    return {
      roomId: room.roomId,
      hostId: room.hostId,
      status: room.status,
      round: room.round,
      startedAt: room.startedAt,
      allReady: areNonHostPlayersReady(room),
      players: getLeaderboard(room.roomId)
    };
  }

  function startNewRound(room, nextWord) {
    if (room.status === 'lobby') {
      room.status = 'playing';
      if (nextWord) {
        room.word = nextWord.toUpperCase();
      }
    } else {
      room.round += 1;
      room.word = (nextWord || getRandomWord()).toUpperCase();
    }
    room.startedAt = Date.now();
    for (const player of room.players.values()) {
      player.guesses = [];
      player.feedback = [];
      player.won = false;
      player.finished = false;
      player.finishedAt = null;
      player.timeTakenMs = null;
      player.score = 0;
      player.readyForNextRound = false;
      player.inLobby = false;
    }
  }

  function createRoom({ hostId, hostName, word } = {}) {
    if (!hostName || !hostName.trim()) {
      throw new Error('Player name is required');
    }

    const roomId = generateRoomId(rooms);
    const chosenWord = (word || getRandomWord()).toUpperCase();
    const player = createPlayerState(hostId, hostName);
    const room = {
      roomId,
      hostId,
      status: 'lobby',
      word: chosenWord,
      round: 1,
      startedAt: Date.now(),
      players: new Map([[hostId, player]])
    };

    rooms.set(roomId, room);
    return {
      roomId,
      player,
      state: getPublicState(room)
    };
  }

  function joinRoom({ roomId, playerId, playerName }) {
    const normalizedRoomId = (roomId || '').trim().toUpperCase();
    const room = rooms.get(normalizedRoomId);
    if (!room) {
      throw new Error('Room not found');
    }

    const trimmedName = (playerName || '').trim();
    if (!trimmedName) {
      throw new Error('Player name is required');
    }

    const lowerName = trimmedName.toLowerCase();
    for (const existing of room.players.values()) {
      if (existing.name.toLowerCase() === lowerName) {
        throw new Error('Name already taken in this room');
      }
    }

    const player = createPlayerState(playerId, trimmedName, room.status === 'lobby');
    room.players.set(playerId, player);

    return {
      roomId: normalizedRoomId,
      player,
      state: getPublicState(room)
    };
  }

  function submitGuess({ roomId, playerId, guess, now }) {
    const normalizedRoomId = (roomId || '').trim().toUpperCase();
    const room = rooms.get(normalizedRoomId);
    if (!room) throw new Error('Room not found');

    const player = room.players.get(playerId);
    if (!player) throw new Error('Player not in room');

    if (room.status !== 'playing') {
      throw new Error('Game has not started yet');
    }

    if (player.finished) {
      throw new Error('Round already finished');
    }

    if (!guess || typeof guess !== 'string' || guess.trim().length !== 5) {
      throw new Error('Guess must be 5 letters');
    }

    const normalizedGuess = guess.trim().toUpperCase();
    if (!isValidWord(normalizedGuess)) {
      throw new Error('Not in word list');
    }

    if (player.guesses.includes(normalizedGuess)) {
      throw new Error('Already guessed');
    }

    const feedback = getFeedback(normalizedGuess, room.word);
    const isCorrect = normalizedGuess === room.word;
    player.guesses.push(normalizedGuess);
    player.feedback.push(feedback);

    if (isCorrect || player.guesses.length >= 6) {
      player.finished = true;
      player.won = isCorrect;
      player.finishedAt = now || Date.now();
      player.timeTakenMs = Math.max(0, player.finishedAt - room.startedAt);
      player.score = calculateScore({
        won: player.won,
        guessesUsed: player.guesses.length,
        timeTakenMs: player.timeTakenMs
      });
    }

    return {
      guess: normalizedGuess,
      feedback,
      isCorrect,
      finished: player.finished,
      won: player.won,
      score: player.score,
      word: player.finished ? room.word : undefined,
      leaderboard: getLeaderboard(normalizedRoomId)
    };
  }

  function setPlayerReady({ roomId, playerId, ready = true }) {
    const normalizedRoomId = (roomId || '').trim().toUpperCase();
    const room = rooms.get(normalizedRoomId);
    if (!room) throw new Error('Room not found');

    const player = room.players.get(playerId);
    if (!player) throw new Error('Player not in room');

    if (room.status === 'playing' && !player.finished) {
      throw new Error('Finish the current round before readying up');
    }

    player.readyForNextRound = Boolean(ready);

    return {
      allReady: areNonHostPlayersReady(room),
      round: room.round,
      state: getPublicState(room),
      leaderboard: getLeaderboard(normalizedRoomId)
    };
  }

  function enterNextRoundLobby({ roomId, playerId }) {
    const normalizedRoomId = (roomId || '').trim().toUpperCase();
    const room = rooms.get(normalizedRoomId);
    if (!room) throw new Error('Room not found');

    const player = room.players.get(playerId);
    if (!player) throw new Error('Player not in room');

    if (room.status === 'playing' && !player.finished) {
      throw new Error('Finish the current round before moving to the next round');
    }

    player.inLobby = true;
    if (playerId !== room.hostId) {
      player.readyForNextRound = true;
    }

    return {
      player: sanitizePlayerForLeaderboard(player),
      allReady: areNonHostPlayersReady(room),
      round: room.round,
      state: getPublicState(room),
      leaderboard: getLeaderboard(normalizedRoomId)
    };
  }

  function startRoundByHost({ roomId, requesterId, nextWord }) {
    const normalizedRoomId = (roomId || '').trim().toUpperCase();
    const room = rooms.get(normalizedRoomId);
    if (!room) throw new Error('Room not found');

    if (room.hostId !== requesterId) {
      throw new Error('Only the host can start the round');
    }

    if (room.players.size < 2) {
      throw new Error('Need at least 2 players to start');
    }

    if (!areNonHostPlayersReady(room)) {
      throw new Error('Waiting for all players to be ready');
    }

    startNewRound(room, nextWord);

    return {
      round: room.round,
      state: getPublicState(room),
      leaderboard: getLeaderboard(normalizedRoomId)
    };
  }

  function leaveRoom({ roomId, playerId }) {
    const normalizedRoomId = (roomId || '').trim().toUpperCase();
    const room = rooms.get(normalizedRoomId);
    if (!room) {
      return { roomDeleted: true };
    }

    room.players.delete(playerId);

    if (room.players.size === 0) {
      rooms.delete(normalizedRoomId);
      return { roomDeleted: true };
    }

    if (room.hostId === playerId) {
      room.hostId = room.players.keys().next().value;
    }

    return {
      roomDeleted: false,
      allReady: areNonHostPlayersReady(room),
      round: room.round,
      state: getPublicState(room),
      leaderboard: getLeaderboard(normalizedRoomId)
    };
  }

  function getRoomWord(roomId) {
    const room = rooms.get((roomId || '').trim().toUpperCase());
    return room ? room.word : null;
  }

  return {
    createRoom,
    joinRoom,
    submitGuess,
    getLeaderboard,
    setPlayerReady,
    enterNextRoundLobby,
    startRoundByHost,
    leaveRoom,
    getRoomWord
  };
}

module.exports = { createRoomManager };
