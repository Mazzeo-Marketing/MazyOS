import type { EngineInterface } from 'claude-code'

// ---------------------------------------------------------------------------
// O aparelho, em células. A oficina no terminal tem uma peça que acende: o
// LEITOR DE OS, um aparelho de bancada com o vidro escuro e o número da OS em
// sete segmentos (meios-blocos, com os segmentos apagados à vista). A carcaça
// em volta é grafite à noite e alumínio de dia; embaixo do vidro, a brasa
// enquanto a OS está na bancada, e os contadores mecânicos (passo e peças).
// A PORTA de enrolar só aparece na pasta sem MazyOS. Fora do aparelho nada tem
// cor própria: o texto é do tema, e a cor da marca entra como fundo com tinta
// por cima (lê no claro e no escuro). Os glifos são só de caixa e de bloco, que
// toda fonte de terminal tem.
// ---------------------------------------------------------------------------

/** O vidro do aparelho. */
export const VIDRO = '#0b0908'
/** Segmento apagado: visível, como no aparelho de verdade. */
export const APAGADO = '#31221a'
/** O texto pintado no vidro. */
export const TINTA_VIDRO = '#ece4d6'
/** O texto miúdo do vidro (5,9:1 sobre o vidro). */
export const TINTA_VIDRO_FRACA = '#9a8d80'

export type Luz = 'laranja' | 'verde' | 'vermelho' | 'cinza'
/** A luz dos segmentos: laranja na bancada, verde pronto, vermelho na pane, cinza parado. */
export const LED: Record<Luz, string> = {
  laranja: '#f26122',
  verde: '#39e07d',
  vermelho: '#ff3b30',
  cinza: '#b3aaa0',
}

/**
 * Os dígitos de uma OS parada: apagados, como manda a decisão (laranja na
 * bancada, verde no pronto, vermelho na pane, apagado no parado e no livre),
 * mas um tom acima do segmento apagado, pra o número ainda ser lido.
 */
export const DIGITO_PARADO = '#5a4d44'

/** O laranja da marca como fundo de tecla, com tinta por cima (6:1). */
export const LARANJA = '#f26122'
/** A tinta das teclas e dos impressos. */
export const NANQUIM = '#170a03'
/**
 * O número estampado na plaqueta, o laranja queimado, pelo tema do terminal:
 * 6,0:1 no branco e 5,6:1 no #1e1e1e. Tema que não se sabe (auto): a cor de
 * aviso do tema, que o próprio tema faz passar no seu fundo.
 */
export const NUMERO = { claro: '#b23a07', escuro: '#f0703a', incerto: 'warning' } as const

export type Tema = 'claro' | 'escuro' | null

/** O tema pelo valor da linha `theme` do /config (`dark`, `light-daltonized`…); `auto` não diz. */
export function temaDe(valor: unknown): Tema {
  if (typeof valor !== 'string') return null
  if (valor.startsWith('light')) return 'claro'
  if (valor.startsWith('dark')) return 'escuro'
  return null
}

/** Lê o tema do terminal no /config. À prova de erro: sem resposta, o tema fica incerto. */
export async function lerTema($: EngineInterface): Promise<Tema> {
  try {
    return temaDe((await $.config.list()).find(linha => linha.key === 'theme')?.value)
  } catch {
    return null
  }
}

/**
 * O terminal sem cor: NO_COLOR ligado (https://no-color.org) ou um tema
 * `-ansi` no /config. O contrato não diz como o terminal pinta um Raster sem
 * cor; o mod não aposta e desenha o número em texto. À prova de erro: sem
 * resposta, conta com cor.
 */
export async function lerNoColor($: EngineInterface): Promise<boolean> {
  try {
    const valor = await $.env.get('NO_COLOR')
    return valor !== undefined && valor !== ''
  } catch {
    return false
  }
}

