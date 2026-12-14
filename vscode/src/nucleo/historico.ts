// O histórico das execuções sem `vscode`: a OS da oficina (o contador por pasta) e a
// compactação do que vai pro `workspaceState`. O `ExecucaoManager` usa; os testes também.
import type { EventoExecucao, Execucao } from '../shared/protocolo'
import { numeroSeguinte } from '../shared/protocolo'

/** Onde o contador da OS mora no `workspaceState` (que já é um por pasta). */
export const CHAVE_NUMERO = 'mazyos.os'
/**
 * Migração: antes da oficina, o contador morava em `mazyos.senha` e cada execução guardada trazia
 * o número no campo `senha`. Lidos uma vez e regravados com os nomes novos.
 */
export const CHAVE_DE_ANTES = 'mazyos.senha'
const CAMPO_DE_ANTES = 'senha'

/** A execução guardada antes da oficina, com o número no campo antigo, ganha o campo novo. */
export function migrarNumero(e: Execucao): Execucao {
  const antigo = (e as Record<string, unknown>)[CAMPO_DE_ANTES]
  if (typeof e.numero === 'number' || typeof antigo !== 'number') return e
  const { [CAMPO_DE_ANTES]: _fora, ...resto } = e as Execucao & Record<string, unknown>
  return { ...(resto as Execucao), numero: antigo }
}

/** O pedaço do `vscode.Memento` que o contador usa: dá pra testar com um objeto qualquer. */
export type Guarda = {
  get<T>(chave: string): T | undefined
  update(chave: string, valor: unknown): PromiseLike<void>
}

/** Junta eventos de texto consecutivos (os deltas do Antigravity, por exemplo). */
export function juntarTextos(eventos: readonly EventoExecucao[]): EventoExecucao[] {
  const saida: EventoExecucao[] = []
  for (const evento of eventos) {
    const anterior = saida[saida.length - 1]
    if (evento.tipo === 'texto' && anterior?.tipo === 'texto') {
      saida[saida.length - 1] = { tipo: 'texto', texto: anterior.texto + evento.texto }
    } else {
      saida.push(evento)
    }
  }
  return saida
}

/** Corta a lista no máximo pedido, mantendo o `inicio` e o fim da execução. */
export function limitar(eventos: EventoExecucao[], maximo: number): EventoExecucao[] {
  if (eventos.length <= maximo) return eventos
  const inicio = eventos[0]?.tipo === 'inicio' ? [eventos[0]] : []
  const cortados = eventos.length - maximo + 1
  return [
    ...inicio,
    { tipo: 'aviso', texto: `${cortados} eventos mais antigos foram resumidos.` },
    ...eventos.slice(-(maximo - inicio.length - 1)),
  ]
}

/** O que vai pro armazém: as `maximo` mais recentes, com os eventos juntados e cortados. A numero fica. */
export function compactarHistorico(execucoes: readonly Execucao[], maximo: number, maxEventos: number): Execucao[] {
  return execucoes.slice(0, maximo).map(e => ({
    ...e,
    eventos: limitar(juntarTextos(e.eventos), maxEventos),
  }))
}

/** A numero de antes: de 999 a 1 e, antes do 001, o 999. */
function numeroAnterior(numero: number): number {
  return numero <= 1 || numero > 999 ? 999 : numero - 1
}

/**
 * Dá numero a quem não tem (o histórico de antes da OS). A lista vem como o manager guarda: a
 * mais recente primeiro. As sem numero mais novas que a mais nova numerada continuam de `ultima`
 * (ou da maior numero que existe), da mais antiga pra mais nova. As mais antigas que ela numeram
 * pra trás a partir da menor número que existe, pra nenhum chaveiro velho ficar com número maior que
 * um pedido mais novo. Devolve a lista nova e a última numero dada (o contador).
 */
export function atribuirNumeros(
  execucoes: readonly Execucao[],
  ultima: number | undefined,
): { execucoes: Execucao[]; ultima: number | undefined } {
  execucoes = execucoes.map(migrarNumero)
  const dadas = execucoes.flatMap(e => (typeof e.numero === 'number' ? [e.numero] : []))
  let atual = ultima
  // Sem contador guardado, parte da maior numero que já existe no histórico.
  if (atual === undefined && dadas.length > 0) atual = Math.max(...dadas)
  const maisNova = execucoes.findIndex(e => typeof e.numero === 'number')
  const saida = [...execucoes]
  // As mais novas que a mais nova numerada (ou todas, sem nenhuma numerada): pra frente.
  const ate = maisNova < 0 ? saida.length : maisNova
  for (let i = ate - 1; i >= 0; i--) {
    const e = saida[i]!
    atual = numeroSeguinte(atual)
    saida[i] = { ...e, numero: atual }
  }
  // As mais antigas que ela: pra trás, da mais nova pra mais antiga.
  if (maisNova >= 0) {
    let antes = Math.min(...dadas)
    for (let i = maisNova + 1; i < saida.length; i++) {
      const e = saida[i]!
      if (typeof e.numero === 'number') continue
      antes = numeroAnterior(antes)
      saida[i] = { ...e, numero: antes }
    }
  }
  return { execucoes: saida, ultima: atual }
}

/** O contador de OS da oficina, guardado no `workspaceState` da pasta. */
export class ContadorDeOS {
  private ultimaDada: number | undefined

  constructor(private readonly guarda: Guarda) {
    const salva = guarda.get<number>(CHAVE_NUMERO) ?? guarda.get<number>(CHAVE_DE_ANTES)
    this.ultimaDada = typeof salva === 'number' && salva >= 1 && salva <= 999 ? salva : undefined
  }

  /** O último número dado nesta pasta (undefined antes do primeiro pedido). */
  get ultima(): number | undefined {
    return this.ultimaDada
  }

  /** Acerta o contador sem dar número novo (depois de numerar o histórico antigo). */
  acertar(ultima: number | undefined): void {
    if (ultima === undefined || ultima === this.ultimaDada) return
    this.ultimaDada = ultima
    void this.gravar()
  }

  /** A próxima OS: 001 a 999 e volta pro 001. Grava na hora. */
  proxima(): number {
    this.ultimaDada = numeroSeguinte(this.ultimaDada)
    void this.gravar()
    return this.ultimaDada
  }

  private async gravar(): Promise<void> {
    try {
      await this.guarda.update(CHAVE_NUMERO, this.ultimaDada)
    } catch {
      // o contador é conveniência: falhar ao gravar não pode parar um pedido
    }
  }
}
