// A guarda do vocabulário da oficina (DECISAO-OFICINA, "Nunca na tela"). Lê o texto que alguém
// pode ver — literais de string, modelos de texto e texto de JSX da webview, do host, da casca, do
// catálogo, do mock e do mod do terminal, mais o README e a apresentação do package.json — e falha
// se uma palavra do tema antigo voltar. Identificador, chave de protocolo e nome de classe não
// contam: só entra o literal que tem cara de frase (tem espaço, ou começa com maiúscula).
// Voltou uma palavra de propósito? Ela precisa sair da tela, não deste teste.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const V = path.resolve(__dirname, '..')
const RAIZ = path.resolve(V, '..')

/** As palavras do Balcão e das direções que não entraram. Comparação sem caixa, por palavra inteira. */
export const PROIBIDAS: readonly string[] = [
  'senha', 'senhas', 'comanda', 'comandas', 'cardápio', 'cardápios', 'caderneta', 'pra levar',
  'comprovante', 'notinha', 'balcão', 'balconista', 'fita', 'trilho', 'ficha', 'fichas', 'claveiro',
  'crachá', 'crachás', 'scanner', 'visor', 'conta-giros', 'estágio', 'estágios', 'batida', 'batidas',
  'GRAVOU', 'ENTROU', 'bandeja', 'prato', 'pratos', 'sob medida', 'caderno', 'FL 1', 'sem medida',
  'cotar', 'produção', 'engatar', 'fornalha', 'fornalhas', 'bancada grande', 'porta fechada',
  'Mais alguma coisa', 'mesma comanda', 'Relatório do motor', 'Forjado pelo', 'Pane de modelo',
  'preparando', 'pode retirar', 'Cancelar pedido', 'Desligar', 'pedido', 'pedidos',
]

/**
 * Os acréscimos da TRIAGEM (decisão 3), na extensão e no mod: a OS é feminina ("Parada por você"),
 * `envio` sai (é "esta OS"), `direto` não é palavra da casa nem como palavra comum e `aparelho` não é
 * palavra de tela (o nome dele é leitor de OS).
 */
export const PROIBIDAS_NA_CASA: readonly string[] = [
  'envio', 'envios', 'aparelho', 'aparelhos', 'direto', 'Parado por você', 'Parado no passo',
  'Conferindo o aparelho',
]

/** Só na extensão: quem usa o editor não está num terminal; a conversa abre "aqui embaixo, no editor". */
export const PROIBIDAS_NA_EXTENSAO: readonly string[] = ['terminal', 'terminais']

/** Seletor, variável e atributo (sem espaço): não é frase. Markdown que começa com # é frase. */
const PODE = [
  /^\s*(?:\.|#|\[|:|@|--|mz-|data-|aria-)/, // seletor, variável, atributo
]

function arquivos(dir: string, ext: RegExp, fora: RegExp = /node_modules|dist/): string[] {
  const out: string[] = []
  for (const nome of readdirSync(dir)) {
    const p = path.join(dir, nome)
    if (fora.test(p)) continue
    if (statSync(p).isDirectory()) out.push(...arquivos(p, ext, fora))
    else if (ext.test(nome)) out.push(p)
  }
  return out
}

/** As frases de um arquivo TS/TSX: literais, pedaços de modelo e texto de JSX. */
export function frasesDe(arquivo: string): { texto: string; linha: number }[] {
  const fonte = ts.createSourceFile(arquivo, readFileSync(arquivo, 'utf8'), ts.ScriptTarget.Latest, true,
    arquivo.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const out: { texto: string; linha: number }[] = []
  const pega = (n: ts.Node, texto: string) => {
    const t = texto.replace(/\s+/g, ' ').trim()
    if (!t || (!/\s/.test(t) && PODE.some((r) => r.test(t)))) return
    if (!/\s/.test(t) && !/^[A-ZÀ-Ú]/.test(t)) return // chave, id, classe
    out.push({ texto: t, linha: fonte.getLineAndCharacterOfPosition(n.getStart()).line + 1 })
  }
  const anda = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) return
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) pega(n, n.text)
    else if (ts.isTemplateExpression(n)) {
      pega(n, [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(' … '))
    } else if (ts.isJsxText(n)) pega(n, n.text)
    ts.forEachChild(n, anda)
  }
  anda(fonte)
  return out
}

