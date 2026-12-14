// Ponto de entrada da extensão: registra o painel, o console, os comandos, a barra
// de status e os watchers, e liga tudo ao `Host`.
import * as vscode from 'vscode'

import { AGENTES, IDS_AGENTES } from './agentes'
import { matarTodos } from './agentes/processo'
import { ExecucaoManager } from './execucoes'
import { Host } from './host'
import { tituloDoConsole } from './shared/contas'
import type { AgenteId, AgenteInfo, ParaExtensao } from './shared/protocolo'
import { MARCAS, textoDaOS } from './shared/protocolo'
import { ConsoleMazy } from './ui/console'
import { BUSCA_DAS_FERRAMENTAS, itensDasFerramentas, TITULO_DAS_FERRAMENTAS } from './ui/ferramentas'
import { Painel } from './ui/painel'
import { BarraDeStatus } from './ui/status'

const MARCA_PAINEL = 'mazyos.painelMostrado'

let hostAtivo: Host | undefined

function mensagemDeErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro)
}

/** Embrulha um comando: erro vira notificação curta, nunca derruba a extensão. */
function seguro<A extends unknown[]>(fn: (...args: A) => unknown): (...args: A) => Promise<void> {
  return async (...args: A) => {
    try {
      await fn(...args)
    } catch (erro) {
      // A notificação já diz que vem do MazyOS: sem prefixo repetido.
      void vscode.window.showErrorMessage(`Não deu certo: ${mensagemDeErro(erro)}`)
    }
  }
}

function descreverConta(info: AgenteInfo): string {
  switch (info.auth.estado) {
    case 'ausente':
      return `Falta instalar: o ${info.nome} não está neste computador`
    case 'verificando':
      return 'Conferindo…'
    case 'desconectado':
      return 'Falta entrar na conta'
    case 'conectado': {
      const partes = [info.auth.metodo === 'chave' ? 'Ligado por chave' : 'Ligado pela sua conta']
      if (info.auth.conta) partes.push(info.auth.conta)
      if (info.auth.detalhe && info.auth.metodo !== 'chave') partes.push(info.auth.detalhe)
      return partes.join(' · ')
    }
  }
}

/** O ícone de cada item diz o estado da conta; a palavra vem no detalhe. */
const ICONE_DA_CONTA: Record<AgenteInfo['auth']['estado'], string> = {
  conectado: 'pass',
  desconectado: 'circle',
  ausente: 'circle-slash',
  verificando: 'loading~spin',
}

async function escolherAgenteNaLista(host: Host, titulo: string, filtro?: (id: AgenteId) => boolean): Promise<AgenteId | undefined> {
  const atual = host.config().agente
  const ids = IDS_AGENTES.filter(id => filtro === undefined || filtro(id))
  const itens = ids.map(id => {
    const info = host.agenteInfo(id)
    return {
      label: `Motor ${MARCAS[id].marca}`,
      iconPath: new vscode.ThemeIcon(ICONE_DA_CONTA[info.auth.estado]),
      description: id === atual ? `${info.nome} · em uso` : info.nome,
      detail: descreverConta(info),
      id,
    }
  })
  const escolha = await vscode.window.showQuickPick(itens, { title: titulo, placeHolder: 'Cada motor entra com a própria conta, a que você já paga' })
  return escolha?.id
}

