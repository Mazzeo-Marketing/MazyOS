// As decisões do host sobre um envio e sobre abrir o que foi entregue: quem faz só praquele envio,
// a cobrança, a forma das mensagens, o caminho preso na pasta do negócio e como cada tipo abre.
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { comoAbrir, dentroDaRaiz } from '../src/nucleo/arquivos'
import { cobrancaDe, mensagemValida, quemFazOEnvio } from '../src/nucleo/envio'
import type { AgenteId } from '../src/shared/protocolo'

const modelos: Record<AgenteId, string | null> = { claude: 'opus', codex: 'gpt-5.5-codex', antigravity: null }
const modeloDe = (id: AgenteId) => modelos[id]

describe('quem faz este envio', () => {
  it('sem agente nem modelo, o padrão da casa', () => {
    expect(quemFazOEnvio({}, 'claude', modeloDe)).toEqual({ agente: 'claude', modelo: 'opus' })
  })

  it('passar pro GPT vale só pra esse envio, com o modelo configurado dele', () => {
    expect(quemFazOEnvio({ agente: 'codex' }, 'claude', modeloDe)).toEqual({ agente: 'codex', modelo: 'gpt-5.5-codex' })
  })

  it('mandar com outro modelo: o modelo pedido; null ou em branco, o padrão do programa', () => {
    expect(quemFazOEnvio({ agente: 'claude', modelo: 'haiku' }, 'claude', modeloDe)).toEqual({ agente: 'claude', modelo: 'haiku' })
    expect(quemFazOEnvio({ modelo: null }, 'claude', modeloDe)).toEqual({ agente: 'claude', modelo: null })
    expect(quemFazOEnvio({ modelo: '  ' }, 'claude', modeloDe)).toEqual({ agente: 'claude', modelo: null })
  })

  it('agente estranho cai no padrão', () => {
    expect(quemFazOEnvio({ agente: 'gemini' }, 'antigravity', modeloDe)).toEqual({ agente: 'antigravity', modelo: null })
  })
})

describe('a cobrança gravada no começo', () => {
  it('chave guardada é chave, mesmo com a conta conectada', () => {
    expect(cobrancaDe({ estado: 'conectado', metodo: 'assinatura', detalhe: 'Max' }, true)).toBe('chave')
  })

  it('conectado pela conta é o plano; pela chave do próprio programa, chave', () => {
    expect(cobrancaDe({ estado: 'conectado', metodo: 'assinatura', detalhe: 'Max' }, false)).toBe('assinatura')
    expect(cobrancaDe({ estado: 'conectado', metodo: 'chave' }, false)).toBe('chave')
  })

  it('sem saber, nada', () => {
    expect(cobrancaDe({ estado: 'verificando' }, false)).toBeUndefined()
    expect(cobrancaDe({ estado: 'conectado' }, false)).toBeUndefined()
  })
})

describe('a forma das mensagens da interface', () => {
  it('as certas passam', () => {
    expect(mensagemValida({ tipo: 'pronto' })).toBe(true)
    expect(mensagemValida({ tipo: 'rodar', pedido: 'oi' })).toBe(true)
    expect(mensagemValida({ tipo: 'rodar', pedido: 'oi', skill: 'seo', agente: 'codex', modelo: null })).toBe(true)
    expect(mensagemValida({ tipo: 'abrirArquivo', caminho: 'saidas/a.png', modo: 'ver' })).toBe(true)
    expect(mensagemValida({ tipo: 'escolherModelo', agente: 'claude', modelo: 'opus' })).toBe(true)
  })

  it('campo que vira caminho, endereço ou comando tem de ser texto; agente, um dos três', () => {
    expect(mensagemValida(null)).toBe(false)
    expect(mensagemValida('rodar')).toBe(false)
    expect(mensagemValida({ tipo: 'abrirArquivo', caminho: ['/etc/passwd'] })).toBe(false)
    expect(mensagemValida({ tipo: 'abrirArquivo', caminho: 'a.md', modo: 'executar' })).toBe(false)
    expect(mensagemValida({ tipo: 'abrirExterno', url: { toString: () => 'https://x' } })).toBe(false)
    expect(mensagemValida({ tipo: 'rodar', pedido: 'oi', agente: 'gemini' })).toBe(false)
    expect(mensagemValida({ tipo: 'copiar' })).toBe(false)
    expect(mensagemValida({ tipo: 'apagarTudo' })).toBe(false)
  })
})

describe('o caminho fica dentro da pasta do negócio', () => {
  const raiz = '/Users/ana/padaria'

  it('relativo e absoluto de dentro passam', () => {
    expect(dentroDaRaiz(raiz, 'saidas/a.png', path.posix)).toBe('/Users/ana/padaria/saidas/a.png')
    expect(dentroDaRaiz(raiz, '/Users/ana/padaria/legenda.md', path.posix)).toBe('/Users/ana/padaria/legenda.md')
    expect(dentroDaRaiz(raiz, 'saidas/../legenda.md', path.posix)).toBe('/Users/ana/padaria/legenda.md')
    expect(dentroDaRaiz(raiz, '..arquivo-com-pontos.md', path.posix)).toBe('/Users/ana/padaria/..arquivo-com-pontos.md')
    expect(dentroDaRaiz(raiz, '.', path.posix)).toBe('/Users/ana/padaria')
  })

  it('o link da resposta que aponta pra fora não abre', () => {
    expect(dentroDaRaiz(raiz, '/Users/ana/.ssh/id_rsa', path.posix)).toBeUndefined()
    expect(dentroDaRaiz(raiz, '../../outra-empresa/_memoria/empresa.md', path.posix)).toBeUndefined()
    expect(dentroDaRaiz(raiz, '..', path.posix)).toBeUndefined()
    expect(dentroDaRaiz(raiz, '/Users/ana/padaria-concorrente/a.md', path.posix)).toBeUndefined()
    expect(dentroDaRaiz(raiz, '', path.posix)).toBeUndefined()
  })

  it('no Windows, outro disco e barra invertida também não', () => {
    const w = 'C:\\Users\\ana\\padaria'
    expect(dentroDaRaiz(w, 'saidas\\a.png', path.win32)).toBe('C:\\Users\\ana\\padaria\\saidas\\a.png')
    expect(dentroDaRaiz(w, 'D:\\segredos.txt', path.win32)).toBeUndefined()
    expect(dentroDaRaiz(w, '..\\..\\x.md', path.win32)).toBeUndefined()
  })
})

describe('como cada tipo abre', () => {
  it("'ver' (o padrão): página no navegador, Markdown na prévia, PDF no programa, imagem no editor (prévia)", () => {
    expect(comoAbrir('saidas/carrossel/slides.html')).toBe('navegador')
    expect(comoAbrir('saidas/legenda.MD')).toBe('previa-markdown')
    expect(comoAbrir('saidas/proposta.pdf')).toBe('programa')
    expect(comoAbrir('saidas/slide-1.png')).toBe('editor')
    expect(comoAbrir('saidas/leads.csv')).toBe('editor')
  })

  it("'editar' abre sempre no editor", () => {
    expect(comoAbrir('saidas/carrossel/slides.html', 'editar')).toBe('editor')
    expect(comoAbrir('saidas/legenda.md', 'editar')).toBe('editor')
  })
})
