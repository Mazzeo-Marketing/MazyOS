// O painel e o aparelho (conserto final): o gaveteiro diz o que cada número conta, o aparelho diz o
// que falta com o nome do programa e chama a si mesmo de "leitor de OS", e os tempos que o
// TypeScript e o CSS dividem saem do mesmo token (o reserva do tempo() é o valor do token).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { AgenteInfo, Estado, Execucao } from '../src/shared/protocolo'

vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage: () => undefined, getState: () => ({}), setState: () => undefined }))
vi.stubGlobal('window', { addEventListener: () => undefined, mazyos: { view: 'painel' } })

type Peca = (props: Record<string, unknown>) => unknown
let resumoDoLugar: (lugar: 'ferramentas' | 'planta' | 'motores', estado: Estado) => { dado: string; rotulo: string }
let partesDoNumero: (dado: string) => { tem: string; de?: string; conta?: string }
let VisorLivre: Peca

const ALVOS = { gaveteiro: '../webview/componentes/Gaveteiro.tsx', visor: '../webview/componentes/Visor.tsx' }
beforeAll(async () => {
  ;({ resumoDoLugar, partesDoNumero } = (await import(/* @vite-ignore */ ALVOS.gaveteiro)) as never)
  ;({ VisorLivre } = (await import(/* @vite-ignore */ ALVOS.visor)) as never)
})

function agente(campos: Partial<AgenteInfo>): AgenteInfo {
  return {
    id: 'claude',
    nome: 'Claude Code',
    marca: 'Claude',
    descricao: '',
    instalado: true,
    auth: { estado: 'conectado', metodo: 'assinatura', detalhe: 'Max' },
    modelos: [],
    modelo: null,
    aceitaChave: true,
    comandoInstalar: '',
    ...campos,
  }
}

function estado(campos: Partial<Estado> = {}): Estado {
  const arquivo = (rotulo: string, preenchido: boolean) => ({ rotulo, caminho: `${rotulo}.md`, existe: true, preenchido })
  return {
    ambiente: { editor: 'vscode', versao: '0', versaoPlugin: '0', plataforma: 'mac' },
    workspace: {
      raiz: '/x',
      instalado: true,
      nome: 'Ótica Central',
      negocio: null,
      foco: null,
      tom: null,
      arquivos: [arquivo('Empresa', true), arquivo('Preferências e tom', true), arquivo('Estratégia e foco', true), arquivo('Identidade visual', false)],
      lidoEm: 0,
    } as Estado['workspace'],
    agentes: [agente({}), agente({ id: 'codex', nome: 'Codex', marca: 'GPT', auth: { estado: 'conectado', metodo: 'chave' } }), agente({ id: 'antigravity', nome: 'Antigravity', marca: 'Antigravity', instalado: false, auth: { estado: 'ausente' } as AgenteInfo['auth'] })],
    skills: Array.from({ length: 17 }, (_, i) => ({ nome: `s${i}`, rotulo: `Ferramenta ${i}` })) as unknown as Estado['skills'],
    execucoes: [],
    config: { agente: 'claude', permissoes: 'edicoes', abrirConsoleAoRodar: true },
    ...campos,
  }
}

