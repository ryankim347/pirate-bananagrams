const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const GameManager = require('./GameManager');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: [
      'http://localhost:5173',
      'https://*.vercel.app',
      'https://pirate-bananagrams.vercel.app'
    ],
    methods: ['GET', 'POST'],
    credentials: true
  },
});

const gameManager = new GameManager();
const PORT = process.env.PORT || 3001;

/**
 * Return a state snapshot where only `viewerId` can see their own tiles.
 * Used for duel mode to keep the opponent's letters hidden.
 */
function getStateForPlayer(game, viewerId) {
  const state = game.getState();
  if (game.mode !== 'duel') return state;
  return {
    ...state,
    players: state.players.map((p) => (p.id === viewerId ? p : { ...p, tiles: [] })),
  };
}

/**
 * Emit a per-player duel state so each player only sees their own tiles.
 * Also emits a "public" state (no tile arrays) to the room for spectator-like
 * updates (banana cards, status, etc.).
 */
function emitDuelState(io, game) {
  const fullState = game.getState();

  // Public state: strip every player's tiles.
  const publicState = {
    ...fullState,
    players: fullState.players.map((p) => ({ ...p, tiles: [] })),
  };

  for (const [socketId] of game.players) {
    const personalState = {
      ...fullState,
      players: fullState.players.map((p) =>
        p.id === socketId ? p : { ...p, tiles: [] }
      ),
    };
    io.to(socketId).emit('duelState', { gameState: personalState });
  }

  // Anyone else in the room (shouldn't happen for duel, but just in case).
  io.to(game.roomCode).except(Array.from(game.players.keys())).emit('duelState', {
    gameState: publicState,
  });
}

