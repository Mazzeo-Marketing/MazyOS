// O store da interface: aplica o que o host manda e entrega pros componentes.
import { useCallback, useState, useSyncExternalStore } from 'react'
import type { EventoExecucao, Execucao, ParaWebview, Estado } from '../src/shared/protocolo'
import { guardar, lerGuardado, podarGuardado } from './ponte'

export type NivelAviso = 'info' | 'erro' | 'ok'
export type Aviso = { id: number; texto: string; nivel: NivelAviso }

export type Loja = {
  estado: Estado | null
  avisos: Aviso[]
  /** Muda toda vez que o host pede foco no campo de pedido. */
  focoPedido: number
  /** A última execução nova que o host anunciou: o console pula pra ela. */
  novaExecucao: { id: string; vez: number } | null
  /**
   * Quando cada evento chegou, em ms desde o início da execução (`tempos[id][i]` é o evento i).
   * O protocolo não manda hora nos eventos: a interface anota ao vivo e guarda (getState), pra
   * leitura ter os horários e as pausas. Evento que chegou antes da interface abrir fica sem hora.
   */
  tempos: Record<string, Array<number | undefined>>
  /**
   * As OS que a pessoa já viu abertas no console depois que saíram da bancada (o host avisa com
   * `visto`). O painel tira essas do "pronta, pode buscar": ninguém busca o que já está na frente.
   * As mais recentes no fim, no máximo MAX_VISTOS.
   */
  vistos: string[]
}

const MAX_TEMPOS = 24
const MAX_VISTOS = 24

/** O "pra buscar" do painel sem as OS que a pessoa já viu no console (a mesma lista, se nada mudou). */
export function semOsVistos(aRetirar: readonly string[], vistos: readonly string[]): readonly string[] {
  return aRetirar.some((id) => vistos.includes(id)) ? aRetirar.filter((id) => !vistos.includes(id)) : aRetirar
}

let loja: Loja = { estado: null, avisos: [], focoPedido: 0, novaExecucao: null, tempos: lerGuardado<Loja['tempos']>('tempos', {}), vistos: [] }
const assinantes = new Set<() => void>()
let proximoAviso = 1

function definir(nova: Loja): void {
  loja = nova
  for (const avisar of assinantes) avisar()
}

function assinar(avisar: () => void): () => void {
  assinantes.add(avisar)
  return () => assinantes.delete(avisar)
}

/** Junta um evento novo na execução, atualizando o que o evento diz. */
function juntarEvento(execucao: Execucao, evento: EventoExecucao): Execucao {
  // Texto seguido de texto vira um evento só, como o host guarda: os índices batem com os dele.
  const ultimo = execucao.eventos[execucao.eventos.length - 1]
  const eventos =
    evento.tipo === 'texto' && ultimo?.tipo === 'texto'
      ? [...execucao.eventos.slice(0, -1), { tipo: 'texto' as const, texto: ultimo.texto + evento.texto }]
      : [...execucao.eventos, evento]
  const nova: Execucao = { ...execucao, eventos }
  if (evento.tipo === 'inicio') {
    if (evento.modelo) nova.modelo = evento.modelo
    if (evento.sessao) nova.sessao = evento.sessao
  }
  if (evento.tipo === 'fim') {
    nova.estado = evento.status
    nova.resposta = evento.resposta || execucao.resposta
    nova.fim = execucao.fim ?? (evento.duracaoMs ? execucao.inicio + evento.duracaoMs : Date.now())
    if (evento.sessao) nova.sessao = evento.sessao
    if (evento.custoUsd !== undefined) nova.custoUsd = evento.custoUsd
  }
  return nova
}

/** Anota a hora de chegada do próximo evento da execução e guarda as mais recentes. */
function anotarTempo(execucao: Execucao | undefined, id: string, evento: EventoExecucao): Loja['tempos'] {
  if (!execucao) return loja.tempos
  const ultimo = execucao.eventos[execucao.eventos.length - 1]
  if (evento.tipo === 'texto' && ultimo?.tipo === 'texto') return loja.tempos
  const lista = [...(loja.tempos[id] ?? [])]
  lista[execucao.eventos.length] = Math.max(0, Date.now() - execucao.inicio)
  const tempos = { ...loja.tempos, [id]: lista }
  const ids = Object.keys(tempos)
  if (ids.length > MAX_TEMPOS) {
    const vivos = new Set(loja.estado?.execucoes.slice(0, MAX_TEMPOS).map((e) => e.id))
    for (const chave of ids) if (!vivos.has(chave) && chave !== id) delete tempos[chave]
  }
  guardar('tempos', tempos)
  return tempos
}

