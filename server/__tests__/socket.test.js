const { io: Client } = require('socket.io-client');
const { createAppServer } = require('../server');

function emitWithAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, resolve);
  });
}

function waitForEvent(socket, event) {
  return new Promise((resolve) => {
    socket.once(event, resolve);
  });
}

describe('Socket.IO multiplayer layer', () => {
  let httpServer;
  let ioServer;
  let baseUrl;
  let clients = [];

  beforeEach(async () => {
    const created = createAppServer();
    httpServer = created.httpServer;
    ioServer = created.io;
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = httpServer.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const c of clients) {
      if (c.connected) c.disconnect();
    }
    clients = [];
    await new Promise((resolve) => ioServer.close(resolve));
  });

  function connectClient() {
    const client = Client(baseUrl, {
      transports: ['websocket'],
      forceNew: true
    });
    clients.push(client);
    return new Promise((resolve) => {
      client.on('connect', () => resolve(client));
    });
  }

  test('supports creating, joining, guessing, live leaderboard, and ready-up next round', async () => {
    const clientA = await connectClient();
    const clientB = await connectClient();

    const createRes = await emitWithAck(clientA, 'room:create', {
      hostName: 'Alice',
      word: 'CRANE'
    });
    expect(createRes.ok).toBe(true);
    expect(createRes.roomId).toMatch(/^[A-Z0-9]{6}$/);
    expect(createRes.state.word).toBeUndefined();

    const stateUpdatePromise = waitForEvent(clientA, 'room:state');
    const joinRes = await emitWithAck(clientB, 'room:join', {
      roomId: createRes.roomId,
      playerName: 'Bob'
    });
    expect(joinRes.ok).toBe(true);
    expect(joinRes.state.players).toHaveLength(2);

    const updatedState = await stateUpdatePromise;
    expect(updatedState.players).toHaveLength(2);
    expect(updatedState.status).toBe('lobby');

    // Bob readies up in lobby, then Alice starts Round 1
    await emitWithAck(clientB, 'room:ready', { roomId: createRes.roomId, ready: true });
    const round1Promise = waitForEvent(clientB, 'room:roundStarted');
    const startR1 = await emitWithAck(clientA, 'room:startRound', { roomId: createRes.roomId });
    expect(startR1.ok).toBe(true);
    await round1Promise;

    // Invalid word returns error ack
    const invalidGuessRes = await emitWithAck(clientB, 'room:guess', {
      roomId: createRes.roomId,
      guess: 'ZZZZZ'
    });
    expect(invalidGuessRes.ok).toBe(false);
    expect(invalidGuessRes.error).toBe('Not in word list');

    // Bob solves and Alice receives live leaderboard update
    const leaderboardPromise = waitForEvent(clientA, 'room:leaderboard');
    const bobWinRes = await emitWithAck(clientB, 'room:guess', {
      roomId: createRes.roomId,
      guess: 'CRANE'
    });
    expect(bobWinRes.ok).toBe(true);
    expect(bobWinRes.result.won).toBe(true);
    expect(bobWinRes.result.word).toBe('CRANE');

    const leaderboardAfterBob = await leaderboardPromise;
    expect(leaderboardAfterBob[0].name).toBe('Bob');
    expect(leaderboardAfterBob[0].finished).toBe(true);

    // Alice solves too
    const aliceWinRes = await emitWithAck(clientA, 'room:guess', {
      roomId: createRes.roomId,
      guess: 'CRANE'
    });
    expect(aliceWinRes.ok).toBe(true);

    // Host (Alice) cannot start next round before Bob is ready
    const prematureStart = await emitWithAck(clientA, 'room:startNextRound', {
      roomId: createRes.roomId
    });
    expect(prematureStart.ok).toBe(false);

    // Bob clicks Next Round -> enters lobby already marked Ready; Alice enters lobby too and starts Round 2
    const readyB = await emitWithAck(clientB, 'room:nextRoundLobby', {
      roomId: createRes.roomId
    });
    expect(readyB.ok).toBe(true);
    expect(readyB.allReady).toBe(true);
    expect(readyB.player.inLobby).toBe(true);
    expect(readyB.player.readyForNextRound).toBe(true);

    await emitWithAck(clientA, 'room:nextRoundLobby', {
      roomId: createRes.roomId
    });

    const nextRoundPromise = waitForEvent(clientB, 'room:roundStarted');
    const startRes = await emitWithAck(clientA, 'room:startNextRound', {
      roomId: createRes.roomId
    });
    expect(startRes.ok).toBe(true);

    const nextRoundPayload = await nextRoundPromise;
    expect(nextRoundPayload.round).toBe(2);
    expect(nextRoundPayload.state.players).toHaveLength(2);
    expect(nextRoundPayload.state.word).toBeUndefined();
  });
});
