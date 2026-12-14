// A barra de status do MazyOS, na língua da oficina. A linha curta de uma OS é a do contrato com o
// terminal (`linhaDoPedido`, de shared/contas.ts): a mesma frase na barra, na linha de status do
// Claude Code e no título da aba do console. Os olhos do Mazy são glifos de uma fonte própria
// (`contributes.icons`, `media/mazyos-glifos.woff`, gerada por scripts/gerar-casca.mjs):
//   livre:         $(mazyos-olhos) Ótica Central · foco: encher a agenda de exame de sábado
//   na bancada:    $(mazyos-olhos-acesos) OS 048 montando o carrossel 0:22
//   pronto:        $(mazyos-olhos-acesos) OS 048 montou o carrossel   (fundo de atenção do tema, 8 s;
//                  no começo o Mazy pisca duas vezes: $(mazyos-olhos-piscando))
//   deu pane:      $(mazyos-olhos-acesos) OS 046 deu pane              (fundo de erro do tema, 12 s)
//   parada:        $(mazyos-olhos) OS 045 parada                       (5 s, sem fundo)
// `mazyos-olhos` é a cabeça inteira do Mazy (a mesma da barra de atividades): a bancada livre, a
// OS parada, a oficina fechada. Quando entra OS na bancada a cara apaga e só os olhos ficam acesos,
// até o desfecho dela sair da barra. É a troca que se vê de canto de olho, sem ler o texto.
// O relógio anda a cada segundo, mas só o texto muda: a dica e a cor só são trocadas quando o
// conteúdo delas muda, pra a linha não piscar e a dica aberta não fechar. Dois desfechos seguidos
// entram em fila: o segundo espera o primeiro acabar a vez, nenhum some.
import * as vscode from 'vscode'

import { contar, entreguesDa, NOME_DA_FOLHA, erroDa, linhaDoPedido, maiuscula, motivoDoVoltou, palavraDaParada, paneEmPortugues, relogio, relogioFalado, verboDa } from '../shared/contas'
import type { Execucao, MazyosArquivo, Skill, Workspace } from '../shared/protocolo'
import { MARCAS, textoDaOS } from '../shared/protocolo'

export const GLIFO = {
  /** A cabeça do Mazy: a bancada livre, a OS parada, a oficina fechada. */
  repouso: '$(mazyos-olhos)',
  /** Só os olhos, acesos: tem OS na bancada, ou a vez do desfecho dela. */
  acesos: '$(mazyos-olhos-acesos)',
  /** A piscada da chamada do pronto. */
  piscando: '$(mazyos-olhos-piscando)',
} as const

/** Quanto tempo a barra segura cada desfecho antes de voltar pro livre. */
const SEGURA_MS: Record<'ok' | 'erro' | 'cancelado', number> = { ok: 8000, erro: 12000, cancelado: 5000 }
/** A chamada: o Mazy pisca duas vezes, no ritmo da camada laranja do aparelho (início e fim em ms). */
const PISCADAS: ReadonlyArray<readonly [number, number]> = [
  [320, 470],
  [620, 770],
]

/** Corta no fim de uma palavra, sem deixar vírgula ou traço pendurado antes da reticência. */
function curto(texto: string, maximo: number): string {
  const limpo = texto.replace(/\s+/g, ' ').trim()
  if (limpo.length <= maximo) return limpo
  const corte = limpo.slice(0, maximo - 1)
  const espaco = corte.lastIndexOf(' ')
  const base = espaco > maximo * 0.6 ? corte.slice(0, espaco) : corte
  return `${base.replace(/[\s,.;:–—-]+$/, '')}…`
}

