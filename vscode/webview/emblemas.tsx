// As peças desenhadas da oficina: as 17 ferramentas (emblemas das skills), os ícones de
// interface, a marca de cada motor e as marcas de arquivo. Tudo feito pra este produto, sem
// biblioteca.
//
// A regra das ferramentas (o gaveteiro guarda cada uma no recorte da espuma):
// - Grade 24, área útil de 1,5 a 22,5. Cada ferramenta é uma SILHUETA cheia: o recorte que
//   ela deixa na espuma. Nada de contorno fino: a 16 px um contorno vira risco, a silhueta não.
// - Um peso só: a parte mais fina de qualquer ferramenta (cabo, haste, perna, arame) tem 2,5 da
//   grade; o resto é massa. Furos e folgas têm no mínimo 1,5 (um pixel inteiro a 16 px).
// - Quina de chapa sai chanfrada a 45°, como a casa (o aparelho, as plaquetas). O que é redondo
//   de verdade (o mostrador, o ímã, o cubo do compasso) fica redondo.
// - A parte que MEXE é laranja: a mandíbula que corre, a alavanca, o ponteiro, a lâmina que sai,
//   a lâmina, a cabeça que bate. Ela é separada do resto por uma folga de 1,5 (a junta) e tem
//   massa pra não sumir a 16 px. O resto é tinta (currentColor).
// - A ferramenta é a que faz o serviço da skill, de um jeito que a pessoa aceita lendo o nome
//   ao lado: ligar = plugue, medir o resultado = paquímetro, conferir = nível, pregar o
//   tema na parede = martelo, subir no Google = macaco, atrair cliente = ímã, fazer ferramenta
//   nova = bigorna...
//
// Os desenhos são dados: polígonos e círculos em `d`, montados uma vez ao carregar. Cada peça
// é um <path> com evenodd (furo = subcaminho dentro). Tinta = currentColor; laranja =
// var(--mz-laranja, #f26122) (o script do gaveteiro rápido troca exatamente essas duas strings).
import { useId, type CSSProperties, type ReactNode } from 'react'

import type { AgenteId } from '../src/shared/protocolo'

/* ───────────────────────── geometria ───────────────────────── */

type Xy = [number, number]

const n2 = (v: number): string => String(Math.round(v * 100) / 100)

/** Polígono fechado em `d`. */
const poli = (p: Xy[]): string => `M${p.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}Z`

/** Junta peças num `d` só (polígonos e `d` prontos). Dentro de um mesmo `d`, sobrepor = furar. */
const d = (...partes: Array<Xy[] | string>): string => partes.map(p => (typeof p === 'string' ? p : poli(p))).join('')

/** Chapa: retângulo com chanfro de 45° por canto, [sup. esq., sup. dir., inf. dir., inf. esq.]. */
function chapa(x: number, y: number, w: number, h: number, c: number | [number, number, number, number] = 0): Xy[] {
  const [a, b, e, f] = typeof c === 'number' ? [c, c, c, c] : c
  const p: Xy[] = [[x + a, y], [x + w - b, y]]
  if (b > 0) p.push([x + w, y + b])
  p.push([x + w, y + h - e])
  if (e > 0) p.push([x + w - e, y + h])
  p.push([x + f, y + h])
  if (f > 0) p.push([x, y + h - f])
  if (a > 0) p.push([x, y + a])
  return p
}

/** Círculo em `d` (dois arcos). */
const circulo = (cx: number, cy: number, r: number): string =>
  `M${n2(cx - r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 1 0 ${n2(cx + r)} ${n2(cy)}A${n2(r)} ${n2(r)} 0 1 0 ${n2(cx - r)} ${n2(cy)}Z`

/** Haste de A a B com largura `w`; `ponta` > 0 termina em bico depois de B. */
function haste(a: Xy, b: Xy, w: number, ponta = 0): Xy[] {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l = Math.hypot(dx, dy) || 1
  const u: Xy = [dx / l, dy / l]
  const n: Xy = [-u[1] * (w / 2), u[0] * (w / 2)]
  const p: Xy[] = [[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]]]
  if (ponta > 0) p.push([b[0] + u[0] * ponta, b[1] + u[1] * ponta])
  p.push([b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]])
  return p
}

/** Gira pontos `graus` em torno de `c` (positivo = horário na tela). */
function gira(p: Xy[], graus: number, c: Xy = [12, 12]): Xy[] {
  const r = (graus * Math.PI) / 180
  const cs = Math.cos(r)
  const sn = Math.sin(r)
  return p.map(([x, y]) => {
    const dx = x - c[0]
    const dy = y - c[1]
    return [c[0] + dx * cs - dy * sn, c[1] + dx * sn + dy * cs]
  })
}
/** Desloca pontos. */
const move = (p: Xy[], dx: number, dy: number): Xy[] => p.map(([x, y]) => [x + dx, y + dy])

/** Dentes de serra ao longo de A→B, `n` dentes de altura `h` pro lado `lado` (+1 ou −1). */
function dentes(a: Xy, b: Xy, n: number, h: number): Xy[] {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l = Math.hypot(dx, dy) || 1
  const fora: Xy = [-dy / l, dx / l]
  const p: Xy[] = []
  for (let i = 0; i < n; i++) {
    p.push([a[0] + (dx * i) / n, a[1] + (dy * i) / n])
    const t = (i + 0.35) / n
    p.push([a[0] + dx * t + fora[0] * h, a[1] + dy * t + fora[1] * h])
  }
  p.push(b)
  return p
}

/* ───────────────────────── montagem ───────────────────────── */

const LARANJA: CSSProperties = { fill: 'var(--mz-laranja, #f26122)' }

