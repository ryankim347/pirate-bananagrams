import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import './DuelGame.css';

const GRID_SIZE = 13;

function makeEmptyGrid(size = GRID_SIZE) {
  return Array.from({ length: size }, () => Array(size).fill(null));
}

function DuelGame({ socket, emit, on, gameState, setGameState, playerId, roomCode, onLeaveRoom }) {
  const [grid, setGrid] = useState(() => makeEmptyGrid());
  const [cursor, setCursor] = useState({ row: Math.floor(GRID_SIZE / 2), col: Math.floor(GRID_SIZE / 2), direction: 'H' });
  const [notification, setNotification] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastSubmitError, setLastSubmitError] = useState(null);
  const boardRef = useRef(null);

  const me = gameState.players.find((p) => p.id === playerId);
  const opponent = gameState.players.find((p) => p.id !== playerId);
  const isHost = !!me?.isHost;
  const status = gameState.status;
  const roundNumber = gameState.roundNumber || 0;

  // Tiles dealt this round + which ones are used on the grid.
  const myTiles = useMemo(() => me?.tiles || [], [me]);
  const placedLetters = useMemo(() => {
    const counts = {};
    for (const row of grid) {
      for (const cell of row) {
        if (cell) counts[cell] = (counts[cell] || 0) + 1;
      }
    }
    return counts;
  }, [grid]);

  const rackTiles = useMemo(() => {
    // Show the tiles we still have available in our rack (dealt minus placed).
    const counts = {};
    for (const t of myTiles) counts[t] = (counts[t] || 0) + 1;
    for (const [letter, n] of Object.entries(placedLetters)) {
      counts[letter] = (counts[letter] || 0) - n;
    }
    const result = [];
    for (const [letter, n] of Object.entries(counts)) {
      for (let i = 0; i < n; i++) result.push(letter);
    }
    // Keep a stable order (alphabetical) so it's easy to scan.
    return result.sort();
  }, [myTiles, placedLetters]);

  const showNotification = useCallback((message, duration = 2500) => {
    setNotification(message);
    if (duration > 0) {
      setTimeout(() => setNotification(null), duration);
    }
  }, []);

  // Reset board when a new round starts.
  useEffect(() => {
    setGrid(makeEmptyGrid());
    setCursor({ row: Math.floor(GRID_SIZE / 2), col: Math.floor(GRID_SIZE / 2), direction: 'H' });
    setLastSubmitError(null);
  }, [roundNumber, status === 'playing']); // eslint-disable-line react-hooks/exhaustive-deps

  // Socket event handlers
  useEffect(() => {
    if (!socket) return;
    const unsubs = [];

    unsubs.push(on('playerJoined', ({ player }) => {
      setGameState((prev) => ({
        ...prev,
        players: [...prev.players, player],
      }));
      showNotification(`${player.name} joined the duel`);
    }));

    unsubs.push(on('playerLeft', ({ playerId: leftId, newHost }) => {
      setGameState((prev) => ({
        ...prev,
        players: prev.players
          .filter((p) => p.id !== leftId)
          .map((p) => ({ ...p, isHost: p.id === newHost ? true : p.isHost })),
      }));
    }));

    unsubs.push(on('duelState', ({ gameState: newState }) => {
      setGameState(newState);
    }));

    unsubs.push(on('duelRoundWon', ({ winnerId, winnerName, words, isMatchOver, matchWinnerId }) => {
      if (winnerId === playerId) {
        showNotification(`You won round with ${words.join(', ')}! 🍌`, 4000);
      } else {
        showNotification(`${winnerName} won the round with ${words.join(', ')}`, 4000);
      }
      if (isMatchOver) {
        const isMe = matchWinnerId === playerId;
        showNotification(isMe ? '🏆 You won the match!' : `🏆 ${winnerName} won the match!`, 6000);
      }
    }));

    return () => unsubs.forEach((u) => u && u());
  }, [socket, on, setGameState, playerId, showNotification]);

  const placeLetter = useCallback((letter) => {
    const L = letter.toUpperCase();
    if (!/^[A-Z]$/.test(L)) return;
    // Must have this letter remaining in rack.
    if (!rackTiles.includes(L)) {
      showNotification(`No "${L}" in your rack`);
      return;
    }
    setGrid((prev) => {
      const { row, col } = cursor;
      if (prev[row][col]) return prev; // cell occupied
      const next = prev.map((r) => r.slice());
      next[row][col] = L;
      return next;
    });
    // Advance cursor in the current direction.
    setCursor((prev) => {
      const { row, col, direction } = prev;
      if (direction === 'H') {
        return { row, col: Math.min(GRID_SIZE - 1, col + 1), direction };
      }
      return { row: Math.min(GRID_SIZE - 1, row + 1), col, direction };
    });
  }, [cursor, rackTiles, showNotification]);

  const removeAtCursor = useCallback(() => {
    setGrid((prev) => {
      const { row, col, direction } = cursor;
      const next = prev.map((r) => r.slice());
      if (next[row][col]) {
        next[row][col] = null;
      } else {
        // If current cell empty, step back and clear that instead (backspace behavior).
        if (direction === 'H' && col > 0) {
          next[row][col - 1] = null;
          setCursor({ row, col: col - 1, direction });
        } else if (direction === 'V' && row > 0) {
          next[row - 1][col] = null;
          setCursor({ row: row - 1, col, direction });
        }
      }
      return next;
    });
  }, [cursor]);

  // Global keyboard handler
  useEffect(() => {
    if (status !== 'playing') return;
    const onKey = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        removeAtCursor();
        return;
      }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setCursor((c) => ({ ...c, col: Math.max(0, c.col - 1) })); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); setCursor((c) => ({ ...c, col: Math.min(GRID_SIZE - 1, c.col + 1) })); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => ({ ...c, row: Math.max(0, c.row - 1) })); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => ({ ...c, row: Math.min(GRID_SIZE - 1, c.row + 1) })); return; }
      if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        placeLetter(e.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, placeLetter, removeAtCursor]);

  const handleCellClick = (row, col) => {
    if (status !== 'playing') return;
    setCursor((prev) => {
      if (prev.row === row && prev.col === col) {
        // Toggle direction when re-clicking the same cell.
        return { row, col, direction: prev.direction === 'H' ? 'V' : 'H' };
      }
      return { row, col, direction: prev.direction };
    });
  };

  const handleCellDoubleClick = (row, col) => {
    if (status !== 'playing') return;
    setGrid((prev) => {
      if (!prev[row][col]) return prev;
      const next = prev.map((r) => r.slice());
      next[row][col] = null;
      return next;
    });
    setCursor((prev) => ({ ...prev, row, col }));
  };

  const handleResetBoard = () => {
    setGrid(makeEmptyGrid());
    setLastSubmitError(null);
  };

  const handleSubmit = () => {
    if (status !== 'playing') return;
    if (rackTiles.length > 0) {
      setLastSubmitError(`You still have ${rackTiles.length} tile(s) in your rack.`);
      return;
    }
    setSubmitting(true);
    setLastSubmitError(null);
    emit('submitGrid', { grid }, (resp) => {
      setSubmitting(false);
      if (!resp.success) {
        setLastSubmitError(resp.error || 'Invalid grid');
      }
    });
  };

  const handleStartGame = () => {
    emit('startGame', (resp) => {
      if (!resp.success) showNotification(`Error: ${resp.error}`);
    });
  };

  const handleStartNextRound = () => {
    emit('startDuelRound', (resp) => {
      if (!resp.success) showNotification(`Error: ${resp.error}`);
    });
  };

  const handlePlaceRackTile = (letter) => {
    placeLetter(letter);
    // Keep focus in the board for keyboard input.
    if (boardRef.current) boardRef.current.focus();
  };

  const renderScoreboard = () => (
    <div className="duel-scoreboard">
      <div className={`score-card ${me?.id === gameState.roundWinnerId ? 'winner' : ''}`}>
        <div className="score-name">
          {me?.name || 'You'} <span className="you-badge-inline">(You)</span>
        </div>
        <div className="score-bananas">
          {Array.from({ length: gameState.targetBananas || 10 }).map((_, i) => (
            <span key={i} className={`banana ${i < (me?.bananaCards || 0) ? 'earned' : ''}`}>🍌</span>
          ))}
        </div>
        <div className="score-count">{me?.bananaCards || 0} / {gameState.targetBananas || 10}</div>
      </div>
      <div className="duel-vs">VS</div>
      <div className={`score-card ${opponent?.id === gameState.roundWinnerId ? 'winner' : ''}`}>
        <div className="score-name">{opponent?.name || 'Opponent'}</div>
        <div className="score-bananas">
          {Array.from({ length: gameState.targetBananas || 10 }).map((_, i) => (
            <span key={i} className={`banana ${i < (opponent?.bananaCards || 0) ? 'earned' : ''}`}>🍌</span>
          ))}
        </div>
        <div className="score-count">{opponent?.bananaCards || 0} / {gameState.targetBananas || 10}</div>
      </div>
    </div>
  );

  const renderBoard = (displayGrid = grid, opts = {}) => {
    const { interactive = true } = opts;
    return (
      <div
        className={`duel-board ${!interactive ? 'non-interactive' : ''}`}
        ref={interactive ? boardRef : null}
        tabIndex={interactive ? 0 : -1}
        style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, var(--cell-size))` }}
      >
        {displayGrid.map((row, r) =>
          row.map((letter, c) => {
            const isCursor = interactive && cursor.row === r && cursor.col === c;
            return (
              <div
                key={`${r},${c}`}
                className={`duel-cell ${letter ? 'filled' : ''} ${isCursor ? 'cursor' : ''} ${isCursor && cursor.direction === 'V' ? 'vertical' : ''}`}
                onClick={interactive ? () => handleCellClick(r, c) : undefined}
                onDoubleClick={interactive ? () => handleCellDoubleClick(r, c) : undefined}
              >
                {letter}
              </div>
            );
          })
        )}
      </div>
    );
  };

  // Waiting room (pre-game)
  if (status === 'waiting') {
    return (
      <div className="duel">
        <div className="game-header">
          <div className="game-info">
            <h2>Room: {roomCode}</h2>
            <div className="duel-badge">⚔️ Bananagrams Duel</div>
          </div>
          {isHost && gameState.players.length === 2 && (
            <button className="btn btn-primary" onClick={handleStartGame}>Start Duel</button>
          )}
        </div>
        {notification && <div className="notification">{notification}</div>}
        <div className="waiting-room">
          <h3>Waiting Room</h3>
          <p>
            First to <strong>{gameState.targetBananas || 10}</strong> banana cards wins the match.
          </p>
          <p className="min-players">
            {gameState.players.length < 2 ? 'Need 1 more player to start' : 'Ready to duel!'}
          </p>
          <div className="player-list">
            {gameState.players.map((p) => (
              <div key={p.id} className="player-item">
                {p.name}
                {p.isHost && <span className="host-badge">Host</span>}
                {p.id === playerId && <span className="you-badge">You</span>}
              </div>
            ))}
          </div>
          <div className="duel-rules">
            <h4>How to play:</h4>
            <ol>
              <li>Each round you get 12 random letter tiles.</li>
              <li>Build your own crossword grid using all 12 letters.</li>
              <li>First valid grid wins a banana card 🍌.</li>
              <li>Win {gameState.targetBananas || 10} banana cards to win the match.</li>
            </ol>
          </div>
        </div>
      </div>
    );
  }

  // Match finished
  if (status === 'finished') {
    const matchWinner = gameState.players.find((p) => p.id === gameState.winnerId);
    const isMyWin = matchWinner?.id === playerId;
    return (
      <div className="duel">
        <div className="game-header">
          <div className="game-info">
            <h2>Room: {roomCode}</h2>
            <div className="duel-badge">⚔️ Bananagrams Duel</div>
          </div>
          <button className="btn btn-secondary" onClick={onLeaveRoom}>Leave Room</button>
        </div>
        {renderScoreboard()}
        <div className="match-over">
          <h2>{isMyWin ? '🏆 You won the match!' : `🏆 ${matchWinner?.name || 'Opponent'} won the match!`}</h2>
          <p>Rounds played: {gameState.roundNumber}</p>
          {gameState.lastWinningGrid && (
            <div className="last-grid">
              <h4>Final winning grid — {gameState.lastWinningWords?.join(', ')}</h4>
              {renderBoard(gameState.lastWinningGrid, { interactive: false })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Round ended (pause before next round)
  if (status === 'roundEnded') {
    const winner = gameState.players.find((p) => p.id === gameState.roundWinnerId);
    const isMyWin = winner?.id === playerId;
    return (
      <div className="duel">
        <div className="game-header">
          <div className="game-info">
            <h2>Room: {roomCode}</h2>
            <div className="duel-badge">⚔️ Bananagrams Duel · Round {gameState.roundNumber}</div>
          </div>
          {isHost && (
            <button className="btn btn-primary" onClick={handleStartNextRound}>Start Next Round</button>
          )}
        </div>
        {renderScoreboard()}
        <div className="round-result">
          <h2>{isMyWin ? '🍌 You won the round!' : `🍌 ${winner?.name || 'Opponent'} won the round`}</h2>
          <p><strong>Words:</strong> {(gameState.lastWinningWords || []).join(', ')}</p>
          {gameState.lastWinningGrid && (
            <div className="last-grid">
              <h4>Winning grid</h4>
              {renderBoard(gameState.lastWinningGrid, { interactive: false })}
            </div>
          )}
          {!isHost && <p className="muted">Waiting for host to start the next round…</p>}
        </div>
      </div>
    );
  }

  // Playing
  return (
    <div className="duel">
      <div className="game-header">
        <div className="game-info">
          <h2>Room: {roomCode}</h2>
          <div className="duel-badge">⚔️ Bananagrams Duel · Round {gameState.roundNumber}</div>
        </div>
      </div>

      {notification && <div className="notification">{notification}</div>}

      {renderScoreboard()}

      <div className="duel-play">
        <div className="duel-board-wrapper">
          {renderBoard(grid)}
          <div className="duel-board-help">
            Click a cell then type letters. Click the same cell to toggle direction
            ({cursor.direction === 'H' ? 'across →' : 'down ↓'}). Backspace to undo.
          </div>
        </div>

        <div className="duel-side">
          <div className="duel-rack">
            <h3>Your rack ({rackTiles.length} remaining)</h3>
            <div className="rack-tiles">
              {rackTiles.length === 0 ? (
                <div className="rack-empty">All tiles placed!</div>
              ) : (
                rackTiles.map((letter, i) => (
                  <button
                    key={`${letter}-${i}`}
                    className="rack-tile"
                    onClick={() => handlePlaceRackTile(letter)}
                  >
                    {letter}
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="duel-actions">
            <button
              className="btn btn-success"
              onClick={handleSubmit}
              disabled={submitting || rackTiles.length > 0}
            >
              {submitting ? 'Submitting…' : '✅ Submit Grid'}
            </button>
            <button className="btn btn-secondary" onClick={handleResetBoard} disabled={submitting}>
              Reset Board
            </button>
          </div>

          {lastSubmitError && (
            <div className="submit-error">⚠️ {lastSubmitError}</div>
          )}

          <div className="opponent-status">
            <h4>Opponent</h4>
            <p>
              <strong>{opponent?.name || 'Opponent'}</strong> is still building
              {opponent?.hasSubmitted ? ' ✅' : '…'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DuelGame;
