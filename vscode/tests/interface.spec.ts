// Guardas da interface (webview/): nada de biblioteca de ícones, a entrada do CSS importa
// arquivos que existem, as seis poses do Mazy que o balcão usa estão lá, nada fica solto (componente,
// fonte ou imagem que ninguém usa) e nenhum resto da rodada 2 volta.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const webview = path.resolve(__dirname, '..', 'webview')

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap(nome => {
    const caminho = path.join(pasta, nome)
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho]
  })
}

describe('interface da Oficina', () => {
  it('nenhum import de biblioteca de ícones (lucide) nem do antigo icones.tsx', () => {
    const codigo = arquivos(webview).filter(a => /\.(ts|tsx)$/.test(a))
    for (const a of codigo) {
      const texto = readFileSync(a, 'utf8')
      expect(texto, path.relative(webview, a)).not.toMatch(/from ['"]lucide-react['"]/)
      expect(texto, path.relative(webview, a)).not.toMatch(/from ['"][./]*icones['"]/)
    }
    expect(existsSync(path.join(webview, 'icones.tsx'))).toBe(false)
  })

  it('main.tsx importa só a entrada mazyos.css, e ela importa arquivos que existem', () => {
    const main = readFileSync(path.join(webview, 'main.tsx'), 'utf8')
    expect([...main.matchAll(/import ['"](.+\.css)['"]/g)].map(m => m[1])).toEqual(['./estilos/mazyos.css'])
    const entrada = readFileSync(path.join(webview, 'estilos', 'mazyos.css'), 'utf8')
    const importados = [...entrada.matchAll(/@import url\("([^"]+)"\)/g)].map(m => m[1] ?? '')
    expect(importados.length).toBeGreaterThanOrEqual(20)
    for (const css of importados) expect(existsSync(path.join(webview, 'estilos', css)), css).toBe(true)
    // todo .css da pasta entra pela entrada (nada solto, nada esquecido)
    const naPasta = readdirSync(path.join(webview, 'estilos')).filter(n => n.endsWith('.css') && n !== 'mazyos.css').sort()
    expect([...importados].sort()).toEqual(naPasta)
  })

  it('as quatro poses do mestre, em 240 e 480 (e em 720 as três que aparecem grandes no console), e nenhuma pose antiga', () => {
    const imagens = readdirSync(path.join(webview, 'imagens')).sort()
    const esperadas = [
      ...['bancada', 'mestre', 'pane', 'pronto'].flatMap(p => [`mazy-${p}-240.webp`, `mazy-${p}-480.webp`]),
      ...['mestre', 'pane', 'pronto'].map(p => `mazy-${p}-720.webp`),
    ].sort()
    expect(imagens).toEqual(esperadas)
    const balcao = readFileSync(path.join(webview, 'estilos', 'bancada.css'), 'utf8')
    for (const p of ['mestre', 'bancada', 'pronto', 'pane']) expect(balcao).toContain(`data-pose='${p}'`)
  })

  it('todo componente é importado por alguém', () => {
    const codigo = arquivos(webview).filter(a => /\.(ts|tsx)$/.test(a))
    for (const nome of readdirSync(path.join(webview, 'componentes')).filter(n => n.endsWith('.tsx'))) {
      const base = nome.replace(/\.tsx$/, '')
      const usado = codigo.some(a => !a.endsWith(nome) && new RegExp(`from ['"][./]*(componentes/)?${base}['"]`).test(readFileSync(a, 'utf8')))
      expect(usado, nome).toBe(true)
    }
  })

  it('toda fonte e toda imagem da pasta entra pelo CSS', () => {
    const css = readdirSync(path.join(webview, 'estilos')).map(n => readFileSync(path.join(webview, 'estilos', n), 'utf8')).join('\n')
    for (const pasta of ['fontes', 'imagens']) {
      for (const nome of readdirSync(path.join(webview, pasta)).filter(n => /\.(woff2?|webp|png|svg)$/.test(n))) {
        expect(css, `${pasta}/${nome}`).toContain(`../${pasta}/${nome}`)
      }
    }
  })

  it('nenhum resto da rodada 2: asterisco, mazyos-marca, poses antigas', () => {
    const raiz = path.resolve(webview, '..')
    const textos = [...arquivos(webview), ...arquivos(path.join(raiz, 'src')), path.join(raiz, 'package.json')].filter(a => /\.(ts|tsx|css|json|html)$/.test(a))
    for (const a of textos) {
      const texto = readFileSync(a, 'utf8')
      const onde = path.relative(raiz, a)
      expect(texto, onde).not.toMatch(/✱|mazyos-marca|mazyos-asterisco/)
      expect(texto, onde).not.toMatch(/mazy-(joinha|trabalhando|apontando|pensando)\.webp|mesa\.webp/)
    }
  })

  it('o cardápio rápido do editor tem o emblema de cada skill, nos dois temas', () => {
    const pasta = path.resolve(webview, '..', 'media', 'emblemas')
    const skills = readdirSync(path.resolve(webview, '..', '..', 'skills')).filter(n => existsSync(path.resolve(webview, '..', '..', 'skills', n, 'SKILL.md')))
    expect(skills).toHaveLength(17)
    for (const skill of skills) for (const tema of ['claro', 'escuro']) expect(existsSync(path.join(pasta, `${skill}-${tema}.svg`)), `${skill}-${tema}`).toBe(true)
  })
})
