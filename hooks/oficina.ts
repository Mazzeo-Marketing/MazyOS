// A oficina: o estado da sessão e as regras de turno. Todo turno da conversa
// principal que chama uma skill do MazyOS ou escreve arquivo vira uma ordem de
// serviço (OS) com número; conversa solta não abre OS. O motor (o Claude)
// trabalha na bancada e a OS sai pronta, dá pane ou fica parada.
//
// Funções puras pra transição (testáveis sem engine) e, no fim do arquivo, o
// único lugar que lê e escreve `$.state`.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, InstructionFile } from 'claude-code'

import type { MazyosOficina, MazyosOS, MazyosWorkspace } from '../types'
import type { Luz } from './aparelho'
import { lerTexto, lerWorkspace, normalizar } from './memoria'
import { numeroSeguinte } from './voz'

// Troque a tag quando os campos de MazyosWorkspace mudarem: o valor que uma
// versão anterior guardou sobrevive ao reload e seria lido com a forma antiga.
const workspace = atom({ plugin: 'mazyos', key: 'workspace' } as const, null, {
  shape: 'workspace-1',
})

export const OFICINA_VAZIA: MazyosOficina = { ultima: 0, turno: null, ordens: [], chamadaAte: 0, pendente: null }

/**
 * A oficina da sessão: o turno rodando, o contador de OS e as últimas ordens.
 * Mesma regra da tag (troque quando os campos de MazyosOficina ou MazyosOS
 * mudarem). O número do terminal é o do atendimento desta sessão: nada é
 * gravado na pasta do negócio pra contar OS.
 */
const oficina = atom({ plugin: 'mazyos', key: 'oficina' } as const, OFICINA_VAZIA, {
  shape: 'oficina-1',
})

/** Por quanto tempo o aparelho e a linha de status chamam a OS depois que ela sai. */
export const CHAMADA_MS = 10_000
/** Quantas ordens a oficina guarda (o quadro mostra as que couberem). */
export const ORDENS_GUARDADAS = 12
/** As ferramentas que escrevem arquivo: a primeira que dá certo num turno faz dele uma OS. */
export const ESCRITAS: ReadonlySet<string> = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit'])
/**
 * As pastas onde as skills deixam as peças. No fim de uma OS a oficina olha
 * nelas o que apareceu ou mudou desde que ela abriu: é assim que entram as
 * imagens que um script gerou (o carrossel roda `node render.js`).
 */
const PASTAS_DE_ENTREGA = ['saidas', 'marketing'] as const
/** Até onde a procura desce e quantas pastas ela lista: o fim do turno não espera mais que isso. */
const PROCURA_PROFUNDIDADE = 4
const PROCURA_PASTAS = 40
const TEMPORARIO = /(?:~|\.tmp|\.temp|\.swp|\.part|\.crdownload|\.lock)$/i
/** Um ajudante (subagente) ainda trabalhando nesses estados. */
const AJUDANTE_ATIVO: ReadonlySet<string> = new Set(['pending', 'running', 'waiting'])

/** O que a oficina mostra agora: livre, uma OS na bancada, esperando a resposta da pessoa, ou chamando a última. */
export type Momento =
  | { tipo: 'livre'; proxima: number }
  | { tipo: 'bancada'; os: MazyosOS }
  | { tipo: 'esperando'; os: MazyosOS }
  | { tipo: 'chamada'; os: MazyosOS }

export function momento(o: MazyosOficina, agora: number): Momento {
  const ultima = o.ordens[0]
  if (ultima?.desfecho === 'bancada') return { tipo: 'bancada', os: ultima }
  // Esperar a resposta não tem chamada nem prazo: fica até a pessoa responder.
  if (ultima?.desfecho === 'esperando') return { tipo: 'esperando', os: ultima }
  if (ultima !== undefined && o.chamadaAte > agora) return { tipo: 'chamada', os: ultima }
  return { tipo: 'livre', proxima: numeroSeguinte(o.ultima) }
}

/** A luz do LED: laranja na bancada (e esperando), verde no pronto, vermelho na pane, cinza no parado. */
export function luzDe(os: MazyosOS): Luz {
  if (os.desfecho === 'bancada' || os.desfecho === 'esperando') return 'laranja'
  if (os.desfecho === 'pronto') return 'verde'
  if (os.desfecho === 'pane') return 'vermelho'
  return 'cinza'
}

