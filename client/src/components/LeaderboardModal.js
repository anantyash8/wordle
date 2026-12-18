import React from 'react';

function LeaderboardModal({
  isOpen,
  won,
  revealedWord,
  round,
  roomId,
  hostId,
  players = [],
  currentPlayerId,
  onNextRound,
  onCopyInvite,
  onLeaveRoom
}) {
  if (!isOpen) return null;

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="leaderboard-title">
      <div className="modal-content leaderboard-modal-content">
        <h2 id="leaderboard-title">{won ? '🎉 You Won!' : '😢 Round Over'}</h2>
        <p className="leaderboard-subtitle">
          Round {round} · Word was <strong>{revealedWord}</strong> · Room <strong>{roomId}</strong>
        </p>

        <div className="leaderboard-section">
          <h3>Leaderboard</h3>
          <ul className="leaderboard-list">
            {players.map((player, index) => {
              const isSelf = player.id === currentPlayerId;
              const isPlayerHost = player.id === hostId;
              const statusLabel = !player.finished
                ? `Playing (${player.guessesUsed}/6)`
                : player.won
                  ? `${player.guessesUsed}/6`
                  : 'X/6';

              return (
                <li
                  key={player.id}
                  className={`leaderboard-item${isSelf ? ' self' : ''}`}
                >
                  <span className="leaderboard-rank">#{index + 1}</span>
                  <span className="leaderboard-name">
                    {player.name}
                    {isPlayerHost ? ' (Host)' : ''}
                    {isSelf ? ' (You)' : ''}
                  </span>
                  <span className="leaderboard-status">{statusLabel}</span>
                  <span className="leaderboard-score">{player.score}</span>
                  <span
                    className={`leaderboard-ready${
                      isPlayerHost || player.readyForNextRound ? ' ready' : ''
                    }`}
                  >
                    {isPlayerHost
                      ? 'Host'
                      : player.readyForNextRound
                        ? 'Ready ✓'
                        : 'Not Ready'}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="leaderboard-actions">
          <button type="button" className="modal-button" onClick={onNextRound}>
            Next Round
          </button>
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

export default LeaderboardModal;
