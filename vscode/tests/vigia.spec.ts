// O vigia da pasta, nas regras puras: o que fica de fora, de quem é o arquivo, o que não se repete
// e como a rajada vira um lote.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import {
  donoDoArquivo,
  eventoDaPasta,
  foraDaEntrega,
  Juntador,
  juntarAcoes,
  pastaDe,
  type AcaoNaPasta,
  type Relogio,
} from '../src/nucleo/vigia'
import type { EventoExecucao, Execucao } from '../src/shared/protocolo'
import { FOLGA_DO_FIM_MS, VigiaDaPasta } from '../src/vigia'

/** O observador de arquivos do editor, de mentira: o teste dispara a criação na mão. */
const editor = vi.hoisted(() => ({ criou: [] as ((uri: { scheme: string; fsPath: string }) => void)[], vivos: 0 }))
vi.mock('vscode', () => ({
  Uri: { file: (p: string) => ({ scheme: 'file', fsPath: p }) },
  RelativePattern: class {
    constructor(public base: unknown, public padrao: string) {}
  },
  workspace: {
    createFileSystemWatcher: () => {
      editor.vivos++
      const nada = () => ({ dispose() {} })
      return {
        onDidCreate: (fn: (uri: { scheme: string; fsPath: string }) => void) => {
          editor.criou.push(fn)
          return { dispose() {} }
        },
        onDidChange: nada,
        onDidDelete: nada,
        dispose: () => void editor.vivos--,
      }
    },
  },
}))

describe('o que fica de fora', () => {
  it('as imagens que um script gera entram', () => {
    expect(foraDaEntrega('saidas/carrossel/slide-1.png')).toBe(false)
    expect(foraDaEntrega('saidas\\carrossel\\slide-6.png')).toBe(false)
    expect(foraDaEntrega('legenda.md')).toBe(false)
  })

  it('.git, node_modules e pastas ocultas, em qualquer nível, ficam de fora', () => {
    expect(foraDaEntrega('.git/index')).toBe(true)
    expect(foraDaEntrega('saidas/render/node_modules/sharp/lib/index.js')).toBe(true)
    expect(foraDaEntrega('.claude/settings.local.json')).toBe(true)
    expect(foraDaEntrega('saidas/.cache/x.png')).toBe(true)
    expect(foraDaEntrega('.DS_Store')).toBe(true)
    expect(foraDaEntrega('saidas/__pycache__/render.cpython-312.pyc')).toBe(true)
  })

  it('arquivos temporários ficam de fora', () => {
    for (const nome of ['saidas/rascunho.tmp', 'a.md~', 'saidas/~$planilha.xlsx', 'b.swp', 'video.crdownload', 'x.png.tmp.123', 'saidas/4913', 'yarn.lock']) {
      expect(foraDaEntrega(nome), nome).toBe(true)
    }
  })

  it('caminho que sai da raiz fica de fora', () => {
    expect(foraDaEntrega('../outra-empresa/a.md')).toBe(true)
    expect(foraDaEntrega('')).toBe(true)
  })
})

function viva(id: string, inicio: number, eventos: EventoExecucao[] = []): Pick<Execucao, 'id' | 'inicio' | 'eventos'> {
  return { id, inicio, eventos }
}