/** Muda a OS do turno `turnId` (ou a que está na bancada, sem id), se ela estiver na oficina. */
export function comOS(o: MazyosOficina, turnId: string | null, mudar: (os: MazyosOS) => MazyosOS): MazyosOficina {
  const alvo = o.ordens.findIndex(os => (turnId === null ? os.desfecho === 'bancada' : os.turnId === turnId))
  if (alvo < 0) return o
  const ordens = o.ordens.slice()
  ordens[alvo] = mudar(ordens[alvo]!)
  return { ...o, ordens }
}

/** Um passo da OS na bancada: o que o motor faz agora, e mais um na conta. */
export function anotarPasso(o: MazyosOficina, turnId: string, passo: string): MazyosOficina {
  return comOS(o, turnId, os => (os.desfecho === 'bancada' ? { ...os, passo, passos: os.passos + 1 } : os))
}

/**
 * O passo voltou: o gerúndio vira passado ("lendo" → "leu"), sem contar de
 * novo. Só quando o passo na tela ainda é este; outro que começou depois
 * (ferramentas em paralelo) continua correndo.
 */
export function concluirPasso(o: MazyosOficina, turnId: string, correndo: string, feito: string): MazyosOficina {
  const os = o.ordens.find(candidata => candidata.turnId === turnId)
  if (os?.desfecho !== 'bancada' || os.passo !== correndo) return o
  return comOS(o, turnId, atual => ({ ...atual, passo: feito }))
}

/**
 * O turno da conversa principal começa. Ainda não é OS: vira OS (com número)
 * no primeiro sinal de trabalho. Uma skill do MazyOS pedida antes do turno
 * (`/mazyos:carrossel` digitado) já é esse sinal.
 */
export function comecarTurno(
  o: MazyosOficina,
  turnId: string,
  agora: number,
  comAjudantes: ReadonlySet<string> = new Set(),
): MazyosOficina {
  // Uma OS que ficou na bancada (o turno anterior não avisou o fim) para aqui,
  // sem culpar ninguém. A que espera os ajudantes que chamou continua.
  const ordens = o.ordens.map(antiga =>
    antiga.desfecho === 'bancada' && !comAjudantes.has(antiga.turnId)
      ? { ...antiga, desfecho: 'parado' as const, motivo: 'perdido' as const }
      : antiga,
  )
  const aberto: MazyosOficina = { ...o, turno: { turnId, inicio: agora }, ordens, chamadaAte: 0, pendente: null }
  if (o.pendente !== null) return abrirOS(aberto, { skill: o.pendente })
  // A OS que esperava a resposta da pessoa continua neste turno, com o mesmo número.
  const ultima = ordens[0]
  if (ultima?.desfecho === 'esperando') {
    const continua: MazyosOS = { ...ultima, turnId, desfecho: 'bancada', motivo: null, passo: null }
    return { ...aberto, ordens: [continua, ...ordens.slice(1)] }
  }
  return aberto
}

/**
 * O turno de agora vira OS: número novo, aparelho laranja. Já é OS? Só ganha
 * a skill (se ainda não tinha), o passo e a peça. Fora de um turno, a skill
 * fica pendente pro próximo.
 */
export function abrirOS(
  o: MazyosOficina,
  sinal: { skill?: string; passo?: string; arquivo?: string; escreveu?: boolean },
): MazyosOficina {
  const turno = o.turno
  if (turno === null) return sinal.skill !== undefined ? { ...o, pendente: sinal.skill } : o
  const comArquivo = (arquivos: string[]) =>
    sinal.arquivo === undefined || arquivos.includes(sinal.arquivo) ? arquivos : [...arquivos, sinal.arquivo]
  if (o.ordens.some(os => os.turnId === turno.turnId)) {
    return comOS(o, turno.turnId, os => ({
      ...os,
      skill: os.skill ?? sinal.skill ?? null,
      passo: sinal.passo ?? os.passo,
      arquivos: comArquivo(os.arquivos),
      escreveu: os.escreveu || sinal.escreveu === true,
    }))
  }
  const numero = numeroSeguinte(o.ultima)
  const nova: MazyosOS = {
    numero,
    turnId: turno.turnId,
    skill: sinal.skill ?? null,
    desfecho: 'bancada',
    motivo: null,
    inicio: turno.inicio,
    duracaoMs: null,
    passo: sinal.passo ?? null,
    // A escrita que abriu a OS é o primeiro passo dela.
    passos: sinal.passo !== undefined ? 1 : 0,
    arquivos: comArquivo([]),
    escreveu: sinal.escreveu === true,
  }
  return { ...o, ultima: numero, ordens: [nova, ...o.ordens].slice(0, ORDENS_GUARDADAS), chamadaAte: 0 }
}

