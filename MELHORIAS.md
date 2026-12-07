# TV alerts — bugs, correções e melhorias

Estado: código da cópia de trabalho em **0.6.0**; TVs .7, .3 e .23 em versões anteriores até à próxima instalação; Notification Center .7 **0.31.3** (cenas). Nome oficial do Shard: **NEWS** (id `match-alerts`). Por decisão do Marcelo, **não implementar** a chave API-Football (P1-5) nem a deduplicação de notícias (B5). ESPN é o fornecedor a usar. As três melhorias pedidas na última sessão estão feitas e fechadas abaixo; não há outras ideias em aberto.

---

## Pedido atual — feito em 0.5.30

### 1. Vários picks do mesmo desporto — feito (REMOVIDO: os outros desportos saíram, só futebol)
Antes, dois picks com o mesmo desporto colidiam: a rota de config dedupava por `sport|teamId`, então um segundo pick sem `teamId` (F1 / corridas) era descartado, e `buildWatches()` agrupava todos os picks sem equipa sob a mesma chave `other:<sport>:all`.
- `pickKey(p)` usa `sport|teamId` quando há equipa e `sport|name` quando não há. Dois clubes de basquetebol com ids diferentes são dois picks distintos; duas corridas com nomes diferentes também. Pick duplicado (mesmo desporto + mesmo id/nome) continua a ser dedupado.
- `buildWatches()` usa `other:<sport>:<teamId||name>` por pick, pelo que cada pick tem o seu `watchStatus`, o seu `last[]` e o seu baseline de eventos. O scoreboard da competição continua a ser descarregado uma vez e partilhado (`compEvents`), mas a análise é por pick.
- O painel mostra a etiqueta do desporto em cada pick e desactiva **Adicionar** quando `cfg.maxPicks` (10) é atingido.

### 2. `/api/last` público — feito
`GET /api/last` (e `OPTIONS`) devolve `{version, at, historyAt, status, watches, next, civ, last, log}` com `Access-Control-Allow-Origin: *`, para widgets ou um mini-site. `last` traz só os baselines públicos (`at`, `state`, `desc`, `our`, `opp`), sem chaves de dedupe. Não inclui `config`, `keys`, `hasKey`, `providers`, `feeds`, `geocode` nem qualquer segredo do `ctx.config`. `/api/state` mantém-se como está (uso interno do painel).

### 3. Separar `index.js` em módulos — feito
- `providers/espn.js`: scoreboard, teams, events/scorer, resumo, next-fixture (`compCache`, `sumCache`, `dayCache`, `nextHint`). Recebe por injecção `getJson`, `clean`, `addLog`, `fmtKick` e `OTHER`; não faz notificações nem HTTP próprio.
- `providers/af.js`: API-Football opcional; a chave vem de `getKey()` injetado e nunca fica no módulo.
- `news.js`: RSS + Google News, baselines por feed, orçamento global de 4 manchetes/poll e espaçamento de 1 s. Recebe `getUrl`, `banner`, `schedule`, `status`, etc.
- `index.js` mantém o cliente HTTP local, `banner()`/fila, config, watches, análise desportiva, tempo, proteção civil, rotas e scheduler. Tudo em ES5/ASCII, `require()` local permitido pelo Vetro, 8 ficheiros no bundle (dentro de 20 / 512 KB). Caches e persistência (`nextHints`, `history.newsSeen`) passaram a usar os accessors dos módulos.

---

## Feitos (não refazer)

