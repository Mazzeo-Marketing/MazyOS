// O gaveteiro sob a bancada: o móvel de três gavetas no pé do painel (Ferramentas, Planta da casa,
// Motores), feito como carrinho de ferramentas: frente de aço pintado, porta-etiqueta rebaixado, o
// número estampado à direita, a linha de estado e a alça de alumínio de ponta a ponta no pé da
// frente. Puxar uma gaveta abre o lugar no painel inteiro: ele sobe de onde a gaveta estava. Voltar
// e Esc empurram a gaveta de volta e devolvem o foco pra ela.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Estado } from '../../src/shared/protocolo'
import { programaDe, situacaoDoAgente } from '../oficina'
import { Icone, type NomeIcone } from '../emblemas'
import { curva, movimentoReduzido, tempo } from '../util'
import { BotaoIcone, cx } from './Pecas'

export type Lugar = 'ferramentas' | 'planta' | 'motores'

export const NOME_DO_LUGAR: Record<Lugar, string> = { ferramentas: 'Ferramentas', planta: 'Planta da casa', motores: 'Motores' }
const ICONE_DO_LUGAR: Record<Lugar, NomeIcone> = { ferramentas: 'ferramentas', planta: 'planta', motores: 'motores' }

/**
 * O dado e a linha de baixo de cada lugar: o que importa agora. O dado diz o que conta ("17
 * ferramentas", "3 de 4 folhas", "2 de 3 ligados"). `tom`: a cor da linha de estado.
 */
export function resumoDoLugar(lugar: Lugar, estado: Estado): { dado: string; sub: ReactNode; rotulo: string; tom?: 'bancada' | 'falta' } {
  if (lugar === 'ferramentas') {
    const dado = `${estado.skills.length} ferramenta${estado.skills.length === 1 ? '' : 's'}`
    const rodando = estado.execucoes.find((e) => e.estado === 'rodando' && e.skill)
    const ferramenta = rodando ? estado.skills.find((s) => s.nome === rodando.skill) : undefined
    if (ferramenta) return { dado, sub: <>{ferramenta.rotulo} <em>na bancada</em></>, rotulo: `${ferramenta.rotulo} na bancada`, tom: 'bancada' }
    // a última que foi pra bancada (as execuções vêm da mais nova pra mais velha)
    const ultima = estado.execucoes.find((e) => e.skill && estado.skills.some((s) => s.nome === e.skill))
    const usada = ultima ? estado.skills.find((s) => s.nome === ultima.skill) : undefined
    return usada
      ? { dado, sub: <>Da última vez: <b>{usada.rotulo}</b></>, rotulo: `da última vez: ${usada.rotulo}` }
      : { dado, sub: 'Conteúdo, anúncios, clientes e dados', rotulo: 'conteúdo, anúncios, clientes e dados' }
  }
  if (lugar === 'planta') {
    const arquivos = estado.workspace.arquivos
    const cheios = arquivos.filter((a) => a.preenchido).length
    const branco = arquivos.find((a) => !a.preenchido)
    const dado = `${cheios} de ${arquivos.length} folhas`
    if (branco) {
      // a folha existe e está vazia: "em branco"; nem existe: "Falta escrever"
      if (branco.existe) return { dado, sub: <>{branco.rotulo} <b>em branco</b></>, rotulo: `${branco.rotulo} em branco` }
      return { dado, sub: <>Falta escrever: <b>{branco.rotulo}</b></>, rotulo: `falta escrever: ${branco.rotulo}` }
    }
    return { dado, sub: 'As quatro folhas desenhadas', rotulo: 'as quatro folhas desenhadas' }
  }
  const agentes = estado.agentes
  const prontos = agentes.filter((a) => ['conectado', 'chave'].includes(situacaoDoAgente(a))).length
  // enquanto algum motor ainda dá partida, o número fica em traço (zero ligados mentiria)
  const conferindo = agentes.some((a) => situacaoDoAgente(a) === 'verificando')
  const dado = `${conferindo ? '–' : prontos} de ${agentes.length} ligado${agentes.length === 1 ? '' : 's'}`
  // a gaveta dos motores só avisa do que falta quando falta o motor em uso
  const emUso = agentes.find((a) => a.id === estado.config.agente)
  if (emUso === undefined) return { dado, sub: 'Escolhe o motor', rotulo: 'escolhe o motor', tom: 'falta' }
  const situacao = situacaoDoAgente(emUso)
  if (situacao === 'verificando') return { dado, sub: `Conferindo o motor ${emUso.marca}`, rotulo: `conferindo o motor ${emUso.marca}` }
  if (situacao === 'sem-cli') return { dado, sub: `Falta instalar o ${programaDe(emUso)}`, rotulo: `falta instalar o ${programaDe(emUso)}`, tom: 'falta' }
  if (situacao === 'desconectado') return { dado, sub: `Falta entrar na conta do ${emUso.marca}`, rotulo: `falta entrar na conta do ${emUso.marca}`, tom: 'falta' }
  return { dado, sub: <>Motor {emUso.marca} <em>{situacao === 'chave' ? 'ligado por chave' : 'ligado'}</em></>, rotulo: `motor ${emUso.marca} ${situacao === 'chave' ? 'ligado por chave' : 'ligado'}` }
}

