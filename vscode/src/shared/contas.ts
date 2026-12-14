// As contas que o host e a interface fazem em comum: a OS derivada, o verbo conjugado, o
// relógio, os arquivos entregues, o erro. Uma regra só pros dois lados, pra barra de status, o
// título da aba do console e a oficina nunca dizerem números diferentes. Copiadas de
// `webview/oficina.ts` (a fonte de verdade até ele passar a importar daqui).
// Este arquivo é importado dos dois lados: nada de `vscode`, `node:*` ou DOM aqui.
import type { Execucao, MazyosChave, Skill, Verbo } from './protocolo'
import { numeroSeguinte, textoDaOS, VERBO_LIVRE } from './protocolo'

const SEG = 1000

/* ───────────────────────── a planta ───────────────────────── */

/**
 * O nome de cada folha da planta da casa, o mesmo em toda tela: o painel, o console, a barra de
 * status, a abertura e o mock (Folha 1 a Folha 4; a capa é o negócio). O host manda este nome como
 * `rotulo` do arquivo: o nome do arquivo (`empresa.md`) só aparece onde a pessoa abre o arquivo.
 * O mod do terminal tem a mesma tabela em `hooks/voz.ts` (`NOME`); o teste de guarda compara.
 */
export const NOME_DA_FOLHA: Record<MazyosChave, string> = {
  empresa: 'Empresa',
  preferencias: 'Preferências e tom',
  estrategia: 'Estratégia e foco',
  design: 'Identidade visual',
}

/* ───────────────────────── a OS ───────────────────────── */

/**
 * A numero de cada execução, pelo id. Quem tem `numero` (dada pelo host) usa a sua; quem não tem
 * (histórico de antes da OS) ganha a seguinte da anterior, na ordem em que foi feita.
 * A lista vem como o host manda: a mais recente primeiro.
 */
export function numerosDerivados(execucoes: readonly Execucao[]): Map<string, number> {
  const saida = new Map<string, number>()
  let anterior: number | undefined
  for (const e of [...execucoes].reverse()) {
    const numero = typeof e.numero === 'number' ? e.numero : numeroSeguinte(anterior)
    saida.set(e.id, numero)
    anterior = numero
  }
  return saida
}

/** A numero de uma execução (a do host ou a derivada pela ordem). */
export function numeroDa(execucao: Execucao, execucoes: readonly Execucao[]): number {
  if (typeof execucao.numero === 'number') return execucao.numero
  return numerosDerivados(execucoes.some(e => e.id === execucao.id) ? execucoes : [execucao, ...execucoes]).get(execucao.id) ?? 1
}

/** "048": a OS com três dígitos. */
export function textoDaOSDe(execucao: Execucao, execucoes: readonly Execucao[]): string {
  return textoDaOS(numeroDa(execucao, execucoes))
}

/* ───────────────────────── o verbo ───────────────────────── */

/** O verbo da execução: o da ferramenta, ou o do serviço sem ferramenta (trabalhando no serviço, entregou o serviço). */
export function verboDa(execucao: Pick<Execucao, 'skill'>, skills: readonly Skill[]): Verbo {
  if (execucao.skill === undefined) return VERBO_LIVRE
  return skills.find(s => s.nome === execucao.skill)?.verbo ?? VERBO_LIVRE
}

/** Primeira letra maiúscula: "montando o carrossel" vira "Montando o carrossel". */
export function maiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** O estado no tempo do verbo: "montando o carrossel", "montou o carrossel", "deu pane", "parada". */
export function estadoConjugado(execucao: Pick<Execucao, 'skill' | 'estado'>, skills: readonly Skill[]): string {
  const v = verboDa(execucao, skills)
  switch (execucao.estado) {
    case 'rodando':
      return v.fazendo
    case 'ok':
      return v.fez
    case 'erro':
      return 'deu pane'
    case 'cancelado':
      return 'parada'
  }
}

/**
 * A linha curta de uma OS (barra de status, linha de status do terminal, título da aba):
 * "OS 048 montando o carrossel", "OS 048 montou o carrossel", "OS 048 deu pane", "OS 048 parada".
 */
export function linhaDoPedido(execucao: Execucao, execucoes: readonly Execucao[], skills: readonly Skill[]): string {
  return `OS ${textoDaOSDe(execucao, execucoes)} ${estadoConjugado(execucao, skills)}`
}

/** O complemento do verbo com o artigo ("o relatório"), ou "o serviço" quando não há. */
function complemento(v: Verbo): string {
  const resto = v.fazer.split(' ').slice(1).join(' ')
  return /^(o|a|os|as)\s/.test(resto) ? resto : 'o serviço'
}

/** O motivo da pane, com a preposição certa: "Deu pane no relatório", "Deu pane na campanha". */
export function motivoDoVoltou(execucao: Pick<Execucao, 'skill'>, skills: readonly Skill[]): string {
  const c = complemento(verboDa(execucao, skills))
  const contraido = c.replace(/^(os|as|o|a) /, (_, artigo: string) => `n${artigo} `)
  return `Deu pane ${contraido}`
}

/* ───────────────────────── a pane, em português ───────────────────────── */