/** Junta os arquivos achados aos que a OS já tinha, sem repetir. */
export function comArquivos(arquivos: readonly string[], novos: readonly string[]): string[] {
  const saida = arquivos.slice()
  for (const arquivo of novos) if (!saida.includes(arquivo)) saida.push(arquivo)
  return saida
}

/**
 * Como a OS fecha. Respondeu e escreveu arquivo: pronta. Respondeu sem
 * escrever nada (uma pergunta, uma resposta na tela): esperando a pessoa, sem
 * chamada. Interrompida: parada, pela pessoa. Erro ou recusa: pane.
 */
export function fechar(
  os: MazyosOS,
  reason: 'answer' | 'aborted' | 'refusal' | 'error',
  durationMs: number,
  achados: readonly string[],
): MazyosOS {
  const arquivos = comArquivos(os.arquivos, achados)
  const escreveu = os.escreveu || achados.length > 0
  const desfecho =
    reason === 'answer' ? (escreveu ? 'pronto' : 'esperando') : reason === 'aborted' ? 'parado' : 'pane'
  return {
    ...os,
    arquivos,
    escreveu,
    desfecho,
    motivo: reason === 'error' ? 'erro' : reason === 'refusal' ? 'recusa' : reason === 'aborted' ? 'usuario' : null,
    // Uma OS que esperou a resposta soma os turnos: o tempo é o do motor, não o da espera.
    duracaoMs: (os.duracaoMs ?? 0) + durationMs,
  }
}

/** A OS fechada é chamada; esperar a resposta da pessoa não chama. */
export function chama(os: MazyosOS): boolean {
  return os.desfecho !== 'esperando' && os.desfecho !== 'bancada'
}

export function terminandoCom(ajudantes: number): string {
  return ajudantes === 1 ? 'terminando com 1 ajudante' : `terminando com ${ajudantes} ajudantes`
}

/** A sessão (re)começa: nenhuma OS está na bancada; a que estava para, sem dizer que alguém parou. */
export function recomecar(o: MazyosOficina): MazyosOficina {
  const ordens = o.ordens.map(os =>
    os.desfecho === 'bancada' ? { ...os, desfecho: 'parado' as const, motivo: 'perdido' as const } : os,
  )
  return { ...o, ordens, turno: null }
}

// ---------------------------------------------------------------------------
// O estado. Só é lido e escrito aqui: o engine lista o que o módulo lê e
// escreve pelos átomos declarados no próprio arquivo que chama read e update.
// ---------------------------------------------------------------------------

/** O workspace guardado no estado, ou null antes da primeira leitura. */
export function workspaceGuardado($: EngineInterface): Promise<MazyosWorkspace | null> {
  return read($, workspace)
}

export function guardarWorkspace(
  $: EngineInterface,
  mudar: (atual: MazyosWorkspace | null) => MazyosWorkspace | null,
): Promise<unknown> {
  return update($, workspace, mudar)
}

/** A oficina da sessão. */
export function lerOficina($: EngineInterface): Promise<MazyosOficina> {
  return read($, oficina)
}

export function mudarOficina($: EngineInterface, mudar: (atual: MazyosOficina) => MazyosOficina): Promise<unknown> {
  return update($, oficina, atual => mudar(atual ?? OFICINA_VAZIA))
}

/** O workspace como está no estado, ou lido agora quando a sessão ainda não o leu. */
export async function workspaceAtual($: EngineInterface): Promise<MazyosWorkspace> {
  return (await read($, workspace)) ?? (await lerWorkspace($, await $.session.root()))
}

