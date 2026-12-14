// As regras do vigia da pasta, sem `vscode`: o que fica de fora, de quem é o arquivo que apareceu
// e como uma rajada de mudanças vira um lote só. O `VigiaDaPasta` (src/vigia.ts) liga isto ao
// observador de arquivos do editor; os testes usam direto.
//
// Por quê: o que um comando gera (as imagens do carrossel, saídas de um `node render.js`) não
// passa por ferramenta de escrita, então o parser não relata. Durante a execução o host observa a
// pasta do negócio e relata como `{ tipo: 'arquivo', origem: 'pasta' }` o que apareceu ou mudou.
import type { EventoExecucao, Execucao } from '../shared/protocolo'

export type AcaoNaPasta = 'criado' | 'editado' | 'apagado'

/** Quantos arquivos da pasta uma execução relata, no máximo (um `npm install` não vira mil linhas). */
export const MAX_DA_PASTA = 100

/** Pastas que nunca entram, em qualquer nível. */
const PASTAS_DE_FORA = new Set(['node_modules', '__pycache__'])

/** Arquivos temporários: de editor, de download, de gravação atômica. */
const TEMPORARIO = [
  /~$/, // backup do vim/emacs
  /^~\$/, // trava do Office
  /^#.*#$/, // emacs
  /\.(tmp|temp|swp|swo|swx|part|partial|crdownload|download|lock|bak)$/i,
  /^\d+$/, // o 4913 do vim
  /\.tmp[.-]/i, // escrita atômica: arquivo.tmp.123, arquivo.tmp-abc
  /^thumbs\.db$/i,
  /^desktop\.ini$/i,
]

/** Separadores do Windows viram `/`, sem `./` nem barra no começo ou no fim. */
export function normalizar(relativo: string): string {
  return relativo.replace(/\\/g, '/').replace(/^\.\/+/, '').replace(/^\/+|\/+$/g, '')
}

/**
 * Fica de fora do que foi entregue: `.git`, `node_modules`, qualquer pasta ou arquivo oculto
 * (começa com ponto: `.claude`, `.vscode`, `.DS_Store`) e arquivos temporários. O caminho é
 * relativo à raiz do negócio; caminho que sai da raiz também fica de fora.
 */
export function foraDaEntrega(relativo: string): boolean {
  const c = normalizar(relativo)
  if (c === '' || c === '..' || c.startsWith('../') || /^[a-z]:/i.test(c)) return true
  const partes = c.split('/')
  for (const parte of partes) {
    if (parte === '' || parte.startsWith('.')) return true
    if (PASTAS_DE_FORA.has(parte.toLowerCase())) return true
  }
  const nome = partes[partes.length - 1] ?? ''
  return TEMPORARIO.some(r => r.test(nome))
}

/** A pasta de um caminho relativo ('' = a raiz). */
export function pastaDe(relativo: string): string {
  const c = normalizar(relativo)
  const i = c.lastIndexOf('/')
  return i < 0 ? '' : c.slice(0, i)
}

/** As pastas onde a execução já escreveu (pelos eventos `arquivo`, de qualquer origem). */
export function pastasEscritas(eventos: readonly EventoExecucao[]): Set<string> {
  const pastas = new Set<string>()
  for (const e of eventos) if (e.tipo === 'arquivo' && e.acao !== 'apagado') pastas.add(pastaDe(e.caminho))
  return pastas
}

/**
 * De qual execução rodando é o arquivo que mudou. A que já escreveu naquela pasta; se mais de uma
 * escreveu, a que começou por último entre elas. Sem pista nenhuma, a que começou por último.
 */
export function donoDoArquivo(
  relativo: string,
  rodando: readonly Pick<Execucao, 'id' | 'inicio' | 'eventos'>[],
): string | undefined {
  if (rodando.length === 0) return undefined
  const pasta = pastaDe(relativo)
  // No empate (duas começaram no mesmo milissegundo), vale a que veio depois na lista: a lista
  // vem na ordem em que começaram.
  const ultimaDe = (lista: readonly Pick<Execucao, 'id' | 'inicio' | 'eventos'>[]) =>
    lista.reduce((a, b) => (b.inicio >= a.inicio ? b : a))
  const comPista = rodando.filter(e => pastasEscritas(e.eventos).has(pasta))
  return ultimaDe(comPista.length > 0 ? comPista : rodando).id
}