/** Aplica uma mensagem do host. */
export function aplicar(mensagem: ParaWebview): void {
  switch (mensagem.tipo) {
    case 'estado':
      definir({ ...loja, estado: mensagem.estado })
      return
    case 'execucao': {
      if (!loja.estado) return
      const lista = loja.estado.execucoes
      const existe = lista.some((e) => e.id === mensagem.execucao.id)
      const execucoes = existe
        ? lista.map((e) => (e.id === mensagem.execucao.id ? mensagem.execucao : e))
        : [mensagem.execucao, ...lista]
      const novaExecucao = existe ? loja.novaExecucao : { id: mensagem.execucao.id, vez: (loja.novaExecucao?.vez ?? 0) + 1 }
      definir({ ...loja, estado: { ...loja.estado, execucoes }, novaExecucao })
      return
    }
    case 'evento': {
      if (!loja.estado) return
      const lista = loja.estado.execucoes
      if (!lista.some((e) => e.id === mensagem.id)) return
      const alvo = lista.find((e) => e.id === mensagem.id)
      const execucoes = lista.map((e) => (e.id === mensagem.id ? juntarEvento(e, mensagem.evento) : e))
      definir({ ...loja, estado: { ...loja.estado, execucoes }, tempos: anotarTempo(alvo, mensagem.id, mensagem.evento) })
      return
    }
    case 'aviso':
      avisar(mensagem.texto, mensagem.nivel ?? 'info')
      return
    case 'foco':
      definir({ ...loja, focoPedido: loja.focoPedido + 1 })
      return
    case 'visto':
      if (loja.vistos.includes(mensagem.id)) return
      definir({ ...loja, vistos: [...loja.vistos, mensagem.id].slice(-MAX_VISTOS) })
      return
  }
}

/** Mostra um aviso no canto. Também usado pela própria interface. */
export function avisar(texto: string, nivel: NivelAviso = 'info'): void {
  const aviso: Aviso = { id: proximoAviso++, texto, nivel }
  // No máximo quatro na tela: o mais antigo sai primeiro.
  definir({ ...loja, avisos: [...loja.avisos, aviso].slice(-4) })
}

export function dispensarAviso(id: number): void {
  definir({ ...loja, avisos: loja.avisos.filter((a) => a.id !== id) })
}

export function useLoja(): Loja {
  return useSyncExternalStore(assinar, () => loja, () => loja)
}

/** Os rascunhos do "Mais alguma coisa?", por id do pedido: um mapa só no estado guardado. */
type Rascunhos = Record<string, string>

// os rascunhos de antes ficavam numa chave por pedido (continuar-<id>), pra sempre: saem
podarGuardado((chave) => !chave.startsWith('continuar-'))

/**
 * O rascunho do "Mais alguma coisa?" de um pedido. Fica no mapa `continuar`, que só guarda os
 * pedidos que ainda estão no histórico (`vivos`) e os rascunhos com texto: mandou, a chave sai.
 */
export function useRascunhoDoAjuste(id: string, vivos: readonly Pick<Execucao, 'id'>[]): [string, (texto: string) => void] {
  const [texto, setTexto] = useState(() => lerGuardado<Rascunhos>('continuar', {})[id] ?? '')
  const ids = vivos.map((e) => e.id).join(',')
  const mudar = useCallback(
    (novo: string) => {
      setTexto(novo)
      const manter = new Set(ids.split(','))
      const mapa: Rascunhos = {}
      for (const [chave, valor] of Object.entries(lerGuardado<Rascunhos>('continuar', {}))) if (manter.has(chave) && chave !== id && valor !== '') mapa[chave] = valor
      if (novo !== '') mapa[id] = novo
      guardar('continuar', mapa)
    },
    [id, ids],
  )
  return [texto, mudar]
}

/** Um `useState` que sobrevive quando a webview some e volta (getState/setState do editor). */
export function useGuardado<T>(chave: string, inicial: T): [T, (valor: T) => void] {
  const [valor, setValor] = useState<T>(() => lerGuardado(chave, inicial))
  const mudar = useCallback(
    (novo: T) => {
      setValor(novo)
      guardar(chave, novo)
    },
    [chave],
  )
  return [valor, mudar]
}
