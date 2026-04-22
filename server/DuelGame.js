const { generateTiles } = require('./TileDistribution');
const WordValidator = require('./WordValidator');

const TILES_PER_PLAYER = 12;
const DEFAULT_TARGET_BANANAS = 10;

// Shared validator instance (the dictionary is large)
let sharedValidator = null;
function getValidator() {
  if (!sharedValidator) sharedValidator = new WordValidator();
  return sharedValidator;
}

/**
 * DuelGame implements the "Bananagrams Duel" variant:
 * - Exactly 2 players
 * - Each round, both players simultaneously receive 12 letter tiles
 * - Each player builds their own crossword grid using ALL of their letters
 * - First player to submit a valid grid wins a Banana card
 * - First to reach `targetBananas` wins the match
 */
class DuelGame {
  constructor(roomCode, { targetBananas = DEFAULT_TARGET_BANANAS } = {}) {
    this.mode = 'duel';
    this.roomCode = roomCode;
    this.status = 'waiting'; // waiting | playing | roundEnded | finished
    this.players = new Map(); // socketId -> player
    this.targetBananas = targetBananas;
    this.roundNumber = 0;
    this.roundWinnerId = null;
    this.winnerId = null;
    this.lastWinningGrid = null;
    this.lastWinningWords = [];
    this.wordValidator = getValidator();
    this.createdAt = Date.now();
  }

  addPlayer(socketId, name, isHost = false) {
    this.players.set(socketId, {
      id: socketId,
      name,
      isHost,
      tiles: [],
      bananaCards: 0,
      hasSubmitted: false,
    });
  }

  removePlayer(socketId) {
    this.players.delete(socketId);
  }

  startGame() {
    if (this.status !== 'waiting') {
      throw new Error('Game already started');
    }
    if (this.players.size !== 2) {
      throw new Error('Duel mode requires exactly 2 players');
    }
    this.startNewRound();
  }

  /** Deal a fresh hand of 12 tiles to each player and begin a round. */
  startNewRound() {
    if (this.status === 'finished') {
      return { success: false, error: 'Match is already over' };
    }
    this.roundNumber += 1;
    this.roundWinnerId = null;
    this.lastWinningGrid = null;
    this.lastWinningWords = [];

    const pool = generateTiles(false);
    const players = Array.from(this.players.values());
    players.forEach((player, idx) => {
      player.tiles = pool.slice(idx * TILES_PER_PLAYER, (idx + 1) * TILES_PER_PLAYER);
      player.hasSubmitted = false;
    });
    this.status = 'playing';
    return { success: true };
  }

  /**
   * Submit a crossword grid for the current round.
   * @param {string} socketId
   * @param {Array<Array<string|null>>} grid - 2D array; null/'' = empty cell.
   */
  submitGrid(socketId, grid) {
    if (this.status !== 'playing') {
      return { success: false, error: 'Round not in progress' };
    }
    const player = this.players.get(socketId);
    if (!player) {
      return { success: false, error: 'Player not found' };
    }
    if (player.hasSubmitted) {
      return { success: false, error: 'You already submitted this round' };
    }

    const validation = this.validateGrid(grid, player.tiles);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    // First valid submission wins the round.
    player.bananaCards += 1;
    player.hasSubmitted = true;
    this.roundWinnerId = socketId;
    this.lastWinningGrid = grid;
    this.lastWinningWords = validation.words;
    this.status = 'roundEnded';

    if (player.bananaCards >= this.targetBananas) {
      this.winnerId = socketId;
      this.status = 'finished';
    }

    return { success: true, words: validation.words, grid };
  }

  /**
   * Validate a crossword grid:
   * - Uses exactly the player's dealt tiles (same multiset).
   * - All filled cells form a single orthogonally-connected component.
   * - Every horizontal/vertical run of 2+ consecutive letters is a dictionary word.
   * - Must contain at least one word (>= 2 letters).
   */
  validateGrid(grid, playerTiles) {
    if (!Array.isArray(grid)) {
      return { valid: false, error: 'Invalid grid' };
    }

    const cells = [];
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      if (!Array.isArray(row)) {
        return { valid: false, error: 'Invalid grid row' };
      }
      for (let c = 0; c < row.length; c++) {
        const value = row[c];
        if (value != null && value !== '') {
          const letter = String(value).toUpperCase();
          if (!/^[A-Z]$/.test(letter)) {
            return { valid: false, error: `Invalid tile "${letter}"` };
          }
          cells.push({ row: r, col: c, letter });
        }
      }
    }

