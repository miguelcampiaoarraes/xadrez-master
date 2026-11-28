# Xadrez Master

Aplicativo web de xadrez com suporte a partidas locais para 2 jogadores e partidas contra computador com 4 níveis de inteligência artificial.

🌐 **Jogue online**: [https://miguelcampiaoarraes.github.io/xadrez-master/](https://miguelcampiaoarraes.github.io/xadrez-master/)

---

## Recursos

- **Modo Local**: Partidas no mesmo dispositivo (Pass & Play) com opção de rotação do tabuleiro.
- **Modo Contra Bot**: 4 níveis de dificuldade:
  - **Fácil**: Movimentos casuais com erros intencionais para iniciantes.
  - **Médio**: Avaliação posicional básica com profundidade moderada.
  - **Difícil**: Algoritmo Minimax com poda Alpha-Beta e Quiescence Search.
  - **Impossível**: Motor Stockfish integrado para partidas de alto nível.
- **Regras Oficiais**: Roque, captura en passant, promoção de peão com modal interativo, xeque, xeque-mate e empates oficiais.
- **Relógio de Partida**: Opções de tempo sem limite, 3 minutos, 5 minutos, 10 minutos e 15 minutos.
- **Áudio Nativo**: Efeitos sonoros acústicos gerados proceduralmente via Web Audio API.
- **Temas de Tabuleiro**: Verde torneio, madeira clássica, azul oceano e grafite escuro.
- **Ferramentas**: Histórico de jogadas, botão de dica, desfazer jogada e exportação PGN.

---

## Como Executar Localmente

Abra o arquivo `index.html` em qualquer navegador moderno ou execute `iniciar_jogo.bat` no Windows. Não requer conexão com a internet ou instalação de dependências adicionais.