/** As memórias preenchidas como arquivos de instrução, fora as que já estão na lista. */
export async function arquivosDeMemoria(
  $: EngineInterface,
  ws: MazyosWorkspace,
  presentes: ReadonlySet<string>,
): Promise<InstructionFile[]> {
  const novos: InstructionFile[] = []
  for (const arquivo of ws.arquivos) {
    if (arquivo.chave === 'design' || !arquivo.preenchido || presentes.has(arquivo.caminho)) {
      continue
    }
    const content = await lerTexto($, arquivo.caminho)
    if (content.trim() !== '') novos.push({ path: arquivo.caminho, kind: 'project', content })
  }
  return novos
}

/**
 * O turno termina. Se foi OS, ela fecha e o aparelho a chama por alguns
 * segundos; conversa solta só fecha o turno. Devolve a OS fechada.
 */
export async function fecharTurno(
  $: EngineInterface,
  turnId: string,
  reason: 'answer' | 'aborted' | 'refusal' | 'error',
  durationMs: number,
  achados: readonly string[] = [],
  ajudantes = 0,
): Promise<MazyosOS | null> {
  const agora = await $.clock.now()
  let fechada = null as MazyosOS | null
  await mudarOficina($, atual => {
    fechada = null
    const turno = atual.turno?.turnId === turnId ? null : atual.turno
    const depois = comOS(atual, turnId, os => {
      if (os.desfecho !== 'bancada') return os
      // Os ajudantes ainda trabalham: a OS segue na bancada, e sai quando o último acabar.
      if (reason === 'answer' && ajudantes > 0) {
        return { ...os, arquivos: comArquivos(os.arquivos, achados), passo: terminandoCom(ajudantes) }
      }
      fechada = fechar(os, reason, durationMs, achados)
      return fechada
    })
    const chamar = fechada !== null && chama(fechada)
    return { ...depois, turno, chamadaAte: chamar ? agora + CHAMADA_MS : depois.chamadaAte }
  })
  return fechada
}

/** Quantos ajudantes do turno `turnId` ainda trabalham (fora `menos`). Sem a lista dos agentes: nenhum. */
export async function ajudantesDe(
  $: EngineInterface,
  donos: ReadonlyMap<string, string>,
  turnId: string,
  menos?: string,
): Promise<number> {
  try {
    const agentes = await $.agent.list()
    return agentes.filter(
      agente => agente.id !== menos && donos.get(agente.id) === turnId && AJUDANTE_ATIVO.has(agente.status),
    ).length
  } catch {
    return 0
  }
}

/** O que a OS do turno `turnId` deixou nas pastas de entrega desde que abriu. */
export async function entregasDe($: EngineInterface, turnId: string): Promise<string[]> {
  try {
    const os = (await read($, oficina)).ordens.find(candidata => candidata.turnId === turnId)
    const raiz = (await read($, workspace))?.raiz
    if (os?.desfecho !== 'bancada' || raiz === undefined) return []
    return await procurarEntregas($, raiz, os.inicio)
  } catch {
    return []
  }
}

/**
 * O que apareceu ou mudou nas pastas de entrega desde `desde`, relativo à
 * pasta do negócio. Fora: pastas ocultas, node_modules, temporários. À prova
 * de erro e com limite: uma pasta que não dá pra ler fica de fora.
 */
async function procurarEntregas($: EngineInterface, raiz: string, desde: number): Promise<string[]> {
  const achados: string[] = []
  const fila: { relativa: string; nivel: number }[] = PASTAS_DE_ENTREGA.map(pasta => ({ relativa: pasta, nivel: 1 }))
  let listadas = 0
  const base = normalizar(raiz).replace(/\/+$/, '')
  while (fila.length > 0 && listadas < PROCURA_PASTAS) {
    const { relativa, nivel } = fila.shift()!
    listadas += 1
    let entradas: Awaited<ReturnType<EngineInterface['fs']['list']>>
    try {
      entradas = await $.fs.list(`${base}/${relativa}`)
    } catch {
      continue
    }
    for (const entrada of entradas) {
      if (entrada.name.startsWith('.') || entrada.name === 'node_modules' || entrada.isLink) continue
      const caminho = `${relativa}/${entrada.name}`
      if (entrada.kind === 'dir') {
        if (nivel < PROCURA_PROFUNDIDADE) fila.push({ relativa: caminho, nivel: nivel + 1 })
      } else if (entrada.kind === 'file' && entrada.mtimeMs >= desde && !TEMPORARIO.test(entrada.name)) {
        achados.push(caminho)
      }
    }
  }
  return achados.sort()
}