/** Em caixa alta na lista (canal da leitura, folha), a caixa conta; o resto compara sem caixa. */
const comPalavra = (texto: string, palavra: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}_-])${palavra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_-])`,
    palavra === palavra.toUpperCase() ? 'u' : 'iu',
  ).test(texto)

function achados(textos: { onde: string; texto: string }[], lista: readonly string[] = PROIBIDAS): string[] {
  const out: string[] = []
  for (const { onde, texto } of textos)
    for (const p of lista) if (comPalavra(texto, p)) out.push(`${onde}: "${p}" em ${JSON.stringify(texto.slice(0, 140))}`)
  return out
}

/** O que a pessoa vê vindo de código: a webview inteira, a casca, o host e o mod do terminal. */
const CODIGO = [
  ...arquivos(path.join(V, 'webview'), /\.tsx?$/),
  ...arquivos(path.join(V, 'src', 'ui'), /\.ts$/),
  ...arquivos(path.join(V, 'src', 'shared'), /\.ts$/),
  path.join(V, 'src', 'host.ts'),
  path.join(V, 'src', 'extension.ts'),
  path.join(V, 'src', 'execucoes.ts'),
  path.join(V, 'src', 'nucleo', 'catalogo.ts'),
  path.join(V, 'src', 'nucleo', 'sistema.ts'),
  ...arquivos(path.join(RAIZ, 'hooks'), /\.tsx?$/).filter((a) => !/sistema\.ts$/.test(a)),
]

/** As frases de uma lista de arquivos, com o lugar de cada uma. */
const frasesDosArquivos = (lista: readonly string[]) =>
  lista.flatMap((a) => frasesDe(a).map(({ texto, linha }) => ({ onde: `${path.relative(RAIZ, a)}:${linha}`, texto })))

/**
 * O que a pessoa vê na extensão. As regras que vão pro motor (`nucleo/sistema.ts`) ficam de fora:
 * são lidas pelo motor, não pela pessoa.
 */
const DA_EXTENSAO = CODIGO.filter((a) => a.startsWith(V + path.sep) && !/nucleo[\\/]sistema\.ts$/.test(a))
const DO_MOD = CODIGO.filter((a) => a.startsWith(path.join(RAIZ, 'hooks') + path.sep))

describe('o vocabulário da oficina', () => {
  it('a lista guarda o que a decisão tirou da tela', () => {
    for (const p of ['senha', 'comanda', 'cardápio', 'caderneta', 'pra levar', 'comprovante', 'balcão', 'fita', 'trilho', 'crachá'])
      expect(PROIBIDAS).toContain(p)
  })

  it('nenhuma frase da webview, da casca, do host, do mock e do terminal usa palavra do tema antigo', () => {
    const textos = CODIGO.flatMap((a) =>
      frasesDe(a).map(({ texto, linha }) => ({ onde: `${path.relative(RAIZ, a)}:${linha}`, texto })),
    )
    expect(textos.length).toBeGreaterThan(500)
    expect(achados(textos)).toEqual([])
  })

  it('nem o README da extensão, o da raiz e a apresentação do package.json', () => {
    const pacote = JSON.parse(readFileSync(path.join(V, 'package.json'), 'utf8'))
    const apresentacao = JSON.stringify([pacote.displayName, pacote.description, pacote.contributes])
    const textos = [
      { onde: 'vscode/README.md', texto: readFileSync(path.join(V, 'README.md'), 'utf8') },
      { onde: 'README.md', texto: readFileSync(path.join(RAIZ, 'README.md'), 'utf8') },
      { onde: 'vscode/package.json', texto: apresentacao },
    ]
    expect(achados(textos)).toEqual([])
  })

  it('a extensão segue os acréscimos da triagem: OS feminina, sem envio, sem direto, sem aparelho, sem terminal', () => {
    const textos = frasesDosArquivos(DA_EXTENSAO)
    expect(textos.length).toBeGreaterThan(400)
    expect(achados(textos, [...PROIBIDAS_NA_CASA, ...PROIBIDAS_NA_EXTENSAO])).toEqual([])
  })

  it('o mod também (lá a pessoa está num terminal, então a palavra pode)', () => {
    const textos = frasesDosArquivos(DO_MOD)
    expect(textos.length).toBeGreaterThan(100)
    expect(achados(textos, PROIBIDAS_NA_CASA)).toEqual([])
  })

  it('a tecla travada continua com o próprio rótulo: nenhuma tecla se chama "Na bancada"', () => {
    const teclas = arquivos(path.join(V, 'webview'), /\.tsx$/).flatMap((a) =>
      [...readFileSync(a, 'utf8').matchAll(/rotulo\w*\s*[=:]\s*\{?\s*['"`]Na bancada['"`]/g)].map(() => path.relative(RAIZ, a)),
    )
    expect(teclas).toEqual([])
  })

  it('o README da extensão chama o leitor de OS pelo nome e abre a conversa no editor', () => {
    const texto = readFileSync(path.join(V, 'README.md'), 'utf8')
    expect(achados([{ onde: 'vscode/README.md', texto }], ['aparelho', 'aparelhos', 'envio', 'direto'])).toEqual([])
    expect(texto).not.toMatch(/abre no terminal|perguntas no terminal|login do Claude Code no terminal/)
  })

  it('a guarda pega a palavra inteira, sem pegar pedaço de outra', () => {
    expect(achados([{ onde: 'x', texto: 'Senha 048' }])).toHaveLength(1)
    expect(achados([{ onde: 'x', texto: 'O visor apagou' }])).toHaveLength(1)
    expect(achados([{ onde: 'x', texto: 'Profissional e direto' }])).toHaveLength(0)
    expect(achados([{ onde: 'x', texto: 'pedidos-de-compra.csv' }])).toHaveLength(0)
    expect(achados([{ onde: 'x', texto: 'Entrou? Fecha o login.' }])).toHaveLength(0)
    expect(achados([{ onde: 'x', texto: 'ENTROU no motor' }])).toHaveLength(1)
    expect(achados([{ onde: 'x', texto: 'Parado por você' }], PROIBIDAS_NA_CASA)).toHaveLength(1)
    expect(achados([{ onde: 'x', texto: 'Parada por você' }], PROIBIDAS_NA_CASA)).toHaveLength(0)
    expect(achados([{ onde: 'x', texto: 'Abri num terminal' }], PROIBIDAS_NA_EXTENSAO)).toHaveLength(1)
    expect(achados([{ onde: 'x', texto: 'Diretoria' }], PROIBIDAS_NA_CASA)).toHaveLength(0)
  })
})
