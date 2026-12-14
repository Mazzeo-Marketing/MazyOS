// A loja da interface (webview/estado.ts) com a ponte de verdade num editor de mentira, as peças que
// a banca 3 achou erradas desenhadas pelo React (plaqueta, visor, "Mais alguma coisa?") e o mock
// fora do bundle de produção.
import path from 'node:path'

import * as esbuild from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { AgenteInfo, Estado, EventoExecucao, Execucao, ParaWebview } from '../src/shared/protocolo'

// O editor de mentira: o estado guardado (getState/setState) e o que a interface manda.
const guardado: { atual: Record<string, unknown> } = { atual: { 'continuar-velho': 'rascunho de 2025', lugar: null } }
const enviados: unknown[] = []
vi.stubGlobal('acquireVsCodeApi', () => ({
  postMessage: (m: unknown) => enviados.push(m),
  getState: () => guardado.atual,
  setState: (s: Record<string, unknown>) => {
    guardado.atual = s
  },
}))
vi.stubGlobal('window', { addEventListener: () => undefined, mazyos: { view: 'console' } })

// Os módulos são da webview (outro tsconfig, com JSX e DOM): carregados pelo vitest em tempo de
// execução, com a forma que o teste usa declarada aqui.
type Peca = (props: Record<string, unknown>) => unknown
type Loja = {
  aplicar: (m: ParaWebview) => void
  useLoja: () => unknown
  semOsVistos: (aRetirar: readonly string[], vistos: readonly string[]) => readonly string[]
}
let loja: Loja
let lerLoja: () => { estado: Estado | null; novaExecucao: { id: string; vez: number } | null; tempos: Record<string, Array<number | undefined>>; vistos: string[] }
let Plaqueta: Peca
let VisorFaixa: Peca
let Ajuste: Peca