export function activate(contexto: vscode.ExtensionContext): void {
  const execucoes = new ExecucaoManager(contexto.workspaceState)
  const host = new Host(contexto, execucoes)
  hostAtivo = host

  const receber = (mensagem: ParaExtensao) => void host.tratar(mensagem)
  const painel = new Painel(contexto.extensionUri, receber)
  const consoleMazy = new ConsoleMazy(
    contexto.extensionUri,
    receber,
    id => tituloDoConsole(id === undefined ? undefined : execucoes.buscar(id), execucoes.lista(), host.listaSkills),
    id => host.vistoNoConsole(id),
  )
  host.ligar({ painel, console: consoleMazy })

  const barra = new BarraDeStatus()
  const atualizarBarra = () => {
    const comDetalhes = vscode.workspace.getConfiguration('mazyos').get<boolean>('linhaDeStatus', true)
    barra.atualizar(host.ws, execucoes.emAndamento(), host.listaSkills, comDetalhes)
  }

  contexto.subscriptions.push(
    execucoes,
    host,
    painel,
    consoleMazy,
    barra,
    host.onMudou(atualizarBarra),
    vscode.window.registerWebviewViewProvider(Painel.id, painel, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
  )

  // --- Watchers da memória ---------------------------------------------------
  let vigias: vscode.Disposable[] = []
  let espera: NodeJS.Timeout | undefined
  const reler = () => {
    if (espera !== undefined) clearTimeout(espera)
    espera = setTimeout(() => void host.recarregarWorkspace(), 300)
  }
  const montarVigias = () => {
    for (const v of vigias) v.dispose()
    vigias = []
    const pasta = vscode.workspace.workspaceFolders?.[0]
    if (pasta === undefined) return
    for (const padrao of ['_memoria/**/*.md', 'identidade/design-guide.md', 'CLAUDE.md', '_memoria']) {
      const vigia = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(pasta, padrao))
      vigia.onDidCreate(reler)
      vigia.onDidChange(reler)
      vigia.onDidDelete(reler)
      vigias.push(vigia)
    }
  }
  montarVigias()
  contexto.subscriptions.push(
    new vscode.Disposable(() => {
      for (const v of vigias) v.dispose()
      if (espera !== undefined) clearTimeout(espera)
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      montarVigias()
      void host.recarregarWorkspace()
    }),
    vscode.workspace.onDidChangeConfiguration(e => {
      if (!e.affectsConfiguration('mazyos')) return
      if (e.affectsConfiguration('mazyos.caminhos')) void host.recarregarAgentes(true)
      host.enviarEstado()
    }),
  )

  // --- Comandos ---------------------------------------------------------------
  const registrar = (id: string, fn: (...args: unknown[]) => unknown) =>
    contexto.subscriptions.push(vscode.commands.registerCommand(id, seguro(fn)))

  registrar('mazyos.abrirPainel', () => vscode.commands.executeCommand(`${Painel.id}.focus`))

  /** A OS sem ferramenta, pela caixa de texto do editor (quando a oficina não está à vista). */
  const abrirOSAvulsa = async (sugestao?: string) => {
    const servico = await vscode.window.showInputBox({
      title: 'Qual é o serviço?',
      prompt: `Fala do seu jeito. O Mazy abre a OS e o motor ${MARCAS[host.config().agente].marca} faz, já conhecendo a planta da casa. Enter abre a OS, Esc desiste.`,
      placeHolder: 'Um carrossel, um e-mail pro cliente, o relatório dos anúncios…',
      value: sugestao,
      ignoreFocusOut: true,
    })
    if (servico === undefined || servico.trim() === '') return
    await host.rodar(servico)
  }

  registrar('mazyos.pedir', async () => {
    if (painel.visivel) {
      await vscode.commands.executeCommand(`${Painel.id}.focus`)
      painel.postar({ tipo: 'foco', alvo: 'pedido' })
      return
    }
    await abrirOSAvulsa()
  })

  registrar('mazyos.rodarSkill', async () => {
    const skills = host.listaSkills
    if (skills.length === 0) {
      void vscode.window.showWarningMessage('O gaveteiro veio vazio: a extensão não achou as ferramentas. Reinstala o MazyOS que elas voltam.')
      return
    }
    const naBancada = execucoes.emAndamento()
    const escolha = await vscode.window.showQuickPick(
      itensDasFerramentas(skills, contexto.extensionUri, naBancada && { skill: naBancada.skill, numero: naBancada.numero }),
      { title: TITULO_DAS_FERRAMENTAS, placeHolder: BUSCA_DAS_FERRAMENTAS, matchOnDetail: true, matchOnDescription: true },
    )
    if (escolha?.avulsa === true) {
      await abrirOSAvulsa()
      return
    }
    const skill = skills.find(s => s.nome === escolha?.nome)
    if (skill === undefined) return
    if (skill.modo === 'conversa') {
      await host.conversar(skill.nome)
      return
    }
    const servico = await vscode.window.showInputBox({
      title: `${skill.rotulo} · qual é o serviço?`,
      prompt: 'Fala do seu jeito, ou deixa em branco que o motor pergunta o que faltar. Enter abre a OS, Esc desiste.',
      placeHolder: skill.exemplo,
      ignoreFocusOut: true,
    })
    if (servico === undefined) return
    await host.rodar(servico, skill.nome)
  })

  registrar('mazyos.instalar', () => host.conversar('instalar'))

  registrar('mazyos.recarregar', async () => {
    await Promise.all([host.recarregarWorkspace(), host.recarregarAgentes(true)])
    host.avisar('Planta conferida. Motores conferidos.', 'ok')
  })

  registrar('mazyos.abrirMemoria', () => host.abrirMemoria())

  registrar('mazyos.escolherAgente', async () => {
    const id = await escolherAgenteNaLista(host, 'Qual motor faz o serviço?')
    if (id === undefined) return
    await host.tratar({ tipo: 'escolherAgente', agente: id })
    const info = host.agenteInfo(id)
    if (info.auth.estado === 'ausente') {
      const instalar = `Instalar o ${info.nome}`
      if ((await vscode.window.showWarningMessage(`Falta instalar o ${info.nome} neste computador: sem ele, o motor ${MARCAS[id].marca} não liga.`, instalar)) === instalar) {
        await host.instalarAgente(id)
      }
    } else if (info.auth.estado === 'desconectado') {
      const entrar = 'Entrar na conta'
      if ((await vscode.window.showInformationMessage(`Falta entrar na conta do ${MARCAS[id].marca}. Sem ela, o motor não liga e a OS não abre.`, entrar)) === entrar) {
        await host.entrar(id)
      }
    }
  })

  registrar('mazyos.entrar', async () => {
    const id = await escolherAgenteNaLista(host, 'Entrar na conta de qual motor?')
    if (id !== undefined) await host.entrar(id)
  })

  registrar('mazyos.definirChave', async () => {
    const atual = host.config().agente
    const id = AGENTES[atual].aceitaChave
      ? atual
      : await escolherAgenteNaLista(host, 'Guardar a chave de qual motor?', i => AGENTES[i].aceitaChave)
    if (id !== undefined) await host.definirChave(id)
  })

  // a barra de status manda o id da OS mostrada; sem id (paleta, barra de título), a mais recente
  registrar('mazyos.abrirConsole', (id?: unknown) => consoleMazy.mostrar(typeof id === 'string' ? id : execucoes.lista()[0]?.id, false))

  // Parar pela paleta pergunta antes, com as mesmas palavras do console.
  registrar('mazyos.cancelar', async () => {
    const rodando = execucoes.emAndamento()
    if (rodando === undefined) {
      void vscode.window.showInformationMessage('Nenhuma OS na bancada agora.')
      return
    }
    const os = rodando.numero === undefined ? 'a OS' : `a OS ${textoDaOS(rodando.numero)}`
    const parar: vscode.MessageItem = { title: 'Parar o serviço' }
    const deixar: vscode.MessageItem = { title: 'Deixa trabalhar', isCloseAffordance: true }
    const escolha = await vscode.window.showWarningMessage(
      `Parar ${os}?`,
      { modal: true, detail: `O motor ${MARCAS[rodando.agente].marca} para no passo em que está. O que já saiu da bancada continua na pasta.` },
      parar,
      deixar,
    )
    // a OS pode ter saído da bancada enquanto a pergunta estava aberta
    if (escolha === parar && execucoes.buscar(rodando.id)?.estado === 'rodando') execucoes.cancelar(rodando.id)
  })

  // --- Primeira leitura -------------------------------------------------------
  atualizarBarra()
  void (async () => {
    try {
      await host.recarregarWorkspace()
      atualizarBarra()
      // Como o plugin no session.start: na primeira ativação numa pasta com
      // `_memoria/`, abre o painel sozinho. Depois disso, não força mais nada.
      if (host.ws.instalado && contexto.workspaceState.get<boolean>(MARCA_PAINEL) !== true) {
        await contexto.workspaceState.update(MARCA_PAINEL, true)
        await vscode.commands.executeCommand(`${Painel.id}.focus`)
      }
    } catch {
      // a leitura falhar não pode impedir o resto
    }
    await host.recarregarAgentes(true).catch(() => undefined)
  })()
}

export function deactivate(): void {
  try {
    hostAtivo?.execucoes.cancelarTodas()
  } finally {
    matarTodos()
    hostAtivo = undefined
  }
}
