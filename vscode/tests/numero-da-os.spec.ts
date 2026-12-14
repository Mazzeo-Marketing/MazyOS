// O número da OS: o contador por pasta, a volta do 999 e a numeração do histórico antigo.
import { describe, expect, it } from 'vitest'

import { atribuirNumeros, CHAVE_DE_ANTES, CHAVE_NUMERO, compactarHistorico, ContadorDeOS, type Guarda } from '../src/nucleo/historico'
import type { EventoExecucao, Execucao } from '../src/shared/protocolo'
import { numeroSeguinte, textoDaOS } from '../src/shared/protocolo'

/** Um `workspaceState` de mentira: um mapa por pasta. */
function guarda(inicial: Record<string, unknown> = {}): Guarda & { dados: Record<string, unknown> } {
  const dados = { ...inicial }
  return {
    dados,
    get: <T>(chave: string) => dados[chave] as T | undefined,
    update: (chave: string, valor: unknown) => {
      dados[chave] = valor
      return Promise.resolve()
    },
  }
}

function execucao(id: string, extra: Partial<Execucao> = {}): Execucao {
  return { id, agente: 'claude', pedido: `pedido ${id}`, inicio: 0, estado: 'ok', eventos: [], ...extra }
}

describe('texto e sequência da OS', () => {
  it('três dígitos com zeros à esquerda', () => {
    expect(textoDaOS(1)).toBe('001')
    expect(textoDaOS(48)).toBe('048')
    expect(textoDaOS(999)).toBe('999')
  })

  it('vai de 001 a 999 e volta pro 001', () => {
    expect(numeroSeguinte(undefined)).toBe(1)
    expect(numeroSeguinte(1)).toBe(2)
    expect(numeroSeguinte(998)).toBe(999)
    expect(numeroSeguinte(999)).toBe(1)
    expect(numeroSeguinte(0)).toBe(1)
    expect(numeroSeguinte(Number.NaN)).toBe(1)
  })
})

describe('a chave e o campo de antes da oficina', () => {
  it('o contador mora em mazyos.os; o de antes (mazyos.senha) é lido uma vez e regravado no novo', () => {
    expect(CHAVE_NUMERO).toBe('mazyos.os')
    const g = guarda({ [CHAVE_DE_ANTES]: 47 })
    const contador = new ContadorDeOS(g)
    expect(contador.ultima).toBe(47)
    expect(contador.proxima()).toBe(48)
    expect(g.dados[CHAVE_NUMERO]).toBe(48)
  })

  it('a execução guardada com o número no campo de antes ganha o campo novo e não é renumerada', () => {
    const antiga = { ...execucao('a'), senha: 12 } as Execucao
    const { execucoes } = atribuirNumeros([antiga], 30)
    expect(execucoes[0]?.numero).toBe(12)
    expect(execucoes[0]).not.toHaveProperty('senha')
  })
})

describe('contador por pasta', () => {
  it('começa no 001 e guarda a última no workspaceState', () => {
    const g = guarda()
    const contador = new ContadorDeOS(g)
    expect(contador.ultima).toBeUndefined()
    expect(contador.proxima()).toBe(1)
    expect(contador.proxima()).toBe(2)
    expect(g.dados[CHAVE_NUMERO]).toBe(2)
  })

  it('continua de onde parou quando o editor abre de novo', () => {
    const g = guarda({ [CHAVE_NUMERO]: 47 })
    expect(new ContadorDeOS(g).proxima()).toBe(48)
    expect(new ContadorDeOS(g).proxima()).toBe(49)
  })

  it('cada pasta tem o seu contador', () => {
    const padaria = guarda({ [CHAVE_NUMERO]: 48 })
    const clinica = guarda()
    expect(new ContadorDeOS(padaria).proxima()).toBe(49)
    expect(new ContadorDeOS(clinica).proxima()).toBe(1)
  })

  it('depois do 999 volta pro 001', () => {
    const g = guarda({ [CHAVE_NUMERO]: 999 })
    expect(new ContadorDeOS(g).proxima()).toBe(1)
    expect(g.dados[CHAVE_NUMERO]).toBe(1)
  })

  it('valor estragado no armazém recomeça do 001', () => {
    expect(new ContadorDeOS(guarda({ [CHAVE_NUMERO]: 'x' })).proxima()).toBe(1)
    expect(new ContadorDeOS(guarda({ [CHAVE_NUMERO]: 5000 })).proxima()).toBe(1)
  })

  it('falha ao gravar não impede de dar a OS', () => {
    const g: Guarda = { get: () => 10 as never, update: () => Promise.reject(new Error('cheio')) }
    expect(new ContadorDeOS(g).proxima()).toBe(11)
  })
})

