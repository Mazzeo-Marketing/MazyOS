# MazyOS para VS Code e Antigravity: arquitetura

Este documento é o contrato de trabalho da extensão. Quem mexe em `src/`, `webview/`
ou `tests/` lê isto antes.

## O que a extensão é

O MazyOS é um plugin do Claude Code (a raiz deste repositório): memória do negócio em
`_memoria/`, identidade em `identidade/`, 17 skills. A extensão leva o mesmo sistema pra
dentro do VS Code e do Antigravity IDE (que é um fork do VS Code e instala extensões do
Open VSX) e deixa o usuário escolher **qual agente roda as skills**, cada um com a conta
que ele já paga, pelo caminho oficial de cada fabricante:

| Agente (`AgenteId`) | CLI que a extensão chama | Conta | Login oficial |
| --- | --- | --- | --- |
| `claude` | Claude Code (`claude`) | Claude Pro, Max ou Team, ou chave da API da Anthropic | `claude auth login` |
| `codex` | Codex CLI (`codex`) | ChatGPT Plus, Pro ou Business, ou chave da API da OpenAI | `codex login` (navegador) ou `codex login --device-auth` |
| `antigravity` | Antigravity CLI (`agy`) | Conta Google (cota do Antigravity: Gemini, Claude e GPT-OSS) | o próprio `agy` abre o login no navegador na primeira execução |

A extensão **nunca** fala com as APIs dos fabricantes por conta própria nem reaproveita
token de outro produto. Na tela, cada agente é um **motor** (motor Claude, motor GPT, motor
Antigravity). Ela monta o serviço, chama o CLI em modo headless com saída em
JSON por linha e desenha o que acontece. Chave de API, quando o usuário preferir, fica no
`SecretStorage` do editor e entra só como variável de ambiente do processo do CLI
(`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`). O Antigravity não aceita chave: é login Google.

## Pastas

```
vscode/
  package.json            manifesto da extensão (contribuições, comandos, configurações, a vista "Oficina")
  esbuild.mjs             dois bundles: dist/extension.js (Node) e dist/webview.js (+ .css)
  scripts/preparar-plugin.mjs  copia ../skills e ../templates pra vscode/mazyos/ (vai no .vsix)
  scripts/gerar-emblemas.mjs   exporta as 17 ferramentas de webview/emblemas.tsx (e o chaveiro da OS
                          avulsa) pra media/emblemas/, um SVG por tema, e a tecla Abrir OS da barra de título
  scripts/gerar-casca.mjs      desenha a casca de uma geometria só (a cabeça do Mazy e os olhos): a barra de
                          atividades, a vista, a aba do console e a fonte de glifos da barra de status
  media/                  a casca (ver "A casca", abaixo), os emblemas gerados e as capturas do README
                          (capturas/, fora do .vsix). Todo arquivo da raiz de media/ é usado por alguém:
                          casca.spec.ts falha com desenho solto
  src/
    extension.ts          activate(): registra comandos, painel, console, barra de status, watchers
    host.ts               o coração do host: estado, fotos completas pras webviews, as intenções que elas mandam
    shared/protocolo.ts   tipos trocados entre host e webview (sem vscode, sem node, sem DOM)
    shared/contas.ts      as contas que host e interface fazem em comum (ver "As contas compartilhadas")
    nucleo/               lógica pura, testável sem vscode:
      memoria.ts          lê _memoria/*.md e identidade/design-guide.md (porte de ../hooks/memoria.ts)
      sistema.ts          o texto de regras que vai no serviço (porte de ../hooks/sistema.ts)
      catalogo.ts         lista as skills do plugin embutido + metadados (grupo, modo, exemplo, verbo)
      historico.ts        o número da OS (ContadorDeOS no workspaceState), numerar o histórico antigo, compactar
      vigia.ts            as regras do vigia da pasta: o que fica de fora, de quem é o arquivo, a rajada
      envio.ts            quem faz um envio (motor e modelo só praquele envio), a cobrança, a forma das mensagens
      arquivos.ts         o caminho preso na pasta do negócio e como cada tipo de arquivo abre
      pedido.ts           monta o prompt final: regras + memória + skill + o serviço que a pessoa escreveu
    agentes/
      tipos.ts            interface Agente e tipos internos
      processo.ts         acha o binário, roda o CLI, parte a saída em linhas, cancela, timeouts
      claude.ts codex.ts antigravity.ts   um adaptador por CLI (detecção, auth, modelos, comando, terminal)
      parsers/            uma função pura por CLI: linha de stdout -> EventoExecucao[]
    execucoes.ts          gerencia as OS em andamento, o número de cada uma e o histórico (workspaceState)
    vigia.ts              o observador de arquivos do editor, ligado só enquanto tem OS na bancada
    ui/                   a casca do lado do editor
      painel.ts           WebviewViewProvider da barra lateral (view mazyos.painel, a vista "Oficina")
      status.ts           a barra de status na língua da oficina (a linha curta da OS, os olhos, a fila, a dica)
      ferramentas.ts      o gaveteiro rápido do editor (MazyOS: Abrir OS com uma ferramenta)
      console.ts          WebviewPanel do console (abre ao lado do editor; a aba diz a linha curta da OS)
      html.ts             monta o HTML das webviews com CSP, nonce e URIs do dist/
  webview/
    main.tsx              ponto de entrada; lê window.mazyos.view e monta <Painel/> ou <Console/>
    oficina.ts            derivações puras da oficina (número da OS, verbo conjugado, passos da leitura,
                          rastro, pose do Mazy, tempos, custo, plaqueta, busca das ferramentas); reexporta
                          as contas compartilhadas com os mesmos nomes
    emblemas.tsx          as peças desenhadas pro produto: Emblema (as 17 ferramentas), Icone, Cracha (o
                          motor), MarcaArquivo
    markdown.tsx          a resposta: conversor próprio de Markdown (elementos React, nunca HTML cru)
    estado.ts, ponte.ts   a loja da interface (estado, avisos, tempos dos eventos, useGuardado) e o canal com o host
    util.ts               as miudezas comuns (movimento reduzido e companhia)
    componentes/          a interface (React 19), uma peça por arquivo (ver "As peças", abaixo)
    estilos/              CSS puro, entrada única mazyos.css que importa as partes na ordem; tokens.css manda
                          em todo número e cor (noite, dia e alto contraste). Nenhum outro .css tem literal de cor
    fontes/               Big Shoulders 900 e Bricolage Grotesque em .woff2 (subconjunto latino) + OFL.txt
    imagens/              o Mazy nas quatro poses da oficina (mestre, bancada, pronto, pane), em 240 e 480 px
                          (.webp, entram pelo CSS, viram arquivos no dist/)
    mock.ts, dev.html     o host de mentira pra abrir a interface no navegador (parâmetros no cabeçalho do dev.html);
                          só existe no bundle de desenvolvimento: com NODE_ENV=production (--producao) o ramo do
                          mock em ponte.ts é código morto e o esbuild tira o mock.ts (a Ótica Central do exemplo não
                          vai pro .vsix)
    amostras/             as imagens de exemplo que o dev.html mostra como prévia (só desenvolvimento, fora do .vsix)
  tests/                  vitest (*.spec.ts); fixtures/*.jsonl são saídas reais dos três CLIs. Guardas da
                          interface: verbos.spec.ts (a tabela do catálogo igual à de ../hooks/verbos.ts),
                          interface.spec.ts (sem biblioteca de ícones, nada solto em webview/), emblemas.spec.ts,
                          oficina.spec.ts, contas-da-oficina.spec.ts, markdown.spec.ts. Do host com o editor de
                          mentira (`vi.mock('vscode')`): execucoes.spec.ts (vigia, parada, continuação,
                          cobrança), host.spec.ts (abrir, mandar com outro motor), casca.spec.ts (barra de
                          status, os olhos, a fila, a aba do console, o gaveteiro rápido, a língua da casca
                          e media/ sem desenho solto); e as regras puras em vigia.spec.ts, envio.spec.ts,
                          numero-da-os.spec.ts, memoria.spec.ts, catalogo.spec.ts, pedido.spec.ts,
                          parsers.spec.ts, processo.spec.ts, agentes.spec.ts, loja.spec.ts
  mazyos/                 gerado por `npm run preparar`: skills/, templates/, plugin.json (ignorado no git)
```

