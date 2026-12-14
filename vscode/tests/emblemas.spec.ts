// As peças da Oficina (webview/emblemas.tsx): toda skill tem emblema, o desconhecido cai no
// genérico, o tipo do arquivo sai certo e nenhum ícone usado na interface fica sem desenho.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'

import { METADADOS } from '../src/nucleo/catalogo'

// O módulo é .tsx da webview (outro tsconfig, com JSX): carregado pelo vitest em tempo de
// execução, com a forma que o teste usa declarada aqui.
type Peca = (props: Record<string, unknown>) => unknown
type Emblemas = {
  Emblema: Peca
  Recorte: Peca
  Icone: Peca
  Cracha: Peca
  MarcaArquivo: Peca
  tipoDoArquivo: (caminho: string) => string
  temEmblema: (skill: string) => boolean
  SKILLS_COM_EMBLEMA: readonly string[]
  NOMES_ICONES: readonly string[]
  AGENTES_COM_CRACHA: readonly string[]
  TIPOS_ARQUIVO: readonly string[]
}

const ALVO = '../webview/emblemas.tsx'
let m: Emblemas

beforeAll(async () => {
  m = (await import(/* @vite-ignore */ ALVO)) as Emblemas
})

const raizExtensao = path.resolve(__dirname, '..')
const pastaSkills = path.resolve(raizExtensao, '..', 'skills')

const desenhar = (peca: Peca, props: Record<string, unknown>): string =>
  renderToStaticMarkup(createElement(peca as never, props))

/** Os `d` dos caminhos de um SVG (o que de fato é desenhado). */
const caminhos = (svg: string): string[] => [...svg.matchAll(/ d="([^"]*)"/g)].map(r => r[1] ?? '')

describe('emblemas das skills', () => {
  it('toda skill do plugin (skills/) tem emblema', () => {
    const skills = readdirSync(pastaSkills).filter(n => statSync(path.join(pastaSkills, n)).isDirectory())
    expect(skills.length).toBe(17)
    for (const skill of skills) expect(m.temEmblema(skill), skill).toBe(true)
  })

  it('toda skill do catálogo da extensão tem emblema, e não sobra emblema sem skill', () => {
    expect([...m.SKILLS_COM_EMBLEMA].sort()).toEqual(Object.keys(METADADOS).sort())
  })

  it('cada skill tem um desenho próprio, em 18 e em 24 px', () => {
    for (const tamanho of [18, 24]) {
      const vistos = new Set<string>()
      for (const skill of m.SKILLS_COM_EMBLEMA) {
        const svg = desenhar(m.Emblema, { skill, tamanho })
        expect(caminhos(svg).join('').length, skill).toBeGreaterThan(0)
        vistos.add(caminhos(svg).join('|'))
      }
      expect(vistos.size).toBe(m.SKILLS_COM_EMBLEMA.length)
    }
  })

  it('skill desconhecida cai no genérico (o chaveiro da OS), igual pra qualquer nome', () => {
    const a = desenhar(m.Emblema, { skill: 'nao-existe', tamanho: 18 })
    const b = desenhar(m.Emblema, { skill: 'outra-qualquer', tamanho: 18 })
    expect(m.temEmblema('nao-existe')).toBe(false)
    expect(caminhos(a).join('').length).toBeGreaterThan(0)
    expect(a).toBe(b)
    for (const skill of m.SKILLS_COM_EMBLEMA) expect(desenhar(m.Emblema, { skill, tamanho: 18 })).not.toBe(a)
  })

  it('a ferramenta é um desenho só, na grade 24, de 20 px pra cima e, fora as miúdas, em qualquer tamanho (sem tampo)', () => {
    const miudo = desenhar(m.Emblema, { skill: 'carrossel', tamanho: 18 })
    const grande = desenhar(m.Emblema, { skill: 'carrossel', tamanho: 48 })
    expect(miudo).toContain('viewBox="0 0 24 24"')
    expect(miudo).toContain('width="18"')
    expect(caminhos(miudo)).toEqual(caminhos(grande))
    expect(caminhos(desenhar(m.Emblema, { skill: 'carrossel', tamanho: 24, tampo: true }))).toEqual(caminhos(grande))
  })

  it('o desenho de toda ferramenta cabe na grade 24 (nenhum ponto sai da caixa)', () => {
    for (const skill of m.SKILLS_COM_EMBLEMA) {
      const numeros = caminhos(desenhar(m.Emblema, { skill, tamanho: 24 }))
        .join(' ')
        .match(/-?\d+(\.\d+)?/g)
        ?.map(Number) ?? []
      expect(numeros.length, skill).toBeGreaterThan(0)
      for (const n of numeros) {
        expect(n, skill).toBeGreaterThanOrEqual(0)
        expect(n, skill).toBeLessThanOrEqual(24)
      }
    }
  })

  it('abaixo de 20 px, as quatro que empapavam usam a variante miúda, e cabem na grade', () => {
    const miudas = ['relatorio-ads', 'seo', 'criacao-canonica-de-skills', 'abrir']
    for (const skill of m.SKILLS_COM_EMBLEMA) {
      const p16 = caminhos(desenhar(m.Emblema, { skill, tamanho: 16 }))
      const p20 = caminhos(desenhar(m.Emblema, { skill, tamanho: 20 }))
      if (miudas.includes(skill)) expect(p16, skill).not.toEqual(p20)
      else expect(p16, skill).toEqual(p20)
      for (const n of p16.join(' ').match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []) {
        expect(n, skill).toBeGreaterThanOrEqual(0)
        expect(n, skill).toBeLessThanOrEqual(24)
      }
    }
  })
})

