import React, { useState, useEffect } from 'react';

function FriendsModal({
  isOpen,
  onClose,
  initialMode = 'create',
  initialRoomCode = '',
  onCreateRoom,
  onJoinRoom,
  busy = false,
  error = ''
}) {
  const [mode, setMode] = useState(initialMode);
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState(initialRoomCode);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setRoomCode(initialRoomCode);
    }
  }, [isOpen, initialMode, initialRoomCode]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (mode === 'create') {
      onCreateRoom(playerName);
    } else {
      onJoinRoom(roomCode, playerName);
    }
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="friends-modal-title">
      <div className="modal-content friends-modal-content">
        <div className="modal-header-row">
          <h2 id="friends-modal-title">Play with Friends</h2>
          <button
            type="button"
            className="modal-close-button"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'create'}
            className={`modal-tab${mode === 'create' ? ' active' : ''}`}
            onClick={() => setMode('create')}
          >
            Create Room
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'join'}
            className={`modal-tab${mode === 'join' ? ' active' : ''}`}
            onClick={() => setMode('join')}
          >
            Join Room
          </button>
        </div>

        <form className="friends-form" onSubmit={handleSubmit}>
          <label className="form-field">
            <span>Your Name</span>
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Enter your nickname"
              maxLength={20}
              autoFocus
              required
            />
          </label>

          {mode === 'join' && (
            <label className="form-field">
              <span>Room ID</span>
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="e.g. AB12CD"
                maxLength={8}
                required
              />
            </label>
          )}

          {error && <div className="form-error">{error}</div>}

          <button type="submit" className="modal-button" disabled={busy}>
            {busy
              ? 'Connecting...'
              : mode === 'create'
                ? 'Create Room'
                : 'Join Room'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default FriendsModal;
