// As derivações puras da oficina: tudo que a interface calcula a partir do estado, sem DOM e sem
// React. Número da OS, verbo conjugado, passos da leitura, rastro, pose do Mazy, qual OS manda no
// aparelho, tempos e o resto. Testado em tests/oficina.spec.ts; todos os componentes leem daqui.
import type { AgenteInfo, Estado, EventoExecucao, Execucao, MazyosArquivo, ParaExtensao, Skill } from '../src/shared/protocolo'
import { numeroSeguinte, textoDaOS } from '../src/shared/protocolo'
import { contar, entenderFalha, entreguesDa, erroDa, estadoConjugado, paneEmPortugues, linhaDoPedido, maiuscula, motivoDoVoltou, palavraDaParada, relogio, relogioFalado, numeroDa, numerosDerivados, textoDaOSDe, verboDa } from '../src/shared/contas'

export { textoDaOS, numeroSeguinte }
// As contas que a barra de status e o título da aba também fazem moram em src/shared/contas.ts
// (uma regra só pros dois lados); daqui elas continuam saindo com o mesmo nome.
export { contar, entenderFalha, entreguesDa, erroDa, estadoConjugado, paneEmPortugues, linhaDoPedido, maiuscula, motivoDoVoltou, palavraDaParada, relogio, relogioFalado, numeroDa, numerosDerivados, textoDaOSDe, verboDa }

const SEG = 1000
const MIN = 60 * SEG
const HORA = 60 * MIN
const DIA = 24 * HORA

/* ───────────────────────── a OS ───────────────────────── */

/** A próxima OS da oficina: a seguinte da mais recente; sem pedido nenhum, 001. */
export function proximoNumero(execucoes: readonly Execucao[]): number {
  const ultima = execucoes[0]
  return ultima === undefined ? 1 : numeroSeguinte(numeroDa(ultima, execucoes))
}

/* ───────────────────────── o verbo ───────────────────────── */

/** A palavra impressa no chaveiro (cabe em 64 px): só o verbo, sem o complemento. */
export function palavraDoChaveiro(execucao: Pick<Execucao, 'skill' | 'estado'>, skills: readonly Skill[]): string {
  if (execucao.estado === 'erro') return 'pane'
  if (execucao.estado === 'cancelado') return 'parada'
  return estadoConjugado(execucao, skills).split(' ')[0] ?? ''
}

/** O nome do pedido: o rótulo da skill, ou a primeira linha do que a pessoa escreveu. */
export function tituloDoPedido(execucao: Pick<Execucao, 'skill' | 'pedido'>, skills: readonly Skill[]): string {
  if (execucao.skill !== undefined) return skills.find(s => s.nome === execucao.skill)?.rotulo ?? execucao.skill
  const linha = execucao.pedido.trim().split('\n')[0]?.trim() ?? ''
  return linha === '' ? 'Serviço avulso' : linha
}

/* ───────────────────────── os passos e a leitura ───────────────────────── */

export type TipoPasso = 'inicio' | 'agora' | 'fala' | 'leu' | 'escreveu' | 'rodou' | 'erro' | 'aviso' | 'parou'

/** Um passo do pedido, na ordem em que aconteceu. `tempoMs` é desde o início (quando se sabe). */
export type Passo = {
  chave: string
  tipo: TipoPasso
  texto: string
  tempoMs?: number
  /** Na ferramenta: que tipo de ferramenta é (no passo de agora, a que roda). No erro do fim, não tem. */
  de?: 'leu' | 'escreveu' | 'rodou' | 'erro'
  /** A ferramenta não fechou: o pedido acabou (parou, voltou) com ela ainda rodando. */
  interrompido?: boolean
}
export type LinhaDaLeitura = Passo | { chave: string; tipo: 'pausa'; texto: string }

type Ferramenta = Extract<EventoExecucao, { tipo: 'ferramenta' }>

/** Leitura, escrita ou outra coisa, pelo nome da ferramenta e pelo resumo. */
export function tipoDaFerramenta(f: Pick<Ferramenta, 'nome' | 'resumo' | 'estado'>): 'leu' | 'escreveu' | 'rodou' | 'erro' {
  if (f.estado === 'erro') return 'erro'
  if (/^(read|grep|glob|ls|list|search|find|view|web_?fetch|web_?search|read_file|list_dir)/i.test(f.nome) || /^(Leu|Lendo|Procurou|Procurando|Abriu)\b/.test(f.resumo))
    return 'leu'
  if (/^(write|edit|multi_?edit|notebook_?edit|apply_?patch|create|write_file|replace)/i.test(f.nome) || /^(Escreveu|Escrevendo|Editou|Editando|Criou|Criando)\b/.test(f.resumo))
    return 'escreveu'
  return 'rodou'
}

