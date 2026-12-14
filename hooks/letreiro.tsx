// O que todo mundo vê, com o painel aberto ou não: a linha de status embaixo do
// prompt, a linha que anima enquanto o motor trabalha, a linha que fecha o
// turno e a dica do prompt. Cada uma diz uma coisa só:
//
//   linha que anima   OS 048 montando o carrossel…   (o serviço; o tempo é do engine)
//   linha de status   OS 048 lendo _memoria/empresa.md   (o passo de agora)
//   linha de fim       OS 048  Pronto, pode buscar · montou o carrossel · 0:31 · 6 imagens em saidas/carrossel/
//   dica do prompt     Mais algum ajuste? · ? mostra os atalhos
//
// A linha de fim leva o aparelho em miniatura: o vidro escuro com o número no
// LED da cor do estado. É a marca que fica no histórico da conversa.

import type { Elements, EngineInterface, Timer } from 'claude-code'

import type { MazyosOficina, MazyosOS, MazyosWorkspace } from '../types'
import { LED, TINTA_VIDRO_FRACA, VIDRO } from './aparelho'
import { arquivoVigiado, lerWorkspace } from './memoria'
import { encurtar } from './regua'
import {
  CHAMADA_MS,
  guardarWorkspace,
  lerOficina,
  luzDe,
  momento,
  mudarOficina,
  workspaceGuardado,
} from './oficina'
import {
  ATUALIZADO,
  cartaz,
  comoParou,
  entrega,
  explicacaoDaPane,
  nomeDoNegocio,
  numeroDaOS,
  textoDaOS,
  verboDe,
} from './voz'

/** Quantas colunas do foco cabem na linha de status, depois do nome. */
const FOCO_NA_LINHA = 48

/** A dica de repouso do engine; só ela, sem pílula nenhuma, cede a linha pra voz da oficina. */
export const DICA_DO_MOTOR = '? for shortcuts'

type Texto = Elements['terminal']['Text']

/** O aparelho em miniatura: o vidro escuro, "OS" pintado e o número no LED do estado. */
export function chipDaOS(Text: Texto, os: MazyosOS, comOS = true) {
  return (
    <Text backgroundColor={VIDRO} weight="bold">
      {comOS ? <Text color={TINTA_VIDRO_FRACA}> OS</Text> : ''}
      <Text color={LED[luzDe(os)]}>{` ${numeroDaOS(os.numero)} `}</Text>
    </Text>
  )
}

/**
 * O fim de uma OS em três partes, o mesmo na linha de fim de turno e acima do
 * prompt: o estado, a cor dele e o que houve.
 */
export function fimDe(os: MazyosOS, tempo: string): { estado: string; cor: string | undefined; detalhe: string } {
  const verbo = verboDe(os)
  const juntar = (partes: (string | null)[]) => partes.filter(parte => parte !== null && parte !== '').join(' · ')
  if (os.desfecho === 'pronto') {
    return { estado: 'Pronto, pode buscar', cor: 'success', detalhe: juntar([verbo.fez, entrega(os.arquivos), tempo]) }
  }
  if (os.desfecho === 'esperando') {
    return { estado: 'Esperando a sua resposta', cor: undefined, detalhe: juntar([verbo.fazendo, tempo]) }
  }
  if (os.desfecho === 'pane') {
    return { estado: 'Deu pane', cor: 'error', detalhe: juntar([explicacaoDaPane(os, 'minuscula'), tempo]) }
  }
  if (os.desfecho === 'parado') {
    const ondeParou = os.motivo === 'usuario' ? verbo.fazendo : null
    return { estado: comoParou(os), cor: undefined, detalhe: juntar([ondeParou, tempo]) }
  }
  return { estado: 'Na bancada', cor: undefined, detalhe: verbo.fazendo }
}

/**
 * A linha de status, sem a assinatura do plugin (o engine põe). A linha curta
 * da OS é a mesma da barra de status da extensão: `OS 048 montou o carrossel`.
 * Undefined: sem linha.
 */
export function textoDeStatus(ws: MazyosWorkspace, o: MazyosOficina, agora: number): string | undefined {
  if (!ws.instalado) return undefined
  const m = momento(o, agora)
  // Na bancada, a linha mostra o passo de agora: o serviço já está na linha que anima.
  if (m.tipo === 'bancada') return `${textoDaOS(m.os.numero)} ${m.os.passo ?? verboDe(m.os).fazendo}`
  if (m.tipo === 'esperando') return `${textoDaOS(m.os.numero)} esperando a sua resposta`
  if (m.tipo === 'chamada') {
    const os = textoDaOS(m.os.numero)
    if (m.os.desfecho === 'pronto') return `${os} ${verboDe(m.os).fez}`
    if (m.os.desfecho === 'pane') return `${os} deu pane`
    return `${os} parada`
  }
  const nome = cartaz(nomeDoNegocio(ws))
  // O foco inteiro mora no painel; aqui, até onde a linha costuma caber, cortado na palavra.
  return ws.foco !== null ? `${nome} · foco: ${encurtar(ws.foco, FOCO_NA_LINHA)}` : nome
}