describe('de quem é o arquivo (mais de uma execução rodando)', () => {
  it('vai pra que já escreveu naquela pasta', () => {
    const carrossel = viva('c', 1, [{ tipo: 'arquivo', caminho: 'saidas/carrossel/roteiro.md', acao: 'criado' }])
    const email = viva('e', 2, [{ tipo: 'arquivo', caminho: 'saidas/email.md', acao: 'criado' }])
    expect(donoDoArquivo('saidas/carrossel/slide-1.png', [carrossel, email])).toBe('c')
    expect(donoDoArquivo('saidas/outro.md', [carrossel, email])).toBe('e')
  })

  it('sem pista, vai pra que começou por último', () => {
    expect(donoDoArquivo('saidas/novo/a.png', [viva('a', 1), viva('b', 3), viva('c', 2)])).toBe('b')
  })

  it('duas que começaram no mesmo milissegundo: a que entrou depois na lista', () => {
    expect(donoDoArquivo('saidas/novo/a.png', [viva('a', 5), viva('b', 5)])).toBe('b')
  })

  it('se mais de uma escreveu na pasta, a que começou por último entre elas', () => {
    const ev: EventoExecucao[] = [{ tipo: 'arquivo', caminho: 'saidas/x.md', acao: 'editado' }]
    expect(donoDoArquivo('saidas/y.png', [viva('a', 1, ev), viva('b', 2, ev), viva('c', 3)])).toBe('b')
  })

  it('pasta de um arquivo apagado não é pista', () => {
    const a = viva('a', 1, [{ tipo: 'arquivo', caminho: 'saidas/z/t.png', acao: 'apagado' }])
    expect(donoDoArquivo('saidas/z/u.png', [a, viva('b', 2)])).toBe('b')
  })

  it('sem execução rodando, de ninguém', () => {
    expect(donoDoArquivo('a.png', [])).toBeUndefined()
  })

  it('a pasta de um caminho', () => {
    expect(pastaDe('saidas/a/b.png')).toBe('saidas/a')
    expect(pastaDe('b.png')).toBe('')
  })
})

describe('o que vira evento', () => {
  it('o que a ferramenta já relatou não se repete', () => {
    const eventos: EventoExecucao[] = [{ tipo: 'arquivo', caminho: 'saidas/roteiro.md', acao: 'criado' }]
    expect(eventoDaPasta(eventos, 'saidas/roteiro.md', 'editado')).toBeUndefined()
    expect(eventoDaPasta(eventos, 'saidas/slide-1.png', 'criado')).toEqual({
      tipo: 'arquivo',
      caminho: 'saidas/slide-1.png',
      acao: 'criado',
      origem: 'pasta',
    })
  })

  it('apagado só entra se estava no que foi entregue', () => {
    const eventos: EventoExecucao[] = [{ tipo: 'arquivo', caminho: 'saidas/a.png', acao: 'criado', origem: 'pasta' }]
    expect(eventoDaPasta(eventos, 'saidas/a.png', 'apagado')).toMatchObject({ acao: 'apagado', origem: 'pasta' })
    expect(eventoDaPasta(eventos, 'saidas/nunca-visto.png', 'apagado')).toBeUndefined()
  })

  it('apagado e depois criado de novo volta a entrar', () => {
    const eventos: EventoExecucao[] = [
      { tipo: 'arquivo', caminho: 'a.png', acao: 'criado' },
      { tipo: 'arquivo', caminho: 'a.png', acao: 'apagado' },
    ]
    expect(eventoDaPasta(eventos, 'a.png', 'criado')).toMatchObject({ acao: 'criado' })
  })
})