/** O tema `-ansi` (`dark-ansi`, `light-ansi`) pinta com as 16 cores do terminal, não com as do aparelho. */
export function temaAnsi(valor: unknown): boolean {
  return typeof valor === 'string' && valor.endsWith('-ansi')
}

export async function lerTemaAnsi($: EngineInterface): Promise<boolean> {
  try {
    return temaAnsi((await $.config.list()).find(linha => linha.key === 'theme')?.value)
  } catch {
    return false
  }
}

export function corDoNumero(tema: Tema): string {
  return tema === 'claro' ? NUMERO.claro : tema === 'escuro' ? NUMERO.escuro : NUMERO.incerto
}


/** A porta de aço de enrolar: a caixa no alto, as lâminas (luz em cima, sombra embaixo) e o puxador. */
export const PORTA = {
  caixa: '#2a2420',
  luz: '#8a837c',
  sombra: '#5c5650',
  guia: '#3d3833',
  puxador: '#1e1a17',
  puxadorLuz: '#c9c2b9',
}

/** O dígito de sete segmentos: 5 células de largura por 5 de altura (10 meios-blocos). */
export const DIGITO_COLUNAS = 5
export const DIGITO_LINHAS = 5
/** Entre um dígito e outro. */
export const DIGITO_VAO = 2
/** Os três dígitos da OS lado a lado. */
export const APARELHO_COLUNAS = 3 * DIGITO_COLUNAS + 2 * DIGITO_VAO
/** Abaixo disso o texto do vidro desce pra baixo dos dígitos. */
export const LARGURA_APARELHO_LADO = 46

/** Os segmentos acesos de cada caractere do aparelho. */
export const SEGMENTOS: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
  ' ': '',
}

/**
 * Qual segmento ocupa o meio-bloco (x, y) de um dígito de 5 por 10, ou null
 * pro vidro. A linha 0 é a folga de cima; os cantos ficam vazios de propósito:
 * é o chanfro entre um segmento e outro, que faz o 8 parecer um 8 de LED.
 */
export function segmentoEm(x: number, y: number): string | null {
  const meio = x >= 1 && x <= 3
  const alto = y >= 2 && y <= 4
  const baixo = y >= 6 && y <= 8
  if (meio && y === 1) return 'a'
  if (meio && y === 5) return 'g'
  if (meio && y === 9) return 'd'
  if (x === 0 && alto) return 'f'
  if (x === 4 && alto) return 'b'
  if (x === 0 && baixo) return 'e'
  if (x === 4 && baixo) return 'c'
  return null
}

export type Celula = { ch: string; fg: number; bg: number }
/** A cor padrão do terminal, no formato do Raster. */
export const PADRAO = 0x01000000

export function cor(hex: string): number {
  return parseInt(hex.slice(1), 16)
}

/** Duas cores de meio-bloco numa célula: em cima e embaixo. */
export function meioBloco(cima: number, baixo: number): Celula {
  return cima === baixo ? { ch: ' ', fg: cima, bg: baixo } : { ch: '▀', fg: cima, bg: baixo }
}

/** As células dos três dígitos: aceso na luz do estado, apagado à vista, vidro no resto. */
export function celulasDoAparelho(texto: string, luz: string): Celula[][] {
  const aceso = cor(luz)
  const apagado = cor(APAGADO)
  const vidro = cor(VIDRO)
  const pixel = (coluna: number, y: number): number => {
    const passo = DIGITO_COLUNAS + DIGITO_VAO
    const indice = Math.floor(coluna / passo)
    const x = coluna % passo
    if (x >= DIGITO_COLUNAS || indice >= texto.length) return vidro
    const segmento = segmentoEm(x, y)
    if (segmento === null) return vidro
    return (SEGMENTOS[texto[indice] ?? ' '] ?? '').includes(segmento) ? aceso : apagado
  }
  const linhas: Celula[][] = []
  for (let linha = 0; linha < DIGITO_LINHAS; linha++) {
    const celulas: Celula[] = []
    for (let coluna = 0; coluna < APARELHO_COLUNAS; coluna++) {
      celulas.push(meioBloco(pixel(coluna, 2 * linha), pixel(coluna, 2 * linha + 1)))
    }
    linhas.push(celulas)
  }
  return linhas
}