type Base = {
  /** Lado em px (ou qualquer medida CSS). */
  tamanho?: number | string
  /** Com `title`, o desenho vira imagem com nome; sem, é decoração (aria-hidden). */
  title?: string
  className?: string
  style?: CSSProperties
}

function Svg({
  caixa,
  tamanho,
  title,
  className,
  style,
  largura,
  children,
}: Base & { caixa: string; largura?: number | string; children: ReactNode }) {
  const id = useId()
  const comNome = title !== undefined && title !== ''
  return (
    <svg
      viewBox={caixa}
      width={largura ?? tamanho}
      height={tamanho}
      fill="currentColor"
      className={className}
      style={style}
      role={comNome ? 'img' : undefined}
      aria-hidden={comNome ? undefined : true}
      aria-labelledby={comNome ? id : undefined}
      focusable="false"
    >
      {comNome ? <title id={id}>{title}</title> : null}
      {children}
    </svg>
  )
}

/* ───────────────────────── as ferramentas ─────────────────────────
 * `t`: peças em tinta; `l`: a parte que mexe, em laranja. Cada string é um <path> evenodd.
 */

type Ferramenta = { t: string[]; l: string[] }

// a chave inglesa, desenhada em pé (cabeça em cima, boca aberta pra cima) e deitada a −45°: a
// cabeça vai pro alto à esquerda, o cabo desce pra direita (o lápis corre na diagonal contrária)
const CHAVE_INGLESA_CORPO: Xy[] = [
  [6, 4.5], [8.5, 2], [10, 2], [10, 7.5], [12.5, 7.5], [12.5, 10.5], [18, 10.5], [18, 11], [14, 15],
  [14, 23], [12.5, 24.5], [11.5, 24.5], [10, 23], [10, 15], [6, 11],
]
// o mordente que corre: 4,5 × 7,5 da grade, pra não virar um pixel a 16 px (a boca fica com 3,5)
const CHAVE_INGLESA_MORDENTE: Xy[] = chapa(13.5, 1.5, 4.5, 7.5, [0, 1.5, 0, 0])

// o lápis de carpinteiro, desenhado deitado e girado com a ponta embaixo à esquerda
const LAPIS_CORPO = chapa(6.5, 8.8, 17.5, 6.4, [0, 1.5, 1.5, 0])
const LAPIS_PONTA: Xy[] = [[-0.2, 10.9], [5, 8.8], [5, 15.2], [-0.2, 13.1]]

// o martelo, desenhado em pé e inclinado no meio da batida (cabo embaixo à esquerda)
const MARTELO_CABECA: Xy[] = [[3.5, 4.5], [5, 3], [8, 3], [8, 4.5], [16.5, 4.5], [21, 9], [19.5, 10.5], [15.5, 8.5], [8, 8.5], [8, 10], [3.5, 10]]
const MARTELO_CABO: Xy[] = chapa(10.25, 10, 3.75, 13, [0, 0, 1.5, 1.5])
const inclinaMartelo = (p: Xy[]): Xy[] => move(gira(p, 32), -1.8, 0.9)

