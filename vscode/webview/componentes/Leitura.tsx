// A leitura da máquina: a chapa grafite presa embaixo do aparelho. Cada passo é uma linha: o tempo,
// a conta que corre no sulco, o canal gravado em estêncil (ABRIU, LEU, FALOU, SALVOU, RODOU, PANE,
// PAROU) e o que aconteceu, em texto de ler; o caminho do arquivo é dado de segunda ordem.
// A mais nova fica no alto. Ela nasce em brasa, com uma faísca só na conta, e esfria na frente da
// pessoa: a brasa é uma camada por cima (a faixa atrás da linha, o miolo da conta, o canal quente)
// e só a opacidade dela anda, em 1,2 s. Os irmãos descem com FLIP (só transform): nada fora da chapa
// se mexe quando um passo chega, e dentro dela nada pula.
// `mini`: as três últimas linhas no painel, uma linha cada, numa altura fixa. `cortada`: parada.
// `cortando`: acabou de parar aqui na frente (o corte atravessa a chapa).
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Estado, Execucao } from '../../src/shared/protocolo'
import { linhasDaLeitura, momentoImpresso, nomeDoArquivo, nomeDoModelo, passosDa, relogio, textoDaCasa, textoDaOSDe, textoDeFala, type LinhaDaLeitura, type Passo } from '../oficina'
import { curva, movimentoReduzido, tempo } from '../util'
import { cx } from './Pecas'

/** O canal de cada linha, gravado como no aparelho de diagnóstico. O aviso é a máquina falando. */
const CANAL: Record<string, string> = {
  inicio: 'abriu',
  leu: 'leu',
  fala: 'falou',
  aviso: 'falou',
  escreveu: 'salvou',
  rodou: 'rodou',
  erro: 'pane',
  parou: 'parou',
}
/** O mesmo canal enquanto o passo ainda corre: o verbo no gerúndio. Pane e parou não correm. */
const CANAL_CORRENDO: Record<string, string> = {
  abriu: 'abrindo',
  leu: 'lendo',
  falou: 'falando',
  salvou: 'salvando',
  rodou: 'rodando',
}

/**
 * O canal da linha no tempo certo. Enquanto o passo corre ele é gerúndio (`LENDO`, `SALVANDO`,
 * `RODANDO`; `FALANDO` quando a fala é a última coisa que o motor fez; `ABRINDO` quando a OS ainda
 * não passou da abertura); quando termina, vira o passado (`LEU`, `SALVOU`…). O passo de tipo
 * `agora` é a ferramenta que ainda roda. `correndo` diz se a fala ou a abertura é a mais nova de
 * uma OS na bancada (só ela pode estar correndo). O aviso é instantâneo: sempre `FALOU`. A
 * ferramenta cortada no meio (a OS parou ou deu pane com ela rodando) fica no gerúndio: ela estava
 * salvando quando parou, e `SALVOU` seria mentira.
 */
export function canalDo(passo: Pick<Passo, 'tipo' | 'de' | 'interrompido'>, correndo = false): string {
  const tipo = passo.tipo === 'agora' ? (passo.de ?? 'rodou') : passo.tipo
  const canal = CANAL[tipo] ?? ''
  const corre = passo.tipo === 'agora' || passo.interrompido === true || (correndo && (passo.tipo === 'fala' || passo.tipo === 'inicio'))
  return corre ? (CANAL_CORRENDO[canal] ?? canal) : canal
}

/** O verbo que o canal já diz sai do começo da frase: "LEU · A planta: Empresa", "SALVANDO · slides.html". */
const VERBO_DO_CANAL: Record<string, RegExp> = {
  leu: /^Leu (?=\S)/,
  lendo: /^(Lendo|Leu) (?=\S)/,
  salvou: /^(Escreveu|Editou|Criou) (?=\S)/,
  salvando: /^(Escrevendo|Editando|Criando|Escreveu|Editou|Criou) (?=\S)/,
}

/** A fala de agora inteira (sem o corte de 280 letras): os textos seguidos a partir do evento `i`. */
function falaInteira(e: Execucao, chave: string): string | undefined {
  const i = Number(chave.slice(1))
  if (!chave.startsWith('f') || !Number.isInteger(i)) return undefined
  let texto = ''
  for (const ev of e.eventos.slice(i)) {
    if (ev.tipo === 'texto') texto += ev.texto
    else if (ev.tipo !== 'arquivo') break
  }
  return texto
}

/**
 * A ponta da fala que o motor está dizendo agora: as últimas palavras (até umas seis linhas), com
 * reticência na frente quando o começo ficou pra trás. A chapa mostra o fim, que é o que é novo.
 */
