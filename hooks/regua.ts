// A régua: mede texto em colunas de terminal, corta, completa e quebra em linhas.

/**
 * As faixas que o terminal desenha em duas colunas: os largos do leste
 * asiático e os emoji de apresentação larga (☕, 🍞, ✅).
 */
export const LARGOS: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f], [0x231a, 0x231b], [0x2329, 0x232a], [0x23e9, 0x23ec], [0x23f0, 0x23f0],
  [0x23f3, 0x23f3], [0x25fd, 0x25fe], [0x2614, 0x2615], [0x2648, 0x2653], [0x267f, 0x267f],
  [0x2693, 0x2693], [0x26a1, 0x26a1], [0x26aa, 0x26ab], [0x26bd, 0x26be], [0x26c4, 0x26c5],
  [0x26ce, 0x26ce], [0x26d4, 0x26d4], [0x26ea, 0x26ea], [0x26f2, 0x26f3], [0x26f5, 0x26f5],
  [0x26fa, 0x26fa], [0x26fd, 0x26fd], [0x2705, 0x2705], [0x270a, 0x270b], [0x2728, 0x2728],
  [0x274c, 0x274c], [0x274e, 0x274e], [0x2753, 0x2755], [0x2757, 0x2757], [0x2795, 0x2797],
  [0x27b0, 0x27b0], [0x27bf, 0x27bf], [0x2b1b, 0x2b1c], [0x2b50, 0x2b50], [0x2b55, 0x2b55],
  [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa000, 0xa4cf],
  [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe30, 0xfe4f], [0xff00, 0xff60], [0xffe0, 0xffe6],
  [0x1f004, 0x1f004], [0x1f0cf, 0x1f0cf], [0x1f18e, 0x1f18e], [0x1f191, 0x1f19a], [0x1f200, 0x1f251],
  [0x1f300, 0x1f64f], [0x1f680, 0x1f6ff], [0x1f7e0, 0x1f7eb], [0x1f90c, 0x1f9ff], [0x1fa70, 0x1faff],
  [0x20000, 0x3fffd],
]
export const MARCA = /\p{M}/u

/** O texto na forma composta: "Pão" digitado em NFD vira o mesmo "Pão" de uma letra só. */
export function nfc(texto: string): string {
  try {
    return texto.normalize('NFC')
  } catch {
    return texto
  }
}

/** Quantas colunas um caractere ocupa: 0 pras marcas e os invisíveis, 2 pros largos, 1 pro resto. */
export function colunasDe(caractere: string): number {
  const cp = caractere.codePointAt(0) ?? 0
  if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0)) return 0
  if (
    MARCA.test(caractere) ||
    (cp >= 0x200b && cp <= 0x200f) ||
    cp === 0x2060 ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    (cp >= 0x1f3fb && cp <= 0x1f3ff) ||
    (cp >= 0xe0100 && cp <= 0xe01ef)
  ) {
    return 0
  }
  return LARGOS.some(([de, ate]) => cp >= de && cp <= ate) ? 2 : 1
}

/** Cada caractere com as colunas que ele ocupa; o que vem colado por um ZWJ (👩‍🍳) não ocupa mais nada. */
export function colunas(texto: string): { caractere: string; largo: number }[] {
  const saida: { caractere: string; largo: number }[] = []
  let colado = false
  for (const caractere of nfc(texto)) {
    if (caractere === '‍') {
      colado = true
      saida.push({ caractere, largo: 0 })
    } else {
      saida.push({ caractere, largo: colado ? 0 : colunasDe(caractere) })
      colado = false
    }
  }
  return saida
}

/** A largura do texto em colunas de terminal, não em unidades de UTF-16. */
export function larguraDe(texto: string): number {
  return colunas(texto).reduce((soma, { largo }) => soma + largo, 0)
}

/** O começo do texto que cabe em `colunas` colunas, sem partir um caractere. */
export function cortar(texto: string, limite: number): string {
  let saida = ''
  let usado = 0
  for (const { caractere, largo } of colunas(texto)) {
    if (usado + largo > limite) break
    usado += largo
    saida += caractere
  }
  return saida
}

/** O texto completado com espaços até `limite` colunas (o padEnd que conta coluna). */
export function completarAte(texto: string, limite: number): string {
  return texto + ' '.repeat(Math.max(0, limite - larguraDe(texto)))
}

/** O texto cortado pra caber em `colunas`, com reticência: as linhas do aparelho nunca quebram. */
export function caber(texto: string, limite: number): string {
  return larguraDe(texto) <= limite ? texto : `${cortar(texto, Math.max(0, limite - 1))}…`
}

/** Quebra gulosa em linhas de até `largura` colunas; palavra maior que a linha é partida. */
export function quebrar(texto: string, limite: number): string[] {
  const linhas: string[] = []
  let atual = ''
  for (let palavra of nfc(texto).split(/\s+/).filter(Boolean)) {
    while (larguraDe(palavra) > limite) {
      if (atual !== '') linhas.push(atual)
      // Um caractere largo numa coluna de uma só ainda sai, sozinho na linha.
      const pedaco = cortar(palavra, limite) || (Array.from(palavra)[0] ?? '')
      linhas.push(pedaco)
      palavra = palavra.slice(pedaco.length)
      atual = ''
    }
    if (palavra === '') continue
    if (atual === '') atual = palavra
    else if (larguraDe(atual) + 1 + larguraDe(palavra) <= limite) atual += ` ${palavra}`
    else {
      linhas.push(atual)
      atual = palavra
    }
  }
  if (atual !== '') linhas.push(atual)
  return linhas
}

/**
 * O `text-wrap: balance` do terminal: o mesmo número de linhas que a quebra
 * comum daria, com as linhas do mesmo tamanho. Nada de "março" sozinho na
 * última linha.
 */
export function linhasEquilibradas(texto: string, limite: number): string[] {
  const comum = quebrar(texto, limite)
  if (comum.length <= 1) return comum
  const maiorPalavra = Math.min(limite, Math.max(...texto.split(/\s+/).map(palavra => larguraDe(palavra))))
  const minima = Math.max(maiorPalavra, Math.ceil(larguraDe(texto) / comum.length))
  for (let estreita = minima; estreita < limite; estreita++) {
    const linhas = quebrar(texto, estreita)
    if (linhas.length === comum.length) return linhas
  }
  return comum
}

export function equilibrar(texto: string, largura: number): string {
  return linhasEquilibradas(texto, largura).join('\n')
}

/** O texto cortado na última palavra que cabe, com reticência, sem vírgula ou traço pendurado. */
export function encurtar(texto: string, limite: number): string {
  const limpo = nfc(texto).replace(/\s+/g, ' ').trim()
  if (larguraDe(limpo) <= limite) return limpo
  const corte = cortar(limpo, Math.max(0, limite - 1))
  const espaco = corte.lastIndexOf(' ')
  const base = espaco > limite * 0.5 ? corte.slice(0, espaco) : corte
  return `${base.replace(/[\s,.;:–—-]+$/, '')}…`
}

/**
 * O texto com cada palavra maior que a linha cortada com reticência, em vez
 * de partida no meio: um caminho comprido (`saidas/carrossel-fermentacao/`)
 * vira `saidas/carrossel-ferme…`, nunca `saidas/carrossel-fermentac` + `ao/`.
 */
export function semPartir(texto: string, limite: number): string {
  return nfc(texto)
    .split(/\s+/)
    .filter(Boolean)
    .map(palavra => caber(palavra, limite))
    .join(' ')
}
