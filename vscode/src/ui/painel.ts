// O painel da barra lateral (view `mazyos.painel`).
import * as vscode from 'vscode'

import type { ParaExtensao, ParaWebview } from '../shared/protocolo'
import { montarHtml, opcoesWebview } from './html'

export class Painel implements vscode.WebviewViewProvider, vscode.Disposable {
  static readonly id = 'mazyos.painel'
  private view: vscode.WebviewView | undefined
  /**
   * Os ouvintes da vista atual. O editor resolve a vista de novo quando ela é movida, ou fechada e
   * reaberta: os da vista velha saem quando ela some (ou quando a próxima chega), pra não acumular.
   */
  private daVista: vscode.Disposable[] = []

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly aoReceber: (mensagem: ParaExtensao) => void,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.soltarVista()
    this.view = view
    view.webview.options = opcoesWebview(this.extensionUri)
    view.webview.html = montarHtml(view.webview, this.extensionUri, { view: 'painel' })
    const ouvintes: vscode.Disposable[] = [
      view.webview.onDidReceiveMessage((mensagem: ParaExtensao) => this.aoReceber(mensagem)),
      view.onDidDispose(() => {
        if (this.view === view) this.view = undefined
        if (this.daVista === ouvintes) this.soltarVista()
      }),
    ]
    this.daVista = ouvintes
  }

  /** Quantos ouvintes a vista atual tem (pros testes: não pode crescer a cada vista nova). */
  get ouvintes(): number {
    return this.daVista.length
  }

  private soltarVista(): void {
    const velhos = this.daVista
    this.daVista = []
    for (const d of velhos) d.dispose()
  }

  get visivel(): boolean {
    return this.view?.visible === true
  }

  postar(mensagem: ParaWebview): void {
    void this.view?.webview.postMessage(mensagem).then(undefined, () => undefined)
  }

  dispose(): void {
    this.soltarVista()
    this.view = undefined
  }
}
