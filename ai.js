/**
 * Motor de IA para Xadrez
 * Níveis: 'facil', 'medio', 'dificil', 'impossivel'
 * Integra Stockfish via Web Worker com fallback automático para Minimax Alpha-Beta + Quiescence Search.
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
      // Tenta instanciar o worker do Stockfish se suportado pelo navegador
      if (typeof Worker !== 'undefined') {
        this.stockfishWorker = new Worker('stockfish.js');
        this.stockfishWorker.onmessage = (event) => {
          const line = typeof event.data === 'string' ? event.data : '';
          if (line === 'uciok') {
            this.isStockfishReady = true;
          }
          if (line.startsWith('bestmove')) {
            const parts = line.split(' ');
            const bestMoveStr = parts[1];
            if (this.pendingResolve && bestMoveStr && bestMoveStr !== '(none)') {
              const res = this.pendingResolve;
              this.pendingResolve = null;
              res(this.parseUciMove(bestMoveStr));
            }
          }
        };
        this.stockfishWorker.postMessage('uci');
        this.stockfishWorker.postMessage('isready');
      }
    } catch (e) {
      console.warn('Stockfish Worker indisponível (talvez aberto via file:// sem servidor local). Utilizando Minimax interno.', e);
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

    // Se nível fácil: lance aleatório com 45% de chance, ou captura imediata
    if (difficulty === 'facil') {
      if (Math.random() < 0.45) {
        return legalMoves[Math.floor(Math.random() * legalMoves.length)];
      }
      return this.minimaxRoot(game, 1, false);
    }

    // Se Stockfish estiver disponível e for 'impossivel', usa profundidade máxima
    if (this.stockfishWorker && this.isStockfishReady) {
      return this.getStockfishMove(game, difficulty);
    }

    // Fallback Minimax nativo de alto desempenho
    switch (difficulty) {
      case 'medio':
        return this.minimaxRoot(game, 2, false);
      case 'dificil':
        return this.minimaxRoot(game, 3, true);
      case 'impossivel':
      default:
        // Profundidade 4 com Quiescence Search e ordenação de lances
        return this.minimaxRoot(game, 4, true);
    }
  }

  getStockfishMove(game, difficulty) {
    return new Promise((resolve) => {
      this.pendingResolve = resolve;

      let skillLevel = 20;
      let depth = 16;
      let movetime = 1200;

      if (difficulty === 'facil') {
        skillLevel = 1;
        depth = 2;
        movetime = 200;
      } else if (difficulty === 'medio') {
        skillLevel = 7;
        depth = 5;
        movetime = 400;
      } else if (difficulty === 'dificil') {
        skillLevel = 15;
        depth = 10;
        movetime = 800;
      } else if (difficulty === 'impossivel') {
        skillLevel = 20;
        depth = 18;
        movetime = 1800;
      }

      this.stockfishWorker.postMessage('stop');
      this.stockfishWorker.postMessage(`setoption name Skill Level value ${skillLevel}`);
      this.stockfishWorker.postMessage(`position fen ${game.fen()}`);
      this.stockfishWorker.postMessage(`go depth ${depth} movetime ${movetime}`);

      // Timeout de segurança caso o worker não responda a tempo
      setTimeout(() => {
        if (this.pendingResolve) {
          console.warn('Stockfish demorou para responder, acionando Minimax de contingência.');
          const fallback = this.minimaxRoot(game, 3, true);
          const res = this.pendingResolve;
          this.pendingResolve = null;
          res(fallback);
        }
      }, movetime + 2000);
    });
  }

  // ==========================================
  // MOTOR MINIMAX NATIVO COM ALPHA-BETA
  // ==========================================

  minimaxRoot(game, depth, useQuiescence = true) {
    const isMaximizing = game.turn() === 'w';
    const moves = game.moves({ verbose: true });
    if (moves.length === 0) return null;

    this.orderMoves(moves);

    let bestMove = moves[0];
    let bestVal = isMaximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;

    for (let i = 0; i < moves.length; i++) {
      game.move(moves[i]);
      const val = this.minimax(game, depth - 1, alpha, beta, !isMaximizing, useQuiescence);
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

  minimax(game, depth, alpha, beta, isMaximizing, useQuiescence) {
    if (depth <= 0) {
      return useQuiescence
        ? this.quiescence(game, alpha, beta, isMaximizing, 2)
        : this.evaluateBoard(game);
    }

    if (game.game_over()) {
      if (game.in_checkmate()) {
        return isMaximizing ? -99999 + (10 - depth) : 99999 - (10 - depth);
      }
      return 0; // Empate
    }

    const moves = game.moves({ verbose: true });
    this.orderMoves(moves);

    if (isMaximizing) {
      let maxEval = -Infinity;
      for (const move of moves) {
        game.move(move);
        const ev = this.minimax(game, depth - 1, alpha, beta, false, useQuiescence);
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
        const ev = this.minimax(game, depth - 1, alpha, beta, true, useQuiescence);
        game.undo();
        minEval = Math.min(minEval, ev);
        beta = Math.min(beta, ev);
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  // Quiescence Search para evitar efeito horizonte em capturas
  quiescence(game, alpha, beta, isMaximizing, qDepth) {
    const standPat = this.evaluateBoard(game);
    if (qDepth <= 0 || game.game_over()) return standPat;

    if (isMaximizing) {
      if (standPat >= beta) return beta;
      if (alpha < standPat) alpha = standPat;
    } else {
      if (standPat <= alpha) return alpha;
      if (beta > standPat) beta = standPat;
    }

    const captureMoves = game.moves({ verbose: true }).filter(m => m.captured);
    this.orderMoves(captureMoves);

    for (const move of captureMoves) {
      game.move(move);
      const score = this.quiescence(game, alpha, beta, !isMaximizing, qDepth - 1);
      game.undo();

      if (isMaximizing) {
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
      } else {
        if (score <= alpha) return alpha;
        if (score < beta) beta = score;
      }
    }

    return isMaximizing ? alpha : beta;
  }

  // Ordenação de lances MVV-LVA (Most Valuable Victim - Least Valuable Attacker)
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

  // Avaliação posicional estática (Material + Piece-Square Tables)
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
