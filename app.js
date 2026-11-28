/**
 * Aplicação Principal do Jogo de Xadrez
 * Gerencia o tabuleiro, regras oficiais via chess.js, relógios, áudio sintetizado e interação com a IA.
 */

// Estado global da aplicação
let game = new Chess();
let engine = new ChessEngine();

let gameMode = 'bot'; // 'bot' | 'local'
let botDifficulty = 'medio'; // 'facil' | 'medio' | 'dificil' | 'impossivel'
let userColor = 'w'; // 'w' | 'b'
let boardOrientation = 'w'; // 'w' | 'b'

let selectedSquare = null;
let legalMovesForSelected = [];
let lastMove = null;
let hintMove = null;
let isAiThinking = false;
let isSoundEnabled = true;

// Controle de tempo (relógio de xadrez)
let timeControl = 300; // segundos (0 = ilimitado)
let whiteTime = 300;
let blackTime = 300;
let timerInterval = null;

// Armazenamento para promoção pendente
let pendingPromotion = null;

// Áudio Sintetizado (Web Audio API)
class SoundEffects {
  constructor() {
    this.ctx = null;
  }

  init() {
    if (!this.ctx && typeof (window.AudioContext || window.webkitAudioContext) !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
  }

  playMove() {
    if (!isSoundEnabled) return;
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(140, this.ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.08);
  }

  playCapture() {
    if (!isSoundEnabled) return;
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(120, this.ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.12);
  }

  playCheck() {
    if (!isSoundEnabled) return;
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);

      gain.gain.setValueAtTime(0.25, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.07 + 0.15);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.15);
    });
  }

  playGameOver() {
    if (!isSoundEnabled) return;
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);

      gain.gain.setValueAtTime(0.3, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.1 + 0.4);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.4);
    });
  }
}

const sounds = new SoundEffects();

// Elementos do DOM
const chessBoardElem = document.getElementById('chessBoard');
const movesBodyElem = document.getElementById('movesBody');
const movesContainer = document.getElementById('movesContainer');
const gameStatusBadge = document.getElementById('gameStatusBadge');
const themeSelector = document.getElementById('themeSelector');
const soundToggleBtn = document.getElementById('soundToggleBtn');
const soundIcon = document.getElementById('soundIcon');

// Faixas de Jogadores
const topPlayerName = document.getElementById('topPlayerName');
const topPlayerBadge = document.getElementById('topPlayerBadge');
const topPlayerAvatar = document.getElementById('topPlayerAvatar');
const topClock = document.getElementById('topClock');
const topCaptured = document.getElementById('topCaptured');
const topPlayerStrip = document.getElementById('topPlayerStrip');

const bottomPlayerName = document.getElementById('bottomPlayerName');
const bottomPlayerBadge = document.getElementById('bottomPlayerBadge');
const bottomPlayerAvatar = document.getElementById('bottomPlayerAvatar');
const bottomClock = document.getElementById('bottomClock');
const bottomCaptured = document.getElementById('bottomCaptured');
const bottomPlayerStrip = document.getElementById('bottomPlayerStrip');

// Modais
const newGameModal = document.getElementById('newGameModal');
const difficultySection = document.getElementById('difficultySection');
const headerNewGameBtn = document.getElementById('headerNewGameBtn');
const cancelNewGameBtn = document.getElementById('cancelNewGameBtn');
const startNewGameBtn = document.getElementById('startNewGameBtn');

const promotionModal = document.getElementById('promotionModal');
const promoChoices = document.getElementById('promoChoices');

const gameOverModal = document.getElementById('gameOverModal');
const gameOverTitle = document.getElementById('gameOverTitle');
const gameOverDesc = document.getElementById('gameOverDesc');
const gameOverIcon = document.getElementById('gameOverIcon');
const gameOverRematchBtn = document.getElementById('gameOverRematchBtn');
const gameOverCloseBtn = document.getElementById('gameOverCloseBtn');