export type Falha = { tipo: 'modelo' | 'conta' | 'limite' | 'outro'; explicacao: string }

/** Lê a mensagem do CLI e diz em português o que houve e o que dá pra fazer. */
export function entenderFalha(mensagem: string, marca: string): Falha {
  if (/model.*(not supported|unsupported|not found|not available|does not exist)|invalid model|unknown model/i.test(mensagem))
    return { tipo: 'modelo', explicacao: `O modelo escolhido não funciona com a conta conectada no ${marca}. Escolhe outro e tenta de novo.` }
  if (/auth|not logged|log ?in|unauthori[sz]ed|\b401\b|api key|credential/i.test(mensagem))
    return { tipo: 'conta', explicacao: `O ${marca} não reconheceu a sua conta. Entra de novo e tenta outra vez.` }
  if (/rate.?limit|quota|\b429\b|usage limit|limite/i.test(mensagem))
    return { tipo: 'limite', explicacao: `A conta do ${marca} bateu o limite de uso. Deixa esfriar um pouco ou troca de motor.` }
  return { tipo: 'outro', explicacao: `O motor ${marca} parou no meio do serviço. O que ele respondeu tá aqui embaixo, do jeito que veio.` }
}

/**
 * A pane numa frase curta, pra fala do Mazy e pra dica da barra ("O GPT não aceitou esse modelo com
 * essa conta."). O texto do motor, do jeito que veio, fica no console.
 */
export function paneEmPortugues(execucao: Pick<Execucao, 'skill' | 'eventos'>, marca: string, skills: readonly Skill[]): string {
  const tipo = entenderFalha(erroDa(execucao) ?? '', marca).tipo
  if (tipo === 'modelo') return `O ${marca} não aceitou esse modelo com essa conta.`
  if (tipo === 'conta') return `O ${marca} não reconheceu a sua conta.`
  if (tipo === 'limite') return `A conta do ${marca} bateu o limite de uso.`
  return `${motivoDoVoltou(execucao, skills)}: o motor ${marca} parou no meio do serviço.`
}

/* ───────────────────────── a parada ───────────────────────── */

/**
 * Quem parou a OS, dito sem acusar ninguém quando não se sabe: "Parada por você" (a pessoa),
 * "Parou quando o editor fechou" (o editor), ou só "Parada" (execução de antes do campo). A OS é
 * feminina: toda frase que fala dela concorda com ela.
 */
export function palavraDaParada(execucao: Pick<Execucao, 'parada'>): string {
  if (execucao.parada === 'usuario') return 'Parada por você'
  if (execucao.parada === 'encerrado') return 'Parou quando o editor fechou'
  return 'Parada'
}

/* ───────────────────────── tempo ───────────────────────── */

/** "0:22", "12:07", "75:03": o relógio do aparelho, do chaveiro e da barra de status. */
export function relogio(ms: number): string {
  const s = Math.max(0, Math.floor(ms / SEG))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "22 segundos", "1 minuto e 4 segundos": o relógio dito em voz alta. */
export function relogioFalado(ms: number): string {
  const s = Math.max(0, Math.floor(ms / SEG))
  const m = Math.floor(s / 60)
  const r = s % 60
  const seg = r === 1 ? '1 segundo' : `${r} segundos`
  if (m === 0) return seg
  const min = m === 1 ? '1 minuto' : `${m} minutos`
  return r === 0 ? min : `${min} e ${seg}`
}

/* ───────────────────────── números e arquivos ───────────────────────── */

/** "1 arquivo", "4 arquivos". */
export function contar(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`
}

/** Os arquivos que o pedido criou ou editou, sem repetir, na ordem em que caíram. Apagado sai. */
export function entreguesDa(execucao: Pick<Execucao, 'eventos'>): string[] {
  const vistos: string[] = []
  for (const e of execucao.eventos) {
    if (e.tipo !== 'arquivo') continue
    const i = vistos.indexOf(e.caminho)
    if (e.acao === 'apagado') {
      if (i >= 0) vistos.splice(i, 1)
    } else if (i < 0) vistos.push(e.caminho)
  }
  return vistos
}

/** A mensagem de erro do pedido (a do `fim`), se houver. */
export function erroDa(execucao: Pick<Execucao, 'eventos'>): string | undefined {
  const fim = [...execucao.eventos].reverse().find(e => e.tipo === 'fim')
  return fim?.tipo === 'fim' ? fim.erro : undefined
}

/* ───────────────────────── a aba do console ───────────────────────── */

/** O título da aba quando não tem pedido aberto. */
export const TITULO_DO_CONSOLE = 'Console do Mazy'

/**
 * O título da aba do console: a linha curta da OS aberta ("OS 048 montando o carrossel", "OS 048
 * montou o carrossel", "OS 048 deu pane", "OS 048 parada"), a mesma da barra de status. Sem OS
 * aberta, "Console do Mazy".
 */
export function tituloDoConsole(
  execucao: Execucao | undefined,
  execucoes: readonly Execucao[],
  skills: readonly Skill[],
): string {
  if (execucao === undefined) return TITULO_DO_CONSOLE
  return linhaDoPedido(execucao, execucoes, skills)
}
