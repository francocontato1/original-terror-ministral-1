# PAVILHÃO 13

Jogo de terror em primeira pessoa, single-player, que roda direto no navegador.
Você acorda num pavilhão hospitalar abandonado à noite. Encontre 3 fusíveis,
restaure a energia e escape pela saída — sem fazer barulho. Algo anda pelos
corredores, ouve cada passo seu e caça à vista.

## Como rodar

Requisitos: Node.js 18+ (testado no 22).

```bash
npm install
npm run build
npm start
```

Abra http://127.0.0.1:8077 em Chrome/Edge/Firefox moderno (WebGL2 + Web Audio
obrigatórios). A porta pode ser trocada com `GAME_PORT=9000 npm start`.

Durante o desenvolvimento, rebuild automático ao salvar:

```bash
npx esbuild src/main.js --bundle --format=iife --outfile=public/game.js --watch
```

## Controles

| Tecla | Ação |
|---|---|
| `W A S D` | Mover (`Shift` correr, `Ctrl` agachar) |
| Mouse | Olhar |
| Clique esq. | Interagir (portas, itens, quadro de fusíveis) |
| `F` | Lanterna |
| `Esc` | Pausar |

## Objetivo

1. Explore o pavilhão e colete **3 fusíveis** (banheiro, depósito, pavilhão B).
2. Instale-os no **quadro de fusíveis** do corredor.
3. Com a energia restaurada, a porta de saída dupla destrava no fim do corredor.
4. Fuja. O monstro fica mais agressivo quando a energia liga.

Dicas: correr faz barulho; a lanterna revela você à distância; a respiração
ofegante e o coração acelerado indicam que ele está perto.

## Tecnologia

- **three.js 0.180** (WebGL2) — renderer com `ACESFilmicToneMapping`,
  sombras PCF suaves, névoa exponencial, `MeshStandardMaterial` PBR.
- **JavaScript ES modules**, empacotado com **esbuild** (bundle IIFE ~550 kB).
- **Pipeline pós-processado**: EffectComposer + Bloom (Unreal) + shader
  customizado (vinheta, grão de filme, aberração cromática, distorção de medo,
  pulso de dano, fade).
- **Web Audio API** — 13 gravações reais (decodificadas em buffers) com
  espacialização 3D HRTF (PannerNode), + camadas procedurais (room tone de
  brown noise, drone sub-grave, batimento cardíaco, sussurros, rosnado) e
  compressor no bus master.
- **Level procedural** — corredor + 6 salas construídos por código com portas
  articuladas (pivô), colisores AABB com deslize, mobília e navegraph BFS para
  a IA.
- **IA do monstro** — máquina de estados (dormant → wander → investigate →
  hunting), audição por ruído gerado pelo jogador, visão por raycast em cone,
  pathfinding no grafo de navegação.
- **Testes E2E headless** com Puppeteer/Chrome (SwiftShader) em `test/`.

## Estrutura

```
src/
  main.js      loop de jogo, estados, interação, HUD
  level.js     geometria do nível, portas, colisores, nav graph
  player.js    controle FPS, colisão, lanterna, ruído
  monster.js   IA, corpo procedural, animação, percepção
  audio.js     motor de áudio (buffers reais + camadas procedurais)
  effects.js   tempestade, relâmpagos, poeira, eventos assombrados
  postfx.js    pipeline pós-processado
  materials.js materiais PBR (texturas fotoscaneadas)
  items.js     fusíveis, baterias, notas, quadro de fusíveis
public/
  textures/    14 sets PBR (albedo/normal/roughness/AO)
  audio/       13 gravações reais
test/          testes E2E headless (Puppeteer)
```

## Licenças

Código sob MIT (veja [LICENSE](LICENSE)). Texturas e áudios têm licenças
próprias — veja [CREDITS.md](CREDITS.md).