const texto = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('o gaveteiro diz o que cada número conta', () => {
  it('"17 ferramentas", "3 de 4 folhas", "2 de 3 ligados"', () => {
    const e = estado()
    expect(resumoDoLugar('ferramentas', e).dado).toBe('17 ferramentas')
    expect(resumoDoLugar('planta', e).dado).toBe('3 de 4 folhas')
    expect(resumoDoLugar('motores', e).dado).toBe('2 de 3 ligados')
  })

  it('o número estampado separa o algarismo grande do resto', () => {
    expect(partesDoNumero('17 ferramentas')).toEqual({ tem: '17', de: undefined, conta: 'ferramentas' })
    expect(partesDoNumero('3 de 4 folhas')).toEqual({ tem: '3', de: '4', conta: 'folhas' })
    expect(partesDoNumero('– de 3 ligados')).toEqual({ tem: '–', de: '3', conta: 'ligados' })
  })

  it('a linha das Ferramentas informa: a da bancada, a da última vez ou o que tem nas gavetas', () => {
    const rodando: Execucao = { id: 'r', agente: 'claude', pedido: '', skill: 's7', inicio: 0, estado: 'rodando', eventos: [] }
    expect(resumoDoLugar('ferramentas', estado({ execucoes: [rodando] })).rotulo).toBe('Ferramenta 7 na bancada')
    expect(resumoDoLugar('ferramentas', estado({ execucoes: [{ ...rodando, estado: 'ok', fim: 1 }] })).rotulo).toBe('da última vez: Ferramenta 7')
    expect(resumoDoLugar('ferramentas', estado()).rotulo).not.toMatch(/cada uma no seu lugar/)
  })
})

describe('o aparelho em repouso', () => {
  it('na abertura ele é o leitor de OS, nunca "o aparelho"', () => {
    const h = renderToStaticMarkup(createElement(VisorLivre as never, { estado: estado(), testando: true }))
    expect(texto(h)).toContain('Ligando o leitor de OS.')
    expect(h).not.toMatch(/aparelho\./)
  })

  it('sem o programa, diz qual falta instalar (o programa, não o motor)', () => {
    const e = estado({ agentes: [agente({ instalado: false, auth: { estado: 'ausente' } as AgenteInfo['auth'] })] })
    const h = renderToStaticMarkup(createElement(VisorLivre as never, { estado: e }))
    expect(texto(h)).toContain('Falta instalar o Claude Code.')
    expect(texto(h)).not.toContain('Falta instalar o motor')
  })
})

describe('os tempos que o TypeScript e o CSS dividem', () => {
  const webview = path.resolve(__dirname, '..', 'webview')
  const tokens = readFileSync(path.join(webview, 'estilos', 'tokens.css'), 'utf8')
  const valorDo = (nome: string): number | undefined => {
    const m = new RegExp(`--mz-d-${nome}:\\s*([\\d.]+)(ms|s)\\b`).exec(tokens)
    return m ? Number(m[1]) * (m[2] === 's' ? 1000 : 1) : undefined
  }
  const fontes = (pasta: string): string[] =>
    readdirSync(pasta).flatMap((n) => {
      const c = path.join(pasta, n)
      return statSync(c).isDirectory() ? fontes(c) : /\.tsx?$/.test(n) ? [c] : []
    })

  it('todo tempo("x", reserva) lê um token --mz-d-x que existe, com o mesmo valor', () => {
    const usos = fontes(webview).flatMap((a) => [...readFileSync(a, 'utf8').matchAll(/\btempo\('([\w-]+)',\s*([\d.]+)\)/g)].map((m) => ({ a: path.basename(a), nome: m[1] ?? '', reserva: Number(m[2]) })))
    expect(usos.length).toBeGreaterThan(5)
    for (const u of usos) expect(valorDo(u.nome), `${u.a}: tempo('${u.nome}', ${u.reserva})`).toBe(u.reserva)
  })

  it('os pares que andavam soltos saíram do literal: subir o serviço, puxar a gaveta, a troca de pose', () => {
    for (const nome of ['sobe', 'gaveta', 'troca-sai', 'troca-atraso', 'leitura-sai']) expect(valorDo(nome), nome).toBeDefined()
    const css = (n: string) => readFileSync(path.join(webview, 'estilos', n), 'utf8')
    expect(css('abrir.css')).toMatch(/mz-abrir-sobe var\(--mz-d-sobe\)/)
    expect(css('gaveteiro.css')).toMatch(/mz-gaveta-fecha var\(--mz-d-gaveta\)/)
    expect(css('bancada.css')).toMatch(/mz-mazy-abaixa var\(--mz-d-troca-sai\)/)
    expect(css('bancada.css')).toMatch(/animation-delay: var\(--mz-d-troca-atraso\)/)
  })
})
