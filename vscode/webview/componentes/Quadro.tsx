// O quadro de OS: a régua de aço na parede com os chaveiros pendurados. No painel o chaveiro fica em
// pé (número, emblema, o verbo conjugado, o quando, a lâmpada no canto e o filete de esmalte no
// pé); no console ele deita (número, título, quando) e a primeira vaga é a plaqueta da OS aberta.
// O componente mede o rolo: chaveiro que não cabe inteiro some (nunca aparece cortado ao meio) e
// entra na conta do batente `+N`; setas esquerda e direita andam de chaveiro em chaveiro.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Estado, Execucao } from '../../src/shared/protocolo'
import { luzDo, palavraDoChaveiro, quandoLongo, quandoMedio, relogioFalado, textoDaOSDe, tituloDoPedido, verboDa } from '../oficina'
import { Emblema, Icone } from '../emblemas'
import { movimentoReduzido } from '../util'
import { Lampada, cx, emFase, tempo } from './Pecas'

/**
 * Mede o rolo: tem mais do que cabe? já está no fim? Quem não cabe inteiro ganha `data-fora`
 * (some por opacidade, continua focável: o foco rola ele pra vista) e entra na conta do batente.
 */
function useRolo() {
  const rolo = useRef<HTMLOListElement>(null)
  const [medida, setMedida] = useState({ transborda: false, noFim: false, fora: 0 })
  const medir = useCallback(() => {
    const el = rolo.current
    if (!el) return
    const transborda = el.scrollWidth > el.clientWidth + 1
    const noFim = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2
    const caixa = el.getBoundingClientRect()
    let fora = 0
    for (const vaga of el.children) {
      const r = vaga.getBoundingClientRect()
      // a plaqueta da OS aberta nunca some: ela encolhe (quadro.css) e os chaveiros é que dão lugar
      if (r.width === 0 || vaga.classList.contains('mz-quadro__vaga--plaqueta')) continue
      const passaDaDireita = r.right > caixa.right + 0.5
      const passaDaEsquerda = r.left < caixa.left - 0.5
      ;(vaga as HTMLElement).toggleAttribute('data-fora', passaDaDireita || passaDaEsquerda)
      if (passaDaDireita) fora++
    }
    setMedida((m) => (m.transborda === transborda && m.noFim === noFim && m.fora === fora ? m : { transborda, noFim, fora }))
  }, [])
  // um observador só, ligado uma vez: ele mede quando o rolo ou um chaveiro muda de tamanho e quando
  // entra chaveiro novo (o render que não mexe no quadro não força layout nenhum)
  useLayoutEffect(() => {
    const el = rolo.current
    if (!el) return
    medir()
    const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : undefined
    obs?.observe(el)
    for (const filho of el.children) obs?.observe(filho)
    const chegou =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver((mudancas) => {
            for (const m of mudancas) for (const n of m.addedNodes) if (n instanceof Element) obs?.observe(n)
            medir()
          })
        : undefined
    chegou?.observe(el, { childList: true })
    el.addEventListener('scroll', medir, { passive: true })
    return () => {
      obs?.disconnect()
      chegou?.disconnect()
      el.removeEventListener('scroll', medir)
    }
  }, [medir])
  const andar = () => {
    const el = rolo.current
    if (!el) return
    // anda até o primeiro chaveiro escondido à direita ficar inteiro na vista
    const caixa = el.getBoundingClientRect()
    const proximo = [...el.children].find((v) => v.getBoundingClientRect().right > caixa.right + 0.5) as HTMLElement | undefined
    const passo = proximo ? proximo.getBoundingClientRect().right - caixa.right + 2 : (el.children[0] as HTMLElement | undefined)?.offsetWidth ?? 80
    el.scrollBy({ left: passo, behavior: movimentoReduzido() ? 'auto' : 'smooth' })
  }
  return { rolo, medida, andar }
}

/** Setas esquerda e direita (e Home, End) trocam de chaveiro; uma só fica no Tab (roving tabindex). */
function teclasDoRolo(e: KeyboardEvent<HTMLOListElement>) {
  const chaveiros = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-chaveiro]')]
  const i = chaveiros.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  const destino = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? chaveiros.length - 1 : -2
  if (destino === -2) return
  e.preventDefault()
  const alvo = chaveiros[Math.max(0, Math.min(chaveiros.length - 1, destino))]
  alvo?.focus()
  alvo?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