const compactar = (t: string): string => t.replace(/\s+/g, ' ').trim()

/** O texto sem as marcas de Markdown, numa linha: é o que a leitura imprime da fala do agente. */
export function textoDeFala(texto: string, maximo = 280): string {
  const semMarcas = texto
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  // título e item de lista não têm ponto: na linha corrida, a quebra vira ponto
  const plano = compactar(
    semMarcas
      .split('\n')
      .map(l => l.trim())
      .filter(l => l !== '')
      .reduce((junto, l) => (junto === '' ? l : /[.!?:;,…]$/.test(junto) ? `${junto} ${l}` : `${junto}. ${l}`), ''),
  )
  if (plano.length <= maximo) return plano
  const corte = plano.slice(0, maximo - 1)
  const espaco = corte.lastIndexOf(' ')
  return `${(espaco > maximo * 0.6 ? corte.slice(0, espaco) : corte).replace(/[\s,.;:]+$/, '')}…`
}

/**
 * Os passos do pedido, na ordem em que aconteceram. Textos seguidos viram uma fala; ferramenta
 * com o mesmo id é um passo só (o estado mais novo); arquivos não viram linha (caem nas peças prontas).
 * Pronto, a fala que é a própria resposta sai da leitura (a resposta tem o lugar dela).
 * `tempos[i]` é quando o evento i chegou, em ms desde o início (a interface anota ao vivo).
 */
export function passosDa(execucao: Execucao, tempos: readonly (number | undefined)[] = [], quem?: string): Passo[] {
  const passos: Passo[] = []
  const porId = new Map<string, number>()
  const rodando = execucao.estado === 'rodando'
  execucao.eventos.forEach((ev, i) => {
    const tempoMs = tempos[i]
    const ultimo = passos[passos.length - 1]
    switch (ev.tipo) {
      case 'inicio':
        passos.push({ chave: `i${i}`, tipo: 'inicio', texto: `OS aberta${quem ? ` no motor ${quem}` : ''}`, tempoMs: tempoMs ?? 0 })
        return
      case 'texto':
        if (ultimo?.tipo === 'fala' && ultimo.chave.startsWith('f')) ultimo.texto += ev.texto
        else passos.push({ chave: `f${i}`, tipo: 'fala', texto: ev.texto, tempoMs })
        return
      case 'ferramenta': {
        const de = tipoDaFerramenta(ev)
        const tipo = rodando && ev.estado === 'rodando' ? 'agora' : de
        const interrompido = !rodando && ev.estado === 'rodando' ? true : undefined
        const j = porId.get(ev.id)
        if (j !== undefined) {
          const antes = passos[j]
          if (antes) passos[j] = { ...antes, tipo, de, texto: ev.resumo, interrompido }
        } else {
          porId.set(ev.id, passos.length)
          passos.push({ chave: `t${ev.id}`, tipo, de, texto: ev.resumo, tempoMs, interrompido })
        }
        return
      }
      case 'aviso':
        passos.push({ chave: `a${i}`, tipo: 'aviso', texto: ev.texto, tempoMs })
        return
      case 'fim':
        if (ev.status === 'erro') passos.push({ chave: `x${i}`, tipo: 'erro', texto: ev.erro ? `Deu pane: ${ev.erro}` : 'Deu pane.', tempoMs })
        if (ev.status === 'cancelado') passos.push({ chave: `p${i}`, tipo: 'parou', texto: palavraDaParada(execucao), tempoMs })
        return
      case 'arquivo':
        return
    }
  })
  // a resposta não se repete na leitura
  const resposta = execucao.resposta ? compactar(execucao.resposta) : ''
  const filtrados = passos.filter((p, k) => {
    if (p.tipo !== 'fala' || resposta === '') return true
    const t = compactar(p.texto)
    if (t === resposta) return false
    const ultimaFala = !passos.slice(k + 1).some(q => q.tipo === 'fala')
    return !(ultimaFala && !rodando && (resposta.includes(t) || t.includes(resposta)))
  })
  return filtrados.map(p => (p.tipo === 'fala' ? { ...p, texto: textoDeFala(p.texto) } : p))
}

/**
 * Os passos que contam: a definição única de "passo", a mesma no visor ("passo 6"), no cancelar
 * ("para no passo 6"), no parou ("cortada no passo 6") e na plaqueta. Fica de fora o que não é
 * trabalho: o pedido recebido, o "parou" e o "não saiu" do fim.
 */
export function passosContados(execucao: Execucao, tempos?: readonly (number | undefined)[], quem?: string): Passo[] {
  return passosDa(execucao, tempos, quem).filter(p => p.tipo !== 'inicio' && p.tipo !== 'parou' && !(p.tipo === 'erro' && p.de === undefined))
}

