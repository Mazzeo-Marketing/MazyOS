// As peças da bancada do console (conserto final): a prateleira mostra só o que existe (nada de
// nicho "livre"; até quatro nichos, o quarto vira "+N na pasta"; sem peça, uma linha), o ajuste
// travado tem a tecla "Mandar o ajuste" e uma explicação só, e a plaqueta conta o aviso como fala
// (a leitura grava o aviso como FALOU) e diz "nenhuma nova" quando escreveu sem peça nova.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { AgenteInfo, Estado, Execucao } from '../src/shared/protocolo'

vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage: () => undefined, getState: () => ({}), setState: () => undefined }))
vi.stubGlobal('window', { addEventListener: () => undefined, mazyos: { view: 'console' } })

type Peca = (props: Record<string, unknown>) => unknown
type Conta = { total: number; leituras: number; escritas: number; comandos: number; falas: number; avisos: number; erros: number; interrompidos: number }
let nichosDaPrateleira: <T>(pecas: readonly T[], cabem: number) => { aVista: T[]; mais: number }
let contaDaPrateleira: (e: Pick<Execucao, 'estado'> | undefined, pecas: number) => string
let parcelasDaPlaqueta: (c: Conta) => [number, string, string][]
let pecasDaPlaqueta: (pecas: number, escritas: number) => string | number
let Prateleira: Peca
let Ajuste: Peca
let Plaqueta: Peca

const ALVOS = { prateleira: '../webview/componentes/Prateleira.tsx', ajuste: '../webview/componentes/Ajuste.tsx', plaqueta: '../webview/componentes/Plaqueta.tsx' }
beforeAll(async () => {
  ;({ nichosDaPrateleira, contaDaPrateleira, Prateleira } = (await import(/* @vite-ignore */ ALVOS.prateleira)) as never)
  ;({ Ajuste } = (await import(/* @vite-ignore */ ALVOS.ajuste)) as never)
  ;({ parcelasDaPlaqueta, pecasDaPlaqueta, Plaqueta } = (await import(/* @vite-ignore */ ALVOS.plaqueta)) as never)
})

const agente: AgenteInfo = {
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
}

function estado(execucoes: Execucao[]): Estado {
  return {
    ambiente: { editor: 'vscode', versao: '0', versaoPlugin: '0', plataforma: 'mac' },
    workspace: { raiz: '/x', instalado: true, nome: 'Ótica Central', negocio: null, foco: null, tom: null, arquivos: [], lidoEm: 0 },
    agentes: [agente],
    skills: [],
    execucoes,
    config: { agente: 'claude', permissoes: 'edicoes', abrirConsoleAoRodar: true },
  }
}

function execucao(campos: Partial<Execucao>): Execucao {
  return {
    id: 'a1',
    numero: 48,
    agente: 'claude',
    pedido: 'Um carrossel',
    inicio: new Date(2026, 10, 9, 22, 45, 3).getTime(),
    fim: new Date(2026, 10, 9, 22, 45, 30).getTime(),
    estado: 'ok',
    cobranca: 'assinatura',
    resposta: 'Pronto.',
    eventos: [{ tipo: 'inicio', modelo: 'claude-opus-5-5' }],
    ...campos,
  }
}

const texto = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const html = (peca: Peca, props: Record<string, unknown>): string => renderToStaticMarkup(createElement(peca as never, props))