describe('o recorte da espuma (o gaveteiro de ferramentas)', () => {
  it('o bolso tem o contorno da própria ferramenta (mais o rebaixo do dedo), e a ferramenta deitada nele', () => {
    for (const skill of m.SKILLS_COM_EMBLEMA) {
      const emblema = caminhos(desenhar(m.Emblema, { skill, tamanho: 24 }))
      const recorte = desenhar(m.Recorte, { skill, tamanho: 40 })
      expect(recorte).toContain('mz-recorte__fundo')
      expect(recorte).toContain('mz-recorte__beira')
      expect(recorte).toContain('mz-recorte__ferramenta')
      expect(recorte).not.toContain('mz-recorte__aceso')
      // o bolso é desenhado uma vez (defs) e reusado (<use>); a ferramenta é o mesmo desenho
      for (const d of emblema) expect(caminhos(recorte).filter(x => x === d).length, skill).toBe(2)
      expect(recorte).toContain('<use')
      // o rebaixo do dedo: um caminho do bolso que não é da ferramenta
      expect(caminhos(recorte).filter(x => !emblema.includes(x)).length, skill).toBe(1)
      expect(recorte).toContain('aria-hidden="true"')
    }
  })

  it('na bancada: o bolso fica vazio, com o contorno aceso, e a ferramenta some', () => {
    const vazio = desenhar(m.Recorte, { skill: 'carrossel', tamanho: 40, vazio: true })
    expect(vazio).toContain('mz-recorte__aceso')
    expect(vazio).not.toContain('mz-recorte__ferramenta')
    expect(vazio).toContain('var(--mz-recorte-aceso, var(--mz-laranja))')
  })

  it('dois bolsos na mesma tela não dividem as máscaras (cada um tem os seus ids)', () => {
    const ids = (svg: string) => [...svg.matchAll(/ id="([^"]+)"/g)].map(r => r[1])
    const a = ids(desenhar(m.Recorte, { skill: 'seo', tamanho: 40 }))
    // a forma, as duas máscaras e o filtro da sombra interna
    expect(a.length).toBe(4)
    expect(new Set(a).size).toBe(4)
  })

  it('as cores vêm das propriedades do lugar, com a espuma da casa de reserva (nenhum literal)', () => {
    const svg = desenhar(m.Recorte, { skill: 'seo', tamanho: 40, vazio: true })
    expect(svg).toContain('var(--mz-recorte-fundo, var(--mz-espuma-recorte))')
    expect(svg.replace('#f26122', '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i)
  })
})

describe('tipo do arquivo entregue', () => {
  const casos: Array<[string, string]> = [
    ['saidas/carrossel/slides.html', 'html'],
    ['index.htm', 'html'],
    ['saidas/slide-1.png', 'imagem'],
    ['foto.JPG', 'imagem'],
    ['logo.svg', 'imagem'],
    ['legenda.md', 'markdown'],
    ['vendas.csv', 'planilha'],
    ['relatorio.xlsx', 'planilha'],
    ['LEIAME', 'outro'],
    ['saidas/pasta.v2/arquivo', 'outro'],
  ]
  it.each(casos)('%s → %s', (caminho, tipo) => {
    expect(m.tipoDoArquivo(caminho)).toBe(tipo)
  })

  it('todo tipo tem marca desenhada', () => {
    for (const tipo of m.TIPOS_ARQUIVO) {
      for (const tamanho of [16, 32]) expect(caminhos(desenhar(m.MarcaArquivo, { tipo, tamanho })).join('').length).toBeGreaterThan(0)
    }
  })
})

/** Nomes de ícone pedidos num arquivo: <Icone nome="x">, nome={'x'}, e icone="x" / icone: 'x'
 * (props e dados) quando o arquivo importa as peças. */
function nomesUsados(texto: string): string[] {
  const nomes: string[] = []
  for (const r of texto.matchAll(/<Icone\b[^>]*?\bnome=\{?["'`]([a-z-]+)["'`]/g)) nomes.push(r[1] ?? '')
  if (/from ['"][^'"]*emblemas['"]/.test(texto)) {
    for (const r of texto.matchAll(/\bicone(?:=\{?|:\s*)["'`]([a-z-]+)["'`]/g)) nomes.push(r[1] ?? '')
  }
  return nomes
}

describe('ícones e crachás', () => {
  it('a varredura de nomes pega os jeitos de pedir um ícone', () => {
    const exemplo = `import { Icone } from '../emblemas'
      <Icone nome="mandar" tamanho={16} /> <Icone tamanho={16} nome={'cancelar'} />
      <Tecla icone="reler" /> const x = { icone: 'pasta' }`
    expect(nomesUsados(exemplo).sort()).toEqual(['cancelar', 'mandar', 'pasta', 'reler'])
    expect(nomesUsados(`<Tecla icone="reler" />`)).toEqual([])
  })

  it('todo ícone tem desenho, miúdo e grande, e nenhum traço sai com número inválido', () => {
    for (const nome of m.NOMES_ICONES) {
      for (const tamanho of [16, 18, 24]) {
        const d = caminhos(desenhar(m.Icone, { nome, tamanho })).join('')
        expect(d.length, `${nome} ${tamanho}`).toBeGreaterThan(0)
        expect(d, `${nome} ${tamanho}`).not.toMatch(/NaN|Infinity/)
      }
    }
  })

  it('nenhum nome de ícone usado na interface fica sem desenho', () => {
    const pastaWebview = path.join(raizExtensao, 'webview')
    const arquivos: string[] = []
    const varrer = (dir: string) => {
      for (const nome of readdirSync(dir)) {
        const caminho = path.join(dir, nome)
        if (statSync(caminho).isDirectory()) varrer(caminho)
        else if (/\.tsx?$/.test(nome) && nome !== 'emblemas.tsx') arquivos.push(caminho)
      }
    }
    varrer(pastaWebview)
    const usados = new Set(arquivos.flatMap(arquivo => nomesUsados(readFileSync(arquivo, 'utf8'))))
    const semDesenho = [...usados].filter(n => !m.NOMES_ICONES.includes(n))
    expect(semDesenho).toEqual([])
  })

  it('os três crachás saem diferentes em todos os estados, e com nome viram imagem', () => {
    for (const estado of ['ativo', 'apagado', 'vago']) {
      for (const tamanho of [16, 18, 48]) {
        const desenhos = m.AGENTES_COM_CRACHA.map(agente => caminhos(desenhar(m.Cracha, { agente, estado, tamanho })).join('|'))
        expect(new Set(desenhos).size, `${estado} ${tamanho}`).toBe(3)
        for (const d of desenhos) expect(d).not.toMatch(/NaN|Infinity/)
      }
    }
    const comNome = desenhar(m.Cracha, { agente: 'claude', title: 'Claude' })
    expect(comNome).toContain('role="img"')
    expect(comNome).toMatch(/aria-labelledby="[^"]+"/)
    expect(comNome).not.toContain('aria-label=')
    expect(desenhar(m.Cracha, { agente: 'claude' })).toContain('aria-hidden="true"')
  })
})