/** Texto do dono dentro de Markdown: escapa o que o Markdown e os ícones leriam. */
function md(texto: string): string {
  return texto.replace(/[\\`*_{}[\]<>#|~$]/g, '\\$&')
}

const calado = (texto: string) => `<span style="color:var(--vscode-descriptionForeground);">${texto}</span>`
/** Verde e vermelho do tema: estado, nunca enfeite (os mesmos da planta e dos motores). */
const ok = (texto: string) => `<span style="color:var(--vscode-testing-iconPassed);">${texto}</span>`
const ruim = (texto: string) => `<span style="color:var(--vscode-errorForeground);">${texto}</span>`

function horario(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function dica(): vscode.MarkdownString {
  const m = new vscode.MarkdownString(undefined, true)
  m.supportHtml = true
  return m
}

const numeroDe = (e: Execucao) => (e.numero === undefined ? '' : textoDaOS(e.numero))
/** "OS 048", ou "A OS" quando a execução é de antes do número. */
const osDe = (e: Execucao, maiusculo = true) => {
  const n = numeroDe(e)
  return n ? `OS ${n}` : maiusculo ? 'A OS' : 'a OS'
}
const motorDe = (e: Execucao) => `motor ${MARCAS[e.agente].marca}`
/** A frase do erro, curta, do jeito que veio do programa (o erro do `fim`, a primeira linha). */
const erroDe = (e: Execucao): string | undefined => erroDa(e)?.split('\n')[0] || undefined

function linhaDaFolha(a: MazyosArquivo, i: number): string {
  // O nome da folha é um só, o da planta: "Folha 2 · Preferências e tom".
  const folha = `Folha ${i + 1} · ${NOME_DA_FOLHA[a.chave] ?? a.rotulo}`
  if (a.preenchido) return `${ok('■')} ${md(folha)} ${calado('desenhada')}`
  if (a.existe) return `${calado('□')} ${md(folha)} ${ruim('em branco')}`
  return `${calado('□')} ${md(folha)} ${calado('falta escrever')}`
}

/** "OS 045 parada por você.", "OS 045 parou quando o editor fechou.", "OS 045 parada.": a OS concorda, sem repetir. */
export function rotuloDaParada(e: Pick<Execucao, 'parada'>, os: string): string {
  if (e.parada === 'usuario') return `${os} parada por você.`
  if (e.parada === 'encerrado') return `${os} parou quando o editor fechou.`
  return `${os} parada.`
}

type Desfecho = { execucao: Execucao; desde: number; ate: number }
type Quadro = {
  texto: string
  rotulo: string
  /** Chave do conteúdo da dica: ela só é refeita quando a chave muda. */
  chaveDica: string
  dica: () => vscode.MarkdownString
  fundo?: 'statusBarItem.warningBackground' | 'statusBarItem.errorBackground'
  comando: vscode.Command | string
}

export class BarraDeStatus implements vscode.Disposable {
  private readonly item = vscode.window.createStatusBarItem('mazyos.status', vscode.StatusBarAlignment.Left, 100)
  private ws: Workspace | undefined
  private skills: readonly Skill[] = []
  private comDetalhes = true
  /** Toda OS vista na bancada, até ela sair (a barra mostra a mais antiga, como o aparelho). */
  private readonly naBancada = new Map<string, Execucao>()
  /** O desfecho na barra agora (o primeiro da fila) e os que esperam a vez, pela ordem do fim. */
  private desfecho: Desfecho | undefined
  private readonly fila: Execucao[] = []
  private relogioVivo: ReturnType<typeof setInterval> | undefined
  private proximoQuadro: ReturnType<typeof setTimeout> | undefined
  private chaveDica = ''
  private fundo: string | undefined

  constructor() {
    this.item.name = 'MazyOS'
    this.item.text = `${GLIFO.repouso} MazyOS`
    this.item.command = 'mazyos.abrirPainel'
    this.item.show()
  }

  atualizar(ws: Workspace, rodando: Execucao | undefined, skills: readonly Skill[], comDetalhes: boolean): void {
    this.ws = ws
    this.skills = skills
    this.comDetalhes = comDetalhes
    if (rodando !== undefined) this.naBancada.set(rodando.id, rodando)
    // A execução é o mesmo objeto que o host atualiza: quem saiu da bancada já tem o desfecho.
    const saiu: Execucao[] = []
    for (const [id, e] of this.naBancada) {
      if (e.estado === 'rodando') continue
      this.naBancada.delete(id)
      saiu.push(e)
    }
    // Quem saiu entra na fila pela ordem do fim: o segundo espera a vez do primeiro.
    saiu.sort((a, b) => (a.fim ?? 0) - (b.fim ?? 0))
    this.fila.push(...saiu)
    this.desenhar()
  }

  /** A OS que o aparelho mostra: com mais de uma na bancada, a mais antiga. */
  private osDaVez(): Execucao | undefined {
    let vez: Execucao | undefined
    for (const e of this.naBancada.values()) if (e.estado === 'rodando' && (vez === undefined || e.inicio < vez.inicio)) vez = e
    return vez
  }

  private desenhar(): void {
    const agora = Date.now()
    if (this.desfecho !== undefined && agora >= this.desfecho.ate) this.desfecho = undefined
    if (this.desfecho === undefined) {
      const proximo = this.fila.shift()
      if (proximo !== undefined && proximo.estado !== 'rodando') {
        this.desfecho = { execucao: proximo, desde: agora, ate: agora + SEGURA_MS[proximo.estado] }
      }
    }
    const vez = this.osDaVez()
    const quadro = this.desfecho !== undefined
      ? this.quadroDoDesfecho(this.desfecho, agora)
      : vez !== undefined
        ? this.quadroDaBancada(vez, agora)
        : this.quadroLivre()
    this.aplicar(quadro)
    this.agendar(agora, vez)
  }

  /** Só escreve o que mudou: o texto anda com o relógio, a dica e a cor ficam paradas. */
  private aplicar(q: Quadro): void {
    if (this.item.text !== q.texto) this.item.text = q.texto
    if (this.item.accessibilityInformation?.label !== q.rotulo) this.item.accessibilityInformation = { label: q.rotulo }
    if (this.chaveDica !== q.chaveDica) {
      this.chaveDica = q.chaveDica
      this.item.tooltip = q.dica()
      this.item.command = q.comando
    }
    if (this.fundo !== q.fundo) {
      this.fundo = q.fundo
      this.item.backgroundColor = q.fundo === undefined ? undefined : new vscode.ThemeColor(q.fundo)
    }
  }

  /** O relógio só anda enquanto tem OS na bancada; a chamada tem as piscadas e o fim. */
  private agendar(agora: number, vez: Execucao | undefined): void {
    if (this.proximoQuadro !== undefined) clearTimeout(this.proximoQuadro)
    this.proximoQuadro = undefined
    const precisaRelogio = vez !== undefined && this.desfecho === undefined
    if (precisaRelogio && this.relogioVivo === undefined) this.relogioVivo = setInterval(() => this.desenhar(), 1000)
    if (!precisaRelogio && this.relogioVivo !== undefined) {
      clearInterval(this.relogioVivo)
      this.relogioVivo = undefined
    }
    if (this.desfecho !== undefined) {
      const passou = agora - this.desfecho.desde
      const marcos = this.piscaChamada()
        ? PISCADAS.flat().filter(t => t > passou).map(t => t - passou)
        : []
      const espera = Math.min(...marcos, this.desfecho.ate - agora)
      this.proximoQuadro = setTimeout(() => this.desenhar(), Math.max(16, espera))
    }
  }

  /**
   * As piscadas da chamada respeitam o movimento reduzido. Só piscam com `workbench.reduceMotion`
   * em 'off': no 'auto' (o padrão) quem decide é o sistema, e o host não tem como saber o que ele
   * diz; na dúvida a barra não pisca (o fundo de atenção já chama o olho).
   */
  private piscaChamada(): boolean {
    return this.desfecho?.execucao.estado === 'ok'
      && vscode.workspace.getConfiguration('workbench').get<string>('reduceMotion', 'auto') === 'off'
  }

  private quadroDaBancada(e: Execucao, agora: number): Quadro {
    const os = osDe(e)
    const verbo = verboDa(e, this.skills)
    const outras = this.naBancada.size - 1
    const mais = outras > 0 ? ` +${outras}` : ''
    const texto = numeroDe(e) ? linhaDoPedido(e, [e], this.skills) : maiuscula(verbo.fazendo)
    const servico = e.pedido.trim()
    return {
      texto: `${GLIFO.acesos} ${texto} ${relogio(agora - e.inicio)}${mais}`,
      rotulo: `${os} na bancada: ${verbo.fazendo}, no ${motorDe(e)}, há ${relogioFalado(agora - e.inicio)}.${outras > 0 ? ` Mais ${contar(outras, 'OS', 'OS')} na bancada.` : ''} Acompanhar no console.`,
      chaveDica: `bancada:${e.id}:${outras}`,
      comando: { command: 'mazyos.abrirConsole', title: 'Acompanhar no console', arguments: [e.id] },
      dica: () => {
        const t = dica()
        t.appendMarkdown(`${GLIFO.acesos} **${os} · na bancada**\n\n`)
        t.appendMarkdown(`${md(maiuscula(verbo.fazendo))}, no ${md(motorDe(e))}.\n\n`)
        if (servico) t.appendMarkdown(`“${md(curto(servico, 160))}”\n\n`)
        t.appendMarkdown(calado(`Abriu às ${horario(e.inicio)}.`))
        if (outras > 0) t.appendMarkdown(` ${calado(`Mais ${contar(outras, 'OS', 'OS')} na bancada.`)}`)
        t.appendMarkdown(`\n\n---\n\n${calado('Clica pra acompanhar no console.')}`)
        return t
      },
    }
  }

  private quadroDoDesfecho(d: Desfecho, agora: number): Quadro {
    const e = d.execucao
    const os = osDe(e)
    const verbo = verboDa(e, this.skills)
    const comando: vscode.Command = { command: 'mazyos.abrirConsole', title: 'Abrir no console', arguments: [e.id] }
    if (e.estado === 'ok') {
      const passou = agora - d.desde
      const piscando = this.piscaChamada() && PISCADAS.some(([a, b]) => passou >= a && passou < b)
      const n = entreguesDa(e).length
      return {
        texto: `${piscando ? GLIFO.piscando : GLIFO.acesos} ${numeroDe(e) ? linhaDoPedido(e, [e], this.skills) : maiuscula(verbo.fez)}`,
        rotulo: `${os} tá pronta: ${verbo.fez}${n > 0 ? `, ${contar(n, 'peça pronta', 'peças prontas')}` : ''}. Pode buscar no console.`,
        chaveDica: `ok:${e.id}`,
        fundo: 'statusBarItem.warningBackground',
        comando,
        dica: () => {
          const t = dica()
          t.appendMarkdown(`${GLIFO.acesos} **${os} tá pronta.**\n\n`)
          t.appendMarkdown(`${md(maiuscula(verbo.fez))}, no ${md(motorDe(e))}.`)
          t.appendMarkdown(n > 0 ? ` ${contar(n, 'peça pronta', 'peças prontas')}.` : ' Desta vez a peça é a resposta.')
          if (e.fim !== undefined) t.appendMarkdown(`\n\n${calado(`Da abertura à entrega: ${relogio(e.fim - e.inicio)}.`)}`)
          t.appendMarkdown(`\n\n---\n\n${calado('Pode buscar no console.')}`)
          return t
        },
      }
    }
    if (e.estado === 'erro') {
      const erro = erroDe(e)
      return {
        texto: `${GLIFO.acesos} ${numeroDe(e) ? linhaDoPedido(e, [e], this.skills) : 'Deu pane'}`,
        rotulo: `${os}: ${motivoDoVoltou(e, this.skills).toLowerCase()}, no ${motorDe(e)}. Ver no console o que dá pra fazer.`,
        chaveDica: `pane:${e.id}`,
        fundo: 'statusBarItem.errorBackground',
        comando,
        dica: () => {
          const t = dica()
          t.appendMarkdown(`${GLIFO.acesos} **${os} · Deu pane**\n\n`)
          t.appendMarkdown(`${md(paneEmPortugues(e, MARCAS[e.agente].marca, this.skills))}\n\n`)
          if (erro) t.appendMarkdown(`${calado(`O que o ${md(MARCAS[e.agente].marca)} respondeu, do jeito que veio:`)} ${md(curto(erro, 160))}\n\n`)
          t.appendMarkdown(`---\n\n${calado('Clica pra ver no console o que dá pra fazer.')}`)
          return t
        },
      }
    }
    const parada = palavraDaParada(e)
    return {
      texto: `${GLIFO.repouso} ${numeroDe(e) ? linhaDoPedido(e, [e], this.skills) : 'Parada'}`,
      rotulo: `${rotuloDaParada(e, os)} Ver no console até onde chegou.`,
      chaveDica: `parada:${e.id}`,
      comando,
      dica: () => {
        const t = dica()
        t.appendMarkdown(`${GLIFO.repouso} **${os} · ${md(parada)}**\n\n`)
        t.appendMarkdown(`${md(maiuscula(verbo.fazendo))}, no ${md(motorDe(e))}, e parou ali. O que já tinha saído da bancada continua na pasta.\n\n`)
        t.appendMarkdown(`---\n\n${calado('Clica pra ver no console até onde chegou.')}`)
        return t
      },
    }
  }

  private quadroLivre(): Quadro {
    const ws = this.ws
    if (ws === undefined || !ws.instalado) {
      const semPasta = ws === undefined || ws.raiz === null
      return {
        texto: `${GLIFO.repouso} MazyOS`,
        rotulo: semPasta
          ? 'MazyOS: abre a pasta do seu negócio pra começar. Mostrar a oficina.'
          : 'MazyOS: a oficina tá fechada nesta pasta. Mostrar a oficina.',
        chaveDica: semPasta ? 'sem-pasta' : 'fechada',
        comando: 'mazyos.abrirPainel',
        dica: () => {
          const t = dica()
          if (semPasta) {
            t.appendMarkdown(`${GLIFO.repouso} **MazyOS**\n\nAbre a pasta do seu negócio pra começar.\n\n`)
          } else {
            t.appendMarkdown(`${GLIFO.repouso} **A oficina tá fechada.**\n\n`)
            t.appendMarkdown('Antes da primeira OS, o Mazy conhece a casa e desenha a planta dela aqui na pasta: são dez perguntas, numa conversa.\n\n')
          }
          t.appendMarkdown(`---\n\n${calado('Clica pra ver a oficina.')}`)
          return t
        },
      }
    }

    const nome = ws.nome ?? 'Negócio sem nome'
    const foco = ws.foco
    const linha = `${GLIFO.repouso} ${curto(nome, 24)}${foco !== null ? ` · foco: ${curto(foco, 36)}` : ''}`
    const desenhadas = ws.arquivos.filter(a => a.preenchido).length
    return {
      texto: this.comDetalhes ? linha : GLIFO.repouso,
      rotulo: `MazyOS, ${nome}${foco !== null ? `, foco: ${foco}` : ''}. A bancada tá livre. Mostrar a oficina pra abrir uma OS.`,
      chaveDica: `livre:${nome}:${foco}:${ws.negocio}:${ws.lidoEm}:${ws.arquivos.map(a => `${a.chave}${a.preenchido ? 1 : a.existe ? 0 : '-'}`).join()}`,
      comando: 'mazyos.abrirPainel',
      dica: () => {
        // A plaqueta da casa: o nome, o que faz, o foco do momento e as folhas da planta.
        const t = dica()
        t.appendMarkdown(`${GLIFO.repouso} **${md(nome)}**\n\n`)
        if (ws.negocio) t.appendMarkdown(`${md(curto(ws.negocio, 180))}\n\n`)
        if (foco !== null) t.appendMarkdown(`${calado('Foco do negócio:')} “${md(curto(foco, 160))}”\n\n`)
        if (ws.arquivos.length > 0) {
          t.appendMarkdown(`---\n\n${calado(desenhadas === ws.arquivos.length ? 'Planta da casa conferida: as folhas todas desenhadas' : `Planta da casa: ${desenhadas} de ${ws.arquivos.length} folhas desenhadas`)}\n\n`)
          t.appendMarkdown(`${ws.arquivos.map(linhaDaFolha).join('  \n')}\n\n`)
        }
        t.appendMarkdown(`---\n\n${calado('A bancada tá livre. Clica pra abrir uma OS.')}`)
        return t
      },
    }
  }

  dispose(): void {
    if (this.relogioVivo !== undefined) clearInterval(this.relogioVivo)
    if (this.proximoQuadro !== undefined) clearTimeout(this.proximoQuadro)
    this.item.dispose()
  }
}