/**
 * "3 de 4 folhas": o 3 estampado grande, o "de 4" menor e o que ele conta ("folhas") do mesmo
 * tamanho do "de 4"; "17 ferramentas": o 17 grande.
 */
export function partesDoNumero(dado: string): { tem: string; de?: string; conta?: string } {
  const m = /^(\S+)(?: de (\d+))?(?: (.+))?$/.exec(dado)
  return m ? { tem: m[1] ?? dado, de: m[2], conta: m[3] } : { tem: dado }
}
/**
 * O dado no topo da gaveta aberta: "17 ferramentas", "3 de 4 folhas". No painel estreito o que ele
 * conta sai (o título ao lado já diz), pra o número nunca passar por cima do título.
 */
function DadoDoLugar({ dado }: { dado: string }) {
  const { tem, de, conta } = partesDoNumero(dado)
  return (
    <span className="mz-lugar__dado">
      {tem}
      {de !== undefined && ` de ${de}`}
      {conta !== undefined && <span className="mz-lugar__conta"> {conta}</span>}
    </span>
  )
}

function NumeroEstampado({ dado }: { dado: string }) {
  const { tem, de, conta } = partesDoNumero(dado)
  return (
    <b className="mz-gaveteiro__numero" aria-hidden>
      {tem}
      {(de !== undefined || conta !== undefined) && (
        <small>
          {de !== undefined && ` de ${de}`}
          {conta !== undefined && <span className="mz-gaveteiro__conta"> {conta}</span>}
        </small>
      )}
    </b>
  )
}

/**
 * O gaveteiro sob a bancada (DECISAO-OFICINA §12). `aoAbrir` recebe também onde a frente estava
 * (o topo na tela), pra o lugar subir de lá. `fechada`: a gaveta que acabou de ser empurrada de
 * volta (assenta com um tranco curto).
 */
export function Gaveteiro({
  estado,
  aoAbrir,
  refs,
  fechada,
}: {
  estado: Estado
  aoAbrir: (lugar: Lugar, origem?: number) => void
  refs?: { current: Partial<Record<Lugar, HTMLButtonElement | null>> }
  fechada?: Lugar | null
}) {
  const frentes = useRef<Partial<Record<Lugar, HTMLButtonElement | null>>>({})
  // a gaveta que voltou assenta: entra 4 px pra dentro e volta, com mola (só transform)
  useLayoutEffect(() => {
    if (!fechada || movimentoReduzido()) return
    frentes.current[fechada]?.animate?.([{ transform: 'translateY(4px)' }, { transform: 'translateY(0)' }], { duration: 320, easing: curva('mola') })
  }, [fechada])
  return (
    <nav className="mz-gaveteiro" aria-label="Gaveteiro da oficina">
      {(['ferramentas', 'planta', 'motores'] as const).map((lugar, i) => {
        const r = resumoDoLugar(lugar, estado)
        return (
          <button
            key={lugar}
            ref={(el) => {
              frentes.current[lugar] = el
              if (refs) refs.current[lugar] = el
            }}
            type="button"
            className="mz-gaveteiro__frente"
            data-lugar={lugar}
            data-gaveta={i + 1}
            aria-label={`${NOME_DO_LUGAR[lugar]}, ${r.dado}: ${r.rotulo}. Abrir a gaveta.`}
            onClick={(e) => aoAbrir(lugar, e.currentTarget.getBoundingClientRect().top)}
          >
            <span className="mz-gaveteiro__etiqueta">
              <Icone nome={ICONE_DO_LUGAR[lugar]} className="mz-icone" />
              <span className="mz-gaveteiro__nome">{NOME_DO_LUGAR[lugar]}</span>
            </span>
            <NumeroEstampado dado={r.dado} />
            <span className={cx('mz-gaveteiro__estado', r.tom && `mz-gaveteiro__estado--${r.tom}`)}>{r.sub}</span>
            <span className="mz-gaveteiro__puxador" aria-hidden />
          </button>
        )
      })}
    </nav>
  )
}

