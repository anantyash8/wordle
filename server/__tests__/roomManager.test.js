const { createRoomManager } = require('../roomManager');

describe('roomManager', () => {
  test('creates a room in lobby state with a 6-char ID and hides the secret word', () => {
    const manager = createRoomManager();
    const { roomId, state } = manager.createRoom({
      hostId: 'p1',
      hostName: 'Alice',
      word: 'CRANE'
    });

    expect(roomId).toMatch(/^[A-Z0-9]{6}$/);
    expect(state.roomId).toBe(roomId);
    expect(state.status).toBe('lobby');
    expect(state.word).toBeUndefined();
    expect(state.round).toBe(1);
    expect(state.players).toHaveLength(1);
    expect(state.players[0].name).toBe('Alice');
  });

  test('requires lobby ready-up and host start before guessing, then shares the same secret word', () => {
    const manager = createRoomManager();
    const { roomId } = manager.createRoom({
      hostId: 'p1',
      hostName: 'Alice',
      word: 'CRANE'
    });

    const j2 = manager.joinRoom({ roomId, playerId: 'p2', playerName: 'Bob' });
    const j3 = manager.joinRoom({ roomId, playerId: 'p3', playerName: 'Charlie' });

    expect(j2.state.players).toHaveLength(2);
    expect(j3.state.players).toHaveLength(3);
    expect(j3.state.word).toBeUndefined();

    // Cannot guess while in lobby
    expect(() =>
      manager.submitGuess({ roomId, playerId: 'p1', guess: 'CRATE' })
    ).toThrow('Game has not started yet');

    // Non-host players ready up (and can toggle cancel)
    const readyBob = manager.setPlayerReady({ roomId, playerId: 'p2', ready: true });
    expect(readyBob.allReady).toBe(false);
    manager.setPlayerReady({ roomId, playerId: 'p2', ready: false });
    expect(manager.getLeaderboard(roomId).find(p => p.id === 'p2').readyForNextRound).toBe(false);

    manager.setPlayerReady({ roomId, playerId: 'p2', ready: true });
    const readyCharlie = manager.setPlayerReady({ roomId, playerId: 'p3', ready: true });
    expect(readyCharlie.allReady).toBe(true);

    // Host starts Round 1
    const started = manager.startRoundByHost({ roomId, requesterId: 'p1' });
    expect(started.state.status).toBe('playing');
    expect(started.round).toBe(1);

    // Both Alice and Bob get identical feedback for the same guess against the shared word
    const r1 = manager.submitGuess({ roomId, playerId: 'p1', guess: 'CRATE' });
    const r2 = manager.submitGuess({ roomId, playerId: 'p2', guess: 'CRATE' });
    expect(r1.feedback).toEqual(['green', 'green', 'green', 'grey', 'green']);
    expect(r2.feedback).toEqual(['green', 'green', 'green', 'grey', 'green']);
    expect(r1.word).toBeUndefined();
  });

  test('rejects unknown room, duplicate player name, invalid word, and duplicate guess', () => {
    const manager = createRoomManager();
    expect(() =>
      manager.joinRoom({ roomId: 'NOPE99', playerId: 'p2', playerName: 'Bob' })
    ).toThrow('Room not found');

    const { roomId } = manager.createRoom({
      hostId: 'p1',
      hostName: 'Alice',
      word: 'CRANE'
    });

    // Cannot start alone before a friend joins
    expect(() =>
      manager.startRoundByHost({ roomId, requesterId: 'p1' })
    ).toThrow('Need at least 2 players to start');

    expect(() =>
      manager.joinRoom({ roomId, playerId: 'p2', playerName: 'alice' })
    ).toThrow('Name already taken in this room');

    manager.joinRoom({ roomId, playerId: 'p2', playerName: 'Bob' });
    manager.setPlayerReady({ roomId, playerId: 'p2', ready: true });
    manager.startRoundByHost({ roomId, requesterId: 'p1' });

    expect(() =>
      manager.submitGuess({ roomId, playerId: 'p1', guess: 'ZZZZZ' })
    ).toThrow('Not in word list');

    manager.submitGuess({ roomId, playerId: 'p1', guess: 'SLATE' });
    expect(() =>
      manager.submitGuess({ roomId, playerId: 'p1', guess: 'SLATE' })
    ).toThrow('Already guessed');
  });

  test('reveals word only when a player finishes and sorts leaderboard by score', () => {
    const manager = createRoomManager();
    const { roomId } = manager.createRoom({
      hostId: 'p1',
      hostName: 'Alice',
      word: 'CRANE'
    });
    manager.joinRoom({ roomId, playerId: 'p2', playerName: 'Bob' });
    manager.setPlayerReady({ roomId, playerId: 'p2', ready: true });
    manager.startRoundByHost({ roomId, requesterId: 'p1' });

    // Bob solves in 1 guess
    const bobWin = manager.submitGuess({ roomId, playerId: 'p2', guess: 'CRANE' });
    expect(bobWin.finished).toBe(true);
    expect(bobWin.won).toBe(true);
    expect(bobWin.word).toBe('CRANE');

    // Alice solves in 2 guesses
    manager.submitGuess({ roomId, playerId: 'p1', guess: 'SLATE' });
    const aliceWin = manager.submitGuess({ roomId, playerId: 'p1', guess: 'CRANE' });
    expect(aliceWin.finished).toBe(true);

    const leaderboard = manager.getLeaderboard(roomId);
    expect(leaderboard.map(p => p.name)).toEqual(['Bob', 'Alice']);
    expect(leaderboard[0].score).toBeGreaterThan(leaderboard[1].score);
  });

  test('moves finished players to lobby as ready on nextRound, blocks host start until all friends ready, and transfers host on leave', () => {
    const manager = createRoomManager();
    const { roomId, state } = manager.createRoom({
      hostId: 'p1',
      hostName: 'Alice',
      word: 'CRANE'
    });
    expect(state.hostId).toBe('p1');

    manager.joinRoom({ roomId, playerId: 'p2', playerName: 'Bob' });
    manager.joinRoom({ roomId, playerId: 'p3', playerName: 'Charlie' });
    manager.setPlayerReady({ roomId, playerId: 'p2', ready: true });
    manager.setPlayerReady({ roomId, playerId: 'p3', ready: true });
    manager.startRoundByHost({ roomId, requesterId: 'p1' });

    manager.submitGuess({ roomId, playerId: 'p1', guess: 'CRANE' });
    manager.submitGuess({ roomId, playerId: 'p2', guess: 'CRANE' });
    manager.submitGuess({ roomId, playerId: 'p3', guess: 'CRANE' });

    // Host clicks Next Round -> enters lobby, cannot start while Bob and Charlie haven't clicked Next Round / Ready
    const hostLobby = manager.enterNextRoundLobby({ roomId, playerId: 'p1' });
    expect(hostLobby.player.inLobby).toBe(true);
    expect(() =>
      manager.startRoundByHost({ roomId, requesterId: 'p1', nextWord: 'SLATE' })
    ).toThrow('Waiting for all players to be ready');

    // Bob clicks Next Round -> moves to lobby with readyForNextRound = true
    const bobLobby = manager.enterNextRoundLobby({ roomId, playerId: 'p2' });
    expect(bobLobby.player.inLobby).toBe(true);
    expect(bobLobby.player.readyForNextRound).toBe(true);

    // Non-host cannot start next round
    expect(() =>
      manager.startRoundByHost({ roomId, requesterId: 'p2', nextWord: 'SLATE' })
    ).toThrow('Only the host can start the round');

    // If unready player (Charlie) leaves, all remaining non-host players (Bob) are ready
    const leaveCharlie = manager.leaveRoom({ roomId, playerId: 'p3' });
    expect(leaveCharlie.roomDeleted).toBe(false);
    expect(leaveCharlie.allReady).toBe(true);

    // Host starts next round explicitly
    const nextRound = manager.startRoundByHost({
      roomId,
      requesterId: 'p1',
      nextWord: 'SLATE'
    });
    expect(nextRound.round).toBe(2);
    expect(nextRound.state.players).toHaveLength(2);
    expect(nextRound.state.players.every(p => !p.readyForNextRound && !p.inLobby)).toBe(true);

    // Verify new word is SLATE
    const newGuess = manager.submitGuess({ roomId, playerId: 'p1', guess: 'SLATE' });
    expect(newGuess.isCorrect).toBe(true);
    expect(newGuess.word).toBe('SLATE');

    // If host leaves, host transfers to Bob
    const hostLeave = manager.leaveRoom({ roomId, playerId: 'p1' });
    expect(hostLeave.state.hostId).toBe('p2');
  });
});