const FERRAMENTAS = {
  // Ligar o MazyOS: o plugue da extensão da bancada. Os pinos (laranja) entram na tomada e a
  // oficina liga.
  instalar: {
    t: [d([
      [5.5, 10], [7.5, 8], [16.5, 8], [18.5, 10], [18.5, 14], [14.75, 17.75], [13.25, 17.75], [13.25, 22.5],
      [10.75, 22.5], [10.75, 17.75], [9.25, 17.75], [5.5, 14],
    ], chapa(8, 11.25, 8, 1.5))],
    l: [d(chapa(7.75, 1.5, 2.75, 5, [1, 1, 0, 0])), d(chapa(13.5, 1.5, 2.75, 5, [1, 1, 0, 0]))],
  },
  // Abrir o dia: a chave inglesa. O mordente que corre (laranja) abre na medida do dia.
  abrir: {
    t: [d(gira(CHAVE_INGLESA_CORPO, -45))],
    l: [d(gira(CHAVE_INGLESA_MORDENTE, -45))],
  },
  // Atualizar a memória: a trena. Mede a casa de novo; a lâmina (laranja) sai rente ao pé da
  // caixa e termina no gancho.
  atualizar: {
    t: [d([[1.5, 8], [4.5, 5], [11, 5], [14, 8], [14, 18.5], [3, 18.5], [1.5, 17]], circulo(7.75, 11.75, 2.5))],
    l: [d([[15.5, 16], [22.5, 16], [22.5, 21.5], [20, 21.5], [20, 18.5], [15.5, 18.5]])],
  },
  // Salvar no GitHub: a caixa de ferramentas. Guarda o trabalho; a tampa (laranja) fecha.
  salvar: {
    t: [d([[2, 10.5], [22, 10.5], [22, 19.5], [20.5, 21], [3.5, 21], [2, 19.5]], chapa(10, 12.5, 4, 2.5))],
    l: [
      d([[2, 9], [22, 9], [19.5, 6.5], [4.5, 6.5]]),
      d([[7.5, 6.5], [7.5, 3.5], [9, 2], [15, 2], [16.5, 3.5], [16.5, 6.5], [14, 6.5], [14, 4.5], [10, 4.5], [10, 6.5]]),
    ],
  },
  // Mapear rotinas: o compasso de traçagem. A perna que corre (laranja) traça a volta da
  // semana em torno da ponta fixa.
  'mapear-rotinas': {
    t: [circulo(12, 6.2, 3.4), d(chapa(10.75, 1.5, 2.5, 2.5)), d(haste([12, 6.2], [6.9, 18.6], 3.6, 3))],
    l: [d(haste([14.65, 12.65], [17.1, 18.6], 3.6, 3))],
  },
  // Novo projeto: o serrote. Corta da tábua a peça nova, separada; a lâmina é laranja.
  'novo-projeto': {
    t: [d(gira([[1.5, 7.5], [3.5, 5.5], [8.5, 5.5], [8.5, 19], [3, 19], [1.5, 17.5]], 18), gira(chapa(3.9, 8.5, 2.3, 7), 18))],
    l: [d(gira([[10, 5], [23, 9.5], [23, 12], ...dentes([23, 12], [10, 19], 5, 2).slice(1), [10, 19]], 18))],
  },
  // Carrossel: o rolo de pintura. Passa a sua cor lâmina por lâmina; o rolo (laranja) gira.
  carrossel: {
    t: [d([
      [17.5, 4], [20.5, 4], [21.8, 5.3], [21.8, 12.5], [13.1, 12.5], [13.1, 14], [14.6, 14], [14.6, 20.5],
      [13.1, 22], [10.4, 22], [8.9, 20.5], [8.9, 14], [10.4, 14], [10.4, 10], [19.2, 10], [19.2, 6.5], [17.5, 6.5],
    ])],
    l: [d(chapa(1.5, 2, 14.5, 6.5, 1.5))],
  },
  // Aprovar post: o nível de bolha. Confere se está no prumo; a bolha (laranja) acusa.
  'aprovar-post': {
    t: [d(
      chapa(1, 7.75, 22, 8.5, 2.5),
      chapa(6, 9.5, 12, 5),
    )],
    l: [d(chapa(7.5, 10.75, 9, 2.5, 1.25))],
  },
  // Publicar tema: o martelo, no meio da batida. Prega o tema na parede de cada canal; a
  // cabeça (laranja) bate.
  'publicar-tema': {
    t: [d(inclinaMartelo(MARTELO_CABO))],
    l: [d(inclinaMartelo(MARTELO_CABECA))],
  },
  // SEO e GEO: o macaco sanfona. Levanta o negócio na busca; a sapata (laranja) sobe.
  // A 16 px o fuso atravessando o losango cortava o vão em dois triângulos de 1 px e empapava:
  // o fuso agora só aparece nas duas pontas, e o vão do losango fica inteiro (4 × 4 px a 16 px).
  seo: {
    t: [
      d(chapa(2.5, 20, 19, 2.5, [1.5, 1.5, 0, 0])),
      d(
        [[10, 6.5], [14, 6.5], [20.25, 13.25], [14, 20], [10, 20], [3.75, 13.25]],
        [[12, 9.7], [16.5, 13.25], [12, 16.8], [7.5, 13.25]],
      ),
      d(chapa(1.5, 12.1, 3, 2.3), chapa(19.5, 12.1, 3, 2.3)),
    ],
    l: [d([[6.5, 5], [6.5, 1.5], [10, 1.5], [10, 3], [14, 3], [14, 1.5], [17.5, 1.5], [17.5, 5]])],
  },
  // E-mail profissional: o lápis de carpinteiro. Escreve no seu tom; a ponta (laranja) risca.
  'email-profissional': {
    t: [d(gira(LAPIS_CORPO, -45))],
    l: [d(gira(LAPIS_PONTA, -45))],
  },
  // Responder avaliações: a almotolia. Põe óleo onde rangeu; a gota (laranja) cai no ponto.
  'responder-avaliacoes': {
    t: [
      d([[1.5, 22.5], [1.5, 18.5], [6.5, 13.5], [8.75, 13.5], [8.75, 11], [11.75, 11], [11.75, 13.5], [13.5, 13.5], [18.5, 18.5], [18.5, 22.5]]),
      d(haste([10.25, 12], [17.4, 4.85], 2.6, 1.6)),
    ],
    l: [circulo(20, 14.2, 2.5), d([[20, 8.4], [22.3, 13], [17.7, 13]])],
  },
  // Campanha no Google Ads: a furadeira. Abre caminho na busca; o mandril e a broca giram.
  'anuncio-google': {
    t: [
      d([[1.5, 6], [3.5, 4], [15, 4], [15, 11.5], [9.5, 11.5], [9.5, 18.5], [12, 18.5], [12, 22], [1.5, 22], [1.5, 18.5], [4.5, 18.5], [4.5, 11.5], [1.5, 11.5]]),
      d(chapa(9.5, 12.5, 1.8, 2.6)),
    ],
    l: [d(chapa(16.5, 5, 3, 6, [0, 1.2, 1.2, 0])), d(chapa(19.5, 6.9, 3.5, 2.2))],
  },
  // Relatório de anúncios: o paquímetro, deitado. Mede até onde a campanha chegou. A régua
  // corre inteira; embaixo, os bicos de fora (o fixo e o do cursor) com as faces de medir retas e
  // a ponta afinando, e o vão da medida entre eles; em cima, os bicos de dentro, pequenos. O cursor
  // e os bicos dele (laranja) correm. Lê como paquímetro a 16 px (antes os bicos colavam e liam "F").
  'relatorio-ads': {
    t: [
      d([[1.5, 7], [3, 7], [3, 3], [5.5, 3], [5.5, 7], [21, 7], [22.5, 8.5], [22.5, 10.5], [5.5, 10.5], [5.5, 21], [1.5, 16.5]]),
    ],
    l: [
      d([[8, 12], [15.5, 12], [15.5, 14.5], [11.5, 14.5], [8, 21]]),
      d([[8, 5.5], [8, 2.5], [10.5, 2.5], [10.5, 5.5]]),
    ],
  },
  // Prospectar no Google Maps: o ímã. Busca e puxa os negócios; os polos (laranja) atraem.
  'prospecta-maps': {
    t: ['M3.5 10.5A8.5 8.5 0 0 1 20.5 10.5L20.5 17L15.5 17L15.5 10.5A3.5 3.5 0 0 0 8.5 10.5L8.5 17L3.5 17Z'],
    l: [d(chapa(3.5, 18.5, 5, 3.5)), d(chapa(15.5, 18.5, 5, 3.5))],
  },
  // Analisar dados: o relógio comparador. Acusa a diferença que ninguém vê; o ponteiro
  // (laranja) diz quanto.
  'analisar-dados': {
    t: [
      d(circulo(12, 10.75, 9.25), circulo(12, 10.75, 6.75)),
      d([[10, 19.25], [14, 19.25], [14, 20.75], [13.25, 21.5], [13.25, 22.5], [10.75, 22.5], [10.75, 21.5], [10, 20.75]]),
    ],
    l: [circulo(12, 10.75, 2.3), d(haste([12, 10.75], [14.75, 8], 2.6, 1.4))],
  },
  // Criar uma skill: a bigorna. Ferramenta nova se faz na bigorna; a peça (laranja) está em
  // cima, sendo batida. Torta de propósito: o bico afina pra esquerda e o calcanhar é quadrado à
  // direita (simétrica, a 16 px ela lia "X" ou carretel).
  'criacao-canonica-de-skills': {
    t: [d(
      [
        [1.5, 9], [22.5, 9], [22.5, 13.5], [16, 13.5], [16, 16.5], [19.5, 19.5], [19.5, 22.5],
        [14, 22.5], [14, 21], [10, 21], [10, 22.5], [4.5, 22.5], [4.5, 19.5], [8, 16.5], [8, 13.5],
        [6, 12], [1.5, 10.5],
      ],
    )],
    l: [d(chapa(10, 4, 8, 3.5, [1, 1, 0, 0]))],
  },
} satisfies Record<string, Ferramenta>

