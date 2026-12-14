import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'
import { VERBO_LIVRE, VERBOS } from '../hooks/verbos'
import { OFICINA_VAZIA, abrirOS, anotarPasso, comecarTurno, concluirPasso } from '../hooks/oficina'
import { passoDe } from '../hooks/voz'

const RAIZ = '/negocio'

/** As cores da oficina que os testes conferem. */
const VIDRO = '#0b0908'
const APAGADO = '#31221a'
const LED = { laranja: '#f26122', verde: '#39e07d', vermelho: '#ff3b30', cinza: '#b3aaa0' }
const LARANJA = '#f26122'
const NANQUIM = '#170a03'
/** O número estampado pelo tema: escuro, claro, e a cor de aviso do tema quando não dá pra saber. */
const NUMERO = { escuro: '#f0703a', claro: '#b23a07', incerto: 'warning' }
/** O corpo da carcaça do aparelho: grafite à noite, alumínio de dia. */
const CARCACA = { escuro: '#38322d', claro: '#cfcbc4' }

/** As 17 pastas de skills/: a tabela de verbos tem uma entrada pra cada, nem mais nem menos. */
const SKILLS = [
  'abrir',
  'analisar-dados',
  'anuncio-google',
  'aprovar-post',
  'atualizar',
  'carrossel',
  'criacao-canonica-de-skills',
  'email-profissional',
  'instalar',
  'mapear-rotinas',
  'novo-projeto',
  'prospecta-maps',
  'publicar-tema',
  'relatorio-ads',
  'responder-avaliacoes',
  'salvar',
  'seo',
]

/** O que o engine compõe um system prompt a partir de: os fatos de uma sessão comum. */
const COMPOSE = {
  model: 'claude',
  promptModel: 'claude',
  surfaces: ['terminal'],
  tools: [],
  outputStyle: null,
  traits: [],
} as const

const PANE = {
  plugin: 'mazyos',
  component: 'Pane',
  requestId: 'mazyos',
  props: {
    title: 'MazyOS',
    isFocused: false,
    bodyColumns: 48,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const ARQUIVOS: Record<string, string> = {
  [`${RAIZ}/_memoria/empresa.md`]:
    '# Empresa\n\n**Nome:** Acme Marcenaria\n**O que faz:** móveis planejados sob medida\n',
  [`${RAIZ}/_memoria/preferencias.md`]: '# Preferências\n\n## Tom de voz\n\nDireto, sem jargão\n',
  [`${RAIZ}/_memoria/estrategia.md`]:
    '# Estratégia\n\n## Prioridade principal\n\nFechar 3 clientes até dezembro\n',
}

/** O disco de um workspace instalado: `_memoria/` e três memórias preenchidas. */
function discoInstalado(on: On, arquivos: Record<string, string>) {
  on('fs.exists', (_, e) => ({ value: e.path === `${RAIZ}/_memoria` || e.path in arquivos }))
  on('fs.read', (_, e) => ({ value: arquivos[e.path] ?? '' }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 10, mtimeMs: 1000, isLink: false } }))
}

/** O disco de uma pasta sem MazyOS. */
function discoVazio(on: On) {
  on('fs.exists', () => ({ value: false }))
  on('fs.read', () => ({ value: '' }))
  on('fs.stat', () => ({ value: { kind: 'file', size: 0, mtimeMs: 0, isLink: false } }))
}

/** O tema do terminal como a linha `theme` do /config responde. */
function temaDoTerminal(on: On, valor: string) {
  on('config.list', () => ({
    value: [{ key: 'theme', label: 'Theme', kind: 'choice', value: valor, provider: { kind: 'engine' }, isLocked: false }],
  }) as never)
}

/** O que a sessão responde às chamadas do mod. Devolve as linhas de status, em ordem. */
function sessao(on: On) {
  const status: (string | undefined)[] = []
  const toasts: string[] = []
  const aberturas: { rows?: number; columns?: number }[] = []
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', (_, e) => {
    aberturas.push(e)
    return { value: { isPlaced: true } }
  })
  on('ui.status', (_, e) => {
    status.push(e.text)
    return { value: undefined }
  })
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.root', () => ({ value: RAIZ }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('skill.prompt', (_, e) => ({ text: e.text }))
  return { status, toasts, aberturas }
}

/** Uma sessão aberta numa pasta instalada, com o relógio na mão do teste. */
async function oficinaAberta($: Engine, on: On, arquivos = ARQUIVOS, tema = 'dark') {
  discoInstalado(on, arquivos)
  temaDoTerminal(on, tema)
  const relogio = mock.clock(on, { now: 100_000 })
  mock.store(on)
  const registro = sessao(on)
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: RAIZ, surface: 'terminal', isInteractive: true })
  return { relogio, ...registro }
}

/** O painel montado no terminal numa largura e num encaixe. */
async function painelNoTerminal(
  $: Engine,
  bodyColumns: number,
  extra: { placement?: 'dock' | 'inline'; isFocused?: boolean } = {},
) {
  return $.ui.mount({
    ...PANE,
    surface: 'terminal',
    props: { ...PANE.props, bodyColumns, ...extra },
  })
}

/** Um turno que é OS: chama a skill, ou (serviço avulso) ajusta um arquivo da pasta. */
async function abrirServico($: Engine, turnId: string, skill?: string) {
  await $.turn.start({ text: 'faz um carrossel', turnId })
  if (skill !== undefined) {
    await $.skill.prompt({ skill, text: 'receita', pluginName: 'mazyos', frontmatter: {}, source: 'plugin' } as never)
  } else {
    await ajustar($)
  }
}

/** Um Edit que dá certo: o sinal de trabalho de um serviço avulso. */
async function ajustar($: Engine) {
  await $.tool.call({ tool: 'Edit', file_path: `${RAIZ}/saidas/rascunho.md`, old_string: 'a', new_string: 'b' } as never)
}

/** A linha de fim de turno, como o engine a desenha: a palavra sorteada e a duração. */
async function linhaDeFim($: Engine, word: string, durationMs: number) {
  return $.ui.mount({ plugin: 'mazyos', surface: 'terminal', component: 'TurnDuration', props: { word, durationMs } })
}

/** O texto inteiro de uma linha de fim (a primeira Text, a de fora), ou 'engine' quando o mod passou. */
async function textoDaLinha(ui: Awaited<ReturnType<typeof linhaDeFim>>) {
  if ((await ui.drawn()).type === 'engine') return 'engine'
  return (await ui.findAll({ type: 'Text' }))[0]?.text ?? '?'
}

async function entregar($: Engine, turnId: string, durationMs: number, reason: 'answer' | 'aborted' | 'error' = 'answer') {
  return $.turn.complete({ answer: '', durationMs, isAborted: reason === 'aborted', turnId, reason })
}

/** A linha que anima, montada no terminal: devolve a palavra que o mod passou pro engine. */
async function girar($: Engine, palavras: { word: string }[], surface: 'terminal' | 'desktop' = 'terminal', mode = 'tool-use') {
  const ui = await $.ui.mount({
    plugin: 'mazyos',
    surface,
    component: 'Spinner',
    props: { word: 'Sautéing', message: null, suffix: '…', mode: mode as 'tool-use' },
  })
  await ui.unmount()
  return palavras.at(-1)?.word
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** As células de um Raster: `[glifo, frente, fundo]` por célula, linha a linha. */
function celulas(raster: { props: Record<string, unknown> }): { ch: string; fg: string; bg: string }[][] {
  const texto = String(raster.props.cells).replace(/=+$/, '')
  const bytes: number[] = []
  for (let i = 0; i < texto.length; i += 4) {
    const n = [0, 1, 2, 3].reduce((soma, k) => (soma << 6) | Math.max(0, B64.indexOf(texto[i + k] ?? 'A')), 0)
    bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255)
  }
  const u32 = (i: number) => ((bytes[i]! | (bytes[i + 1]! << 8) | (bytes[i + 2]! << 16)) >>> 0) + bytes[i + 3]! * 2 ** 24
  const cor = (n: number) => (n === 0x01000000 ? 'padrão' : `#${n.toString(16).padStart(6, '0')}`)
  const colunas = Number(raster.props.columns)
  const linhas = Number(raster.props.rows)
  const saida: { ch: string; fg: string; bg: string }[][] = []
  for (let y = 0; y < linhas; y++) {
    const linha = []
    for (let x = 0; x < colunas; x++) {
      const i = (y * colunas + x) * 12
      linha.push({ ch: String.fromCodePoint(u32(i)), fg: cor(u32(i + 4)), bg: cor(u32(i + 8)) })
    }
    saida.push(linha)
  }
  return saida
}

/** Os meios-blocos do aparelho como pixels: a cor de cima e a de baixo de cada célula. */
function pixels(raster: { props: Record<string, unknown> }): string[][] {
  const saida: string[][] = []
  for (const linha of celulas(raster)) {
    saida.push(linha.map(celula => (celula.ch === '▀' ? celula.fg : celula.bg)))
    saida.push(linha.map(celula => celula.bg))
  }
  return saida
}

/** Quantos pixels de cada cor o aparelho tem. */
function contar(raster: { props: Record<string, unknown> }): Record<string, number> {
  const conta: Record<string, number> = {}
  for (const linha of pixels(raster)) for (const cor of linha) conta[cor] = (conta[cor] ?? 0) + 1
  return conta
}

/** Todo texto do painel cabe na largura, linha a linha. */
async function cabe(ui: Awaited<ReturnType<typeof painelNoTerminal>>, largura: number) {
  for (const texto of await ui.findAll({ type: 'Text' })) {
    for (const linha of texto.text.split('\n')) expect(`${linha.length <= largura} ${linha}`).toBe(`true ${linha}`)
  }
}

/** As linhas da plaqueta de abrir OS: a chapa com rebite nos cantos e fio nas laterais. */
async function linhasDaPlaqueta(ui: Awaited<ReturnType<typeof painelNoTerminal>>) {
  return (await ui.findAll({ type: 'Text', text: /^[•┃].*[•┃]$/ })).map(texto => texto.text)
}

/** O chip do aparelho em miniatura com o número: o vidro na de fora, o LED na de dentro. */
async function chip(ui: Awaited<ReturnType<typeof painelNoTerminal>>, numero: string) {
  const dentro = await ui.findAll({ type: 'Text', text: new RegExp(`^ ${numero} $`) })
  return { vidro: dentro.find(t => t.props.backgroundColor === VIDRO), led: dentro.find(t => t.props.color !== undefined) }
}