Regras de código:

- Nomes em português, como no plugin (`memoria`, `pedido`, `execucao`). Identificadores
  técnicos de fora (`activate`, `WebviewViewProvider`, nomes de flags) ficam como são.
- `src/nucleo/`, `src/agentes/parsers/` e `src/shared/` **não importam `vscode`**. Isso é o
  que permite testar com vitest. Tudo que depende do editor fica em `src/ui/`,
  `src/execucoes.ts` e `src/extension.ts`. Os adaptadores em `src/agentes/*.ts` recebem o que
  precisam (caminhos, env, callbacks) por parâmetro e usam só `node:*`.
- Nada quebra a extensão: erro de CLI vira `EventoExecucao` de tipo `fim` com `status: 'erro'`
  e um aviso na interface. Falha de detecção vira `auth.estado = 'ausente'`/`'desconhecido'`.
- Nunca imprimir chaves ou tokens em log, toast ou console.
- Nunca escrever dentro de `vscode/mazyos/` em tempo de execução (é a cópia do plugin).

## Fluxo de uma OS (uma execução em modo "tarefa")

1. A interface manda `{ tipo: 'rodar', skill?, pedido, agente?, modelo? }` (o campo `pedido` do
   protocolo é o texto do serviço). `agente` e `modelo` valem
   só praquele envio (mandar de novo com outro, passar pra outro): o host não grava configuração
   nenhuma, e sem eles roda com o padrão da casa (`nucleo/envio.ts`, `quemFazOEnvio`). Toda mensagem da
   interface passa por `mensagemValida` antes do `switch`.
2. `execucoes.ts` cria uma `Execucao` (id curto, **número da OS**, motor e modelo do envio) e
   avisa a interface com `{ tipo: 'execucao' }`. O número é o da oficina: em ordem, por pasta, de 1 a
   999 e de volta pro 1 (`ContadorDeOS`, chave `mazyos.os` do `workspaceState`; a chave de antes,
   `mazyos.senha`, é lida uma vez, e execução guardada com o campo `senha` ganha `numero`). Junto vai a
   `cobranca`, como a conta estava ligada nessa hora: `'chave'` com chave de API guardada no cofre
   (ou conta do programa pela chave), `'assinatura'` conectado pelo plano, nada quando não se sabe
   (`cobrancaDe`). Com `'assinatura'` o custo não é cobrança: a interface não mostra dólar.
3. `nucleo/pedido.ts` monta o prompt (seção "Composição do pedido" abaixo).
4. O adaptador do agente devolve `{ comando, args, env, stdin? }`; `processo.ts` faz o spawn
   com `cwd` = raiz do workspace, **stdin fechado** depois de escrever o prompt (o Codex e o
   Claude esperam EOF; sem isso o processo fica pendurado).
5. Cada linha de stdout passa pelo parser do agente e vira zero ou mais `EventoExecucao`,
   mandados pra interface com `{ tipo: 'evento', id, evento }` e acumulados na `Execucao`.
6. No fim (evento `fim`), a `Execucao` recebe `estado`, `resposta`, `sessao`, `custoUsd`;
   o histórico vai pro `workspaceState` (últimas 20, com os eventos de texto juntados).
7. Se o pedido mexeu em `_memoria/` ou `identidade/design-guide.md`, o watcher relê o
   workspace e manda um `estado` novo.

Parar (`cancelar`): `SIGTERM` no processo; se não sair em 2 s, `SIGKILL`. A execução termina com
`status: 'cancelado'` e `parada`: `'usuario'` quando a pessoa mandou parar (`cancelar`), `'encerrado'`
quando o editor fechou ou a extensão desligou (`cancelarTodas`, e o que estava `rodando` no histórico
ao abrir de novo). Cancelado pelo próprio programa (o `CANCELED` do Antigravity) fica sem `parada`: a
interface não acusa ninguém.

### O vigia da pasta (o que um comando gerou)

O parser só relata o que o agente escreveu por ferramenta de escrita (Write, Edit, `write_to_file`).
O que sai de um comando (`node render.js` gerando os seis PNG do carrossel) não passa por ela. Por
isso o host observa a pasta do negócio **enquanto tem execução rodando** (`src/vigia.ts`, um
`FileSystemWatcher` em `**/*`, ligado na primeira execução que começa e desligado quando a última
termina, por contagem; erro no preparo e cancelamento também desligam) e relata o que apareceu ou
mudou como `{ tipo: 'arquivo', origem: 'pasta' }`. As regras são puras, em `nucleo/vigia.ts`:

- **Fica de fora**: `.git`, `node_modules`, `__pycache__`, qualquer pasta ou arquivo oculto (começa com
  ponto), temporários (`.tmp`, `.swp`, `~`, `~$`, `.crdownload`, `.part`, `.lock`, o `4913` do vim,
  `arquivo.tmp.123`), pastas (só arquivo entra) e o que o próprio MazyOS grava (salvar a resposta em
  `saidas/` anota o caminho e o vigia ignora por 10 s).
- **Não repete**: o que a ferramenta já relatou não vira evento de novo; apagado só entra se o
  arquivo estava no que foi entregue (o temporário que ninguém viu não vira linha).
