// A leitura da máquina diz o canal no tempo certo: enquanto o passo corre, gerúndio (LENDO, FALANDO,
// SALVANDO, RODANDO, ABRINDO); quando termina, passado (LEU, FALOU, SALVOU, RODOU, ABRIU). PANE e
// PAROU não mudam. E a fala que o motor está dizendo agora mostra a ponta, não o começo.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { Estado, Execucao } from '../src/shared/protocolo'

vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage: () => undefined, getState: () => ({}), setState: () => undefined }))
vi.stubGlobal('window', { addEventListener: () => undefined, mazyos: { view: 'console' } })

type Passo = { tipo: string; de?: string; interrompido?: boolean }
let canalDo: (p: Passo, correndo?: boolean) => string
let pontaDaFala: (t: string, maximo?: number) => string
let Leitura: (props: Record<string, unknown>) => unknown
const LEITURA = '../webview/componentes/Leitura.tsx'
beforeAll(async () => {
  ;({ canalDo, pontaDaFala, Leitura } = (await import(/* @vite-ignore */ LEITURA)) as never)
})

describe('o canal da leitura', () => {
  it('enquanto a ferramenta roda, o canal é gerúndio', () => {
    expect(canalDo({ tipo: 'agora', de: 'escreveu' })).toBe('salvando')
    expect(canalDo({ tipo: 'agora', de: 'leu' })).toBe('lendo')
    expect(canalDo({ tipo: 'agora', de: 'rodou' })).toBe('rodando')
    expect(canalDo({ tipo: 'agora' })).toBe('rodando')
  })
  it('quando termina, vira o passado', () => {
    expect(canalDo({ tipo: 'escreveu', de: 'escreveu' })).toBe('salvou')
    expect(canalDo({ tipo: 'leu', de: 'leu' })).toBe('leu')
    expect(canalDo({ tipo: 'rodou', de: 'rodou' })).toBe('rodou')
    expect(canalDo({ tipo: 'fala' })).toBe('falou')
    expect(canalDo({ tipo: 'inicio' })).toBe('abriu')
  })
  it('a ferramenta cortada no meio fica no gerúndio (não diz que salvou o que não salvou)', () => {
    expect(canalDo({ tipo: 'escreveu', de: 'escreveu', interrompido: true })).toBe('salvando')
    expect(canalDo({ tipo: 'rodou', de: 'rodou', interrompido: true })).toBe('rodando')
  })
  it('a fala e a abertura correm só quando são a mais nova de uma OS na bancada', () => {
    expect(canalDo({ tipo: 'fala' }, true)).toBe('falando')
    expect(canalDo({ tipo: 'inicio' }, true)).toBe('abrindo')
    // o aviso é instantâneo; pane e parou nunca correm
    expect(canalDo({ tipo: 'aviso' }, true)).toBe('falou')
    expect(canalDo({ tipo: 'erro' }, true)).toBe('pane')
    expect(canalDo({ tipo: 'parou' }, true)).toBe('parou')
  })
})

describe('a ponta da fala', () => {
  it('fala curta fica inteira', () => {
    expect(pontaDaFala('Tenho o tom da casa.')).toBe('Tenho o tom da casa.')
  })
  it('fala longa mostra o fim, com reticência na frente e sem palavra cortada', () => {
    const longa = Array.from({ length: 80 }, (_, i) => `palavra${i}`).join(' ')
    const ponta = pontaDaFala(longa, 120)
    expect(ponta.startsWith('…palavra')).toBe(true)
    expect(ponta.endsWith('palavra79')).toBe(true)
    expect(ponta.length).toBeLessThanOrEqual(121)
  })
})

const estado = {
  workspace: { arquivos: [], nome: 'Ótica Central' },
  skills: [],
  agentes: [{ id: 'claude', marca: 'Claude', nome: 'Claude Code', modelos: [] }],
  execucoes: [],
} as unknown as Estado

function os(eventos: Execucao['eventos'], estadoDaOS: Execucao['estado'] = 'rodando'): Execucao {
  return { id: 'a1', numero: 48, agente: 'claude', pedido: 'Um carrossel', inicio: 0, estado: estadoDaOS, eventos } as unknown as Execucao
}
const canais = (h: string): string[] => [...h.matchAll(/<span class="mz-leitura__canal"><span>([a-zà-ú]+)<\/span>/g)].map((m) => m[1] ?? '')

describe('a leitura na tela', () => {
  it('o arquivo sendo escrito diz SALVANDO; o que já saiu diz SALVOU', () => {
    const rodando = renderToStaticMarkup(
      createElement(Leitura as never, {
        execucao: os([
          { tipo: 'inicio' },
          { tipo: 'ferramenta', id: 't1', nome: 'Write', resumo: 'Escrevendo saidas/slides.html', estado: 'rodando' },
        ] as Execucao['eventos']),
        estado,
      }),
    )
    expect(canais(rodando)).toEqual(['salvando', 'abriu'])
    expect(rodando).not.toContain('Escrevendo')

    const feito = renderToStaticMarkup(
      createElement(Leitura as never, {
        execucao: os([
          { tipo: 'inicio' },
          { tipo: 'ferramenta', id: 't1', nome: 'Write', resumo: 'Escreveu saidas/slides.html', estado: 'ok' },
          { tipo: 'ferramenta', id: 't2', nome: 'Bash', resumo: 'Renderizando os slides', estado: 'rodando' },
        ] as Execucao['eventos']),
        estado,
      }),
    )
    expect(canais(feito)).toEqual(['rodando', 'salvou', 'abriu'])
  })
  it('a fala que o motor está dizendo é FALANDO e esfria pra FALOU quando ele passa pro passo seguinte', () => {
    const falando = renderToStaticMarkup(
      createElement(Leitura as never, { execucao: os([{ tipo: 'inicio' }, { tipo: 'texto', texto: 'Vou ler a planta.' }] as Execucao['eventos']), estado }),
    )
    expect(canais(falando)).toEqual(['falando', 'abriu'])
    const depois = renderToStaticMarkup(
      createElement(Leitura as never, {
        execucao: os([{ tipo: 'inicio' }, { tipo: 'texto', texto: 'Vou ler a planta.' }, { tipo: 'ferramenta', id: 't1', nome: 'Read', resumo: 'Leu _memoria/empresa.md', estado: 'ok' }] as Execucao['eventos']),
        estado,
      }),
    )
    expect(canais(depois)).toEqual(['leu', 'falou', 'abriu'])
  })
  it('parado com o arquivo pela metade: SALVANDO, e o verbo sai da frase', () => {
    const h = renderToStaticMarkup(
      createElement(Leitura as never, {
        execucao: os(
          [
            { tipo: 'inicio' },
            { tipo: 'ferramenta', id: 't1', nome: 'Write', resumo: 'Escrevendo saidas/slides.html', estado: 'rodando' },
            { tipo: 'fim', status: 'cancelado' },
          ] as Execucao['eventos'],
          'cancelado',
        ),
        estado,
      }),
    )
    expect(canais(h)).toEqual(['parou', 'salvando', 'abriu'])
    expect(h).not.toContain('Escrevendo')
  })
  it('fora da bancada nada corre: pronto, a abertura é ABRIU', () => {
    const pronto = renderToStaticMarkup(createElement(Leitura as never, { execucao: os([{ tipo: 'inicio' }, { tipo: 'texto', texto: 'Feito.' }], 'ok'), estado }))
    expect(canais(pronto)[0]).not.toMatch(/ndo$/)
  })
})
