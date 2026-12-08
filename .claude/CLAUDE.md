# MazyOS (plugin)

Este repositório é o plugin (mod) MazyOS do Claude Code, não um workspace de
negócio. Estrutura:

- `.claude-plugin/` — manifesto do plugin e marketplace (o repositório é os dois)
- `hooks/` — módulo de hooks em TypeScript: `register.tsx` (hooks), `memoria.ts`
  (leitura do workspace), `sistema.ts` (as regras que vão pro system prompt)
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
- Mudou os campos de `MazyosWorkspace`? Troque a tag `shape` do atom em
  `hooks/register.tsx`.
- Antes de commitar: `claude plugin validate .` e `claude plugin test .`.
- Pra experimentar numa pasta de negócio: `claude --plugin-dir <este repo>`.

Fluxo de Issues e Pull Requests (vale pra qualquer pessoa, agente ou modelo):

- Toda tarefa de código (correção, melhoria ou função nova) começa numa Issue
  antes de alterar arquivos. Se a Issue ainda não existir, abra uma antes de
  começar.
- Trabalhe sempre em branch dedicada a partir de `main` (`feat/...`, `fix/...`,
  `docs/...`). Nunca faça commit nem push direto na branch `main`.
- Entregue toda mudança por Pull Request apontando pra `main` e mencione a
  Issue na descrição do PR (`Closes #<número>` quando encerrar a tarefa ou
  `Refs #<número>` em entregas parciais).