- **De quem é**: com mais de uma execução rodando, o arquivo vai pra que já escreveu naquela pasta
  (por qualquer evento `arquivo`); se mais de uma escreveu, pra que começou por último entre elas;
  sem pista, pra que começou por último.
- **Sem inundar**: as mudanças viram um lote quando a pasta fica quieta por 600 ms (ou 2 s depois da
  primeira, no máximo); criado e editado na mesma rajada é um criado, criado e apagado some. O lote
  que ainda está juntando é solto antes do evento `fim`, pra entrar no que foi entregue. Cada execução
  relata no máximo 100 arquivos da pasta; passou disso, um aviso só.

O que muda depois do fim não entra em ninguém. Um arquivo gravado no último instante pode chegar do
sistema depois do `fim` e ficar de fora (o observador do editor tem atraso de dezenas de ms).

Skills de modo `conversa` (as que entrevistam o usuário: `instalar`, `novo-projeto`,
`mapear-rotinas`, `atualizar`, `criacao-canonica-de-skills`, `prospecta-maps`) não rodam
no console: a extensão escreve o prompt num arquivo temporário e abre o CLI **interativo**
num terminal do editor com esse prompt inicial (`claude "<prompt>"`, `codex "<prompt>"`,
`agy --prompt-interactive='<prompt>'`). No terminal o usuário conversa com o agente até o fim.
Pra não estourar a linha de comando, o texto vai pelo arquivo: no zsh/bash,
`claude "$(cat '/caminho/pedido.md')"`; no PowerShell, `claude (Get-Content -Raw 'C:\...\pedido.md')`.

## Os três CLIs em modo headless

Tudo abaixo foi verificado nesta máquina (Claude Code 2.1.318, Codex 0.166.0, Antigravity
CLI 1.5.0); as saídas reais estão em `tests/fixtures/`.

### Claude Code

```
claude -p --output-format stream-json --verbose --permission-mode <modo> [--model <id>] [--resume <sessao>]
```

- O prompt vai pelo **stdin** (com `-p` e sem prompt posicional, o Claude lê o stdin até EOF).
- `--verbose` é obrigatório com `stream-json` em `-p`.
- Permissões: `edicoes` → `--permission-mode acceptEdits`; `tudo` → `--permission-mode bypassPermissions`.
- Eventos (uma linha JSON por evento): `{"type":"system","subtype":"init","session_id","model","tools":[...]}`,
  `{"type":"assistant","message":{"content":[{"type":"text","text"}|{"type":"tool_use","id","name","input"}]}}`,
  `{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id","content","is_error"?}]}}`,
  `{"type":"result","subtype":"success"|"error_*","result":"<texto final>","is_error","session_id","total_cost_usd","duration_ms","num_turns"}`.
  Pode vir `{"type":"rate_limit_event",...}` (ignorar). Com `--include-partial-messages` viriam
  `stream_event` com deltas; não usamos por padrão (o texto chega por mensagem inteira).
- Arquivo editado: `tool_use` com `name` em `Write`/`Edit`/`MultiEdit`/`NotebookEdit` e `input.file_path`.
- Auth: `claude auth status` imprime JSON `{loggedIn, authMethod ("claude.ai"), email, subscriptionType ("max"), loginExpiresAt, ...}`.
  Login: `claude auth login`. Logout: `claude auth logout`. Com `ANTHROPIC_API_KEY` no ambiente o CLI usa a chave.
- Modelos: lista fixa de apelidos que o CLI aceita: `opus`, `sonnet`, `haiku` (rótulos: "Opus, o mais capaz", "Sonnet, equilíbrio", "Haiku, o mais rápido"), mais "padrão do Claude Code" (= sem `--model`).
- Instalação: `npm install -g @anthropic-ai/claude-code` (ou o instalador nativo em claude.ai/code).

### Codex

```
codex exec --json -s <sandbox> --skip-git-repo-check -C <cwd> [-m <modelo>] -
```

- O `-` final diz que o prompt vem pelo stdin. Mesmo com prompt posicional o Codex lê o
  stdin ("Reading additional input from stdin..."), então **sempre** fechar o stdin.
- Permissões: `edicoes` → `-s workspace-write`; `tudo` → `--dangerously-bypass-approvals-and-sandbox`.
- Eventos: `{"type":"thread.started","thread_id"}`, `{"type":"turn.started"}`,
  `{"type":"item.started"|"item.updated"|"item.completed","item":{"id","type","..."}}` onde `item.type` é
  `agent_message` (`text`), `reasoning` (`text`), `command_execution` (`command`, `aggregated_output`, `exit_code`, `status`),
  `file_change` (`changes:[{path, kind:"add"|"update"|"delete"}]`, `status`), `mcp_tool_call`, `web_search`, `todo_list`, `error` (`message`);
  `{"type":"turn.completed","usage":{...}}`, `{"type":"turn.failed","error":{"message"}}`, `{"type":"error","message"}`.
  Itens `error` com "Under-development features enabled" são aviso, não erro.
- A resposta final é o último `agent_message` completado.
- Retomar: `codex exec resume <thread_id> -` (mesmas flags).
- Auth: `codex login status` imprime "Logged in using ChatGPT" | "Logged in using an API key" | "Not logged in" (sai com 1).
  Login: `codex login` (navegador) ou `codex login --device-auth`. Logout: `codex logout`.
  Chave: variável `OPENAI_API_KEY` no ambiente do processo.
- Modelos: `~/.codex/models_cache.json` tem `{"models":[{"slug": "..."}]}` com o que a conta aceita
  (nesta máquina: `gpt-6-luna`, `gpt-5.6-terra`, `gpt-5.6-luna`...). O `model` do `~/.codex/config.toml`
  pode apontar pra um modelo que a conta do ChatGPT não aceita: aí o `turn.failed` diz
  "model is not supported when using Codex with a ChatGPT account" e a interface sugere trocar o modelo.
- Instalação: `npm install -g @openai/codex` ou `brew install codex`.

### Antigravity CLI (`agy`)

```
agy --input-format stream-json --output-format stream-json --mode <modo> [--model <id>] [--conversation <id>]
```

- O prompt vai pelo **stdin**, como uma linha NDJSON, e depois o stdin fecha:
  `{"event":"user","message":{"content":"<prompt>"}}` (`content` aceita string ou
  `[{"type":"text","text":"..."}]`). Verificado nesta máquina (`tests/fixtures/agy-stdin.jsonl`).
  Com `--input-format stream-json` qualquer `-p` é descartado. A forma `agy -p "<prompt>"` também
  existe, mas `-p` solto engole a flag seguinte como prompt; só usar com o prompt curto e por último.
