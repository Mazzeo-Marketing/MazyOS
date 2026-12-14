// A casca com o editor de mentira: a barra de status faz as mesmas contas da oficina
// (src/shared/contas.ts), o console não recarrega a página pra uma OS nova e diz na aba qual OS
// está aberta, o gaveteiro rápido tem as 17 ferramentas, e nada da casca fala a língua de antes.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import * as contas from '../src/shared/contas'
import type { Execucao, ParaExtensao, ParaWebview, Skill, Workspace } from '../src/shared/protocolo'
import { METADADOS, VERBOS } from '../src/nucleo/catalogo'
import { ConsoleMazy } from '../src/ui/console'
import { Painel } from '../src/ui/painel'
import { itensDasFerramentas } from '../src/ui/ferramentas'
import { BarraDeStatus, GLIFO } from '../src/ui/status'

type Item = { text: string; tooltip?: { value: string }; show(): void; dispose(): void }
type Aba = {
  title: string
  htmls: number
  receber?: (m: ParaExtensao) => void
  /** A aba à vista (o editor muda quando ela vai pra trás de outra) e quem ouve essa troca. */
  visible: boolean
  mudouVista?: () => void
  webview: { html: string; postMessage(m: ParaWebview): Promise<boolean> }
  reveal(): void
}
const { itens, abas, ajustes } = vi.hoisted(() => ({ itens: [] as Item[], abas: [] as Aba[], ajustes: {} as Record<string, unknown> }))

vi.mock('vscode', () => {
  class MarkdownString {
    value = ''
    supportHtml = false
    constructor(v?: string) {
      this.value = v ?? ''
    }
    appendMarkdown(t: string) {
      this.value += t
      return this
    }
  }
  const uri = (p: string) => ({ fsPath: p, toString: () => p })
  return {
    window: {
      createStatusBarItem: () => {
        const i: Item = { text: '', show() {}, dispose() {} }
        itens.push(i)
        return i
      },
      createWebviewPanel: (_tipo: string, titulo: string) => {
        let html = ''
        const aba: Aba = {
          title: titulo,
          htmls: 0,
          visible: true,
          webview: {
            get html() {
              return html
            },
            set html(v: string) {
              html = v
              aba.htmls++
            },
            postMessage: async () => true,
            asWebviewUri: (u: { fsPath: string }) => uri(u.fsPath),
            onDidReceiveMessage: (fn: (m: ParaExtensao) => void) => {
              aba.receber = fn
              return { dispose() {} }
            },
            cspSource: 'vscode-resource:',
          } as never,
          reveal() {},
          onDidDispose: () => ({ dispose() {} }),
          onDidChangeViewState: (fn: () => void) => {
            aba.mudouVista = fn
            return { dispose() {} }
          },
          dispose() {},
        } as never
        abas.push(aba)
        return aba
      },
    },
    StatusBarAlignment: { Left: 1 },
    QuickPickItemKind: { Separator: -1, Default: 0 },
    ThemeIcon: class {
      constructor(public id: string) {}
    },
    ViewColumn: { Beside: -2 },
    ThemeColor: class {
      constructor(public id: string) {}
    },
    MarkdownString,
    Uri: { joinPath: (base: { fsPath: string }, ...partes: string[]) => uri([base.fsPath, ...partes].join('/')), file: uri },
    workspace: { getConfiguration: () => ({ get: (k: string, d: unknown) => (k in ajustes ? ajustes[k] : d) }), workspaceFolders: undefined },
  }
})

const ws: Workspace = { raiz: '/x', instalado: true, nome: 'Padaria', negocio: null, foco: null, tom: null, arquivos: [], lidoEm: 0 }
const carrossel: Skill = {
  nome: 'carrossel',
  rotulo: 'Carrossel',
  descricao: '',
  grupo: 'conteudo',
  modo: 'tarefa',
  verbo: { fazer: 'montar o carrossel', fazendo: 'montando o carrossel', fez: 'montou o carrossel' },
}

function execucao(extra: Partial<Execucao> = {}): Execucao {
  return { id: 'x', numero: 48, agente: 'claude', skill: 'carrossel', pedido: 'p', inicio: Date.now() - 22_000, estado: 'rodando', eventos: [], ...extra }
}