/** A conta da plaqueta: cada passo contado cai numa parcela só, e o total é a soma delas. */
export type ContaDosPassos = {
  total: number
  leituras: number
  escritas: number
  comandos: number
  falas: number
  avisos: number
  /** Ferramenta que voltou com erro. */
  erros: number
  /** Ferramenta que não fechou: o pedido acabou com ela rodando (a escrita pela metade não é escrita). */
  interrompidos: number
}

export function contaDosPassos(execucao: Execucao): ContaDosPassos {
  const conta: ContaDosPassos = { total: 0, leituras: 0, escritas: 0, comandos: 0, falas: 0, avisos: 0, erros: 0, interrompidos: 0 }
  for (const p of passosContados(execucao)) {
    conta.total++
    const tipo = p.tipo === 'agora' ? (p.de ?? 'rodou') : p.tipo
    if (p.interrompido) conta.interrompidos++
    else if (tipo === 'leu') conta.leituras++
    else if (tipo === 'escreveu') conta.escritas++
    else if (tipo === 'rodou') conta.comandos++
    else if (tipo === 'fala') conta.falas++
    else if (tipo === 'aviso') conta.avisos++
    else conta.erros++
  }
  return conta
}

/* ───────────────────────── a parada ───────────────────────── */

// palavraDaParada mora em src/shared/contas.ts (a barra de status diz a mesma coisa).

/* ───────────────────────── os nomes da casa ───────────────────────── */

/**
 * Troca, num texto da leitura ou do visor, o caminho de um arquivo conhecido pelo nome dele na casa:
 * `_memoria/empresa.md` vira "a planta: Empresa" e `skills/carrossel/...` vira "as instruções:
 * Carrossel". O resto fica como veio (quem desenha decide se mostra o caminho ou só o nome).
 */
export function textoDaCasa(texto: string, arquivos: readonly Pick<MazyosArquivo, 'caminho' | 'rotulo'>[], skills: readonly Pick<Skill, 'nome' | 'rotulo'>[]): string {
  let saida = texto
  for (const a of arquivos) {
    const caminho = a.caminho.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    saida = saida.replace(new RegExp(`(?:[^\\s(]*[\\\\/])?${caminho}(?![\\w.-])`, 'g'), `a planta: ${a.rotulo}`)
  }
  return saida.replace(/(?:[^\s(]*[\\/])?skills[\\/]([\w-]+)(?:[\\/][^\s,;:)]*)?/g, (inteiro, nome: string) => {
    const skill = skills.find(s => s.nome === nome)
    return skill ? `as instruções: ${skill.rotulo}` : inteiro
  })
}

/** "7 segundos depois", "2 minutos depois": a elipse do tempo na leitura. */
export function textoDaPausa(ms: number): string {
  const s = Math.round(ms / SEG)
  if (s < 60) return `${s} segundos depois`
  const m = Math.round(s / 60)
  return m === 1 ? '1 minuto depois' : `${m} minutos depois`
}

/** As linhas da leitura, o mais novo no alto, com a pausa entre dois passos com mais de 5 s. */
export function linhasDaLeitura(passos: readonly Passo[], pausaMinimaMs = 5 * SEG): LinhaDaLeitura[] {
  const saida: LinhaDaLeitura[] = []
  for (let i = passos.length - 1; i >= 0; i--) {
    const p = passos[i]
    if (!p) continue
    saida.push(p)
    const antes = passos[i - 1]
    if (antes?.tempoMs !== undefined && p.tempoMs !== undefined && p.tempoMs - antes.tempoMs > pausaMinimaMs) {
      saida.push({ chave: `pausa-${p.chave}`, tipo: 'pausa', texto: textoDaPausa(p.tempoMs - antes.tempoMs) })
    }
  }
  return saida
}

/** O passo de agora (o mais novo), pra linha do visor. */
export function passoDeAgora(passos: readonly Passo[]): Passo | undefined {
  return passos[passos.length - 1]
}

/* ───────────────────────── o rastro ───────────────────────── */

/** Um traço por evento: l leu, f falou, e escreveu ou rodou, a arquivo entregue, x erro. */
export type Traco = 'l' | 'f' | 'e' | 'a' | 'x'