- Permissões: `edicoes` → `--mode accept-edits` (aprova criar e editar arquivos no workspace; comando
  de terminal que exigiria aprovação é negado de leve: a execução continua, sai com 0 e o aviso vai
  pro stderr); `tudo` → `--dangerously-skip-permissions`. Leitura só: `--mode plan`.
- Eventos: `{"event":"init","conversation_id","init":{"model","cwd","tools":[...],"permission_mode"}}`,
  `{"event":"step_update","step_update":{"conversation_id","step_index","state":"ACTIVE"|"DONE","step_type":"user_input"|"agent_response"|"tool"|"checkpoint","text_delta"?,"tool_name"?,"tool_info"?:{"name","parameters","output"?,"error"?:{"type","message"}},"usage"?,"duration_seconds"?,"subagent_info"?}}`,
  `{"event":"result","result":{"conversation_id","status":"SUCCESS"|"ERROR"|"CANCELED"|"INTERRUPTED"|"INVALID","response","error"?,"duration_seconds","num_turns","usage"}}`.
  `agent_response` chega em deltas (`text_delta`) com o mesmo `step_index`; juntar. Ferramentas de
  escrita têm `tool_name` como `write_to_file`, `replace_file_content`, `multi_replace_file_content`
  (o parâmetro do caminho vem em `tool_info.parameters` com nomes como `TargetFile`/`Path`; usar o
  primeiro valor que pareça caminho). Diagnósticos vão pro stderr; stdout é só o NDJSON.
- Retomar: `--conversation <conversation_id>` ou `--continue`. `--print-timeout` padrão 0 (sem limite).
- Auth: não há subcomando de login nem de status. O login acontece no navegador ao abrir o `agy`
  interativo (a extensão abre um terminal com `agy` e explica). Headless usa a credencial guardada no
  keyring do sistema; sem login, o CLI sai com erro "authentication required" em vez de travar.
  Pra checar: `agy models` lista `id<TAB>rótulo` quando logado; sem login a saída contém
  "not logged into Antigravity"/"authentication required". Conta ativa: `~/.gemini/google_accounts.json`
  → `active` (um e-mail; mostrar, nunca logar). Logout só pelo comando `/logout` dentro do `agy`
  interativo. Alternativa sem conta: `"modelProvider": "gemini"` em
  `~/.gemini/antigravity-cli/settings.json` + `GEMINI_API_KEY`; a extensão não mexe nisso, só documenta.
- Modelos: `agy models` (nesta máquina: `gemini-4-argon-{low,medium,high}`, `gemini-3.8-flash-*`,
  `claude-opus-5-5-*`, `claude-sonnet-5-5-*`, `gpt-oss-120b-medium`).
- Instalação: o instalador em antigravity.google (o binário cai em `~/.local/bin/agy`).

### Achar o binário

O VS Code aberto pelo Dock do macOS tem um PATH curto. Ordem: `mazyos.caminhos.<id>` nas
configurações → `PATH` do processo → pastas conhecidas (`~/.local/bin`, `/opt/homebrew/bin`,
`/usr/local/bin`, `~/.claude/local`, `~/.npm-global/bin`, `~/.volta/bin`, `~/.bun/bin`,
`~/.nvm/versions/node/*/bin`, no Windows `%APPDATA%\npm` e `%LOCALAPPDATA%\Programs`) → por
último, um shell de login **não interativo** com timeout de 3 s (`zsh -lc 'whence -p claude'`,
`bash -lc 'type -P claude'`; nunca `-i`, porque o `.zshrc` do usuário pode ter aliases como
`alias claude='claude --dangerously-skip-permissions'`). No Windows, binários do npm são `.cmd`:
rodar via `cmd /c`.

Detecção e auth rodam em paralelo no `activate` e de novo em `recarregar`; cada chamada tem
timeout (5 s detecção, 15 s `agy models`) e cache de 60 s.

## Composição do pedido (`nucleo/pedido.ts`)

O prompt é o mesmo pros três agentes. Estrutura, em Markdown:

```
# MazyOS

<regras do sistema, enxutas: porte de ../hooks/sistema.ts sem as partes que falam de /mazyos:<skill>>
Responda em português do Brasil. Trabalhe só dentro da pasta <raiz>. Entregáveis vão em saidas/
(ou onde a skill mandar). No fim, resuma o que fez e liste os arquivos criados ou alterados com o caminho.

## Memória do negócio
### _memoria/empresa.md
<conteúdo, só se preenchido>
### _memoria/preferencias.md ...
### _memoria/estrategia.md ...
### identidade/design-guide.md ... (sempre que preenchido; é curto)

## Skill: <nome>
<corpo da SKILL.md sem o frontmatter, com substituições>

## Pedido
<texto do usuário>
```

Substituições no corpo da skill: `${CLAUDE_PLUGIN_ROOT}` → caminho absoluto de `vscode/mazyos`;
`${CLAUDE_SKILL_DIR}` → `vscode/mazyos/skills/<nome>`; `/mazyos:<outra-skill>` → "a skill
<outra-skill> do MazyOS" (os CLIs não têm o plugin carregado). Sem skill (pedido livre), a
seção "Skill" não entra e a lista de skills disponíveis entra em uma linha, pra o agente
poder sugerir uma.

## Catálogo (`nucleo/catalogo.ts`)

Lê `vscode/mazyos/skills/*/SKILL.md`, pega `name` e `description` do frontmatter e junta com
metadados fixos. Grupos e modos de partida (ajuste se a SKILL.md disser outra coisa):

| Grupo | Skills (modo) |
| --- | --- |
| `dia-a-dia` | instalar (conversa), abrir (tarefa), atualizar (conversa), salvar (tarefa), mapear-rotinas (conversa), novo-projeto (conversa) |
| `conteudo` | carrossel, aprovar-post, publicar-tema, seo, email-profissional, responder-avaliacoes (todas tarefa) |
| `ads` | anuncio-google, relatorio-ads (tarefa) |
| `prospeccao` | prospecta-maps (conversa) |
| `producao` | analisar-dados (tarefa), criacao-canonica-de-skills (conversa) |

## Interface

Duas webviews com o mesmo bundle (`dist/webview.js` + `dist/webview.css`), diferenciadas por
`window.mazyos.view`. A ideia que organiza tudo é **a oficina**: todo serviço vira uma **OS** com
número; você diz qual é o serviço, o Mazy abre a OS, o motor (Claude, GPT ou Antigravity) trabalha na
bancada, e a peça sai pronta. A direção visual é a Garagem: uma garagem de preparação de madrugada,
aço pintado, alumínio estampado, uma luz só (de cima e da esquerda), e o aparelho de LED como a única
coisa que acende.

### O vocabulário (fechado)

