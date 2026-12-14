// O vigia da pasta do negócio: liga um observador de arquivos do editor quando a primeira execução
// começa e desliga quando a última termina. As mudanças chegam em rajada, viram um lote (o
// `Juntador`) e vão pro `ExecucaoManager`, que decide de quem é cada arquivo. As regras moram em
// `nucleo/vigia.ts`; aqui fica só a ligação com o editor.
import { statSync } from 'node:fs'
import path from 'node:path'

import * as vscode from 'vscode'

import { type AcaoNaPasta, foraDaEntrega, Juntador } from './nucleo/vigia'

/** O que o `ExecucaoManager` precisa de um vigia (os testes passam um de mentira). */
export type Vigia = {
  /** Uma execução começou nesta pasta. */
  ligar(raiz: string): void
  /** Uma execução terminou. Com a última, o observador desliga. */
  desligar(): void
  /** Entrega agora o que estava juntando (antes do fim de uma execução). */
  soltar(): void
  dispose(): void
}

export type AoSoltar = (lote: ReadonlyMap<string, AcaoNaPasta>) => void

/**
 * Quanto o observador fica ligado depois que a última execução termina. O editor avisa das
 * mudanças com atraso: o PNG que um script gravou logo antes do fim chega depois dele, e sem essa
 * folga era descartado. O lote dessa folga sai pro `ExecucaoManager`, que entrega à OS que acabou
 * de sair da bancada (`DEPOIS_DO_FIM_MS`, um pouco maior que esta).
 */
export const FOLGA_DO_FIM_MS = 1000

/** Tira do lote o que é pasta ou já sumiu do disco (o observador também avisa de pastas). */
function soArquivos(raiz: string, lote: ReadonlyMap<string, AcaoNaPasta>): Map<string, AcaoNaPasta> {
  const saida = new Map<string, AcaoNaPasta>()
  for (const [caminho, acao] of lote) {
    if (acao !== 'apagado') {
      try {
        if (!statSync(path.join(raiz, caminho)).isFile()) continue
      } catch {
        continue
      }
    }
    saida.set(caminho, acao)
  }
  return saida
}

export class VigiaDaPasta implements Vigia {
  private observador: vscode.FileSystemWatcher | undefined
  private raiz: string | undefined
  private ligados = 0
  private readonly juntador: Juntador
  /** O desligamento marcado pro fim da folga (a última execução terminou há pouco). */
  private encerrando: ReturnType<typeof setTimeout> | undefined

  constructor(aoSoltar: AoSoltar) {
    this.juntador = new Juntador(lote => {
      const raiz = this.raiz
      if (raiz === undefined) return
      const arquivos = soArquivos(raiz, lote)
      if (arquivos.size > 0) aoSoltar(arquivos)
    })
  }

  ligar(raiz: string): void {
    this.ligados++
    if (this.encerrando !== undefined) {
      // Uma execução nova chegou durante a folga: o observador continua, se for a mesma pasta.
      clearTimeout(this.encerrando)
      this.encerrando = undefined
      if (this.raiz !== undefined && path.resolve(this.raiz) !== path.resolve(raiz)) this.encerrar(true)
    }
    if (this.observador !== undefined) return
    this.raiz = raiz
    const observador = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(raiz), '**/*'))
    const anotar = (acao: AcaoNaPasta) => (uri: vscode.Uri) => {
      if (this.raiz === undefined || uri.scheme !== 'file') return
      const relativo = path.relative(this.raiz, uri.fsPath)
      if (foraDaEntrega(relativo)) return
      this.juntador.anotar(relativo, acao)
    }
    observador.onDidCreate(anotar('criado'))
    observador.onDidChange(anotar('editado'))
    observador.onDidDelete(anotar('apagado'))
    this.observador = observador
  }

  desligar(): void {
    if (this.ligados === 0) return
    this.ligados--
    if (this.ligados > 0 || this.encerrando !== undefined) return
    // Não desliga na hora: o que o editor ainda vai avisar chega na folga e é entregue.
    this.encerrando = setTimeout(() => {
      this.encerrando = undefined
      this.encerrar(false)
    }, FOLGA_DO_FIM_MS)
  }

  /** Desliga o observador: soltando o que juntou (fim da folga) ou esquecendo (o editor fechando). */
  private encerrar(descartar: boolean): void {
    if (descartar) this.juntador.descartar()
    else this.juntador.soltar()
    this.observador?.dispose()
    this.observador = undefined
    this.raiz = undefined
  }

  soltar(): void {
    this.juntador.soltar()
  }

  dispose(): void {
    if (this.encerrando !== undefined) clearTimeout(this.encerrando)
    this.encerrando = undefined
    this.ligados = 0
    this.encerrar(true)
  }
}