// Basic health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', games: gameManager.getActiveGames() });
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`);

  // Create a new room
  socket.on('createRoom', ({ playerName, reduceVowels = false, mode = 'snatch', targetBananas } = {}, callback) => {
    try {
      const { roomCode, game } = gameManager.createRoom(playerName, socket.id, {
        reduceVowels,
        mode,
        targetBananas,
      });
      socket.join(roomCode);

      console.log(`Room created: ${roomCode} by ${playerName} (mode: ${mode})`);
      
      if (callback) {
        callback({
          success: true,
          roomCode,
          playerId: socket.id,
          gameState: getStateForPlayer(game, socket.id),
        });
      }
    } catch (error) {
      console.error('Error creating room:', error);
      if (callback) {
        callback({ success: false, error: error.message });
      }
    }
  });

  // Join an existing room
  socket.on('joinRoom', ({ roomCode, playerName }, callback) => {
    try {
      const result = gameManager.joinRoom(roomCode, playerName, socket.id);
      
      if (!result.success) {
        if (callback) {
          callback({ success: false, error: result.error });
        }
        return;
      }
      
      const { game, isReconnect } = result;
      socket.join(roomCode.toUpperCase());
      
      // Other players should never receive this player's private tiles.
      const publicPlayer = { ...game.players.get(socket.id), tiles: [] };
      if (isReconnect) {
        console.log(`${playerName} reconnected to room: ${roomCode}`);
        socket.to(roomCode.toUpperCase()).emit('playerReconnected', { player: publicPlayer });
      } else {
        console.log(`${playerName} joined room: ${roomCode}`);
        socket.to(roomCode.toUpperCase()).emit('playerJoined', { player: publicPlayer });
      }
      
      if (callback) {
        callback({
          success: true,
          playerId: socket.id,
          gameState: getStateForPlayer(game, socket.id),
        });
      }
    } catch (error) {
      console.error('Error joining room:', error);
      if (callback) {
        callback({ success: false, error: error.message });
      }
    }
  });

  // Start the game
  socket.on('startGame', (callback) => {
    try {
      const game = gameManager.getGameByPlayer(socket.id);
      if (!game) {
        if (callback) callback({ success: false, error: 'Game not found' });
        return;
      }

      const player = game.players.get(socket.id);
      if (!player?.isHost) {
        if (callback) callback({ success: false, error: 'Only host can start game' });
        return;
      }

      if (game.mode === 'duel') {
        if (game.players.size !== 2) {
          if (callback) callback({ success: false, error: 'Duel requires exactly 2 players' });
          return;
        }
      } else if (game.players.size < 2) {
        if (callback) callback({ success: false, error: 'Need at least 2 players' });
        return;
      }

      game.startGame();

      console.log(`Game started in room: ${game.roomCode} (mode: ${game.mode || 'snatch'})`);

      // Each player receives their own view (so their tiles are private in duel mode).
      if (game.mode === 'duel') {
        emitDuelState(io, game);
      } else {
        io.to(game.roomCode).emit('gameStarted', {
          gameState: game.getState(),
        });
      }
      
      if (callback) {
        callback({ success: true });
      }
    } catch (error) {
      console.error('Error starting game:', error);
      if (callback) {
        callback({ success: false, error: error.message });
      }
    }
  });

  // Flip a tile
  socket.on('flipTile', (callback) => {
    try {
      const game = gameManager.getGameByPlayer(socket.id);
      if (!game) {
        if (callback) callback({ success: false, error: 'Game not found' });
        return;
      }

      const result = game.flipTile(socket.id);
      
      if (!result.success) {
        if (callback) callback({ success: false, error: result.error });
        return;
      }

      console.log(`Tile flipped in ${game.roomCode}: ${result.tile}`);
      
      io.to(game.roomCode).emit('tileFlipped', {
        tile: result.tile,
        flippedTiles: game.flippedTiles,
        tilesRemaining: game.tilePool.length,
        currentTurn: game.currentTurn,
      });
      
      if (callback) {
        callback({ success: true, tile: result.tile });
      }
    } catch (error) {
      console.error('Error flipping tile:', error);
      if (callback) {
        callback({ success: false, error: error.message });
      }
    }
  });

  // Claim a word
  socket.on('claimWord', ({ word, tiles }, callback) => {
    try {
      const game = gameManager.getGameByPlayer(socket.id);
      if (!game) {
        if (callback) callback({ success: false, error: 'Game not found' });
        return;
      }

      const result = game.claimWord(socket.id, word, tiles);
      
      if (!result.success) {
        if (callback) callback({ success: false, error: result.error });
        return;
      }

      const player = game.players.get(socket.id);
      console.log(`${player.name} claimed word: ${word}`);
      
      io.to(game.roomCode).emit('wordClaimed', {
        playerId: socket.id,
        playerName: player.name,
        word,
        tiles,
        flippedTiles: game.flippedTiles,
      });
      
      if (callback) {
        callback({ success: true });
      }
    } catch (error) {
      console.error('Error claiming word:', error);
      if (callback) {
        callback({ success: false, error: error.message });
      }
    }
  });

  // Snatch a word
  socket.on('snatchWord', ({ targetPlayerId, oldWords, tableTiles, newWord }, callback) => {
    try {
      const game = gameManager.getGameByPlayer(socket.id);
      if (!game) {
        if (callback) callback({ success: false, error: 'Game not found' });
        return;
      }

      const result = game.snatchWord(socket.id, targetPlayerId, oldWords, tableTiles, newWord);
      
      if (!result.success) {
        if (callback) callback({ success: false, error: result.error });
        return;
      }

      const snatcher = game.players.get(socket.id);
      const target = game.players.get(targetPlayerId);
      
      console.log(`${snatcher.name} snatched from ${target?.name || 'self'}: ${oldWords.join(', ')} -> ${newWord}`);
      
      io.to(game.roomCode).emit('wordSnatched', {
        snatcherId: socket.id,
        snatcherName: snatcher.name,
        targetId: targetPlayerId,
        targetName: target?.name,
        oldWords,
        newWord,
        flippedTiles: game.flippedTiles,
      });
      
      if (callback) {
        callback({ success: true });
      }
    } catch (error) {
      console.error('Error snatching word:', error);
      if (callback) {
        callback({ success: false, error: error.message });
      }
    }
  });

  // End the game
  socket.on('endGame', (callback) => {
    try {
      const game = gameManager.getGameByPlayer(socket.id);
      if (!game) {
        if (callback) callback({ success: false, error: 'Game not found' });
        return;
      }

      const player = game.players.get(socket.id);
      if (!player?.isHost) {
        if (callback) callback({ success: false, error: 'Only host can end game' });
        return;
      }

      game.endGame();
      
      console.log(`Game ended in room: ${game.roomCode}`);
      
      io.to(game.roomCode).emit('gameEnded', {
        finalScores: game.getFinalScores(),
      });
      
      if (callback) {
        callback({ success: true });
      }
    } catch (error) {
      console.error('Error ending game:', error);
      if (callback) {
        callback({ success: false, error: error.message });
      }
    }
  });

  // Duel: submit a completed crossword grid
  socket.on('submitGrid', ({ grid } = {}, callback) => {
    try {
      const game = gameManager.getGameByPlayer(socket.id);
      if (!game) {
        if (callback) callback({ success: false, error: 'Game not found' });
        return;
      }
      if (game.mode !== 'duel') {
        if (callback) callback({ success: false, error: 'Not a duel game' });
        return;
      }

      const result = game.submitGrid(socket.id, grid);
      if (!result.success) {
        if (callback) callback({ success: false, error: result.error });
        return;
      }

      const player = game.players.get(socket.id);
      console.log(
        `Duel round ${game.roundNumber} in ${game.roomCode} won by ${player.name}` +
          ` (${result.words.length} words)`
      );

      // Broadcast the round/game result with the winning grid to everyone.
      io.to(game.roomCode).emit('duelRoundWon', {
        winnerId: socket.id,
        winnerName: player.name,
        words: result.words,
        grid: result.grid,
        roundNumber: game.roundNumber,
        isMatchOver: game.status === 'finished',
        matchWinnerId: game.winnerId,
        players: Array.from(game.players.values()).map((p) => ({
          id: p.id,
          name: p.name,
          bananaCards: p.bananaCards,
        })),
      });

      emitDuelState(io, game);

      if (callback) callback({ success: true, words: result.words });
    } catch (error) {
      console.error('Error submitting grid:', error);
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Duel: start the next round (host only)
  socket.on('startDuelRound', (callback) => {
    try {
      const game = gameManager.getGameByPlayer(socket.id);
      if (!game) {
        if (callback) callback({ success: false, error: 'Game not found' });
        return;
      }
      if (game.mode !== 'duel') {
        if (callback) callback({ success: false, error: 'Not a duel game' });
        return;
      }
      const player = game.players.get(socket.id);
      if (!player?.isHost) {
        if (callback) callback({ success: false, error: 'Only host can start a round' });
        return;
      }
      if (game.status === 'finished') {
        if (callback) callback({ success: false, error: 'Match is already over' });
        return;
      }
      if (game.status === 'playing') {
        if (callback) callback({ success: false, error: 'Round already in progress' });
        return;
      }
      if (game.players.size !== 2) {
        if (callback) callback({ success: false, error: 'Duel requires exactly 2 players' });
        return;
      }

      const result = game.startNewRound();
      if (!result.success) {
        if (callback) callback({ success: false, error: result.error });
        return;
      }

      console.log(`Duel round ${game.roundNumber} started in ${game.roomCode}`);
      emitDuelState(io, game);

      if (callback) callback({ success: true });
    } catch (error) {
      console.error('Error starting duel round:', error);
      if (callback) callback({ success: false, error: error.message });
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`Player disconnected: ${socket.id}`);
    
    const result = gameManager.removePlayer(socket.id);
    if (result) {
      const { roomCode, game, wasHost } = result;
      
      if (game && game.players.size > 0) {
        io.to(roomCode).emit('playerLeft', {
          playerId: socket.id,
          wasHost,
          newHost: wasHost ? Array.from(game.players.keys())[0] : null,
        });
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`🎮 Snatch server running on port ${PORT}`);
  console.log(`🌐 Client should connect to: http://localhost:${PORT}`);
});

