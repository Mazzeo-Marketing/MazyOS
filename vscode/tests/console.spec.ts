// O console na pane e no parado: a tecla que manda o serviço de novo trava até a OS nova chegar
// (dois cliques não abrem duas OS), e a pane não pede pra escolher modelo: a tecla diz "Tentar com
// outro modelo", o nome dele fica numa linha pequena e a lista dos outros abre fechada.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { Estado, Execucao } from '../src/shared/protocolo'

vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage: () => undefined, getState: () => ({}), setState: () => undefined }))
vi.stubGlobal('window', { addEventListener: () => undefined, mazyos: { view: 'console' } })
vi.stubGlobal('document', { addEventListener: () => undefined })

type Marca = { em: number; vez: number | undefined }
let travaSolta: (marca: Marca | null, agora: number, vez: number | undefined) => boolean
let TRAVA_MS: number
let Pane: (props: Record<string, unknown>) => unknown
const CONSOLE = '../webview/componentes/Console.tsx'
const VISOR = '../webview/componentes/Visor.tsx'
beforeAll(async () => {
  ;({ travaSolta, TRAVA_MS, Pane } = (await import(/* @vite-ignore */ CONSOLE)) as never)
})

describe('a trava de mandar de novo', () => {
  it('sem clique, a tecla está solta', () => {
    expect(travaSolta(null, 1000, undefined)).toBe(true)
  })
  it('depois do clique, trava até a OS nova chegar', () => {
    const marca = { em: 1000, vez: 3 }
    expect(travaSolta(marca, 1200, 3)).toBe(false)
    expect(travaSolta(marca, 1000 + TRAVA_MS - 1, 3)).toBe(false)
    // o host anunciou a OS nova (a vez mudou): solta
    expect(travaSolta(marca, 1200, 4)).toBe(true)
  })
  it('se a OS nova não chega, solta sozinha depois do tempo', () => {
    expect(travaSolta({ em: 1000, vez: undefined }, 1000 + TRAVA_MS, undefined)).toBe(true)
  })
})

const estado = {
  workspace: { arquivos: [], nome: 'Ótica Central', instalado: true, raiz: '/x' },
  skills: [],
  config: { agente: 'claude' },
  agentes: [
    { id: 'claude', marca: 'Claude', nome: 'Claude Code', instalado: true, auth: { estado: 'conectado', metodo: 'conta' }, modelos: [] },
    {
      id: 'codex',
      marca: 'GPT',
      nome: 'Codex',
      instalado: true,
      auth: { estado: 'conectado', metodo: 'chave' },
      modelos: [
        { id: 'gpt-6-luna', rotulo: 'GPT-6 Luna' },
        { id: 'gpt-5.6-terra', rotulo: 'GPT-5.6 Terra' },
      ],
    },
  ],
  execucoes: [] as Execucao[],
} as unknown as Estado

const pane = {
  id: 'c1',
  numero: 48,
  agente: 'codex',
  pedido: 'Relatório da semana',
  inicio: 0,
  fim: 6000,
  estado: 'erro',
  eventos: [
    { tipo: 'inicio', modelo: 'gpt-5.5-codex' },
    { tipo: 'fim', status: 'erro', resposta: '', duracaoMs: 6000, erro: "The 'gpt-5.5-codex' model is not supported when using Codex with a ChatGPT account." },
  ],
} as unknown as Execucao

describe('a pane no console', () => {
  const html = (): string => renderToStaticMarkup(createElement(Pane as never, { estado: { ...estado, execucoes: [pane] }, execucao: pane }))

  it('a tecla principal não tem nome de modelo; o nome vai numa linha pequena', () => {
    const h = html()
    expect(h).toContain('Tentar com outro modelo')
    expect(h).not.toContain('Tentar com o GPT')
    expect(h).toContain('Vai com o GPT-6 Luna.')
    // a lista dos outros modelos abre fechada
    expect(h).toContain('Escolher outro')
    expect(h).toContain('aria-expanded="false"')
    expect(h).not.toContain('GPT-5.6 Terra')
  })
  it('a nota diz qual OS abre e que só ela muda; a placa usa a marca do motor', () => {
    const h = html()
    expect(h).toContain('Abre a OS 049. Só ela vai com outro modelo; as próximas continuam no motor Claude.')
    expect(h).toContain('O que o GPT respondeu, do jeito que veio')
    expect(h).not.toMatch(/envio|Codex respondeu/)
  })
})

describe('o vidro do console na pane', () => {
  it('diz qual serviço foi, sem repetir "Deu pane" (leiga-16)', async () => {
    const { VisorFaixa } = (await import(/* @vite-ignore */ VISOR)) as never as {
      VisorFaixa: (props: Record<string, unknown>) => unknown
    }
    const h = renderToStaticMarkup(
      createElement(VisorFaixa as never, { estado: { ...estado, execucoes: [pane] }, execucao: pane, agora: 10000 }),
    ).replace(/\u00a0|&nbsp;/g, ' ')
    expect(h).toContain('Relatório da semana')
    expect(h).not.toContain('Deu pane no')
    expect(h.match(/Deu pane/g)?.length ?? 0).toBeLessThanOrEqual(1)
  })
})