/** O rastro da OS, desenhado dos eventos reais (os últimos `maximo`). */
export function rastroDa(execucao: Pick<Execucao, 'eventos'>, maximo = 16): Traco[] {
  const tracos: Traco[] = []
  const vistos = new Map<string, number>()
  for (const ev of execucao.eventos) {
    if (ev.tipo === 'texto') {
      if (tracos[tracos.length - 1] !== 'f') tracos.push('f')
    } else if (ev.tipo === 'ferramenta') {
      const t = tipoDaFerramenta(ev)
      const traco: Traco = t === 'leu' ? 'l' : t === 'erro' ? 'x' : 'e'
      const j = vistos.get(ev.id)
      if (j !== undefined) tracos[j] = traco
      else {
        vistos.set(ev.id, tracos.length)
        tracos.push(traco)
      }
    } else if (ev.tipo === 'arquivo' && ev.acao !== 'apagado') tracos.push('a')
    else if (ev.tipo === 'fim' && ev.status === 'erro') tracos.push('x')
  }
  return tracos.slice(-maximo)
}

/* ───────────────────────── o Mazy ───────────────────────── */

export type Pose = 'mestre' | 'bancada' | 'pronto' | 'pane'

export type MomentoDoMazy =
  | 'livre'
  | 'rodando'
  | 'chamada'
  | 'pronto'
  | 'voltou'
  | 'cancelado'
  | 'porta'

/**
 * Qual pose em cada momento (DECISAO-OFICINA §14): o mestre de braços cruzados na bancada livre,
 * com o campo em foco, no parado e na oficina fechada; debruçado na bancada enquanto a OS está nela;
 * com a peça nas mãos na chamada do pronto e no pronto do console; limpando a mão no pano na pane.
 * `campoComFoco` não troca mais de pose (o mestre já está atento); fica pra quem quiser reagir.
 */
export function poseDoMazy(momento: MomentoDoMazy, _campoComFoco = false): Pose {
  if (momento === 'rodando') return 'bancada'
  if (momento === 'chamada' || momento === 'pronto') return 'pronto'
  if (momento === 'voltou') return 'pane'
  return 'mestre'
}

/* ───────────────────────── o painel ───────────────────────── */

export type MomentoDoPainel = 'carregando' | 'sem-pasta' | 'fechada' | 'livre' | 'rodando' | 'chamada'

/** O momento do painel: quem manda nele agora. `chamada` é o id da OS sendo chamada. */
export function momentoDoPainel(estado: Estado | null, chamada: string | null): MomentoDoPainel {
  if (estado === null) return 'carregando'
  if (estado.workspace.raiz === null) return 'sem-pasta'
  if (!estado.workspace.instalado) return 'fechada'
  if (chamada !== null && estado.execucoes.some(e => e.id === chamada)) return 'chamada'
  return estado.execucoes.some(e => e.estado === 'rodando') ? 'rodando' : 'livre'
}

/**
 * Com mais de um pedido rodando, o visor mostra o mais antigo (é a OS que vai ser chamada
 * primeiro, como numa oficina de verdade); os outros ficam no quadro.
 */
export function pedidoDoVisor(execucoes: readonly Execucao[]): Execucao | undefined {
  let escolhido: Execucao | undefined
  for (const e of execucoes) if (e.estado === 'rodando' && (escolhido === undefined || e.inicio < escolhido.inicio)) escolhido = e
  return escolhido
}

/** A execução que acabou de terminar bem (estava rodando antes, agora está ok): a que vai ser chamada. */
export function terminouAgora(antes: ReadonlyMap<string, Execucao['estado']>, agora: readonly Execucao[]): Execucao | undefined {
  return agora.find(e => e.estado === 'ok' && antes.get(e.id) === 'rodando')
}

/** Todas as que acabaram de terminar bem, na ordem em que vão ser chamadas (a mais antiga primeiro). */
export function terminaramAgora(antes: ReadonlyMap<string, Execucao['estado']>, agora: readonly Execucao[]): Execucao[] {
  return agora.filter(e => e.estado === 'ok' && antes.get(e.id) === 'rodando').sort((a, b) => (a.fim ?? a.inicio) - (b.fim ?? b.inicio))
}

/** Um pedido que voltou (ou parou) fica no visor até alguém dispensar, por no máximo meia hora. */
export const DESFECHO_MS = 30 * 60_000

/**
 * O desfecho que o visor do painel mostra em vez de descansar. Pronto e ainda não visto (`aRetirar`:
 * os ids chamados que ninguém foi buscar): fica até a pessoa abrir, dispensar, ou mandar outro pedido
 * (um pedido que começou depois que ele saiu); com dois, o mais antigo primeiro. Senão, o último
 * pedido, se voltou ou parou há menos de meia hora e ninguém dispensou.
 */