    if (cells.length === 0) {
      return { valid: false, error: 'Grid is empty' };
    }

    if (cells.length !== playerTiles.length) {
      return {
        valid: false,
        error: `You must use all ${playerTiles.length} tiles (you placed ${cells.length}).`,
      };
    }

    // Check tile multiset matches exactly what was dealt.
    const remaining = {};
    for (const t of playerTiles) {
      remaining[t] = (remaining[t] || 0) + 1;
    }
    for (const { letter } of cells) {
      if (!remaining[letter]) {
        return { valid: false, error: `You don't have the letter "${letter}" to place.` };
      }
      remaining[letter] -= 1;
    }

    // Connectivity check via BFS on orthogonal neighbors.
    const cellMap = new Map();
    for (const cell of cells) {
      cellMap.set(`${cell.row},${cell.col}`, cell);
    }
    const visited = new Set();
    const queue = [cells[0]];
    visited.add(`${cells[0].row},${cells[0].col}`);
    while (queue.length > 0) {
      const cur = queue.shift();
      const neighbors = [
        [cur.row - 1, cur.col],
        [cur.row + 1, cur.col],
        [cur.row, cur.col - 1],
        [cur.row, cur.col + 1],
      ];
      for (const [nr, nc] of neighbors) {
        const key = `${nr},${nc}`;
        if (cellMap.has(key) && !visited.has(key)) {
          visited.add(key);
          queue.push(cellMap.get(key));
        }
      }
    }
    if (visited.size !== cells.length) {
      return { valid: false, error: 'All letters must be connected like a crossword.' };
    }

    // Extract horizontal and vertical runs of 2+ consecutive letters.
    const words = [];
    const byRow = new Map();
    const byCol = new Map();
    for (const cell of cells) {
      if (!byRow.has(cell.row)) byRow.set(cell.row, []);
      byRow.get(cell.row).push(cell);
      if (!byCol.has(cell.col)) byCol.set(cell.col, []);
      byCol.get(cell.col).push(cell);
    }

    const extractRuns = (groups, axis) => {
      for (const list of groups.values()) {
        list.sort((a, b) => a[axis] - b[axis]);
        let run = [list[0]];
        for (let i = 1; i < list.length; i++) {
          if (list[i][axis] === list[i - 1][axis] + 1) {
            run.push(list[i]);
          } else {
            if (run.length >= 2) words.push(run.map((c) => c.letter).join(''));
            run = [list[i]];
          }
        }
        if (run.length >= 2) words.push(run.map((c) => c.letter).join(''));
      }
    };
    extractRuns(byRow, 'col');
    extractRuns(byCol, 'row');

    if (words.length === 0) {
      return { valid: false, error: 'Grid must contain at least one word.' };
    }

    for (const word of words) {
      if (!this.wordValidator.isValidWord(word)) {
        return { valid: false, error: `"${word}" is not a valid word.` };
      }
    }

    return { valid: true, words };
  }

  endGame() {
    this.status = 'finished';
  }

  getFinalScores() {
    return Array.from(this.players.values())
      .map((p) => ({
        id: p.id,
        name: p.name,
        bananaCards: p.bananaCards,
      }))
      .sort((a, b) => b.bananaCards - a.bananaCards);
  }

  /** Public state snapshot sent to clients. */
  getState() {
    return {
      mode: 'duel',
      roomCode: this.roomCode,
      status: this.status,
      targetBananas: this.targetBananas,
      roundNumber: this.roundNumber,
      roundWinnerId: this.roundWinnerId,
      winnerId: this.winnerId,
      lastWinningGrid: this.lastWinningGrid,
      lastWinningWords: this.lastWinningWords,
      players: Array.from(this.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        tiles: p.tiles,
        bananaCards: p.bananaCards,
        hasSubmitted: p.hasSubmitted,
      })),
    };
  }
}

module.exports = DuelGame;
