// O Host com o editor e os agentes de mentira: a chamada fina de cada decisão. Abrir o que foi
// entregue do jeito certo, nunca fora da pasta do negócio; mandar com outro agente sem mudar o
// padrão; a continuação e a cobrança gravadas; o console sem recarregar pra um pedido novo.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { DadosExecucao } from '../src/execucoes'
import { Host } from '../src/host'
import type { Execucao } from '../src/shared/protocolo'

const editor = vi.hoisted(() => ({
  raiz: '',
  comandos: [] as unknown[][],
  externos: [] as string[],
  erros: [] as string[],
  gravacoes: [] as unknown[][],
  externoAceita: true,
}))

const raiz = mkdtempSync(path.join(os.tmpdir(), 'mazyos-host-'))
editor.raiz = raiz
const fora = mkdtempSync(path.join(os.tmpdir(), 'mazyos-fora-'))
mkdirSync(path.join(raiz, 'saidas', 'carrossel'), { recursive: true })
for (const nome of ['slides.html', 'legenda.md', 'slide-1.png']) writeFileSync(path.join(raiz, 'saidas', 'carrossel', nome), 'x')
writeFileSync(path.join(fora, 'id_rsa'), 'segredo')
symlinkSync(fora, path.join(raiz, 'atalho'))

vi.mock('vscode', () => {
  const uri = (p: string) => ({ fsPath: p, scheme: 'file', path: p, toString: () => `file://${p}` })
  class EventEmitter {
    event = () => ({ dispose() {} })
    fire() {}
    dispose() {}
  }
  return {
    Uri: { file: uri, parse: (s: string) => ({ toString: () => s }) },
    EventEmitter,
    ConfigurationTarget: { Global: 1, Workspace: 2 },
    env: {
      appName: 'Visual Studio Code',
      shell: '/bin/zsh',
      openExternal: async (u: { fsPath?: string; toString(): string }) => {
        editor.externos.push(u.fsPath ?? u.toString())
        return editor.externoAceita
      },
      clipboard: { writeText: async () => undefined },
    },
    commands: {
      executeCommand: async (...args: unknown[]) => {
        editor.comandos.push(args)
      },
    },
    window: {
      showErrorMessage: async (t: string) => {
        editor.erros.push(t)
      },
      showWarningMessage: async () => undefined,
      showInformationMessage: async () => undefined,
      onDidCloseTerminal: () => ({ dispose() {} }),
    },
    workspace: {
      get workspaceFolders() {
        return [{ uri: uri(editor.raiz) }]
      },
      getConfiguration: () => ({
        get: (chave: string, padrao: unknown) => (chave === 'modelos' ? { claude: 'opus' } : padrao),
        inspect: () => ({}),
        update: async (...args: unknown[]) => {
          editor.gravacoes.push(args)
        },
      }),
    },
  }
})

vi.mock('../src/agentes', () => {
  const agente = (id: string) => ({
    id,
    nome: id,
    marca: id,
    descricao: '',
    aceitaChave: id !== 'antigravity',
    comandoInstalar: '',
    retomaSessao: true,
    variavelChave: null,
    detectar: async () => ({ instalado: true, binario: `/bin/${id}` }),
    auth: async () => ({ estado: 'conectado', metodo: 'assinatura', detalhe: 'Max' }),
    modelos: async () => [],
    comandoExecucao: () => ({ comando: id, args: [] }),
    criarParser: () => () => [],
  })
  return {
    AGENTES: { claude: agente('claude'), codex: agente('codex'), antigravity: agente('antigravity') },
    IDS_AGENTES: ['claude', 'codex', 'antigravity'],
  }
})

/** Um ExecucaoManager de mentira: guarda o que o host mandou iniciar. */
function manager() {
  const iniciadas: DadosExecucao[] = []
  const historico: Execucao[] = []
  return {
    iniciadas,
    historico,
    ouvir: () => ({ dispose() {} }),
    lista: () => historico,
    buscar: (id: string) => historico.find(e => e.id === id),
    iniciar: (dados: DadosExecucao) => {
      const e: Execucao = { id: `e${iniciadas.length + 1}`, agente: dados.agente, pedido: dados.pedido, inicio: 0, estado: 'rodando', eventos: [] }
      iniciadas.push(dados)
      historico.unshift(e)
      return e
    },
  }
}

function montar(secretos: Record<string, string> = {}) {
  const m = manager()
  const mostrados: unknown[][] = []
  const noPainel: unknown[] = []
  const contexto = {
    extensionPath: '/ext',
    extension: { packageJSON: { version: '0.1.0' } },
    secrets: { get: async (k: string) => secretos[k] },
    globalStorageUri: { fsPath: path.join(raiz, '.global') },
  }
  const host = new Host(contexto as never, m as never)
  host.ligar({
    painel: { postar: (msg: unknown) => void noPainel.push(msg), visivel: true },
    console: { postar() {}, mostrar: (...args: unknown[]) => void mostrados.push(args) },
  })
  return { host, m, mostrados, noPainel }
}

beforeEach(() => {
  editor.comandos.length = 0
  editor.externos.length = 0
  editor.erros.length = 0
  editor.gravacoes.length = 0
  editor.externoAceita = true
})

afterAll(() => {
  rmSync(raiz, { recursive: true, force: true })
  rmSync(fora, { recursive: true, force: true })
})

const nomes = () => editor.comandos.map(c => c[0])

