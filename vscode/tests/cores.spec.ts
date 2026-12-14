// A guarda da cor: toda cor nasce em tokens.css (noite, dia e alto contraste). Nenhum outro .css,
// nenhum componente e nenhum desenho da webview escreve cor na mão. As duas exceções são de
// propósito e estão escritas aqui: a reserva laranja dos emblemas (o script que gera os SVG do
// gaveteiro rápido troca exatamente essa string) e o branco e preto de máscara SVG (luminância,
// não cor que se vê).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const W = path.resolve(__dirname, '..', 'webview')
const LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(|\blab\(/
const NOMEADA = /:\s*(?:[^;{}]*\s)?(white|black|red|green|blue|orange|gray|grey|yellow|purple|pink|brown|silver|gold)\b/i
const sem = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

function arquivos(dir: string, ext: RegExp): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n)
    return statSync(p).isDirectory() ? arquivos(p, ext) : ext.test(n) ? [p] : []
  })
}

const PERMITIDO = [
  "var(--mz-laranja, #f26122)", // a reserva dos emblemas (scripts/gerar-emblemas.mjs)
  'fill="#fff"', // máscara SVG
  'stroke="#000"', // máscara SVG
]

describe('a cor mora em tokens.css', () => {
  it('nenhum .css fora de tokens.css tem literal de cor nem cor por nome', () => {
    const achados: string[] = []
    for (const f of arquivos(path.join(W, 'estilos'), /\.css$/).filter((f) => !f.endsWith('tokens.css'))) {
      sem(readFileSync(f, 'utf8'))
        .split('\n')
        .forEach((l, i) => {
          if (LITERAL.test(l) || NOMEADA.test(l)) achados.push(`${path.basename(f)}:${i + 1}: ${l.trim()}`)
        })
    }
    expect(achados).toEqual([])
  })

  it('nenhum componente nem desenho da webview escreve cor na mão (o mock é dado de mentira e fica de fora)', () => {
    const achados: string[] = []
    for (const f of arquivos(W, /\.tsx?$/).filter((f) => !f.endsWith('mock.ts'))) {
      sem(readFileSync(f, 'utf8'))
        .split('\n')
        .forEach((l, i) => {
          const limpa = PERMITIDO.reduce((t, p) => t.split(p).join(''), l)
          if (LITERAL.test(limpa)) achados.push(`${path.relative(W, f)}:${i + 1}: ${l.trim()}`)
        })
    }
    expect(achados).toEqual([])
  })

  it('tokens.css tem os três blocos (noite, dia, alto contraste), e o que o dia e o contraste redefinem existe de noite', () => {
    const t = readFileSync(path.join(W, 'estilos', 'tokens.css'), 'utf8')
    const bloco = (seletor: RegExp) => {
      const i = t.search(seletor)
      expect(i, String(seletor)).toBeGreaterThanOrEqual(0)
      return new Set([...t.slice(i, t.indexOf('\n}', i)).matchAll(/(--mz-[\w-]+)\s*:/g)].map((m) => m[1] ?? ''))
    }
    const noite = bloco(/:root,\s*\nbody\.vscode-dark/)
    const dia = bloco(/\nbody\.vscode-light,/)
    const contraste = bloco(/\nbody\.vscode-high-contrast,/)
    expect(noite.size).toBeGreaterThan(300)
    expect([...dia].filter((n) => !noite.has(n))).toEqual([])
    expect([...contraste].filter((n) => !noite.has(n) && !n.startsWith('--mz-hc-') && !n.startsWith('--mz-reserva-hc'))).toEqual([])
  })

  // engenharia-7: o arquivo de tokens não carrega peso morto
  const tokens = readFileSync(path.join(W, 'estilos', 'tokens.css'), 'utf8')
  const declaracoes = (seletor: RegExp) => {
    const i = tokens.search(seletor)
    const m = new Map<string, string>()
    for (const d of tokens.slice(i, tokens.indexOf('\n}', i)).matchAll(/(--mz-[\w-]+)\s*:\s*([^;]+);/g)) m.set(d[1] ?? '', (d[2] ?? '').trim())
    return m
  }

  it('o dia não repete um literal da noite: o body herda o valor de :root', () => {
    const noite = declaracoes(/:root,\s*\nbody\.vscode-dark/)
    const dia = declaracoes(/\nbody\.vscode-light,/)
    // (um var() se repete de propósito: ele resolve no body, com as cores do dia)
    expect([...dia].filter(([n, v]) => !v.includes('var(') && noite.get(n) === v).map(([n]) => n)).toEqual([])
  })

  it('todo token definido é lido por alguém (CSS, componente, ou tempo()/curva() de util.ts)', () => {
    const fora = arquivos(W, /\.(css|tsx?)$/)
      .filter((a) => !a.endsWith(`${path.sep}tokens.css`))
      .map((a) => readFileSync(a, 'utf8'))
      .join('\n')
    const ladoDireito = [...tokens.matchAll(/--mz-[\w-]+\s*:\s*([^;]+);/g)].map((m) => m[1] ?? '').join('\n')
    const lidos = new Set([...`${fora}\n${ladoDireito}`.matchAll(/--mz-[\w-]+/g)].map((m) => m[0]))
    const porNome = new Set([...fora.matchAll(/\b(?:tempo|curva)\(\s*'([\w-]+)'/g)].map((m) => m[1] ?? ''))
    const definidos = new Set([...tokens.matchAll(/(--mz-[\w-]+)\s*:/g)].map((m) => m[1] ?? ''))
    const marca = new Set(['--mz-vermelho']) // a paleta da marca fica inteira, mesmo a cor que a tela ainda não usa
    const semUso = [...definidos].filter((n) => {
      const nome = n.slice('--mz-'.length)
      return !lidos.has(n) && !marca.has(n) && !porNome.has(nome) && !porNome.has(nome.replace(/^d-/, ''))
    })
    expect(semUso).toEqual([])
  })

  it('a guarda pega o que tem de pegar', () => {
    expect(LITERAL.test('color: #ff6a1f;')).toBe(true)
    expect(LITERAL.test('background: rgba(0, 0, 0, 0.3);')).toBe(true)
    expect(NOMEADA.test('color: white;')).toBe(true)
    expect(NOMEADA.test('border: 1px solid CanvasText;')).toBe(false)
    expect(LITERAL.test('color: var(--mz-laranja);')).toBe(false)
  })
})