O que está na tela e o que nunca aparece nela. Vale pra webview, pra casca (barra de status, paleta,
avisos, aba, configurações, README) e pro mod do terminal. `casca.spec.ts` falha se a casca usar
uma palavra da última coluna.

| Coisa | Na tela | Nunca na tela |
| --- | --- | --- |
| o trabalho | **serviço**, aberto como **OS 048** | pedido, senha |
| o campo e a tecla | "Qual é o serviço?" · "Fala do seu jeito. O Mazy abre a OS." · **Abrir OS** | comanda, Mandar |
| os estados da OS | **Na bancada** · **Pronto, pode buscar** · **Deu pane** · **Parado por você** (ou "Parou quando o editor fechou") | preparando, voltou, desligado |
| parar | **Parar o serviço** · "Parar a OS 048?" · "Deixa trabalhar" | Desligar, Cancelar pedido |
| o aparelho de LED | sem nome; a serigrafia diz "LEITOR DE OS" | scanner, visor, conta-giros |
| a linha do tempo | **Leitura da máquina** · canais ABRIU · LEU · FALOU · SALVOU · RODOU · PANE · PAROU | fita, estágio, GRAVOU, ENTROU |
| a unidade | **passo** | estágio, batida |
| o que saiu | **Peças prontas** · "4 peças" · "Desta vez a peça é a resposta" | pra levar, arquivos, bandeja |
| o resumo do fim | **a plaqueta** | comprovante, notinha |
| as 17 skills | **Ferramentas**, em 5 **gavetas** · modos **na hora** e **conversa** · em uso: **na bancada** | cardápio, prato, sob medida, direto |
| a memória | **Planta da casa** · **Folha 1** a **Folha 4** · **em branco** · "Planta conferida" | caderneta, sem medida |
| os agentes | **Motores** · "motor Claude" · **Ligado** · **Ligado por chave** · **Falta entrar na conta** · **Falta instalar** · **Conferindo** · **Usar este** | produção, crachá, engatar |
| o console | **console** ("Pode buscar no console.") | bancada grande |
| pasta sem MazyOS | "A oficina tá fechada." · **Abrir a oficina** | porta fechada, balcão |
| continuar | "Mais algum ajuste?" · **Mandar o ajuste** | Mais alguma coisa? |

A linha curta de uma OS, igual na barra de status, na linha de status do terminal e no título da aba
do console (`linhaDoPedido` em `shared/contas.ts`, `tituloDoConsole`): `OS 048 montando o carrossel`
· `OS 048 montou o carrossel` · `OS 048 deu pane` · `OS 048 parada` · no terminal, `OS 048 esperando
a sua resposta`. O serviço sem ferramenta usa `VERBO_LIVRE` = `{ fazer: 'fazer o serviço', fazendo:
'trabalhando no serviço', fez: 'entregou o serviço' }`, igual em `shared/protocolo.ts` e em
`../hooks/verbos.ts` (`verbos.spec.ts` compara).

### O mapa das superfícies

```
 barra de atividades      barra lateral (view mazyos.painel, "Oficina", 240 a 420 px)   editor ao lado (console, 600 a 1400 px)
 ┌────┐                   ┌──────────────────────────────┐                             ┌───────────────────────────────────────────┐
 │cabe│ ── clique ──────▶ │ aparelho de LED (OS · frase · │ ── "Pode buscar no console" ▶│ quadro de OS  ·  aparelho grande          │
 │ ça │                   │ tempo) + rodapé PASSO/PEÇAS  │                             │ meio: leitura da máquina | resposta       │
 └────┘                   │ quadro de OS (chaveiros)     │                             │ bancada (pé): Mazy · peças prontas · ajuste│
                          │ bancada com o Mazy           │                             └───────────────────────────────────────────┘
                          │ Abrir OS (plaqueta + poço)   │                                aba: [cabeça do Mazy] OS 048 montando o carrossel
                          │ gaveteiro: Ferramentas ·     │
                          │ Planta da casa · Motores     │
                          └──────────────────────────────┘
 barra de status: [olhos] OS 048 montando o carrossel 0:22  ── clique ──▶ console na OS 048
 paleta: MazyOS: Abrir OS · Abrir OS com uma ferramenta (gaveteiro rápido) · Abrir o console · Parar o serviço na bancada …
```

- **A oficina** (barra lateral, view `mazyos.painel`): o aparelho de LED (a única peça que acende:
  laranja na bancada, verde no pronto, vermelho na pane, apagado no parado e no livre; no vidro só a
  OS, a frase e o tempo; passo e peças nos contadores mecânicos do rodapé da carcaça), o quadro de OS
  (chaveiros de alumínio pendurados, o da vez anodizado em laranja), o Mazy na bancada, Abrir OS (a
  plaqueta rebitada com o nome do negócio e a próxima OS, e o poço usinado onde se escreve) e o
  gaveteiro do pé, com três gavetas: Ferramentas, Planta da casa e Motores. Na pasta sem MazyOS, a
  oficina fechada (a porta de enrolar) com **Abrir a oficina**.
- **O console** (`WebviewPanel`, `ViewColumn.Beside`, `retainContextWhenHidden`): ocupa a altura da
  janela. Em cima, o quadro e o aparelho grande; no meio, a leitura da máquina (na bancada) ou a
  resposta (pronto), rolando por dentro; no pé, a bancada de lado a lado com o Mazy, a prateleira de
  peças prontas e o poço do ajuste. A plaqueta da peça fecha o meio. Pane e parado com a explicação em
  português, as saídas em tecla e o texto cru do CLI numa placa legível.
- **A chamada do pronto**: dois prontos seguidos entram em fila (`useChamada` do Painel), e o pronto
  chamado fica "pode buscar" (por id, no `setState` da webview) até a pessoa abrir aquela OS no
  console, dispensar ou abrir outra OS: o estado de pronto não visto persiste. Com uma gaveta aberta,
  a chamada espera e toca ao fechar.
- **Tecla travada** (Abrir OS com serviço na bancada): `aria-disabled="true"` e `data-travada`, nunca
  `aria-pressed` (não é botão de alternar); o CSS desenha pelo `data-travada`.

### As peças

`componentes/`: **Painel** e **Console** são as plantas. **Visor** (o aparelho de LED, com o rodapé
da carcaça), **Quadro** (o quadro de OS e os chaveiros), **Pecas** (as pequenas de todo mundo: Tecla,
Campo, Digitos, Olhos, Letreiro, Rastro, BotaoIcone...), **AbrirOS**, **Bancada** (o Mazy e o tampo),
**Gaveteiro** (o pé do painel), **Avisos**, **Leitura** (a leitura da máquina), **Prateleira** (peças
prontas), **Plaqueta** (a plaqueta da peça), **Ajuste** (Mais algum ajuste?), **Ferramentas**,
**Planta**, **Motores**, **QuemFaz** (o seletor de motor), **Porta** (a oficina fechada e a abertura).
Cada peça tem a sua folha em `estilos/` com o mesmo nome; `tokens.css`, `base.css`, `teclas.css`,
`movimento.css` e `contraste.css` são de todos.