export function pontaDaFala(texto: string, maximo = 560): string {
  const plano = textoDeFala(texto, Number.MAX_SAFE_INTEGER)
  if (plano.length <= maximo) return plano
  const resto = plano.slice(plano.length - maximo)
  const espaco = resto.indexOf(' ')
  return `…${(espaco >= 0 && espaco < 40 ? resto.slice(espaco + 1) : resto).trimStart()}`
}

const RE_CAMINHO = /((?:[\w.…-]+\/)+[\w.-]+)/g

/**
 * O texto com os caminhos em `code`. Arquivo da casa (folha da planta, instruções de uma ferramenta)
 * vira o nome dele na casa; os outros mostram só o nome do arquivo, com o caminho inteiro no title.
 */
function TextoDaLinha({ texto, estado, canal, curto }: { texto: string; estado: Estado; canal: string; curto: boolean }) {
  const casa = textoDaCasa(texto, estado.workspace.arquivos, estado.skills)
  const verbo = curto ? undefined : VERBO_DO_CANAL[canal]
  let t = verbo ? casa.replace(verbo, '') : casa
  if (t !== casa) t = t.charAt(0).toUpperCase() + t.slice(1)
  const partes: ReactNode[] = []
  let ultimo = 0
  for (const m of t.matchAll(RE_CAMINHO)) {
    const i = m.index ?? 0
    if (i > ultimo) partes.push(t.slice(ultimo, i))
    partes.push(
      <code key={i} title={m[0]}>
        {nomeDoArquivo(m[0])}
      </code>,
    )
    ultimo = i + m[0].length
  }
  if (ultimo < t.length) partes.push(t.slice(ultimo))
  // a linha que é só o arquivo ("SALVOU slides.html"): o nome é o que se lê, não dado de segunda ordem
  if (partes.length === 1 && typeof partes[0] !== 'string') return <span className="mz-leitura__so-arquivo">{partes}</span>
  return <>{partes}</>
}

const CLASSE: Partial<Record<LinhaDaLeitura['tipo'], string>> = {
  agora: 'mz-leitura__linha--agora',
  fala: 'mz-leitura__linha--fala',
  aviso: 'mz-leitura__linha--fala',
  erro: 'mz-leitura__linha--erro',
  parou: 'mz-leitura__linha--parou',
}

/** A faísca: quatro lascas que saem da conta e somem (só na linha que acabou de nascer). */
function Faisca() {
  return (
    <span className="mz-leitura__faisca" aria-hidden>
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

/**
 * Os irmãos assentam (FLIP): antes de pintar, cada linha que já existia parte de onde estava e
 * desliza pro lugar novo; a que nasceu entra no alto. Só transform, nada de layout animado.
 */
function useLinhasQueAssentam(lista: { current: HTMLOListElement | null }, chaves: string): void {
  const antes = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const ol = lista.current
    if (!ol) return
    const agora = new Map<string, number>()
    for (const li of Array.from(ol.children) as HTMLElement[]) {
      const k = li.dataset.chave
      if (k) agora.set(k, li.offsetTop)
    }
    const velho = antes.current
    antes.current = agora
    if (velho.size === 0 || movimentoReduzido()) return
    for (const li of Array.from(ol.children) as HTMLElement[]) {
      const k = li.dataset.chave
      if (!k) continue
      const de = velho.get(k)
      const para = agora.get(k)
      if (de === undefined || para === undefined || de === para) continue
      li.animate?.([{ transform: `translateY(${de - para}px)` }, { transform: 'none' }], { duration: tempo('media', 360), easing: curva('sai') })
    }
  }, [lista, chaves])
}