// Botões de Ação
const undoBtn = document.getElementById('undoBtn');
const hintBtn = document.getElementById('hintBtn');
const flipBoardBtn = document.getElementById('flipBoardBtn');
const copyPgnBtn = document.getElementById('copyPgnBtn');
const resignBtn = document.getElementById('resignBtn');

// Notificações Toast
const toastMsg = document.getElementById('toastMsg');
const toastText = document.getElementById('toastText');
const toastIcon = document.getElementById('toastIcon');

function showToast(text, icon = 'ℹ️') {
  toastText.textContent = text;
  toastIcon.textContent = icon;
  toastMsg.classList.add('show');
  setTimeout(() => {
    toastMsg.classList.remove('show');
  }, 2600);
}

// ==========================================
// RENDERIZAÇÃO DO TABULEIRO
// ==========================================

function renderBoard() {
  chessBoardElem.innerHTML = '';
  const board = game.board();
  const isFlipped = boardOrientation === 'b';

  // Verifica se o rei atual está em xeque para destacar
  let checkSquare = null;
  if (game.in_check()) {
    const turn = game.turn();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === 'k' && p.color === turn) {
          checkSquare = String.fromCharCode(97 + c) + (8 - r);
          break;
        }
      }
    }
  }

  for (let rowIdx = 0; rowIdx < 8; rowIdx++) {
    for (let colIdx = 0; colIdx < 8; colIdx++) {
      const r = isFlipped ? 7 - rowIdx : rowIdx;
      const c = isFlipped ? 7 - colIdx : colIdx;
      const sqName = String.fromCharCode(97 + c) + (8 - r);

      const isLight = (r + c) % 2 === 0;
      const squareDiv = document.createElement('div');
      squareDiv.className = `square ${isLight ? 'light' : 'dark'}`;
      squareDiv.dataset.square = sqName;

      // Coordenadas nas bordas
      if (colIdx === 0) {
        const rankSpan = document.createElement('span');
        rankSpan.className = 'square-coord rank';
        rankSpan.textContent = 8 - r;
        squareDiv.appendChild(rankSpan);
      }
      if (rowIdx === 7) {
        const fileSpan = document.createElement('span');
        fileSpan.className = 'square-coord file';
        fileSpan.textContent = String.fromCharCode(97 + c);
        squareDiv.appendChild(fileSpan);
      }

      // Destaques de último lance
      if (lastMove && (lastMove.from === sqName || lastMove.to === sqName)) {
        squareDiv.classList.add('last-move');
      }

      // Destaque de seleção
      if (selectedSquare === sqName) {
        squareDiv.classList.add('selected');
      }

      // Destaque de xeque
      if (checkSquare === sqName) {
        squareDiv.classList.add('in-check');
      }

      // Destaque de dica (hint)
      if (hintMove && (hintMove.from === sqName || hintMove.to === sqName)) {
        squareDiv.classList.add('hint-move');
      }

      // Marcadores de lance legal
      const moveTarget = legalMovesForSelected.find(m => m.to === sqName);
      if (moveTarget) {
        const marker = document.createElement('div');
        marker.className = moveTarget.captured ? 'valid-capture' : 'valid-dest';
        squareDiv.appendChild(marker);
      }

      // Peça
      const piece = board[r][c];
      if (piece) {
        const pieceDiv = document.createElement('div');
        pieceDiv.className = 'piece';
        pieceDiv.draggable = true;
        pieceDiv.dataset.square = sqName;
        pieceDiv.dataset.color = piece.color;
        pieceDiv.dataset.type = piece.type;

        const pieceKey = piece.color + piece.type;
        pieceDiv.innerHTML = PIECE_SVGS[pieceKey] || '';

        // Eventos de Drag & Drop
        pieceDiv.addEventListener('dragstart', (e) => handleDragStart(e, sqName));
        squareDiv.appendChild(pieceDiv);
      }

      // Eventos de clique e drop na casa
      squareDiv.addEventListener('click', () => handleSquareClick(sqName));
      squareDiv.addEventListener('dragover', (e) => e.preventDefault());
      squareDiv.addEventListener('drop', (e) => handleDrop(e, sqName));

      chessBoardElem.appendChild(squareDiv);
    }
  }

  updatePlayerStrips();
}