A especificação visual (tokens, matérias, peças, movimento, larguras, voz) mora no comentário de cada
arquivo de `webview/estilos/`; `tokens.css` manda. A interface é dona da tela: do editor só lê se o
tema é escuro, claro ou alto contraste, e a fonte mono.

Fontes e imagens moram em `webview/fontes/` e `webview/imagens/` e entram pelo CSS (`url()`
relativo ao `webview.css`); o esbuild copia cada uma pro `dist/` com o nome original. Prévias das
peças prontas são imagens da própria pasta do negócio, por `raizUri` (a pasta está em
`localResourceRoots` das duas webviews).

O host guarda o estado e manda fotos completas (`{ tipo: 'estado' }`) sempre que algo muda,
mais eventos incrementais durante uma OS. A interface é burra de propósito: desenha o
que recebe e manda intenções.

### As contas compartilhadas (`src/shared/contas.ts`)

O que a barra de status, a aba do console e a oficina contam igual, numa regra só (o arquivo não
importa `vscode`, `node:*` nem DOM, e `webview/oficina.ts` reexporta com os mesmos nomes):
`numerosDerivados`, `numeroDa`, `textoDaOSDe` (`"048"`, também pra execução de antes do número, pela
ordem), `verboDa`, `maiuscula`, `estadoConjugado` (`montando o carrossel` · `montou o carrossel` ·
`deu pane` · `parada`), **`linhaDoPedido`** (a linha curta do contrato), `motivoDoVoltou` (`Deu pane
no relatório`), `palavraDaParada` (`Parado por você` · `Parou quando o editor fechou` · `Parado`),
`relogio` (`75:03`, o mesmo do aparelho), `relogioFalado` (pro leitor de tela), `contar`,
`entreguesDa` (as peças prontas, sem repetir, o apagado sai), `erroDa`, `tituloDoConsole` e
`TITULO_DO_CONSOLE` (`Console do Mazy`, sem OS aberta). `casca.spec.ts` e `contas-da-oficina.spec.ts`
comparam os dois lados.

### O protocolo, no que a oficina acrescentou

- `Execucao.numero?: number`: o número da OS, dado pelo host. A oficina, o console, a aba e a barra de
  status mostram o mesmo número, com três dígitos (`textoDaOS(48)` = `"048"`; `numeroSeguinte(999)` =
  `1`). Execução de antes do número é numerada pela ordem quando o histórico é lido.
- `Skill.verbo: { fazer, fazendo, fez }` (`montar o carrossel` / `montando o carrossel` / `montou o
  carrossel`); `VERBO_LIVRE` pro serviço sem ferramenta. A tabela dos 17 verbos mora em
  `nucleo/catalogo.ts` e é igual à de `../hooks/verbos.ts` (o mod); um teste falha se divergirem.
- `DadosIniciais.raizUri?: string`: a pasta do negócio como URI de webview, terminada em `/`.
- `Execucao.cobranca`, `Execucao.parada`, `Execucao.continuaDe` e o `origem` do evento `arquivo`:
  ver "Fluxo de uma OS" e "O vigia da pasta", acima.
- `{ tipo: 'abrirArquivo', caminho, modo? }`: `modo` `'ver'` (o padrão, também quando não vem) abre do
  jeito de quem vai usar: página HTML no navegador do sistema, Markdown na prévia do editor, PDF e
  documento de escritório no programa do sistema, imagem e o resto no editor (que mostra imagem na
  prévia). Sem navegador ou programa (editor remoto), cai no editor. `'editar'` abre sempre como texto.
  `{ tipo: 'abrirPasta' }` mostra a pasta no gerenciador de arquivos do sistema (`revealFileInOS`;
  sem ele, no explorador do editor). As regras estão em `nucleo/arquivos.ts`.
- Os dois só abrem o que fica **dentro da pasta do negócio**: caminho absoluto de fora, `..` que sai
  dela, outro disco no Windows e atalho (link simbólico) que aponta pra fora são recusados com o aviso
  "Esse caminho fica fora da pasta do negócio." (o link vem da resposta do motor, que é texto
  influenciável por conteúdo da web).

CSP: `default-src 'none'; style-src ${cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; font-src ${cspSource}; img-src ${cspSource} data:`.
Fontes e imagens entram por `webview.asWebviewUri`; nenhuma imagem remota é carregada (a imagem da
resposta com endereço web vira link). Links externos vão por `{ tipo: 'abrirExterno' }`.

O console é reaproveitado: pra uma OS que acabou de nascer (`rodar`, `continuar`) o host só traz o
console pra frente (a interface já foi pra OS nova com a mensagem `execucao`) e não recarrega a
página; pra abrir uma OS específica de fora (a barra de status, o painel) ele recarrega com o
`execucaoId` novo. Quando a pessoa escolhe outra OS no quadro dentro do console, a interface manda
`{ tipo: 'abrirConsole', id }` de lá: o console só anota que está nela (a aba acompanha), sem
recarregar e sem repassar pro host. A interface só pula sozinha pra OS nova quando
`abrirConsoleAoRodar` está ligado, quando a OS saiu do próprio console (abrir OS, mandar de novo,
ajuste) ou quando o console está vazio: quem lê outra OS não é arrancado dela. A aba diz a linha curta
da OS aberta (`tituloDoConsole`): "OS 048 montando o carrossel", "OS 048 montou o carrossel", "OS 048
deu pane", "OS 048 parada"; sem OS, "Console do Mazy".

## A casca

O que aparece fora das duas telas: o editor em volta. Fora dos momentos, quem representa o Mazy é **a
cabeça dele** (o boné virado com a aba saindo atrás, à direita; a cara em bloco com o chanfro de 45°
da casa nos cantos de baixo; os olhos bravos recortados, na medida do personagem). Quando tem OS na
bancada, a cabeça apaga e **só os olhos acendem**. Tudo sai de uma geometria só, em
`scripts/gerar-casca.mjs` (rode de novo se mudar; a fonte precisa de svg2ttf e ttf2woff, que não são
dependência da extensão: `MAZYOS_MODULOS_FONTE=<um node_modules com os dois>`).

