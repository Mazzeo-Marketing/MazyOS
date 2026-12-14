# MazyOS (plugin)

Este repositório é o plugin (mod) MazyOS do Claude Code, não um workspace de
negócio. Estrutura:

- `.claude-plugin/` — manifesto do plugin e marketplace (o repositório é os dois)
- `hooks/` — módulo de hooks em TypeScript: `register.tsx` (só os hooks),
  `oficina.ts` (estado, regras de turno e o único lugar que lê e grava `$.state`),
  `aparelho.ts` (o leitor de OS: dígitos, carcaça, rastro), `bancada.tsx` (as peças
  do painel), `letreiro.tsx` (linha de status, linha que anima, linha de fim),
  `voz.ts` (as palavras), `verbos.ts` (o verbo de cada skill, igual ao do catálogo
  da extensão), `regua.ts` (largura em colunas), `memoria.ts` (leitura do
  workspace), `sistema.ts` (as regras que vão pro system prompt)
- `types/index.d.ts` — contrato do estado em `$.state`
- `tests/` — testes do mod (`claude plugin test .`)
- `skills/` — as skills do MazyOS, invocadas como `/mazyos:<nome>`
- `templates/` — perfis de CLAUDE.md, catálogos e o esqueleto do workspace
  (`templates/workspace/`, copiado pela skill `/mazyos:instalar`)
- `vscode/` — a extensão pro VS Code e Antigravity IDE (host em `src/`, interface
  em `webview/`, contrato em `ARQUITETURA.md`). Ela embute `skills/` e `templates/`
  no build (`npm run preparar`): a fonte da verdade continua sendo o plugin.

Regras ao mexer aqui:

- As regras de operação do MazyOS vivem em `hooks/sistema.ts`, não num
  CLAUDE.md: um plugin não carrega CLAUDE.md.
- Caminhos dentro de skills usam `${CLAUDE_PLUGIN_ROOT}` (raiz do plugin) e
  `${CLAUDE_SKILL_DIR}` (pasta da skill). Nunca `.claude/skills/...`.
- Mudou os campos de `MazyosWorkspace` ou do estado da oficina? Troque a tag
  `shape` do atom correspondente em `hooks/oficina.ts`.
- A língua da interface é a da oficina (serviço, OS, bancada, peças prontas,
  ferramentas, planta da casa, motores). As palavras que não podem aparecer na
  tela são guardadas por teste: `vscode/tests/vocabulario.spec.ts` e
  `tests/mazyos.test.tsx`.
- Antes de commitar: `claude plugin validate .` e `claude plugin test .`.
- Pra experimentar numa pasta de negócio: `claude --plugin-dir <este repo>`.