describe('abrir o que foi entregue', () => {
  it('a página abre no navegador, o Markdown na prévia, a imagem no editor (prévia de imagem)', async () => {
    const { host } = montar()
    await host.tratar({ tipo: 'abrirArquivo', caminho: 'saidas/carrossel/slides.html', modo: 'ver' })
    expect(editor.externos).toEqual([path.join(raiz, 'saidas/carrossel/slides.html')])
    await host.tratar({ tipo: 'abrirArquivo', caminho: 'saidas/carrossel/legenda.md' })
    await host.tratar({ tipo: 'abrirArquivo', caminho: 'saidas/carrossel/slide-1.png', modo: 'ver' })
    expect(nomes()).toEqual(['markdown.showPreview', 'vscode.open'])
  })

  it("'editar' abre o HTML como texto", async () => {
    const { host } = montar()
    await host.tratar({ tipo: 'abrirArquivo', caminho: 'saidas/carrossel/slides.html', modo: 'editar' })
    expect(editor.externos).toEqual([])
    expect(nomes()).toEqual(['vscode.open'])
  })

  it('sem navegador (editor remoto), a página cai no editor', async () => {
    const { host } = montar()
    editor.externoAceita = false
    await host.tratar({ tipo: 'abrirArquivo', caminho: 'saidas/carrossel/slides.html' })
    expect(nomes()).toEqual(['vscode.open'])
  })

  it('"Abrir a pasta" mostra no gerenciador de arquivos do sistema', async () => {
    const { host } = montar()
    await host.tratar({ tipo: 'abrirPasta', caminho: 'saidas/carrossel' })
    expect(nomes()).toEqual(['revealFileInOS'])
  })

  it('link pra fora da pasta do negócio não abre nada e diz por quê', async () => {
    const { host } = montar()
    await host.tratar({ tipo: 'abrirArquivo', caminho: path.join(fora, 'id_rsa') })
    await host.tratar({ tipo: 'abrirArquivo', caminho: '../' + path.basename(fora) + '/id_rsa' })
    await host.tratar({ tipo: 'abrirArquivo', caminho: 'atalho/id_rsa' }) // link simbólico pra fora
    await host.tratar({ tipo: 'abrirPasta', caminho: '..' })
    expect(editor.comandos).toEqual([])
    expect(editor.externos).toEqual([])
    expect(editor.erros).toEqual(Array(4).fill('Esse caminho fica fora da pasta do negócio.'))
  })

  it('mensagem com forma errada é ignorada', async () => {
    const { host } = montar()
    await host.tratar({ tipo: 'abrirArquivo', caminho: ['/etc/passwd'] } as never)
    expect(editor.comandos).toEqual([])
    expect(editor.erros).toEqual([])
  })
})

describe('mandar com outro agente ou modelo', () => {
  it('vale só pra esse envio: não grava configuração nenhuma', async () => {
    const { host, m } = montar()
    await host.recarregarWorkspace()
    await host.tratar({ tipo: 'rodar', pedido: 'um post', agente: 'codex', modelo: 'gpt-5.5' })
    expect(m.iniciadas[0]).toMatchObject({ agente: 'codex', modelo: 'gpt-5.5', pedido: 'um post', pasta: raiz })
    expect(editor.gravacoes).toEqual([])
    // o seguinte, sem agente, volta pro padrão da casa com o modelo configurado
    await host.tratar({ tipo: 'rodar', pedido: 'outro' })
    expect(m.iniciadas[1]).toMatchObject({ agente: 'claude', modelo: 'opus' })
  })

  it('a cobrança: plano sem chave, chave com chave guardada', async () => {
    const semChave = montar()
    await semChave.host.tratar({ tipo: 'rodar', pedido: 'p' })
    expect(semChave.m.iniciadas[0]?.cobranca).toBe('assinatura')
    const comChave = montar({ 'mazyos.chave.claude': 'sk-ant-x' })
    await comChave.host.tratar({ tipo: 'rodar', pedido: 'p' })
    expect(comChave.m.iniciadas[0]?.cobranca).toBe('chave')
  })
})

describe('continuar e o console', () => {
  it('a continuação grava continuaDe; o console só vem pra frente, sem recarregar', async () => {
    const { host, m, mostrados } = montar()
    const anterior: Execucao = { id: 'velha', numero: 47, agente: 'claude', pedido: 'carrossel', inicio: 0, estado: 'ok', eventos: [], sessao: 's1' }
    m.historico.push(anterior)
    await host.tratar({ tipo: 'continuar', id: 'velha', pedido: 'troca a capa pra azul' })
    expect(m.iniciadas[0]).toMatchObject({ continuaDe: 'velha', sessao: 's1', pedido: 'troca a capa pra azul' })
    expect(mostrados).toEqual([['e1', true, false]])
  })

  it('o console mostrou uma OS que já saiu da bancada: o painel fica sabendo que ela foi vista (engenharia-1)', () => {
    const { host, m, noPainel } = montar()
    m.historico.push(
      { id: 'pronta', numero: 48, agente: 'claude', pedido: 'carrossel', inicio: 0, estado: 'ok', eventos: [] },
      { id: 'correndo', numero: 49, agente: 'claude', pedido: 'post', inicio: 0, estado: 'rodando', eventos: [] },
    )
    host.vistoNoConsole('pronta')
    host.vistoNoConsole('correndo')
    host.vistoNoConsole('nao-existe')
    expect(noPainel).toEqual([{ tipo: 'visto', id: 'pronta' }])
  })
})