| Onde | Arquivo | Desenho |
| --- | --- | --- |
| Barra de atividades | `media/mazyos.svg` | a cabeça, grade 24, 14,5 × 20 mais a aba (a massa dos ícones vizinhos), `currentColor` (o editor pinta pela máscara, ativo e inativo) |
| Vista levada pra outra área | `media/mazyos-vista.svg` | a mesma cabeça, grade 16 |
| Aba do console | `media/console-escuro.svg`, `console-claro.svg` | a cabeça em cores (a aba é imagem, não máscara): boné preto, cara laranja e olhos pretos. No escuro, a cara no laranja de LED `#ff6a1f` e o boné grafite `#2b2522` com a aresta de cima acesa `#b3aaa0` (preto puro some na aba `#1f1f1f`); no claro, a cara no laranja da marca `#f26122` (3:1 no branco da aba) e o boné `#0c0a09` |
| Barra de título da oficina | `media/acao-abrir-os-<tema>.svg` | só **Abrir OS** (o ícone `novo-pedido` de `emblemas.tsx`: o chaveiro da OS com o mais). Conferir e abrir o console já estão no topo da oficina, dentro da webview |
| Gaveteiro rápido | `media/emblemas/<skill>-<tema>.svg`, `avulsa-<tema>.svg` | as 17 ferramentas e o chaveiro da OS avulsa, os mesmos desenhos do gaveteiro da oficina, gerados por `scripts/gerar-emblemas.mjs` com as cores de ícone do editor (`#c5c5c5` / `#424242`) e a peça que mexe em laranja (`#f26122` / `#b23a07`) |
| Barra de status | `media/mazyos-glifos.woff` | U+E000 `mazyos-olhos` (a cabeça inteira), U+E001 `mazyos-olhos-acesos` (só os olhos, largura 6 e 8,3 de altura na grade de 16) e U+E002 `mazyos-olhos-piscando` (o olho fechado na linha de baixo dele), métrica do codicon (upem 300, ascent 300, descent 0) |
| Loja | `media/icone.png` (256) | a cabeça 3D do Mazy (o render de verdade) na caixa escura chanfrada a 45° |

**A barra de status** (`ui/status.ts`, à esquerda) fala a língua da oficina. Ela não tem conta
própria: o relógio, o verbo, as peças prontas, o motivo da pane e o erro vêm de `shared/contas.ts`,
as mesmas do console (`casca.spec.ts` compara):

| Momento | Texto | Fundo | Clique |
| --- | --- | --- | --- |
| Livre | `$(mazyos-olhos) Ótica Central · foco: <foco>` (com `mazyos.linhaDeStatus` desmarcado, só a cabeça; sem MazyOS na pasta, `MazyOS`) | | mostra a oficina |
| Na bancada | `$(mazyos-olhos-acesos) OS 048 montando o carrossel 0:22` (com mais de uma, a mais antiga e `+1`) | | o console na OS |
| Pronto | `$(mazyos-olhos-acesos) OS 048 montou o carrossel`, 8 s; no começo o Mazy pisca duas vezes (`$(mazyos-olhos-piscando)` de 320 a 470 e de 620 a 770 ms, no ritmo da camada laranja do aparelho; não pisca com `workbench.reduceMotion` em `on`) | `statusBarItem.warningBackground` | o console na OS |
| Deu pane | `$(mazyos-olhos-acesos) OS 046 deu pane`, 12 s | `statusBarItem.errorBackground` | o console na OS |
| Parada | `$(mazyos-olhos) OS 045 parada`, 5 s | | o console na OS |

Dois desfechos seguidos entram em fila, pela ordem do fim: o segundo espera o primeiro acabar a vez
dele, e nenhum some. O relógio anda a cada segundo, mas só o texto é reescrito: a dica e a cor só
mudam quando o conteúdo delas muda (a dica aberta não fecha, a linha não pisca). A dica é a plaqueta
do momento: livre, o negócio, o foco do momento e as folhas da planta (Folha 1 · A empresa
**desenhada**, Folha 4 · A identidade visual **em branco**, ou **falta escrever**); na bancada, a OS,
o verbo, o motor, o serviço como foi escrito e a hora em que abriu; pronto, "OS 048 tá pronta.", as
peças prontas (ou "Desta vez a peça é a resposta"), o tempo e "Pode buscar no console."; pane, o
motivo, o motor e o que ele respondeu, do jeito que veio; parada, quem parou e até onde. Cada momento
tem `accessibilityInformation` em frase. O clique manda `mazyos.abrirConsole` com o id da OS; sem id,
o comando abre a mais recente. A barra recebe só a OS rodando mais recente (`emAndamento()`); como o
host atualiza o mesmo objeto, ela guarda as que viu na bancada e lê o desfecho delas quando saem.

**O gaveteiro rápido** (`ui/ferramentas.ts`, `MazyOS: Abrir OS com uma ferramenta`): um QuickPick
"Ferramentas" com as 17 nas cinco gavetas (os separadores são os nomes das gavetas), cada uma com o
emblema, o modo (`na hora`, `conversa · no terminal`, ou `na bancada · OS 048` quando está em uso) e
o que ela faz no detalhe; a busca procura no nome, no modo e no detalhe. No fim, "Não achou?" e
**Abrir uma OS avulsa**. Ferramenta na hora pergunta "Carrossel · qual é o serviço?" numa caixa de
texto (em branco vale: o motor pergunta o que faltar); de conversa abre o terminal.

**Avisos e perguntas do host** seguem o vocabulário: "Qual é o serviço?" (a caixa de Abrir OS fora
da oficina), "Parar a OS 048?" com **Parar o serviço** e **Deixa trabalhar** (modal; se a OS saiu da
bancada enquanto a pergunta estava aberta, nada acontece), "Nenhuma OS na bancada agora.", "Planta
conferida. Motores conferidos.", "Falta instalar o Codex neste computador: sem ele, o motor GPT não
liga.", "A oficina tá fechada nesta pasta…" com **Abrir a oficina**.

## Comandos e integração com o editor

| Comando (id) | Na paleta (`MazyOS: …`) | O que faz |
| --- | --- | --- |
| `mazyos.pedir` | Abrir OS | foca "Qual é o serviço?" na oficina; sem a oficina à vista, abre a caixa de texto. Também na barra de título da vista e em `Cmd+Alt+M` / `Ctrl+Alt+M` |
| `mazyos.rodarSkill` | Abrir OS com uma ferramenta | o gaveteiro rápido |
| `mazyos.abrirPainel` | Mostrar a oficina | foca a vista |
| `mazyos.abrirConsole` | Abrir o console | com o id de uma OS, abre nela; sem, na mais recente |
| `mazyos.cancelar` | Parar o serviço na bancada | pergunta "Parar a OS 048?" antes |
| `mazyos.recarregar` | Conferir a planta e os motores de novo | relê a pasta e confere as contas |
| `mazyos.abrirMemoria` | Abrir as folhas da planta da casa no editor | abre os arquivos de `_memoria/` e o guia de identidade |
| `mazyos.escolherAgente` | Escolher o motor: Claude, GPT ou Antigravity | QuickPick "Qual motor faz o serviço?" |
| `mazyos.entrar` | Entrar na conta de um motor | o login oficial no terminal |
| `mazyos.definirChave` | Guardar a chave de API de um motor | InputBox com `password: true` |
| `mazyos.instalar` | Abrir a oficina nesta pasta (instalar o MazyOS) | a conversa de dez perguntas no terminal |

