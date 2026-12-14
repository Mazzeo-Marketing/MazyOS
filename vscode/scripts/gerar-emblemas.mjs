// Exporta as 17 ferramentas (os emblemas das skills, webview/emblemas.tsx) e o chaveiro da OS
// avulsa (o emblema genérico, media/emblemas/avulsa-*) como SVG estático, um por tema, em
// media/emblemas/<skill>-claro.svg e -escuro.svg: é o desenho do gaveteiro da oficina
// levado pro gaveteiro rápido do editor (MazyOS: Abrir OS com uma ferramenta). E a tecla Abrir OS
// da barra de título da oficina (media/acao-abrir-os-<tema>.svg), do ícone `novo-pedido` (o
// chaveiro da OS com o mais). Nada de codicon de biblioteca.
// Uso: node scripts/gerar-emblemas.mjs   (rode de novo quando um emblema mudar)
import { build } from 'esbuild'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const raiz = path.resolve(aqui, '..')
const destino = path.join(raiz, 'media', 'emblemas')
const temporario = path.join(tmpdir(), `mazyos-emblemas-${process.pid}.cjs`)

await build({
  stdin: {
    contents: `
      import { createElement } from 'react'
      import { renderToStaticMarkup } from 'react-dom/server'
      import { Emblema, Icone, SKILLS_COM_EMBLEMA } from './webview/emblemas.tsx'
      // 'avulsa' não é skill: cai no genérico (o chaveiro da OS), o da OS sem ferramenta
      export const desenhos = [...SKILLS_COM_EMBLEMA, 'avulsa'].map((skill) => [skill, renderToStaticMarkup(createElement(Emblema, { skill, tamanho: 16 }))])
      export const abrirOS = renderToStaticMarkup(createElement(Icone, { nome: 'novo-pedido', tamanho: 16 }))
    `,
    resolveDir: raiz,
    loader: 'tsx',
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  jsx: 'automatic',
  outfile: temporario,
  logLevel: 'warning',
})

const { desenhos, abrirOS } = createRequire(import.meta.url)(temporario)
rmSync(temporario, { force: true })

// tinta e peça laranja por tema (as cores de ícone do editor; o laranja da marca no escuro,
// o laranja de texto no claro). O alto contraste usa o escuro (hc-black) e o claro (hc-light).
const TEMAS = {
  escuro: { tinta: '#c5c5c5', laranja: '#f26122' },
  claro: { tinta: '#424242', laranja: '#b23a07' },
}

rmSync(destino, { recursive: true, force: true })
mkdirSync(destino, { recursive: true })
for (const [skill, svg] of desenhos) {
  for (const [tema, cor] of Object.entries(TEMAS)) {
    const pintado = svg
      .replace(/var\(--mz-laranja, #f26122\)/g, cor.laranja)
      .replace(/currentColor/g, cor.tinta)
      .replace(/ (role|aria-hidden|focusable|class)="[^"]*"/g, '')
      .replace("<svg", `<svg xmlns="http://www.w3.org/2000/svg"`)
    writeFileSync(path.join(destino, `${skill}-${tema}.svg`), `${pintado}\n`)
  }
}
for (const [tema, cor] of Object.entries(TEMAS)) {
  const pintado = abrirOS
    .replace(/currentColor/g, cor.tinta)
    .replace(/ (role|aria-hidden|focusable|class)="[^"]*"/g, '')
    .replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  writeFileSync(path.join(raiz, 'media', `acao-abrir-os-${tema}.svg`), `${pintado}\n`)
}
console.log(`${desenhos.length - 1} ferramentas e a OS avulsa em ${path.relative(raiz, destino)}/ e a tecla Abrir OS em media/`)
