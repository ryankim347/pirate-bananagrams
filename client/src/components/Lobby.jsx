import { useState } from 'react';
import './Lobby.css';

function Lobby({ onCreateRoom, onJoinRoom, connected }) {
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [reduceVowels, setReduceVowels] = useState(false);
  const [mode, setMode] = useState('snatch'); // 'snatch' | 'duel'
  const [targetBananas, setTargetBananas] = useState(10);
  const [isJoining, setIsJoining] = useState(false);

  const handleCreateRoom = (e) => {
    e.preventDefault();
    if (playerName.trim() && connected) {
      onCreateRoom(playerName.trim(), {
        reduceVowels,
        mode,
        targetBananas: Number(targetBananas) || 10,
      });
    }
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    if (playerName.trim() && roomCode.trim() && connected) {
      onJoinRoom(roomCode.trim(), playerName.trim());
    }
  };

  return (
    <div className="lobby">
      <div className="lobby-card">
        <h2>Welcome to Pirate Bananagrams!</h2>
        <p className="lobby-description">
          A fast-paced multiplayer word game. Play classic Snatch or challenge a friend to a Bananagrams Duel.
        </p>

        <div className="name-input-section">
          <label htmlFor="playerName">Your Name</label>
          <input
            id="playerName"
            type="text"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Enter your name"
            maxLength={20}
            disabled={!connected}
          />
        </div>

        {!isJoining ? (
          <div className="create-room-section">
            <h3>Create a New Game</h3>

            <div className="mode-selector">
              <label className={`mode-option ${mode === 'snatch' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="mode"
                  value="snatch"
                  checked={mode === 'snatch'}
                  onChange={() => setMode('snatch')}
                  disabled={!connected}
                />
                <div className="mode-option-body">
                  <span className="mode-option-title">🏴‍☠️ Classic Snatch</span>
                  <span className="mode-option-desc">
                    2–8 players flip tiles, claim words and steal from each other.
                  </span>
                </div>
              </label>
              <label className={`mode-option ${mode === 'duel' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="mode"
                  value="duel"
                  checked={mode === 'duel'}
                  onChange={() => setMode('duel')}
                  disabled={!connected}
                />
                <div className="mode-option-body">
                  <span className="mode-option-title">⚔️ Bananagrams Duel</span>
                  <span className="mode-option-desc">
                    2 players race to build their own crossword grid from 12 tiles each round.
                  </span>
                </div>
              </label>
            </div>

            <form onSubmit={handleCreateRoom}>
              {mode === 'snatch' && (
                <div className="checkbox-group">
                  <label>
                    <input
                      type="checkbox"
                      checked={reduceVowels}
                      onChange={(e) => setReduceVowels(e.target.checked)}
                      disabled={!connected}
                    />
                    <span>Reduce vowels (recommended)</span>
                  </label>
                </div>
              )}
              {mode === 'duel' && (
                <div className="input-group">
                  <label htmlFor="targetBananas">Banana cards to win</label>
                  <input
                    id="targetBananas"
                    type="number"
                    min="1"
                    max="20"
                    value={targetBananas}
                    onChange={(e) => setTargetBananas(e.target.value)}
                    disabled={!connected}
                  />
                </div>
              )}
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!playerName.trim() || !connected}
              >
                Create Room
              </button>
            </form>

            <div className="divider">
              <span>or</span>
            </div>

            <button
              className="btn btn-secondary"
              onClick={() => setIsJoining(true)}
              disabled={!connected}
            >
              Join Existing Room
            </button>
          </div>
        ) : (
          <div className="join-room-section">
            <h3>Join a Game</h3>
            <form onSubmit={handleJoinRoom}>
              <div className="input-group">
                <label htmlFor="roomCode">Room Code</label>
                <input
                  id="roomCode"
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="Enter 6-character code"
                  maxLength={6}
                  disabled={!connected}
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!playerName.trim() || !roomCode.trim() || !connected}
              >
                Join Room
              </button>
            </form>

            <button
              className="btn btn-secondary"
              onClick={() => setIsJoining(false)}
            >
              Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default Lobby;