- A vista se chama **Oficina** (`MAZYOS: OFICINA` no topo da barra lateral). Os ids não mudaram.
- Barra de status: ver "A casca", acima.
- Watchers: `_memoria/**/*.md`, `identidade/design-guide.md`, `CLAUDE.md` → relê e manda estado.
- `onStartupFinished` ativa; sem pasta aberta, a oficina mostra o estado "sem pasta".

## Decisões tomadas na implementação

- `salvar` ficou em modo `tarefa` (na hora): ela pede uma confirmação só, não entrevista. Em modo
  `tarefa` o prompt manda o motor fazer a pergunta no fim e parar; a pessoa responde pelo "Mais algum
  ajuste?" do console.
- Cada ajuste é uma OS nova, com número novo, o mesmo motor, a `sessao` da anterior e
  `continuaDe` com o id dela. Sem sessão, o serviço e a resposta anteriores entram no prompt.
- Histórico de antes do número, lido com o contador já gravado: as sem número mais novas que a mais
  nova numerada seguem o contador; as mais antigas numeram pra trás a partir do menor número que existe
  (antes do 001 vem o 999). Nenhum chaveiro velho fica com número maior que uma OS mais nova.
- Codex: todo `item.type: 'error'` vira `aviso`, menos o erro de modelo, que vira o `fim`. Erro de
  topo com "Reconnecting" é aviso. As flags do `exec` vão antes de `resume` (o subcomando rejeita `-s` e `-C`).
- Antigravity: `CANCELED` e `INTERRUPTED` viram `cancelado`; "instalar" abre antigravity.google no
  navegador. Claude: texto de subagente (`parent_tool_use_id`) não entra no texto principal.
- `rodar` põe a pasta do binário na frente do PATH do processo: sem isso um CLI instalado pelo npm
  não acha o `node` quando o editor foi aberto pelo Dock.
- Com chave guardada no `SecretStorage`, `auth` mostra `{ conectado, metodo: 'chave' }`.
- O prompt interativo vai num arquivo em `globalStorage/pedidos/`, apagado depois de 24 h.
- A interface manda `{ tipo: 'abrirPastaDoNegocio' }` na tela sem pasta; o host abre o seletor de pastas do editor.
- O catálogo tem uma `descricao` própria por skill, em segunda pessoa, no lugar da descrição do
  frontmatter (que foi escrita pro agente, não pra quem usa).
- O programa do Antigravity se chama `Antigravity CLI` em `AgenteInfo.nome` (a marca continua
  `Antigravity`): é o nome que aparece em "Instalar o Antigravity CLI".
- Abrir a oficina (a porta de enrolar subindo, a luz, o teste de LED do aparelho e "Planta conferida"
  na leitura) é montado por `useAberturaDoDia` (Porta.tsx) direto no `body`, por cima da oficina, antes
  da primeira pintura: nunca entra na árvore do Painel e nunca segura o foco. Uma vez por sessão (guarda `abriu`),
  qualquer tecla ou clique pula, e com movimento reduzido não acontece.
- A pasta do negócio entra nas `localResourceRoots` quando a webview é criada. Trocar a primeira pasta
  do workspace reinicia o host de extensões, então a raiz das prévias acompanha.
- A confirmação de parar pela paleta é modal: "Parar a OS 048?" com **Parar o serviço** e **Deixa
  trabalhar** (`isCloseAffordance`, o Esc). Dentro do console a pergunta é a da webview, com as mesmas
  palavras.

## O que foi visto, e o que nunca foi visto numa janela de verdade

Registro honesto, pra ninguém confundir captura de simulação com teste no editor.

- **Visto rodando de verdade**, numa rodada anterior (com a interface de antes do Balcão): Claude
  Code, Codex e Antigravity fizeram um serviço curto cada um pela extensão, com retomada de sessão, e
  o fluxo completo (painel → console → resposta) no VS Code.
- **A interface da oficina** (as duas webviews) só foi vista no navegador: `dev.html` com o host de
  mentira (`mock.ts`), Chrome headless, nos temas escuro, claro e os dois altos contrastes, nas
  larguras de 240 a 1400 px. Nunca numa janela do VS Code nem do Antigravity IDE: o tema de verdade do
  editor (as variáveis `--vscode-*`), a fonte mono do usuário e o foco entre a webview e o editor
  não foram conferidos ali.
- **A casca** (barra de atividades, barra de status, a dica, a aba do console, o gaveteiro rápido, a
  confirmação de parar) só foi vista numa página que simula o editor: os textos e as dicas saem do
  código de verdade (`ui/status.ts` e `ui/ferramentas.ts` rodando contra um editor de mentira), os
  ícones são os arquivos de `media/`, mas as cores e medidas do editor são as padrão, copiadas à mão.
  Não foi visto: a fonte de glifos carregada pelo `contributes.icons` (a métrica e o alinhamento com
  o texto de 12 px), a máscara da barra de atividades no tema de alto contraste de verdade, o
  QuickPick com separadores e emblemas, o modal de parar, a aba com o ícone e o título longo.
- **O pacote**: o `.vsix` não foi gerado nesta rodada; o README lê as capturas de
  `github.com/.../raw/HEAD/vscode/media/capturas/`, então sem commit e push a página do marketplace
  sai sem imagem.
- Nada foi testado no Windows nem no Cursor.

## Verificação

```
npm run build          # preparar + esbuild
node scripts/gerar-emblemas.mjs   # só quando um emblema mudar: refaz media/emblemas/ e a tecla Abrir OS
node scripts/gerar-casca.mjs      # só quando a cabeça ou os olhos mudarem (a fonte: MAZYOS_MODULOS_FONTE)
npm run tipos          # tsc nos dois tsconfig
npm test               # vitest (tests/*.spec.ts; `claude plugin test` na raiz é do mod)
npm run empacotar      # .vsix (precisa de media/icone.png)
code --extensionDevelopmentPath=$PWD   # testar ao vivo
```

Antes de dar a extensão por pronta: `npm run verificar` verde, `.vsix` gerado, e um teste
real em `code --extensionDevelopmentPath` com um workspace de exemplo
(`templates/workspace` copiado pra uma pasta e preenchido).