export const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

export function base64(bytes: Uint8Array): string {
  let saida = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0
    const b = bytes[i + 1] ?? 0
    const c = bytes[i + 2] ?? 0
    const n = (a << 16) | (b << 8) | c
    saida += BASE64[(n >> 18) & 63]! + BASE64[(n >> 12) & 63]!
    saida += i + 1 < bytes.length ? BASE64[(n >> 6) & 63]! : '='
    saida += i + 2 < bytes.length ? BASE64[n & 63]! : '='
  }
  return saida
}

/** As células no formato do Raster: trincas u32 little-endian `[código, frente, fundo]`, em base64. */
export function empacotar(linhas: Celula[][]): string {
  const celulas = linhas.flat()
  const bytes = new Uint8Array(celulas.length * 12)
  const vista = new DataView(bytes.buffer)
  celulas.forEach((celula, i) => {
    vista.setUint32(i * 12, celula.ch.codePointAt(0) ?? 32, true)
    vista.setUint32(i * 12 + 4, celula.fg, true)
    vista.setUint32(i * 12 + 8, celula.bg, true)
  })
  return base64(bytes)
}

/** A porta de aço fechada, de borda a borda: a caixa, quatro lâminas e o puxador no meio. */
export function celulasDaPorta(largura: number): Celula[][] {
  const caixa = cor(PORTA.caixa)
  const luz = cor(PORTA.luz)
  const sombra = cor(PORTA.sombra)
  const guia = cor(PORTA.guia)
  const puxador = cor(PORTA.puxador)
  const puxadorLuz = cor(PORTA.puxadorLuz)
  const linhas: Celula[][] = []
  linhas.push(Array.from({ length: largura }, () => ({ ch: '▄', fg: caixa, bg: PADRAO })))
  for (let lamina = 0; lamina < 4; lamina++) {
    const linha: Celula[] = []
    for (let x = 0; x < largura; x++) {
      if (x === 0 || x === largura - 1) linha.push({ ch: ' ', fg: guia, bg: guia })
      // O puxador: uma alça de aço na lâmina de baixo, com o fio de luz em cima e o corpo na sombra.
      else if (lamina === 3 && Math.abs(x - (largura - 1) / 2) < 3) linha.push(meioBloco(puxadorLuz, puxador))
      else linha.push(meioBloco(luz, sombra))
    }
    linhas.push(linha)
  }
  return linhas
}

// ---------------------------------------------------------------------------
// O aparelho nas superfícies que desenham SVG (desktop, VS Code, celular).
// ---------------------------------------------------------------------------

/** Os sete segmentos de um dígito de 20 por 36, chanfrados nas pontas como os do aparelho. */
export function poligonosDoDigito(origem: number): Record<string, string> {
  const L = 20
  const A = 36
  const E = 4
  const v = 1
  const meia = E / 2
  const h = (yc: number) => {
    const x0 = origem + meia + v
    const x1 = origem + L - meia - v
    return `${x0},${yc} ${x0 + meia},${yc - meia} ${x1 - meia},${yc - meia} ${x1},${yc} ${x1 - meia},${yc + meia} ${x0 + meia},${yc + meia}`
  }
  const vert = (xc: number, y0: number, y1: number) =>
    `${xc},${y0} ${xc + meia},${y0 + meia} ${xc + meia},${y1 - meia} ${xc},${y1} ${xc - meia},${y1 - meia} ${xc - meia},${y0 + meia}`
  const esquerda = origem + meia
  const direita = origem + L - meia
  return {
    a: h(meia),
    g: h(A / 2),
    d: h(A - meia),
    f: vert(esquerda, meia + v, A / 2 - v),
    b: vert(direita, meia + v, A / 2 - v),
    e: vert(esquerda, A / 2 + v, A - meia - v),
    c: vert(direita, A / 2 + v, A - meia - v),
  }
}

