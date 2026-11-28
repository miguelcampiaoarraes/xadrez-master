/**
 * Motor de IA para Xadrez
 * Níveis: 'facil', 'medio', 'dificil', 'impossivel'
 * Integra Stockfish via Web Worker com fallback de alto desempenho para
 * Minimax Alpha-Beta com Iterative Deepening e Time Budgeting (orçamento estrito de tempo).
 * NUNCA trava a interface do usuário.
 */

class ChessEngine {
  constructor() {
    this.stockfishWorker = null;
    this.isStockfishReady = false;
    this.pendingResolve = null;
    this.initStockfish();
  }

  initStockfish() {
    try {
      if (typeof Worker !== 'undefined') {
        this.stockfishWorker = new Worker('stockfish.js');
        this.stockfishWorker.onmessage = (event) => {
          const raw = typeof event.data === 'string' ? event.data : '';
          const lines = raw.split('\n');

          for (let line of lines) {
            line = line.trim();
            if (line.includes('uciok') || line.includes('readyok')) {
              this.isStockfishReady = true;
            }
            if (line.startsWith('bestmove')) {
              const parts = line.split(/\s+/);
              const bestMoveStr = parts[1];
              if (this.pendingResolve && bestMoveStr && bestMoveStr !== '(none)') {
                const res = this.pendingResolve;
                this.pendingResolve = null;
                res(this.parseUciMove(bestMoveStr));
              }
            }
          }
        };

        this.stockfishWorker.onerror = (err) => {
          console.warn('Stockfish Worker falhou ao carregar:', err);
          this.isStockfishReady = false;
        };

        this.stockfishWorker.postMessage('uci');
        this.stockfishWorker.postMessage('isready');
      }
    } catch (e) {
      console.warn('Stockfish Worker indisponível (ex: aberto via file://). Utilizando Minimax interno assíncrono.', e);
      this.stockfishWorker = null;
      this.isStockfishReady = false;
    }
  }

  parseUciMove(uci) {
    if (!uci || uci.length < 4) return null;
    return {
      from: uci.substring(0, 2),
      to: uci.substring(2, 4),
      promotion: uci.length > 4 ? uci.substring(4, 5) : undefined
    };
  }

  /**
   * Pede o melhor lance para a posição atual
   * @param {Chess} game - Instância do chess.js
   * @param {string} difficulty - 'facil' | 'medio' | 'dificil' | 'impossivel'
   * @returns {Promise<{from: string, to: string, promotion?: string}>}
   */
  async getBestMove(game, difficulty = 'medio') {
    const legalMoves = game.moves({ verbose: true });
    if (legalMoves.length === 0) return null;

    // Pausa rápida para não concorrer com o redesenho da tela
    await new Promise(r => setTimeout(r, 40));

    // Nível fácil: 50% de chance de lance aleatório ou cálculo raso
    if (difficulty === 'facil') {
      if (Math.random() < 0.5) {
        return legalMoves[Math.floor(Math.random() * legalMoves.length)];
      }
      return this.minimaxRoot(game, 1, 300);
    }

    // Se o Stockfish estiver pronto, usa-o
    if (this.stockfishWorker && this.isStockfishReady) {
      try {
        const sfMove = await this.getStockfishMove(game, difficulty);
        if (sfMove) return sfMove;
      } catch (e) {
        console.warn('Stockfish falhou na jogada, usando fallback.', e);
      }
    }

    // Fallback Minimax com Iterative Deepening e orçamento de tempo
    switch (difficulty) {
      case 'medio':
        return this.minimaxIterative(game, 2, 400);
      case 'dificil':
        return this.minimaxIterative(game, 3, 700);
      case 'impossivel':
      default:
        return this.minimaxIterative(game, 4, 1000);
    }
  }

  getStockfishMove(game, difficulty) {
    return new Promise((resolve) => {
      this.pendingResolve = resolve;

      let skillLevel = 20;
      let depth = 12;
      let movetime = 900;

      if (difficulty === 'facil') {
        skillLevel = 1;
        depth = 2;
        movetime = 150;
      } else if (difficulty === 'medio') {
        skillLevel = 6;
        depth = 4;
        movetime = 350;
      } else if (difficulty === 'dificil') {
        skillLevel = 14;
        depth = 8;
        movetime = 600;
      } else if (difficulty === 'impossivel') {
        skillLevel = 20;
        depth = 14;
        movetime = 900;
      }

      this.stockfishWorker.postMessage('stop');
      this.stockfishWorker.postMessage(`setoption name Skill Level value ${skillLevel}`);
      this.stockfishWorker.postMessage(`position fen ${game.fen()}`);
      this.stockfishWorker.postMessage(`go depth ${depth} movetime ${movetime}`);

      // Timeout de segurança: se o Stockfish demorar, aciona o Minimax sem travar
      setTimeout(() => {
        if (this.pendingResolve) {
          console.warn('Stockfish demorou para responder, acionando Minimax interno.');
          const res = this.pendingResolve;
          this.pendingResolve = null;
          this.minimaxIterative(game, 3, 600).then(move => res(move));
        }
      }, movetime + 1200);
    });
  }

  // ==========================================
  // MOTOR MINIMAX COM ITERATIVE DEEPENING & TIME BUDGET
  // ==========================================

  async minimaxIterative(game, maxDepth, maxTimeMs = 800) {
    const startTime = Date.now();
    const legalMoves = game.moves({ verbose: true });
    if (legalMoves.length === 0) return null;

    let bestMove = legalMoves[Math.floor(Math.random() * legalMoves.length)];

    for (let depth = 1; depth <= maxDepth; depth++) {
      const remainingTime = maxTimeMs - (Date.now() - startTime);
      if (remainingTime <= 40 && depth > 1) {
        break; // Não inicia uma profundidade maior se o tempo estiver esgotando
      }

      try {
        const move = this.minimaxRoot(game, depth, startTime, maxTimeMs);
        if (move) {
          bestMove = move;
        }
      } catch (err) {
        if (err.message === 'TIMEOUT') {
          break; // Retorna o melhor lance da profundidade anterior
        }
        console.error(err);
      }
    }

    return bestMove;
  }

