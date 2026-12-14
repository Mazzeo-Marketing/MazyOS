// A abertura do dia (dono: porta). Na primeira vez que o painel aparece na sessão com a pasta
// instalada, e logo depois de instalar, a oficina abre na frente da pessoa: a luz acende na porta,
// o aparelho faz o teste de LED, a plaqueta presa nas lâminas confere a planta folha por folha, a
// porta sobe inteira (uma cortina só, como porta de verdade) e some dentro da caixa do rolo, e o
// vão recolhe. O Painel renderiza <Abertura/> sempre; ela só aparece enquanto `ativa`.
//
// Cobre só o vão da oficina aberta, do pé do aparelho até a quina do tampo: a porta desce atrás do
// tampo (a barra de baixo aparece quando ela sobe), como desce atrás da soleira na oficina fechada.
// O relógio é o da própria animação (porta.css, --mz-d-abertura): ela acaba quando a última peça
// assenta, nunca por um cronômetro solto que cortaria um quadro no meio. Nunca pega clique nem
// foco; qualquer tecla ou clique pula (opacidade, --mz-d-sai). Uma vez por sessão; com movimento
// reduzido ou `?abertura=0` não acontece.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type AnimationEvent, type CSSProperties } from 'react'
import type { MazyosArquivo } from '../../src/shared/protocolo'
import { useLoja } from '../estado'
import { guardar, lerGuardado } from '../ponte'
import { movimentoReduzido, tempo } from '../util'
import { SoLeitor, cx } from './Pecas'
import { LAMINA_PX, PortaDeEnrolar } from './Porta'

/** Quanto do pé da porta fica escondido atrás do tampo (a barra e um pedaço da última lâmina). */
const PE_ESCONDIDO = 22

/** A conferência em uma frase, pro leitor de tela. */
function conferenciaFalada(arquivos: readonly MazyosArquivo[]): string {
  const cheios = arquivos.filter((a) => a.preenchido)
  const brancos = arquivos.filter((a) => !a.preenchido)
  if (arquivos.length === 0) return 'Oficina aberta.'
  return `Oficina aberta. Planta conferida: ${cheios.length} de ${arquivos.length} folhas desenhadas${brancos.length ? `; falta escrever ${brancos.map((a) => a.rotulo).join(', ')}` : ''}.`
}

/**
 * Quando a abertura acontece. Devolve `[abrindo, terminar]`: o Painel liga o teste de LED do
 * aparelho enquanto `abrindo` e passa `terminar` pra <Abertura/>.
 */
export function useAberturaDoDia(instalado: boolean): [boolean, () => void] {
  const { estado } = useLoja()
  const [abrindo, setAbrindo] = useState(false)
  const carregado = estado !== null
  const antes = useRef({ carregado: false, instalado: false })

  // decide antes de pintar: o primeiro quadro da oficina já sai com a porta por cima
  useLayoutEffect(() => {
    const anterior = antes.current
    antes.current = { carregado, instalado }
    if (!instalado || anterior.instalado) return
    const acabouDeInstalar = anterior.carregado && !anterior.instalado
    // a oficina abriu: a conversa da planta acabou
    guardar('portaConversa', null)
    if (!acabouDeInstalar && lerGuardado('abriu', false)) return
    guardar('abriu', true)
    if (movimentoReduzido() || new URLSearchParams(location.search).get('abertura') === '0') return
    setAbrindo(true)
  }, [instalado, carregado])

  const terminar = useCallback(() => setAbrindo(false), [])
  return [abrindo, terminar]
}

type Vao = { topo: number; altura: number }

/** A plaqueta da conferência, rebitada nas lâminas: uma lâmpada por folha, acendendo em ordem. */
function Conferencia({ arquivos }: { arquivos: readonly MazyosArquivo[] }) {
  const cheios = arquivos.filter((a) => a.preenchido).length
  return (
    <span className="mz-abertura__lugar">
      <span className="mz-abertura__chapa">
        <span className="mz-abertura__plaqueta">
          <b className="mz-abertura__titulo">Planta conferida</b>
          <span className="mz-abertura__conta">{arquivos.length === 0 ? 'nenhuma folha' : `${cheios} de ${arquivos.length} folhas desenhadas`}</span>
          <span className="mz-abertura__folhas">
            {arquivos.map((a, i) => (
              <span key={a.rotulo} className={cx('mz-abertura__folha', !a.preenchido && 'mz-abertura__folha--branco')} style={{ '--i': i } as CSSProperties}>
                <i className="mz-abertura__lampada" />
                <span>{a.rotulo}</span>
                <b>{a.preenchido ? 'desenhada' : 'em branco'}</b>
              </span>
            ))}
          </span>
        </span>
      </span>
    </span>
  )
}

