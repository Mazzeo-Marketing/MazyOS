// Cria e acompanha as execuções ("tarefas") dos agentes, avisa os ouvintes (painel,
// console, barra de status) e guarda o histórico no `workspaceState`.
import { randomBytes } from 'node:crypto'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

import * as vscode from 'vscode'

import { executarAgente } from './agentes/processo'
import { atribuirNumeros, compactarHistorico, ContadorDeOS, limitar } from './nucleo/historico'
import { type AcaoNaPasta, contarDaPasta, donoDoArquivo, eventoDaPasta, foraDaEntrega, MAX_DA_PASTA, normalizar } from './nucleo/vigia'
import type { Parser, SpecProcesso } from './agentes/tipos'
import type { AgenteId, EventoExecucao, Execucao, ParaWebview } from './shared/protocolo'
import { MARCAS } from './shared/protocolo'
import { type AoSoltar, type Vigia, VigiaDaPasta } from './vigia'

const CHAVE_HISTORICO = 'mazyos.execucoes'
const MAX_HISTORICO = 20
const MAX_EVENTOS_GUARDADOS = 200
const MAX_EVENTOS_MEMORIA = 3000

/** O que o host devolve pra uma execução poder começar. */
export type Preparo = {
  spec: SpecProcesso
  parser: Parser
  cwd: string
  env: NodeJS.ProcessEnv
}

export type DadosExecucao = {
  agente: AgenteId
  modelo?: string
  skill?: string
  pedido: string
  /** Sessão do CLI a retomar (continuação). */
  sessao?: string
  /** A execução que esta continua (o 'continuar' do console). */
  continuaDe?: string
  /** Como a conta do agente está ligada agora: plano ou chave. */
  cobranca?: Execucao['cobranca']
  /** A pasta do negócio, pro vigia relatar o que um comando gerar nela. */
  pasta?: string
}

type Viva = { execucao: Execucao; controle: AbortController; parada?: Execucao['parada'] }

/** Por quanto tempo um arquivo que o próprio MazyOS gravou não conta como entregue. */
const PROPRIO_MS = 10_000

function novoId(): string {
  return randomBytes(4).toString('hex')
}

// Mantido aqui pra quem já importava daqui.
export { juntarTextos } from './nucleo/historico'

/** Nome de arquivo seguro a partir de um texto livre. */
export function slug(texto: string, maximo = 40): string {
  const s = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maximo)
    .replace(/-+$/g, '')
  return s === '' ? 'servico' : s
}

