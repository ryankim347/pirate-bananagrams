import PirateAvatar from './PirateAvatar';
import './GameSummary.css';

function GameSummary({ players, playerId }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const winner = sorted[0];
  const currentPlayer = players.find(p => p.id === playerId);
  const currentRank = sorted.findIndex(p => p.id === playerId) + 1;

  const getLongestWord = (player) => {
    if (!player.words || player.words.length === 0) return '-';
    return player.words.reduce((a, b) => a.length >= b.length ? a : b, '');
  };

  const getTotalLetters = (player) => {
    return player.words ? player.words.reduce((sum, w) => sum + w.length, 0) : 0;
  };

  const getRankTitle = (rank) => {
    switch (rank) {
      case 1: return 'Captain';
      case 2: return 'First Mate';
      case 3: return 'Quartermaster';
      default: return 'Deckhand';
    }
  };

  const getRankEmoji = (rank) => {
    switch (rank) {
      case 1: return '👑';
      case 2: return '🥈';
      case 3: return '🥉';
      default: return '⚓';
    }
  };

  return (
    <div className="game-summary">
      <div className="summary-header">
        <h2>Game Over!</h2>
        <div className="winner-announcement">
          {getRankEmoji(1)} <strong>{winner.name}</strong> wins as Captain with {getTotalLetters(winner)} tiles!
        </div>
        {currentPlayer && currentRank > 1 && (
          <div className="your-rank">
            You finished as {getRankTitle(currentRank)} (#{currentRank})
          </div>
        )}
      </div>

      <div className="scoreboard">
        {sorted.map((player, index) => (
          <div
            key={player.id}
            className={`score-row ${player.id === playerId ? 'you' : ''} ${index === 0 ? 'winner' : ''}`}
          >
            <div className="score-rank">
              <span className="rank-emoji">{getRankEmoji(index + 1)}</span>
              <PirateAvatar playerIndex={index} size="small" />
            </div>
            <div className="score-info">
              <div className="score-name">
                {player.name}
                {player.id === playerId && <span className="you-tag">You</span>}
              </div>
              <div className="score-title">{getRankTitle(index + 1)}</div>
            </div>
            <div className="score-stats">
              <div className="stat">
                <span className="stat-value">{player.words?.length || 0}</span>
                <span className="stat-label">words</span>
              </div>
              <div className="stat">
                <span className="stat-value">{getTotalLetters(player)}</span>
                <span className="stat-label">tiles</span>
              </div>
              <div className="stat longest-word">
                <span className="stat-value">{getLongestWord(player)}</span>
                <span className="stat-label">longest</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default GameSummary;