/**
 * As variantes miúdas (abaixo de 20 px): a mesma ferramenta, com menos peças e mais massa, pras
 * quatro que a 16 px empapavam. A grade continua 24; o mínimo aqui é 3 da grade por peça (2 px a
 * 16) e 1,5 por folga.
 * - paquímetro: a régua, o bico fixo e o bico do cursor (laranja); saem os bicos de dentro.
 * - macaco: a base, o losango com o vão grande (6 × 6) e a sapata; saem as pontas do fuso.
 * - bigorna: a mesa com o bico, a cintura e o pé inteiro; a peça em cima maior.
 * - chave inglesa: o cabo e a cabeça mais grossos, o mordente maior e a boca de 3.
 */
const MIUDAS: Partial<Record<NomeSkill, Ferramenta>> = {
  'relatorio-ads': {
    t: [d([[1.5, 4.5], [22.5, 4.5], [22.5, 9.5], [6.5, 9.5], [6.5, 19], [4, 22.5], [1.5, 19]])],
    l: [d([[10.5, 11], [15.5, 11], [15.5, 19], [13, 22.5], [10.5, 19]])],
  },
  seo: {
    t: [
      d(chapa(2, 20, 20, 2.5, [1, 1, 0, 0])),
      d(
        [[9.5, 6.5], [14.5, 6.5], [20.5, 12.5], [14.5, 18.5], [9.5, 18.5], [3.5, 12.5]],
        [[12, 9.5], [15, 12.5], [12, 15.5], [9, 12.5]],
      ),
    ],
    l: [d(chapa(7, 1.5, 10, 3.5, [1, 1, 0, 0]))],
  },
  'criacao-canonica-de-skills': {
    t: [d([
      [1.5, 9], [22.5, 9], [22.5, 14], [16.5, 14], [15.5, 16], [19.5, 19.5], [19.5, 22.5],
      [4.5, 22.5], [4.5, 19.5], [8.5, 16], [7.5, 14], [5.5, 14], [1.5, 11],
    ])],
    l: [d(chapa(8, 2.5, 9.5, 5, [1.5, 1.5, 0, 0]))],
  },
  abrir: {
    t: [d(gira([
      [5.5, 4.5], [8, 2], [10, 2], [10, 7.5], [11.5, 7.5], [11.5, 10.5], [18.5, 10.5], [18.5, 11.5], [14.75, 15.25],
      [14.75, 23], [13.25, 24.5], [10.75, 24.5], [9.25, 23], [9.25, 15.25], [5.5, 11.5],
    ], -45))],
    l: [d(gira(chapa(13, 1, 5.5, 8, [0, 1.5, 0, 0]), -45))],
  },
}

/**
 * O rebaixo do dedo de cada bolso: o corte redondo na beira da ferramenta, por onde o dedo entra
 * pra tirar ela da espuma (toda espuma de gaveta tem). Fica onde a mão pega (embaixo ou à
 * direita, do lado da parede que pega luz) e é por ele que a espuma de baixo aparece.
 */
const DEDO: Record<NomeSkill | 'generica', Xy> = {
  instalar: [18.6, 15.6],
  abrir: [19.4, 14.6],
  atualizar: [8, 20.6],
  salvar: [12, 21],
  'mapear-rotinas': [12, 18.2],
  'novo-projeto': [6.4, 20.4],
  carrossel: [17, 18],
  'aprovar-post': [12, 16.8],
  'publicar-tema': [11, 18.4],
  seo: [19.6, 17.2],
  'email-profissional': [16.2, 15.2],
  'responder-avaliacoes': [10, 21],
  'anuncio-google': [12.4, 15.6],
  'relatorio-ads': [19, 12.6],
  'prospecta-maps': [12, 19.6],
  'analisar-dados': [19.2, 18.2],
  'criacao-canonica-de-skills': [19.6, 16.6],
  generica: [12, 21],
}
const RAIO_DO_DEDO = 2.9

