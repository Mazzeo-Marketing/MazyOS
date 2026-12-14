// A bancada: o palco do Mazy, mestre da oficina, atrás do tampo de aço. A fala dele fica à
// esquerda; embaixo do tampo, a frente da bancada (painel: a estação de abrir OS; console: a
// prateleira das peças prontas).
//
// A troca de pose tem caráter e uma regra só: ele abaixa atrás do tampo (280 ms) e volta com a pose
// nova (550 ms, com mola). A camada que sai guarda o tamanho e o lugar que tinha (nada muda de
// tamanho antes de abaixar); a fala troca quando ele está lá embaixo, nunca antes. Na chamada do
// pronto, ele ainda trabalha enquanto o aparelho pisca e só abaixa aos 0,85 s, pra voltar com a
// peça junto com o verde. Com movimento reduzido, tudo troca seco.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Pose } from '../oficina'
import { curva, movimentoReduzido, tempo } from '../util'
import { cx } from './Pecas'

export type MomentoDaBancada = 'recuado' | 'atendendo' | 'chamando' | 'entregando' | 'ops'

// A troca dura --mz-d-troca (280 de abaixar + 550 de voltar); na chamada, --mz-d-troca-chamada
// (abaixa aos 850 ms, volta aos 1130 ms, junto com o verde do aparelho, e assenta).

export type Fala = { titulo: ReactNode; sub?: ReactNode }

type Geometria = { w: number; right: number; bottom: number }

type Troca = {
  /** A pose que sai. */
  pose: Pose
  /** Onde ela estava e com que tamanho (lido do DOM antes da troca). */
  geo: Geometria | null
  /** A fala que estava na tela quando a troca começou (cruza com a nova quando ele abaixa). */
  fala?: Fala
  chaveDaFala?: string
  /** O momento de onde ela sai (a fala antiga guarda o tamanho que tinha). */
  momento: MomentoDaBancada
  chamada: boolean
}

type Props = {
  momento: MomentoDaBancada
  pose: Pose
  /** A fala do Mazy, à esquerda dele. */
  fala?: Fala
  /**
   * Quando muda junto com a pose, a fala antiga fica até ele abaixar e a nova entra quando ele
   * volta. Sem chave, a fala troca na hora.
   */
  chaveDaFala?: string
  /** O que fica no palco em vez da fala (o letreiro do console, a porta de enrolar). */
  cabeca?: ReactNode
  /** O que fica embaixo do tampo: a estação de abrir OS ou a prateleira. */
  children?: ReactNode
  className?: string
  rotulo?: string
  rotuloDe?: string
  /** A troca está acontecendo dentro de uma chamada (o tempo é o da coreografia). */
  naChamada?: boolean
  /** O que fica embaixo do tampo assenta na frente da bancada, com quina e lábio (painel). */
  bancada?: boolean
  /** Muda a cada passo novo da leitura: o Mazy dá um aceno curto de cabeça (trabalhando). */
  pulso?: number
}

const reduzido = movimentoReduzido

/** O lugar do Mazy no palco agora (antes do React mexer no DOM). */
function medir(mazy: HTMLElement | null, palco: HTMLElement | null): Geometria | null {
  if (!mazy || !palco) return null
  const w = mazy.offsetWidth
  if (w === 0) return null
  return { w, right: palco.offsetWidth - mazy.offsetLeft - w, bottom: palco.offsetHeight - mazy.offsetTop - mazy.offsetHeight }
}

function TextoDaFala({ fala, className, oculta }: { fala: Fala; className?: string; oculta?: boolean }) {
  return (
    <p className={cx('mz-bancada__fala', className)} aria-hidden={oculta || undefined}>
      <b>{fala.titulo}</b>
      {fala.sub && <span>{fala.sub}</span>}
    </p>
  )
}