function dataLocal(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/**
 * Quanto tempo depois do fim o arquivo que o observador avisa atrasado ainda é da OS que saiu. Um
 * pouco mais que a folga do vigia (`FOLGA_DO_FIM_MS`), pra o lote dessa folga ainda achar a dona.
 */
export const DEPOIS_DO_FIM_MS = 1500

export class ExecucaoManager implements vscode.Disposable {
  private execucoes: Execucao[] = []
  private readonly vivas = new Map<string, Viva>()
  private readonly ouvintes = new Set<(mensagem: ParaWebview) => void>()
  /** O número da OS: em ordem, por pasta (o `workspaceState` já é da pasta). */
  private readonly numeros: ContadorDeOS
  /** Observa a pasta do negócio enquanto tem execução rodando. */
  private readonly vigia: Vigia
  /** O que o próprio MazyOS gravou na pasta (caminho relativo → até quando ignorar). */
  private readonly proprios = new Map<string, number>()
  /** As execuções que já bateram no limite de arquivos da pasta (o aviso sai uma vez). */
  private readonly lotadas = new Set<string>()
  /**
   * As que acabaram de sair da bancada: o arquivo que o observador avisa com atraso (o PNG que um
   * script gravou logo antes do fim) ainda é delas por `DEPOIS_DO_FIM_MS`.
   */
  private recentes: Execucao[] = []

  constructor(
    private readonly armazem: vscode.Memento,
    criarVigia: (aoSoltar: AoSoltar) => Vigia = aoSoltar => new VigiaDaPasta(aoSoltar),
  ) {
    this.numeros = new ContadorDeOS(armazem)
    this.vigia = criarVigia(lote => this.daPasta(lote))
    const guardadas = armazem.get<Execucao[]>(CHAVE_HISTORICO, [])
    const lidas: Execucao[] = Array.isArray(guardadas)
      ? guardadas.map((e): Execucao =>
          e.estado === 'rodando'
            ? {
                ...e,
                estado: 'cancelado',
                parada: 'encerrado',
                fim: e.fim ?? Date.now(),
                eventos: [...e.eventos, { tipo: 'aviso', texto: 'Interrompida quando o editor fechou.' }],
              }
            : e,
        )
      : []
    // O histórico de antes da OS ganha número pela ordem, continuando o contador.
    const numeradas = atribuirNumeros(lidas, this.numeros.ultima)
    this.execucoes = numeradas.execucoes
    this.numeros.acertar(numeradas.ultima)
  }

  /** Recebe `execucao` e `evento`. Devolve a função que desliga o ouvinte. */
  ouvir(ouvinte: (mensagem: ParaWebview) => void): vscode.Disposable {
    this.ouvintes.add(ouvinte)
    return new vscode.Disposable(() => this.ouvintes.delete(ouvinte))
  }

  private emitir(mensagem: ParaWebview): void {
    for (const ouvinte of this.ouvintes) {
      try {
        ouvinte(mensagem)
      } catch {
        // ouvinte com defeito não para a execução
      }
    }
  }

  /** As mais recentes primeiro. */
  lista(): Execucao[] {
    return this.execucoes.slice(0, MAX_HISTORICO)
  }

  buscar(id: string): Execucao | undefined {
    return this.execucoes.find(e => e.id === id)
  }

  /** A execução rodando mais recente, se houver. */
  emAndamento(): Execucao | undefined {
    return this.execucoes.find(e => e.estado === 'rodando')
  }

  /** Começa uma execução. `preparar` monta o processo; erro nele vira `fim` com erro. */
  iniciar(dados: DadosExecucao, preparar: (execucao: Execucao) => Promise<Preparo>): Execucao {
    const execucao: Execucao = {
      id: novoId(),
      numero: this.numeros.proxima(),
      agente: dados.agente,
      modelo: dados.modelo,
      skill: dados.skill,
      pedido: dados.pedido,
      inicio: Date.now(),
      estado: 'rodando',
      eventos: [],
      sessao: dados.sessao,
      ...(dados.cobranca !== undefined ? { cobranca: dados.cobranca } : {}),
      ...(dados.continuaDe !== undefined ? { continuaDe: dados.continuaDe } : {}),
    }
    const controle = new AbortController()
    this.execucoes.unshift(execucao)
    this.vivas.set(execucao.id, { execucao, controle })
    this.emitir({ tipo: 'execucao', execucao })
    void this.persistir()
    let vigiando = false
    if (dados.pasta !== undefined) {
      try {
        this.vigia.ligar(dados.pasta)
        vigiando = true
      } catch {
        // sem o vigia, o pedido roda igual: só o que a ferramenta relatar entra
      }
    }

    void (async () => {
      try {
        const preparo = await preparar(execucao)
        if (controle.signal.aborted) {
          this.registrar(execucao, { tipo: 'fim', status: 'cancelado', resposta: '' })
          return
        }
        await executarAgente(preparo.spec, preparo.parser, {
          cwd: preparo.cwd,
          env: preparo.env,
          sinal: controle.signal,
          onEvento: evento => this.registrar(execucao, evento),
        })
      } catch (erro) {
        const mensagem = erro instanceof Error ? erro.message : String(erro)
        this.registrar(execucao, { tipo: 'fim', status: 'erro', resposta: '', erro: mensagem })
      } finally {
        if (execucao.estado === 'rodando') {
          this.registrar(execucao, { tipo: 'fim', status: 'erro', resposta: '', erro: 'A execução terminou sem resposta.' })
        }
        this.vivas.delete(execucao.id)
        this.lotadas.delete(execucao.id)
        if (vigiando) this.vigia.desligar()
      }
    })()

    return execucao
  }

  private registrar(execucao: Execucao, evento: EventoExecucao): void {
    if (execucao.estado !== 'rodando') return
    // O que um comando gerou e ainda está na rajada entra antes do fim.
    if (evento.tipo === 'fim') this.vigia.soltar()
    const ultimo = execucao.eventos[execucao.eventos.length - 1]
    if (evento.tipo === 'texto' && ultimo?.tipo === 'texto') {
      execucao.eventos[execucao.eventos.length - 1] = { tipo: 'texto', texto: ultimo.texto + evento.texto }
    } else {
      execucao.eventos.push(evento)
      if (execucao.eventos.length > MAX_EVENTOS_MEMORIA) {
        execucao.eventos = limitar(execucao.eventos, MAX_EVENTOS_MEMORIA)
      }
    }

    if (evento.tipo === 'inicio') {
      if (evento.sessao) execucao.sessao = evento.sessao
      if (evento.modelo && !execucao.modelo) execucao.modelo = evento.modelo
    }

    this.emitir({ tipo: 'evento', id: execucao.id, evento })

    if (evento.tipo === 'fim') {
      execucao.estado = evento.status
      execucao.fim = Date.now()
      execucao.resposta = evento.resposta
      if (evento.sessao) execucao.sessao = evento.sessao
      if (evento.custoUsd !== undefined) execucao.custoUsd = evento.custoUsd
      if (evento.status === 'cancelado') {
        // Sem motivo anotado (o próprio programa cancelou), fica sem: a interface não acusa ninguém.
        const parada = this.vivas.get(execucao.id)?.parada
        if (parada !== undefined) execucao.parada = parada
      }
      this.recentes = [execucao, ...this.recentes.filter(e => e.id !== execucao.id)].slice(0, 8)
      this.emitir({ tipo: 'execucao', execucao })
      void this.persistir()
    }
  }

  /** A pessoa mandou parar. */
  cancelar(id: string): boolean {
    const viva = this.vivas.get(id)
    if (viva === undefined) return false
    viva.parada ??= 'usuario'
    viva.controle.abort()
    return true
  }

  /** O editor está fechando (ou a extensão desligando): para tudo, como 'encerrado'. */
  cancelarTodas(): void {
    for (const viva of this.vivas.values()) {
      viva.parada ??= 'encerrado'
      viva.controle.abort()
    }
  }

  /** Anota um arquivo que o próprio MazyOS vai gravar na pasta: o vigia não relata. */
  anotarProprio(relativo: string, agora = Date.now()): void {
    for (const [c, ate] of this.proprios) if (ate < agora) this.proprios.delete(c)
    this.proprios.set(normalizar(relativo), agora + PROPRIO_MS)
  }

  /**
   * Um lote do vigia: cada arquivo vai pra execução que é dona dele, se não foi relatado. Dona é uma
   * que está rodando ou uma que acabou de sair (o aviso do editor chega com atraso): a que já
   * escreveu naquela pasta; sem pista, a que começou por último.
   */
  private daPasta(lote: ReadonlyMap<string, AcaoNaPasta>): void {
    const agora = Date.now()
    this.recentes = this.recentes.filter(e => (e.fim ?? 0) + DEPOIS_DO_FIM_MS >= agora)
    for (const [relativo, acao] of lote) {
      const caminho = normalizar(relativo)
      if (foraDaEntrega(caminho)) continue
      const proprio = this.proprios.get(caminho)
      if (proprio !== undefined && proprio >= agora) continue
      const rodando = [...this.vivas.values()].map(v => v.execucao).filter(e => e.estado === 'rodando')
      // as recém-saídas vêm antes na lista: no empate de início, a que está rodando ganha
      const candidatas = [...this.recentes.filter(e => !rodando.includes(e)), ...rodando]
      const dono = candidatas.find(e => e.id === donoDoArquivo(caminho, candidatas))
      if (dono === undefined) continue
      const evento = eventoDaPasta(dono.eventos, caminho, acao)
      if (evento === undefined) continue
      if (dono.estado !== 'rodando') {
        if (contarDaPasta(dono.eventos) < MAX_DA_PASTA) this.anexarDepoisDoFim(dono, evento)
        continue
      }
      if (contarDaPasta(dono.eventos) >= MAX_DA_PASTA) {
        if (!this.lotadas.has(dono.id)) {
          this.lotadas.add(dono.id)
          this.registrar(dono, {
            tipo: 'aviso',
            texto: `Muitos arquivos mudaram na pasta: só os ${MAX_DA_PASTA} primeiros entraram na lista do que foi entregue.`,
          })
        }
        continue
      }
      this.registrar(dono, evento)
    }
  }

  /** O arquivo que chegou depois do fim entra no que a OS entregou (cai nas peças prontas). */
  private anexarDepoisDoFim(execucao: Execucao, evento: EventoExecucao): void {
    execucao.eventos.push(evento)
    if (execucao.eventos.length > MAX_EVENTOS_MEMORIA) execucao.eventos = limitar(execucao.eventos, MAX_EVENTOS_MEMORIA)
    this.emitir({ tipo: 'evento', id: execucao.id, evento })
    void this.persistir()
  }

  private async persistir(): Promise<void> {
    const compactas = compactarHistorico(this.execucoes, MAX_HISTORICO, MAX_EVENTOS_GUARDADOS)
    this.execucoes = this.execucoes.slice(0, MAX_HISTORICO * 2)
    try {
      await this.armazem.update(CHAVE_HISTORICO, compactas)
    } catch {
      // o histórico é conveniência: falhar aqui não pode parar nada
    }
  }

  /**
   * Grava a resposta em `saidas/<data>-<skill-ou-pedido>.md` na raiz e abre o
   * arquivo. Devolve o caminho relativo.
   */
  async salvarSaida(id: string, raiz: string): Promise<string> {
    const execucao = this.buscar(id)
    if (execucao === undefined) throw new Error('Essa execução não está mais no histórico.')
    const textos = execucao.eventos.flatMap(e => (e.tipo === 'texto' ? [e.texto] : [])).join('')
    const resposta = (execucao.resposta || textos).trim()
    if (resposta === '') throw new Error('Essa execução ainda não tem resposta pra salvar.')

    const pasta = path.join(raiz, 'saidas')
    await mkdir(pasta, { recursive: true })
    const base = `${dataLocal(execucao.inicio)}-${slug(execucao.skill ?? execucao.pedido)}`
    let nome = `${base}.md`
    for (let n = 2; n < 100; n++) {
      const existe = await stat(path.join(pasta, nome)).then(
        () => true,
        () => false,
      )
      if (!existe) break
      nome = `${base}-${n}.md`
    }

    const titulo = execucao.skill !== undefined ? `Ferramenta ${execucao.skill}` : 'Serviço ao Mazy'
    const quando = new Date(execucao.inicio).toLocaleString('pt-BR')
    const conteudo = [
      `# ${titulo}`,
      '',
      `> ${execucao.pedido.replace(/\r?\n/g, ' ').trim() || '(sem serviço escrito)'}`,
      `> ${MARCAS[execucao.agente].nome}${execucao.modelo ? ` (${execucao.modelo})` : ''} · ${quando}`,
      '',
      resposta,
      '',
    ].join('\n')

    const caminho = path.join(pasta, nome)
    this.anotarProprio(`saidas/${nome}`)
    await writeFile(caminho, conteudo, 'utf8')
    const documento = await vscode.workspace.openTextDocument(vscode.Uri.file(caminho))
    await vscode.window.showTextDocument(documento, { preview: false })
    return `saidas/${nome}`
  }

  dispose(): void {
    this.cancelarTodas()
    this.vigia.dispose()
    this.ouvintes.clear()
  }
}