/** O genérico da oficina: o chaveiro da OS, com a plaqueta do número em laranja. */
const FERRAMENTA_GENERICA: Ferramenta = {
  t: [d([[5, 20.5], [5, 6], [9, 2], [15, 2], [19, 6], [19, 20.5], [17.5, 22], [6.5, 22]], circulo(12, 5.6, 1.6), chapa(7.5, 10, 9, 9.5))],
  l: [d(chapa(9, 11.5, 6, 6.5))],
}

export type NomeSkill = keyof typeof FERRAMENTAS
export const SKILLS_COM_EMBLEMA = Object.keys(FERRAMENTAS) as NomeSkill[]

export function temEmblema(skill: string): skill is NomeSkill {
  return Object.prototype.hasOwnProperty.call(FERRAMENTAS, skill)
}

/** Abaixo deste lado (px), as ferramentas que empapam usam a variante miúda (MIUDAS). */
export const LADO_MIUDO = 20

/**
 * O emblema de uma skill: a ferramenta, na grade 24. Abaixo de 20 px, as quatro que empapavam
 * (paquímetro, macaco, bigorna e chave inglesa) usam a variante miúda, com menos peças; as
 * outras são o mesmo desenho em qualquer tamanho. Nome desconhecido cai no chaveiro da OS.
 * `tampo` ficou só por compatibilidade: a ferramenta não tem mais chapa embaixo (ela mora no
 * recorte da espuma).
 */
export function Emblema({ skill, tamanho = 24, tampo, ...resto }: Base & { skill: string; tampo?: boolean }) {
  void tampo
  const miuda = typeof tamanho === 'number' && tamanho < LADO_MIUDO && temEmblema(skill) ? MIUDAS[skill] : undefined
  const f: Ferramenta = miuda ?? (temEmblema(skill) ? FERRAMENTAS[skill] : FERRAMENTA_GENERICA)
  return (
    <Svg caixa="0 0 24 24" tamanho={tamanho} {...resto}>
      {f.t.map((p, i) => (
        <path key={`t${i}`} d={p} fillRule="evenodd" />
      ))}
      {f.l.map((p, i) => (
        <path key={`l${i}`} d={p} fillRule="evenodd" style={LARANJA} />
      ))}
    </Svg>
  )
}

/**
 * O recorte da espuma (o gaveteiro de ferramentas): o bolso que a ferramenta deixa na espuma,
 * no contorno dela com a folga de quem corta espuma (o desenho engrossado), e a ferramenta
 * deitada dentro. A espuma é de duas camadas, como a de gaveta de verdade: a de cima, escura, é
 * a que se corta; a de baixo, de outra cor, aparece no fundo do bolso. A luz vem de cima e da
 * esquerda: a beira do corte é um fio escuro e fino na espuma de cima (contorno, não adesivo);
 * dentro do bolso, a parede de cima e da esquerda faz uma sombra interna macia no fundo, a de
 * baixo e da direita pega um fio de luz, e a ferramenta faz sombra no fundo. Nada de silhueta
 * deslocada: a profundidade vem da sombra de dentro.
 * `vazio`: a ferramenta saiu pra bancada; fica o bolso vazio, com o fundo à mostra e o contorno
 * aceso em laranja.
 * O bolso é desenhado uma vez (`defs`) e reusado: a parede, a sombra e o fundo são o mesmo
 * contorno deslocado e recortado por ele mesmo (máscara).
 * As cores e as medidas vêm de propriedades (`--mz-recorte-*`) que quem usa define; sem elas, a
 * espuma da casa.
 */
