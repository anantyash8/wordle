import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import App from '../App';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mockHandlers = {};
const mockSocket = {
  on: jest.fn((event, cb) => {
    mockHandlers[event] = cb;
  }),
  off: jest.fn((event) => {
    delete mockHandlers[event];
  }),
  emit: jest.fn(),
  disconnect: jest.fn()
};

jest.mock('socket.io-client', () => ({
  io: jest.fn(() => mockSocket)
}));

function setNativeInputValue(input, value) {
  const valueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  ).set;
  valueSetter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('Multiplayer Wordle UI', () => {
  let container;
  let root;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(mockHandlers).forEach((k) => delete mockHandlers[k]);
    io.mockImplementation(() => mockSocket);
    mockSocket.on.mockImplementation((event, cb) => {
      mockHandlers[event] = cb;
    });
    mockSocket.off.mockImplementation((event) => {
      delete mockHandlers[event];
    });
    window.history.pushState({}, '', '/');

    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ gameId: 'solo1', word: 'CRANE', tries: 6 })
      })
    );

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    container = null;
  });

  test('renders solo Wordle by default with Play with Friends button next to theme toggle', async () => {
    await act(async () => {
      root.render(<App />);
    });
    await flushPromises();

    const friendsBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      /play with friends/i.test(b.textContent)
    );
    const themeBtn = container.querySelector('.theme-toggle');

    expect(friendsBtn).toBeTruthy();
    expect(themeBtn).toBeTruthy();
  });

  test('auto-opens Join Room modal pre-filled when ?room=AB12CD is in URL', async () => {
    window.history.pushState({}, '', '/?room=AB12CD');
    await act(async () => {
      root.render(<App />);
    });
    await flushPromises();

    const inputs = container.querySelectorAll('.friends-form input');
    expect(inputs.length).toBe(2);
    expect(inputs[1].value).toBe('AB12CD');
  });

  test('creates a room, shows lobby popup until host starts Round 1, then leaderboard -> Next Round -> lobby with ready status', async () => {
    jest.useFakeTimers();

    mockSocket.emit.mockImplementation((event, payload, ack) => {
      if (event === 'room:create') {
        ack({
          ok: true,
          roomId: 'AB12CD',
          playerId: 'p1',
          state: {
            roomId: 'AB12CD',
            hostId: 'p1',
            status: 'lobby',
            round: 1,
            allReady: false,
            players: [
              {
                id: 'p1',
                name: 'Alice',
                won: false,
                finished: false,
                guessesUsed: 0,
                score: 0,
                readyForNextRound: false
              },
              {
                id: 'p2',
                name: 'Bob',
                won: false,
                finished: false,
                guessesUsed: 0,
                score: 0,
                readyForNextRound: false
              }
            ]
          }
        });
      } else if (event === 'room:startRound') {
        ack({ ok: true, round: 1 });
        mockHandlers['room:roundStarted']({
          round: 1,
          state: {
            roomId: 'AB12CD',
            hostId: 'p1',
            status: 'playing',
            round: 1,
            allReady: false,
            players: [
              {
                id: 'p1',
                name: 'Alice',
                won: false,
                finished: false,
                guessesUsed: 0,
                score: 0,
                readyForNextRound: false
              },
              {
                id: 'p2',
                name: 'Bob',
                won: false,
                finished: false,
                guessesUsed: 0,
                score: 0,
                readyForNextRound: false
              }
            ]
          }
        });
      } else if (event === 'room:guess') {
        ack({
          ok: true,
          result: {
            guess: 'CRANE',
            feedback: ['green', 'green', 'green', 'green', 'green'],
            isCorrect: true,
            finished: true,
            won: true,
            score: 600,
            word: 'CRANE',
            leaderboard: [
              {
                id: 'p1',
                name: 'Alice',
                won: true,
                finished: true,
                guessesUsed: 1,
                score: 600,
                readyForNextRound: false
              },
              {
                id: 'p2',
                name: 'Bob',
                won: false,
                finished: false,
                guessesUsed: 2,
                score: 0,
                readyForNextRound: false
              }
            ]
          }
        });
      } else if (event === 'room:nextRoundLobby') {
        ack({
          ok: true,
          player: { id: 'p1', name: 'Alice', inLobby: true, readyForNextRound: false },
          state: {
            roomId: 'AB12CD',
            hostId: 'p1',
            status: 'playing',
            round: 1,
            allReady: true,
            players: [
              {
                id: 'p1',
                name: 'Alice',
                won: true,
                finished: true,
                guessesUsed: 1,
                score: 600,
                readyForNextRound: false,
                inLobby: true
              },
              {
                id: 'p2',
                name: 'Bob',
                won: true,
                finished: true,
                guessesUsed: 2,
                score: 500,
                readyForNextRound: true,
                inLobby: true
              }
            ]
          }
        });
      }
    });

    await act(async () => {
      root.render(<App />);
    });
    await flushPromises();

    const friendsBtn = container.querySelector('.friends-button');
    await act(async () => {
      friendsBtn.click();
    });

    const nameInput = container.querySelector('.friends-form input');
    await act(async () => {
      setNativeInputValue(nameInput, 'Alice');
    });

    const submitBtn = container.querySelector('.friends-form button[type="submit"]');
    await act(async () => {
      submitBtn.click();
    });

    expect(container.querySelector('.room-card')).toBeNull();
    expect(container.textContent).toContain('Room AB12CD');
    expect(container.textContent).toContain('#1');
    expect(container.textContent).toContain('Alice (Host) (You)');
    expect(container.textContent).toContain('#2');
    expect(container.textContent).toContain('Bob');
    expect(container.textContent).toContain('Not Ready');

    const startRound1Btn = Array.from(container.querySelectorAll('button')).find((b) =>
      /start round 1/i.test(b.textContent)
    );
    expect(startRound1Btn).toBeTruthy();
    expect(startRound1Btn.disabled).toBe(true);

    // Bob readies up -> Start Round 1 becomes enabled
    await act(async () => {
      mockHandlers['room:state']({
        roomId: 'AB12CD',
        hostId: 'p1',
        status: 'lobby',
        round: 1,
        allReady: true,
        players: [
          {
            id: 'p1',
            name: 'Alice',
            won: false,
            finished: false,
            guessesUsed: 0,
            score: 0,
            readyForNextRound: false
          },
          {
            id: 'p2',
            name: 'Bob',
            won: false,
            finished: false,
            guessesUsed: 0,
            score: 0,
            readyForNextRound: true
          }
        ]
      });
    });

    expect(startRound1Btn.disabled).toBe(false);

    // Host starts Round 1 -> lobby modal closes and gameplay begins
    await act(async () => {
      startRound1Btn.click();
    });

    expect(container.querySelector('#lobby-modal-title')).toBeNull();

    for (const ch of ['C', 'R', 'A', 'N', 'E']) {
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ch }));
      });
    }
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    });

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(container.textContent).toContain('Leaderboard');
    expect(container.textContent).toContain('600');

    // Click Next Round on leaderboard -> moves to Lobby Popup for Round 2
    const nextRoundBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      /^next round$/i.test(b.textContent)
    );
    expect(nextRoundBtn).toBeTruthy();

    await act(async () => {
      nextRoundBtn.click();
    });

    expect(container.querySelector('#lobby-modal-title')).toBeTruthy();
    expect(container.textContent).toContain('Start Round 2');
    expect(container.textContent).toContain('Ready ✓');

    jest.useRealTimers();
  });
});
