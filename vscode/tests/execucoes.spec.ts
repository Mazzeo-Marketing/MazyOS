// O ExecucaoManager com o editor e o processo de mentira: o vigia da pasta (liga, desliga, relata
// o que um comando gerou, não relata o que o MazyOS grava), quem mandou parar, a continuação e a
// cobrança gravadas na execução.
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEPOIS_DO_FIM_MS, ExecucaoManager, type Preparo } from '../src/execucoes'
import type { AcaoNaPasta } from '../src/nucleo/vigia'
import type { EventoExecucao, Execucao, ParaWebview } from '../src/shared/protocolo'

vi.mock('vscode', () => {
  class Disposable {
    constructor(private readonly fn: () => void) {}
    dispose() {
      this.fn()
    }
  }
  return {
    Disposable,
    Uri: { file: (p: string) => ({ fsPath: p, scheme: 'file' }) },
    workspace: { openTextDocument: async () => ({}) },
    window: { showTextDocument: async () => undefined },
  }
})

/** O programa de mentira: o teste manda os eventos na mão e termina quando quiser. */
type Programa = { evento(e: EventoExecucao): void; terminar(): void; sinal: AbortSignal }
const programas = vi.hoisted(() => [] as Programa[])

vi.mock('../src/agentes/processo', () => ({
  executarAgente: (_spec: unknown, _parser: unknown, opcoes: { sinal: AbortSignal; onEvento: (e: EventoExecucao) => void }) =>
    new Promise<void>(resolve => {
      const p: Programa = {
        evento: e => opcoes.onEvento(e),
        terminar: resolve,
        sinal: opcoes.sinal,
      }
      opcoes.sinal.addEventListener('abort', () => {
        opcoes.onEvento({ tipo: 'fim', status: 'cancelado', resposta: '' })
        resolve()
      })
      programas.push(p)
    }),
}))

/** Um vigia de mentira: conta quantas vezes ligou e deixa o teste soltar um lote. */
function vigiaDeMentira() {
  const v = {
    ligados: 0,
    vezesLigou: 0,
    pendente: new Map<string, AcaoNaPasta>(),
    aoSoltar: undefined as undefined | ((lote: ReadonlyMap<string, AcaoNaPasta>) => void),
    ligar() {
      v.ligados++
      v.vezesLigou++
    },
    desligar() {
      v.ligados--
    },
    soltar() {
      if (v.pendente.size === 0) return
      const lote = v.pendente
      v.pendente = new Map()
      v.aoSoltar?.(lote)
    },
    dispose() {
      v.ligados = 0
    },
    /** Um comando mexeu na pasta (fica pendente até soltar). */
    mudou(caminho: string, acao: AcaoNaPasta = 'criado') {
      v.pendente.set(caminho, acao)
    },
  }
  return v
}

function armazem(inicial: Record<string, unknown> = {}) {
  const dados: Record<string, unknown> = { ...inicial }
  return {
    dados,
    keys: () => Object.keys(dados),
    get: <T>(chave: string, padrao?: T) => (chave in dados ? (dados[chave] as T) : padrao),
    update: async (chave: string, valor: unknown) => {
      dados[chave] = valor
    },
  }
}

const preparo: Preparo = { spec: { comando: 'x', args: [] } as never, parser: (() => []) as never, cwd: '/negocio', env: {} }
const esperar = () => new Promise(r => setTimeout(r, 0))

function montar(inicial: Record<string, unknown> = {}) {
  const vigia = vigiaDeMentira()
  const manager = new ExecucaoManager(armazem(inicial) as never, aoSoltar => {
    vigia.aoSoltar = aoSoltar
    return vigia
  })
  const mensagens: ParaWebview[] = []
  manager.ouvir(m => mensagens.push(m))
  return { vigia, manager, mensagens }
}

async function comecar(manager: InstanceType<typeof ExecucaoManager>, extra: Partial<Parameters<InstanceType<typeof ExecucaoManager>['iniciar']>[0]> = {}) {
  const execucao = manager.iniciar({ agente: 'claude', pedido: 'um carrossel', pasta: '/negocio', ...extra }, async () => preparo)
  await esperar()
  const programa = programas[programas.length - 1]!
  return { execucao, programa }
}

afterEach(() => {
  programas.length = 0
})

const arquivosDa = (e: Execucao) => e.eventos.filter(ev => ev.tipo === 'arquivo')