describe('histórico de antes da OS', () => {
  it('numera da mais antiga pra mais nova, continuando o contador', () => {
    // a lista vem como o manager guarda: a mais recente primeiro
    const { execucoes, ultima } = atribuirNumeros([execucao('c'), execucao('b'), execucao('a')], undefined)
    expect(execucoes.map(e => [e.id, e.numero])).toEqual([
      ['c', 3],
      ['b', 2],
      ['a', 1],
    ])
    expect(ultima).toBe(3)
  })

  it('não mexe em quem já tem numero e segue a maior que existe', () => {
    const { execucoes, ultima } = atribuirNumeros([execucao('novo'), execucao('velho', { numero: 47 })], undefined)
    expect(execucoes.map(e => e.numero)).toEqual([48, 47])
    expect(ultima).toBe(48)
  })

  it('com o contador guardado, continua dele', () => {
    const { execucoes, ultima } = atribuirNumeros([execucao('a')], 998)
    expect(execucoes[0]?.numero).toBe(999)
    expect(ultima).toBe(999)
  })

  it('histórico antigo sem numero, com o contador já gravado: numera pra trás, nunca acima do mais novo', () => {
    // a nova já tem a 5, dada pelo contador; as duas velhas vieram de uma versão sem numero
    const { execucoes, ultima } = atribuirNumeros([execucao('nova', { numero: 5 }), execucao('velha2'), execucao('velha1')], 5)
    expect(Object.fromEntries(execucoes.map(e => [e.id, e.numero]))).toEqual({ nova: 5, velha2: 4, velha1: 3 })
    // o contador não anda: a próxima continua sendo a 006
    expect(ultima).toBe(5)
  })

  it('pra trás a partir da menor que existe, com a volta no 999; as mais novas seguem o contador', () => {
    const { execucoes, ultima } = atribuirNumeros(
      [execucao('novissima'), execucao('nova', { numero: 2 }), execucao('meio', { numero: 1 }), execucao('velha')],
      2,
    )
    expect(execucoes.map(e => [e.id, e.numero])).toEqual([
      ['novissima', 3],
      ['nova', 2],
      ['meio', 1],
      ['velha', 999],
    ])
    expect(ultima).toBe(3)
  })

  it('a OS sobrevive à compactação do histórico', () => {
    const muitos: EventoExecucao[] = Array.from({ length: 300 }, (_, i) => ({ tipo: 'texto', texto: `t${i}` }))
    const ferramentas: EventoExecucao[] = Array.from({ length: 300 }, (_, i) => ({
      tipo: 'ferramenta',
      id: `f${i}`,
      nome: 'Read',
      resumo: `Leu ${i}`,
      estado: 'ok',
    }))
    const lista = [execucao('a', { numero: 48, eventos: muitos }), execucao('b', { numero: 47, eventos: ferramentas })]
    const compactas = compactarHistorico(lista, 20, 200)
    expect(compactas.map(e => e.numero)).toEqual([48, 47])
    expect(compactas[0]?.eventos).toHaveLength(1)
    expect(compactas[1]?.eventos.length).toBeLessThanOrEqual(200)
    // e volta do armazém (JSON) com a OS
    const relidas = JSON.parse(JSON.stringify(compactas)) as Execucao[]
    expect(relidas.map(e => e.numero)).toEqual([48, 47])
  })

  it('a compactação guarda só as mais recentes', () => {
    const lista = Array.from({ length: 25 }, (_, i) => execucao(`e${i}`, { numero: 25 - i }))
    const compactas = compactarHistorico(lista, 20, 200)
    expect(compactas).toHaveLength(20)
    expect(compactas[0]?.numero).toBe(25)
    expect(compactas[19]?.numero).toBe(6)
  })
})