export function Recorte({ skill, tamanho = 40, vazio = false, ...resto }: Base & { skill: string; vazio?: boolean }) {
  const f: Ferramenta = temEmblema(skill) ? FERRAMENTAS[skill] : FERRAMENTA_GENERICA
  const [dx, dy] = DEDO[temEmblema(skill) ? skill : 'generica']
  const todos = [...f.t, ...f.l, circulo(dx, dy, RAIO_DO_DEDO)]
  const id = useId()
  const forma = `${id}b`
  const dentro = `${id}d`
  const semParede = `${id}p`
  const macio = `${id}s`
  // a forma do bolso, sem cor: quem usa (<use>) diz a cor e a largura da folga
  const pinta = (cor: string, largura: string, mover?: string, classe?: string) => (
    <use
      href={`#${forma}`}
      className={classe}
      style={{ fill: cor, stroke: cor, strokeWidth: largura, transform: mover }}
    />
  )
  const branco = (mover?: string) => <use href={`#${forma}`} fill="white" stroke="white" style={{ strokeWidth: FOLGA, transform: mover }} />
  const caixa = { maskUnits: 'userSpaceOnUse', x: -4, y: -4, width: 32, height: 32 } as const
  return (
    <Svg caixa="-2.5 -2.5 29 29" tamanho={tamanho} {...resto}>
      <defs>
        <g id={forma} strokeLinejoin="round">
          {todos.map((p, i) => (
            <path key={i} d={p} fillRule="evenodd" />
          ))}
        </g>
        <mask id={dentro} {...caixa}>
          {branco()}
        </mask>
        {/* o bolso menos a parede de baixo e da direita: onde mora a sombra e o fundo */}
        <mask id={semParede} {...caixa}>
          {branco(PAREDE_VOLTA)}
        </mask>
        {/* a sombra interna: a borda do fundo esmaece na parede de cima e da esquerda */}
        <filter id={macio} x="-15%" y="-15%" width="130%" height="130%">
          <feGaussianBlur stdDeviation="0.75" />
        </filter>
      </defs>
      {vazio ? <g className="mz-recorte__aceso">{pinta(ACESO, 'var(--mz-recorte-aceso-largura, 6.6px)')}</g> : null}
      {/* a beira do corte: a aresta da espuma de cima, um fio mais largo que o bolso */}
      <g className="mz-recorte__beira">{pinta(BEIRA, 'var(--mz-recorte-beira-largura, 5px)')}</g>
      <g className="mz-recorte__fundo" mask={`url(#${dentro})`}>
        {/* a parede que pega luz (baixo e direita) */}
        {pinta(ARO, FOLGA, undefined, 'mz-recorte__aro')}
        <g mask={`url(#${semParede})`}>
          {/* a sombra da parede de cima e da esquerda no fundo, e o fundo (a espuma de baixo) */}
          {pinta(SOMBRA, FOLGA)}
          <g filter={`url(#${macio})`}>{pinta(FUNDO, FOLGA, SOMBRA_VAI)}</g>
        </g>
      </g>
      {vazio ? null : (
        <g className="mz-recorte__ferramenta">
          {f.t.map((p, i) => (
            <path key={`t${i}`} d={p} fillRule="evenodd" />
          ))}
          {f.l.map((p, i) => (
            <path key={`l${i}`} d={p} fillRule="evenodd" style={LARANJA} />
          ))}
        </g>
      )}
    </Svg>
  )
}
const FUNDO = 'var(--mz-recorte-fundo, var(--mz-espuma-recorte))'
const ARO = 'var(--mz-recorte-aro, var(--mz-chapa-alta))'
const SOMBRA = 'var(--mz-recorte-sombra, var(--mz-espuma-recorte))'
const BEIRA = 'var(--mz-recorte-beira, transparent)'
const ACESO = 'var(--mz-recorte-aceso, var(--mz-laranja))'
/** A folga do corte (a largura do traço que engrossa a ferramenta até o bolso). */
const FOLGA = 'var(--mz-recorte-folga, 4px)'
/** A parede de baixo e da direita: o bolso recuado por ela pra cima e pra esquerda. */
const PAREDE_VOLTA = 'translate(calc(-1 * var(--mz-recorte-dx, 1.2px)), calc(-1 * var(--mz-recorte-dy, 1.4px)))'
/** A sombra da parede de cima e da esquerda: o fundo começa depois dela. */
const SOMBRA_VAI = 'translate(var(--mz-recorte-sombra-dx, 1.5px), var(--mz-recorte-sombra-dy, 1.9px))'

/* ───────────────────────── ícones de interface ─────────────────────────
 * Grade 20, traço 2 (1,6 px a 16 px), ponta reta, junta em esquadria. Caixa sempre com o
 * chanfro de 45° da casa no canto de cima à esquerda; setas em ângulo reto (45° e 45°), sem
 * ponta arredondada. `s`: traço; `f`: cheio. Só tinta.
 */

type Icn = { s?: string; f?: string }

