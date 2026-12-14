// O painel da barra lateral (240 a 420 px). De cima pra baixo: o topo calado, o aparelho de LED,
// a leitura curta saindo da fenda, o quadro de OS e, no pé, um móvel só: a bancada com o Mazy
// atrás do tampo, a estação de abrir OS na frente dela e o gaveteiro embaixo.
// Uma protagonista por momento:
// - na bancada: o aparelho manda; a estação recolhe; o Mazy trabalha debruçado, menor;
// - livre: o aparelho descansa apagado; quem manda é a estação de abrir OS com o Mazy;
// - pronto: a chamada. Por 2,4 s o aparelho pisca e vira verde e o Mazy volta com a peça; depois o
//   pronto fica (o Mazy com a peça, a tecla Buscar no console) até a pessoa ir buscar, dispensar
//   ou abrir outra OS. Duas que saem juntas entram em fila; com uma gaveta aberta, a chamada espera.
// - pane e parado: o Mazy reage e a frente da bancada tem a tecla de ver o que houve.
// Uma gaveta aberta (ferramentas, planta da casa, motores) ocupa o painel inteiro, com Fechar e Esc.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { AgenteInfo, Estado, Execucao, Skill } from '../../src/shared/protocolo'
import {
  desfechoDoPainel,
  paneEmPortugues,
  estadoConjugado,
  fotoDosEstados,
  luzDo,
  momentoDoPainel,
  tituloDoPedido,
  palavraDaParada,
  passosContados,
  passosDa,
  pedidoDoVisor,
  programaDe,
  proximoNumero,
  situacaoDoAgente,
  terminaramAgora,
  textoDaOS,
  textoDaOSDe,
  type Luz,
  type Pose,
} from '../oficina'
import { semOsVistos, useGuardado, useLoja } from '../estado'
import { enviar } from '../ponte'
import { chamadaMs, curva, movimentoReduzido, tempo, useAgora, useLargura } from '../util'
import { Bancada, type Fala, type MomentoDaBancada } from './Bancada'
import { Planta } from './Planta'
import { Ferramentas } from './Ferramentas'
import { gavetaMs, Gaveteiro, LugarAberto, resumoDoLugar, type Lugar } from './Gaveteiro'
import { AbrirOS } from './AbrirOS'
import { Leitura } from './Leitura'
import { BotaoIcone, BotaoTexto, Letreiro, SoLeitor, Tecla, cx } from './Pecas'
import { Porta } from './Porta'
import { Abertura, useAberturaDoDia } from './Abertura'
import { Motores } from './Motores'
import { QuadroDoPainel } from './Quadro'
import { VisorDoPainel, VisorLivre } from './Visor'


/**
 * A OS chamada: quando uma OS que estava na bancada termina bem, ela é chamada por 2,4 s.
 * A chamada é derivada no próprio render em que a OS aparece pronta (nunca existe um quadro
 * intermediário "livre" entre a bancada e a chamada: o aparelho e o Mazy não piscam pra outro
 * estado). Devolve o id chamado e a cor da luz (laranja, depois verde aos 1,15 s).
 * - Fila: duas que terminam juntas são chamadas uma depois da outra, a mais antiga primeiro.
 * - `pausada` (uma gaveta aberta): a chamada espera a bancada voltar e então toca inteira.
 * - O que estava na bancada fica guardado: a que terminou com a vista fechada é chamada quando ela
 *   abre. `aoTerminar` recebe cada id chamado (o painel guarda como "pra buscar").
 */