function Quadro({ rotulo, console = false, children, foco, primeira }: { rotulo: string; console?: boolean; children: ReactNode; foco: number; primeira?: string }) {
  const { rolo, medida, andar } = useRolo()
  // OS nova na frente do quadro: o rolo volta pro começo pra ela aparecer chegando
  const antes = useRef(primeira)
  useLayoutEffect(() => {
    if (primeira === antes.current) return
    antes.current = primeira
    rolo.current?.scrollTo({ left: 0 })
  }, [primeira, rolo])
  // roving tabindex: o chaveiro `foco` entra no Tab; as outras, pelas setas
  useLayoutEffect(() => {
    const chaveiros = rolo.current?.querySelectorAll<HTMLElement>('[data-chaveiro]') ?? []
    chaveiros.forEach((f, i) => (f.tabIndex = i === foco ? 0 : -1))
  })
  // o cabeçote do chaveiro que roda pisca junto com o rastro do aparelho
  useLayoutEffect(() => emFase(), [primeira])
  return (
    <nav className={cx('mz-quadro', console && 'mz-quadro--console')} aria-label={rotulo} data-transborda={medida.transborda || undefined} data-no-fim={(medida.transborda && medida.noFim) || undefined}>
      <ol className="mz-quadro__rolo" ref={rolo} onKeyDown={teclasDoRolo}>
        {children}
      </ol>
      <button type="button" className="mz-quadro__mais" tabIndex={-1} aria-hidden={!medida.transborda || medida.noFim || undefined} aria-label={`Ver mais ${Math.max(1, medida.fora)} OS`} title={`Mais ${Math.max(1, medida.fora)} OS na régua`} onClick={andar}>
        +{Math.max(1, medida.fora)}
        <Icone nome="seta" className="mz-icone" />
      </button>
    </nav>
  )
}

const ESTADO_CHAVEIRO: Record<Execucao['estado'], string> = { rodando: 'rodando', ok: 'pronto', erro: 'voltou', cancelado: 'cancelado' }

/** A chaveiro em pé, do painel. `chamada`: a da vez durante a chamada (os dois verbos cruzam). */
export function Chaveiro({
  execucao: e,
  estado,
  agora,
  atual = false,
  chamada = false,
  nova = false,
  aoAbrir,
}: {
  execucao: Execucao
  estado: Estado
  agora: number
  atual?: boolean
  chamada?: boolean
  /** Acabou de chegar da plaqueta da OS: desce até o quadro. */
  nova?: boolean
  aoAbrir: () => void
}) {
  const numero = textoDaOSDe(e, estado.execucoes)
  const titulo = tituloDoPedido(e, estado.skills)
  const palavra = palavraDoChaveiro(e, estado.skills)
  const classeEstado = chamada ? 'rodando' : ESTADO_CHAVEIRO[e.estado]
  const anterior = e.continuaDe !== undefined ? estado.execucoes.find((x) => x.id === e.continuaDe) : undefined
  const continua = anterior ? `, continua a OS ${textoDaOSDe(anterior, estado.execucoes)}` : ''
  const rotulo = `OS ${numero}, ${titulo}${continua}, ${palavra}, ${e.estado === 'rodando' ? `na bancada há ${relogioFalado(agora - e.inicio)}` : quandoLongo(e, agora)}. Abrir no console`
  return (
    <li className="mz-quadro__vaga">
      <button type="button" data-chaveiro className={cx('mz-chaveiro', `mz-chaveiro--${classeEstado}`, chamada && 'mz-chaveiro--chamada', nova && 'mz-chaveiro--nova', palavra.length > 10 && 'mz-chaveiro--verbo-longo')} aria-current={atual || undefined} aria-label={rotulo} title={`${titulo}${continua}`} onClick={aoAbrir}>
        <span className="mz-chaveiro__numero">{numero}</span>
        <Emblema skill={e.skill ?? ''} tamanho={18} className="mz-emblema mz-emblema--p" />
        {chamada ? (
          <span className="mz-chaveiro__verbos">
            <span className="mz-chaveiro__verbo mz-chaveiro__verbo--antes">{verboDa(e, estado.skills).fazendo.split(' ')[0]}</span>
            <span className="mz-chaveiro__verbo mz-chaveiro__verbo--depois">{palavra}</span>
          </span>
        ) : (
          <span className="mz-chaveiro__verbo">{palavra}</span>
        )}
        <span className="mz-chaveiro__quando">
          {/* "há 3 h" (quando saiu), como no console: "3 h" sozinho lia como "levou 3 horas" */}
          {quandoMedio(e, agora)}
          {/* na bancada: o cabeçote pisca no fim do relógio, em todo chaveiro que ainda roda */}
          {e.estado === 'rodando' && !chamada && <span className="mz-cabecote" aria-hidden />}
        </span>
        {chamada ? (
          <>
            <span className="mz-chaveiro__faixa mz-chaveiro__faixa--antes" />
            <span className="mz-chaveiro__faixa mz-chaveiro__faixa--depois" />
            <Lampada luz="laranja" className="mz-chaveiro__lampada mz-chaveiro__lampada--antes" />
            <Lampada luz="verde" className="mz-chaveiro__lampada mz-chaveiro__lampada--depois" />
          </>
        ) : (
          <>
            <span className="mz-chaveiro__faixa" />
            <Lampada luz={luzDo(e.estado)} className="mz-chaveiro__lampada" />
          </>
        )}
      </button>
    </li>
  )
}