export function Leitura({
  execucao: e,
  estado,
  tempos,
  mini = false,
  cortada,
  cortando = false,
  semCabeca = false,
}: {
  execucao: Execucao
  estado: Estado
  tempos?: readonly (number | undefined)[]
  mini?: boolean
  /** A leitura foi cortada à mão (parou): o corte fica no alto. Padrão: quando a OS foi parada. */
  cortada?: boolean
  /** Acabou de parar, aqui na frente: o corte atravessa a chapa (uma vez). */
  cortando?: boolean
  /** Desenrolada da plaqueta: a cabeça é a dela. */
  semCabeca?: boolean
}) {
  const agente = estado.agentes.find((a) => a.id === e.agente)
  const doInicio = e.eventos.find((ev) => ev.tipo === 'inicio')
  const modelo = nomeDoModelo(agente, doInicio?.tipo === 'inicio' ? doInicio.modelo : undefined)
  const quem = modelo ? (modelo.startsWith(agente?.marca ?? '') ? modelo : `${agente?.marca ?? e.agente} ${modelo}`) : agente?.marca
  const todas = linhasDaLeitura(passosDa(e, tempos, quem))
  const linhas = mini ? todas.filter((l) => l.tipo !== 'pausa').slice(0, 3) : todas
  const numero = textoDaOSDe(e, estado.execucoes)
  const rodando = e.estado === 'rodando'
  const foiCortada = cortada ?? e.estado === 'cancelado'

  // as linhas da primeira pintura não nascem de novo; as que chegarem depois nascem uma vez (a
  // classe fica: a chave é estável e a animação só roda na montagem). Render idempotente: nada de
  // ref mexida durante o render (o StrictMode renderiza duas vezes).
  const [primeiras] = useState(() => new Set(linhas.map((l) => l.chave)))
  const lista = useRef<HTMLOListElement>(null)
  useLinhasQueAssentam(lista, linhas.map((l) => l.chave).join('|'))

  // sem linha nenhuma o módulo não acende: uma chapa vazia não diz nada
  if (linhas.length === 0) return null
  // a idade de cada linha (0 = a mais nova): só a mais nova fica em brasa, e só enquanto trabalha
  let idade = 0
  const idades = new Map(linhas.filter((l) => l.tipo !== 'pausa').map((l) => [l.chave, idade++]))
  return (
    <section
      className={cx('mz-leitura', mini && 'mz-leitura--mini', semCabeca && 'mz-leitura--desenrolada', foiCortada && 'mz-leitura--cortada', cortando && 'mz-leitura--cortando')}
      aria-label={mini ? `Os últimos passos da OS ${numero}, o mais novo no alto` : `Leitura da máquina da OS ${numero}, o passo mais novo no alto`}
      data-quente={rodando || undefined}
    >
      <div className="mz-leitura__chapa">
        {!mini && !semCabeca && (
          <header className="mz-leitura__cabeca">
            <span className="mz-leitura__titulo">
              Leitura da máquina<span aria-hidden> · </span>
              <span className="mz-so-leitor">, </span>OS {numero}
            </span>
            <time dateTime={new Date(e.inicio).toISOString()}>{momentoImpresso(e.inicio)}</time>
          </header>
        )}
        <ol ref={lista} className="mz-leitura__linhas" tabIndex={mini ? undefined : 0} aria-label={mini ? undefined : 'Os passos, do mais novo pro mais antigo'}>
          {linhas.map((l) => {
            if (l.tipo === 'pausa') {
              return (
                <li key={l.chave} data-chave={l.chave} className="mz-leitura__pausa">
                  {l.texto}
                </li>
              )
            }
            const nova = !primeiras.has(l.chave)
            const quente = rodando && idades.get(l.chave) === 0
            const canal = canalDo(l, quente)
            // a fala que o motor está dizendo agora mostra a ponta (até seis linhas); quando esfria,
            // volta pro começo curto, como as outras
            const falando = quente && !mini && l.tipo === 'fala'
            const texto = falando ? pontaDaFala(falaInteira(e, l.chave) ?? l.texto) : l.texto
            return (
              <li
                key={l.chave}
                data-chave={l.chave}
                className={cx('mz-leitura__linha', CLASSE[l.tipo], nova && 'mz-leitura__linha--nasce', falando && 'mz-leitura__linha--falando')}
                data-idade={Math.min(3, idades.get(l.chave) ?? 3)}
                data-brasa={quente || undefined}
                data-ponta={(falando && texto.length > 320) || undefined}
              >
                <time>{l.tempoMs !== undefined ? relogio(l.tempoMs) : ''}</time>
                <span className="mz-leitura__conta" aria-hidden>
                  {nova && rodando && <Faisca />}
                </span>
                <span className="mz-leitura__canal">
                  <span>{canal}</span>
                  <span className="mz-leitura__canal-brasa" aria-hidden>
                    {canal}
                  </span>
                </span>
                {falando ? (
                  <p>
                    <span className="mz-leitura__ponta">
                      <TextoDaLinha texto={texto} estado={estado} canal={canal} curto={mini} />
                      <span className="mz-cabecote" aria-hidden />
                    </span>
                  </p>
                ) : (
                  <p>
                    <TextoDaLinha texto={texto} estado={estado} canal={canal} curto={mini} />
                    {rodando && l.tipo === 'agora' && <span className="mz-cabecote" aria-hidden />}
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