// ---------------------------------------------------------------------------
// O que o MazyOS faz por baixo (não muda com a aparência)
// ---------------------------------------------------------------------------

test('o painel mostra o negócio e os atalhos em toda surface', async ($, on) => {
  await oficinaAberta($, on)
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /ACME MARCENARIA/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Fechar 3 clientes/ })).toBeDefined()
    expect(await ui.find({ key: 'abrir' })).toBeDefined()
    expect(await ui.find({ key: 'salvar' })).toBeDefined()
    await ui.unmount()
  }
})

test('sem workspace: aviso uma vez por pasta, sem status, painel oferece abrir a oficina', async ($, on) => {
  discoVazio(on)
  mock.clock(on)
  mock.store(on)
  const { status, toasts } = sessao(on)

  await $.session.start({ cwd: '/outro-projeto', surface: 'terminal', isInteractive: true })
  expect(toasts).toEqual(['A oficina do MazyOS tá fechada nesta pasta. Pra abrir, rode /mazyos:instalar.'])
  expect(status.at(-1)).toBe(undefined)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ key: 'instalar' })).toBeDefined()
  await ui.unmount()

  // A mesma pasta de novo: o aviso não se repete.
  await $.session.start({ cwd: '/outro-projeto', surface: 'terminal', isInteractive: true })
  expect(toasts.length).toBe(1)
})

test('a seção do MazyOS entra no fim do system prompt, mesmo antes de session.start', async ($, on) => {
  discoInstalado(on, ARQUIVOS)
  mock.clock(on)
  on('session.root', () => ({ value: RAIZ }))
  on('prompt.compose', () => ({
    sections: [{ id: 'intro', text: 'engine', scope: 'shared' }],
  }))

  const { sections } = await $.prompt.compose(COMPOSE)
  const ultima = sections.at(-1)

  expect(sections[0]?.id).toBe('intro')
  expect(ultima?.id).toBe('mazyos:sistema')
  expect(ultima?.scope).toBe('session')
  expect(/Acme Marcenaria/.test(ultima?.text ?? '')).toBe(true)
  expect(/\/mazyos:instalar/.test(ultima?.text ?? '')).toBe(true)
  // A voz com o dono (decisão 15): planta, folha, ferramenta; a folha em branco pelo nome e pelo arquivo.
  expect(ultima?.text).toContain('## Como falar com o dono')
  expect(ultima?.text).toContain('nunca pro conteúdo que você produz pra ele')
  expect(ultima?.text).toContain('Ainda em branco: Identidade visual (`design-guide.md`)')
})

test('a memória preenchida entra como arquivo de instrução, sem duplicar', async ($, on) => {
  discoInstalado(on, ARQUIVOS)
  mock.clock(on)
  on('session.root', () => ({ value: RAIZ }))
  on('prompt.context', () => ({
    blocks: [],
    instructionFiles: [{ path: `${RAIZ}/_memoria/empresa.md`, kind: 'project', content: 'já estava' }],
  }))

  const { instructionFiles } = await $.prompt.context({ blocks: [], instructionFiles: [] })
  const caminhos = (instructionFiles ?? []).map(arquivo => arquivo.path)

  expect(caminhos.length).toBe(3)
  expect(caminhos.filter(caminho => caminho.endsWith('empresa.md')).length).toBe(1)
  expect(caminhos.some(caminho => caminho.endsWith('estrategia.md'))).toBe(true)
  expect(caminhos.some(caminho => caminho.endsWith('design-guide.md'))).toBe(false)
})

test('git destrutivo sem como confirmar é negado; o resto passa', async ($, on) => {
  discoInstalado(on, ARQUIVOS)
  mock.clock(on)
  mock.store(on)
  sessao(on)
  on('tool.call', (_, e) => {
    if (e.tool === 'AskUserQuestion') throw new Error('ninguém pra perguntar')
    return { result: {} }
  })

  await $.session.start({ cwd: RAIZ, surface: 'terminal', isInteractive: true })

  const forcado = await $.tool.call({ tool: 'Bash', command: 'git push --force origin main' })
  expect(forcado.deny).toBeDefined()

  const duro = await $.tool.call({ tool: 'Bash', command: 'git reset --hard HEAD~1' })
  expect(duro.deny).toBeDefined()

  const normal = await $.tool.call({ tool: 'Bash', command: 'git push origin main' })
  expect(normal.deny).toBe(undefined)

  // Opções globais antes do subcomando e o push forçado pelo refspec com + também são perigosos.
  for (const command of ['git -C . reset --hard', 'git -c core.x=y clean -fd', 'git push origin +main']) {
    expect((await $.tool.call({ tool: 'Bash', command })).deny).toBeDefined()
  }
  for (const command of ['git -C . status', 'git -c core.x=y push origin main', 'git push origin feature+x']) {
    expect((await $.tool.call({ tool: 'Bash', command })).deny).toBe(undefined)
  }
})

test('git destrutivo passa com protegerGit desligado', { options: { protegerGit: false } }, async ($, on) => {
  await oficinaAberta($, on)
  const forcado = await $.tool.call({ tool: 'Bash', command: 'git push --force origin main' })
  expect(forcado.deny).toBe(undefined)
})

test('a pergunta do git explica o que se perde, põe o não primeiro e o não nega', async ($, on) => {
  discoInstalado(on, ARQUIVOS)
  mock.clock(on)
  mock.store(on)
  sessao(on)
  const perguntas: { question: string; header: string; options: { label: string }[] }[] = []
  on('tool.call', (_, e) => {
    if (e.tool === 'AskUserQuestion') {
      const pergunta = e.questions[0]!
      perguntas.push(pergunta)
      return { result: { questions: e.questions, answers: { [pergunta.question]: 'Não, cancela' } } }
    }
    return { result: {} }
  })

  await $.session.start({ cwd: RAIZ, surface: 'terminal', isInteractive: true })
  const duro = await $.tool.call({ tool: 'Bash', command: 'git reset --hard HEAD~1' })

  expect(perguntas[0]?.header).toBe('MAZYOS')
  expect(perguntas[0]?.question).toBe(
    'O Claude quer rodar git reset --hard. Isso descarta as mudanças que ainda não foram salvas. Não tem volta. Pode rodar?',
  )
  expect(perguntas[0]?.options.map(opcao => opcao.label)).toEqual(['Não, cancela', 'Sim, pode rodar'])
  expect(duro.deny).toBeDefined()
})

test('editar a memória recarrega o estado, a linha de status e avisa que a planta mudou', async ($, on) => {
  const arquivos = { ...ARQUIVOS }
  discoInstalado(on, arquivos)
  mock.clock(on)
  mock.store(on)
  const { status, toasts } = sessao(on)
  on('tool.call', (_, e) => {
    if (e.tool === 'Write') arquivos[e.file_path] = e.content
    return { result: {} }
  })

  await $.session.start({ cwd: RAIZ, surface: 'terminal', isInteractive: true })
  // Em repouso: o negócio e o foco. O engine assina a linha com o nome do plugin.
  expect(status.at(-1)).toBe('ACME MARCENARIA · foco: Fechar 3 clientes até dezembro')

  await $.tool.call({
    tool: 'Write',
    file_path: `${RAIZ}/_memoria/estrategia.md`,
    content: '# Estratégia\n\n## Prioridade principal\n\nLançar o site novo\n',
  })
  expect(status.at(-1)).toBe('ACME MARCENARIA · foco: Lançar o site novo')
  expect(toasts.at(-1)).toBe('Planta da casa atualizada: estratégia e foco. Vale a partir do próximo serviço.')

  // Um arquivo qualquer não mexe em nada.
  const antes = toasts.length
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/email.md`, content: 'oi' })
  expect(toasts.length).toBe(antes)
})

test('um valor guardado por uma versão anterior é recusado e relido', async ($, on) => {
  discoInstalado(on, ARQUIVOS)
  mock.clock(on)
  on('session.root', () => ({ value: RAIZ }))
  on('prompt.compose', () => ({ sections: [] }))
  on('state.get', () => ({ value: { value: { raiz: RAIZ, instalado: true }, version: 1 } }))

  const { sections } = await $.prompt.compose(COMPOSE)
  expect(/Acme Marcenaria/.test(sections.at(-1)?.text ?? '')).toBe(true)
})

test('o /mazyos responde com o negócio, a planta da casa, o foco e a próxima OS', async ($, on) => {
  await oficinaAberta($, on)
  const { text } = await $.command.run({
    command: 'mazyos',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 160 },
  })
  expect(text).toBe(
    [
      'ACME MARCENARIA · planta 3 de 4 folhas, falta escrever Identidade visual',
      'Foco do negócio: Fechar 3 clientes até dezembro',
      'Próxima: OS 001. Painel aberto.',
    ].join('\n'),
  )
})

// ---------------------------------------------------------------------------
// A oficina: todo serviço vira uma OS
// ---------------------------------------------------------------------------

test('todo serviço vira uma OS de três dígitos: o atendimento da sessão', async ($, on) => {
  const { status, relogio } = await oficinaAberta($, on)

  // Um subagente trabalhando não abre OS: o número é da conversa principal.
  await $.turn.start({ text: '', turnId: 'sub', agentId: 'a1' })
  expect(status.at(-1)).toBe('ACME MARCENARIA · foco: Fechar 3 clientes até dezembro')

  // Na bancada, a linha mostra o passo de agora (o serviço já está na linha que anima).
  await abrirServico($, 't1')
  expect(status.at(-1)).toBe('OS 001 ajustou saidas/rascunho.md')
  await entregar($, 't1', 4_000)
  expect(status.at(-1)).toBe('OS 001 entregou o serviço')

  // A chamada fica alguns segundos e a linha volta pro negócio e o foco.
  await relogio.advance(9_000)
  expect(status.at(-1)).toBe('OS 001 entregou o serviço')
  await relogio.advance(1_500)
  expect(status.at(-1)).toBe('ACME MARCENARIA · foco: Fechar 3 clientes até dezembro')

  await abrirServico($, 't2')
  expect(status.at(-1)).toBe('OS 002 ajustou saidas/rascunho.md')
})

test('conversa solta não abre OS, nem aparelho, nem "pode buscar", e fala português', async ($, on) => {
  const palavras: { word: string }[] = []
  on('ui.render', { component: 'Spinner' }, (_, e, next) => {
    palavras.push({ word: e.props.word })
    return next(e)
  })
  const { status, relogio } = await oficinaAberta($, on)
  const repouso = 'ACME MARCENARIA · foco: Fechar 3 clientes até dezembro'

  // "oi": o turno roda e fecha sem número. Ler arquivo não é trabalho entregue.
  await $.turn.start({ text: 'oi', turnId: 'c1' })
  await $.tool.call({ tool: 'Read', file_path: `${RAIZ}/_memoria/empresa.md` } as never)
  expect(status.at(-1)).toBe(repouso)
  // A linha que anima, numa pasta da oficina, fala português pelo que o turno faz.
  expect(await girar($, palavras, 'terminal', 'tool-use')).toBe('Conferindo')
  expect(await girar($, palavras, 'terminal', 'thinking')).toBe('Pensando')
  expect(await girar($, palavras, 'terminal', 'responding')).toBe('Respondendo')
  await entregar($, 'c1', 3_000)
  expect(status.at(-1)).toBe(repouso)

  // A linha de fim da conversa: discreta, sem número, com a duração que o próprio engine mediu.
  const fim = await linhaDeFim($, 'Baked', 3_000)
  expect(await textoDaLinha(fim)).toBe('O Claude respondeu · 0:03')
  expect((await fim.find({ type: 'Text', text: /^O Claude respondeu/ }))?.props.dimColor).toBe(true)
  expect(await fim.find({ type: 'Text', text: /OS \d/ })).toBe(undefined)
  await fim.unmount()

  // O painel continua livre, com a primeira OS ainda por abrir.
  const ui = await painelNoTerminal($, 48)
  expect(await ui.find({ type: 'Raster', key: 'aparelho' })).toBe(undefined)
  expect(await ui.find({ type: 'Text', text: /^Próxima: OS 001$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Qual é o serviço\?$/ })).toBeDefined()
  await ui.unmount()
  await relogio.advance(10_000)
  expect(status.at(-1)).toBe(repouso)
})

test('uma escrita que não deu certo não abre OS', async ($, on) => {
  discoInstalado(on, ARQUIVOS)
  temaDoTerminal(on, 'dark')
  mock.clock(on, { now: 100_000 })
  mock.store(on)
  const { status } = sessao(on)
  on('tool.call', () => ({ result: {}, isError: true }) as never)
  await $.session.start({ cwd: RAIZ, surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'escreve', turnId: 'c1' })
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/x.md`, content: 'x' })
  expect(status.at(-1)).toBe('ACME MARCENARIA · foco: Fechar 3 clientes até dezembro')
})