/** Os chaveiros que acabaram de chegar (id visto pela primeira vez depois da primeira pintura). */
function useNovas(ids: readonly string[]): ReadonlySet<string> {
  const vistos = useRef<Set<string> | null>(null)
  const [novas, setNovas] = useState<ReadonlySet<string>>(() => new Set())
  const chave = ids.join(',')
  useEffect(() => {
    if (vistos.current === null) {
      vistos.current = new Set(ids)
      return
    }
    const chegaram = ids.filter((id) => !vistos.current?.has(id))
    for (const id of ids) vistos.current.add(id)
    if (chegaram.length === 0) return
    setNovas(new Set(chegaram))
    const t = window.setTimeout(() => setNovas(new Set()), tempo('chega', 620) + 280)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
  return novas
}

/** As bilhas vazias do quadro sem pedido nenhum: o aço à espera da primeira OS. */
const BILHAS_VAZIAS = 5

/** O quadro do painel: todos os pedidos, o mais novo à esquerda. */
export function QuadroDoPainel({ estado, agora, atual, chamada, aoAbrir }: { estado: Estado; agora: number; atual?: string; chamada?: string; aoAbrir: (id: string) => void }) {
  const lista = estado.execucoes
  const foco = Math.max(0, lista.findIndex((e) => e.id === atual))
  const novas = useNovas(lista.map((e) => e.id))
  return (
    <Quadro rotulo="Quadro de OS" foco={foco} primeira={lista[0]?.id}>
      {lista.length === 0
        ? Array.from({ length: BILHAS_VAZIAS }, (_, i) => <li key={i} className="mz-quadro__vaga mz-quadro__vaga--vazia" aria-hidden />)
        : lista.map((e) => (
            <Chaveiro key={e.id} execucao={e} estado={estado} agora={agora} atual={e.id === atual} chamada={e.id === chamada} nova={novas.has(e.id)} aoAbrir={() => aoAbrir(e.id)} />
          ))}
      {lista.length === 0 && <li className="mz-so-leitor">Nenhuma OS ainda. A primeira pendura aqui.</li>}
    </Quadro>
  )
}

/** A chaveiro deitado do console: numero, título e o verbo com o quando ("montou, há 3 h"). */
function ChaveiroDeitado({ execucao: e, estado, agora, aoEscolher }: { execucao: Execucao; estado: Estado; agora: number; aoEscolher: () => void }) {
  const numero = textoDaOSDe(e, estado.execucoes)
  const titulo = tituloDoPedido(e, estado.skills)
  // o tempo não se parte ("há 3 h" fica inteiro): no console estreito, ele desce inteiro pra
  // linha de baixo em vez de ser cortado no meio
  const quando = `${palavraDoChaveiro(e, estado.skills)}, ${quandoMedio(e, agora).replace(/ /g, '\u00a0')}`
  return (
    <li className="mz-quadro__vaga">
      <button type="button" data-chaveiro className={cx('mz-chaveiro', `mz-chaveiro--${ESTADO_CHAVEIRO[e.estado]}`)} aria-label={`OS ${numero}, ${titulo}, ${quando}. Abrir`} onClick={aoEscolher}>
        <span className="mz-chaveiro__numero">{numero}</span>
        <span className="mz-chaveiro__titulo">{titulo}</span>
        <span className="mz-chaveiro__quando">{quando}</span>
        <span className="mz-chaveiro__faixa" />
        <Lampada luz={luzDo(e.estado)} className="mz-chaveiro__lampada" />
      </button>
    </li>
  )
}

/** O quadro do console: a plaqueta da OS do pedido aberto pendurada como primeira vaga, depois as outros chaveiros. */
export function QuadroDoConsole({ estado, atual, agora, plaquetaDaOS, aoEscolher }: { estado: Estado; atual: Execucao | undefined; agora: number; plaquetaDaOS: ReactNode; aoEscolher: (id: string) => void }) {
  const outras = estado.execucoes.filter((e) => e.id !== atual?.id)
  return (
    <Quadro rotulo="Quadro de OS" console foco={0}>
      {atual && <li className="mz-quadro__vaga mz-quadro__vaga--plaqueta">{plaquetaDaOS}</li>}
      {outras.map((e) => (
        <ChaveiroDeitado key={e.id} execucao={e} estado={estado} agora={agora} aoEscolher={() => aoEscolher(e.id)} />
      ))}
    </Quadro>
  )
}
