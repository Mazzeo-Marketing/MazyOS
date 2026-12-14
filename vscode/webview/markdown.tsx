// A resposta: o que o motor entregou, em Markdown. Conversor próprio e seguro: monta elementos
// React, nunca HTML cru. Cobre títulos, parágrafos, listas (com tarefas e aninhamento), negrito,
// itálico, tachado, código em linha e em bloco, citações, tabelas, links, imagens da pasta do
// negócio e regras.
// Links da web abrem por `abrirExterno`; caminhos da pasta (saidas/carrossel.md) por `abrirArquivo`.
// Link que não é da web nem da pasta (javascript:, data:, caminho absoluto, ../) não vira link.
//
// A resposta é a chapa de entrega (resposta.css): o aço da leitura da máquina, com a cabeça (a dobra
// de cima, com a conta), o sulco e o pé, porque ela é a última linha da leitura, desenrolada. Cada
// seção (título 1 e 2) ganha a sua conta fria no sulco. Enquanto chega, a conta da cabeça fica em
// brasa e o cabeçote pisca no fim do texto; quando acaba, a conta esfria e o cabeçote some. O fim da
// resposta é o pé da chapa: nenhum sinal solto no fim do texto. A citação é uma placa de alumínio e
// o caminho de arquivo uma etiqueta com furo: o desenho dos dois mora no CSS, por baixo do texto.
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Execucao } from '../src/shared/protocolo'
import { enviar } from './ponte'
import { BotaoCopiar } from './componentes/Pecas'
import { Cracha, Icone, MarcaArquivo, tipoDoArquivo } from './emblemas'
import { horaDoDia, previaDe, respostaChegando } from './oficina'
import { nomeDoArquivo } from './util'

// Peças da casa (emblemas.tsx), nunca ícone de biblioteca.
const MarcaDoArquivo = ({ caminho }: { caminho?: string }) => <MarcaArquivo tipo={tipoDoArquivo(caminho ?? '')} tamanho={12} className="mz-arquivo" />
const MarcaDaPasta = () => <Icone nome="pasta" tamanho={12} className="mz-icone" />
const SetaDeFora = ({ className }: { className?: string }) => <Icone nome="abrir" tamanho={11} className={`mz-icone ${className ?? ''}`} />
const Visto = () => <Icone nome="check" tamanho={10} className="mz-icone" />

/**
 * Um caminho que dá pra abrir com segurança: relativo e dentro da pasta do negócio. Fora disso
 * (absoluto, com esquema, com `..`, da casa do usuário) ele fica só texto. O host também recusa;
 * aqui a tela nem oferece o clique.
 */
export function caminhoDaPasta(caminho: string): boolean {
  const c = caminho.trim()
  if (c === '' || /^[a-z][\w+.-]*:/i.test(c) || /^[/\\~]/.test(c)) return false
  return !c.split(/[/\\]/).some((parte) => parte === '..')
}

type Alinhamento = 'left' | 'center' | 'right' | undefined
type Item = { linhas: string[]; marcado?: boolean }
type Bloco =
  | { t: 'titulo'; nivel: number; texto: string }
  | { t: 'paragrafo'; texto: string }
  | { t: 'lista'; ordenada: boolean; inicio: number; itens: Item[] }
  | { t: 'codigo'; lingua: string; texto: string }
  | { t: 'citacao'; texto: string }
  | { t: 'tabela'; cabecalho: string[]; alinhamentos: Alinhamento[]; linhas: string[][] }
  | { t: 'regra' }

const RE_CERCA = /^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)/
const RE_TITULO = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/
const RE_REGRA = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/
const RE_LISTA = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/
const RE_SEPARADOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
const RE_CITACAO = /^\s{0,3}>\s?(.*)$/
const RE_TAREFA = /^\[([ xX])\]\s+(.*)$/

function celulas(linha: string): string[] {
  let l = linha.trim()
  if (l.startsWith('|')) l = l.slice(1)
  if (l.endsWith('|') && !l.endsWith('\\|')) l = l.slice(0, -1)
  return l.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))
}

function ehTabela(linha: string, proxima: string | undefined): boolean {
  return linha.includes('|') && proxima !== undefined && proxima.includes('-') && RE_SEPARADOR.test(proxima)
}

function iniciaBloco(linha: string, proxima: string | undefined): boolean {
  return (
    RE_CERCA.test(linha) ||
    RE_TITULO.test(linha) ||
    RE_REGRA.test(linha) ||
    RE_LISTA.test(linha) ||
    RE_CITACAO.test(linha) ||
    ehTabela(linha, proxima)
  )
}

const recuo = (l: string): number => (/^\s*/.exec(l)?.[0].length ?? 0)