test('a OS abre no primeiro sinal de trabalho do turno, e o turno leva uma só', async ($, on) => {
  const { status } = await oficinaAberta($, on)

  // Começa como conversa; a primeira escrita faz do turno uma OS.
  await $.turn.start({ text: 'escreve a legenda', turnId: 't1' })
  expect(status.at(-1)).toBe('ACME MARCENARIA · foco: Fechar 3 clientes até dezembro')
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/legenda.md`, content: 'x' })
  expect(status.at(-1)).toBe('OS 001 escreveu saidas/legenda.md')
  // A skill chamada depois, no mesmo turno, dá o verbo à mesma OS.
  await $.skill.prompt({ skill: 'carrossel', text: 'x', pluginName: 'mazyos', frontmatter: {}, source: 'plugin' } as never)
  await $.tool.call({ tool: 'Edit', file_path: `${RAIZ}/saidas/legenda.md`, old_string: 'x', new_string: 'y' } as never)
  expect(status.at(-1)).toBe('OS 001 ajustou saidas/legenda.md')
  await entregar($, 't1', 9_000)
  expect(status.at(-1)).toBe('OS 001 montou o carrossel')

  // O arquivo escrito e depois ajustado é uma peça só, dita pelo caminho.
  const ui = await painelNoTerminal($, 48)
  expect(await ui.find({ type: 'Text', text: /^Peças prontas: saidas\/legenda\.md$/ })).toBeDefined()
  await ui.unmount()
})

test('o passo fala no gerúndio enquanto corre e no passado quando volta, como a leitura do console', async ($, on) => {
  discoInstalado(on, ARQUIVOS)
  temaDoTerminal(on, 'dark')
  mock.clock(on, { now: 100_000 })
  mock.store(on)
  const { status } = sessao(on)
  // O que a linha de status dizia enquanto cada ferramenta ainda corria.
  const correndo: string[] = []
  let falhar = false
  on('tool.call', () => {
    correndo.push(status.at(-1) ?? '')
    return { result: {}, isError: falhar } as never
  })
  await $.session.start({ cwd: RAIZ, surface: 'terminal', isInteractive: true })
  await abrirServico($, 't1', 'mazyos:carrossel')
  await $.tool.call({ tool: 'Read', file_path: `${RAIZ}/_memoria/empresa.md` } as never)
  expect(correndo.at(-1)).toBe('OS 001 lendo _memoria/empresa.md')
  expect(status.at(-1)).toBe('OS 001 leu _memoria/empresa.md')
  await $.tool.call({ tool: 'Bash', command: 'node render.js' } as never)
  expect(correndo.at(-1)).toBe('OS 001 rodando um comando')
  expect(status.at(-1)).toBe('OS 001 rodou um comando')
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/slide-1.html`, content: 'x' } as never)
  expect(correndo.at(-1)).toBe('OS 001 escrevendo saidas/slide-1.html')
  expect(status.at(-1)).toBe('OS 001 escreveu saidas/slide-1.html')

  // A contagem é uma por passo: voltar não conta de novo.
  const ui = await painelNoTerminal($, 48)
  expect(await ui.find({ type: 'Text', text: /^PASSO {2}03 {3}PEÇAS {2}01 $/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /escreveu saidas\/slide-1\.html$/ })).toBeDefined()
  await ui.unmount()

  // Um passo que voltou com erro não vira passado: ele não fez.
  falhar = true
  await $.tool.call({ tool: 'Read', file_path: `${RAIZ}/_memoria/foco.md` } as never)
  expect(status.at(-1)).toBe('OS 001 lendo _memoria/foco.md')
})

test('o passo que voltou só vira passado se ainda é ele na tela', async () => {
  const base = comecarTurno(OFICINA_VAZIA, 't1', 0)
  const aberta = anotarPasso(anotarPasso(abrirOS(base, { skill: 'carrossel' }), 't1', 'lendo a.md'), 't1', 'lendo b.md')
  // O "a" voltou depois que o "b" começou: o "b" continua correndo.
  expect(concluirPasso(aberta, 't1', 'lendo a.md', 'leu a.md')).toBe(aberta)
  expect(concluirPasso(aberta, 't1', 'lendo b.md', 'leu b.md').ordens[0]?.passo).toBe('leu b.md')
  expect(passoDe('Grep', {}, RAIZ, 'feito')).toBe('procurou nos arquivos')
  expect(passoDe('AskUserQuestion', {}, RAIZ)).toBe('esperando a sua resposta')
  expect(passoDe('AskUserQuestion', {}, RAIZ, 'feito')).toBe('recebeu a sua resposta')
})

test('depois da OS 999 o número volta pro 001', async ($, on) => {
  const { status } = await oficinaAberta($, on)
  const servico = async (turnId: string) => {
    await $.turn.start({ text: '', turnId })
    await $.skill.prompt({ skill: 'seo', text: 'x', pluginName: 'mazyos', frontmatter: {}, source: 'plugin' } as never)
  }
  for (let i = 1; i <= 999; i++) await servico(`t${i}`)
  expect(status.at(-1)).toBe('OS 999 pesquisando as buscas')
  await servico('t1000')
  expect(status.at(-1)).toBe('OS 001 pesquisando as buscas')
})

test('a tabela dos verbos tem as 17 skills do MazyOS, nos três tempos, e o serviço sem ferramenta', async () => {
  expect(Object.keys(VERBOS).sort()).toEqual(SKILLS)
  for (const verbo of [...Object.values(VERBOS), VERBO_LIVRE]) {
    // Minúscula no começo (a frase decide a maiúscula), sem espaço sobrando, gerúndio no "fazendo".
    for (const tempo of [verbo.fazer, verbo.fazendo, verbo.fez]) expect(/^[a-zà-ú][^\n]*\S$/.test(tempo)).toBe(true)
    expect(verbo.fazendo.split(' ')[0]?.endsWith('ndo')).toBe(true)
  }
  // O contrato com a extensão: o mesmo VERBO_LIVRE de vscode/src/shared/protocolo.ts.
  expect(VERBO_LIVRE).toEqual({ fazer: 'fazer o serviço', fazendo: 'trabalhando no serviço', fez: 'entregou o serviço' })
})

test('a skill do MazyOS dá o verbo à OS; o tempo do verbo diz o estado', async ($, on) => {
  const { status, relogio } = await oficinaAberta($, on)

  await abrirServico($, 't1', 'mazyos:carrossel')
  expect(status.at(-1)).toBe('OS 001 montando o carrossel')
  await ajustar($)
  await entregar($, 't1', 31_000)
  expect(status.at(-1)).toBe('OS 001 montou o carrossel')
  await relogio.advance(10_000)

  // Skill de fora do MazyOS não muda o verbo nem abre OS; a escrita abre.
  await $.turn.start({ text: '', turnId: 't2' })
  await $.skill.prompt({ skill: 'commit', text: 'x', frontmatter: {}, source: 'builtin' } as never)
  expect(status.at(-1)).toBe('ACME MARCENARIA · foco: Fechar 3 clientes até dezembro')
  await ajustar($)
  expect(status.at(-1)).toBe('OS 002 ajustou saidas/rascunho.md')
  await entregar($, 't2', 2_000, 'error')
  expect(status.at(-1)).toBe('OS 002 deu pane')
  await relogio.advance(10_000)

  // Skill digitada antes do turno: a OS nasce com o turno e leva o verbo dela.
  await $.skill.prompt({ skill: 'email-profissional', text: 'x', pluginName: 'mazyos', frontmatter: {}, source: 'plugin' } as never)
  await $.turn.start({ text: '', turnId: 't3' })
  expect(status.at(-1)).toBe('OS 003 escrevendo o e-mail')
  await entregar($, 't3', 1_000, 'aborted')
  expect(status.at(-1)).toBe('OS 003 parada')
})