describe('a prateleira mostra só o que existe', () => {
  it('um nicho por peça, nunca nicho vazio', () => {
    expect(nichosDaPrateleira(['a'], 4)).toEqual({ aVista: ['a'], mais: 0 })
    expect(nichosDaPrateleira(['a', 'b'], 4)).toEqual({ aVista: ['a', 'b'], mais: 0 })
    expect(nichosDaPrateleira(['a', 'b', 'c', 'd'], 4)).toEqual({ aVista: ['a', 'b', 'c', 'd'], mais: 0 })
  })
  it('no máximo quatro: com mais, o quarto vira "+N na pasta"', () => {
    const oito = ['1', '2', '3', '4', '5', '6', '7', '8']
    expect(nichosDaPrateleira(oito, 4)).toEqual({ aVista: ['1', '2', '3'], mais: 5 })
    // a largura deixa mais, mas o teto é quatro
    expect(nichosDaPrateleira(oito, 9)).toEqual({ aVista: ['1', '2', '3'], mais: 5 })
    // a largura deixa menos
    expect(nichosDaPrateleira(oito, 2)).toEqual({ aVista: ['1'], mais: 7 })
    // um nicho só mostra a primeira peça (a conta e "Abrir a pasta" estão na cabeça)
    expect(nichosDaPrateleira(oito, 1)).toEqual({ aVista: ['1'], mais: 0 })
  })
  it('sem peça, uma linha que diz o que vem', () => {
    expect(contaDaPrateleira(undefined, 0)).toBe('O que ficar pronto pousa aqui.')
    expect(contaDaPrateleira({ estado: 'rodando' }, 0)).toBe('O que ficar pronto pousa aqui.')
    expect(contaDaPrateleira({ estado: 'ok' }, 0)).toBe('Desta vez a peça é a resposta.')
    expect(contaDaPrateleira({ estado: 'erro' }, 0)).toBe('Nada saiu da bancada.')
    expect(contaDaPrateleira({ estado: 'rodando' }, 1)).toBe('1 peça até agora')
    expect(contaDaPrateleira({ estado: 'ok' }, 3)).toBe('3 peças')
  })
  it('desenhada: na bancada sem peça é a linha, sem nicho "livre"', () => {
    const e = execucao({ estado: 'rodando', fim: undefined })
    const h = html(Prateleira, { execucao: e })
    expect(texto(h)).toContain('O que ficar pronto pousa aqui.')
    expect(h).toContain('mz-prateleira--linha')
    expect(h).not.toMatch(/livre/)
    expect(h).not.toMatch(/class="mz-nicho[ "]/)
  })
  it('desenhada: com uma peça, um nicho só e o nome com a extensão', () => {
    const e = execucao({ eventos: [{ tipo: 'inicio' }, { tipo: 'arquivo', caminho: '/x/saidas/avaliacoes-2026-11-05.md', acao: 'criado' }] })
    const h = html(Prateleira, { execucao: e })
    expect(h.match(/class="mz-nicho[ "]/g)).toHaveLength(1)
    expect(h).not.toMatch(/livre/)
    expect(h).toContain('--mz-nichos:1')
    expect(texto(h)).toMatch(/\.md/)
  })
})

describe('o ajuste travado', () => {
  const rodando = execucao({ estado: 'rodando', fim: undefined })
  it('a tecla continua "Mandar o ajuste", travada, e a explicação é uma só', () => {
    const h = html(Ajuste, { execucao: rodando, estado: estado([rodando]) })
    const t = texto(h)
    expect(t).toContain('Mandar o ajuste')
    expect(t).not.toContain('Na bancada')
    expect(h).toContain('aria-disabled="true"')
    expect(h).toContain('data-travada')
    expect(t).toContain('Solta quando a OS 048 sair da bancada.')
    // nada de repetir a explicação no exemplo do poço
    expect(h.match(/solta/gi)).toHaveLength(1)
    expect(h).toContain('placeholder="Troca a capa, muda o tom…"')
  })
  it('solta, ela diz o que acontece antes de apertar', () => {
    const pronto = execucao({})
    const t = texto(html(Ajuste, { execucao: pronto, estado: estado([pronto]) }))
    expect(t).toContain('Mandar o ajuste')
    expect(t).toContain('Abre a OS 049, continuando a conversa da 048.')
  })
})

describe('a plaqueta fecha a conta com a leitura', () => {
  const conta: Conta = { total: 6, leituras: 2, escritas: 1, comandos: 0, falas: 2, avisos: 1, erros: 0, interrompidos: 0 }
  it('o aviso conta como fala (a leitura grava FALOU), e o total fecha', () => {
    const parcelas = parcelasDaPlaqueta(conta)
    expect(parcelas.map(([n, um]) => `${n} ${um}`)).toEqual(['2 leitura', '1 escrita', '3 fala'])
    expect(parcelas.reduce((s, [n]) => s + n, 0)).toBe(conta.total)
    expect(parcelas.some(([, um]) => um === 'aviso')).toBe(false)
  })
  it('"nenhuma nova" quando escreveu e não saiu peça nova', () => {
    expect(pecasDaPlaqueta(2, 1)).toBe(2)
    expect(pecasDaPlaqueta(0, 1)).toBe('nenhuma nova')
    expect(pecasDaPlaqueta(0, 0)).toBe('nenhuma')
  })
  it('desenhada: sem a parcela "aviso"', () => {
    const e = execucao({
      eventos: [
        { tipo: 'inicio' },
        { tipo: 'texto', texto: 'Vou ler.' },
        { tipo: 'aviso', texto: 'Uma coisa.' } as never,
        { tipo: 'fim', status: 'ok', resposta: 'Pronto.' },
      ],
    })
    const t = texto(html(Plaqueta, { execucao: e, estado: estado([e]), agora: e.fim }))
    expect(t).not.toMatch(/\baviso/)
  })
})