/** Parte o texto em blocos. Tolera texto pela metade (cerca de código sem fechar, durante o streaming). */
export function analisar(fonte: string): Bloco[] {
  const linhas = fonte.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')
  const blocos: Bloco[] = []
  let i = 0

  while (i < linhas.length) {
    const linha = linhas[i] ?? ''
    if (!linha.trim()) {
      i++
      continue
    }

    const cerca = RE_CERCA.exec(linha)
    if (cerca) {
      const marca = cerca[1] ?? '```'
      const fecho = new RegExp(`^\\s{0,3}\\${marca[0]}{${marca.length},}\\s*$`)
      const corpo: string[] = []
      i++
      while (i < linhas.length && !fecho.test(linhas[i] ?? '')) corpo.push(linhas[i++] ?? '')
      i++
      blocos.push({ t: 'codigo', lingua: cerca[2] ?? '', texto: corpo.join('\n') })
      continue
    }

    const titulo = RE_TITULO.exec(linha)
    if (titulo) {
      blocos.push({ t: 'titulo', nivel: titulo[1]?.length ?? 1, texto: titulo[2] ?? '' })
      i++
      continue
    }

    if (RE_REGRA.test(linha)) {
      blocos.push({ t: 'regra' })
      i++
      continue
    }

    if (ehTabela(linha, linhas[i + 1])) {
      const cabecalho = celulas(linha)
      const alinhamentos: Alinhamento[] = celulas(linhas[i + 1] ?? '').map((c) =>
        c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : undefined,
      )
      i += 2
      const corpo: string[][] = []
      while (i < linhas.length && (linhas[i] ?? '').includes('|') && (linhas[i] ?? '').trim()) {
        corpo.push(celulas(linhas[i++] ?? ''))
      }
      blocos.push({ t: 'tabela', cabecalho, alinhamentos, linhas: corpo })
      continue
    }

    if (RE_CITACAO.test(linha)) {
      const corpo: string[] = []
      while (i < linhas.length) {
        const l = linhas[i] ?? ''
        const m = RE_CITACAO.exec(l)
        if (m) corpo.push(m[1] ?? '')
        else if (l.trim() && !iniciaBloco(l, linhas[i + 1])) corpo.push(l)
        else break
        i++
      }
      blocos.push({ t: 'citacao', texto: corpo.join('\n') })
      continue
    }

    const lista = RE_LISTA.exec(linha)
    if (lista) {
      const base = lista[1]?.length ?? 0
      const ordenada = /\d/.test(lista[2] ?? '')
      const conteudo = base + (lista[2]?.length ?? 1) + 1
      const itens: Item[] = []
      while (i < linhas.length) {
        const l = linhas[i] ?? ''
        const m = RE_LISTA.exec(l)
        if (m && (m[1]?.length ?? 0) <= base + 1) {
          if (/\d/.test(m[2] ?? '') !== ordenada) break
          let texto = m[3] ?? ''
          let marcado: boolean | undefined
          const tarefa = RE_TAREFA.exec(texto)
          if (tarefa) {
            marcado = tarefa[1] !== ' '
            texto = tarefa[2] ?? ''
          }
          itens.push({ linhas: [texto], marcado })
          i++
          continue
        }
        const atual = itens[itens.length - 1]
        if (!atual) break
        if (!l.trim()) {
          const prox = linhas[i + 1]
          const continua =
            prox !== undefined && (recuo(prox) >= conteudo || (RE_LISTA.test(prox) && recuo(prox) <= base + 1))
          if (!continua) break
          atual.linhas.push('')
          i++
          continue
        }
        if (recuo(l) > base) {
          atual.linhas.push(l.slice(Math.min(recuo(l), conteudo)))
          i++
          continue
        }
        if (!iniciaBloco(l, linhas[i + 1])) {
          atual.linhas.push(l.trim())
          i++
          continue
        }
        break
      }
      blocos.push({ t: 'lista', ordenada, inicio: ordenada ? Number.parseInt(lista[2] ?? '1', 10) : 1, itens })
      continue
    }

    const corpo: string[] = [linha]
    i++
    while (i < linhas.length) {
      const l = linhas[i] ?? ''
      if (!l.trim() || iniciaBloco(l, linhas[i + 1])) break
      corpo.push(l)
      i++
    }
    blocos.push({ t: 'paragrafo', texto: corpo.join('\n') })
  }
  return blocos
}

// ---------------------------------------------------------------- inline

const RE_INLINE = new RegExp(
  [
    '(`+)([^`]|[^`][\\s\\S]*?[^`])\\1(?!`)', // 1, 2: código
    '\\[([^\\]\\n]+)\\]\\(\\s*<?([^)\\s>]+)>?(?:\\s+"[^"]*")?\\s*\\)', // 3, 4: link
    '<((?:https?:\\/\\/|mailto:)[^>\\s]+)>', // 5: autolink
    '(https?:\\/\\/[^\\s<]*[^\\s<.,:;"\')\\]!?*_~])', // 6: url solta
    '\\*\\*(?=\\S)([\\s\\S]*?\\S)\\*\\*', // 7: negrito
    '__(?=\\S)([\\s\\S]*?\\S)__(?!\\w)', // 8: negrito
    '~~(?=\\S)([\\s\\S]*?\\S)~~', // 9: tachado
    '\\*(?=[^\\s*])([\\s\\S]*?[^\\s*])\\*(?!\\*)', // 10: itálico
    '(?<![\\w\\\\])_(?=[^\\s_])([\\s\\S]*?[^\\s_])_(?!\\w)', // 11: itálico
    '(?<![\\w/:@.\\-])((?:\\.{1,2}\\/)?(?:[\\w\\-\\u00C0-\\u017F][\\w.\\-\\u00C0-\\u017F]*\\/)+[\\w\\-\\u00C0-\\u017F][\\w.\\-\\u00C0-\\u017F]*\\.[A-Za-z][A-Za-z0-9]{0,7})(?![\\w/])', // 12: caminho
    '\\\\([\\\\`*_{}\\[\\]()#+\\-.!|~>])', // 13: escape
    '!\\[([^\\]\\n]*)\\]\\(\\s*<?([^)\\s>]+)>?(?:\\s+"[^"]*")?\\s*\\)', // 14, 15: imagem (casa no "!", antes do link)
  ].join('|'),
  'g',
)