function useChamada(execucoes: readonly Execucao[] | undefined, pausada: boolean, aoTerminar: (ids: string[]) => void): { id: string; luz: Luz } | null {
  const [rodavam, guardarRodavam] = useGuardado<string[]>('rodando', [])
  const avisar = useRef(aoTerminar)
  avisar.current = aoTerminar
  const [visto, setVisto] = useState<{ lista: readonly Execucao[] | undefined; foto: Map<string, Execucao['estado']> | null }>({ lista: undefined, foto: null })
  const [fila, setFila] = useState<string[]>([])
  const [novos, setNovos] = useState<string[]>([])
  // estado a partir das props: a lista nova é comparada com a foto da anterior ainda neste render
  if (execucoes && execucoes !== visto.lista) {
    const antes = visto.foto ?? new Map(rodavam.map((id) => [id, 'rodando' as const]))
    const terminaram = terminaramAgora(antes, execucoes).map((e) => e.id)
    setVisto({ lista: execucoes, foto: fotoDosEstados(execucoes) })
    if (terminaram.length > 0) {
      setFila((f) => [...f, ...terminaram.filter((id) => !f.includes(id))])
      setNovos(terminaram)
    }
  }
  useEffect(() => {
    if (!execucoes) return
    const agora = execucoes.filter((e) => e.estado === 'rodando').map((e) => e.id)
    if (agora.join(',') !== rodavam.join(',')) guardarRodavam(agora)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [execucoes])
  useEffect(() => {
    if (novos.length === 0) return
    avisar.current(novos)
    setNovos([])
  }, [novos])
  const id = pausada ? undefined : fila[0]
  const [luzDe, setLuzDe] = useState<{ id?: string; luz: Luz }>({ luz: 'laranja' })
  useEffect(() => {
    if (id === undefined) return
    const verde = window.setTimeout(() => setLuzDe({ id, luz: 'verde' }), movimentoReduzido() ? 0 : tempo('chamada-verde', 1150))
    const fim = window.setTimeout(() => setFila((f) => f.filter((x) => x !== id)), chamadaMs())
    return () => {
      window.clearTimeout(verde)
      window.clearTimeout(fim)
    }
  }, [id])
  return id === undefined ? null : { id, luz: luzDe.id === id ? luzDe.luz : 'laranja' }
}

/** As posições (offsetTop) dos filhos da planta. */
function posicoesDe(el: HTMLElement): Map<Element, number> {
  const posicoes = new Map<Element, number>()
  for (const filho of el.children) posicoes.set(filho, (filho as HTMLElement).offsetTop)
  return posicoes
}

/**
 * FLIP da planta: quando o momento troca (livre → bancada → pronto), o aparelho muda de altura e
 * tudo embaixo dele pularia. Cada peça parte de onde estava e assenta (360 ms, só transform). O
 * aparelho não some nem acende por opacidade: a caixa é física e fica. Com movimento reduzido,
 * troca seco.
 */
function usePlantaQueAssenta(chave: string) {
  const principal = useRef<HTMLElement>(null)
  const chaveAntes = useRef(chave)
  // as posições de antes são lidas no render que traz a chave nova, antes do React mexer no DOM
  const antes = chaveAntes.current !== chave && principal.current && !movimentoReduzido() ? posicoesDe(principal.current) : null
  useLayoutEffect(() => {
    const el = principal.current
    if (!el || chaveAntes.current === chave) return
    chaveAntes.current = chave
    if (!antes || antes.size === 0) return
    for (const [filho, topo] of posicoesDe(el)) {
      const de = antes.get(filho)
      // a leitura curta nasce saindo da fenda: desce de trás do aparelho
      if (de === undefined && filho.classList.contains('mz-leitura')) {
        filho.animate?.([{ transform: `translateY(${-(filho as HTMLElement).offsetHeight}px)` }, { transform: 'none' }], { duration: 420, easing: curva('sai') })
        continue
      }
      if (de === undefined || de === topo) continue
      for (const a of filho.getAnimations?.() ?? []) if (!(a instanceof CSSAnimation)) a.cancel()
      filho.animate?.([{ transform: `translateY(${de - topo}px)` }, { transform: 'none' }], { duration: tempo('media', 360), easing: curva('sai') })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
  return principal
}

/** A linha que o leitor de tela anuncia quando a bancada muda (uma só, nunca o relógio). */
function anuncio(estado: Estado | null, visor: Execucao | undefined, chamada: string | null, desfecho?: Execucao): string {
  if (!estado) return ''
  const chamado = chamada ? estado.execucoes.find((e) => e.id === chamada) : undefined
  if (chamado) return `OS ${textoDaOSDe(chamado, estado.execucoes)} tá pronta, pode buscar: ${estadoConjugado(chamado, estado.skills)}.`
  if (visor) return `OS ${textoDaOSDe(visor, estado.execucoes)} na bancada: ${estadoConjugado(visor, estado.skills)}.`
  if (desfecho) {
    const numero = textoDaOSDe(desfecho, estado.execucoes)
    // o pronto que ficou na bancada diz o mesmo da chamada (a região não repete o anúncio)
    if (desfecho.estado === 'ok') return `OS ${numero} tá pronta, pode buscar: ${estadoConjugado(desfecho, estado.skills)}.`
    if (desfecho.estado === 'erro') return `OS ${numero} deu pane: ${tituloDoPedido(desfecho, estado.skills)}.`
    if (desfecho.parada === 'usuario') return `OS ${numero} parada por você.`
    if (desfecho.parada === 'encerrado') return `OS ${numero} parou quando o editor fechou.`
    return `OS ${numero} parada.`
  }
  return ''
}

export function Painel() {
  const { estado, focoPedido, tempos, vistos } = useLoja()
  // o relógio de segundo em segundo só com OS na bancada; parado, a cada 30 s (o "há 3 min" do
  // chaveiro e a meia hora do desfecho não precisam de mais). Evento que chega redesenha com a hora certa.
  const algumRodando = estado?.execucoes.some((e) => e.estado === 'rodando') ?? false
  const agora = Math.max(useAgora(algumRodando ? 1000 : 30_000), Date.now())
  const largura = useLargura()
  const [lugar, setLugar] = useGuardado<Lugar | null>('lugar', null)
  const [fechando, setFechando] = useState(false)
  const [fechada, setFechada] = useState<Lugar | null>(null)
  const origem = useRef<number | undefined>(undefined)
  const [skillNome, setSkillNome] = useGuardado<string | null>('skill', null)
  const [focoLocal, setFocoLocal] = useState(0)
  const [campoFocado, setCampoFocado] = useState(false)
  const [dispensado, setDispensado] = useGuardado<string | null>('dispensado', null)
  // os prontos chamados que ninguém foi buscar ainda (o "visto" mora aqui, por id)
  const [aRetirar, setARetirar] = useGuardado<string[]>('aRetirar', [])
  const gavetas = useRef<Partial<Record<Lugar, HTMLButtonElement | null>>>({})
  const voltarPara = useRef<Lugar | null>(null)
  const timerFecha = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timerFecha.current), [])

  const chamada = useChamada(estado?.execucoes, lugar !== null, (ids) =>
    setARetirar([...semOsVistos([...aRetirar.filter((x) => !ids.includes(x) && estado?.execucoes.some((e) => e.id === x)), ...ids], vistos)]),
  )
  // a pessoa viu a OS no console (o host avisa): ela sai do "pronta, pode buscar"
  const paraBuscar = semOsVistos(aRetirar, vistos)
  useEffect(() => {
    if (paraBuscar !== aRetirar) setARetirar([...paraBuscar])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vistos])
  const [abrindo, fimDaAbertura] = useAberturaDoDia(estado?.workspace.instalado ?? false)
  const momento = momentoDoPainel(estado, chamada?.id ?? null)

  // o host pediu foco no serviço: fecha a gaveta aberta e vai pro poço de abrir OS
  useEffect(() => {
    if (!focoPedido) return
    setLugar(null)
    setFechando(false)
    setFocoLocal((n) => n + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focoPedido])

  // fechou uma gaveta: o foco volta pra frente dela, e ela assenta
  useEffect(() => {
    if (lugar !== null || voltarPara.current === null) return
    const de = voltarPara.current
    voltarPara.current = null
    gavetas.current[de]?.focus()
    setFechada(de)
  }, [lugar])

  const abrirLugar = useCallback(
    (l: Lugar, topo?: number) => {
      origem.current = topo
      setFechada(null)
      setFechando(false)
      setLugar(l)
    },
    [setLugar],
  )
  const fecharLugar = useCallback(() => {
    if (fechando) return
    voltarPara.current = lugar
    if (movimentoReduzido()) {
      setLugar(null)
      return
    }
    setFechando(true)
    window.clearTimeout(timerFecha.current)
    timerFecha.current = window.setTimeout(() => {
      setFechando(false)
      setLugar(null)
    }, gavetaMs()) // empurrar de volta leva o mesmo tempo de puxar (Gaveteiro.tsx)
  }, [lugar, setLugar, fechando])
  const escolherFerramenta = useCallback(
    (s: Skill) => {
      setSkillNome(s.nome)
      setLugar(null)
      setFocoLocal((n) => n + 1)
    },
    [setSkillNome, setLugar],
  )

  const instalado = estado !== null && estado.workspace.raiz !== null && estado.workspace.instalado
  const execucoes = estado?.execucoes ?? []
  const chamado = chamada ? execucoes.find((e) => e.id === chamada.id) : undefined
  const visor = momento === 'chamada' ? chamado : pedidoDoVisor(execucoes)
  const desfecho = momento === 'livre' ? desfechoDoPainel(execucoes, agora, dispensado, paraBuscar) : undefined
  // viu (abriu no console), dispensou ou mandou outra: sai da bancada
  const retirou = (id: string) => {
    if (aRetirar.includes(id)) setARetirar(aRetirar.filter((x) => x !== id))
  }
  // a leitura curta cresce até três linhas com os primeiros passos: cada linha nova assenta o resto
  const linhasDaLeitura = visor !== undefined ? Math.min(passosDa(visor).length, 3) : 0
  // a abertura do dia também troca a altura do aparelho (o teste de LED some): a planta assenta
  const principal = usePlantaQueAssenta(`${momento}|${lugar ?? ''}|${desfecho?.id ?? ''}|${linhasDaLeitura}|${abrindo ? 'abrindo' : ''}`)
  const luz: Luz = momento === 'chamada' ? (chamada?.luz ?? 'verde') : momento === 'rodando' ? 'laranja' : desfecho ? luzDo(desfecho.estado) : 'apagado'

  return (
    <main
      ref={principal}
      className={cx('mz-painel', `mz-painel--${momento === 'chamada' ? 'pronto' : desfecho ? `desfecho` : momento}`, momento === 'chamada' && 'mz-chamada')}
      data-momento={momento}
      data-largura={largura <= 280 ? 'estreito' : largura >= 380 ? 'largo' : undefined}
    >
      <header className="mz-topo">
        <Letreiro luz={luz} />
        {estado && (
          <span className="mz-topo__acoes">
            <BotaoIcone icone="reler" rotulo="Reler a planta da casa e conferir os motores" onClick={() => enviar({ tipo: 'recarregar' })} />
            {instalado && (
              <BotaoIcone
                icone="console"
                rotulo="Abrir o console do Mazy"
                onClick={() => {
                  const id = visor?.id ?? desfecho?.id
                  if (id) retirou(id)
                  enviar({ tipo: 'abrirConsole', id })
                }}
              />
            )}
          </span>
        )}
      </header>
      <SoLeitor role="status">{anuncio(estado, visor, momento === 'chamada' ? (chamada?.id ?? null) : null, desfecho)}</SoLeitor>

      {!instalado || estado === null ? (
        <Porta
          modo={momento === 'carregando' ? 'carregando' : momento === 'sem-pasta' ? 'sem-pasta' : 'fechada'}
          estado={estado}
          aoAbrirPasta={() => enviar({ tipo: 'abrirPastaDoNegocio' })}
          aoInstalar={() => enviar({ tipo: 'instalar' })}
        />
      ) : lugar !== null ? (
        <LugarAberto lugar={lugar} dado={resumoDoLugar(lugar, estado).dado} aoVoltar={fecharLugar} origem={origem.current} fechando={fechando}>
          {lugar === 'ferramentas' ? <Ferramentas estado={estado} aoEscolher={escolherFerramenta} /> : lugar === 'planta' ? <Planta estado={estado} /> : <Motores estado={estado} />}
        </LugarAberto>
      ) : (
        <Oficina
          estado={estado}
          momento={momento}
          visor={visor}
          chamadaId={momento === 'chamada' ? chamada?.id : undefined}
          verde={chamada?.luz === 'verde'}
          agora={agora}
          tempos={visor ? tempos[visor.id] : undefined}
          abrindo={abrindo}
          campoFocado={campoFocado}
          aoFocar={setCampoFocado}
          skill={estado.skills.find((s) => s.nome === skillNome)}
          aoTirarSkill={() => setSkillNome(null)}
          pedirFoco={focoLocal}
          estreito={largura <= 280}
          gavetas={gavetas}
          fechada={fechada}
          aoAbrirLugar={abrirLugar}
          desfecho={desfecho}
          aoDispensar={(id) => {
            retirou(id)
            setDispensado(id)
          }}
          aoRetirar={retirou}
          aoMandar={() => {
            if (aRetirar.length > 0) setARetirar([])
          }}
        />
      )}
      {/* a abertura do dia (dono: porta): a porta sobe por cima do vão da oficina aberta */}
      <Abertura ativa={abrindo} aoTerminar={fimDaAbertura} />
    </main>
  )
}

/** A frase curta do que falta no motor em uso, pra fala do Mazy (sem conta, sem programa, conferindo). */
function falaDoMotor(agente: AgenteInfo | undefined): Fala | undefined {
  if (!agente) return { titulo: 'Falta escolher o motor.', sub: 'Na gaveta Motores, escolhe quem faz o serviço.' }
  const s = situacaoDoAgente(agente)
  if (s === 'sem-cli') return { titulo: `Falta instalar o ${programaDe(agente)}.`, sub: `É o programa que põe o motor ${agente.marca} pra trabalhar neste computador.` }
  if (s === 'desconectado') return { titulo: 'Falta entrar na conta.', sub: `O motor ${agente.marca} tá instalado. Entrando com a sua conta, o motor liga.` }
  if (s === 'verificando') return { titulo: 'Conferindo o motor.', sub: `O ${agente.marca} tá dando partida. A tecla solta em seguida.` }
  return undefined
}

/** A pane em português, numa frase curta (o texto inteiro, do jeito que veio, fica no console). */
function panesCurta(e: Execucao, estado: Estado): string {
  return paneEmPortugues(e, estado.agentes.find((a) => a.id === e.agente)?.marca ?? e.agente, estado.skills)
}

/**
 * A tecla da cena entrou (ou saiu) da frente da bancada: a estação de abrir OS e o gaveteiro, que
 * estão embaixo dela, descem (ou sobem) assentando, em vez de pular. Só transform.
 */
function useAssentaAbaixo(chave: boolean) {
  const antes = useRef(chave)
  const alvos = () => [...document.querySelectorAll<HTMLElement>('.mz-painel .mz-bancada__base > .mz-abrir, .mz-painel > .mz-gaveteiro')]
  const posicoes = antes.current !== chave && !movimentoReduzido() ? new Map(alvos().map((el) => [el, el.getBoundingClientRect().top])) : null
  useLayoutEffect(() => {
    if (antes.current === chave) return
    antes.current = chave
    if (!posicoes) return
    for (const [el, topo] of posicoes) {
      const d = topo - el.getBoundingClientRect().top
      if (Math.abs(d) < 1) continue
      el.animate?.([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: tempo('media', 360), easing: curva('sai') })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
}

type Cena = { momento: MomentoDaBancada; pose: Pose; chave: string; fala?: Fala; tom?: 'pronto' | 'pane' | 'parado'; da?: Execucao }

/**
 * A leitura curta que sai: quando a OS deixa o aparelho, a leitura não some num quadro só. Ela fica
 * mais --mz-d-leitura-sai fora do fluxo (a planta já assenta por baixo) e volta pra dentro da fenda,
 * o espelho de quando nasceu. Devolve o que estava na leitura enquanto ela sai; com movimento
 * reduzido, nada (troca seco).
 */
function useLeituraQueSai<T>(atual: T | undefined, id: string | undefined): T | null {
  const ultima = useRef<T | undefined>(atual)
  const [idAntes, setIdAntes] = useState(id)
  const [saindo, setSaindo] = useState<T | null>(null)
  if (id !== idAntes) {
    setIdAntes(id)
    setSaindo(id === undefined && ultima.current !== undefined && !movimentoReduzido() ? ultima.current : null)
  }
  useLayoutEffect(() => {
    if (atual !== undefined) ultima.current = atual
  })
  useEffect(() => {
    if (saindo === null) return
    const t = window.setTimeout(() => setSaindo(null), tempo('leitura-sai', 240))
    return () => window.clearTimeout(t)
  }, [saindo])
  return saindo
}

/** A bancada aberta: o aparelho, a leitura curta, o quadro de OS, o Mazy, a estação de abrir OS e o gaveteiro. */
function Oficina({
  estado,
  momento,
  visor,
  chamadaId,
  verde,
  agora,
  tempos,
  abrindo,
  campoFocado,
  aoFocar,
  skill,
  aoTirarSkill,
  pedirFoco,
  estreito,
  gavetas,
  fechada,
  aoAbrirLugar,
  desfecho,
  aoDispensar,
  aoRetirar,
  aoMandar,
}: {
  estado: Estado
  momento: ReturnType<typeof momentoDoPainel>
  visor: Execucao | undefined
  chamadaId: string | undefined
  /** Na chamada, a luz já virou verde (a tecla Buscar nasce junto com ela). */
  verde: boolean
  agora: number
  tempos: Array<number | undefined> | undefined
  abrindo: boolean
  campoFocado: boolean
  aoFocar: (f: boolean) => void
  skill: Skill | undefined
  aoTirarSkill: () => void
  pedirFoco: number
  estreito: boolean
  gavetas: { current: Partial<Record<Lugar, HTMLButtonElement | null>> }
  fechada: Lugar | null
  aoAbrirLugar: (l: Lugar, origem?: number) => void
  desfecho: Execucao | undefined
  aoDispensar: (id: string) => void
  /** A pessoa abriu essa OS no console: o pronto dela sai da bancada. */
  aoRetirar: (id: string) => void
  aoMandar: () => void
}) {
  const rodando = estado.execucoes.filter((e) => e.estado === 'rodando')
  const naChamada = momento === 'chamada' && visor !== undefined
  const comVisor = (momento === 'rodando' || naChamada) && visor !== undefined
  const abrirNoConsole = (id: string) => {
    aoRetirar(id)
    enviar({ tipo: 'abrirConsole', id })
  }
  const vazio = estado.execucoes.length === 0
  const agente = estado.agentes.find((a) => a.id === estado.config.agente)
  const conferindo = agente !== undefined && situacaoDoAgente(agente) === 'verificando'
  // fora do aparelho, as outras OS na bancada (o aparelho mostra a mais antiga)
  const outros = comVisor ? rodando.filter((e) => e.id !== visor?.id).length : 0
  const numeroDe = (e: Execucao) => textoDaOSDe(e, estado.execucoes)
  // a leitura só aparece quando a máquina leu o primeiro passo
  const naLeitura = comVisor && visor && passosDa(visor).length > 0 ? { e: visor, tempos } : undefined
  const leituraSaindo = useLeituraQueSai(naLeitura, naLeitura?.e.id)

  // a cena da bancada: tamanho do Mazy, pose, fala e (no pronto, na pane, no parado) a tecla
  const pronto = naChamada ? visor : desfecho?.estado === 'ok' ? desfecho : undefined
  const cena: Cena = pronto
    ? {
        momento: 'chamando',
        pose: 'pronto',
        chave: `pronto-${pronto.id}`,
        fala: { titulo: <>OS <em>{numeroDe(pronto)}</em> tá pronta.</>, sub: 'Pode buscar no console.' },
        tom: 'pronto',
        da: pronto,
      }
    : comVisor && visor
      ? {
          momento: 'recuado',
          pose: 'bancada',
          chave: 'bancada',
          fala:
            outros > 0
              ? { titulo: `${outros + 1} OS na bancada.`, sub: `Pode trazer mais: abre como OS ${textoDaOS(proximoNumero(estado.execucoes))}.` }
              : { titulo: 'Pode trazer o próximo.', sub: `Abre como OS ${textoDaOS(proximoNumero(estado.execucoes))}; as duas andam ao mesmo tempo.` },
        }
      : desfecho?.estado === 'erro'
        ? {
            momento: 'ops',
            pose: 'pane',
            chave: `pane-${desfecho.id}`,
            fala: { titulo: <>A OS {numeroDe(desfecho)} deu pane.</>, sub: panesCurta(desfecho, estado) },
            tom: 'pane',
            da: desfecho,
          }
        : desfecho
          ? {
              momento: 'atendendo',
              pose: 'mestre',
              chave: `parado-${desfecho.id}`,
              fala: {
                titulo: <>A OS {numeroDe(desfecho)} parou.</>,
                sub: `${palavraDaParada(desfecho)}${passosContados(desfecho).length > 0 ? `, no passo ${passosContados(desfecho).length}` : ''}.`,
              },
              tom: 'parado',
              da: desfecho,
            }
          : {
              momento: 'atendendo',
              pose: 'mestre',
              chave: 'livre',
              fala:
                falaDoMotor(agente) ??
                (vazio
                  ? { titulo: 'Primeira OS da casa.', sub: 'Nada é publicado sozinho: o Mazy entrega o serviço pra você revisar.' }
                  : { titulo: 'Bancada livre.', sub: 'Fala do seu jeito. O Mazy abre a OS.' }),
            }

  // a tecla da cena fica na frente da bancada, logo abaixo do tampo (nunca um link sublinhado);
  // com o poço em foco ela cede a cor de ação pra tecla Abrir OS
  const daCena = cena.da
  const comAcao = daCena !== undefined && cena.tom !== undefined && (!naChamada || verde)
  useAssentaAbaixo(comAcao)
  const acao: ReactNode =
    daCena && cena.tom && comAcao ? (
      <div className="mz-painel__chamada" data-tom={cena.tom}>
        <Tecla
          rotulo={cena.tom === 'pronto' ? 'Buscar no console' : cena.tom === 'pane' ? 'Ver a pane' : 'Ver no console'}
          icone="console"
          cor={cena.tom === 'pronto' && !campoFocado ? 'acao' : undefined}
          tamanho={cena.tom === 'pronto' ? 'g' : undefined}
          aria-label={`${cena.tom === 'pronto' ? 'Buscar a OS' : cena.tom === 'pane' ? 'Ver a pane da OS' : 'Ver a OS'} ${numeroDe(daCena)} no console`}
          onClick={() => {
            abrirNoConsole(daCena.id)
            if (cena.tom !== 'pronto') aoDispensar(daCena.id)
          }}
        />
        <BotaoTexto className="mz-painel__dispensar" aria-label={`Dispensar o aviso da OS ${numeroDe(daCena)}`} onClick={() => aoDispensar(daCena.id)}>
          Dispensar
        </BotaoTexto>
      </div>
    ) : null

  return (
    <>
      {comVisor && visor ? (
        <>
          <VisorDoPainel execucao={visor} estado={estado} agora={agora} chamada={naChamada} outros={outros} />
          {naLeitura && <Leitura execucao={naLeitura.e} estado={estado} tempos={naLeitura.tempos} mini />}
        </>
      ) : desfecho ? (
        <VisorDoPainel execucao={desfecho} estado={estado} agora={agora} comFenda={false} />
      ) : (
        <VisorLivre estado={estado} testando={abrindo || conferindo} aviso={conferindo ? 'Conferindo o motor ' + (agente?.marca ?? '') + '…' : undefined} />
      )}
      {!naLeitura && leituraSaindo && (
        <div className="mz-painel__leitura-sai" aria-hidden inert>
          <Leitura execucao={leituraSaindo.e} estado={estado} tempos={leituraSaindo.tempos} mini />
        </div>
      )}
      <QuadroDoPainel estado={estado} agora={agora} atual={comVisor ? visor?.id : desfecho?.id} chamada={chamadaId} aoAbrir={(id) => abrirNoConsole(id)} />
      <Bancada
        momento={cena.momento}
        pose={cena.pose}
        fala={cena.fala}
        chaveDaFala={cena.chave}
        naChamada={naChamada}
        bancada
        className={cx(vazio && 'mz-bancada--estreia', cena.tom && `mz-bancada--${cena.tom}`)}
        pulso={comVisor && visor && !naChamada ? passosDa(visor).length : undefined}
      >
        {acao}
        <AbrirOS
          estado={estado}
          numero={proximoNumero(estado.execucoes)}
          rodando={rodando.length > 0}
          recolher={cena.tom !== undefined}
          skill={skill}
          aoTirarSkill={aoTirarSkill}
          pedirFoco={pedirFoco}
          aoFocar={aoFocar}
          estreito={estreito}
          aoMandar={aoMandar}
        />
      </Bancada>
      <Gaveteiro estado={estado} aoAbrir={aoAbrirLugar} refs={gavetas} fechada={fechada} />
    </>
  )
}