  minimaxRoot(game, depth, startTime, maxTimeMs) {
    const isMaximizing = game.turn() === 'w';
    const moves = game.moves({ verbose: true });
    if (moves.length === 0) return null;

    this.orderMoves(moves);

    let bestMove = moves[0];
    let bestVal = isMaximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    let nodeCount = 0;

    for (let i = 0; i < moves.length; i++) {
      nodeCount++;
      if (nodeCount % 400 === 0 && (Date.now() - startTime > maxTimeMs)) {
        throw new Error('TIMEOUT');
      }

      game.move(moves[i]);
      const val = this.minimax(game, depth - 1, alpha, beta, !isMaximizing, startTime, maxTimeMs, nodeCount);
      game.undo();

      if (isMaximizing) {
        if (val > bestVal) {
          bestVal = val;
          bestMove = moves[i];
        }
        alpha = Math.max(alpha, bestVal);
      } else {
        if (val < bestVal) {
          bestVal = val;
          bestMove = moves[i];
        }
        beta = Math.min(beta, bestVal);
      }
      if (beta <= alpha) break;
    }

    return bestMove;
  }

  minimax(game, depth, alpha, beta, isMaximizing, startTime, maxTimeMs, nodeCount) {
    nodeCount++;
    if (nodeCount % 500 === 0 && (Date.now() - startTime > maxTimeMs)) {
      throw new Error('TIMEOUT');
    }

    if (depth <= 0 || game.game_over()) {
      return this.evaluateBoard(game);
    }

    const moves = game.moves({ verbose: true });
    this.orderMoves(moves);

    if (isMaximizing) {
      let maxEval = -Infinity;
      for (const move of moves) {
        game.move(move);
        const ev = this.minimax(game, depth - 1, alpha, beta, false, startTime, maxTimeMs, nodeCount);
        game.undo();
        maxEval = Math.max(maxEval, ev);
        alpha = Math.max(alpha, ev);
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const move of moves) {
        game.move(move);
        const ev = this.minimax(game, depth - 1, alpha, beta, true, startTime, maxTimeMs, nodeCount);
        game.undo();
        minEval = Math.min(minEval, ev);
        beta = Math.min(beta, ev);
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  // Ordenação de lances MVV-LVA
  orderMoves(moves) {
    const pieceValues = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
    moves.sort((a, b) => {
      let scoreA = 0;
      let scoreB = 0;
      if (a.captured) {
        scoreA = pieceValues[a.captured] * 10 - pieceValues[a.piece];
      }
      if (b.captured) {
        scoreB = pieceValues[b.captured] * 10 - pieceValues[b.piece];
      }
      if (a.promotion) scoreA += 800;
      if (b.promotion) scoreB += 800;
      return scoreB - scoreA;
    });
  }

  // Avaliação posicional estática
  evaluateBoard(game) {
    if (game.in_checkmate()) {
      return game.turn() === 'w' ? -99999 : 99999;
    }
    if (game.in_draw() || game.in_stalemate() || game.in_threefold_repetition()) {
      return 0;
    }

    let score = 0;
    const board = game.board();

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece) continue;

        const val = this.getPieceValue(piece.type, piece.color, r, c);
        if (piece.color === 'w') {
          score += val;
        } else {
          score -= val;
        }
      }
    }
    return score;
  }

  getPieceValue(type, color, row, col) {
    const baseValues = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
    const base = baseValues[type] || 0;

    const r = color === 'w' ? 7 - row : row;
    const c = col;
    const pst = PST[type];
    const positional = pst ? pst[r * 8 + c] : 0;

    return base + positional;
  }
}

// Tabelas de valor posicional (Piece-Square Tables)
const PST = {
  p: [
      0,  0,  0,  0,  0,  0,  0,  0,
     50, 50, 50, 50, 50, 50, 50, 50,
     10, 10, 20, 30, 30, 20, 10, 10,
      5,  5, 10, 25, 25, 10,  5,  5,
      0,  0,  0, 20, 20,  0,  0,  0,
      5, -5,-10,  0,  0,-10, -5,  5,
      5, 10, 10,-20,-20, 10, 10,  5,
      0,  0,  0,  0,  0,  0,  0,  0
  ],
  n: [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50
  ],
  b: [
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5, 10, 10,  5,  0,-10,
    -10,  5,  5, 10, 10,  5,  5,-10,
    -10,  0, 10, 10, 10, 10,  0,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  5,  0,  0,  0,  0,  5,-10,
    -20,-10,-10,-10,-10,-10,-10,-20
  ],
  r: [
      0,  0,  0,  0,  0,  0,  0,  0,
      5, 10, 10, 10, 10, 10, 10,  5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
     -5,  0,  0,  0,  0,  0,  0, -5,
      0,  0,  0,  5,  5,  0,  0,  0
  ],
  q: [
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5,  5,  5,  5,  0,-10,
     -5,  0,  5,  5,  5,  5,  0, -5,
      0,  0,  5,  5,  5,  5,  0, -5,
    -10,  5,  5,  5,  5,  5,  0,-10,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20
  ],
  k: [
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -10,-20,-20,-20,-20,-20,-20,-10,
     20, 20,  0,  0,  0,  0, 20, 20,
     20, 30, 10,  0,  0, 10, 30, 20
  ]
};
