// O console do Mazy: um `WebviewPanel` único, aberto ao lado do editor e reaproveitado. A aba
// diz a linha curta da OS aberta ("OS 048 montando o carrossel"), a mesma da barra de status e
// da linha de status do terminal, e leva a cabeça do Mazy em cores (media/console-*.svg).
import * as vscode from 'vscode'

import { TITULO_DO_CONSOLE } from '../shared/contas'
import type { ParaExtensao, ParaWebview } from '../shared/protocolo'
import { montarHtml, opcoesWebview } from './html'

export class ConsoleMazy implements vscode.Disposable {
  private painel: vscode.WebviewPanel | undefined
  private execucaoId: string | undefined

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly aoReceber: (mensagem: ParaExtensao) => void,
    /** O título da aba pra OS aberta ("OS 048 montando o carrossel"); sem ela, "Console do Mazy". */
    private readonly titular: (id: string | undefined) => string = () => TITULO_DO_CONSOLE,
    /**
     * O console está na frente mostrando a OS `id` (abriu nela, a pessoa escolheu ela no quadro, a aba
     * voltou a aparecer, ou a OS saiu da bancada com o console nela). Quem liga decide se isso conta
     * como "já viu" (a OS fora da bancada) e avisa o painel.
     */
    private readonly aoVer: (id: string) => void = () => undefined,
  ) {}

  get aberto(): boolean {
    return this.painel !== undefined
  }

  /**
   * Abre (ou traz pra frente) o console na execução `id`. Se ele já estava aberto em
   * outra execução, recarrega a página com o novo `execucaoId`: a interface pede o
   * estado de novo com `pronto` e recebe tudo, eventos inclusive. Com `recarregar` false
   * (a execução acabou de nascer, e a interface já foi pra ela com a mensagem `execucao`),
   * só traz pra frente: não perde o que estava na tela.
   */
  mostrar(id?: string, preservarFoco = true, recarregar = true): void {
    if (this.painel === undefined) {
      this.execucaoId = id
      const painel = vscode.window.createWebviewPanel(
        'mazyos.console',
        this.titular(id),
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: preservarFoco },
        { ...opcoesWebview(this.extensionUri), retainContextWhenHidden: true },
      )
      // Ícone de aba é imagem, não máscara: a cabeça do Mazy em cores, o boné preto e a cara
      // laranja. No escuro o boné fica grafite com a aresta de cima acesa, pra não sumir na aba.
      painel.iconPath = {
        light: vscode.Uri.joinPath(this.extensionUri, 'media', 'console-claro.svg'),
        dark: vscode.Uri.joinPath(this.extensionUri, 'media', 'console-escuro.svg'),
      }
      painel.webview.html = montarHtml(painel.webview, this.extensionUri, { view: 'console', execucaoId: id })
      painel.webview.onDidReceiveMessage((mensagem: ParaExtensao) => {
        // De dentro do console, "abrir o console na OS X" quer dizer que a pessoa escolheu X no
        // quadro de OS: o console já está nela. Só anota (a aba acompanha); não recarrega nem repassa.
        if (mensagem?.tipo === 'abrirConsole' && typeof mensagem.id === 'string') {
          this.execucaoId = mensagem.id
          this.atualizarTitulo()
          this.verAgora()
          return
        }
        this.aoReceber(mensagem)
      })
      painel.onDidChangeViewState(() => this.verAgora())
      painel.onDidDispose(() => {
        if (this.painel === painel) {
          this.painel = undefined
          this.execucaoId = undefined
        }
      })
      this.painel = painel
      this.verAgora()
      return
    }
    if (id !== undefined && id !== this.execucaoId) {
      this.execucaoId = id
      if (recarregar) this.painel.webview.html = montarHtml(this.painel.webview, this.extensionUri, { view: 'console', execucaoId: id })
      this.atualizarTitulo()
    }
    this.painel.reveal(this.painel.viewColumn ?? vscode.ViewColumn.Beside, preservarFoco)
    this.verAgora()
  }

  /** Com o console à vista numa OS, avisa quem liga (o painel tira o "pronta, pode buscar"). */
  private verAgora(): void {
    if (this.painel === undefined || this.painel.visible === false || this.execucaoId === undefined) return
    this.aoVer(this.execucaoId)
  }

  /** A aba diz qual OS está aberta e em que pé ela está. */
  private atualizarTitulo(): void {
    if (this.painel === undefined) return
    const titulo = this.titular(this.execucaoId)
    if (this.painel.title !== titulo) this.painel.title = titulo
  }

  postar(mensagem: ParaWebview): void {
    if (this.painel === undefined) return
    void this.painel.webview.postMessage(mensagem).then(undefined, () => undefined)
    if (mensagem.tipo === 'estado' || (mensagem.tipo === 'execucao' && mensagem.execucao.id === this.execucaoId)) {
      this.atualizarTitulo()
    }
    // A OS saiu da bancada com o console nela: a pessoa está vendo o desfecho agora.
    if (mensagem.tipo === 'execucao' && mensagem.execucao.id === this.execucaoId && mensagem.execucao.estado !== 'rodando') {
      this.verAgora()
    }
  }

  dispose(): void {
    this.painel?.dispose()
  }
}