/**
 * A porta por cima do vão da oficina aberta. Mede o vão uma vez (o pé do aparelho e a quina do
 * tampo, irmãos dela no `main`); sem aparelho ou sem tampo (uma gaveta aberta), termina na hora.
 * Depois de terminar, a frase da conferência fica uns segundos na região viva pro leitor de tela.
 */
export function Abertura({ ativa, aoTerminar }: { ativa: boolean; aoTerminar: () => void }) {
  const { estado } = useLoja()
  const raiz = useRef<HTMLDivElement>(null)
  const [vao, setVao] = useState<Vao | null>(null)
  const [pulando, setPulando] = useState(false)
  const [anuncio, setAnuncio] = useState('')
  // a planta de quando a porta começou a subir (não muda no meio)
  const [arquivos, setArquivos] = useState<readonly MazyosArquivo[]>([])
  const acabar = useRef(aoTerminar)
  acabar.current = aoTerminar

  useLayoutEffect(() => {
    if (!ativa) {
      setVao(null)
      setPulando(false)
      return
    }
    const painel = raiz.current?.parentElement
    const aparelho = painel?.querySelector(':scope > .mz-aparelho')?.getBoundingClientRect()
    const tampo = painel?.querySelector(':scope > .mz-bancada > .mz-bancada__tampo')?.getBoundingClientRect()
    if (!painel || !aparelho || !tampo || tampo.top - aparelho.bottom < 80) {
      acabar.current()
      return
    }
    const base = painel.getBoundingClientRect()
    const topo = Math.round(aparelho.bottom - base.top + 6)
    setVao({ topo, altura: Math.round(tampo.top - base.top) - topo })
    setArquivos(estado?.workspace.arquivos ?? [])
    // a região viva nasce vazia e ganha a frase logo depois (senão o leitor não fala)
    const t = window.setTimeout(() => setAnuncio(conferenciaFalada(estado?.workspace.arquivos ?? [])), 60)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativa])

  // qualquer tecla ou clique pula; e uma rede de segurança, se a animação nunca terminar
  useEffect(() => {
    if (!ativa || vao === null) return
    const pular = () => setPulando(true)
    window.addEventListener('keydown', pular, true)
    window.addEventListener('pointerdown', pular, true)
    const rede = window.setTimeout(() => acabar.current(), tempo('abertura', 1840) + 6000)
    return () => {
      window.removeEventListener('keydown', pular, true)
      window.removeEventListener('pointerdown', pular, true)
      window.clearTimeout(rede)
    }
  }, [ativa, vao])
  useEffect(() => {
    if (!pulando) return
    const t = window.setTimeout(() => acabar.current(), tempo('sai', 160))
    return () => window.clearTimeout(t)
  }, [pulando])

  // a frase fica uns segundos depois que a porta some
  useEffect(() => {
    if (ativa || anuncio === '') return
    const t = window.setTimeout(() => setAnuncio(''), 4000)
    return () => window.clearTimeout(t)
  }, [ativa, anuncio])

  const fim = (e: AnimationEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget && e.animationName === 'mz-abertura-relogio') acabar.current()
  }

  const laminas = vao ? Math.ceil((vao.altura + PE_ESCONDIDO) / LAMINA_PX) + 2 : 0
  return (
    <>
      {ativa && (
        <div ref={raiz} className={cx('mz-abertura', vao && 'mz-abertura--montada', pulando && 'mz-abertura--pulando')} aria-hidden onAnimationEnd={fim}>
          {vao && (
            <div className="mz-abertura__vao" style={{ top: vao.topo, height: vao.altura, '--mz-porta-h': `${vao.altura}px`, '--mz-pe-escondido': `${PE_ESCONDIDO}px` } as CSSProperties}>
              <PortaDeEnrolar className="mz-enrolar--subindo" laminas={laminas}>
                <Conferencia arquivos={arquivos} />
              </PortaDeEnrolar>
              <span className="mz-abertura__luz" />
            </div>
          )}
        </div>
      )}
      <SoLeitor role="status">{anuncio}</SoLeitor>
    </>
  )
}