const ICONES_DESENHO = {
  mandar: { s: 'M10 17V5M5 10L10 5L15 10' },
  cancelar: { s: 'M7 3H13L17 7V13L13 17H7L3 13V7ZM7 10H13' },
  parar: { f: 'M4 7.5L7.5 4H16V16H4Z' },
  reler: { s: 'M4 11V6H14.5M11.5 3L14.5 6L11.5 9M16 9V14H5.5M8.5 11L5.5 14L8.5 17' },
  // o console: o aparelho de LED, com os três dígitos acesos e o pé
  console: { s: 'M2 7L5 4H18V14H2ZM6 17H14', f: 'M5 7.5H7.5V10.5H5ZM8.75 7.5H11.25V10.5H8.75ZM12.5 7.5H15V10.5H12.5Z' },
  // abrir fora: a moldura aberta no canto e a seta que sai pela quina, com a ponta cheia
  abrir: { s: 'M8.5 4H6.5L4 6.5V16H16V11.5M8.5 11.5L14 6', f: 'M10.5 3H17V9.5Z' },
  copiar: { s: 'M7 6.5V3H17V13H13.5M3 9.5L5.5 7H13V17H3Z' },
  salvar: { s: 'M3 11V17H17V11M10 3V12.5M6 8.5L10 12.5L14 8.5' },
  pasta: { s: 'M3 4.5H8L10 6.5H17V16H3Z' },
  // a planta da casa: a folha com o carimbo no canto e uma cota
  planta: { s: 'M2 6L5 3H18V17H2ZM11 12.5H18M11 12.5V17M5.5 7V10.5H9' },
  // as ferramentas: o gaveteiro de frente, três gavetas com puxador
  ferramentas: { s: 'M3 5L6 2H17V18H3ZM3 7.5H17M3 12.8H17', f: 'M8 4.1H12V5.6H8ZM8 9.4H12V10.9H8ZM8 14.7H12V16.2H8Z' },
  // os motores: o bloco do motor de lado (o desenho que todo mundo conhece da luz do painel)
  motores: { s: 'M5 8.5H13.5L15.5 10.5H18V15H15.5L13.5 17H7.5L5 14.5ZM8 8.5V5.5H11.5V8.5M6 5.5H13.5M2 10V15M2 12.5H5' },
  tempo: { s: 'M7 3H13L17 7V13L13 17H7L3 13V7ZM10 6.5V10H13' },
  'novo-pedido': { s: 'M5 17.5V6L8 3H12L15 6V17.5ZM10 8.5V14.5M7 11.5H13' },
  mais: { s: 'M10 4V16M4 10H16' },
  menos: { s: 'M4 10H16' },
  fechar: { s: 'M5 5L15 15M15 5L5 15' },
  seta: { s: 'M8 4.5L13.5 10L8 15.5' },
  voltar: { s: 'M12 4.5L6.5 10L12 15.5' },
  abaixo: { s: 'M4.5 7.5L10 13L15.5 7.5' },
  acima: { s: 'M4.5 12.5L10 7L15.5 12.5' },
  check: { s: 'M3.5 10.5L7.5 14.5L16.5 5.5' },
  alerta: { s: 'M10 3.5L17.5 16.5H2.5ZM10 7.5V11.5', f: 'M9 12.8H11V14.8H9Z' },
  chave: { s: 'M3 7H9V13H3ZM9 10H17M14 10V13.5M17 10V13.5' },
  sair: { s: 'M8 3H3V17H8M7 10H16M12.5 6.5L16 10L12.5 13.5' },
  entrar: { s: 'M12 3H17V17H12M3 10H12.5M9 6.5L12.5 10L9 13.5' },
  terminal: { s: 'M2 6L4.5 3.5H18V16.5H2ZM5.5 8L8 10.5L5.5 13M10 13H14' },
  // o chaveiro da OS: a plaqueta com o furo da argola e o número
  numero: { s: 'M5 17V6L8 3H12L15 6V17Z', f: 'M8.5 9.5H11.5V14H8.5Z' },
  // a prateleira de peças prontas: dois montantes, duas prateleiras e uma peça em cada
  prateleira: { s: 'M3 2.5V17.5M17 2.5V17.5M3 9H17M3 16H17', f: 'M5.5 4.5H10V9H5.5ZM11 11H15V16H11Z' },
  // a plaqueta da peça: a chapa rebitada com as linhas gravadas
  plaqueta: { s: 'M3 5H17V15H3ZM7 8.5H13M7 11.5H11', f: 'M4.8 6.8H6.2V8.2H4.8ZM13.8 6.8H15.2V8.2H13.8ZM4.8 11.8H6.2V13.2H4.8ZM13.8 11.8H15.2V13.2H13.8Z' },
  conta: { s: 'M7 3H13V9H7ZM4 17V14H16V17' },
  editar: { s: 'M4.5 15.5V12.5L13 4L16 7L7.5 15.5ZM11 6L14 9' },
  opcoes: { f: 'M3.5 8.75H6V11.25H3.5ZM8.75 8.75H11.25V11.25H8.75ZM14 8.75H16.5V11.25H14Z' },
  olhos: { f: 'M2.5 6.5L8.5 9V13.5H2.5ZM17.5 6.5L11.5 9V13.5H17.5Z' },
  quadro: { s: 'M1.5 3.5H18.5', f: 'M4 6H7V13H2.5V7.5ZM9.5 6H12.5V16.5H8V7.5ZM15 6H18V11H13.5V7.5Z' },
} satisfies Record<string, Icn>

export type NomeIcone = keyof typeof ICONES_DESENHO
export const NOMES_ICONES = Object.keys(ICONES_DESENHO) as NomeIcone[]

function Tracos({ icn, peso }: { icn: Icn; peso: number }) {
  return (
    <>
      {icn.s ? (
        <path d={icn.s} fill="none" stroke="currentColor" strokeWidth={peso} strokeLinecap="butt" strokeLinejoin="miter" strokeMiterlimit={4} />
      ) : null}
      {icn.f ? <path d={icn.f} /> : null}
    </>
  )
}

/** Um ícone de interface, só tinta (currentColor). */
export function Icone({ nome, tamanho = 16, ...resto }: Base & { nome: NomeIcone }) {
  return (
    <Svg caixa="0 0 20 20" tamanho={tamanho} {...resto}>
      <Tracos icn={ICONES_DESENHO[nome]} peso={2} />
    </Svg>
  )
}

/* ───────────────────────── a marca de cada motor ─────────────────────────
 * Marcas próprias, sem logotipo de fabricante. Cada motor tem uma silhueta própria, que separa
 * os três sem cor nenhuma:
 * Claude = o C em bloco, quinas a 45° e pontas retas (letra de chapa, nada de anel fino de
 * ponta redonda, que lê como carregando; e sem moldura, que com o C dentro lê como ©);
 * GPT = a chapa quadrada com o chanfro da casa num canto só, e o G vazado;
 * Antigravity = o losango em pé, com o A vazado.
 * Ativo: chapa cheia, letra vazada. Apagado: só o contorno e a letra. Vago (falta instalar):
 * o contorno tracejado, o lugar dele sem ninguém.
 */

export type VarianteCracha = 'linha' | 'objeto'
export type EstadoCracha = 'ativo' | 'apagado' | 'vago'
export const AGENTES_COM_CRACHA: readonly AgenteId[] = ['claude', 'codex', 'antigravity']

