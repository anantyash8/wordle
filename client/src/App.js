import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import FriendsModal from './components/FriendsModal';
import RoomLobbyModal from './components/RoomLobbyModal';
import LeaderboardModal from './components/LeaderboardModal';
import './index.css';

const THEME_STORAGE_KEY = 'wordle-theme';
const SERVER_URL =
  process.env.REACT_APP_SERVER_URL ||
  (process.env.NODE_ENV === 'production'
    ? window.location.origin
    : 'http://localhost:5000');

function getStoredTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' || saved === 'light' ? saved : null;
  } catch {
    return null;
  }
}

function getSystemTheme() {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function getRoomCodeFromUrl() {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || '').trim().toUpperCase();
}

function App() {
  const [word, setWord] = useState('');
  const [guesses, setGuesses] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [currentGuess, setCurrentGuess] = useState('');
  const [triesLeft, setTriesLeft] = useState(5);
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [toast, setToast] = useState({ message: '', fading: false });
  const [shakeRow, setShakeRow] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [modalMessage, setModalMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [keyboardStates, setKeyboardStates] = useState({});
  const [theme, setTheme] = useState(() => getStoredTheme() || getSystemTheme());

  // Multiplayer state
  const [friendsModalOpen, setFriendsModalOpen] = useState(() => Boolean(getRoomCodeFromUrl()));
  const [friendsModalMode, setFriendsModalMode] = useState(() =>
    getRoomCodeFromUrl() ? 'join' : 'create'
  );
  const [initialRoomCode, setInitialRoomCode] = useState(() => getRoomCodeFromUrl());
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState('');
  const [roomState, setRoomState] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [isReadyForNextRound, setIsReadyForNextRound] = useState(false);
  const [inPostRoundLobby, setInPostRoundLobby] = useState(false);

  const socketRef = useRef(null);
  const toastTimersRef = useRef({ fade: null, clear: null, shake: null, modal: null });

  const clearToastTimers = () => {
    clearTimeout(toastTimersRef.current.fade);
    clearTimeout(toastTimersRef.current.clear);
    clearTimeout(toastTimersRef.current.shake);
    clearTimeout(toastTimersRef.current.modal);
  };

  const showToast = (message, shouldShake = false) => {
    clearToastTimers();
    setToast({ message, fading: false });

    if (shouldShake) {
      setShakeRow(true);
      toastTimersRef.current.shake = setTimeout(() => {
        setShakeRow(false);
      }, 450);
    }

    toastTimersRef.current.fade = setTimeout(() => {
      setToast(prev => (prev.message ? { ...prev, fading: true } : prev));
    }, 1400);

    toastTimersRef.current.clear = setTimeout(() => {
      setToast({ message: '', fading: false });
    }, 1750);
  };

  useEffect(() => clearToastTimers, []);

  // Sync theme to document root and meta theme-color
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', theme === 'dark' ? '#121213' : '#ffffff');
    }
  }, [theme]);

  // Follow OS theme changes when the user has not set a manual preference
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = (e) => {
      if (!getStoredTheme()) {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleSystemThemeChange);
      return () => mediaQuery.removeEventListener('change', handleSystemThemeChange);
    }

    mediaQuery.addListener(handleSystemThemeChange);
    return () => mediaQuery.removeListener(handleSystemThemeChange);
  }, []);

  // Cleanup socket on unmount
  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, []);

  const toggleTheme = (e) => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
    if (e && e.currentTarget) {
      e.currentTarget.blur();
    }
  };

  // Start a new solo game on initial load
  useEffect(() => {
    startNewGame();
  }, []);

  // Setup keyboard event listener
  useEffect(() => {
    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [gameOver, loading, currentGuess, guesses, feedback, word, friendsModalOpen, roomState]);

  const resetBoardForRound = () => {
    setGuesses([]);
    setFeedback([]);
    setCurrentGuess('');
    setTriesLeft(6);
    setGameOver(false);
    setWon(false);
    clearToastTimers();
    setToast({ message: '', fading: false });
    setShakeRow(false);
    setShowModal(false);
    setKeyboardStates({});
    setIsReadyForNextRound(false);
    setInPostRoundLobby(false);
  };

  const startNewGame = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${SERVER_URL}/api/game/start`, {
        method: 'POST'
      });
      const data = await response.json();
      setWord(data.word);
      resetBoardForRound();
    } catch (err) {
      showToast('Unable to connect to server. Please try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  const ensureSocket = () => {
    if (socketRef.current) return socketRef.current;

    const socket = io(SERVER_URL);
    socket.on('room:state', (nextState) => {
      setRoomState(nextState);
      if (nextState && nextState.players) {
        setLeaderboard(nextState.players);
      }
    });

    socket.on('room:leaderboard', (nextLeaderboard) => {
      setLeaderboard(nextLeaderboard || []);
    });

    socket.on('room:roundStarted', (payload) => {
      setWord('');
      resetBoardForRound();
      if (payload && payload.state) {
        setRoomState(payload.state);
        setLeaderboard(payload.state.players || []);
      }
      if (payload && payload.round) {
        showToast(`Round ${payload.round} started!`);
      }
    });

    socketRef.current = socket;
    return socket;
  };

  const syncRoomUrl = (roomId) => {
    if (typeof window === 'undefined' || !window.history) return;
    const url = roomId ? `${window.location.pathname}?room=${roomId}` : window.location.pathname;
    window.history.replaceState({}, '', url);
  };

  const handleCreateRoom = (hostName) => {
    setRoomBusy(true);
    setRoomError('');
    const socket = ensureSocket();

    socket.emit('room:create', { hostName }, (res) => {
      setRoomBusy(false);
      if (!res || !res.ok) {
        setRoomError((res && res.error) || 'Failed to create room');
        return;
      }

      setWord('');
      resetBoardForRound();
      setRoomState(res.state);
      setPlayerId(res.playerId);
      setLeaderboard(res.state.players || []);
      setFriendsModalOpen(false);
      syncRoomUrl(res.roomId);
      showToast(`Room ${res.roomId} created!`);
    });
  };

  const handleJoinRoom = (roomId, playerName) => {
    setRoomBusy(true);
    setRoomError('');
    const socket = ensureSocket();

    socket.emit('room:join', { roomId, playerName }, (res) => {
      setRoomBusy(false);
      if (!res || !res.ok) {
        setRoomError((res && res.error) || 'Failed to join room');
        return;
      }

      setWord('');
      resetBoardForRound();
      setRoomState(res.state);
      setPlayerId(res.playerId);
      setLeaderboard(res.state.players || []);
      setFriendsModalOpen(false);
      syncRoomUrl(res.roomId);
      showToast(`Joined room ${res.roomId}!`);
    });
  };

  const handleLeaveRoom = () => {
    if (socketRef.current) {
      socketRef.current.emit('room:leave', () => {});
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setRoomState(null);
    setPlayerId(null);
    setLeaderboard([]);
    setInPostRoundLobby(false);
    setInitialRoomCode('');
    syncRoomUrl('');
    startNewGame();
  };

  const handleCopyRoomId = async () => {
    if (!roomState) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(roomState.roomId);
      }
      showToast(`Room ID ${roomState.roomId} copied!`);
    } catch {
      showToast(`Room ID: ${roomState.roomId}`);
    }
  };

  const handleCopyInvite = async () => {
    if (!roomState) return;
    const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${roomState.roomId}`;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(inviteUrl);
      }
      showToast('Invite link copied!');
    } catch {
      showToast(`Room ID: ${roomState.roomId}`);
    }
  };

  const handleGoToNextRoundLobby = () => {
    if (!roomState || !socketRef.current) return;

    socketRef.current.emit('room:nextRoundLobby', { roomId: roomState.roomId }, (res) => {
      if (!res || !res.ok) {
        showToast((res && res.error) || 'Unable to enter next round lobby');
        return;
      }
      setShowModal(false);
      setInPostRoundLobby(true);
      setIsReadyForNextRound(Boolean(res.player && res.player.readyForNextRound));
      if (res.state) setRoomState(res.state);
      if (res.leaderboard) setLeaderboard(res.leaderboard);
    });
  };

  const handleToggleReady = (nextReady) => {
    if (!roomState || !socketRef.current) return;

    socketRef.current.emit(
      'room:ready',
      { roomId: roomState.roomId, ready: nextReady },
      (res) => {
        if (!res || !res.ok) {
          showToast((res && res.error) || 'Unable to update ready status');
          return;
        }
        setIsReadyForNextRound(Boolean(nextReady));
        if (res.state) setRoomState(res.state);
        if (res.leaderboard) setLeaderboard(res.leaderboard);
      }
    );
  };

  const handleStartRound = () => {
    if (!roomState || !socketRef.current) return;

    socketRef.current.emit('room:startRound', { roomId: roomState.roomId }, (res) => {
      if (!res || !res.ok) {
        showToast((res && res.error) || 'Waiting for all players to be ready');
      }
    });
  };

  const updateKeyboardStates = (currentGuessText, newFeedback) => {
    const newStates = { ...keyboardStates };
    newFeedback.forEach((status, index) => {
      const letter = currentGuessText[index];
      const statusRank = { green: 3, yellow: 2, grey: 1 };
      if (!newStates[letter] || statusRank[status] > statusRank[newStates[letter]]) {
        newStates[letter] = status;
      }
    });
    setKeyboardStates(newStates);
  };

  const handleGuess = async () => {
    if (currentGuess.length !== 5) {
      showToast('Not enough letters', true);
      return;
    }

    const normalizedGuess = currentGuess.toUpperCase();
    if (guesses.includes(normalizedGuess)) {
      showToast('Already guessed', true);
      return;
    }

    // Multiplayer guess via Socket.IO
    if (roomState && socketRef.current) {
      socketRef.current.emit(
        'room:guess',
        { roomId: roomState.roomId, guess: normalizedGuess },
        (res) => {
          if (!res || !res.ok) {
            showToast((res && res.error) || 'Not in word list', true);
            return;
          }

          const { result } = res;
          const newGuesses = [...guesses, result.guess];
          const newFeedback = [...feedback, result.feedback];

          setGuesses(newGuesses);
          setFeedback(newFeedback);
          updateKeyboardStates(result.guess, result.feedback);
          setCurrentGuess('');
          if (result.leaderboard) {
            setLeaderboard(result.leaderboard);
          }

          if (result.finished) {
            setWon(result.won);
            setGameOver(true);
            if (result.word) {
              setWord(result.word);
            }
            toastTimersRef.current.modal = setTimeout(() => {
              setShowModal(true);
            }, 950);
          } else {
            setTriesLeft(6 - newGuesses.length);
          }
        }
      );
      return;
    }

    // Solo guess via REST API
    try {
      const response = await fetch(`${SERVER_URL}/api/game/guess`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          word: word,
          guess: currentGuess
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        showToast(errData.error || 'Not in word list', true);
        return;
      }

      const data = await response.json();
      const newGuesses = [...guesses, normalizedGuess];
      const newFeedback = [...feedback, data.feedback];

      setGuesses(newGuesses);
      setFeedback(newFeedback);
      updateKeyboardStates(normalizedGuess, data.feedback);
      setCurrentGuess('');

      if (data.isCorrect) {
        setWon(true);
        setGameOver(true);
        setModalMessage(`🎉 You won! The word was "${word.toUpperCase()}"`);
        toastTimersRef.current.modal = setTimeout(() => {
          setShowModal(true);
        }, 950);
      } else if (newGuesses.length >= 6) {
        setGameOver(true);
        setModalMessage(`Game Over! The word was "${word.toUpperCase()}"`);
        toastTimersRef.current.modal = setTimeout(() => {
          setShowModal(true);
        }, 950);
      } else {
        setTriesLeft(6 - newGuesses.length);
      }
    } catch (err) {
      showToast('Unable to submit guess. Please try again.');
    }
  };

  const isLobbyOpen = Boolean(
    roomState && (roomState.status === 'lobby' || !roomState.status || inPostRoundLobby)
  );

  const handleKeyPress = (e) => {
    if (gameOver || loading || friendsModalOpen || isLobbyOpen) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

    if (e.key === 'Enter') {
      handleGuess();
    } else if (e.key === 'Backspace') {
      setCurrentGuess(prev => prev.slice(0, -1));
    } else if (/^[a-zA-Z]$/.test(e.key) && currentGuess.length < 5) {
      setCurrentGuess(prev => (prev + e.key).toUpperCase());
    }
  };

  const handleKeyboardClick = (letter) => {
    if (gameOver || loading || friendsModalOpen || isLobbyOpen) return;

    if (letter === 'Backspace') {
      setCurrentGuess(prev => prev.slice(0, -1));
    } else if (letter === 'Enter') {
      handleGuess();
    } else if (currentGuess.length < 5) {
      setCurrentGuess(prev => prev + letter);
    }
  };

  const handleRestart = () => {
    setShowModal(false);
    startNewGame();
  };

  const renderGuessRow = (guessIndex) => {
    const guess = guesses[guessIndex];
    const feedbackRow = feedback[guessIndex] || [];

    return (
      <div key={guessIndex} className="guess-row">
        {[0, 1, 2, 3, 4].map((letterIndex) => (
          <div
            key={letterIndex}
            className={`letter-box ${feedbackRow[letterIndex] || 'grey'}`}
          >
            {guess ? guess[letterIndex] : ''}
          </div>
        ))}
      </div>
    );
  };

  const renderAllRows = () => {
    const rows = [];
    for (let i = 0; i < 6; i++) {
      if (i < guesses.length) {
        rows.push(renderGuessRow(i));
      } else if (i === guesses.length) {
        rows.push(
          <div key={i} className={`guess-row${shakeRow ? ' shake' : ''}`}>
            {currentGuess.split('').map((letter, letterIndex) => (
              <div key={letterIndex} className="letter-box active">
                {letter}
              </div>
            ))}
            {[...Array(5 - currentGuess.length)].map((_, letterIndex) => (
              <div key={letterIndex + currentGuess.length} className="letter-box empty">
              </div>
            ))}
          </div>
        );
      } else {
        rows.push(
          <div key={i} className="guess-row">
            {[0, 1, 2, 3, 4].map((letterIndex) => (
              <div key={letterIndex} className="letter-box empty">
              </div>
            ))}
          </div>
        );
      }
    }
    return rows;
  };

  const renderKeyboard = () => {
    const rows = [
      ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
      ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
      ['Enter', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'Backspace']
    ];

    return (
      <div className="keyboard">
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className="keyboard-row">
            {rowIndex === 1 && <div className="keyboard-spacer" aria-hidden="true" />}
            {row.map((letter) => {
              const isActionKey = letter === 'Enter' || letter === 'Backspace';
              return (
                <button
                  key={letter}
                  type="button"
                  className={`keyboard-key ${isActionKey ? 'keyboard-key-wide ' : ''}${keyboardStates[letter] || ''}`.trim()}
                  onClick={(e) => {
                    handleKeyboardClick(letter);
                    e.currentTarget.blur();
                  }}
                  disabled={gameOver || loading}
                  aria-label={letter}
                >
                  {letter === 'Backspace' ? (
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
                      <line x1="18" y1="9" x2="12" y2="15" />
                      <line x1="12" y1="9" x2="18" y2="15" />
                    </svg>
                  ) : letter === 'Enter' ? (
                    'ENTER'
                  ) : (
                    letter
                  )}
                </button>
              );
            })}
            {rowIndex === 1 && <div className="keyboard-spacer" aria-hidden="true" />}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="app-container">
      <header className="game-header">
        <div className="header-left" />
        <h1>Wordle</h1>
        <div className="header-actions">
          {roomState ? (
            <button
              type="button"
              className="friends-button leave-header-button"
              onClick={handleLeaveRoom}
            >
              Leave Room
            </button>
          ) : (
            <button
              type="button"
              className="friends-button"
              onClick={(e) => {
                setRoomError('');
                setFriendsModalMode('create');
                setFriendsModalOpen(true);
                e.currentTarget.blur();
              }}
            >
              Play with Friends
            </button>
          )}
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="5" />
                <line x1="12" y1="1" x2="12" y2="3" />
                <line x1="12" y1="21" x2="12" y2="23" />
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                <line x1="1" y1="12" x2="3" y2="12" />
                <line x1="21" y1="12" x2="23" y2="12" />
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
            <span className="theme-toggle-label">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </header>

      {toast.message && (
        <div
          className={`toast-message${toast.fading ? ' fading' : ''}`}
          role="status"
          aria-live="polite"
        >
          {toast.message}
        </div>
      )}

      <main className="game-main">
        <div className="board-container">
          {renderAllRows()}
        </div>
      </main>

      <footer className="keyboard-container">
        {renderKeyboard()}
      </footer>

      <FriendsModal
        isOpen={friendsModalOpen}
        onClose={() => {
          setFriendsModalOpen(false);
          setRoomError('');
          if (!roomState && getRoomCodeFromUrl()) {
            syncRoomUrl('');
          }
        }}
        initialMode={friendsModalMode}
        initialRoomCode={initialRoomCode}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        busy={roomBusy}
        error={roomError}
      />

      <RoomLobbyModal
        isOpen={isLobbyOpen}
        roomId={roomState ? roomState.roomId : ''}
        round={roomState ? roomState.round : 1}
        isNextRound={inPostRoundLobby}
        hostId={roomState ? roomState.hostId : ''}
        allReady={Boolean(roomState && roomState.allReady)}
        players={roomState ? roomState.players : []}
        currentPlayerId={playerId}
        isHost={Boolean(roomState && playerId === roomState.hostId)}
        isReady={isReadyForNextRound}
        onToggleReady={handleToggleReady}
        onStartRound={handleStartRound}
        onCopyRoomId={handleCopyRoomId}
        onCopyInvite={handleCopyInvite}
        onLeaveRoom={handleLeaveRoom}
      />

      {showModal && roomState && !isLobbyOpen ? (
        <LeaderboardModal
          isOpen={showModal}
          won={won}
          revealedWord={word}
          round={roomState.round}
          roomId={roomState.roomId}
          hostId={roomState.hostId}
          players={leaderboard}
          currentPlayerId={playerId}
          onNextRound={handleGoToNextRoundLobby}
          onCopyInvite={handleCopyInvite}
          onLeaveRoom={handleLeaveRoom}
        />
      ) : (
        showModal && (
          <div className="modal">
            <div className="modal-content">
              <h2>{won ? '🎉 You Won!' : '😢 Game Over'}</h2>
              <p>{modalMessage}</p>
              <button className="modal-button" onClick={handleRestart}>
                Play Again
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}

export default App;