/**
 * A palavra da linha que anima numa conversa solta, numa pasta da oficina: em
 * português, pelo que o turno está fazendo. O "(12s · esc to interrupt)" que o
 * engine põe depois não é do mod e fica como está.
 */
export function palavraDaConversa(modo: string): string {
  switch (modo) {
    case 'requesting':
      return 'Chamando o motor'
    case 'responding':
      return 'Respondendo'
    case 'tool-use':
      return 'Conferindo'
    case 'tool-input':
      return 'Pegando a ferramenta'
    default:
      return 'Pensando'
  }
}

/** A fala da dica do prompt: a primeira vez, depois de uma OS, ou esperando a resposta. */
export function falaDaDica(o: MazyosOficina): string {
  const fala =
    o.ordens.length === 0
      ? 'Qual é o serviço?'
      : o.ordens[0]?.desfecho === 'esperando'
        ? 'Esperando a sua resposta'
        : 'Mais algum ajuste?'
  return `${fala} · ? mostra os atalhos`
}

/** A linha de fim de uma OS: o aparelho em miniatura, o estado em palavra e o que houve. */
export function linhaDeFim(Text: Texto, os: MazyosOS, tempo: string) {
  const fim = fimDe(os, tempo)
  return (
    <Text wrap="truncate-end">
      {chipDaOS(Text, os)}
      <Text color={fim.cor} dimColor={fim.cor === undefined} weight="bold">
        {` ${fim.estado}`}
      </Text>
      {fim.detalhe !== '' ? <Text dimColor>{` · ${fim.detalhe}`}</Text> : ''}
    </Text>
  )
}

/** A linha de fim de uma conversa solta: discreta, em português, com a duração que o engine mediu. */
export function linhaDaConversa(Text: Texto, tempo: string) {
  return <Text dimColor wrap="truncate-end">{`O Claude respondeu · ${tempo}`}</Text>
}

// ---------------------------------------------------------------------------
// A linha de status no estado
// ---------------------------------------------------------------------------

/** Escreve a linha de status a partir do workspace e da oficina. À prova de erro: é só exibição. */
export async function atualizarStatus($: EngineInterface, comLinha: boolean): Promise<void> {
  try {
    const ws = await workspaceGuardado($)
    if (!comLinha || ws === null) {
      $.ui.status(undefined)
      return
    }
    $.ui.status(textoDeStatus(ws, await lerOficina($), await $.clock.now()))
  } catch {
    // a linha fica como estava
  }
}

/** Relê o workspace, guarda em `$.state` (o painel redesenha) e atualiza a linha de status. */
export async function recarregar($: EngineInterface, comLinha: boolean, raiz?: string): Promise<MazyosWorkspace> {
  const atual = await workspaceGuardado($)
  const base = raiz ?? atual?.raiz ?? (await $.session.root())
  const novo = await lerWorkspace($, base)
  await guardarWorkspace($, () => novo)
  await atualizarStatus($, comLinha)
  return novo
}

/** Depois de uma escrita que deu certo num arquivo vigiado: relê, avisa e pede o contexto de novo. */
export async function aposEditar(
  $: EngineInterface,
  caminho: string,
  ran: { deny?: string; isError?: boolean },
  comLinha: boolean,
): Promise<void> {
  if (ran.deny !== undefined || ran.isError === true) return
  const ws = await workspaceGuardado($)
  const raiz = ws?.raiz ?? (await $.session.root())
  const vigiado = arquivoVigiado(raiz, caminho)
  if (vigiado === undefined) return
  const novo = await recarregar($, comLinha, raiz)
  $.ui.invalidate('prompt.context')
  const aviso = ATUALIZADO[vigiado.toLowerCase()] ?? `${vigiado} atualizado.`
  $.ui.toast(novo.instalado ? `${aviso} Vale a partir do próximo serviço.` : aviso)
}

/**
 * O aparelho chama a OS por alguns segundos e depois descansa. Cancela a
 * chamada anterior e devolve o timer desta, que apaga a chamada pelo relógio.
 */
export async function chamarOS($: EngineInterface, comLinha: boolean, anterior: Timer | undefined): Promise<Timer> {
  await atualizarStatus($, comLinha)
  if (anterior !== undefined) anterior.cancel()
  return $.clock.after(CHAMADA_MS, () => {
    void (async () => {
      try {
        const agora = await $.clock.now()
        await mudarOficina($, atual =>
          atual.chamadaAte !== 0 && atual.chamadaAte <= agora ? { ...atual, chamadaAte: 0 } : atual,
        )
        await atualizarStatus($, comLinha)
      } catch {
        // a chamada se apaga na próxima OS
      }
    })()
  })
}