// ==========================================
// CONTROLE DE INTERAÇÃO (CLIQUE / ARRASTO)
// ==========================================

function handleSquareClick(sqName) {
  if (isAiThinking || game.game_over()) return;

  const currentTurn = game.turn();

  // Se estiver jogando contra o bot e não for a vez do usuário, bloqueia
  if (gameMode === 'bot' && currentTurn !== userColor) {
    return;
  }

  // Se já temos uma casa selecionada e clicou num destino válido
  if (selectedSquare) {
    const legalMove = legalMovesForSelected.find(m => m.to === sqName);
    if (legalMove) {
      checkAndExecuteMove(selectedSquare, sqName);
      return;
    }
  }

  // Caso contrário, tenta selecionar uma peça da cor do turno
  const piece = game.get(sqName);
  if (piece && piece.color === currentTurn) {
    selectedSquare = sqName;
    legalMovesForSelected = game.moves({ square: sqName, verbose: true });
    hintMove = null; // limpa dica ao selecionar
  } else {
    selectedSquare = null;
    legalMovesForSelected = [];
  }

  renderBoard();
}

let draggedSquare = null;

function handleDragStart(e, sqName) {
  if (isAiThinking || game.game_over()) {
    e.preventDefault();
    return;
  }

  const currentTurn = game.turn();
  if (gameMode === 'bot' && currentTurn !== userColor) {
    e.preventDefault();
    return;
  }

  const piece = game.get(sqName);
  if (!piece || piece.color !== currentTurn) {
    e.preventDefault();
    return;
  }

  draggedSquare = sqName;
  selectedSquare = sqName;
  legalMovesForSelected = game.moves({ square: sqName, verbose: true });
  renderBoard();
}

function handleDrop(e, targetSquare) {
  e.preventDefault();
  if (!draggedSquare) return;

  const fromSq = draggedSquare;
  draggedSquare = null;

  const legalMove = legalMovesForSelected.find(m => m.to === targetSquare);
  if (legalMove) {
    checkAndExecuteMove(fromSq, targetSquare);
  } else {
    selectedSquare = null;
    legalMovesForSelected = [];
    renderBoard();
  }
}

// ==========================================
// EXECUÇÃO DE LANCES E PROMOÇÃO
// ==========================================