const CHAPA_MOTOR: Record<AgenteId, string> = {
  claude: poli([[8, 2], [22, 2], [22, 8.5], [11, 8.5], [8.5, 11], [8.5, 13], [11, 15.5], [22, 15.5], [22, 22], [8, 22], [2, 16], [2, 8]]),
  codex: poli(chapa(2.5, 2.5, 19, 19, [6, 0, 0, 0])),
  antigravity: poli([[12, 1], [23, 12], [12, 23], [1, 12]]),
}
const LETRA_MOTOR: Record<AgenteId, string> = {
  claude: '',
  codex: 'M16.5 8.25H10.5L8.75 10V14L10.5 15.75H15.25V12H12.5',
  antigravity: 'M9 17L12 8.5L15 17M10.2 13.9H13.8',
}
const PESO_LETRA: Record<AgenteId, number> = { claude: 3.2, codex: 2.6, antigravity: 2.6 }
function MarcaMotor({ agente, estado }: { agente: AgenteId; estado: EstadoCracha }) {
  const id = useId()
  const letra = { d: LETRA_MOTOR[agente], fill: 'none', strokeWidth: PESO_LETRA[agente], strokeLinecap: 'butt', strokeLinejoin: 'miter' } as const
  if (estado === 'ativo') {
    if (LETRA_MOTOR[agente] === '') return <path d={CHAPA_MOTOR[agente]} />
    return (
      <>
        <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={24} height={24}>
          <rect x={0} y={0} width={24} height={24} fill="#fff" />
          <path {...letra} stroke="#000" />
        </mask>
        <path d={CHAPA_MOTOR[agente]} mask={`url(#${id})`} />
      </>
    )
  }
  if (estado === 'apagado') {
    return (
      <>
        <path d={CHAPA_MOTOR[agente]} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="miter" />
        {LETRA_MOTOR[agente] === '' ? null : <path {...letra} stroke="currentColor" />}
      </>
    )
  }
  return <path d={CHAPA_MOTOR[agente]} fill="none" stroke="currentColor" strokeWidth={2} strokeDasharray="3.2 2.4" strokeLinejoin="miter" />
}

// O motor como objeto (caixa 32 × 44): o bloco com o cabeçote, a marca fundida no meio e os
// mancais dos lados; a vela laranja em cima é a ignição (acesa quando ligado).
const BLOCO = 'M4 19L7 16H28V41H4Z'
const CABECOTE = 'M8 16V10.5H24V16'
const MANCAIS = 'M1 27H4M28 27H31M1 31H4M28 31H31'
const VELA = 'M13 1H19V4.5H17.5V8.5H14.5V4.5H13Z'

export function Cracha({
  agente,
  variante = 'linha',
  estado = 'ativo',
  tamanho,
  title,
  ...resto
}: Base & { agente: AgenteId; variante?: VarianteCracha; estado?: EstadoCracha }) {
  if (variante === 'linha') {
    const lado = tamanho ?? 16
    return (
      <Svg caixa="0 0 24 24" tamanho={lado} title={title} {...resto}>
        <MarcaMotor agente={agente} estado={estado} />
      </Svg>
    )
  }
  const alto = tamanho ?? 44
  const vago = estado === 'vago'
  const traco = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'miter', strokeLinecap: 'butt' } as const
  return (
    <Svg
      caixa="0 0 32 44"
      tamanho={alto}
      largura={typeof alto === 'number' ? (alto * 32) / 44 : undefined}
      title={title}
      {...resto}
    >
      <path d={`${BLOCO}${CABECOTE}`} {...traco} strokeDasharray={vago ? '3.2 2.4' : undefined} opacity={vago ? 0.75 : undefined} />
      {vago ? null : (
        <>
          <path d={MANCAIS} {...traco} />
          <path d={VELA} style={estado === 'ativo' ? LARANJA : undefined} />
        </>
      )}
      <g transform="translate(8.8 21.3) scale(0.6)">
        <MarcaMotor agente={agente} estado={estado} />
      </g>
    </Svg>
  )
}

/* ───────────────────────── marcas de arquivo ─────────────────────────
 * Grade 16, traço 1,5. A folha tem o chanfro da casa no canto de cima à direita (a orelha);
 * o que vai dentro diz o tipo.
 */

const FOLHA = 'M3 1.75H10.25L13 4.5V14.25H3Z'

const ARQUIVOS_DESENHO = {
  html: { s: `${FOLHA}M6.5 7L5 8.75L6.5 10.5M9.5 7L11 8.75L9.5 10.5` },
  imagem: { s: FOLHA, f: 'M5 12L7.75 7.75L10 11L10.75 10L11 12Z' },
  markdown: { s: `${FOLHA}M5.5 6.25H10.5M5.5 9H10.5M5.5 11.75H8.5` },
  planilha: { s: FOLHA, f: 'M5 6H7.5V8.5H5ZM8.5 6H11V8.5H8.5ZM5 9.5H7.5V12H5ZM8.5 9.5H11V12H8.5Z' },
  outro: { s: FOLHA },
} satisfies Record<string, Icn>

export type TipoArquivo = keyof typeof ARQUIVOS_DESENHO
export const TIPOS_ARQUIVO = Object.keys(ARQUIVOS_DESENHO) as TipoArquivo[]

/** O tipo de um arquivo entregue, pelo caminho. */
export function tipoDoArquivo(caminho: string): TipoArquivo {
  const ext = /\.([a-z0-9]+)$/i.exec(caminho)?.[1]?.toLowerCase() ?? ''
  if (ext === 'html' || ext === 'htm') return 'html'
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'].includes(ext)) return 'imagem'
  if (ext === 'md' || ext === 'markdown') return 'markdown'
  if (['csv', 'tsv', 'xlsx', 'xls', 'ods'].includes(ext)) return 'planilha'
  return 'outro'
}

export function MarcaArquivo({ tipo, tamanho = 16, ...resto }: Base & { tipo: TipoArquivo }) {
  return (
    <Svg caixa="0 0 16 16" tamanho={tamanho} {...resto}>
      <Tracos icn={ARQUIVOS_DESENHO[tipo]} peso={1.5} />
    </Svg>
  )
}