const RE_CAMINHO_CODIGO = /^(?:\.{0,2}\/|~\/)?(?:[^\s`/][^`/]*\/)+[^\s`/][^`/]*\.[A-Za-z][A-Za-z0-9]{0,7}$|^[\w.\-À-ſ]+\.(?:md|html|csv|pdf|png|jpg|jpeg|svg|json|txt|xlsx|docx|pptx)$/
const RE_PASTA_CODIGO = /^(?:\.{0,2}\/)?(?:[\w.\-À-ſ]+\/)+$/
// Um comando com caminho dentro (`python3 scripts/somar.py`) é código, não arquivo pra abrir.
const RE_COMANDO = /^(?:python3?|node|npm|npx|pnpm|yarn|bun|deno|bash|sh|zsh|git|cd|cat|ls|open|code|claude|codex|curl|wget)\s/

const ehExterno = (href: string): boolean => /^(https?:|mailto:)/i.test(href)

function abrirLink(href: string): void {
  if (ehExterno(href)) enviar({ tipo: 'abrirExterno', url: href })
  else enviar({ tipo: 'abrirArquivo', caminho: decodeURIComponentSeguro(href.replace(/^\.\//, '')), modo: 'ver' })
}

function decodeURIComponentSeguro(texto: string): string {
  try {
    return decodeURIComponent(texto)
  } catch {
    return texto
  }
}

/**
 * Cola um ícone na última palavra do texto, pra ele nunca cair sozinho na linha de baixo.
 * Só mexe quando o último pedaço é texto puro; senão, põe o ícone logo depois.
 */
function colarNoFim(nos: ReactNode[], icone: ReactNode, chave: string): ReactNode[] {
  const ultimo = nos[nos.length - 1]
  if (typeof ultimo !== 'string') return [...nos, <span key={`${chave}-cola`} className="mz-md-cola">{icone}</span>]
  const palavra = ultimo.search(/\S+$/)
  if (palavra < 0) return [...nos, icone]
  // Palavra comprida (uma URL inteira) não pode virar um bloco que não quebra: cola só a ponta.
  const corte = Math.max(palavra, ultimo.length - 12)
  return [
    ...nos.slice(0, -1),
    ultimo.slice(0, corte),
    <span key={`${chave}-cola`} className="mz-md-cola">
      {ultimo.slice(corte)}
      {icone}
    </span>,
  ]
}

/**
 * Texto de caminho ou URL com pontos de quebra depois de cada barra (e de ? & na URL): numa coluna
 * estreita ele quebra entre pastas, não no meio de uma palavra.
 */
function quebravel(texto: string): ReactNode[] {
  const partes = texto.split(/(?<=[/?&])(?=.)/)
  return partes.flatMap((parte, i) => (i === 0 ? [parte] : [<wbr key={`q${i}`} />, parte]))
}

/**
 * A etiqueta de peça: um caminho da pasta vira uma plaquinha de aço em relevo, com o furo batido
 * e a marca do tipo, que abre o arquivo no clique. Ela é um objeto só: não se parte no fim da
 * linha (desce inteira) e, se for maior que a linha, quebra por dentro, entre as pastas.
 */
function Etiqueta({ titulo, marca, aoAbrir, children }: { titulo: string; marca: ReactNode; aoAbrir: () => void; children: ReactNode }) {
  return (
    <a
      className="mz-md-arquivo"
      href="#"
      title={titulo}
      onClick={(e) => {
        e.preventDefault()
        aoAbrir()
      }}
    >
      {marca}
      <span className="mz-md-arquivo__nome">{children}</span>
    </a>
  )
}

/** Link pra um arquivo da pasta do negócio: a etiqueta de peça. */
export function LinkArquivo({ caminho, children }: { caminho: string; children?: ReactNode; codigo?: boolean }) {
  if (!caminhoDaPasta(caminho)) return <code>{caminho}</code>
  // Caminho comprido vira só o nome do arquivo (o caminho inteiro fica no title)
  const texto = typeof children === 'string' || children === undefined ? (children ?? (caminho.length > 40 && caminho.includes('/') ? nomeDoArquivo(caminho) : caminho)) : undefined
  return (
    <Etiqueta titulo={`Abrir o arquivo ${caminho}`} marca={<MarcaDoArquivo caminho={caminho} />} aoAbrir={() => enviar({ tipo: 'abrirArquivo', caminho, modo: 'ver' })}>
      {texto !== undefined ? quebravel(texto) : children}
    </Etiqueta>
  )
}

function LinkPasta({ caminho }: { caminho: string }) {
  if (!caminhoDaPasta(caminho)) return <code>{caminho}</code>
  return (
    <Etiqueta titulo={`Abrir a pasta ${caminho}`} marca={<MarcaDaPasta />} aoAbrir={() => enviar({ tipo: 'abrirPasta', caminho })}>
      {quebravel(caminho)}
    </Etiqueta>
  )
}

/** Link da web: sublinhado na tinta e uma seta pequena que diz "abre fora do editor". */
function LinkWeb({ href, children, chave }: { href: string; children: ReactNode[]; chave: string }) {
  const externo = ehExterno(href)
  return (
    <a
      className="mz-md-link"
      href={externo ? href : '#'}
      title={href}
      onClick={(e) => {
        e.preventDefault()
        abrirLink(href)
      }}
    >
      {externo ? colarNoFim(children, <SetaDeFora className="mz-md-link-seta" />, chave) : children}
    </a>
  )
}

/**
 * Imagem da pasta do negócio: a prévia de verdade (servida de `raizUri`), que abre o arquivo no
 * clique. Imagem da web não é baixada (nada de rede): vira link. Se a prévia não carregar, vira
 * o chip do arquivo.
 */
function Imagem({ alt, src }: { alt: string; src: string }) {
  const [falhou, setFalhou] = useState(false)
  const caminho = decodeURIComponentSeguro(src.replace(/^\.\//, ''))
  const web = /^https?:/i.test(src)
  const daPasta = !web && caminhoDaPasta(caminho)
  const previa = daPasta ? previaDe(caminho, typeof window === 'undefined' ? undefined : window.mazyos?.raizUri) : undefined
  // Imagem da web não é baixada (nada de rede): vira um link que diz que é uma imagem e abre fora
  if (web) {
    return (
      <a
        className="mz-md-link mz-md-imagem-fora"
        href={src}
        title={`Abrir no navegador: ${src}`}
        onClick={(e) => {
          e.preventDefault()
          enviar({ tipo: 'abrirExterno', url: src })
        }}
      >
        <MarcaArquivo tipo="imagem" tamanho={12} className="mz-arquivo" />
        {colarNoFim([alt || src.replace(/^https?:\/\/(www\.)?/, '')], <SetaDeFora className="mz-md-link-seta" />, `img-${src}`)}
      </a>
    )
  }
  // Fora da pasta (ou com esquema estranho): nem prévia, nem clique. Fica o texto.
  if (!daPasta) return <span className="mz-md-imagem-texto">{alt || caminho}</span>
  if (!previa || falhou) return <LinkArquivo caminho={caminho}>{alt || undefined}</LinkArquivo>
  return (
    <a
      className="mz-md-imagem"
      href="#"
      title={`Abrir ${caminho}`}
      onClick={(e) => {
        e.preventDefault()
        enviar({ tipo: 'abrirArquivo', caminho, modo: 'ver' })
      }}
    >
      <img src={previa} alt={alt} loading="lazy" decoding="async" onError={() => setFalhou(true)} />
      {alt && (
        <span className="mz-md-imagem-legenda" aria-hidden>
          {alt}
        </span>
      )}
    </a>
  )
}

// Símbolo de moeda não fica no fim da linha separado do valor ("R$ | 40"): espaço que não quebra.
const RE_MOEDA = /(R\$|US\$|€|£) (?=[-−]?\d)/g

// Aspas de gente: "assim" vira \u201cassim\u201d (s\u00f3 no texto corrido; c\u00f3digo e caminho ficam retos).
// Abre quando vem antes de letra, n\u00famero ou marca de \u00eanfase e depois de come\u00e7o, espa\u00e7o ou par\u00eantese.
const aspas = (texto: string): string =>
  texto.replace(/(^|[\s([{\u2014\u2013-])"(?=[\p{L}\p{N}*_\u00bf\u00a1'(\u2026])/gu, '$1\u201c').replace(/"/g, '\u201d')

function quebrarLinhas(texto: string, chave: string): ReactNode[] {
  const partes = aspas(texto.replace(RE_MOEDA, '$1\u00a0')).split('\n')
  return partes.flatMap((parte, i) => (i === 0 ? [parte] : [<br key={`${chave}-br${i}`} />, parte]))
}

export function inline(texto: string, chave = 'i'): ReactNode[] {
  const saida: ReactNode[] = []
  let ultimo = 0
  let n = 0
  for (const m of texto.matchAll(RE_INLINE)) {
    const inicio = m.index ?? 0
    if (inicio > ultimo) saida.push(...quebrarLinhas(texto.slice(ultimo, inicio), `${chave}t${n}`))
    const k = `${chave}-${n++}`
    if (m[2] !== undefined) {
      const codigo = m[2].replace(/^ (.*) $/, '$1')
      if (RE_CAMINHO_CODIGO.test(codigo) && !RE_COMANDO.test(codigo)) saida.push(<LinkArquivo key={k} caminho={codigo} codigo />)
      else if (RE_PASTA_CODIGO.test(codigo)) saida.push(<LinkPasta key={k} caminho={codigo} />)
      else saida.push(<code key={k}>{codigo}</code>)
    } else if (m[3] !== undefined && m[4] !== undefined) {
      const href = m[4]
      // da web (https, mailto) ou da pasta do negócio; o resto (javascript:, data:, /etc, ../) é só texto
      const permitido = ehExterno(href) || caminhoDaPasta(decodeURIComponentSeguro(href.replace(/^\.\//, '')))
      saida.push(
        permitido && !href.startsWith('#') ? (
          <LinkWeb key={k} href={href} chave={k}>
            {inline(m[3], k)}
          </LinkWeb>
        ) : (
          <span key={k}>{inline(m[3], k)}</span>
        ),
      )
    } else if (m[5] !== undefined || m[6] !== undefined) {
      const url = (m[5] ?? m[6]) as string
      saida.push(
        <LinkWeb key={k} href={url} chave={k}>
          {quebravel(url.replace(/^https?:\/\/(www\.)?/, '').replace(/^mailto:/, ''))}
        </LinkWeb>,
      )
    } else if (m[7] !== undefined || m[8] !== undefined) {
      saida.push(<strong key={k}>{inline((m[7] ?? m[8]) as string, k)}</strong>)
    } else if (m[9] !== undefined) {
      saida.push(<del key={k}>{inline(m[9], k)}</del>)
    } else if (m[10] !== undefined || m[11] !== undefined) {
      saida.push(<em key={k}>{inline((m[10] ?? m[11]) as string, k)}</em>)
    } else if (m[12] !== undefined) {
      // caminho solto que sai da pasta (../) não vira etiqueta: fica o texto
      saida.push(caminhoDaPasta(m[12]) ? <LinkArquivo key={k} caminho={m[12]} /> : m[12])
    } else if (m[13] !== undefined) {
      saida.push(m[13])
    } else if (m[15] !== undefined) {
      saida.push(<Imagem key={k} alt={textoPlano(m[14] ?? '')} src={m[15]} />)
    }
    ultimo = inicio + m[0].length
  }
  if (ultimo < texto.length) saida.push(...quebrarLinhas(texto.slice(ultimo), `${chave}t${n}`))
  return saida
}

/** O texto sem as marcas de Markdown: é o que vai pra área de transferência ao copiar uma citação. */
export function textoPlano(fonte: string): string {
  return fonte
    .replace(/!\[([^\]\n]*)\]\(\s*<?[^)\s>]+>?(?:\s+"[^"]*")?\s*\)/g, '$1')
    .replace(/\[([^\]\n]+)\]\(\s*<?[^)\s>]+>?(?:\s+"[^"]*")?\s*\)/g, '$1')
    .replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, '$2')
    .replace(/(\*\*|__|~~)(?=\S)([\s\S]*?\S)\1/g, '$2')
    .replace(/(?<![\w*\\])\*(?=[^\s*])([\s\S]*?[^\s*])\*(?!\*)/g, '$1')
    .replace(/(?<![\w\\])_(?=[^\s_])([\s\S]*?[^\s_])_(?!\w)/g, '$1')
    .replace(/\\([\\`*_{}[\]()#+\-.!|~>])/g, '$1')
    .trim()
}

// ---------------------------------------------------------------- render

// Número de relatório: R$ 1.234,56 · 12% · 2.271 · −4,5 · 3× · 1,2 mil. Coluna toda assim alinha à direita.
const RE_NUMERO = /^\(?[-−+]?\s*(?:R\$|US\$|€|£|\$)?\s*[-−+]?\d[\d.,\s]*(?:%|pp|x|×|k|mil|mi|bi)?\)?$/i
// Última linha com o primeiro campo todo em negrito (**Total**) fecha a tabela: ganha um fio acima.
const RE_TOTAL = /^(\*\*|__)[^*_]+\1$/
const RE_CELULA_VAZIA = /^(?:[-–—]|n\/a)?$/i

function colunasNumericas(linhas: string[][], total: number): boolean[] {
  return Array.from({ length: total }, (_, c) => {
    const valores = linhas.map((l) => textoPlano(l[c] ?? '')).filter((v) => !RE_CELULA_VAZIA.test(v))
    return valores.length > 0 && valores.every((v) => RE_NUMERO.test(v))
  })
}

// Fala curta (uma frase, sem marcação de bloco) vira a frase forte do bilhete; o resto, texto pra copiar.
const FALA_MAXIMA = 90

type Opcoes = {
  cursor?: boolean
  compacto?: boolean
}

// Quem escreve: o cabeçote do aparelho piscando no fim do texto, em brasa. Ele não ocupa lugar na
// linha (a margem negativa devolve a largura): quando a resposta acaba e ele some, nenhuma
// palavra muda de linha. Acabou, não fica sinal nenhum: o fim da resposta é o pé da chapa.
const Cursor = () => <span className="mz-cabecote mz-md-cabecote" aria-hidden />

const ponta = (opc: Opcoes): ReactNode => (opc.cursor ? <Cursor /> : null)

type Lado = { antes: boolean; depois: boolean }

/**
 * O que não cabe na coluna (tabela larga, linha de código comprida) rola pro lado, e diz isso:
 * mede o transbordo (no começo, quando a coluna muda de largura e a cada rolagem) e conta pra
 * peça de que lado ainda tem mais. O desenho do sinal mora no CSS (`data-mais-antes/depois`).
 */
function useTransbordo<T extends HTMLElement>(): [(el: T | null) => void, Lado] {
  const [lado, setLado] = useState<Lado>({ antes: false, depois: false })
  const alvo = useRef<T | null>(null)
  const medir = useCallback(() => {
    const el = alvo.current
    if (!el) return
    const resto = el.scrollWidth - el.clientWidth
    const antes = resto > 1 && el.scrollLeft > 1
    const depois = resto > 1 && el.scrollLeft < resto - 1
    setLado((velho) => (velho.antes === antes && velho.depois === depois ? velho : { antes, depois }))
  }, [])
  const limpar = useRef<() => void>(() => undefined)
  const ref = useCallback(
    (el: T | null) => {
      limpar.current()
      alvo.current = el
      if (!el) return
      el.addEventListener('scroll', medir, { passive: true })
      const observador = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(medir)
      observador?.observe(el)
      if (el.firstElementChild) observador?.observe(el.firstElementChild)
      limpar.current = () => {
        el.removeEventListener('scroll', medir)
        observador?.disconnect()
      }
      medir()
    },
    [medir],
  )
  return [ref, lado]
}

/** A nota que aparece só quando tem mais pro lado (o sinal visível, além da borda que escurece). */
function NotaDoLado({ lado, texto }: { lado: Lado; texto: string }) {
  const volta = lado.antes && !lado.depois
  return (
    <span className="mz-md-mais" data-visivel={lado.antes || lado.depois || undefined} aria-hidden={!(lado.antes || lado.depois) || undefined}>
      {volta && <Icone nome="voltar" tamanho={10} className="mz-icone" />}
      {volta ? 'O começo ficou pro outro lado' : texto}
      {!volta && <Icone nome="seta" tamanho={10} className="mz-icone" />}
    </span>
  )
}

/** Bloco sem linguagem (ou marcado como texto): é texto pra copiar, não código. Quebra a linha. */
export const ehBlocoDeTexto = (lingua: string): boolean => /^(|texto|text|txt|plain|plaintext)$/i.test(lingua.trim())

function BlocoDeCodigo({ lingua, texto, compacto }: { lingua: string; texto: string; compacto?: boolean }) {
  const [ref, lado] = useTransbordo<HTMLPreElement>()
  const prosa = ehBlocoDeTexto(lingua)
  return (
    <figure className="mz-md-codigo" data-prosa={prosa || undefined} data-mais-antes={(!prosa && lado.antes) || undefined} data-mais-depois={(!prosa && lado.depois) || undefined}>
      <figcaption>
        <span className="mz-md-codigo-lingua">{prosa ? 'texto' : lingua}</span>
        {!prosa && <NotaDoLado lado={lado} texto="Linha comprida: rola pro lado" />}
        {!compacto && <BotaoCopiar texto={texto} rotulo={prosa ? 'Copiar o texto' : 'Copiar o código'} />}
      </figcaption>
      <div className="mz-md-codigo-poco">
        <pre ref={ref} tabIndex={0} aria-label={prosa ? 'Texto pra copiar.' : `Código em ${lingua}. Linha comprida rola pro lado com as setas.`}>
          <code>{texto}</code>
        </pre>
      </div>
    </figure>
  )
}

function Tabela({ children, colunas }: { children: ReactNode; colunas: number }) {
  const [ref, lado] = useTransbordo<HTMLDivElement>()
  return (
    <figure className="mz-md-tabela" data-mais-antes={lado.antes || undefined} data-mais-depois={lado.depois || undefined}>
      <div ref={ref} className="mz-md-tabela-rola" tabIndex={0} role="region" aria-label={`Tabela de ${colunas} colunas. Se não couber, rola pro lado com as setas.`}>
        {children}
      </div>
      <figcaption>
        <NotaDoLado lado={lado} texto={`Tem mais colunas (${colunas} ao todo): rola pro lado`} />
      </figcaption>
    </figure>
  )
}

// Título: palavra de 1–2 letras não fica sozinha no fim da linha (gruda na seguinte)
const semPalavraSolta = (texto: string): string => texto.replace(/(^|\s)(\S{1,2}) (?=\S)/g, '$1$2 ')

function renderItem(item: Item, k: string, opc: Opcoes): ReactNode {
  const sub = analisar(item.linhas.join('\n'))
  const simples = sub.length === 1 && sub[0]?.t === 'paragrafo'
  const conteudo = simples ? (
    <>
      {inline(sub[0]?.t === 'paragrafo' ? sub[0].texto : '', k)}
      {ponta(opc)}
    </>
  ) : (
    renderBlocos(sub, k, opc)
  )
  if (item.marcado === undefined) return <li key={k}>{conteudo}</li>
  return (
    <li key={k} className="mz-md-tarefa" data-feita={item.marcado || undefined}>
      <span className="mz-md-caixa" role="img" aria-label={item.marcado ? 'Feito' : 'A fazer'}>
        {item.marcado && <Visto />}
      </span>
      <span className="mz-md-tarefa-texto">{conteudo}</span>
    </li>
  )
}

/** Blocos que recebem o cursor dentro do próprio texto (os outros ganham o cursor numa linha depois). */
const ACOLHE_CURSOR = new Set<Bloco['t']>(['paragrafo', 'titulo', 'lista', 'citacao'])

function renderBlocos(blocos: Bloco[], k: string, opc: Opcoes): ReactNode {
  const ultimo = blocos.length - 1
  const tipo = blocos[ultimo]?.t ?? 'regra'
  const cursorDepois = opc.cursor && (ultimo < 0 || !ACOLHE_CURSOR.has(tipo))
  return (
    <>
      {blocos.map((b, i) => renderBloco(b, `${k}-${i}`, { ...opc, cursor: opc.cursor && i === ultimo }))}
      {cursorDepois && (
        <p className="mz-md-ponta">
          <Cursor />
        </p>
      )}
    </>
  )
}

function renderBloco(bloco: Bloco, k: string, opc: Opcoes = {}): ReactNode {
  switch (bloco.t) {
    case 'titulo': {
      const nivel = Math.min(bloco.nivel, 6)
      // Na página, o título da resposta fica embaixo das seções do console (h2): '#' vira h3 e o resto
      // desce junto, até h6. O tamanho vem do nível do Markdown (a classe), não da etiqueta.
      const Tag = (['h3', 'h4', 'h5', 'h6', 'h6', 'h6'] as const)[nivel - 1] ?? 'h6'
      // Os títulos são Bricolage (nada de caixa alta): três tamanhos, 4 a 6 iguais ao 3, mais calados
      const texto = semPalavraSolta(bloco.texto)
      return (
        <Tag key={k} className={`mz-md-t${nivel}`}>
          {inline(texto, k)}
          {ponta(opc)}
        </Tag>
      )
    }
    case 'paragrafo':
      return (
        <p key={k}>
          {inline(bloco.texto, k)}
          {ponta(opc)}
        </p>
      )
    case 'lista': {
      const ultimo = bloco.itens.length - 1
      const itens = bloco.itens.map((item, i) => renderItem(item, `${k}-${i}`, { ...opc, cursor: opc.cursor && i === ultimo }))
      const tarefas = bloco.itens.every((item) => item.marcado !== undefined) || undefined
      return bloco.ordenada ? (
        <ol key={k} start={bloco.inicio === 1 ? undefined : bloco.inicio} data-largo={bloco.inicio + ultimo >= 10 || undefined}>
          {itens}
        </ol>
      ) : (
        <ul key={k} data-tarefas={tarefas}>
          {itens}
        </ul>
      )
    }
    case 'codigo':
      return <BlocoDeCodigo key={k} lingua={bloco.lingua} texto={bloco.texto} compacto={opc.compacto} />
    case 'citacao': {
      const dentro = analisar(bloco.texto)
      const plano = textoPlano(bloco.texto)
      // Enquanto a citação ainda chega, ela não vira fala (não troca de desenho no meio).
      const fala = !opc.cursor && dentro.length === 1 && dentro[0]?.t === 'paragrafo' && !plano.includes('\n') && plano.length <= FALA_MAXIMA
      // Fora do compacto, a citação é o texto pronto pra levar (a resposta pra colar no Google, o
      // aviso da plaquinha): um fio, o texto inteiro e o copiar no canto. O lugar do botão existe
      // desde o começo: quando a escrita termina, nada pula.
      if (opc.compacto) {
        return (
          <blockquote key={k} className="mz-md-aspas" data-fala={fala || undefined}>
            {renderBlocos(dentro, k, opc)}
          </blockquote>
        )
      }
      return (
        <figure
          key={k}
          className="mz-md-citacao"
          data-fala={fala || undefined}
          data-aberta={opc.cursor || undefined}
        >
          <blockquote>{renderBlocos(dentro, k, opc)}</blockquote>
          <div className="mz-md-citacao-acao" aria-hidden={opc.cursor || undefined} inert={opc.cursor || undefined}>
            <BotaoCopiar texto={plano} rotulo="Copiar este trecho" />
          </div>
        </figure>
      )
    }
    case 'tabela': {
      // Escrevendo, a última linha ainda está pela metade: ela não decide o alinhamento (nada pula)
      const completas = opc.cursor && bloco.linhas.length > 1 ? bloco.linhas.slice(0, -1) : bloco.linhas
      const numericas = colunasNumericas(completas, bloco.cabecalho.length)
      const alinhar = (c: number): Alinhamento => bloco.alinhamentos[c] ?? (numericas[c] ? 'right' : undefined)
      return (
        <Tabela key={k} colunas={bloco.cabecalho.length}>
          <table>
            <thead>
              <tr>
                {bloco.cabecalho.map((c, i) => (
                  <th key={i} scope="col" style={{ textAlign: alinhar(i) }} data-num={numericas[i] || undefined}>
                    {inline(c, `${k}-h${i}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bloco.linhas.map((linha, r) => (
                <tr key={r} data-total={(r > 0 && r === bloco.linhas.length - 1 && RE_TOTAL.test(linha[0] ?? '')) || undefined}>
                  {bloco.cabecalho.map((_, c) => (
                    <td key={c} style={{ textAlign: alinhar(c) }} data-num={numericas[c] || undefined}>
                      {inline(linha[c] ?? '', `${k}-${r}-${c}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Tabela>
      )
    }
    case 'regra':
      // A pausa: uma gravação de lado a lado na chapa (o risco fundo e a luz na borda de baixo)
      return <hr key={k} className="mz-md-regra" />
  }
}

/**
 * O texto que ainda está chegando, sem as marcas pela metade: uma marca de bloco sozinha na última
 * linha ("## ", "- ", "1.") some até vir o texto dela; a ênfase e o código em linha que abriram e
 * ainda não fecharam são fechados por enquanto (o negrito aparece negrito enquanto chega, sem
 * mostrar ** cru).
 */
export function semPontaCrua(fonte: string): string {
  let t = fonte.replace(/(^|\n)\s{0,3}(?:#{1,6}|[-*+]|\d{1,9}[.)]|>|\|)?\s*$/, '$1').replace(/(?:\*{1,2}|_{1,2}|~{1,2})$/, '')
  if (/(^|\n)\s{0,3}(`{3,}|~{3,})/.test(t) && (t.match(/(^|\n)\s{0,3}(`{3,}|~{3,})/g)?.length ?? 0) % 2 === 1) return t
  const inicio = t.lastIndexOf('\n') + 1
  const linha = t.slice(inicio)
  if ((linha.match(/`/g)?.length ?? 0) % 2 === 1) return `${t}\``
  const semCodigo = linha.replace(/`[^`]*`/g, '')
  // a marca de fechar cola na última palavra (depois de espaço ela não fecha)
  const fechar = (marca: string) => {
    t = t.replace(/\s*$/, (espaco) => marca + espaco)
  }
  if ((semCodigo.match(/\*\*/g)?.length ?? 0) % 2 === 1) fechar('**')
  if ((semCodigo.match(/~~/g)?.length ?? 0) % 2 === 1) fechar('~~')
  return t
}

/**
 * Markdown renderizado. Com `escrevendo`, a resposta ainda está chegando: o cabeçote pisca no fim
 * do texto. `compacto` é a fala curta (sem botões).
 */
export function Markdown({ fonte, escrevendo = false, compacto = false }: { fonte: string; escrevendo?: boolean; compacto?: boolean }) {
  return (
    <div className={compacto ? 'mz-md mz-md-compacto' : 'mz-md'} lang="pt-BR" data-escrevendo={escrevendo || undefined}>
      {renderBlocos(analisar(escrevendo ? semPontaCrua(fonte) : fonte), 'b', { cursor: escrevendo, compacto })}
    </div>
  )
}

/** O primeiro ancestral que rola na vertical (o meio do console), ou a página. */
function quemRola(el: HTMLElement): HTMLElement {
  for (let pai = el.parentElement; pai; pai = pai.parentElement) {
    const { overflowY } = getComputedStyle(pai)
    if (overflowY === 'auto' || overflowY === 'scroll') return pai
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}

/** Encostado no pé do que rola (com folga de uma linha e meia): quem lê está acompanhando o fim. */
const noPe = (el: HTMLElement): boolean => el.scrollHeight - el.scrollTop - el.clientHeight < 40

/**
 * Enquanto a resposta chega: quem está no pé acompanha o texto crescendo; quem subiu pra reler
 * fica onde está (o texto novo cresce embaixo, fora da vista, e a âncora de rolagem do navegador
 * segura o resto). A decisão é tomada antes de o texto novo entrar, nunca depois.
 */
function useAcompanhaOFim(ref: { current: HTMLElement | null }, fonte: string, chegando: boolean): void {
  const estava = useRef(true)
  const rolo = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (!chegando || !ref.current) return
    const el = quemRola(ref.current)
    rolo.current = el
    const alvo: HTMLElement | Window = el === document.scrollingElement ? window : el
    const anotar = () => {
      estava.current = noPe(el)
    }
    anotar()
    alvo.addEventListener('scroll', anotar, { passive: true })
    return () => alvo.removeEventListener('scroll', anotar)
  }, [chegando, ref])
  useLayoutEffect(() => {
    const el = rolo.current
    if (!chegando || !el || !estava.current) return
    el.scrollTop = el.scrollHeight
  }, [fonte, chegando])
}

type PropsResposta = {
  execucao: Execucao
  /** A marca do motor ("Claude"). */
  marca: string
  /** Força o estado; sem ele, a resposta chega enquanto a OS está na bancada. */
  escrevendo?: boolean
  /** As teclas da cabeça da chapa (copiar a resposta, guardar na pasta). */
  acoes?: ReactNode
  /** Classe a mais na chapa (o console põe a coluna dele). */
  className?: string
  /** O que vai depois do texto (o recado de quando o motor não escreveu nada). */
  children?: ReactNode
}

/**
 * A resposta inteira, na chapa de entrega: a cabeça (a conta no sulco, o crachá do motor, o recado
 * no tempo do verbo e a hora), o texto e o pé.
 * Chegando: "O Claude tá respondendo", a conta em brasa e o texto parcial (`respostaChegando`)
 * com o cabeçote. Entregue: "O Claude respondeu", a hora da entrega, a conta fria.
 */
export function Resposta({ execucao, marca, escrevendo, acoes, className, children }: PropsResposta) {
  const chegando = escrevendo ?? execucao.estado === 'rodando'
  const fonte = chegando ? respostaChegando(execucao) : (execucao.resposta ?? '')
  const ref = useRef<HTMLElement>(null)
  useAcompanhaOFim(ref, fonte, chegando)
  return (
    <article ref={ref} className={className ? `mz-resposta ${className}` : 'mz-resposta'} aria-label={`Resposta do ${marca}`} aria-busy={chegando || undefined} data-chegando={chegando || undefined}>
      <header className="mz-resposta__cabeca">
        <p className="mz-resposta__de">
          <Cracha agente={execucao.agente} className="mz-cracha" />
          <span>{chegando ? `O ${marca} tá respondendo` : `O ${marca} respondeu`}</span>
          {!chegando && execucao.fim !== undefined && (
            <time dateTime={new Date(execucao.fim).toISOString()} title="Hora da entrega">
              {horaDoDia(execucao.fim)}
            </time>
          )}
        </p>
        {acoes && <div className="mz-resposta__acoes">{acoes}</div>}
      </header>
      {fonte !== '' && <Markdown fonte={fonte} escrevendo={chegando} />}
      {children}
    </article>
  )
}