describe('a rajada', () => {
  it('duas mudanças no mesmo arquivo viram uma', () => {
    expect(juntarAcoes(undefined, 'criado')).toBe('criado')
    expect(juntarAcoes('criado', 'editado')).toBe('criado')
    expect(juntarAcoes('criado', 'apagado')).toBeUndefined()
    expect(juntarAcoes('apagado', 'criado')).toBe('editado')
    expect(juntarAcoes('editado', 'apagado')).toBe('apagado')
  })

  /** Um relógio de mentira: o teste anda o tempo na mão. */
  function relogioDeMentira(): Relogio & { andar(ms: number): void; pendentes(): number } {
    let agora = 0
    let seq = 0
    const fila = new Map<number, { quando: number; fn: () => void }>()
    return {
      agendar: (fn, ms) => {
        const id = ++seq
        fila.set(id, { quando: agora + ms, fn })
        return id
      },
      cancelar: marca => void fila.delete(marca as number),
      andar(ms) {
        const ate = agora + ms
        for (;;) {
          const proximo = [...fila.entries()].filter(([, t]) => t.quando <= ate).sort((a, b) => a[1].quando - b[1].quando)[0]
          if (proximo === undefined) break
          fila.delete(proximo[0])
          agora = proximo[1].quando
          proximo[1].fn()
        }
        agora = ate
      },
      pendentes: () => fila.size,
    }
  }

  it('seis imagens gravadas de uma vez saem num lote só, quando a pasta fica quieta', () => {
    const relogio = relogioDeMentira()
    const lotes: Map<string, AcaoNaPasta>[] = []
    const j = new Juntador(lote => lotes.push(new Map(lote)), 600, 2000, relogio)
    for (let i = 1; i <= 6; i++) {
      j.anotar(`saidas/slide-${i}.png`, 'criado')
      j.anotar(`saidas/slide-${i}.png`, 'editado')
      relogio.andar(50)
    }
    expect(lotes).toHaveLength(0)
    relogio.andar(600)
    expect(lotes).toHaveLength(1)
    expect([...lotes[0]!.entries()]).toEqual(Array.from({ length: 6 }, (_, i) => [`saidas/slide-${i + 1}.png`, 'criado']))
    expect(relogio.pendentes()).toBe(0)
  })

  it('mudança sem parar solta no teto, sem esperar a pasta ficar quieta', () => {
    const relogio = relogioDeMentira()
    const lotes: number[] = []
    const j = new Juntador(lote => lotes.push(lote.size), 600, 2000, relogio)
    for (let i = 0; i < 30; i++) {
      j.anotar(`log-${i}.txt`, 'criado')
      relogio.andar(100)
    }
    expect(lotes.length).toBeGreaterThanOrEqual(1)
    expect(lotes[0]).toBe(20)
  })

  it('soltar entrega na hora; descartar esquece; o temporário que nasceu e morreu não sai', () => {
    const relogio = relogioDeMentira()
    const lotes: Map<string, AcaoNaPasta>[] = []
    const j = new Juntador(lote => lotes.push(new Map(lote)), 600, 2000, relogio)
    j.anotar('a.png', 'criado')
    j.anotar('rascunho.txt', 'criado')
    j.anotar('rascunho.txt', 'apagado')
    j.soltar()
    expect(lotes).toEqual([new Map([['a.png', 'criado']])])
    expect(relogio.pendentes()).toBe(0)
    j.anotar('b.png', 'criado')
    j.descartar()
    relogio.andar(5000)
    expect(lotes).toHaveLength(1)
    j.soltar()
    expect(lotes).toHaveLength(1)
  })
})

describe('o vigia ligado ao editor', () => {
  it('o arquivo que o editor avisa logo depois do fim ainda sai, na folga (engenharia-11)', () => {
    vi.useFakeTimers()
    const raiz = mkdtempSync(path.join(os.tmpdir(), 'mazyos-vigia-'))
    try {
      mkdirSync(path.join(raiz, 'saidas'), { recursive: true })
      writeFileSync(path.join(raiz, 'saidas', 'slide-6.png'), 'x')
      const lotes: Map<string, AcaoNaPasta>[] = []
      const v = new VigiaDaPasta(lote => void lotes.push(new Map(lote)))
      v.ligar(raiz)
      v.desligar() // a última OS saiu da bancada
      expect(editor.vivos).toBe(1)
      // o aviso do editor chega depois do fim
      editor.criou.at(-1)?.({ scheme: 'file', fsPath: path.join(raiz, 'saidas', 'slide-6.png') })
      vi.advanceTimersByTime(FOLGA_DO_FIM_MS)
      expect(lotes).toEqual([new Map([['saidas/slide-6.png', 'criado']])])
      expect(editor.vivos).toBe(0)

      // uma OS nova na folga mantém o mesmo observador; o dispose desliga na hora
      v.ligar(raiz)
      v.desligar()
      v.ligar(raiz)
      vi.advanceTimersByTime(FOLGA_DO_FIM_MS * 2)
      expect(editor.vivos).toBe(1)
      v.dispose()
      expect(editor.vivos).toBe(0)
    } finally {
      vi.useRealTimers()
      rmSync(raiz, { recursive: true, force: true })
    }
  })
})