export const SVG_LARGURA = 112
export const SVG_ALTURA = 56

/** O aparelho como imagem: o vidro chanfrado, os três dígitos inclinados, apagados à vista. */
export function aparelhoSvg(texto: string, luz: string): string {
  const segmentos = [...texto].slice(0, 3).flatMap((caractere, i) => {
    const poligonos = poligonosDoDigito(i * 28)
    const acesos = SEGMENTOS[caractere] ?? ''
    return Object.entries(poligonos).map(
      ([nome, pontos]) => `<polygon points="${pontos}" fill="${acesos.includes(nome) ? luz : APAGADO}"/>`,
    )
  })
  const c = 6
  const vidro = `0,${c} ${c},0 ${SVG_LARGURA - c},0 ${SVG_LARGURA},${c} ${SVG_LARGURA},${SVG_ALTURA - c} ${SVG_LARGURA - c},${SVG_ALTURA} ${c},${SVG_ALTURA} 0,${SVG_ALTURA - c}`
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SVG_LARGURA}" height="${SVG_ALTURA}" viewBox="0 0 ${SVG_LARGURA} ${SVG_ALTURA}">`,
    `<polygon points="${vidro}" fill="${VIDRO}"/>`,
    `<line x1="${c}" y1="0.5" x2="${SVG_LARGURA - c}" y2="0.5" stroke="#3a322c" stroke-width="1"/>`,
    `<g transform="translate(17 10) skewX(-6)">${segmentos.join('')}</g>`,
    '</svg>',
  ].join('')
}

// ---------------------------------------------------------------------------
// A carcaça do aparelho, pelo tema: grafite à noite, alumínio de dia. O vidro é
// escuro nos dois (é o que acende). A gravação da carcaça passa AA no corpo:
// 5,5:1 no grafite e 6,3:1 no alumínio.
// ---------------------------------------------------------------------------

export type Carcaca = {
  /** O fio de cima, que pega a luz da luminária. */
  luz: string
  /** O corpo da carcaça, em volta do vidro. */
  corpo: string
  /** A serigrafia e os rótulos dos contadores. */
  gravado: string
  /** O pé, na sombra. */
  pe: string
  /** A brasa sob o vidro enquanto a OS está na bancada. */
  brasa: string
}

const GRAFITE: Carcaca = { luz: '#5b534b', corpo: '#38322d', gravado: '#b3aa9f', pe: '#211d1a', brasa: '#9a3b12' }
const ALUMINIO: Carcaca = { luz: '#f1efeb', corpo: '#cfcbc4', gravado: '#45403a', pe: '#9a958e', brasa: '#e8834a' }

/** A carcaça do tema; tema que não se sabe usa o grafite, que lê nos dois fundos. */
export function carcacaDe(tema: Tema): Carcaca {
  return tema === 'claro' ? ALUMINIO : GRAFITE
}

export function misturar(de: string, para: string, t: number): string {
  const a = cor(de)
  const b = cor(para)
  const canal = (deslocamento: number) => {
    const x = (a >> deslocamento) & 255
    const y = (b >> deslocamento) & 255
    return Math.round(x + (y - x) * t)
  }
  return `#${((canal(16) << 16) | (canal(8) << 8) | canal(0)).toString(16).padStart(6, '0')}`
}

/**
 * O rastro: as últimas células, uma por passo, a mais nova à direita e acesa,
 * as outras esfriando com a idade. Lê como atividade, não como "falta quanto":
 * o protocolo não tem total de passos.
 */
export function coresDoRastro(passos: number, luz: string, celulas = 8): string[] {
  const k = Math.max(0, Math.min(passos, celulas))
  return Array.from({ length: k }, (_, i) => misturar(APAGADO, luz, 0.3 + (0.7 * (i + 1)) / k))
}
