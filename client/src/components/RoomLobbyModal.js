import React from 'react';

function RoomLobbyModal({
  isOpen,
  roomId,
  round = 1,
  isNextRound = false,
  hostId,
  allReady,
  players = [],
  currentPlayerId,
  isHost,
  isReady,
  onToggleReady,
  onStartRound,
  onCopyRoomId,
  onCopyInvite,
  onLeaveRoom
}) {
  if (!isOpen) return null;

  const targetRound = isNextRound ? round + 1 : round;
  const nonHostPlayers = players.filter((p) => p.id !== hostId);
  const readyNonHostCount = nonHostPlayers.filter((p) => p.readyForNextRound).length;

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="lobby-modal-title">
      <div className="modal-content leaderboard-modal-content">
        <div className="lobby-title-row">
          <h2 id="lobby-modal-title">Room {roomId}</h2>
          <button
            type="button"
            className="room-card-icon-btn"
            onClick={onCopyRoomId}
            aria-label="Copy room code"
            title="Copy room code"
          >
            Copy
          </button>
        </div>
        <p className="leaderboard-subtitle">
          Waiting for players to ready up before Round {targetRound}
        </p>

        <div className="leaderboard-section">
          <h3>Players ({players.length})</h3>
          <ul className="leaderboard-list">
            {players.map((player, index) => {
              const isSelf = player.id === currentPlayerId;
              const isPlayerHost = player.id === hostId;

              return (
                <li
                  key={player.id}
                  className={`leaderboard-item lobby-item${isSelf ? ' self' : ''}`}
                >
                  <span className="leaderboard-rank">#{index + 1}</span>
                  <span className="leaderboard-name">
                    {player.name}
                    {isPlayerHost ? ' (Host)' : ''}
                    {isSelf ? ' (You)' : ''}
                  </span>
                  <span
                    className={`leaderboard-ready${
                      isPlayerHost || player.readyForNextRound ? ' ready' : ''
                    }`}
                  >
                    {isPlayerHost
                      ? 'Host'
                      : player.readyForNextRound
                        ? 'Ready ✓'
                        : isNextRound && !player.finished
                          ? 'Playing'
                          : 'Not Ready'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="leaderboard-actions">
          {isHost ? (
            <>
              <button
                type="button"
                className="modal-button"
                onClick={onStartRound}
                disabled={!allReady}
              >
                Start Round {targetRound}
              </button>
              {!allReady && (
                <div className="ready-hint">
                  {players.length < 2
                    ? 'Waiting for at least 1 friend to join...'
                    : `Waiting for players to click Ready (${readyNonHostCount}/${nonHostPlayers.length})`}
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              className={`modal-button${isReady ? ' cancel-ready' : ''}`}
              onClick={() => onToggleReady(!isReady)}
            >
              {isReady ? 'Cancel' : 'Ready'}
            </button>
          )}
          <div className="leaderboard-secondary-actions">
            <button type="button" className="secondary-button" onClick={onCopyInvite}>
              Copy Invite Link
            </button>
            <button type="button" className="secondary-button danger" onClick={onLeaveRoom}>
              Leave Room
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default RoomLobbyModal;