describe('a barra de status conta como a oficina', () => {
  it('rodando: a linha da barra é a linhaDoPedido com o relógio do visor', () => {
    const e = execucao({ inicio: Date.now() - (75 * 60 + 3) * 1000 })
    const barra = new BarraDeStatus()
    barra.atualizar(ws, e, [carrossel], true)
    const texto = itens[itens.length - 1]!.text
    barra.dispose()
    expect(texto).toBe(`$(mazyos-olhos-acesos) ${contas.linhaDoPedido(e, [e], [carrossel])} ${contas.relogio(Date.now() - e.inicio)}`)
    // o visor e a ficha dizem 75:03, a barra também (antes dizia 1:15:03)
    expect(texto).toContain(' 75:0')
  })

  it('pronto: as peças prontas são as do console (o apagado sai)', () => {
    const e = execucao({
      eventos: [
        { tipo: 'arquivo', caminho: 'saidas/a.png', acao: 'criado' },
        { tipo: 'arquivo', caminho: 'saidas/rascunho.tmp', acao: 'criado' },
        { tipo: 'arquivo', caminho: 'saidas/rascunho.tmp', acao: 'apagado' },
      ],
    })
    const barra = new BarraDeStatus()
    barra.atualizar(ws, e, [carrossel], true)
    e.estado = 'ok'
    e.fim = Date.now()
    barra.atualizar(ws, undefined, [carrossel], true)
    const dica = itens[itens.length - 1]!.tooltip!.value
    barra.dispose()
    expect(contas.entreguesDa(e)).toHaveLength(1)
    expect(dica).toContain('1 peça pronta')
    expect(dica).not.toContain('2 peças')
  })

  it('deu pane: a explicação em português (a mesma da fala do Mazy), e o erro vem do jeito que veio', () => {
    const e = execucao()
    const barra = new BarraDeStatus()
    barra.atualizar(ws, e, [carrossel], true)
    e.estado = 'erro'
    e.fim = Date.now()
    e.eventos.push({ tipo: 'fim', status: 'erro', resposta: '', erro: 'limite atingido\nlinha 2' })
    barra.atualizar(ws, undefined, [carrossel], true)
    const dica = itens[itens.length - 1]!.tooltip!.value
    barra.dispose()
    expect(dica).toContain(contas.paneEmPortugues(e, 'Claude', [carrossel]))
    expect(dica).toContain('A conta do Claude bateu o limite de uso.')
    expect(dica).toContain('limite atingido')
    expect(dica).not.toContain('linha 2')
  })

  it('pronto: a linha é a do terminal ("048 montou o carrossel"); parou diz quem parou', () => {
    const e = execucao()
    const barra = new BarraDeStatus()
    barra.atualizar(ws, e, [carrossel], true)
    e.estado = 'ok'
    e.fim = Date.now()
    barra.atualizar(ws, undefined, [carrossel], true)
    const item = itens[itens.length - 1]!
    expect(item.text).toBe(`$(mazyos-olhos-acesos) ${contas.linhaDoPedido(e, [e], [carrossel])}`)
    expect(item.text).not.toContain('pode retirar')
    barra.dispose()

    const parou = execucao({ id: 'p', numero: 45 })
    const outra = new BarraDeStatus()
    outra.atualizar(ws, parou, [carrossel], true)
    parou.estado = 'cancelado'
    parou.fim = Date.now()
    parou.parada = 'encerrado'
    outra.atualizar(ws, undefined, [carrossel], true)
    const dica = itens[itens.length - 1]!.tooltip!.value
    outra.dispose()
    expect(dica).toContain('Parou quando o editor fechou')
    expect(dica).not.toContain('Cancelado a pedido')
  })

  it('dois desfechos seguidos entram em fila: o segundo espera a vez do primeiro', () => {
    vi.useFakeTimers()
    try {
      const a = execucao({ id: 'a', numero: 48 })
      const b = execucao({ id: 'b', numero: 49 })
      const barra = new BarraDeStatus()
      barra.atualizar(ws, a, [carrossel], true)
      barra.atualizar(ws, b, [carrossel], true)
      a.estado = 'ok'
      a.fim = Date.now()
      barra.atualizar(ws, undefined, [carrossel], true)
      vi.advanceTimersByTime(500)
      b.estado = 'erro'
      b.fim = Date.now()
      barra.atualizar(ws, undefined, [carrossel], true)
      const item = itens[itens.length - 1]!
      // a 049 saiu, mas a 048 continua com a vez dela
      expect(item.text).toContain('OS 048 montou o carrossel')
      vi.advanceTimersByTime(8000)
      expect(item.text).toContain('OS 049 deu pane')
      vi.advanceTimersByTime(12_000)
      expect(item.text).toContain('Padaria')
      barra.dispose()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('o título da aba do console', () => {
  it('diz a linha curta da OS aberta (a mesma da barra de status)', () => {
    expect(contas.tituloDoConsole(undefined, [], [])).toBe('Console do Mazy')
    expect(contas.tituloDoConsole(execucao(), [], [carrossel])).toBe('OS 048 montando o carrossel')
    expect(contas.tituloDoConsole(execucao({ estado: 'ok' }), [], [carrossel])).toBe('OS 048 montou o carrossel')
    expect(contas.tituloDoConsole(execucao({ estado: 'erro' }), [], [carrossel])).toBe('OS 048 deu pane')
    expect(contas.tituloDoConsole(execucao({ estado: 'cancelado' }), [], [carrossel])).toBe('OS 048 parada')
    expect(contas.tituloDoConsole(execucao({ skill: undefined }), [], [])).toBe('OS 048 trabalhando no serviço')
  })
})

describe('o console', () => {
  function montar() {
    const lista = new Map<string, Execucao>()
    const recebidas: ParaExtensao[] = []
    const vistas: string[] = []
    const c = new ConsoleMazy(
      { fsPath: '/ext' } as never,
      m => void recebidas.push(m),
      (id: string | undefined) => contas.tituloDoConsole(id === undefined ? undefined : lista.get(id), [...lista.values()], [carrossel]),
      id => void vistas.push(id),
    )
    return { c, lista, recebidas, vistas }
  }

  it('avisa quando mostra uma OS à vista: ao abrir, ao escolher no quadro, ao voltar a aba e quando a OS sai da bancada (engenharia-1)', () => {
    const { c, lista, vistas } = montar()
    const e = execucao({ id: 'r', numero: 48 })
    lista.set('r', e)
    c.mostrar('r', true, false)
    const aba = abas[abas.length - 1]!
    expect(vistas).toEqual(['r'])
    // a OS sai da bancada com o console nela
    vistas.length = 0
    Object.assign(e, { estado: 'ok', fim: Date.now() })
    c.postar({ tipo: 'execucao', execucao: e })
    expect(vistas).toEqual(['r'])
    // com a aba atrás de outra, sair da bancada não conta; voltar a aba conta
    vistas.length = 0
    aba.visible = false
    c.postar({ tipo: 'execucao', execucao: e })
    aba.mudouVista?.()
    expect(vistas).toEqual([])
    aba.visible = true
    aba.mudouVista?.()
    expect(vistas).toEqual(['r'])
    // escolher outra no quadro de dentro do console
    vistas.length = 0
    aba.receber?.({ tipo: 'abrirConsole', id: 'q' })
    expect(vistas).toEqual(['q'])
  })

  it('a pessoa escolheu outra ficha dentro do console: a aba acompanha, sem recarregar nem repassar', () => {
    const { c, lista, recebidas } = montar()
    lista.set('a', execucao({ id: 'a', numero: 47, estado: 'ok' }))
    lista.set('b', execucao({ id: 'b', numero: 48, estado: 'erro' }))
    c.mostrar('b')
    const aba = abas[abas.length - 1]!
    aba.receber?.({ tipo: 'abrirConsole', id: 'a' })
    expect(aba.title).toBe('OS 047 montou o carrossel')
    expect(aba.htmls).toBe(1)
    expect(recebidas).toEqual([])
    // e agora abrir a 048 de fora (a barra de status) recarrega, porque o console não está nela
    c.mostrar('b', false)
    expect(aba.htmls).toBe(2)
    aba.receber?.({ tipo: 'cancelar', id: 'b' })
    expect(recebidas).toEqual([{ tipo: 'cancelar', id: 'b' }])
  })

  it('um pedido novo não recarrega a página (a interface já foi pra ele); abrir um antigo, sim', () => {
    const { c, lista } = montar()
    lista.set('a', execucao({ id: 'a', numero: 47, estado: 'ok' }))
    c.mostrar('a')
    const aba = abas[abas.length - 1]!
    expect(aba.htmls).toBe(1)
    expect(aba.title).toBe('OS 047 montou o carrossel')

    lista.set('b', execucao({ id: 'b', numero: 48 }))
    c.postar({ tipo: 'execucao', execucao: lista.get('b')! })
    c.mostrar('b', true, false)
    expect(aba.htmls).toBe(1)
    expect(aba.title).toBe('OS 048 montando o carrossel')

    // a barra de status abre uma OS específica: aí recarrega
    c.mostrar('a', false)
    expect(aba.htmls).toBe(2)
    expect(aba.title).toBe('OS 047 montou o carrossel')
  })

  it('o título acompanha o desfecho do pedido aberto', () => {
    const { c, lista } = montar()
    const e = execucao({ id: 'c', numero: 49 })
    lista.set('c', e)
    c.mostrar('c')
    const aba = abas[abas.length - 1]!
    expect(aba.title).toBe('OS 049 montando o carrossel')
    e.estado = 'ok'
    c.postar({ tipo: 'execucao', execucao: e })
    expect(aba.title).toBe('OS 049 montou o carrossel')
  })
})

const raiz = path.resolve(__dirname, '..')
const ler = (f: string) => readFileSync(path.join(raiz, f), 'utf8')
const SKILLS: Skill[] = Object.entries(METADADOS).map(([nome, m]) => ({ nome, ...m, verbo: VERBOS[nome]! }))

/** As palavras do tema de antes e as que a decisão da oficina tirou da tela. */
const NUNCA = [
  /\bpedidos?\b/i, /\bsenhas?\b/i, /\bcomanda/i, /\bcard[aá]pio/i, /\bbalc[aã]o/i, /\bprodu[cç][aã]o\b/i,
  /\bretirar\b/i, /pra levar/i, /\bcaderneta/i, /\bcomprovante/i, /\bvisor\b/i, /\bfita\b/i, /\bpratos?\b/i,
  /n[aã]o saiu/i, /\bvoltou\b/i, /\bdesligad[oa]\b/i, /\bsob medida\b/i, /\bnotinha/i, /\bpadaria\b/i,
]
const proibidas = (texto: string) => NUNCA.filter(r => r.test(texto)).map(r => `${r} em "${texto.match(r)?.[0]}"`)

describe('a casca fala a língua da oficina', () => {
  it('em todo momento da barra (texto, dica e rótulo de leitor de tela)', () => {
    vi.useFakeTimers()
    try {
      const fotos: string[] = []
      const foto = () => {
        const i = itens[itens.length - 1]! as Item & { accessibilityInformation?: { label: string } }
        fotos.push(i.text, i.tooltip?.value ?? '', i.accessibilityInformation?.label ?? '')
      }
      const casa: Workspace = { ...ws, nome: 'Oficina do Zé', foco: 'fechar o mês' }
      for (const instalado of [false, true]) {
        const b = new BarraDeStatus()
        b.atualizar({ ...casa, instalado }, undefined, SKILLS, true)
        foto()
        b.dispose()
      }
      for (const [estado, extra] of [['ok', {}], ['erro', {}], ['cancelado', { parada: 'usuario' }], ['cancelado', { parada: 'encerrado' }]] as const) {
        const e = execucao({ id: `x-${estado}-${JSON.stringify(extra)}`, skill: 'relatorio-ads' })
        const b = new BarraDeStatus()
        b.atualizar(casa, e, SKILLS, true)
        foto()
        Object.assign(e, { estado, fim: Date.now(), ...extra })
        if (estado === 'erro') e.eventos.push({ tipo: 'fim', status: 'erro', resposta: '', erro: 'limite atingido' })
        b.atualizar(casa, undefined, SKILLS, true)
        foto()
        b.dispose()
      }
      expect(fotos.flatMap(proibidas)).toEqual([])
    } finally {
      vi.useRealTimers()
    }
  })

  it('no package.json (paleta, vista, configurações, descrição) e no README da extensão', () => {
    const pacote = JSON.parse(ler('package.json')) as Record<string, unknown>
    const textos: string[] = []
    const juntar = (v: unknown) => {
      if (typeof v === 'string') textos.push(v)
      else if (Array.isArray(v)) v.forEach(juntar)
      else if (v !== null && typeof v === 'object') Object.values(v).forEach(juntar)
    }
    juntar({ d: pacote.description, n: pacote.displayName, c: pacote.contributes })
    expect(textos.flatMap(proibidas)).toEqual([])
    expect(proibidas(ler('README.md'))).toEqual([])
  })

  it('os títulos da paleta são os da oficina', () => {
    const pacote = JSON.parse(ler('package.json')) as { contributes: { commands: Array<{ command: string; title: string; category: string }>; views: { mazyos: Array<{ name: string }> } } }
    const titulo = (id: string) => pacote.contributes.commands.find(c => c.command === id)?.title
    expect(titulo('mazyos.pedir')).toBe('Abrir OS')
    expect(titulo('mazyos.abrirConsole')).toBe('Abrir o console')
    expect(titulo('mazyos.cancelar')).toBe('Parar o serviço na bancada')
    expect(pacote.contributes.commands.every(c => c.category === 'MazyOS')).toBe(true)
    expect(pacote.contributes.views.mazyos[0]?.name).toBe('Oficina')
  })
})

describe('o painel da barra lateral', () => {
  function vista() {
    const vivos = new Set<number>()
    let n = 0
    let fechar: () => void = () => undefined
    const ouvinte = () => {
      const i = n++
      vivos.add(i)
      return { dispose: () => void vivos.delete(i) }
    }
    const v = {
      visible: true,
      webview: { options: {}, html: '', cspSource: 'vscode-resource:', asWebviewUri: (u: unknown) => u, onDidReceiveMessage: ouvinte, postMessage: async () => true },
      onDidDispose: (fn: () => void) => {
        fechar = fn
        return ouvinte()
      },
    }
    return { v, vivos, fechar: () => fechar() }
  }

  it('não acumula ouvintes quando a vista é resolvida de novo (engenharia-14)', () => {
    const p = new Painel({ fsPath: '/ext' } as never, () => undefined)
    const primeira = vista()
    p.resolveWebviewView(primeira.v as never)
    expect(primeira.vivos.size).toBe(2)
    // a vista foi movida: o editor resolve outra, a velha some
    const segunda = vista()
    p.resolveWebviewView(segunda.v as never)
    expect(primeira.vivos.size).toBe(0)
    expect(p.ouvintes).toBe(2)
    // fechada: os dela saem também
    segunda.fechar()
    expect(segunda.vivos.size).toBe(0)
    expect(p.ouvintes).toBe(0)
    p.dispose()
  })
})

describe('os olhos do Mazy acendem com o estado', () => {
  it('livre e parada: a cabeça; na bancada, pane e pronto: os olhos; na chamada ele pisca', () => {
    vi.useFakeTimers()
    ajustes.reduceMotion = 'off'
    try {
      const b = new BarraDeStatus()
      const item = () => itens[itens.length - 1]!
      b.atualizar(ws, undefined, [carrossel], true)
      expect(item().text.startsWith(GLIFO.repouso)).toBe(true)
      const e = execucao({ id: 'olhos' })
      b.atualizar(ws, e, [carrossel], true)
      expect(item().text.startsWith(GLIFO.acesos)).toBe(true)
      e.estado = 'ok'
      e.fim = Date.now()
      b.atualizar(ws, undefined, [carrossel], true)
      expect(item().text.startsWith(GLIFO.acesos)).toBe(true)
      vi.advanceTimersByTime(400)
      expect(item().text.startsWith(GLIFO.piscando)).toBe(true)
      vi.advanceTimersByTime(150)
      expect(item().text.startsWith(GLIFO.acesos)).toBe(true)
      vi.advanceTimersByTime(8000)
      expect(item().text.startsWith(GLIFO.repouso)).toBe(true)
      b.dispose()
    } finally {
      delete ajustes.reduceMotion
      vi.useRealTimers()
    }
  })

  it('o movimento reduzido no "auto" (o padrão) e no "on" não pisca: o editor não diz ao host o que o sistema quer', () => {
    vi.useFakeTimers()
    try {
      for (const valor of [undefined, 'auto', 'on']) {
        if (valor === undefined) delete ajustes.reduceMotion
        else ajustes.reduceMotion = valor
        const b = new BarraDeStatus()
        const item = () => itens[itens.length - 1]!
        const e = execucao({ id: `quieto-${valor}` })
        b.atualizar(ws, e, [carrossel], true)
        e.estado = 'ok'
        e.fim = Date.now()
        b.atualizar(ws, undefined, [carrossel], true)
        const vistos = new Set<string>()
        for (let t = 0; t < 1000; t += 50) {
          vistos.add(item().text.split(' ')[0] ?? '')
          vi.advanceTimersByTime(50)
        }
        expect(vistos.has(GLIFO.piscando)).toBe(false)
        expect(vistos.has(GLIFO.acesos)).toBe(true)
        b.dispose()
      }
    } finally {
      delete ajustes.reduceMotion
      vi.useRealTimers()
    }
  })

  it('os três glifos estão na fonte que o package.json declara', () => {
    const pacote = JSON.parse(ler('package.json')) as { contributes: { icons: Record<string, { default: { fontPath: string; fontCharacter: string } }> } }
    const usados = Object.values(GLIFO).map(g => g.slice(2, -1))
    for (const nome of usados) {
      const icone = pacote.contributes.icons[nome]
      expect(icone, nome).toBeDefined()
      expect(existsSync(path.join(raiz, icone!.default.fontPath))).toBe(true)
    }
    expect(new Set(usados.map(n => pacote.contributes.icons[n]!.default.fontCharacter)).size).toBe(3)
  })
})

describe('o gaveteiro rápido', () => {
  const itensFeitos = itensDasFerramentas(SKILLS, { fsPath: '/ext' } as never, { skill: 'carrossel', numero: 48 })
  const ferramentas = itensFeitos.filter(i => i.nome !== undefined)

  it('tem as 17 ferramentas nas cinco gavetas, e no fim a OS avulsa', () => {
    expect(ferramentas).toHaveLength(17)
    expect(itensFeitos.filter(i => i.kind === -1).map(i => i.label)).toEqual([
      'Pra tocar o dia a dia', 'Conteúdo e SEO', 'Google Ads e Meta Ads', 'Prospecção de clientes', 'Dados e ferramentas novas', 'Não achou?',
    ])
    expect(itensFeitos[itensFeitos.length - 1]).toMatchObject({ label: 'Abrir uma OS avulsa', avulsa: true })
  })

  it('cada uma diz o modo (na hora, conversa, na bancada) e tem o emblema gerado nos dois temas', () => {
    expect(ferramentas.find(i => i.nome === 'carrossel')?.description).toBe('na bancada · OS 048')
    expect(ferramentas.find(i => i.nome === 'email-profissional')?.description).toBe('na hora')
    expect(ferramentas.find(i => i.nome === 'instalar')?.description).toBe('conversa · abre aqui embaixo')
    for (const nome of [...ferramentas.map(i => i.nome!), 'avulsa']) {
      for (const tema of ['claro', 'escuro']) {
        const svg = path.join(raiz, 'media', 'emblemas', `${nome}-${tema}.svg`)
        expect(existsSync(svg), svg).toBe(true)
        expect(readFileSync(svg, 'utf8')).not.toMatch(/var\(|currentColor/)
      }
    }
  })
})

describe('a pasta media', () => {
  it('não guarda desenho que nada usa', () => {
    const quemUsa = [ler('package.json'), ...readdirSync(path.join(raiz, 'src', 'ui')).map(f => ler(path.join('src', 'ui', f)))].join('\n')
    const soltos = readdirSync(path.join(raiz, 'media')).filter(f => /\.(svg|png|woff)$/.test(f) && !quemUsa.includes(f))
    expect(soltos).toEqual([])
  })
})