export function desfechoDoPainel(execucoes: readonly Execucao[], agora: number, dispensado: string | null, aRetirar: readonly string[]): Execucao | undefined {
  const maisNovo = execucoes.reduce((m, e) => Math.max(m, e.inicio), 0)
  const prontos = execucoes
    .filter(e => e.estado === 'ok' && aRetirar.includes(e.id) && e.fim !== undefined && maisNovo <= e.fim)
    .sort((a, b) => (a.fim ?? 0) - (b.fim ?? 0))
  if (prontos[0]) return prontos[0]
  const ultima = execucoes[0]
  if (!ultima || ultima.fim === undefined || dispensado === ultima.id) return undefined
  if (ultima.estado !== 'erro' && ultima.estado !== 'cancelado') return undefined
  return agora - ultima.fim < DESFECHO_MS ? ultima : undefined
}

/** A foto dos estados, pra comparar no próximo render com `terminouAgora`. */
export function fotoDosEstados(execucoes: readonly Execucao[]): Map<string, Execucao['estado']> {
  return new Map(execucoes.map(e => [e.id, e.estado]))
}

/** A cor da luz (LED e olhos do letreiro) pelo estado do pedido do visor. */
export type Luz = 'apagado' | 'laranja' | 'verde' | 'vermelho' | 'cinza'
export function luzDo(estado: Execucao['estado'] | undefined): Luz {
  if (estado === 'rodando') return 'laranja'
  if (estado === 'ok') return 'verde'
  if (estado === 'erro') return 'vermelho'
  if (estado === 'cancelado') return 'cinza'
  return 'apagado'
}

/* ───────────────────────── tempo ───────────────────────── */

/** Quanto o pedido levou (ou leva até agora). */
export function duracaoDa(e: Execucao, agora: number): number | undefined {
  if (e.estado === 'rodando') return Math.max(0, agora - e.inicio)
  if (e.fim !== undefined) return Math.max(0, e.fim - e.inicio)
  const fim = [...e.eventos].reverse().find(ev => ev.tipo === 'fim')
  return fim?.tipo === 'fim' && fim.duracaoMs !== undefined ? fim.duracaoMs : undefined
}

/** O "quando" curto do chaveiro: "0:22" rodando; depois "agora", "3 min", "3 h", "ontem", "2 dias". */
export function quandoCurto(e: Execucao, agora: number): string {
  if (e.estado === 'rodando') return relogio(agora - e.inicio)
  const d = Math.max(0, agora - (e.fim ?? e.inicio))
  if (d < MIN) return 'agora'
  if (d < HORA) return `${Math.round(d / MIN)} min`
  if (d < DIA) return `${Math.round(d / HORA)} h`
  if (d < 2 * DIA) return 'ontem'
  return `${Math.floor(d / DIA)} dias`
}

/** O "quando" por extenso, pro leitor de tela e pra chaveiro deitado: "há 3 horas", "ontem". */
export function quandoLongo(e: Execucao, agora: number): string {
  if (e.estado === 'rodando') return `há ${relogio(agora - e.inicio)}`
  const d = Math.max(0, agora - (e.fim ?? e.inicio))
  if (d < MIN) return 'agora há pouco'
  if (d < HORA) {
    const m = Math.round(d / MIN)
    return m === 1 ? 'há 1 minuto' : `há ${m} minutos`
  }
  if (d < DIA) {
    const h = Math.round(d / HORA)
    return h === 1 ? 'há 1 hora' : `há ${h} horas`
  }
  if (d < 2 * DIA) return 'ontem'
  return `há ${Math.floor(d / DIA)} dias`
}

/** "há 3 h", "ontem": o curto da chaveiro deitado do console. */
export function quandoMedio(e: Execucao, agora: number): string {
  const curto = quandoCurto(e, agora)
  return curto === 'ontem' || curto === 'agora' || e.estado === 'rodando' ? curto : `há ${curto}`
}

