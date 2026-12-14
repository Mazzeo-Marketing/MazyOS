// Desenha a casca do MazyOS (o que aparece fora das duas telas) a partir de uma geometria só: a
// cabeça do Mazy (boné virado pra trás com a aba saindo atrás, à direita, e a cara em bloco com o
// chanfro de 45° da casa embaixo) e os olhos bravos recortados nela, na medida do personagem.
//
//   media/mazyos.svg            barra de atividades, grade 24, máscara (currentColor)
//   media/mazyos-vista.svg      a vista levada pra outra área, grade 16, máscara
//   media/console-escuro.svg    aba do console em duas cores: o boné preto (grafite, um degrau
//                               acima do fundo da aba, com a aresta de cima acesa), a cara em
//                               laranja de LED e os olhos pretos
//   media/console-claro.svg     no claro, o boné preto, a cara no laranja da marca (3:1 no
//                               branco da aba) e os olhos pretos
//   media/mazyos-glifos.woff    a fonte da barra de status (métrica do codicon: upem 300, ascent
//                               300, descent 0, avanço 300), três glifos na grade de 16:
//                               U+E000 mazyos-olhos           a cabeça inteira: o Mazy na oficina
//                               U+E001 mazyos-olhos-acesos    só os olhos, acesos: OS na bancada
//                               U+E002 mazyos-olhos-piscando  a piscada da chamada do pronto
//
// Uso: node scripts/gerar-casca.mjs [--saida <pasta>] [--so-svg]
// A fonte sai com svg2ttf e ttf2woff, que não são dependência da extensão: aponte
// MAZYOS_MODULOS_FONTE pra uma pasta node_modules que os tenha (sem ela, só os SVG são refeitos).
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/* ───────────────────────── geometria ───────────────────────── */

const r = n => String(Math.round(n * 1000) / 1000)
const d = (...polis) => polis.map(p => `M${p.map(([x, y]) => `${r(x)} ${r(y)}`).join('L')}Z`).join('')

// O olho esquerdo medido no personagem (icon.png, 512 px): canto de fora em cima, canto de dentro
// em cima (a aresta cai pra dentro: é o que faz o olhar bravo), pé de dentro, bico, pé de fora.
const OLHO = [[0, 0], [53, 24], [50, 61], [33, 73], [9, 58]]
const W0 = 53
const H0 = 73
export const alturaDoOlho = w => (w * H0) / W0

/** O par de olhos centrado em cx, cada um com largura w, vão g entre os cantos de dentro, topo em y. */
export function olhos(cx, y, w, g) {
  const esq = OLHO.map(([a, b]) => [cx - g / 2 - w + (a * w) / W0, y + (b * w) / W0])
  const dir = esq.map(([x, yy]) => [2 * cx - x, yy]).reverse()
  return [esq, dir]
}

/**
 * A cabeça na grade `g` (24 ou 16), com os olhos como subcaminhos (evenodd: recortados).
 * Boné: copa chanfrada a 45° e a aba saindo atrás, à direita (ele usa o boné virado). Uma folga
 * separa o boné da cara. Cara: bloco mais alto que largo, com o chanfro da casa nos dois cantos de
 * baixo. A 24 px ela ocupa 14,5 × 20 (a massa dos ícones vizinhos, que vão de 18 a 20) e a aba
 * leva a silhueta até 22,75: é ela que separa o Mazy de um rosto qualquer. As medidas ficaram
 * escolhidas lado a lado com o explorador, a busca e as extensões, a 1x e a 2x, nos dois temas.
 */
