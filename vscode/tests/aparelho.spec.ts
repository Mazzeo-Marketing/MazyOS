// O aparelho de LED e o sistema (tokens, cores): as decisões que não podem voltar atrás sem alguém
// perceber. O rastro só desenha o passo que aconteceu (nada de trilho apagado lendo como "falta
// quanto"); nenhum .css fora de tokens.css tem literal de cor; todo token usado existe.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage: () => undefined, getState: () => ({}), setState: () => undefined }))
vi.stubGlobal('window', { addEventListener: () => undefined, mazyos: { view: 'painel' } })

type Peca = (props: Record<string, unknown>) => unknown
let Rastro: Peca
const PECAS = '../webview/componentes/Pecas.tsx'
beforeAll(async () => {
  ;({ Rastro } = (await import(/* @vite-ignore */ PECAS)) as { Rastro: Peca })
})
const html = (peca: Peca, props: Record<string, unknown>): string => renderToStaticMarkup(createElement(peca as never, props))
const idades = (h: string): string[] => [...h.matchAll(/<i data-idade="(\d)"/g)].map((m) => m[1] ?? '')

describe('o rastro do aparelho', () => {
  it('desenha só os passos que aconteceram, a mais nova à direita', () => {
    expect(idades(html(Rastro, { passos: 3 }))).toEqual(['2', '1', '0'])
    expect(html(Rastro, { passos: 3 }).match(/<i/g)).toHaveLength(3)
  })
  it('com mais passos que células, guarda as últimas e as velhas ficam no frio (idade 4)', () => {
    const h = html(Rastro, { passos: 30, celulas: 12 })
    expect(h.match(/<i/g)).toHaveLength(12)
    expect(idades(h).slice(-5)).toEqual(['4', '3', '2', '1', '0'])
  })
})

describe('o sistema de cor', () => {
  const pasta = path.resolve(__dirname, '..', 'webview', 'estilos')
  const css = readdirSync(pasta).filter((n) => n.endsWith('.css'))
  const ler = (n: string): string => readFileSync(path.join(pasta, n), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

  // (o literal de cor fora de tokens.css é guardado por cores.spec.ts)

  it('todo token --mz-* usado com var() existe em algum lugar', () => {
    const tudo = css.map(ler).join('\n')
    const definidos = new Set([...tudo.matchAll(/(--mz-[\w-]+)\s*:/g)].map((m) => m[1]))
    // os que o TypeScript põe por style (o rastro, o gaveteiro…) entram como definidos
    const tsx = readdirSync(path.resolve(pasta, '..', 'componentes')).map((n) => readFileSync(path.resolve(pasta, '..', 'componentes', n), 'utf8')).join('\n')
    for (const m of tsx.matchAll(/'(--mz-[\w-]+)'/g)) definidos.add(m[1])
    // com ou sem reserva: var(--mz-x) e var(--mz-x, …) (a reserva escondia token que não existe)
    const faltando = [...tudo.matchAll(/var\((--mz-[\w-]+)\s*[,)]/g)].map((m) => m[1]).filter((t) => !definidos.has(t))
    expect([...new Set(faltando)]).toEqual([])
  })
})