export function Bancada({ momento, pose, fala, chaveDaFala, cabeca, children, className, rotulo, rotuloDe, naChamada = false, bancada = false, pulso }: Props) {
  const palco = useRef<HTMLDivElement>(null)
  const mazy = useRef<HTMLDivElement>(null)
  const atualDaPose = useRef<HTMLSpanElement>(null)
  // a última fala desenhada (pra cruzar com a nova quando a pose troca)
  const falaVista = useRef<{ fala?: Fala; chave?: string }>({ fala, chave: chaveDaFala })
  const momentoVisto = useRef(momento)

  // a troca de pose: duas camadas por um instante (a que sai, congelada, e a que entra)
  const [atual, setAtual] = useState(pose)
  const [troca, setTroca] = useState<Troca | null>(null)
  if (pose !== atual) {
    setAtual(pose)
    setTroca(
      reduzido()
        ? null
        : {
            pose: atual,
            geo: medir(mazy.current, palco.current),
            fala: falaVista.current.fala,
            chaveDaFala: falaVista.current.chave,
            momento: momentoVisto.current,
            chamada: naChamada,
          },
    )
  }
  useLayoutEffect(() => {
    if (troca === null) return
    const t = window.setTimeout(() => setTroca(null), troca.chamada ? tempo('troca-chamada', 1700) : tempo('troca', 830))
    return () => window.clearTimeout(t)
  }, [troca])

  // quando a pose nova tem outro tamanho ou outro lugar (o Mazy de canto que vira o de presença), a
  // camada que sai vai até o quadro novo enquanto abaixa: as duas nunca ficam lado a lado
  const sai = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const de = troca?.geo
    const para = troca ? medir(mazy.current, palco.current) : null
    if (!de || !para || !sai.current?.animate) return
    if (Math.abs(para.w - de.w) < 6 && Math.abs(para.right - de.right) < 6 && Math.abs(para.bottom - de.bottom) < 6) return
    const ate = `translate(${de.right - para.right}px, ${de.bottom - para.bottom}px) scale(${para.w / de.w})`
    sai.current.animate([{ transform: 'none' }, { transform: ate }], {
      duration: tempo('troca-sai', 240),
      delay: troca?.chamada ? tempo('troca-atraso', 850) : 0,
      easing: curva('entra'),
      fill: 'both',
    })
  }, [troca])

  // a fala cruza só quando mudou junto com a pose
  const cruzaFala = troca !== null && chaveDaFala !== undefined && troca.chaveDaFala !== chaveDaFala
  useLayoutEffect(() => {
    if (!cruzaFala) falaVista.current = { fala, chave: chaveDaFala }
    if (troca === null) momentoVisto.current = momento
  })

  // trabalhando: a cada passo novo, um aceno curto (só transform, na camada da pose)
  const pulsoAntes = useRef(pulso)
  useLayoutEffect(() => {
    if (pulso === undefined || pulsoAntes.current === pulso) return
    pulsoAntes.current = pulso
    if (reduzido() || troca !== null) return
    atualDaPose.current?.animate?.(
      [{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)', offset: 0.35 }, { transform: 'translateY(0)' }],
      { duration: 420, easing: curva('mola') },
    )
  }, [pulso, troca])

  const geo = troca?.geo
  const estiloSai: CSSProperties | undefined = geo
    ? { width: geo.w, height: geo.w, right: geo.right, bottom: geo.bottom, transformOrigin: '100% 100%' }
    : undefined

  return (
    <section
      className={cx(
        'mz-bancada',
        `mz-bancada--${momento}`,
        troca !== null && 'mz-bancada--trocando',
        troca?.chamada && 'mz-bancada--troca-na-chamada',
        className,
      )}
      aria-label={rotuloDe ? undefined : (rotulo ?? 'Bancada')}
      aria-labelledby={rotuloDe}
    >
      <div className="mz-bancada__palco" ref={palco}>
        {cabeca}
        {cruzaFala && troca?.fala ? (
          <>
            <TextoDaFala fala={troca.fala} className={`mz-bancada__fala--sai mz-bancada__fala--de-${troca.momento}`} oculta />
            {fala && <TextoDaFala fala={fala} className="mz-bancada__fala--entra" />}
          </>
        ) : (
          fala && <TextoDaFala fala={fala} />
        )}
        {troca !== null && (
          <div ref={sai} className="mz-mazy mz-mazy--sai" style={estiloSai} aria-hidden>
            <span className="mz-mazy__pose mz-mazy__camada--sai" data-pose={troca.pose} />
          </div>
        )}
        <div className="mz-mazy" ref={mazy} aria-hidden>
          <span
            key={`pose-${atual}`}
            ref={atualDaPose}
            className={cx('mz-mazy__pose', troca !== null && 'mz-mazy__camada--entra')}
            data-pose={atual}
          />
        </div>
      </div>
      <div className="mz-bancada__tampo" aria-hidden />
      {bancada ? <div className="mz-bancada__base">{children}</div> : children}
    </section>
  )
}