export function cabeca(g = 24, o = {}) {
  const k = g / 24
  const s = pts => pts.map(([x, y]) => [x * k, y * k])
  const { x0 = 4.75, x1 = 19.25, topo = 2, base = 22, boneAte = 8.5, folga = 1.5, chanfro = 3, aba = 3.5, olho = 4.7, vao = 2, desceOlho = 1.8, oculos = 0 } = o
  const cx = (x0 + x1) / 2
  // copa do boné: chanfro de 45° nos dois cantos de cima, a aba saindo atrás, à direita
  const c = Math.min(3.25, (boneAte - topo) * 0.6)
  const bone = [[x0, boneAte], [x0, topo + c], [x0 + c, topo], [x1 - c, topo], [x1, topo + c]]
  if (aba > 0) bone.push([x1, boneAte - 2.4], [x1 + aba, boneAte - 1.2], [x1 + aba, boneAte])
  bone.push([x1, boneAte])
  const caraTopo = boneAte + folga
  const cara = [[x0, caraTopo], [x1, caraTopo], [x1, base - chanfro], [x1 - chanfro, base], [x0 + chanfro, base], [x0, base - chanfro]]
  const [e, dd] = olhos(cx, caraTopo + desceOlho, olho, vao)
  const partes = { bone: s(bone), cara: s(cara), olhos: [s(e), s(dd)] }
  // óculos de proteção no boné: uma faixa vazada atravessando a copa
  if (oculos > 0) partes.faixa = s([[x0 - 0.01, topo + c + 0.2], [x1 + 0.01, topo + c + 0.2], [x1 + 0.01, topo + c + 0.2 + oculos], [x0 - 0.01, topo + c + 0.2 + oculos]])
  return partes
}