test('o aparelho desenha a OS em sete segmentos, na luz do estado, com os apagados à vista', async ($, on) => {
  const { relogio } = await oficinaAberta($, on)

  const aparelho = async () => {
    const ui = await painelNoTerminal($, 48)
    const raster = await ui.find({ type: 'Raster', key: 'aparelho' })
    await ui.unmount()
    return raster!
  }

  await abrirServico($, 't1')
  const naBancada = await aparelho()
  // Três dígitos de 5 por 5 células, com 2 de vão: 19 colunas, 5 linhas.
  expect(naBancada.props.columns).toBe(19)
  expect(naBancada.props.rows).toBe(5)
  // Só meio-bloco e espaço: nada de glifo raro.
  expect(celulas(naBancada).flat().every(celula => celula.ch === ' ' || celula.ch === '▀')).toBe(true)
  // "001": o 0 acende 6 segmentos e o 1 acende 2, cada um de 3 meios-blocos. O resto fica apagado.
  const conta = contar(naBancada)
  expect(conta[LED.laranja]).toBe((6 + 6 + 2) * 3)
  expect(conta[APAGADO]).toBe((1 + 1 + 5) * 3)
  expect(conta[VIDRO]).toBe(19 * 10 - 21 * 3)
  // O 1 é o 1: só os dois segmentos da direita acesos.
  const coluna = pixels(naBancada).map(linha => linha[14 + 4])
  expect(coluna.slice(2, 5).every(cor => cor === LED.laranja)).toBe(true)
  expect(coluna.slice(6, 9).every(cor => cor === LED.laranja)).toBe(true)

  await entregar($, 't1', 3_000)
  expect(contar(await aparelho())[LED.verde]).toBe(42)
  await relogio.advance(10_000)

  await abrirServico($, 't2')
  await entregar($, 't2', 3_000, 'error')
  const pane = contar(await aparelho())
  // "002": 0, 0 e 2 (cinco segmentos).
  expect(pane[LED.vermelho]).toBe((6 + 6 + 5) * 3)
})

test('em repouso a plaqueta de abrir OS é a protagonista: o negócio, a próxima OS, o foco e a planta', async ($, on) => {
  await oficinaAberta($, on)
  const ui = await painelNoTerminal($, 48)

  // O aparelho descansa baixo e apagado, só com a próxima OS.
  expect(await ui.find({ type: 'Raster', key: 'aparelho' })).toBe(undefined)
  expect(await ui.find({ type: 'Text', text: /^● Livre$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Próxima: OS 001$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Qual é o serviço\?$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Fala do seu jeito\. O Mazy abre a OS\.$/ })).toBeDefined()

  // A chapa: nome estampado em caixa alta e negrito, o número em laranja queimado (o do tema escuro).
  const nome = await ui.find({ type: 'Text', text: /^ACME MARCENARIA$/ })
  expect(nome?.props.weight).toBe('bold')
  // (o "OS 001" do aparelho livre é pintado no vidro; o da plaqueta é estampado)
  const numero = (await ui.findAll({ type: 'Text', text: /^OS 001$/ })).find(t => t.props.color !== '#ece4d6')
  expect(numero?.props.color).toBe(NUMERO.escuro)
  expect(numero?.props.weight).toBe('bold')
  expect(await ui.find({ type: 'Text', text: /^┃ Foco do negócio +┃$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Fechar 3 clientes até dezembro/ })).toBeDefined()

  // A planta da casa: folha desenhada em verde do tema (■), em branco apagada (□). O estado não depende da cor.
  expect(await ui.find({ type: 'Text', text: /^┃ Planta da casa +3 de 4 folhas ┃$/ })).toBeDefined()
  const cheias = await ui.findAll({ type: 'Text', text: /^■$/ })
  const vazias = await ui.findAll({ type: 'Text', text: /^□$/ })
  expect(cheias.length).toBe(3)
  expect(vazias.length).toBe(1)
  expect(cheias.every(marca => marca.props.color === 'success')).toBe(true)
  expect(vazias.every(marca => marca.props.dimColor === true)).toBe(true)
  // O nome da folha é um só, o da extensão: inteiro, sem nome curto.
  for (const nomeDaFolha of ['Empresa', 'Preferências e tom', 'Estratégia e foco', 'Identidade visual'])
    expect(await ui.find({ type: 'Text', text: new RegExp(`^ ${nomeDaFolha} *$`) })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Tom de voz|^ Estratégia *$|^ Identidade *$/ })).toBe(undefined)

  // A tecla principal é a de abrir o dia: o laranja da marca com tinta por cima.
  const abrir = await ui.find({ key: 'abrir' })
  expect(abrir?.props.variant).toBe('primary')
  const tecla = await ui.find({ type: 'Text', text: /^ Abrir o dia $/ })
  expect(tecla?.props.backgroundColor).toBe(LARANJA)
  expect(tecla?.props.color).toBe(NANQUIM)
  expect(await ui.find({ key: 'recarregar' })).toBeDefined()
  await ui.unmount()
})

test('a plaqueta é uma chapa reta: rebite nos quatro cantos, toda linha da mesma largura', async ($, on) => {
  await oficinaAberta($, on)
  for (const largura of [30, 48, 80]) {
    const ui = await painelNoTerminal($, largura)
    const linhas = await linhasDaPlaqueta(ui)
    const composicao = Math.min(largura, 64)
    expect(linhas[0]).toBe(`•${'━'.repeat(composicao - 2)}•`)
    expect(linhas.at(-1)).toBe(`•${'━'.repeat(composicao - 2)}•`)
    expect(linhas.slice(1, -1).every(linha => linha.startsWith('┃ ') && linha.endsWith(' ┃'))).toBe(true)
    expect(linhas.every(linha => linha.length === composicao)).toBe(true)
    await ui.unmount()
  }
})

test('recolhida, a plaqueta é só o cabeçalho e o recado; na bancada ela não promete a próxima OS', async ($, on) => {
  await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:carrossel')
  for (const largura of [30, 48, 80]) {
    const ui = await painelNoTerminal($, largura)
    const linhas = await linhasDaPlaqueta(ui)
    const composicao = Math.min(largura, 64)
    expect(linhas.length).toBe(4)
    expect(linhas[1]?.includes('ACME MARCENARIA')).toBe(true)
    // O que se escreve agora vai pra OS de agora: o número da próxima não aparece.
    expect(linhas[1]?.includes('OS 0')).toBe(false)
    expect(/Claude lê/.test(linhas[2] ?? '')).toBe(true)
    expect(linhas.every(linha => linha.length === composicao)).toBe(true)
    await ui.unmount()
  }
})

test('com a planta em branco, a tecla principal é desenhá-la', async ($, on) => {
  await oficinaAberta($, on, { [`${RAIZ}/_memoria/empresa.md`]: '# Empresa\n\n**Nome:**\n' })
  const ui = await painelNoTerminal($, 48)
  expect((await ui.find({ key: 'atualizar' }))?.props.variant).toBe('primary')
  expect((await ui.find({ key: 'abrir' }))?.props.variant).toBe(undefined)
  expect(await ui.find({ type: 'Text', text: /^ Desenhar a planta $/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Planta da casa +em branco/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^┃ Em branco\. Escreve o foco/ })).toBeDefined()
  await ui.unmount()
})

test('na bancada o aparelho é o protagonista: a plaqueta recolhe e as teclas travam', async ($, on) => {
  await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:carrossel')
  await $.tool.call({ tool: 'Read', file_path: `${RAIZ}/_memoria/empresa.md` } as never)

  const ui = await painelNoTerminal($, 48)
  expect(await ui.find({ type: 'Raster', key: 'aparelho' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^● Na bancada$/ }))?.props.color).toBe(LED.laranja)
  expect(await ui.find({ type: 'Text', text: /^Montando o carrossel$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^no motor Claude$/ })).toBeDefined()
  // O rastro e o último passo (já voltou: no passado), embaixo do vidro.
  expect(await ui.find({ type: 'Text', text: /^■ leu _memoria\/empresa\.md$/ })).toBeDefined()
  // A plaqueta recolhida: o cabeçalho, o recado e a chapa fechada embaixo.
  expect(await ui.find({ type: 'Text', text: /^┃ O que escrever agora, o Claude lê em seguida ┃$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Fechar 3 clientes/ })).toBe(undefined)
  expect(await ui.find({ key: 'abrir' })).toBe(undefined)
  await ui.unmount()
})