function checkAndExecuteMove(from, to) {
  const piece = game.get(from);
  // Verifica se é promoção de peão
  if (piece && piece.type === 'p') {
    const isPromotionRank = (piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1');
    if (isPromotionRank) {
      pendingPromotion = { from, to, color: piece.color };
      openPromotionModal(piece.color);
      return;
    }
  }

  executeMove({ from, to });
}

function openPromotionModal(color) {
  promoChoices.innerHTML = '';
  const pieceTypes = [
    { type: 'q', name: 'Dama' },
    { type: 'r', name: 'Torre' },
    { type: 'b', name: 'Bispo' },
    { type: 'n', name: 'Cavalo' }
  ];

  pieceTypes.forEach(p => {
    const btn = document.createElement('div');
    btn.className = 'promo-piece-btn';
    btn.title = p.name;
    btn.innerHTML = PIECE_SVGS[color + p.type];
    btn.onclick = () => {
      promotionModal.classList.remove('active');
      if (pendingPromotion) {
        executeMove({
          from: pendingPromotion.from,
          to: pendingPromotion.to,
          promotion: p.type
        });
        pendingPromotion = null;
      }
    };
    promoChoices.appendChild(btn);
  });

  promotionModal.classList.add('active');
}

function executeMove(moveObj) {
  const moveResult = game.move(moveObj);
  if (!moveResult) return;

  lastMove = { from: moveResult.from, to: moveResult.to };
  selectedSquare = null;
  legalMovesForSelected = [];
  hintMove = null;

  // Toca som adequado
  if (game.in_checkmate() || game.game_over()) {
    sounds.playGameOver();
  } else if (game.in_check()) {
    sounds.playCheck();
  } else if (moveResult.captured) {
    sounds.playCapture();
  } else {
    sounds.playMove();
  }

  renderBoard();
  updateHistory();
  checkGameEnd();

  // Se o jogo continuar e for a vez do bot
  if (!game.game_over()) {
    if (gameMode === 'bot' && game.turn() !== userColor) {
      setTimeout(() => {
        triggerAiMove();
      }, 100);
    }
  }
}

// ==========================================
// TURNO DA INTELIGÊNCIA ARTIFICIAL
// ==========================================

async function triggerAiMove() {
  isAiThinking = true;
  gameStatusBadge.textContent = 'Computador pensando...';
  gameStatusBadge.className = 'game-status-badge in-game';

  // Garante que o navegador redesenhe o lance do usuário antes do cálculo
  await new Promise(r => setTimeout(r, 80));

  try {
    const bestMove = await engine.getBestMove(game, botDifficulty);
    if (bestMove) {
      executeMove(bestMove);
    }
  } catch (err) {
    console.error('Erro ao calcular lance da IA:', err);
  } finally {
    isAiThinking = false;
    updateStatusBadge();
  }
}

// ==========================================
// HISTÓRICO, CAPTURAS E STATUS
// ==========================================

function updateHistory() {
  const history = game.history({ verbose: true });
  movesBodyElem.innerHTML = '';

  for (let i = 0; i < history.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const whiteMove = history[i] ? history[i].san : '';
    const blackMove = history[i + 1] ? history[i + 1].san : '';

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="move-num">${moveNum}.</td>
      <td class="move-cell">${whiteMove}</td>
      <td class="move-cell">${blackMove}</td>
    `;
    movesBodyElem.appendChild(tr);
  }

  movesContainer.scrollTop = movesContainer.scrollHeight;
  updateCapturedPieces();
}

function updateCapturedPieces() {
  const history = game.history({ verbose: true });
  const capturedWhite = []; // peças brancas capturadas (possuídas por pretas)
  const capturedBlack = []; // peças pretas capturadas (possuídas por brancas)

  const pieceValues = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  let whiteScore = 0;
  let blackScore = 0;

  history.forEach(m => {
    if (m.captured) {
      if (m.color === 'w') {
        capturedBlack.push(m.captured);
        whiteScore += pieceValues[m.captured] || 0;
      } else {
        capturedWhite.push(m.captured);
        blackScore += pieceValues[m.captured] || 0;
      }
    }
  });

  const isFlipped = boardOrientation === 'b';
  const topColor = isFlipped ? 'w' : 'b';
  const bottomColor = isFlipped ? 'b' : 'w';

  // Renderiza peças capturadas no topo
  topCaptured.innerHTML = '';
  const topPieces = topColor === 'b' ? capturedWhite : capturedBlack;
  topPieces.sort((a, b) => (pieceValues[b] || 0) - (pieceValues[a] || 0));
  topPieces.forEach(p => {
    const span = document.createElement('span');
    span.className = 'captured-piece-mini';
    span.innerHTML = PIECE_SVGS[(topColor === 'b' ? 'w' : 'b') + p];
    topCaptured.appendChild(span);
  });

  // Renderiza peças capturadas na base
  bottomCaptured.innerHTML = '';
  const bottomPieces = bottomColor === 'w' ? capturedBlack : capturedWhite;
  bottomPieces.sort((a, b) => (pieceValues[b] || 0) - (pieceValues[a] || 0));
  bottomPieces.forEach(p => {
    const span = document.createElement('span');
    span.className = 'captured-piece-mini';
    span.innerHTML = PIECE_SVGS[(bottomColor === 'w' ? 'b' : 'w') + p];
    bottomCaptured.appendChild(span);
  });

  // Diferencial de pontos
  const diff = whiteScore - blackScore;
  if (diff !== 0) {
    const diffSpan = document.createElement('span');
    diffSpan.className = 'material-diff';
    if (diff > 0) {
      diffSpan.textContent = `+${diff}`;
      if (bottomColor === 'w') bottomCaptured.appendChild(diffSpan);
      else topCaptured.appendChild(diffSpan);
    } else {
      diffSpan.textContent = `+${Math.abs(diff)}`;
      if (bottomColor === 'b') bottomCaptured.appendChild(diffSpan);
      else topCaptured.appendChild(diffSpan);
    }
  }
}

function updatePlayerStrips() {
  const isFlipped = boardOrientation === 'b';
  const topColor = isFlipped ? 'w' : 'b';
  const bottomColor = isFlipped ? 'b' : 'w';
  const turn = game.turn();

  // Destaque de turno ativo
  topPlayerStrip.classList.toggle('active-turn', turn === topColor && !game.game_over());
  bottomPlayerStrip.classList.toggle('active-turn', turn === bottomColor && !game.game_over());

  if (gameMode === 'bot') {
    const diffNames = {
      facil: 'Fácil 🟢',
      medio: 'Médio 🟡',
      dificil: 'Difícil 🔴',
      impossivel: 'Impossível 🟣'
    };
    if (userColor === 'w') {
      bottomPlayerName.textContent = 'Você';
      bottomPlayerBadge.textContent = 'Brancas';
      bottomPlayerAvatar.textContent = '👤';

      topPlayerName.textContent = `Computador (${diffNames[botDifficulty]})`;
      topPlayerBadge.textContent = 'Pretas';
      topPlayerAvatar.textContent = '🤖';
    } else {
      bottomPlayerName.textContent = 'Você';
      bottomPlayerBadge.textContent = 'Pretas';
      bottomPlayerAvatar.textContent = '👤';

      topPlayerName.textContent = `Computador (${diffNames[botDifficulty]})`;
      topPlayerBadge.textContent = 'Brancas';
      topPlayerAvatar.textContent = '🤖';
    }
  } else {
    // Modo 2 jogadores local
    if (isFlipped) {
      bottomPlayerName.textContent = 'Jogador 2';
      bottomPlayerBadge.textContent = 'Pretas';
      bottomPlayerAvatar.textContent = '👤';

      topPlayerName.textContent = 'Jogador 1';
      topPlayerBadge.textContent = 'Brancas';
      topPlayerAvatar.textContent = '👤';
    } else {
      bottomPlayerName.textContent = 'Jogador 1';
      bottomPlayerBadge.textContent = 'Brancas';
      bottomPlayerAvatar.textContent = '👤';

      topPlayerName.textContent = 'Jogador 2';
      topPlayerBadge.textContent = 'Pretas';
      topPlayerAvatar.textContent = '👤';
    }
  }

  updateStatusBadge();
}

function updateStatusBadge() {
  if (isAiThinking) {
    gameStatusBadge.textContent = 'Computador pensando...';
    gameStatusBadge.className = 'game-status-badge in-game';
    return;
  }

  if (game.in_checkmate()) {
    gameStatusBadge.textContent = 'Xeque-mate!';
    gameStatusBadge.className = 'game-status-badge ended';
  } else if (game.in_draw()) {
    gameStatusBadge.textContent = 'Empate';
    gameStatusBadge.className = 'game-status-badge ended';
  } else if (game.in_check()) {
    const who = game.turn() === 'w' ? 'Brancas' : 'Pretas';
    gameStatusBadge.textContent = `Xeque nas ${who}!`;
    gameStatusBadge.className = 'game-status-badge in-game';
  } else {
    const who = game.turn() === 'w' ? 'Vez das Brancas' : 'Vez das Pretas';
    gameStatusBadge.textContent = who;
    gameStatusBadge.className = 'game-status-badge in-game';
  }
}

// ==========================================
// RELÓGIOS DE XADREZ
// ==========================================

function startTimer() {
  clearInterval(timerInterval);
  if (timeControl <= 0) {
    topClock.textContent = '∞';
    bottomClock.textContent = '∞';
    return;
  }

  whiteTime = timeControl;
  blackTime = timeControl;
  renderClocks();

  timerInterval = setInterval(() => {
    if (game.game_over()) {
      clearInterval(timerInterval);
      return;
    }

    if (game.turn() === 'w') {
      whiteTime--;
      if (whiteTime <= 0) {
        whiteTime = 0;
        clearInterval(timerInterval);
        handleTimeOut('w');
      }
    } else {
      blackTime--;
      if (blackTime <= 0) {
        blackTime = 0;
        clearInterval(timerInterval);
        handleTimeOut('b');
      }
    }
    renderClocks();
  }, 1000);
}

function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function renderClocks() {
  if (timeControl <= 0) return;
  const isFlipped = boardOrientation === 'b';
  const topSec = isFlipped ? whiteTime : blackTime;
  const botSec = isFlipped ? blackTime : whiteTime;

  topClock.textContent = formatClock(topSec);
  bottomClock.textContent = formatClock(botSec);

  topClock.classList.toggle('low-time', topSec <= 30 && topSec > 0);
  bottomClock.classList.toggle('low-time', botSec <= 30 && botSec > 0);
}

function handleTimeOut(colorFlag) {
  sounds.playGameOver();
  const loser = colorFlag === 'w' ? 'Brancas' : 'Pretas';
  const winner = colorFlag === 'w' ? 'Pretas' : 'Brancas';
  openGameOverModal(
    'Tempo Esgotado!',
    `O tempo das ${loser} acabou. As ${winner} venceram por tempo!`,
    '⏱️'
  );
}

// ==========================================
// FIM DE JOGO
// ==========================================

function checkGameEnd() {
  if (!game.game_over()) return;

  clearInterval(timerInterval);

  if (game.in_checkmate()) {
    const winnerColor = game.turn() === 'w' ? 'Pretas' : 'Brancas';
    let msg = `Xeque-mate! As ${winnerColor} venceram a partida.`;
    if (gameMode === 'bot') {
      const userWon = (winnerColor === 'Brancas' && userColor === 'w') || (winnerColor === 'Pretas' && userColor === 'b');
      msg = userWon ? 'Parabéns, você venceu o computador!' : 'O computador venceu por xeque-mate!';
    }
    openGameOverModal('Xeque-mate!', msg, '🏆');
  } else if (game.in_stalemate()) {
    openGameOverModal('Empate por Afogamento', 'O rei não possui lances legais e não está em xeque.', '🤝');
  } else if (game.in_threefold_repetition()) {
    openGameOverModal('Empate por Repetição', 'A mesma posição ocorreu 3 vezes consecutivas.', '🤝');
  } else if (game.insufficient_material()) {
    openGameOverModal('Empate por Material Insuficiente', 'Não há peças suficientes para aplicar xeque-mate.', '🤝');
  } else if (game.in_draw()) {
    openGameOverModal('Empate', 'A partida terminou empatada (regra dos 50 lances ou comum acordo).', '🤝');
  }
}

function openGameOverModal(title, desc, icon = '🏆') {
  gameOverTitle.textContent = title;
  gameOverDesc.textContent = desc;
  gameOverIcon.textContent = icon;
  gameOverModal.classList.add('active');
}

// ==========================================
// INICIALIZAÇÃO DE NOVA PARTIDA
// ==========================================

function startNewGame() {
  // Lê os dados do modal
  const modeVal = document.querySelector('input[name="gameMode"]:checked').value;
  const diffVal = document.querySelector('input[name="botDifficulty"]:checked').value;
  let colorVal = document.querySelector('input[name="playerColor"]:checked').value;
  const timeVal = parseInt(document.getElementById('timeControlSelect').value, 10);

  if (colorVal === 'random') {
    colorVal = Math.random() < 0.5 ? 'w' : 'b';
  }

  gameMode = modeVal;
  botDifficulty = diffVal;
  userColor = colorVal;
  boardOrientation = colorVal; // vira o tabuleiro para o jogador
  timeControl = timeVal;

  game.reset();
  lastMove = null;
  selectedSquare = null;
  legalMovesForSelected = [];
  hintMove = null;
  isAiThinking = false;

  newGameModal.classList.remove('active');
  gameOverModal.classList.remove('active');

  renderBoard();
  updateHistory();
  startTimer();

  showToast('Partida iniciada!', '♟️');

  // Se o bot joga de brancas, inicia pensando
  if (gameMode === 'bot' && userColor === 'b') {
    setTimeout(() => {
      triggerAiMove();
    }, 400);
  }
}

// ==========================================
// EVENTOS E BOTÕES DE AÇÃO
// ==========================================

// Tema do Tabuleiro
themeSelector.addEventListener('change', (e) => {
  document.body.setAttribute('data-theme', e.target.value);
});

// Alternar Som
soundToggleBtn.addEventListener('click', () => {
  isSoundEnabled = !isSoundEnabled;
  soundIcon.textContent = isSoundEnabled ? '🔊' : '🔇';
  showToast(isSoundEnabled ? 'Som ativado' : 'Som desativado', isSoundEnabled ? '🔊' : '🔇');
});

// Abertura e fechamento do modal de novo jogo
headerNewGameBtn.addEventListener('click', () => {
  newGameModal.classList.add('active');
});
cancelNewGameBtn.addEventListener('click', () => {
  newGameModal.classList.remove('active');
});
startNewGameBtn.addEventListener('click', startNewGame);

// Alternância de modo no modal
document.querySelectorAll('input[name="gameMode"]').forEach(radio => {
  radio.addEventListener('change', (e) => {
    difficultySection.style.display = e.target.value === 'bot' ? 'block' : 'none';
  });
});

// Desfazer lance (Undo)
undoBtn.addEventListener('click', () => {
  if (isAiThinking || game.history().length === 0) return;

  if (gameMode === 'bot') {
    // Desfaz o lance do bot e o do jogador
    game.undo();
    if (game.turn() !== userColor) {
      game.undo();
    }
  } else {
    game.undo();
  }

  const history = game.history({ verbose: true });
  lastMove = history.length > 0 ? { from: history[history.length - 1].from, to: history[history.length - 1].to } : null;
  selectedSquare = null;
  legalMovesForSelected = [];
  hintMove = null;

  renderBoard();
  updateHistory();
  showToast('Lance desfeito', '↩️');
});

// Pedir Dica (Hint)
hintBtn.addEventListener('click', async () => {
  if (isAiThinking || game.game_over()) return;

  showToast('Calculando melhor lance...', '💡');
  const best = await engine.getBestMove(game, 'dificil');
  if (best) {
    hintMove = { from: best.from, to: best.to };
    renderBoard();
    showToast(`Dica: mover de ${best.from} para ${best.to}`, '💡');
  }
});

// Girar tabuleiro
flipBoardBtn.addEventListener('click', () => {
  boardOrientation = boardOrientation === 'w' ? 'b' : 'w';
  renderBoard();
  showToast('Tabuleiro girado', '🔄');
});

// Copiar PGN
copyPgnBtn.addEventListener('click', () => {
  const pgn = game.pgn() || 'Partida vazia.';
  navigator.clipboard.writeText(pgn).then(() => {
    showToast('PGN copiado para a área de transferência!', '📋');
  }).catch(() => {
    prompt('Copie o PGN:', pgn);
  });
});

// Abandonar partida
resignBtn.addEventListener('click', () => {
  if (game.game_over()) return;
  if (confirm('Tem certeza de que deseja abandonar a partida?')) {
    clearInterval(timerInterval);
    const resigning = gameMode === 'bot' ? (userColor === 'w' ? 'Brancas' : 'Pretas') : (game.turn() === 'w' ? 'Brancas' : 'Pretas');
    const winner = resigning === 'Brancas' ? 'Pretas' : 'Brancas';
    openGameOverModal('Partida Abandonada', `As ${resigning} abandonaram. Vitória das ${winner}!`, '🏳️');
  }
});

// Botões do Modal de Fim de Jogo
gameOverRematchBtn.addEventListener('click', () => {
  gameOverModal.classList.remove('active');
  newGameModal.classList.add('active');
});

gameOverCloseBtn.addEventListener('click', () => {
  gameOverModal.classList.remove('active');
});

// Iniciação na carga da página
document.addEventListener('DOMContentLoaded', () => {
  renderBoard();
  updateHistory();
  startTimer();
});