/**
 * Quanto a gaveta leva pra ser puxada, e pra ser empurrada de volta (o Painel espera isso pra
 * trocar): o token --mz-d-gaveta, o mesmo do gaveteiro.css.
 */
export const gavetaMs = () => tempo('gaveta', 300)

/**
 * Os quadros de puxar a gaveta: sobe `de` px, só transform. Gaveta de aço não é translúcida: ela
 * nasce inteira, nunca como fantasma.
 */
function quadrosDaGaveta(de: number): Keyframe[] {
  return [{ transform: `translateY(${de}px)` }, { transform: 'translateY(0)' }]
}

/**
 * O curso da gaveta: sobe de onde a frente estava, mas no máximo CURSO_MAX px. Do pé do painel até o
 * topo seriam uns 630 px em 300 ms, e isso lê como arremesso; o curso curto lê como gaveta puxada.
 */
const CURSO_MAX = 160

/**
 * A gaveta aberta: o título, o dado, Fechar (e Esc) e o corpo de cada lugar. `origem`: o topo da
 * frente puxada na tela (o lugar sobe de lá). `fechando`: está sendo empurrada de volta.
 */
export function LugarAberto({
  lugar,
  dado,
  aoVoltar,
  origem,
  fechando = false,
  children,
}: {
  lugar: Lugar
  dado?: string
  aoVoltar: () => void
  origem?: number
  fechando?: boolean
  children: ReactNode
}) {
  const secao = useRef<HTMLElement>(null)
  const voltar = useRef<HTMLButtonElement>(null)
  // a distância que a gaveta andou ao abrir (fechar é o mesmo caminho, de trás pra frente)
  const caminho = useRef<number | null>(null)
  useLayoutEffect(() => {
    voltar.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
    caminho.current = null
    const el = secao.current
    if (!el || origem === undefined || movimentoReduzido()) return
    // sobe do lado de onde a gaveta estava: só transform
    const de = Math.max(0, Math.min(origem - el.getBoundingClientRect().top, CURSO_MAX))
    if (de < 4) return
    caminho.current = de
    el.animate?.(quadrosDaGaveta(de), { duration: gavetaMs(), easing: curva('sai') })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lugar])
  // empurrar de volta: o espelho exato de puxar (os mesmos quadros e a mesma curva, ao contrário)
  const espelho = fechando && caminho.current !== null
  useLayoutEffect(() => {
    const el = secao.current
    if (!espelho || !el || caminho.current === null) return
    el.animate?.(quadrosDaGaveta(caminho.current), { duration: gavetaMs(), easing: curva('sai'), direction: 'reverse', fill: 'forwards' })
  }, [espelho])
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      aoVoltar()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [aoVoltar])
  const id = `mz-lugar-${lugar}`
  return (
    <section ref={secao} className={cx('mz-lugar', fechando && (espelho ? 'mz-lugar--empurrando' : 'mz-lugar--fechando'))} aria-labelledby={id} data-lugar={lugar}>
      <header className="mz-lugar__topo">
        <BotaoIcone icone="voltar" rotulo="Fechar a gaveta (Esc)" refBotao={voltar} onClick={aoVoltar} />
        <h2 className="mz-lugar__titulo" id={id}>
          {NOME_DO_LUGAR[lugar]}
        </h2>
        {dado && <DadoDoLugar dado={dado} />}
      </header>
      <div className="mz-lugar__corpo">{children}</div>
    </section>
  )
}