test('os contadores da carcaça contam os passos e as peças, e o rastro esfria com a idade', async ($, on) => {
  await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:carrossel')
  await $.tool.call({ tool: 'Read', file_path: `${RAIZ}/_memoria/empresa.md` } as never)
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/carrossel/slides.html`, content: 'x' })
  await $.tool.call({ tool: 'Bash', command: 'node render.js' } as never)

  const ui = await painelNoTerminal($, 48)
  // Três ferramentas depois que a OS abriu: três passos; uma peça escrita.
  expect(await ui.find({ type: 'Text', text: /^PASSO {2}03 {3}PEÇAS {2}01 $/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^LEITOR DE OS$/ })).toBeDefined()
  // O rastro: uma célula por passo, a mais nova à direita, acesa na luz do LED; as de antes, mais frias.
  const rastro = (await ui.findAll({ type: 'Text', text: /^■$/ })).map(celula => String(celula.props.color))
  expect(rastro.length).toBe(3)
  expect(rastro.at(-1)).toBe(LED.laranja)
  expect(new Set(rastro).size).toBe(3)
  // A brasa sob o vidro: acesa na bancada, mais quente no meio, fria nas pontas.
  const brasa = (await ui.findAll({ type: 'Text', text: /^▀+$/ })).map(t => t.props.backgroundColor).filter(Boolean)
  expect(brasa.length > 2).toBe(true)
  expect(brasa[0]).toBe(brasa.at(-1))
  expect(brasa[Math.floor(brasa.length / 2)] !== brasa[0]).toBe(true)
  await ui.unmount()

  await entregar($, 't1', 5_000)
  const pronto = await painelNoTerminal($, 48)
  // Pronta, a brasa apaga: a aba de baixo do vidro fica na cor da carcaça.
  const aba = (await pronto.findAll({ type: 'Text', text: /^▀+$/ })).filter(t => t.props.backgroundColor !== undefined)
  expect(aba.every(t => t.props.backgroundColor === CARCACA.escuro)).toBe(true)
  await pronto.unmount()
})

test('a carcaça do aparelho é grafite à noite e alumínio de dia; o vidro é escuro nos dois', async ($, on) => {
  on('config.set', (_, e) => ({ value: e.value }))
  await oficinaAberta($, on, ARQUIVOS, 'light')
  await abrirServico($, 't1', 'mazyos:carrossel')
  const corpo = async () => {
    const ui = await painelNoTerminal($, 48)
    const caixas = await ui.findAll({ type: 'Box' })
    const cores = new Set(caixas.map(caixa => caixa.props.backgroundColor).filter(Boolean))
    await ui.unmount()
    return cores
  }
  const dia = await corpo()
  expect(dia.has(CARCACA.claro)).toBe(true)
  expect(dia.has(VIDRO)).toBe(true)
  await $.config.set({ key: 'theme', value: 'dark' } as never)
  const noite = await corpo()
  expect(noite.has(CARCACA.escuro)).toBe(true)
  expect(noite.has(VIDRO)).toBe(true)
})

test('pronto, pode buscar: o aparelho chama a OS com as peças e depois descansa', async ($, on) => {
  const { relogio } = await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:carrossel')
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/carrossel/slides.html`, content: 'x' })
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/carrossel/legenda.md`, content: 'x' })
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/carrossel/legenda.md`, content: 'y' })
  await entregar($, 't1', 31_000)

  const chamada = await painelNoTerminal($, 48)
  expect((await chamada.find({ type: 'Text', text: /^● Pronto, pode buscar$/ }))?.props.color).toBe(LED.verde)
  expect(await chamada.find({ type: 'Text', text: /^OS 001 tá pronta\.$/ })).toBeDefined()
  expect(await chamada.find({ type: 'Text', text: /^Montou o carrossel$/ })).toBeDefined()
  expect(await chamada.find({ type: 'Text', text: /^em 0:31$/ })).toBeDefined()
  expect(await chamada.find({ type: 'Text', text: /^Peças prontas: 2 peças em saidas\/carrossel\/$/ })).toBeDefined()
  // Na chamada a plaqueta volta a mostrar a próxima OS: o que vier agora abre a 002.
  expect(await chamada.find({ type: 'Text', text: /^OS 002$/ })).toBeDefined()
  await chamada.unmount()

  await relogio.advance(10_000)
  const livre = await painelNoTerminal($, 48)
  expect(await livre.find({ type: 'Raster', key: 'aparelho' })).toBe(undefined)
  expect(await livre.find({ type: 'Text', text: /^Próxima: OS 002$/ })).toBeDefined()
  // O quadro de OS: a régua com um gancho, e o chaveiro com o número no LED do estado e o verbo.
  expect(await livre.find({ type: 'Text', text: /^──┬─+$/ })).toBeDefined()
  const { vidro, led } = await chip(livre, '001')
  expect(vidro).toBeDefined()
  expect(led?.props.color).toBe(LED.verde)
  expect(await livre.find({ type: 'Text', text: /^ 001  montou$/ })).toBeDefined()
  expect(await livre.find({ type: 'Text', text: /^Mais algum ajuste\?$/ })).toBeDefined()
  await livre.unmount()
})

test('pane e parado: o aparelho diz o que houve em português e o quadro guarda o chaveiro', async ($, on) => {
  const { relogio } = await oficinaAberta($, on)
  await abrirServico($, 't1')
  await entregar($, 't1', 6_000, 'error')
  const pane = await painelNoTerminal($, 48)
  expect((await pane.find({ type: 'Text', text: /^● Deu pane$/ }))?.props.color).toBe(LED.vermelho)
  expect(await pane.find({ type: 'Text', text: /^Trabalhando no serviço$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Erro no motor Claude\.$/ })).toBeDefined()
  await pane.unmount()
  await relogio.advance(10_000)

  await abrirServico($, 't2')
  await entregar($, 't2', 2_000, 'aborted')
  const parado = await painelNoTerminal($, 48)
  expect((await parado.find({ type: 'Text', text: /^● Parada por você$/ }))?.props.color).toBe(LED.cinza)
  expect(await parado.find({ type: 'Text', text: /^em 0:02$/ })).toBeDefined()
  // O chaveiro de antes, vermelho, com a palavra.
  expect(await parado.find({ type: 'Text', text: /^ 001  pane$/ })).toBeDefined()
  expect((await chip(parado, '001')).led?.props.color).toBe(LED.vermelho)
  await parado.unmount()
})

test('o quadro de OS não corta chaveiro ao meio: o que não cabe sai inteiro, contado no fim', async ($, on) => {
  const { relogio } = await oficinaAberta($, on)
  for (let i = 1; i <= 7; i++) {
    await abrirServico($, `t${i}`, 'mazyos:responder-avaliacoes')
    await ajustar($)
    await entregar($, `t${i}`, 1_000)
    await relogio.advance(10_000)
  }
  for (const largura of [30, 48, 80]) {
    const ui = await painelNoTerminal($, largura)
    const chaveiros = await ui.findAll({ type: 'Text', text: /^ \d{3}  respondeu$/ })
    const batente = await ui.find({ type: 'Text', text: /^\+\d$/ })
    expect(chaveiros.length > 0).toBe(true)
    expect(Number(batente?.text.slice(1))).toBe(7 - chaveiros.length)
    // Um gancho na régua pra cada chaveiro pendurado.
    const regua = await ui.find({ type: 'Text', text: /^[─┬]+$/ })
    expect(regua?.text.split('┬').length).toBe(chaveiros.length + 1)
    await cabe(ui, largura)
    await ui.unmount()
  }
})

test('nenhuma linha do painel passa da largura, em nenhum momento da oficina', async ($, on) => {
  const { relogio } = await oficinaAberta($, on)
  const conferir = async () => {
    for (const largura of [30, 48, 80]) {
      for (const isFocused of [false, true]) {
        const ui = await painelNoTerminal($, largura, { isFocused })
        await cabe(ui, largura)
        for (const raster of await ui.findAll({ type: 'Raster' })) {
          expect(Number(raster.props.columns) <= largura).toBe(true)
        }
        // Sem reticências no rodapé: numa coluna estreita a dica encurta.
        const rodape = await ui.find({ type: 'Text', text: /^(ctrl\+x tab|esc) / })
        expect(rodape?.text.includes('…')).toBe(false)
        await ui.unmount()
      }
      const acima = await painelNoTerminal($, largura, { placement: 'inline' })
      await cabe(acima, largura)
      await acima.unmount()
    }
  }
  await conferir()
  await abrirServico($, 't1', 'mazyos:responder-avaliacoes')
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/avaliacoes/respostas-da-semana-de-novembro.md`, content: 'x' })
  await conferir()
  await entregar($, 't1', 75_000)
  await conferir()
  await relogio.advance(10_000)
  await conferir()
})

test('no estreito o texto do vidro desce pra baixo dos dígitos; no largo fica do lado', async ($, on) => {
  await oficinaAberta($, on)
  await abrirServico($, 't1')
  const estreito = await painelNoTerminal($, 30)
  expect((await estreito.findAll({ type: 'Box' })).some(caixa => caixa.props.backgroundColor === VIDRO && caixa.props.flexDirection === 'column')).toBe(true)
  await estreito.unmount()
  const largo = await painelNoTerminal($, 48)
  expect((await largo.findAll({ type: 'Box' })).some(caixa => caixa.props.backgroundColor === VIDRO && caixa.props.flexDirection === 'row')).toBe(true)
  await largo.unmount()
})

test('a linha do fim do turno vira a chamada da OS, no aparelho em miniatura', async ($, on) => {
  await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:carrossel')
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/carrossel/slides.html`, content: 'x' })
  await entregar($, 't1', 31_000)

  // A duração da linha não precisa bater com a do turno: a linha nova depois da OS é a dela.
  const fim = await linhaDeFim($, 'Baked', 31_900)
  // O que saiu vem antes do tempo: num terminal estreito, o corte leva o tempo, não as peças.
  expect(await textoDaLinha(fim)).toBe(' OS 001  Pronto, pode buscar · montou o carrossel · saidas/carrossel/slides.html · 0:31')
  const vidro = await fim.find({ type: 'Text', text: /^ OS 001 $/ })
  expect(vidro?.props.backgroundColor).toBe(VIDRO)
  expect((await fim.find({ type: 'Text', text: /^ 001 $/ }))?.props.color).toBe(LED.verde)
  expect((await fim.find({ type: 'Text', text: /^ Pronto, pode buscar$/ }))?.props.color).toBe('success')
  await fim.unmount()

  // Outra linha que nasce depois (de outro turno, de um subagente) não leva a OS: diz só a duração dela.
  const outra = await linhaDeFim($, 'Brewed', 5_000)
  expect(await textoDaLinha(outra)).toBe('O Claude respondeu · 0:05')
  await outra.unmount()
})

test('cada linha de fim de turno fica com a sua OS, mesmo redesenhada depois', async ($, on) => {
  const { relogio } = await oficinaAberta($, on)
  const texto = async (word: string, durationMs: number) => {
    const ui = await linhaDeFim($, word, durationMs)
    const achado = await textoDaLinha(ui)
    await ui.unmount()
    return achado
  }

  await abrirServico($, 't1', 'mazyos:seo')
  await ajustar($)
  await entregar($, 't1', 4_000)
  expect(await texto('Baked', 4_000)).toBe(' OS 001  Pronto, pode buscar · pesquisou as buscas · saidas/rascunho.md · 0:04')
  await relogio.advance(10_000)

  // Uma conversa depois: a linha dela não pega a OS 001.
  await $.turn.start({ text: 'oi', turnId: 'c1' })
  await entregar($, 'c1', 4_000)
  expect(await texto('Mulled', 4_000)).toBe('O Claude respondeu · 0:04')

  // Uma OS que dá pane, com a mesma duração da primeira: cada linha com a sua.
  await abrirServico($, 't2', 'mazyos:relatorio-ads')
  await entregar($, 't2', 4_000, 'error')
  expect(await texto('Cooked', 4_000)).toBe(' OS 002  Deu pane · erro no motor Claude · 0:04')
  expect(await texto('Baked', 4_000)).toBe(' OS 001  Pronto, pode buscar · pesquisou as buscas · saidas/rascunho.md · 0:04')
  expect(await texto('Mulled', 4_000)).toBe('O Claude respondeu · 0:04')

  // A linha que só aparece depois de outro turno começar não é de OS nenhuma.
  await abrirServico($, 't3', 'mazyos:seo')
  await entregar($, 't3', 2_000, 'aborted')
  await $.turn.start({ text: 'oi', turnId: 'c2' })
  expect(await texto('Stewed', 2_000)).toBe('O Claude respondeu · 0:02')
})