| Versão | O que |
|---|---|
| 0.4.2 | Capsa seca/modo correcto no painel; teste sem fontes; idioma não apaga alterações; news test; aviso single-banner. |
| 0.4.4 | Lugares personalizados com pesquisa por nome (geocoder Open-Meteo), até 10. |
| 0.4.6 | A1 competição que falha, A2 resumo duplicado, A3 teto de notícias, A7 cache de scoreboard. |
| 0.5.0 | B3 próximo jogo + aviso antes do apito (ESPN dia-a-dia, partilhado, cache 1 h); B1 escudo; P1-1 som dinâmico; P1-2 guardar ao adicionar. |
| 0.5.6 | P1-3 teste do aviso antes do jogo. |
| 0.5.9 | P1-4 aviso único entre restarts (`ctx.config.nextNotified`). |
| 0.5.14 | B6 histórico persistido; B7 volume por secção. |
| 0.5.15 | B4 teto global de 4 banners/minuto, 1 s entre eles, fila sem perdas. |
| 0.5.16 | Avisos de tempo proactivos (chuva/vento/calor/trovoada). |
| 0.5.20 | B2 alertas por clube. |
| 0.5.21 | B9 diagnóstico no painel. |
| 0.5.22 | NEXT optimizado (salto ao último dia encontrado). |
| 0.5.27 | Painel com 6 separadores, secções recolhíveis, barra fixa, Previous/Next, Save all. |
| 0.5.28 | B10 teste por clube; simulação de golos no separador Futebol. |
| 0.5.29 | Uniformização do painel: `.stack` de cartões largos com secções `<details>`; Estilo agrupado em cada separador. |
| 0.5.30 | Vários picks do mesmo desporto; `/api/last` público; `index.js` dividido em `providers/espn.js`, `providers/af.js`, `news.js`. |
| 0.5.31 | Dois picks F1 distinctos seguem corridas diferentes (id do evento ESPN via `/api/races`); testes versionados em `tests/` com runner único; `test_flow.js` com assertions. |
| 0.5.32 | Higiene: fontes ASCII (`\u`/entidades), `dist/`/`build/` ignorados pelo git, `build.ps1` corre check-nc antes de pack/install e usa packer vendido em `tools/vetro/`. |
| 0.5.33 | `/api/races` lista a época inteira (com fallback); painel desactiva Adicionar sem id de corrida; fila de banners limitada com log de drops; erros de notify registados; `npm test` + CI; `build.ps1` valida versão nos docs e limpa bundles antigos. |
| 0.5.34 | Tradução de `mode`; picker F1 sem corridas passadas; log de fila como `notify`; botão Adicionar bloqueado sem lista; relatório de saúde dos fornecedores + Limpar registo; botão Testar tudo; remoção da duplicação de notícias de clube (só em Futebol). |
| 0.5.35 | Novo separador **Técnico** com o Diagnóstico (antes em Geral), como no Shard do Notification Center; teste de Proteção Civil passa a enviar sempre um banner (aviso já visto, sem avisos ou módulo desligado). |
| 0.5.36 | Separador Geral passa a chamar-se **SETUP**; os quatro interruptores de módulos mostram/ocultam as tabs correspondentes (Desporto = Futebol + Outros desportos; Proteção Civil usa `civ.enabled`); parâmetros mantidos. |
| 0.5.37 | Auditoria: timers órfãos de banners, envios após stop, erros HTTP do NC não registados, escalação laranja→vermelho perdida, testes manuais em corrida com polls, pick F1 antigo seguir corrida errada, baseline legado parar o desporto, query malformada, sim vazio restaurado, tipos de config silentemente coercidos, retenção de hints/avisos. 21 testes. |
| 0.5.38 | Design/accessibilidade (tema claro/escuro, tokens, max-width, ARIA, hidden, confirmação em 2 cliques, erro amigável, exemplos curl/rotas); cartão no Control center com ações Check now; `status()` com civ/saúde; gate ES5 no CI; PR para o catálogo oficial. |
| 0.5.39 | Correção do intervalo: `First Half` / `Second Half` da ESPN são tempo de jogo, não descanso; só `Halftime` / `Half Time` / `HT` / `Intervalo` com estado `in` anunciam "Intervalo". O apito inicial deixou de enviar "Começou o jogo" + "Intervalo" juntos (visto no Sporting–Manchester United aos 1'). Teste de regressão `tests/test_half_time.js` (22 testes). |
| 0.5.42 | Todos os 41 checkboxes substituídos por toggles no estilo do Vetro (pill, botão deslizante, estado On/Off sincronizado). |
| 0.5.43 | Módulos no SETUP distribuídos em colunas horizontais (`.modgrid`) em vez de lista vertical. |
| 0.5.44 | Ordem dos separadores alinhada com a dos módulos: SETUP, Desporto, Tempo, Notícias, Técnico. |
| 0.5.45 | Cartão «Agora» (linhas de estado e Verificar agora) movido de SETUP para Técnico. |
| 0.5.46 | Interface conforme `VETRO-UI-SHARDS.md`: tokens escuros do Vetro, todos os controlos em `.setting` com interruptor On/Off (Ligado/Desligado em PT), sem checkboxes; separadores com linha inferior, cartões/botões/campos com as medidas do Vetro. |
| 0.5.41 | Nome oficial **News**; PR 42 actualizado com a clarificação NC 0.3.1 vs 0.8.0+; `check-nc.ps1` com snapshot por TV; `build.ps1 -Install` multi-TV; Tempo com duas colunas (meteorologia | Proteção Civil) e Desporto com sub-tabs Futebol / Outros desportos.
| 0.5.40 | Penalties: `Penalty - Saved` / `Penalty - Missed` da ESPN (sem golo) passam a anunciar "Penalty falhado" com o nome do marcador; `Penalty Awarded` anuncia "Penalty marcado"; penalty convertido continua a ser golo. Dois interruptores novos no separador Futebol, ligados por omissão. Teste `tests/test_penalty.js` (23 testes). NC 0.14.1 (só tema `estadio`, sem campos novos no notify). |
| 0.6.0 | Cenas de jogo enviadas ao hub: `scenes.js`, layout de golo (barra/canto/barra inferior) no painel, `hold` + `dismiss`, fallback para banner; 34 testes. |
| várias | Vários clubes e competições, várias fontes, vários desportos, scoreboard só do clube escolhido, overlay, migração de configs antigas. |

---

## Ignorados por decisão do Marcelo

- **P1-5**: API-Football com chave real — o código existe, mas não se pede nem testa chave. ESPN é o fornecedor.
- **B5**: deduplicação de notícias — cada fonte mostra as suas manchetes.
- 8 (perfil `tv-alerts` no Notification Center): vai para o repositório do Notification Center, não para este Shard.
- 9 (pesquisa/filtro no painel): sem interesse.
- 10 (modo `both` com `action` no golo): preterido; o overlay actual é melhor.

---

## Nota de estado

TV: 3 clubes seguidos, 4 clubes de teste (Sporting/Benfica/Porto/Feyenoord), notícias **apenas Google News (PT)**, tempo em **Caldas da Rainha** (lat 39.40326, lon -9.13839), volumes todos em 100, aviso antes do jogo ligado a 30 min, teto global 4 banners/minuto.
Separadores (5): SETUP, Tempo (duas colunas: meteorologia e Proteção Civil), Notícias, Desporto (só futebol, com simulação de golos) e Técnico. Cada cartão tem secções recolhíveis; Estilo (Modo/Som/Volume) agrupado em cada secção.
Pontos de restauro: `_backup-tv-alerts-0.4.5-*` a `_backup-tv-alerts-0.5.29-*` em `C:\Users\marce\Documents\Projeto Padrão\`.

## 0.5.47 (2026-11-26)

Sending to the Notification Center: real 5 s time limit, the answer is read, up to 3 retries (network error, 429, 5xx, failed; not 400/403), and every notification has a `category`.

## 0.5.49 (2026-11-27)

Interface comum `VETRO-UI-SHARDS.md`: três separadores (Trabalho com sub-tabs, Definições, Sistema), cabeçalho com ícone 44px e frase, chips, EN/PT segmentado, cartões de Definições e Sistema em duas colunas com registo à direita. Sem cartão de silêncio e sem interruptor geral (backend não os suporta). 24/24 testes.

"Predefinição do Notification Center" em som, volume, modo e duração: primeira opção vazia nos selects de Som/Modo e sliders a começar em 0; os campos não vão no POST e o hub aplica o que está definido por emissor/categoria. Booleano `sound` guardado migra para `soft`. O texto Ligado/Desligado foi retirado dos interruptores: só o toggle aparece.

Alinhado com o Notification Center 0.29.0: `refreshApi()` lê `enums.sound` e `enums.mode` do hub, pelo que os selects de modo mostram `both`, `glass` e `panel` quando o hub os oferece (antes era lista fixa). A pré-visualização "Na TV" mostra o último aviso aceite pelo hub (`lastSent`), não a linha de um jogo antigo; rótulo `overlay` corrigido para "Barra em baixo"; ocupa agora toda a largura em todas as vistas (`.layout` em coluna, sticky removido), com os blocos de configuração por baixo. Separadores: Desporto, Tempo e Notícias passaram para o topo ao lado de Definições e Sistema (fim do separador "Trabalho"); Proteção Civil continua dentro de Tempo. Lista de clubes em matriz: clubes nas colunas, opções nas linhas (competições, notícias do clube, alertas) e um toggle em cada célula; cabeçalho só com "Remover" (sem "Herdar globais"). Clube novo começa com todos os alertas desligados, sem herdar os globais. IDs e `data-*` mantidos. 24/24 testes.

## 0.5.48 (2026-11-26)

Night quiet (23h-07h) removed from weather and news.

## 0.5.50

Dois emblemas (casa e fora) e destaque de quem marcou, nos golos reais e nos testes.

## 0.5.51

The look selector offers Samsung, full screen, glass bar and panel; a saved "overlay" is shown as the glass bar.

0.5.58: civil-protection warnings no longer get a cut title (the title is only the source, the headline goes first in the message); the Test button follows the same layout (see README.md).

0.5.57: cinco pedidos do revisor (PR 42), cada um com teste. Um aviso recusado com 429/erro de rede/5xx volta à fila interna (4/min, 1 s entre avisos) com `notBefore` do Retry-After, no máximo 3 tentativas, nunca depois do ttl original, cancelado no `stop()` (`tests/test_nc_retry.js`; o objeto de config do teste chama-se `configStore`, não `store`). O `ctx.config` só é escrito quando o conteúdo muda, ignorando a ordem das chaves e o `at` do baseline atualizado em cada sondagem (`tests/test_persist_changed.js`). A ESPN só consulta as competições guardadas nos clubes seguidos e nos outros desportos escolhidos; uma lista vazia não acrescenta pedidos e uma config antiga sem `comps` usa só a liga do clube (`tests/test_user_comps.js`). A Proteção Civil vem desligada nas instalações novas; blocos `civ` já guardados mantêm a definição (`tests/test_civ_default.js`). Ver README.md.

0.5.56: new setting "Match alert delay (s)" (0 to 120, default 0) to hold back goals, cards, half-time and full-time; a pure `matchView` function and a hidden layout card prepare the scene layouts (see README.md).

0.5.55: news headlines reach the screen whole (the title is only the source, the headline goes in the message, up to 200 characters, cut at a word); tests for it. (see README.md).
0.5.54: a goal against stays on screen as long as our goal; tidier settings panel; steadier tests (see README.md).

0.5.53: alerts carry sourceTime (when the source published) if the Notification Center supports it (see README.md).

0.5.52: nothing older than one hour is sent or shown (see README.md).

Outros desportos (NBA, MLB, NHL, NFL e Fórmula 1) removidos do código, painel, traduções, testes e documentação; só futebol. Config antiga `others` é ignorada e apagada no próximo guardar. Sem mudança de versão nem instalação nas TVs.

## 0.6.0 (2026-12-04)

Cenas de golo/jogo: o NEWS é dono do assunto (texto, cores, relógio do evento, layout) e o Notification Center só valida e desenha. Novo `scenes.js` (ES5, sem dependências, sem logótipos guardados) e definição `football.goalLayout` com três opções curtas EN/PT: `bar` (omissão, igual a hoje), `corner` e `bottom`. O cartão escondido de layouts em Definições foi reaproveitado e reduzido a esse seletor. `hold` de 12 s (evento até `hold-2`), remoção com `POST dismiss` quando o hub anuncia `dismiss`, e fallback para o banner normal se o hub for antigo ou recusar a cena. Testes `test_scenes.js` e `test_goal_scene.js`; 34/34. Só na cópia; sem commit/push/PR/instalação.

- 0.6.1: weather widget (`wxscene.js`): `square` (340x340 on the right, one block at a time: now, tomorrow, hours, next days; every block has the place and its own title, slides in from the right edge and out the same way), `horizontal` (whole bar on top) or `vertical` (whole bar on the right), or `text` (the old banner); Settings of Weather choose the layout and what to show, with a test button per layout; icons are drawn with boxes; the text banner stays as the fallback.