describe('o vigia da pasta durante a execução', () => {
  it('liga quando a execução começa e desliga quando ela termina', async () => {
    const { vigia, manager } = montar()
    const { programa } = await comecar(manager)
    expect(vigia.ligados).toBe(1)
    programa.evento({ tipo: 'fim', status: 'ok', resposta: 'pronto' })
    programa.terminar()
    await esperar()
    expect(vigia.ligados).toBe(0)
  })

  it('não vaza: erro no preparo e cancelamento também desligam', async () => {
    const { vigia, manager } = montar()
    manager.iniciar({ agente: 'claude', pedido: 'p', pasta: '/negocio' }, async () => {
      throw new Error('sem programa')
    })
    await esperar()
    expect(vigia.ligados).toBe(0)
    const { execucao } = await comecar(manager)
    manager.cancelar(execucao.id)
    await esperar()
    expect(vigia.ligados).toBe(0)
    expect(vigia.vezesLigou).toBe(2)
  })

  it('as imagens que o `node render.js` gerou entram no que foi entregue, antes do fim', async () => {
    const { vigia, manager, mensagens } = montar()
    const { execucao, programa } = await comecar(manager)
    // O agente escreve o roteiro pela ferramenta e gera os seis PNG por Bash.
    programa.evento({ tipo: 'arquivo', caminho: 'saidas/carrossel/roteiro.md', acao: 'criado' })
    programa.evento({ tipo: 'ferramenta', id: 't1', nome: 'Bash', resumo: 'node render.js', estado: 'ok' })
    for (let i = 1; i <= 6; i++) vigia.mudou(`saidas/carrossel/slide-${i}.png`)
    vigia.mudou('saidas/carrossel/roteiro.md', 'editado') // já relatado pela ferramenta
    // O fim chega com a rajada ainda juntando: ela é solta antes.
    programa.evento({ tipo: 'fim', status: 'ok', resposta: 'Carrossel pronto: seis slides.' })
    programa.terminar()
    await esperar()
    const arquivos = arquivosDa(execucao)
    expect(arquivos).toHaveLength(7)
    expect(arquivos.filter(a => a.tipo === 'arquivo' && a.origem === 'pasta').map(a => a.tipo === 'arquivo' && a.caminho)).toEqual(
      Array.from({ length: 6 }, (_, i) => `saidas/carrossel/slide-${i + 1}.png`),
    )
    // E a interface recebeu cada um como evento, antes do fim.
    const tipos = mensagens.filter(m => m.tipo === 'evento' && m.id === execucao.id).map(m => (m.tipo === 'evento' ? m.evento.tipo : ''))
    expect(tipos.lastIndexOf('arquivo')).toBeLessThan(tipos.indexOf('fim'))
  })

  it('com duas rodando, o arquivo vai pra que já escreveu na pasta; sem pista, pra mais nova', async () => {
    const { vigia, manager } = montar()
    const a = await comecar(manager, { pedido: 'carrossel' })
    const b = await comecar(manager, { pedido: 'e-mail' })
    a.programa.evento({ tipo: 'arquivo', caminho: 'saidas/carrossel/roteiro.md', acao: 'criado' })
    vigia.mudou('saidas/carrossel/slide-1.png')
    vigia.mudou('saidas/email/rascunho.md')
    vigia.soltar()
    expect(arquivosDa(a.execucao).map(e => e.tipo === 'arquivo' && e.caminho)).toEqual(['saidas/carrossel/roteiro.md', 'saidas/carrossel/slide-1.png'])
    expect(arquivosDa(b.execucao).map(e => e.tipo === 'arquivo' && e.caminho)).toEqual(['saidas/email/rascunho.md'])
    expect(vigia.ligados).toBe(2)
  })

  it('o que o próprio MazyOS grava (salvar a resposta) não vira entrega de quem está rodando', async () => {
    const { vigia, manager } = montar()
    const { execucao } = await comecar(manager)
    manager.anotarProprio('saidas/2026-11-12-pedido.md')
    vigia.mudou('saidas/2026-11-12-pedido.md')
    vigia.mudou('.git/index')
    vigia.mudou('node_modules/x/index.js')
    vigia.soltar()
    expect(arquivosDa(execucao)).toEqual([])
  })

  it('passada a janela do fim, o que muda na pasta não entra em ninguém', async () => {
    const { vigia, manager } = montar()
    const { execucao, programa } = await comecar(manager)
    programa.evento({ tipo: 'fim', status: 'ok', resposta: 'ok' })
    programa.terminar()
    await esperar()
    const agora = Date.now()
    const relogio = vi.spyOn(Date, 'now').mockReturnValue(agora + DEPOIS_DO_FIM_MS + 1)
    try {
      vigia.mudou('saidas/depois.png')
      vigia.soltar()
      expect(arquivosDa(execucao)).toEqual([])
    } finally {
      relogio.mockRestore()
    }
  })

  it('o arquivo que o editor avisa logo depois do fim entra na OS que acabou de sair, não na que está rodando (engenharia-11)', async () => {
    const { vigia, manager, mensagens } = montar()
    const outra = await comecar(manager, { pedido: 'e-mail' })
    const a = await comecar(manager, { pedido: 'carrossel' })
    a.programa.evento({ tipo: 'arquivo', caminho: 'saidas/carrossel/slides.html', acao: 'criado' })
    a.programa.evento({ tipo: 'fim', status: 'ok', resposta: 'Carrossel pronto.' })
    a.programa.terminar()
    await esperar()
    // o PNG do script chega atrasado, com a outra OS ainda na bancada
    vigia.mudou('saidas/carrossel/slide-6.png')
    vigia.soltar()
    expect(arquivosDa(a.execucao).map(e => e.tipo === 'arquivo' && e.caminho)).toEqual(['saidas/carrossel/slides.html', 'saidas/carrossel/slide-6.png'])
    expect(arquivosDa(outra.execucao)).toEqual([])
    expect(a.execucao.estado).toBe('ok')
    // a interface recebe o arquivo como evento da OS que saiu
    expect(mensagens.some(m => m.tipo === 'evento' && m.id === a.execucao.id && m.evento.tipo === 'arquivo' && m.evento.caminho.endsWith('slide-6.png'))).toBe(true)
  })

  it('sem nenhuma rodando, o arquivo atrasado entra na última que saiu', async () => {
    const { vigia, manager } = montar()
    const { execucao, programa } = await comecar(manager)
    programa.evento({ tipo: 'fim', status: 'ok', resposta: 'ok' })
    programa.terminar()
    await esperar()
    vigia.mudou('saidas/relatorio/grafico.png')
    vigia.soltar()
    expect(arquivosDa(execucao).map(e => e.tipo === 'arquivo' && e.caminho)).toEqual(['saidas/relatorio/grafico.png'])
  })

  it('não inunda: passa do limite, um aviso só', async () => {
    const { vigia, manager } = montar()
    const { execucao } = await comecar(manager)
    for (let i = 0; i < 130; i++) vigia.mudou(`saidas/muitos/${i}.txt`)
    vigia.soltar()
    expect(arquivosDa(execucao)).toHaveLength(100)
    expect(execucao.eventos.filter(e => e.tipo === 'aviso')).toHaveLength(1)
  })

  it('sem pasta (execução sem raiz), o vigia nem liga', async () => {
    const { vigia, manager } = montar()
    manager.iniciar({ agente: 'claude', pedido: 'p' }, async () => preparo)
    await esperar()
    expect(vigia.vezesLigou).toBe(0)
  })
})