test('com uma OS na bancada, a linha que aparece fica do engine até se saber de quem é', async ($, on) => {
  await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:carrossel')
  await ajustar($)
  const fim = await linhaDeFim($, 'Baked', 12_000)
  expect((await fim.drawn()).type).toBe('engine')
  await entregar($, 't1', 12_000)
  expect(await textoDaLinha(fim)).toBe(' OS 001  Pronto, pode buscar · montou o carrossel · saidas/rascunho.md · 0:12')
  await fim.unmount()
})

test('a linha que anima fala a OS e o serviço, só no terminal e só na bancada', async ($, on) => {
  const palavras: { word: string }[] = []
  on('ui.render', { component: 'Spinner' }, (_, e, next) => {
    palavras.push({ word: e.props.word })
    return next(e)
  })
  await oficinaAberta($, on)

  expect(await girar($, palavras)).toBe('Conferindo')
  await abrirServico($, 't1', 'mazyos:seo')
  expect(await girar($, palavras)).toBe('OS 001 pesquisando as buscas')
  expect(await girar($, palavras, 'desktop')).toBe('Sautéing')
  await entregar($, 't1', 1_000)
  expect(await girar($, palavras)).toBe('Conferindo')
})

test('a dica do prompt: a voz da oficina troca a linha inteira, nunca colada na do engine', async ($, on) => {
  const linhas: { hint: string; tail?: string }[] = []
  on('ui.render', { component: 'PromptHint' }, (_, e, next) => {
    linhas.push({ hint: e.props.hint, tail: e.props.tail })
    return next(e)
  })
  await oficinaAberta($, on)
  const dica = async (props: { isDraft: boolean; isWorking: boolean; hint?: string }) => {
    const ui = await $.ui.mount({
      plugin: 'mazyos',
      surface: 'terminal',
      component: 'PromptHint',
      props: { hint: '? for shortcuts', ...props },
    })
    await ui.unmount()
    return linhas.at(-1)
  }

  expect(await dica({ isDraft: false, isWorking: false })).toEqual({ hint: 'Qual é o serviço? · ? mostra os atalhos', tail: undefined })
  // Digitando, ou com a dica do engine dizendo outra coisa: a linha do engine fica intacta.
  expect(await dica({ isDraft: true, isWorking: false })).toEqual({ hint: '? for shortcuts', tail: undefined })
  expect(await dica({ isDraft: false, isWorking: false, hint: '? for shortcuts · 1 MCP server failed' })).toEqual({
    hint: '? for shortcuts · 1 MCP server failed',
    tail: undefined,
  })
  await abrirServico($, 't1')
  expect(await dica({ isDraft: false, isWorking: true, hint: 'esc to interrupt' })).toEqual({
    hint: 'esc to interrupt',
    tail: undefined,
  })
  await entregar($, 't1', 1_000)
  expect(await dica({ isDraft: false, isWorking: false })).toEqual({ hint: 'Mais algum ajuste? · ? mostra os atalhos', tail: undefined })
  expect(linhas.every(linha => !/for shortcuts.*(serviço|ajuste)/.test(`${linha.hint} ${linha.tail ?? ''}`))).toBe(true)
})

test('o número estampado tem a cor do tema do terminal, e muda quando o tema muda', async ($, on) => {
  on('config.set', (_, e) => ({ value: e.value }))
  await oficinaAberta($, on, ARQUIVOS, 'light')
  const corDoNumero = async () => {
    const ui = await painelNoTerminal($, 48)
    const cor = (await ui.findAll({ type: 'Text', text: /^OS 001$/ })).find(t => t.props.color !== '#ece4d6')?.props.color
    await ui.unmount()
    return cor
  }
  expect(await corDoNumero()).toBe(NUMERO.claro)

  await $.config.set({ key: 'theme', value: 'auto' } as never)
  expect(await corDoNumero()).toBe(NUMERO.incerto)
  await $.config.set({ key: 'theme', value: 'dark-daltonized' } as never)
  expect(await corDoNumero()).toBe(NUMERO.escuro)
})

test('fora de uma pasta do MazyOS, as linhas do terminal ficam como o engine desenha', async ($, on) => {
  discoVazio(on)
  mock.clock(on)
  mock.store(on)
  sessao(on)
  const palavras: { word: string }[] = []
  on('ui.render', { component: 'Spinner' }, (_, e, next) => {
    palavras.push({ word: e.props.word })
    return next(e)
  })
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/outro', surface: 'terminal', isInteractive: true })
  await abrirServico($, 't1')
  expect(await girar($, palavras)).toBe('Sautéing')
  await entregar($, 't1', 3_000)
  const fim = await linhaDeFim($, 'Baked', 3_000)
  expect((await fim.drawn()).type).toBe('engine')
  await fim.unmount()
})

test('os hooks da oficina só observam: o turno e as ferramentas passam intactos mesmo com o estado quebrado', async ($, on) => {
  discoInstalado(on, ARQUIVOS)
  mock.clock(on, { now: 100_000 })
  mock.store(on)
  sessao(on)
  let quebrado = false
  on('state.set', (_, e, next) => {
    if (quebrado) throw new Error('estado fora do ar')
    return next(e)
  })
  on('tool.call', () => ({ result: { ok: true } }))
  await $.session.start({ cwd: RAIZ, surface: 'terminal', isInteractive: true })

  quebrado = true
  expect(await $.turn.start({ text: 'oi', turnId: 't1' })).toEqual({ turnId: 't1' })
  const lido = await $.tool.call({ tool: 'Read', file_path: `${RAIZ}/_memoria/empresa.md` } as never)
  expect(lido.deny).toBe(undefined)
  const fim = await $.turn.complete({ answer: '', durationMs: 5, isAborted: false, turnId: 't1', reason: 'answer' })
  expect(fim.text).toBe('')
})

test('a pasta sem MazyOS mostra a oficina fechada, com a porta de enrolar, em toda largura', async ($, on) => {
  discoVazio(on)
  mock.clock(on)
  for (const largura of [30, 48, 80]) {
    const ui = await painelNoTerminal($, largura)
    const porta = await ui.find({ type: 'Raster', key: 'porta' })
    expect(porta?.props.columns).toBe(Math.min(largura, 64))
    expect(porta?.props.rows).toBe(5)
    // As lâminas: meio-bloco com a luz em cima e a sombra embaixo.
    const laminas = celulas(porta!).slice(1).flat()
    expect(laminas.filter(celula => celula.ch === '▀').length > laminas.length / 2).toBe(true)
    expect(await ui.find({ type: 'Text', text: /^A oficina tá fechada\.$/ })).toBeDefined()
    const instalar = await ui.find({ key: 'instalar' })
    expect(instalar?.props.variant).toBe('primary')
    expect(await ui.find({ type: 'Text', text: /^ Abrir a oficina $/ })).toBeDefined()
    await cabe(ui, largura)
    await ui.unmount()
  }
  for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /^A oficina tá fechada\.$/ })).toBeDefined()
    expect((await ui.find({ key: 'instalar' }))?.props.variant).toBe('primary')
    await ui.unmount()
  }
})

test('com o teclado no painel, cada botão mostra a sua tecla', async ($, on) => {
  await oficinaAberta($, on)

  const solto = await painelNoTerminal($, 48)
  expect((await solto.find({ key: 'atualizar' }))?.props.hotkey).toBe(undefined)
  expect((await solto.find({ key: 'abrir' }))?.props.hotkey).toBe(undefined)
  expect(await solto.find({ type: 'Text', text: /ctrl\+x tab/ })).toBeDefined()
  await solto.unmount()

  const focado = await painelNoTerminal($, 48, { isFocused: true })
  for (const [chave, tecla] of [['abrir', 'a'], ['atualizar', 'm'], ['salvar', 's'], ['recarregar', 'r']]) {
    const botao = await focado.find({ key: chave })
    expect(botao?.props.hotkey).toBe(tecla)
    expect(botao?.props.plain).toBe(true)
  }
  expect(await focado.find({ type: 'Text', text: /esc volta pra conversa/ })).toBeDefined()
  await focado.unmount()
})

test('acima do prompt a oficina cabe em poucas linhas e pede só a altura que usa', async ($, on) => {
  const { aberturas } = await oficinaAberta($, on)
  expect(aberturas.at(-1)?.rows).toBe(4)
  expect(aberturas.at(-1)?.columns).toBe(50)

  const livre = await painelNoTerminal($, 86, { placement: 'inline' })
  expect((await livre.find({ type: 'Text', text: /^ACME MARCENARIA · Livre\. Próxima: OS 001$/ }))?.props.wrap).toBe('truncate-end')
  expect(await livre.find({ type: 'Text', text: /^Foco do negócio: Fechar 3 clientes até dezembro$/ })).toBeDefined()
  expect(await livre.find({ key: 'abrir' })).toBeDefined()
  // A planta e o aparelho grande ficam pro painel na lateral.
  expect(await livre.find({ type: 'Raster' })).toBe(undefined)
  expect(await livre.find({ type: 'Text', text: /Planta da casa/ })).toBe(undefined)
  await livre.unmount()

  await abrirServico($, 't1', 'mazyos:carrossel')
  const naBancada = await painelNoTerminal($, 48, { placement: 'inline' })
  expect(await naBancada.find({ type: 'Text', text: /^ OS 001  Na bancada · montando o carrossel$/ })).toBeDefined()
  expect((await chip(naBancada, '001')).led?.props.color).toBe(LED.laranja)
  await naBancada.unmount()
})

test('nas superfícies gráficas o aparelho é uma imagem com texto alternativo', async ($, on) => {
  await oficinaAberta($, on)
  for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Svg' }))?.props.alt).toBe('Livre. Próxima: OS 001')
    expect(await ui.find({ type: 'Text', text: /^Planta da casa, 3 de 4 folhas$/ })).toBeDefined()
    await ui.unmount()
  }
  await abrirServico($, 't1', 'mazyos:carrossel')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const aparelho = await ui.find({ type: 'Svg' })
  expect(aparelho?.props.alt).toBe('OS 001, na bancada')
  expect(String(aparelho?.props.source).includes(LED.laranja)).toBe(true)
  expect(await ui.find({ key: 'abrir' })).toBe(undefined)
  await ui.unmount()
})