const formatoHora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
/** "19:21". */
export function horaDoDia(ms: number): string {
  return formatoHora.format(ms)
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
/** "11 nov". */
export function dataCurta(ms: number): string {
  const d = new Date(ms)
  return `${d.getDate()} ${MESES[d.getMonth()] ?? ''}`
}

/** "9 nov, 22:45": o dia e a hora na chapa (a leitura, a plaqueta, o carimbo), um formato só. */
export function momentoImpresso(ms: number): string {
  return `${dataCurta(ms)}, ${horaDoDia(ms)}`
}

function mesmoDia(a: number, b: number): boolean {
  const x = new Date(a)
  const y = new Date(b)
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate()
}

/**
 * O intervalo da OS na chapa: "9 nov, 22:45 a 22:47". Começou e acabou no mesmo minuto, uma
 * hora só ("9 nov, 22:45": o tempo já está na linha de baixo); virou o dia, o dia aparece no fim.
 */
export function intervaloImpresso(inicio: number, fim: number | undefined): string {
  if (fim === undefined || horaDoDia(fim) === horaDoDia(inicio) && mesmoDia(inicio, fim)) return momentoImpresso(inicio)
  return `${momentoImpresso(inicio)} a ${mesmoDia(inicio, fim) ? horaDoDia(fim) : momentoImpresso(fim)}`
}

/** Quando foi, dito com o dia quando não foi hoje: "às 23:00", "ontem, às 23:00", "em 7 nov". */
export function quandoFoi(ms: number, agora: number): string {
  if (mesmoDia(ms, agora)) return `às ${horaDoDia(ms)}`
  if (mesmoDia(ms, agora - DIA)) return `ontem, às ${horaDoDia(ms)}`
  return `em ${dataCurta(ms)}`
}

/* ───────────────────────── números e palavras ───────────────────────── */

/** "US$ 0,61". */
export function dolares(valor: number): string {
  return `US$ ${valor.toFixed(2).replace('.', ',')}`
}

/**
 * Como o pedido é cobrado: o que o host gravou no começo (`cobranca`) ou, em execução antiga sem o
 * campo, como a conta do agente está ligada agora. Sem saber, nada.
 */
export function cobrancaDa(execucao: Pick<Execucao, 'cobranca'>, agente: Pick<AgenteInfo, 'auth'> | undefined): Execucao['cobranca'] {
  if (execucao.cobranca !== undefined) return execucao.cobranca
  if (agente?.auth.estado !== 'conectado') return undefined
  return agente.auth.metodo
}

/**
 * O custo como a pessoa deve ler. `plano`: está na assinatura, não sai valor nenhum. `chave`: o
 * valor é a estimativa do que saiu da chave. `estimado`: tem valor, mas não se sabe quem paga.
 * Sem valor e sem plano, nada (a linha não existe).
 */
export type Custo = { tipo: 'plano' } | { tipo: 'chave' | 'estimado'; valor: string }

export function custoDa(execucao: Execucao, agente: Pick<AgenteInfo, 'auth'> | undefined): Custo | undefined {
  const cobranca = cobrancaDa(execucao, agente)
  if (cobranca === 'assinatura') return { tipo: 'plano' }
  const fim = [...execucao.eventos].reverse().find(e => e.tipo === 'fim')
  const usd = execucao.custoUsd ?? (fim?.tipo === 'fim' ? fim.custoUsd : undefined)
  if (usd === undefined) return undefined
  return { tipo: cobranca === 'chave' ? 'chave' : 'estimado', valor: dolares(usd) }
}

/* ───────────────────────── arquivos entregues ───────────────────────── */

/** Só o nome do arquivo. */
export function nomeDoArquivo(caminho: string): string {
  return caminho.split(/[\\/]/).filter(Boolean).pop() ?? caminho
}

/** A pasta comum dos arquivos, com a barra no fim: "saidas/carrossel-fermentacao/". */
export function pastaComum(caminhos: readonly string[]): string {
  if (caminhos.length === 0) return ''
  const partes = caminhos.map(c => c.split('/').slice(0, -1))
  const primeira = partes[0] ?? []
  let n = 0
  while (n < primeira.length && partes.every(p => p[n] === primeira[n])) n++
  return n === 0 ? '' : `${primeira.slice(0, n).join('/')}/`
}

/** "saidas/carrossel/" → "carrossel": a pasta como a pessoa vê no Finder, sem barra. */
export function nomeDaPasta(caminho: string): string {
  return caminho.replace(/\/+$/, '').split('/').pop() ?? caminho
}

/** Reticência no meio do caminho, nunca no nome: "saidas/…/slides.html". */
export function caminhoCurto(caminho: string, maximo = 32): string {
  if (caminho.length <= maximo) return caminho
  const partes = caminho.split('/')
  const nome = partes.pop() ?? caminho
  const primeira = partes[0]
  if (primeira === undefined || partes.length === 0) return nome
  const curto = `${primeira}/…/${nome}`
  return curto.length < caminho.length ? curto : nome
}

/** Troca, dentro de um texto da leitura, cada caminho comprido pela versão curta. */
export function encurtarCaminhos(texto: string, maximo = 32): string {
  return texto.replace(/(?:[\w.-]+\/){2,}[\w.-]+/g, c => caminhoCurto(c, maximo))
}

export type TipoDoPacote = 'Imagem' | 'Página' | 'Texto' | 'Planilha' | 'Arquivo'

/** O que é o arquivo, pra pessoa: "Imagem", "Página", "Texto", "Planilha". */
export function tipoDoPacote(caminho: string): TipoDoPacote {
  const ext = /\.([a-z0-9]+)$/i.exec(caminho)?.[1]?.toLowerCase() ?? ''
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'].includes(ext)) return 'Imagem'
  if (ext === 'html' || ext === 'htm') return 'Página'
  if (['md', 'markdown', 'txt', 'doc', 'docx', 'pdf'].includes(ext)) return 'Texto'
  if (['csv', 'tsv', 'xlsx', 'xls', 'ods'].includes(ext)) return 'Planilha'
  return 'Arquivo'
}

/** A prévia de verdade (URI da webview) de uma imagem entregue; nada se não é imagem ou não há pasta. */
export function previaDe(caminho: string, raizUri: string | undefined): string | undefined {
  // só caminho de dentro da pasta: nada absoluto, nada com esquema, nada que sobe com ..
  if (raizUri === undefined || tipoDoPacote(caminho) !== 'Imagem' || /^([a-z]+:|\/|~)/i.test(caminho) || caminho.split(/[\\/]/).includes('..')) return undefined
  const base = raizUri.endsWith('/') ? raizUri : `${raizUri}/`
  return base + caminho.split('/').map(encodeURIComponent).join('/')
}

/* ───────────────────────── a plaqueta ───────────────────────── */

export type Plaqueta = { ferramentas: number; falas: number; arquivos: number; custoUsd?: number; inicio: number; fim?: number }

export function plaquetaDa(execucao: Execucao): Plaqueta {
  const ids = new Set<string>()
  let falas = 0
  let anteriorTexto = false
  for (const e of execucao.eventos) {
    if (e.tipo === 'ferramenta') ids.add(e.id)
    if (e.tipo === 'texto' && !anteriorTexto) falas++
    anteriorTexto = e.tipo === 'texto'
  }
  const fim = [...execucao.eventos].reverse().find(e => e.tipo === 'fim')
  const custoUsd = execucao.custoUsd ?? (fim?.tipo === 'fim' ? fim.custoUsd : undefined)
  return { ferramentas: ids.size, falas, arquivos: entreguesDa(execucao).length, custoUsd, inicio: execucao.inicio, fim: execucao.fim }
}

/* ───────────────────────── a busca das ferramentas ───────────────────────── */

/** Outras palavras que a pessoa usa pra procurar cada ferramenta (sem acento, sem pontuação). */
export const PALAVRAS_DA_BUSCA: Record<string, string> = {
  carrossel: 'post instagram insta slides',
  'aprovar-post': 'post instagram insta revisar',
  'publicar-tema': 'post conteudo blog',
  seo: 'google busca palavras chave',
  'email-profissional': 'email mail correio',
  'responder-avaliacoes': 'avaliacao review google meu negocio estrelas',
  'anuncio-google': 'anuncio ads campanha google',
  'relatorio-ads': 'anuncio ads campanha relatorio meta facebook',
  'prospecta-maps': 'cliente maps google prospeccao',
  'analisar-dados': 'planilha csv excel dados',
  salvar: 'github backup git',
}

/** Sem acento, em minúscula, e as palavras: "E-mail profissional" vira ["e", "mail", "profissional"]. */
function palavrasDe(texto: string): string[] {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/**
 * A busca das ferramentas: sem acento e sem pontuação ("email" acha "E-mail"), cada palavra da busca
 * tem que aparecer (em qualquer ordem: "post instagram" acha o Carrossel), com os sinônimos do ferramenta.
 */
export function ferramentaCasaComABusca(skill: Pick<Skill, 'nome' | 'rotulo' | 'descricao' | 'verbo' | 'exemplo'>, busca: string, grupo = ''): boolean {
  const termos = busca
    .split(/\s+/)
    .map(t => palavrasDe(t).join(''))
    .filter(Boolean)
  if (termos.length === 0) return true
  const palavras = palavrasDe(`${skill.rotulo} ${skill.descricao} ${skill.verbo.fazer} ${skill.exemplo ?? ''} ${grupo} ${PALAVRAS_DA_BUSCA[skill.nome] ?? ''}`)
  const espacado = palavras.join(' ')
  const junto = palavras.join('')
  return termos.every(t => espacado.includes(t) || junto.includes(t))
}

/* ───────────────────────── a planta lida ───────────────────────── */

export type Lido = { chave: MazyosArquivo['chave']; rotulo: string; caminho: string; situacao: 'lido' | 'branco' | 'nao-abriu'; tempoMs?: number }

/** O que o pedido já leu da planta: lido (e quando), em branco, ou ainda não abriu. */
export function lidoDaPlanta(execucao: Execucao, arquivos: readonly MazyosArquivo[], tempos: readonly (number | undefined)[] = []): Lido[] {
  return arquivos.map(a => {
    const nome = nomeDoArquivo(a.caminho)
    const i = execucao.eventos.findIndex(ev => ev.tipo === 'ferramenta' && (ev.resumo.includes(a.caminho) || ev.resumo.includes(nome)))
    const base = { chave: a.chave, rotulo: a.rotulo, caminho: a.caminho }
    if (!a.preenchido) return { ...base, situacao: 'branco' as const }
    if (i < 0) return { ...base, situacao: 'nao-abriu' as const }
    return { ...base, situacao: 'lido' as const, tempoMs: tempos[i] }
  })
}

/* ───────────────────────── quem faz ───────────────────────── */

export type Situacao = 'conectado' | 'chave' | 'desconectado' | 'sem-cli' | 'verificando'

/** A situação do agente como a oficina diz: conectado, por chave, desconectado, sem CLI, verificando. */
export function situacaoDoAgente(a: AgenteInfo): Situacao {
  if (!a.instalado || a.auth.estado === 'ausente') return 'sem-cli'
  if (a.auth.estado === 'verificando') return 'verificando'
  if (a.auth.estado === 'conectado') return a.auth.metodo === 'chave' ? 'chave' : 'conectado'
  return 'desconectado'
}

/** O programa instalado: Claude Code, Codex, Antigravity CLI (o host chama o último de "Antigravity"). */
export function programaDe(a: Pick<AgenteInfo, 'id' | 'nome'>): string {
  return a.id === 'antigravity' && !/cli/i.test(a.nome) ? `${a.nome} CLI` : a.nome
}

/** A tecla da plaqueta da OS: Mandar, ou o que falta pra poder mandar (o pedido digitado espera). */
export type TeclaDeAbrirOS =
  | { tipo: 'mandar' }
  | { tipo: 'verificando'; rotulo: string }
  | { tipo: 'resolver'; rotulo: string; mensagem: ParaExtensao }

export function teclaDeAbrirOS(agente: AgenteInfo | undefined): TeclaDeAbrirOS {
  if (agente === undefined) return { tipo: 'verificando', rotulo: 'Escolhe o motor' }
  const s = situacaoDoAgente(agente)
  if (s === 'sem-cli') return { tipo: 'resolver', rotulo: `Instalar o ${programaDe(agente)}`, mensagem: { tipo: 'instalarAgente', agente: agente.id } }
  if (s === 'desconectado') {
    const rotulo = agente.id === 'antigravity' ? 'Entrar com o Google pra abrir a OS' : `Entrar no ${agente.marca} pra abrir a OS`
    return { tipo: 'resolver', rotulo, mensagem: { tipo: 'entrar', agente: agente.id } }
  }
  if (s === 'verificando') return { tipo: 'verificando', rotulo: 'Conferindo a conta' }
  return { tipo: 'mandar' }
}

/** O nome curto do modelo: "Opus" (de "Opus, o mais capaz"); sem modelo, nada. */
export function modeloCurto(agente: AgenteInfo | undefined, modelo: string | null | undefined): string | undefined {
  if (!modelo || agente === undefined) return undefined
  const rotulo = agente.modelos.find(m => m.id === modelo)?.rotulo ?? modelo
  return rotulo.split(',')[0]?.trim()
}

/** O id cru de um modelo ("gpt-5.5-codex", "claude-opus-5-5"): nunca é manchete. */
export function ehIdCru(texto: string): boolean {
  return /^[a-z0-9.]+-[a-z0-9.-]+$/.test(texto)
}

/**
 * "Claude Opus 5.5" a partir do id que o CLI devolve ("claude-opus-5-5"), ou o rótulo da lista.
 * Id cru sem rótulo ("gpt-5.5-codex") não vira nome: quem chama mostra só a marca, e o id fica no
 * texto do CLI, do jeito que veio.
 */
export function nomeDoModelo(agente: AgenteInfo | undefined, modelo: string | undefined): string | undefined {
  // "padrão" não é nome de modelo: quem não escolheu vê só a marca
  if (!modelo || /^(padr[aã]o|default)$/i.test(modelo)) return undefined
  const daLista = agente?.modelos.find(m => m.id === modelo)?.rotulo
  if (daLista) return daLista.split(',')[0]?.trim()
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d+))?/.exec(modelo)
  if (m) return `Claude ${maiuscula(m[1] ?? '')} ${m[2]}${m[3] ? `.${m[3]}` : ''}`
  return ehIdCru(modelo) ? undefined : modelo
}

/* ───────────────────────── quando não saiu ───────────────────────── */

/** O texto que ainda está chegando, enquanto roda (a resposta sendo escrita depois do último passo). */
export function respostaChegando(execucao: Execucao): string {
  if (execucao.estado !== 'rodando') return ''
  let texto = ''
  for (const ev of execucao.eventos) {
    if (ev.tipo === 'texto') texto += ev.texto
    else if (ev.tipo === 'ferramenta' || ev.tipo === 'arquivo') texto = ''
  }
  return texto
}