/** Se o arquivo está, agora, no que a execução entregou (o último evento dele não é 'apagado'). */
export function jaEntregue(eventos: readonly EventoExecucao[], relativo: string): boolean {
  const c = normalizar(relativo)
  let dentro = false
  for (const e of eventos) {
    if (e.tipo !== 'arquivo' || normalizar(e.caminho) !== c) continue
    dentro = e.acao !== 'apagado'
  }
  return dentro
}

/**
 * O evento que a mudança na pasta vira pra essa execução, ou nada. Criado ou editado entra se
 * ainda não está no que ela entregou (o que a ferramenta já relatou não se repete); apagado só
 * entra se estava (o temporário que nunca foi relatado não vira linha).
 */
export function eventoDaPasta(
  eventos: readonly EventoExecucao[],
  relativo: string,
  acao: AcaoNaPasta,
): EventoExecucao | undefined {
  const caminho = normalizar(relativo)
  const estava = jaEntregue(eventos, caminho)
  if (acao === 'apagado') return estava ? { tipo: 'arquivo', caminho, acao, origem: 'pasta' } : undefined
  return estava ? undefined : { tipo: 'arquivo', caminho, acao, origem: 'pasta' }
}

/** Quantos eventos da pasta a execução já tem. */
export function contarDaPasta(eventos: readonly EventoExecucao[]): number {
  let n = 0
  for (const e of eventos) if (e.tipo === 'arquivo' && e.origem === 'pasta') n++
  return n
}

/** Duas mudanças seguidas no mesmo arquivo, dentro da mesma rajada, viram uma (ou nenhuma). */
export function juntarAcoes(antes: AcaoNaPasta | undefined, depois: AcaoNaPasta): AcaoNaPasta | undefined {
  if (antes === undefined) return depois
  if (antes === 'criado') return depois === 'apagado' ? undefined : 'criado' // nasceu e morreu na rajada
  if (antes === 'apagado') return depois === 'apagado' ? 'apagado' : 'editado' // gravação atômica
  return depois === 'apagado' ? 'apagado' : 'editado'
}

export type Relogio = {
  agendar(fn: () => void, ms: number): unknown
  cancelar(marca: unknown): void
}

const RELOGIO_PADRAO: Relogio = {
  agendar: (fn, ms) => setTimeout(fn, ms),
  cancelar: marca => clearTimeout(marca as ReturnType<typeof setTimeout>),
}

/**
 * Junta as mudanças que chegam em rajada (um script grava seis imagens de uma vez) e solta o lote
 * quando a pasta fica quieta por `quietoMs`, ou no máximo `maximoMs` depois da primeira mudança.
 * `soltar()` entrega o que tem na hora (antes do fim da execução).
 */
export class Juntador {
  private pendentes = new Map<string, AcaoNaPasta>()
  private quieto: unknown
  private teto: unknown

  constructor(
    private readonly aoSoltar: (lote: ReadonlyMap<string, AcaoNaPasta>) => void,
    private readonly quietoMs = 600,
    private readonly maximoMs = 2000,
    private readonly relogio: Relogio = RELOGIO_PADRAO,
  ) {}

  get pendente(): number {
    return this.pendentes.size
  }

  anotar(relativo: string, acao: AcaoNaPasta): void {
    const caminho = normalizar(relativo)
    const junta = juntarAcoes(this.pendentes.get(caminho), acao)
    if (junta === undefined) this.pendentes.delete(caminho)
    else this.pendentes.set(caminho, junta)
    if (this.quieto !== undefined) this.relogio.cancelar(this.quieto)
    this.quieto = this.relogio.agendar(() => this.soltar(), this.quietoMs)
    if (this.teto === undefined) this.teto = this.relogio.agendar(() => this.soltar(), this.maximoMs)
  }

  soltar(): void {
    this.parar()
    if (this.pendentes.size === 0) return
    const lote = this.pendentes
    this.pendentes = new Map()
    this.aoSoltar(lote)
  }

  /** Esquece o que estava pendente, sem soltar. */
  descartar(): void {
    this.parar()
    this.pendentes.clear()
  }

  private parar(): void {
    if (this.quieto !== undefined) this.relogio.cancelar(this.quieto)
    if (this.teto !== undefined) this.relogio.cancelar(this.teto)
    this.quieto = undefined
    this.teto = undefined
  }
}