test('no terminal, o texto corrido quebra em linhas equilibradas que cabem na largura', async ($, on) => {
  discoVazio(on)
  mock.clock(on)
  const ui = await painelNoTerminal($, 48)
  const convite = await ui.find({ type: 'Text', text: /^Antes da primeira OS/ })
  const linhas = convite!.text.split('\n')
  expect(linhas.length).toBe(3)
  // Equilibradas: nenhuma linha muito menor que as outras.
  const tamanhos = linhas.map(linha => linha.length)
  expect(Math.max(...tamanhos) - Math.min(...tamanhos) <= 8).toBe(true)
  for (const linha of linhas) expect(linha.length <= 48).toBe(true)
  await ui.unmount()
})

// ---------------------------------------------------------------------------
// A oficina não anuncia o que não ficou pronto, e conta direito o que saiu
// ---------------------------------------------------------------------------

/** A largura em colunas de terminal, contada à parte do mod: marca combinante 0, ☕ e emoji 2. */
function colunasDoTerminal(texto: string): number {
  let soma = 0
  for (const caractere of texto.normalize('NFC')) {
    const cp = caractere.codePointAt(0)!
    if (/\p{M}/u.test(caractere) || cp === 0xfe0f) continue
    soma += cp === 0x2615 || cp >= 0x1f300 ? 2 : 1
  }
  return soma
}

test('a skill que só fez uma pergunta não é chamada como pronta: espera a resposta, e a resposta continua a mesma OS', async ($, on) => {
  const dicas: string[] = []
  on('ui.render', { component: 'PromptHint' }, (_, e, next) => {
    dicas.push(e.props.hint)
    return next(e)
  })
  const { status, relogio } = await oficinaAberta($, on)

  // O primeiro turno do carrossel: a skill pergunta o tipo e devolve a vez. Nada foi escrito.
  await abrirServico($, 't1', 'mazyos:carrossel')
  await entregar($, 't1', 8_000)
  expect(status.at(-1)).toBe('OS 001 esperando a sua resposta')

  // A linha de fim não chama: diz que espera, sem o verde do pronto.
  const fim = await linhaDeFim($, 'Baked', 8_000)
  expect(await textoDaLinha(fim)).toBe(' OS 001  Esperando a sua resposta · montando o carrossel · 0:08')
  expect(await fim.find({ type: 'Text', text: /Pode buscar|pode buscar/ })).toBe(undefined)
  expect((await fim.find({ type: 'Text', text: /^ Esperando a sua resposta$/ }))?.props.color).toBe(undefined)
  await fim.unmount()

  // O aparelho não diz "tá pronta", e esperar não tem prazo: passados os segundos da chamada, segue esperando.
  const painel = await painelNoTerminal($, 48)
  expect(await painel.find({ type: 'Text', text: /pode buscar|tá pronta/ })).toBe(undefined)
  expect(await painel.find({ type: 'Text', text: /^● Esperando$/ })).toBeDefined()
  expect(await painel.find({ type: 'Text', text: /^a sua resposta$/ })).toBeDefined()
  expect(await painel.find({ type: 'Text', text: /^┃ Sua resposta continua a OS 001 +┃$/ })).toBeDefined()
  await painel.unmount()
  const acima = await painelNoTerminal($, 86, { placement: 'inline' })
  expect(await acima.find({ type: 'Text', text: /^ OS 001  Esperando a sua resposta · montando o carrossel · 0:08$/ })).toBeDefined()
  await acima.unmount()
  await relogio.advance(15_000)
  expect(status.at(-1)).toBe('OS 001 esperando a sua resposta')
  const dica = await $.ui.mount({
    plugin: 'mazyos',
    surface: 'terminal',
    component: 'PromptHint',
    props: { hint: '? for shortcuts', isDraft: false, isWorking: false },
  })
  await dica.unmount()
  expect(dicas.at(-1)).toBe('Esperando a sua resposta · ? mostra os atalhos')

  // A resposta da pessoa é a mesma OS: o mesmo número, o mesmo verbo, e agora escreve.
  await $.turn.start({ text: 'um carrossel educativo', turnId: 't2' })
  expect(status.at(-1)).toBe('OS 001 montando o carrossel')
  await ajustar($)
  await entregar($, 't2', 20_000)
  expect(status.at(-1)).toBe('OS 001 montou o carrossel')
  // O tempo é o do motor, os dois turnos somados.
  const pronto = await painelNoTerminal($, 48)
  expect(await pronto.find({ type: 'Text', text: /^em 0:28$/ })).toBeDefined()
  await pronto.unmount()
  await relogio.advance(10_000)

  // O serviço seguinte abre a OS seguinte.
  await abrirServico($, 't3')
  expect(status.at(-1)).toBe('OS 002 ajustou saidas/rascunho.md')
})

test('o que o script gerou entra nas peças prontas, sem o script, e o terminal diz o que é', async ($, on) => {
  const agora = 100_000
  on('fs.list', (_, e) => {
    if (e.path === `${RAIZ}/saidas`) {
      return {
        value: [
          { name: 'README.md', kind: 'file' as const, size: 10, mtimeMs: 1_000, isLink: false },
          { name: '.DS_Store', kind: 'file' as const, size: 10, mtimeMs: agora + 900, isLink: false },
          { name: 'carrossel', kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false },
        ],
      }
    }
    if (e.path === `${RAIZ}/saidas/carrossel`) {
      return {
        value: [
          ...[1, 2, 3, 4, 5, 6].map(n => ({ name: `slide-${n}.png`, kind: 'file' as const, size: 10, mtimeMs: agora + 500, isLink: false })),
          { name: 'render.js', kind: 'file' as const, size: 10, mtimeMs: agora + 100, isLink: false },
          { name: 'slide.png~', kind: 'file' as const, size: 10, mtimeMs: agora + 500, isLink: false },
          { name: 'node_modules', kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false },
        ],
      }
    }
    if (e.path.includes('node_modules')) throw new Error('não devia descer aqui')
    return { value: [] }
  })
  const { status } = await oficinaAberta($, on)

  await abrirServico($, 't1', 'mazyos:carrossel')
  // O script é escrito com Write; as imagens saem do Bash, que a oficina não vê escrever.
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/carrossel/render.js`, content: 'x' })
  await $.tool.call({ tool: 'Bash', command: 'node render.js' })
  await entregar($, 't1', 31_000)
  expect(status.at(-1)).toBe('OS 001 montou o carrossel')

  const fim = await linhaDeFim($, 'Baked', 31_000)
  expect(await textoDaLinha(fim)).toBe(' OS 001  Pronto, pode buscar · montou o carrossel · 6 imagens em saidas/carrossel/ · 0:31')
  await fim.unmount()
  const ui = await painelNoTerminal($, 48)
  expect(await ui.find({ type: 'Text', text: /^Peças prontas:\s6\simagens\sem\ssaidas\/carrossel\/$/ })).toBeDefined()
  // O contador de peças conta as mesmas seis: o script não é peça.
  expect(await ui.find({ type: 'Text', text: /PEÇAS {2}06 $/ })).toBeDefined()
  await ui.unmount()
})

test('uma OS que só gerou arquivo por comando também fica pronta', async ($, on) => {
  on('fs.list', (_, e) =>
    e.path === `${RAIZ}/marketing`
      ? { value: [{ name: 'relatorio.pdf', kind: 'file' as const, size: 10, mtimeMs: 100_200, isLink: false }] }
      : { value: [] },
  )
  const { status } = await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:relatorio-ads')
  await $.tool.call({ tool: 'Bash', command: 'python gera.py' })
  await entregar($, 't1', 5_000)
  expect(status.at(-1)).toBe('OS 001 fechou o relatório')
  const fim = await linhaDeFim($, 'Baked', 5_000)
  expect(await textoDaLinha(fim)).toBe(' OS 001  Pronto, pode buscar · fechou o relatório · marketing/relatorio.pdf · 0:05')
  await fim.unmount()
})

test('a folha da planta ajustada deixa a OS pronta, mas não vira peça', async ($, on) => {
  const { status } = await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:atualizar')
  await $.tool.call({ tool: 'Edit', file_path: `${RAIZ}/_memoria/estrategia.md`, old_string: 'a', new_string: 'b' } as never)
  await entregar($, 't1', 3_000)
  expect(status.at(-1)).toBe('OS 001 atualizou a planta')
  const fim = await linhaDeFim($, 'Baked', 3_000)
  expect(await textoDaLinha(fim)).toBe(' OS 001  Pronto, pode buscar · atualizou a planta · 0:03')
  await fim.unmount()
})

test('com ajudante em segundo plano, a OS só sai quando ele acaba, e o que ele escreve fica na OS dele', async ($, on) => {
  const agentes: { id: string; description: string; type: string; status: string }[] = []
  on('agent.spawn', () => {
    agentes.push({ id: 'aj1', description: 'gerar slides', type: 'general-purpose', status: 'running' })
    return { model: 'claude', agentId: 'aj1' }
  })
  on('agent.list', () => ({ value: agentes }) as never)
  const palavras: { word: string }[] = []
  on('ui.render', { component: 'Spinner' }, (_, e, next) => {
    palavras.push({ word: e.props.word })
    return next(e)
  })
  const { status } = await oficinaAberta($, on)

  await abrirServico($, 't1', 'mazyos:carrossel')
  await $.agent.spawn({
    tool_use_id: 'u1',
    prompt: 'gera os slides',
    description: 'gerar slides',
    subagentType: 'general-purpose',
    background: true,
  } as never)
  // O turno principal fecha com o ajudante ainda trabalhando: não chama.
  await entregar($, 't1', 10_000)
  expect(status.at(-1)).toBe('OS 001 terminando com 1 ajudante')

  // A pessoa manda um "oi" enquanto isso: o "oi" não vira OS com a peça do ajudante.
  await $.turn.start({ text: 'oi', turnId: 'c1' })
  expect(await girar($, palavras)).toBe('Conferindo')
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/saidas/carrossel/slide-1.png`, content: 'x', agentId: 'aj1' } as never)
  await entregar($, 'c1', 2_000)

  // O ajudante acaba: a OS 001 sai, com o que ele escreveu.
  agentes[0]!.status = 'completed'
  await $.turn.complete({ answer: 'feito', durationMs: 30_000, isAborted: false, turnId: 'aj-t', agentId: 'aj1', reason: 'answer' })
  expect(status.at(-1)).toBe('OS 001 montou o carrossel')
  const ui = await painelNoTerminal($, 48)
  expect(await ui.find({ type: 'Text', text: /^Peças prontas: saidas\/carrossel\/slide-1\.png$/ })).toBeDefined()
  // Uma OS só: o "oi" não ganhou a 002, que continua sendo a próxima.
  expect(await ui.find({ type: 'Text', text: /^OS 002$/ })).toBeDefined()
  await ui.unmount()
})

