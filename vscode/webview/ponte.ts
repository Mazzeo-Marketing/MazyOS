// A ponte entre a interface e o host da extensão.
// Dentro do editor usa `acquireVsCodeApi()`. No navegador (dev.html), cai no mock, que só existe no
// bundle de desenvolvimento: no de produção (`NODE_ENV` = "production", esbuild.mjs --producao) o
// ramo do mock é código morto e o esbuild tira o mock.ts inteiro (os dados da Ótica Central não vão
// pro .vsix).
import type { ParaExtensao, ParaWebview } from '../src/shared/protocolo'
import type { VsCodeApi } from './global'
import { criarMock } from './mock'

// o esbuild troca `process.env.NODE_ENV` pelo texto do define (o navegador não tem `process`)
declare const process: { env: { NODE_ENV?: string } }

type Ouvinte = (mensagem: ParaWebview) => void
type Persistido = Record<string, unknown>

export interface Canal {
  enviar(mensagem: ParaExtensao): void
  lerTudo(): Persistido
  gravarTudo(dados: Persistido): void
}

const ouvintes = new Set<Ouvinte>()

function entregar(mensagem: ParaWebview): void {
  for (const ouvinte of ouvintes) ouvinte(mensagem)
}

function ehMensagem(dado: unknown): dado is ParaWebview {
  return typeof dado === 'object' && dado !== null && typeof (dado as { tipo?: unknown }).tipo === 'string'
}

function criarCanalDoEditor(api: VsCodeApi): Canal {
  window.addEventListener('message', (evento: MessageEvent) => {
    if (ehMensagem(evento.data)) entregar(evento.data)
  })
  return {
    enviar: (mensagem) => api.postMessage(mensagem),
    lerTudo: () => {
      const salvo = api.getState()
      return typeof salvo === 'object' && salvo !== null ? (salvo as Persistido) : {}
    },
    gravarTudo: (dados) => api.setState(dados),
  }
}

/** Fora do editor e sem mock (bundle de produção aberto num navegador): nada sai, o estado fica em memória. */
function criarCanalMudo(): Canal {
  let dados: Persistido = {}
  return {
    enviar: () => undefined,
    lerTudo: () => dados,
    gravarTudo: (novos) => {
      dados = novos
    },
  }
}

const api = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : undefined

/** `true` quando a interface roda fora do editor, com dados de mentira. */
export const emPreVisualizacao = api === undefined

const canal: Canal = api ? criarCanalDoEditor(api) : process.env.NODE_ENV !== 'production' ? criarMock(entregar) : criarCanalMudo()

/** Quando esta webview mandou o último pedido (`rodar` ou `continuar`), em ms; 0 se nunca. */
let pediuEm = 0

/** Manda uma intenção pro host. */
export function enviar(mensagem: ParaExtensao): void {
  if (mensagem.tipo === 'rodar' || mensagem.tipo === 'continuar') pediuEm = Date.now()
  canal.enviar(mensagem)
}

/** Há quantos ms esta webview mandou o último pedido (Infinity se nunca mandou). */
export function pediuDaquiHa(agora = Date.now()): number {
  return pediuEm === 0 ? Infinity : agora - pediuEm
}

/** Recebe as mensagens do host. Devolve a função que desliga o ouvinte. */
export function aoReceber(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte)
  return () => ouvintes.delete(ouvinte)
}

/** Lê um valor guardado pela webview (sobrevive quando o painel fica escondido). */
export function lerGuardado<T>(chave: string, padrao: T): T {
  const tudo = canal.lerTudo()
  return chave in tudo ? (tudo[chave] as T) : padrao
}

/** Guarda um valor da webview: rascunho do pedido, seções abertas, execução escolhida. */
export function guardar(chave: string, valor: unknown): void {
  canal.gravarTudo({ ...canal.lerTudo(), [chave]: valor })
}

/** Tira do estado guardado as chaves que não passam em `manter` (o que ficou de versões antigas). */
export function podarGuardado(manter: (chave: string) => boolean): void {
  const tudo = canal.lerTudo()
  const chaves = Object.keys(tudo)
  if (chaves.every(manter)) return
  const podado: Persistido = {}
  for (const chave of chaves) if (manter(chave)) podado[chave] = tudo[chave]
  canal.gravarTudo(podado)
}