const ALVOS = { estado: '../webview/estado.ts', plaqueta: '../webview/componentes/Plaqueta.tsx', visor: '../webview/componentes/Visor.tsx', continuar: '../webview/componentes/Ajuste.tsx' }
beforeAll(async () => {
  loja = (await import(/* @vite-ignore */ ALVOS.estado)) as Loja
  // a loja é lida pelo gancho; fora do React, o gancho de leitura é o próprio getSnapshot
  const react = await import('react')
  lerLoja = () => {
    let foto: unknown
    const Sonda = () => {
      foto = loja.useLoja()
      return null
    }
    renderToStaticMarkup(react.createElement(Sonda))
    return foto as ReturnType<typeof lerLoja>
  }
  ;({ Plaqueta } = (await import(/* @vite-ignore */ ALVOS.plaqueta)) as { Plaqueta: Peca })
  ;({ VisorFaixa } = (await import(/* @vite-ignore */ ALVOS.visor)) as { VisorFaixa: Peca })
  ;({ Ajuste } = (await import(/* @vite-ignore */ ALVOS.continuar)) as { Ajuste: Peca })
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

function estado(execucoes: Execucao[]): Estado {
  return {
    ambiente: { editor: 'vscode', versao: '0', versaoPlugin: '0', plataforma: 'mac' },
    workspace: { raiz: '/x', instalado: true, nome: 'Padaria', negocio: null, foco: null, tom: null, arquivos: [], lidoEm: 0 },
    agentes: [agente({}), agente({ id: 'codex', nome: 'Codex', marca: 'GPT', auth: { estado: 'conectado', metodo: 'chave' } })],
    skills: [],
    execucoes,
    config: { agente: 'claude', permissoes: 'edicoes', abrirConsoleAoRodar: true },
  }
}

const html = (peca: Peca, props: Record<string, unknown>): string => renderToStaticMarkup(createElement(peca as never, props))
const texto = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('a loja', () => {
  it('rascunhos de versões antigas (continuar-<id>) saem do estado guardado ao abrir', () => {
    expect(Object.keys(guardado.atual)).toEqual(['lugar'])
  })

  it('texto seguido de texto vira um evento só, e os tempos ficam nos mesmos índices do host', () => {
    const e: Execucao = { id: 'r1', agente: 'claude', pedido: 'p', inicio: Date.now(), estado: 'rodando', eventos: [] }
    loja.aplicar({ tipo: 'estado', estado: estado([]) })
    loja.aplicar({ tipo: 'execucao', execucao: e })
    expect(lerLoja().novaExecucao).toMatchObject({ id: 'r1' })
    const eventos: EventoExecucao[] = [
      { tipo: 'inicio' },
      { tipo: 'texto', texto: 'Oi, ' },
      { tipo: 'texto', texto: 'tudo bem' },
      { tipo: 'ferramenta', id: 't', nome: 'Read', resumo: 'Leu a.md', estado: 'ok' },
      { tipo: 'fim', status: 'ok', resposta: 'Oi', duracaoMs: 5_000 },
    ]
    for (const evento of eventos) loja.aplicar({ tipo: 'evento', id: 'r1', evento })
    const { estado: foto, tempos } = lerLoja()
    const r1 = foto?.execucoes.find((x) => x.id === 'r1')
    expect(r1?.eventos.map((x) => x.tipo)).toEqual(['inicio', 'texto', 'ferramenta', 'fim'])
    expect(r1?.eventos[1]).toEqual({ tipo: 'texto', texto: 'Oi, tudo bem' })
    expect(r1).toMatchObject({ estado: 'ok', resposta: 'Oi', fim: e.inicio + 5_000 })
    expect(Object.keys(tempos.r1 ?? {}).map(Number)).toEqual([0, 1, 2, 3])
    // a execução que já existe não é anunciada de novo (o console não pula)
    loja.aplicar({ tipo: 'execucao', execucao: { ...e, estado: 'ok' } })
    expect(lerLoja().novaExecucao?.vez).toBe(1)
  })

  it('visto: a OS que a pessoa já viu no console sai do "pronta, pode buscar" do painel', () => {
    expect(lerLoja().vistos).toEqual([])
    loja.aplicar({ tipo: 'visto', id: 'r1' })
    loja.aplicar({ tipo: 'visto', id: 'r1' })
    expect(lerLoja().vistos).toEqual(['r1'])
    // o painel tira só as vistas; sem nada visto, a lista é a mesma (nada redesenha à toa)
    const aRetirar = ['r0', 'r1']
    expect(loja.semOsVistos(aRetirar, lerLoja().vistos)).toEqual(['r0'])
    expect(loja.semOsVistos(aRetirar, ['x'])).toBe(aRetirar)
    // a lista não cresce sem fim: fica com as 24 mais recentes
    for (let i = 0; i < 30; i++) loja.aplicar({ tipo: 'visto', id: `v${i}` })
    expect(lerLoja().vistos).toHaveLength(24)
    expect(lerLoja().vistos.at(-1)).toBe('v29')
  })
})

describe('as peças', () => {
  const RESPOSTA = 'Pronto.'
  const pronto: Execucao = {
    id: 'p1',
    numero: 48,
    agente: 'claude',
    pedido: 'p',
    inicio: new Date(2026, 10, 9, 22, 45, 3).getTime(),
    fim: new Date(2026, 10, 9, 22, 45, 30).getTime(),
    estado: 'ok',
    custoUsd: 0.61,
    cobranca: 'assinatura',
    resposta: RESPOSTA,
    eventos: [
      { tipo: 'inicio', modelo: 'claude-opus-5-5' },
      { tipo: 'texto', texto: 'Vou ler.' },
      { tipo: 'ferramenta', id: 't1', nome: 'Read', resumo: 'Leu a.md', estado: 'ok' },
      { tipo: 'ferramenta', id: 't2', nome: 'Write', resumo: 'Escreveu b.md', estado: 'ok' },
      { tipo: 'texto', texto: RESPOSTA },
      { tipo: 'fim', status: 'ok', resposta: RESPOSTA, custoUsd: 0.61 },
    ],
  }

  it('plaqueta: a linha-resumo primeiro, o total fecha com as parcelas, no plano não sai dólar, intervalo no mesmo minuto', () => {
    const t = texto(html(Plaqueta, { execucao: pronto, estado: estado([pronto]), agora: pronto.fim }))
    expect(t).toMatch(/OS 048 Entregou o serviço/)
    expect(t).toContain('Passos 3')
    expect(t).toMatch(/1 leitura 1 escrita 1 fala/)
    expect(t).toContain('incluso no seu plano')
    expect(t).not.toContain('US$')
    expect(t).toContain('9 nov, 22:45')
    expect(t).not.toContain('22:45 a 22:45')
    expect(t).toContain('Motor Claude Opus 5.5')
  })

  it('pane: nada de id cru no aparelho e na plaqueta; o tempo diz "até a pane"; por chave, o valor é estimado', () => {
    const voltou: Execucao = {
      id: 'v1',
      numero: 46,
      agente: 'codex',
      pedido: 'p',
      inicio: 0,
      fim: 6_000,
      estado: 'erro',
      cobranca: 'chave',
      custoUsd: 0.02,
      eventos: [
        { tipo: 'inicio', modelo: 'gpt-5.5-codex' },
        { tipo: 'fim', status: 'erro', resposta: '', erro: "The 'gpt-5.5-codex' model is not supported" },
      ],
    }
    const e = estado([voltou])
    const visor = texto(html(VisorFaixa, { execucao: voltou, estado: e, agora: 6_000 }))
    const plaqueta = texto(html(Plaqueta, { execucao: voltou, estado: e, agora: 6_000 }))
    expect(visor + plaqueta).not.toContain('gpt-5.5-codex')
    expect(visor).toContain('no motor GPT')
    expect(visor).toContain('até a pane')
    expect(visor).toContain('estimado, saiu da sua chave')
    expect(plaqueta).toContain('Motor GPT')
    expect(plaqueta).toContain('Custo estimado')
  })

  it('parada: o aparelho diz quem parou (e não acusa ninguém quando não se sabe)', () => {
    const parou = (parada?: Execucao['parada']): string =>
      texto(html(VisorFaixa, { execucao: { ...pronto, estado: 'cancelado', parada, eventos: [{ tipo: 'fim', status: 'cancelado', resposta: '' }] }, estado: estado([]), agora: 0 }))
    expect(parou('usuario')).toContain('Parada por você')
    expect(parou('encerrado')).toContain('Parou quando o editor fechou')
    expect(parou(undefined)).not.toMatch(/você|a pedido/)
    expect(parou('usuario')).toContain('até parar')
  })

  it('"Mais algum ajuste?" diz que abre uma OS nova e não promete envio automático', () => {
    const e = estado([pronto])
    const rodando = texto(html(Ajuste, { execucao: { ...pronto, estado: 'rodando' }, estado: e }))
    const entregue = texto(html(Ajuste, { execucao: pronto, estado: e }))
    expect(entregue).toContain('Abre a OS 049, continuando a conversa da 048.')
    expect(entregue).not.toMatch(/mesma (comanda|OS)/)
    expect(rodando).not.toMatch(/Sai quando|sai sozinho|o ajuste entra/)
    // a tecla travada é indisponível, não um botão de alternar
    const h = html(Ajuste, { execucao: { ...pronto, estado: 'rodando' }, estado: e })
    expect(h).toContain('aria-disabled="true"')
    expect(h).not.toContain('aria-pressed')
  })
})

describe('o bundle de produção', () => {
  const montar = async (modo: string): Promise<string> => {
    const r = await esbuild.build({
      entryPoints: [path.resolve(__dirname, '..', 'webview', 'ponte.ts')],
      bundle: true,
      write: false,
      format: 'iife',
      platform: 'browser',
      minify: modo === 'production',
      define: { 'process.env.NODE_ENV': JSON.stringify(modo) },
      logLevel: 'silent',
    })
    return r.outputFiles[0]?.text ?? ''
  }
  it('não leva o mock (nem a Ótica Central de mentira); o de desenvolvimento leva', async () => {
    expect(await montar('production')).not.toContain('tica Central') // o esbuild escapa o Ó
    expect(await montar('development')).toContain('tica Central')
  })
})