test('sem a lista dos agentes, a OS fecha no fim do turno como antes', async ($, on) => {
  on('agent.spawn', () => ({ model: 'claude', agentId: 'aj1' }))
  on('agent.list', () => {
    throw new Error('sem lista')
  })
  const { status } = await oficinaAberta($, on)
  await abrirServico($, 't1')
  await $.agent.spawn({ tool_use_id: 'u1', prompt: 'x', description: 'x', subagentType: 'general-purpose', background: true } as never)
  await entregar($, 't1', 3_000)
  expect(status.at(-1)).toBe('OS 001 entregou o serviço')
})

test('a OS que some numa recarga para sem culpar ninguém', async ($, on) => {
  const { status } = await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:seo')
  // O mod recarrega (ou a sessão recomeça) no meio da OS: o fim nunca chega.
  await $.session.start({ cwd: RAIZ, surface: 'terminal', isInteractive: true })
  expect(status.at(-1)).toBe('ACME MARCENARIA · foco: Fechar 3 clientes até dezembro')
  const ui = await painelNoTerminal($, 48)
  expect(await ui.find({ type: 'Text', text: /^ 001  parada$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /cancelad|a pedido|por você/ })).toBe(undefined)
  await ui.unmount()
})

test('acima do prompt, o pronto diz o número uma vez, o que fez, as peças e o tempo', async ($, on) => {
  await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:carrossel')
  await ajustar($)
  await entregar($, 't1', 31_000)
  const acima = await painelNoTerminal($, 86, { placement: 'inline' })
  expect(await acima.find({ type: 'Text', text: /^ OS 001  Pronto, pode buscar · montou o carrossel · saidas\/rascunho\.md · 0:31$/ })).toBeDefined()
  expect(await acima.find({ type: 'Text', text: /tá pronta/ })).toBe(undefined)
  await acima.unmount()
})

test('sem cor no terminal, o aparelho diz o número em texto, sem barras de bloco', async ($, on) => {
  on('env.get', (_, e) => ({ value: e.name === 'NO_COLOR' ? '1' : undefined }))
  await oficinaAberta($, on)
  await abrirServico($, 't1', 'mazyos:carrossel')
  const ui = await painelNoTerminal($, 48)
  expect(await ui.find({ type: 'Raster' })).toBe(undefined)
  expect(await ui.find({ type: 'Text', text: /^001$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^● Na bancada$/ })).toBeDefined()
  // Sem cor, meio-bloco vira barra cheia: as abas da carcaça são fio, e a brasa não é desenhada.
  expect(await ui.find({ type: 'Text', text: /^[▀▄]+$/ })).toBe(undefined)
  expect(await ui.find({ type: 'Text', text: /^─{48}$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^▌ abrindo a OS$/ })).toBeDefined()
  await ui.unmount()
})

test('o tema -ansi também tira o aparelho de segmentos, e o NO_COLOR vazio não', async ($, on) => {
  on('env.get', () => ({ value: '' }))
  await oficinaAberta($, on, ARQUIVOS, 'dark-ansi')
  await abrirServico($, 't1')
  const ansi = await painelNoTerminal($, 48)
  expect(await ansi.find({ type: 'Raster' })).toBe(undefined)
  await ansi.unmount()
})

test('a plaqueta mede a largura em colunas: emoji e acento decomposto não empurram o fio', async ($, on) => {
  await oficinaAberta($, on, {
    ...ARQUIVOS,
    [`${RAIZ}/_memoria/empresa.md`]: `# Empresa\n\n**Nome:** ${'Padaria Pão'.normalize('NFD')} 🍞\n**O que faz:** Pães ☕ e cafés, com fermentação natural e entrega no bairro\n`,
  })
  for (const largura of [30, 48, 80]) {
    const ui = await painelNoTerminal($, largura)
    const linhas = await linhasDaPlaqueta(ui)
    const composicao = Math.min(largura, 64)
    expect(linhas.some(linha => linha.includes('☕'))).toBe(true)
    for (const linha of linhas) expect(`${colunasDoTerminal(linha)} ${linha}`).toBe(`${composicao} ${linha}`)
    await ui.unmount()
  }
  // O nome lido da planta já vem na forma composta.
  const ui = await painelNoTerminal($, 48)
  expect(await ui.find({ type: 'Text', text: new RegExp(`^PADARIA PÃO 🍞$`) })).toBeDefined()
  await ui.unmount()
})

test('na linha de status, um foco comprido é cortado na palavra, com reticência', async ($, on) => {
  const { status } = await oficinaAberta($, on, {
    ...ARQUIVOS,
    [`${RAIZ}/_memoria/estrategia.md`]:
      '# Estratégia\n\n## Prioridade principal\n\nDobrar as encomendas de café da manhã corporativo até março, sem contratar\n',
  })
  const linha = status.at(-1) ?? ''
  expect(linha).toBe('ACME MARCENARIA · foco: Dobrar as encomendas de café da manhã…')
  // O foco inteiro continua no painel.
  const ui = await painelNoTerminal($, 80)
  expect(await ui.find({ type: 'Text', text: /sem contratar/ })).toBeDefined()
  await ui.unmount()
})

// ---------------------------------------------------------------------------
// A língua da oficina: nenhuma palavra da coluna "Nunca na tela" sobra
// ---------------------------------------------------------------------------

/** As palavras do tema antigo e as que a decisão tirou da tela. */
const NUNCA_NA_TELA =
  /\b(senha|pedido|comanda|preparando|voltou|desligad[oa]|visor|scanner|fita|trilho|ficha|pra levar|arquivos|comprovante|notinha|card[aá]pio|caderneta|produ[cç][aã]o|balc[aã]o|porta fechada|Mais alguma coisa|t[aá] pronto!|Pode retirar|Nº)/i

test('nenhuma palavra da coluna "Nunca na tela" aparece em nenhum momento da oficina', async ($, on) => {
  const vistas: string[] = []
  on('ui.render', { component: 'Spinner' }, (_, e, next) => {
    vistas.push(e.props.word)
    return next(e)
  })
  on('ui.render', { component: 'PromptHint' }, (_, e, next) => {
    vistas.push(e.props.hint)
    return next(e)
  })
  const { status, toasts, relogio } = await oficinaAberta($, on)
  const olhar = async () => {
    for (const largura of [30, 48, 80]) {
      for (const placement of ['dock', 'inline'] as const) {
        const ui = await painelNoTerminal($, largura, { placement })
        for (const texto of await ui.findAll({ type: 'Text' })) vistas.push(texto.text)
        for (const botao of await ui.findAll({ type: 'Button' })) vistas.push(String(botao.props.label))
        await ui.unmount()
      }
    }
    for (const surface of ['desktop', 'vscode'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface })
      for (const texto of await ui.findAll({ type: 'Text' })) vistas.push(texto.text)
      const aparelho = await ui.find({ type: 'Svg' })
      if (aparelho !== undefined) vistas.push(String(aparelho.props.alt))
      await ui.unmount()
    }
    await girar($, vistas.map(word => ({ word })))
    const dica = await $.ui.mount({
      plugin: 'mazyos',
      surface: 'terminal',
      component: 'PromptHint',
      props: { hint: '? for shortcuts', isDraft: false, isWorking: false },
    })
    await dica.unmount()
  }
  const fim = async (durationMs: number) => {
    const ui = await linhaDeFim($, 'Baked', durationMs)
    vistas.push(await textoDaLinha(ui))
    await ui.unmount()
  }

  await olhar()
  await $.turn.start({ text: 'oi', turnId: 'c1' })
  await entregar($, 'c1', 2_000)
  await fim(2_000)
  await abrirServico($, 't1', 'mazyos:carrossel')
  await $.tool.call({ tool: 'Read', file_path: `${RAIZ}/_memoria/empresa.md` } as never)
  await ajustar($)
  await olhar()
  await entregar($, 't1', 30_000)
  await fim(30_000)
  await olhar()
  await relogio.advance(10_000)
  await abrirServico($, 't2', 'mazyos:email-profissional')
  await entregar($, 't2', 5_000)
  await fim(5_000)
  await olhar()
  await $.turn.start({ text: 'pros clientes de outubro', turnId: 't3' })
  await entregar($, 't3', 5_000, 'error')
  await fim(5_000)
  await olhar()
  await relogio.advance(10_000)
  await abrirServico($, 't4')
  await entregar($, 't4', 1_000, 'aborted')
  await olhar()
  await relogio.advance(10_000)
  await olhar()
  await $.tool.call({ tool: 'Write', file_path: `${RAIZ}/_memoria/estrategia.md`, content: '# x' })
  const { text } = await $.command.run({
    command: 'mazyos',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 160 },
  })

  const tudo = [...vistas, ...status.map(linha => linha ?? ''), ...toasts, text ?? '']
  const achadas = tudo.filter(linha => NUNCA_NA_TELA.test(linha))
  expect(achadas).toEqual([])
})

test('a oficina fechada também fala a língua da oficina', async ($, on) => {
  discoVazio(on)
  mock.clock(on)
  mock.store(on)
  const { toasts } = sessao(on)
  await $.session.start({ cwd: '/padaria', surface: 'terminal', isInteractive: true })
  const vistas: string[] = [...toasts]
  for (const largura of [30, 48, 80]) {
    for (const placement of ['dock', 'inline'] as const) {
      const ui = await painelNoTerminal($, largura, { placement })
      for (const texto of await ui.findAll({ type: 'Text' })) vistas.push(texto.text)
      await ui.unmount()
    }
  }
  const { text } = await $.command.run({
    command: 'mazyos',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 160 },
  })
  vistas.push(text ?? '')
  expect(vistas.filter(linha => NUNCA_NA_TELA.test(linha))).toEqual([])
  expect(text?.startsWith('A oficina tá fechada.')).toBe(true)
})