describe('quem mandou parar', () => {
  it("a pessoa cancelou: parada 'usuario'", async () => {
    const { manager } = montar()
    const { execucao } = await comecar(manager)
    manager.cancelar(execucao.id)
    await esperar()
    expect(execucao.estado).toBe('cancelado')
    expect(execucao.parada).toBe('usuario')
  })

  it("o editor fechou: parada 'encerrado'", async () => {
    const { manager } = montar()
    const { execucao } = await comecar(manager)
    manager.cancelarTodas()
    await esperar()
    expect(execucao.parada).toBe('encerrado')
  })

  it('o próprio programa cancelou: sem parada (ninguém é acusado)', async () => {
    const { manager } = montar()
    const { execucao, programa } = await comecar(manager)
    programa.evento({ tipo: 'fim', status: 'cancelado', resposta: '' })
    programa.terminar()
    await esperar()
    expect(execucao.estado).toBe('cancelado')
    expect(execucao.parada).toBeUndefined()
  })

  it("o que estava rodando quando o editor fechou volta como cancelado, 'encerrado'", () => {
    const rodando: Execucao = { id: 'r', numero: 3, agente: 'claude', pedido: 'p', inicio: 1, estado: 'rodando', eventos: [] }
    const { manager } = montar({ 'mazyos.execucoes': [rodando], 'mazyos.os': 3 })
    expect(manager.buscar('r')).toMatchObject({ estado: 'cancelado', parada: 'encerrado' })
  })
})

describe('o que a execução grava ao começar', () => {
  it('a continuação aponta pra anterior e ganha número novo', async () => {
    const { manager } = montar()
    const anterior = await comecar(manager)
    anterior.programa.evento({ tipo: 'fim', status: 'ok', resposta: 'ok' })
    anterior.programa.terminar()
    await esperar()
    const { execucao } = await comecar(manager, { pedido: 'troca a capa pra azul', continuaDe: anterior.execucao.id })
    expect(execucao.continuaDe).toBe(anterior.execucao.id)
    expect(execucao.numero).toBe((anterior.execucao.numero ?? 0) + 1)
  })

  it('a cobrança vai junto (e pedido comum não tem continuaDe)', async () => {
    const { manager } = montar()
    const plano = await comecar(manager, { cobranca: 'assinatura' })
    const chave = await comecar(manager, { cobranca: 'chave' })
    const sem = await comecar(manager)
    expect(plano.execucao.cobranca).toBe('assinatura')
    expect(chave.execucao.cobranca).toBe('chave')
    expect('cobranca' in sem.execucao).toBe(false)
    expect('continuaDe' in sem.execucao).toBe(false)
  })
})