export function svgCabeca(g, cor = 'currentColor', comentario = '', o = {}) {
  const c = cabeca(g, o)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${g}" height="${g}" viewBox="0 0 ${g} ${g}">${comentario ? `\n  <!-- ${comentario} -->` : ''}
  <path fill="${cor}" fill-rule="evenodd" d="${d(c.bone, ...(c.faixa ? [c.faixa] : []))}${d(c.cara, ...c.olhos)}"/>
</svg>
`
}

/**
 * A cabeça da aba do console, em cores: a aba de um painel de webview é uma imagem (não máscara),
 * então o boné sai preto como o do Mazy e só a cara leva o laranja. No escuro, boné preto puro
 * some na aba (#1f1f1f): ele fica grafite, um degrau acima, e uma cópia clara deslocada pra cima
 * e pra esquerda vira a aresta acesa pela luz da oficina (de cima e da esquerda). Os olhos são
 * pretos nos dois temas, como no personagem.
 */
export function svgDaAba(tema, comentario = '') {
  const c = cabeca(16)
  const PRETO = '#0c0a09'
  const cor = tema === 'escuro'
    ? { bone: '#2b2522', luz: '#b3aaa0', cara: '#ff6a1f' }
    : { bone: PRETO, luz: null, cara: '#f26122' }
  const luz = cor.luz !== null ? `\n  <path fill="${cor.luz}" transform="translate(-0.5 -0.75)" d="${d(c.bone)}"/>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">${comentario ? `\n  <!-- ${comentario} -->` : ''}${luz}
  <path fill="${cor.bone}" d="${d(c.bone)}"/>
  <path fill="${cor.cara}" d="${d(c.cara)}"/>
  <path fill="${PRETO}" d="${d(...c.olhos)}"/>
</svg>
`
}

/**
 * Os glifos da barra de status, na grade de 16. De repouso é a cabeça inteira (a mesma da barra
 * de atividades): o Mazy na oficina. Quando entra OS na bancada, a cara apaga e só os olhos ficam
 * acesos, grandes (largura 6, vão 2,6: 8,3 de altura, a massa que a crítica pediu). Na chamada do
 * pronto ele pisca: o olho fecha na linha de baixo dele (o pé de fora, o bico e o pé de dentro),
 * com 1,9 de espessura, e continua bravo.
 */
export function olhosDaBarra() {
  const w = 6
  const h = alturaDoOlho(w)
  const [e, dd] = olhos(8, 8 - h / 2 + 0.2, w, 2.6)
  const fechado = (o, espelhado) => {
    // o pé de fora, o bico, o pé de dentro (no direito, espelhado, a ordem inverte)
    const baixo = espelhado ? [o[3], o[2], o[1]] : [o[4], o[3], o[2]]
    const cima = baixo.map(([x, y]) => [x, y - 1.9]).reverse()
    return [...baixo, ...cima]
  }
  const c = cabeca(16)
  return {
    repouso: [c.bone, c.cara, ...c.olhos],
    acesos: [e, dd],
    piscando: [fechado(e, false), fechado(dd, true)],
  }
}

/* ───────────────────────── fonte ───────────────────────── */

const U = 300 / 16
const area = pts => pts.reduce((s, [x, y], i) => {
  const [x2, y2] = pts[(i + 1) % pts.length]
  return s + (x * y2 - x2 * y)
}, 0) / 2
/** TrueType: contorno de fora no sentido horário (y pra cima), furo no anti-horário; unidades de 300. */
function contorno(pts, furo = false) {
  let q = pts.map(([x, y]) => [Math.round(x * U * 4) / 4, Math.round((16 - y) * U * 4) / 4])
  if ((!furo && area(q) > 0) || (furo && area(q) < 0)) q = q.reverse()
  return `M${q.map(([x, y]) => `${x} ${y}`).join('L')}Z`
}

export function svgDaFonte() {
  const o = olhosDaBarra()
  // na cabeça, os dois últimos contornos (os olhos) são furos
  const glifo = (nome, cod, polis, furos = 0) =>
    `<glyph glyph-name="${nome}" unicode="&#x${cod};" horiz-adv-x="300" d="${polis.map((p, i) => contorno(p, i >= polis.length - furos)).join('')}"/>`
  return `<?xml version="1.0" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg"><defs>
<font id="mazyos-glifos" horiz-adv-x="300">
<font-face font-family="mazyos-glifos" units-per-em="300" ascent="300" descent="0"/>
<missing-glyph horiz-adv-x="300"/>
${glifo('mazyos-olhos', 'E000', o.repouso, 2)}
${glifo('mazyos-olhos-acesos', 'E001', o.acesos)}
${glifo('mazyos-olhos-piscando', 'E002', o.piscando)}
</font></defs></svg>
`
}

/** Os mesmos glifos em SVG solto (pra conferir numa página, sem a fonte). */
export function svgDosGlifos() {
  const o = olhosDaBarra()
  const um = polis => `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><path fill="currentColor" fill-rule="evenodd" d="${d(...polis)}"/></svg>`
  return { repouso: um(o.repouso), acesos: um(o.acesos), piscando: um(o.piscando) }
}

/* ───────────────────────── gravar ───────────────────────── */

const aqui = path.dirname(fileURLToPath(import.meta.url))
const direto = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (direto) {
  const args = process.argv.slice(2)
  const i = args.indexOf('--saida')
  const media = i >= 0 ? path.resolve(args[i + 1]) : path.resolve(aqui, '..', 'media')
  mkdirSync(media, { recursive: true })
  const gravar = (nome, texto) => writeFileSync(path.join(media, nome), texto)

  gravar('mazyos.svg', svgCabeca(24, 'currentColor', 'Barra de atividades: a cabeça do Mazy (boné virado, cara em bloco, olhos recortados). Gerado por scripts/gerar-casca.mjs.'))
  gravar('mazyos-vista.svg', svgCabeca(16, 'currentColor', 'A vista levada pra outra área: a mesma cabeça na grade de 16. Gerado por scripts/gerar-casca.mjs.'))
  gravar('console-escuro.svg', svgDaAba('escuro', 'Aba do console no escuro: boné preto com a aresta de cima acesa, cara no laranja do LED, olhos pretos. Gerado por scripts/gerar-casca.mjs.'))
  gravar('console-claro.svg', svgDaAba('claro', 'Aba do console no claro: boné preto, cara no laranja da marca, olhos pretos. Gerado por scripts/gerar-casca.mjs.'))

  if (!args.includes('--so-svg')) {
    const modulos = process.env.MAZYOS_MODULOS_FONTE
    if (modulos === undefined) {
      console.log('SVG refeitos. A fonte não: aponte MAZYOS_MODULOS_FONTE pra um node_modules com svg2ttf e ttf2woff.')
    } else {
      const req = createRequire(path.join(path.resolve(modulos), 'x.js'))
      const svg2ttf = req('svg2ttf')
      const ttf2woff = req('ttf2woff')
      const ttf = Buffer.from(svg2ttf(svgDaFonte(), { copyright: 'MazyOS', ts: 0, version: '4.0' }).buffer)
      const woff = Buffer.from(ttf2woff(new Uint8Array(ttf)).buffer)
      gravar('mazyos-glifos.woff', woff)
      console.log(`SVG e fonte refeitos (${woff.length} bytes) em ${media}`)
    }
  }
}
