// O console do Mazy (aba, 600 a 1400 px): uma OS por vez, na altura da janela. A página não rola.
// Em cima, o quadro de OS e o aparelho. No pé, a bancada: um tampo de aço de lado a lado que carrega
// o Mazy, a prateleira de peças prontas e o ajuste (plaqueta e poço). No meio, rolando por dentro:
// - na bancada: as folhas da planta em miniatura (cada uma com a lâmpada) e a leitura da máquina,
//   presa embaixo do aparelho, na altura inteira do meio;
// - pronto: a resposta é a protagonista (coluna de 60 a 72 caracteres); a plaqueta no lado;
// - deu pane: a explicação em português grande, as saídas em tecla, o texto cru do CLI numa placa
//   clara; a plaqueta no lado;
// - parado: quem parou e onde, as saídas, a plaqueta; a leitura cortada no mesmo lugar de antes;
// - vazio: o aparelho em repouso, a plaqueta de abrir OS e as ferramentas à mão; no pé, o Mazy
//   de presença (sem prateleira: não há OS nem peça) e, só na estreia, a placa dos três passos.
// Nos estados quietos (vazio, pane, parado, pronto sem peça) a prateleira vira uma linha e o Mazy
// sai do canto e ocupa o chão que sobra, grande, atrás do tampo (PeDaBancada `presente`).
// As passagens: na bancada → pronto, a leitura desce e sai, a resposta entra, a peça já está na
// prateleira (a prateleira é o mesmo nó nos dois estados: nada se teletransporta); parar, o corte
// atravessa a chapa e o resto assenta.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AgenteId, Estado, Execucao } from '../../src/shared/protocolo'
import {
  entenderFalha,
  entreguesDa,
  erroDa,
  lidoDaPlanta,
  luzDo,
  nomeDoModelo,
  palavraDaParada,
  passosContados,
  poseDoMazy,
  proximoNumero,
  relogio,
  situacaoDoAgente,
  textoDaOS,
  textoDaOSDe,
  type Lido,
  type Pose,
} from '../oficina'
import { Emblema } from '../emblemas'
import { useGuardado, useLoja } from '../estado'
import { Resposta } from '../markdown'
import { enviar, lerGuardado, pediuDaquiHa } from '../ponte'
import { chamadaMs, curva, movimentoReduzido, useAgora } from '../util'
import { Bancada, type MomentoDaBancada } from './Bancada'
import { AbrirOS, AbrirOSPequena } from './AbrirOS'
import { Plaqueta } from './Plaqueta'
import { Ajuste } from './Ajuste'
import { Leitura } from './Leitura'
import { BotaoCopiar, BotaoTexto, Letreiro, SoLeitor, Tecla, copiar, cx } from './Pecas'
import { Prateleira } from './Prateleira'
import { QuadroDoConsole } from './Quadro'
import { VisorFaixa, VisorGrande, VisorLivre } from './Visor'

/** Um pedido que chega até 15 s depois de esta janela mandar um é o que ela mandou. */
const PEDIU_DAQUI_MS = 15_000
/** Quanto dura a passagem de um estado pro outro (a leitura saindo, o corte, a resposta entrando). */
const PASSAGEM_MS = 1300

const MODO: Record<Execucao['estado'], string> = { rodando: 'rodando', ok: 'pronto', erro: 'voltou', cancelado: 'cancelado' }

/** A linha que o leitor de tela anuncia quando a OS aberta muda de estado (fica fora da OS: a região não remonta). */
function anuncioDo(e: Execucao | undefined, estado: Estado): string {
  if (!e) return ''
  const numero = textoDaOSDe(e, estado.execucoes)
  if (e.estado === 'rodando') return `OS ${numero}, na bancada.`
  if (e.estado === 'ok') return `OS ${numero}, pronto, pode buscar.`
  if (e.estado === 'erro') return `OS ${numero}, deu pane.`
  return e.parada === 'usuario' ? `OS ${numero}, parada por você.` : e.parada === 'encerrado' ? `OS ${numero}, parou quando o editor fechou.` : `OS ${numero}, parada.`
}

export function Console() {
  const { estado, novaExecucao, tempos } = useLoja()
  const [id, setId] = useState<string | null>(() => window.mazyos?.execucaoId ?? lerGuardado<string | null>('execucao', null))
  const [, guardarId] = useGuardado<string | null>('execucao', null)
  const [novo, setNovo] = useState(false)
  const escolher = (outro: string) => {
    setId(outro)
    guardarId(outro)
    setNovo(false)
    // o host fica sabendo em que OS o console está (a aba acompanha e ele não recarrega à toa)
    enviar({ tipo: 'abrirConsole', id: outro })
  }
  // execução nova anunciada pelo host: o console pula pra ela se a pessoa quer isso (abrir o console
  // ao rodar), se a OS saiu daqui mesmo (abrir OS, tentar de novo, ajuste) ou se o console está
  // vazio. Senão, quem está lendo outra OS não é arrancado dela.
  useEffect(() => {
    if (!novaExecucao) return
    const vazio = novo || id === null || !estado?.execucoes.some((e) => e.id === id)
    if (estado?.config.abrirConsoleAoRodar || vazio || pediuDaquiHa() < PEDIU_DAQUI_MS) escolher(novaExecucao.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [novaExecucao?.vez])

  const execucao = estado ? (estado.execucoes.find((e) => e.id === id) ?? estado.execucoes[0]) : undefined
  const rodando = execucao?.estado === 'rodando'
  // o relógio anda de segundo em segundo; um evento que chega no meio redesenha com a hora de agora
  const agora = Math.max(useAgora(1000, rodando), Date.now())
  // a primeira OS que o console mostra não puxa o foco; as seguintes (tentar de novo, abrir OS), sim
  const primeiro = useRef(true)
  useEffect(() => {
    if (execucao) primeiro.current = false
  }, [execucao])

  // a OS aberta trocou (abriu uma nova aqui, escolheu outra no quadro): a plaqueta dela é a
  // primeira do quadro e não pode ficar cortada fora da rolagem
  const abertaId = novo ? null : (execucao?.id ?? null)
  useLayoutEffect(() => {
    if (abertaId === null) return
    const rolo = document.querySelector<HTMLElement>('.mz-console__topo .mz-quadro__rolo')
    if (rolo && rolo.scrollLeft !== 0) rolo.scrollTo({ left: 0, behavior: movimentoReduzido() ? 'auto' : 'smooth' })
  }, [abertaId])

  // a OS chamada: a OS aberta acabou de sair bem, aqui na frente da pessoa
  const [chamada, setChamada] = useState<string | null>(null)
  const antes = useRef(new Map<string, Execucao['estado']>())
  useEffect(() => {
    if (!estado) return
    const foto = antes.current
    if (execucao && foto.get(execucao.id) === 'rodando' && execucao.estado === 'ok') setChamada(execucao.id)
    antes.current = new Map(estado.execucoes.map((e) => [e.id, e.estado]))
  }, [estado, execucao])
  useEffect(() => {
    if (chamada === null) return
    const t = window.setTimeout(() => setChamada(null), chamadaMs())
    return () => window.clearTimeout(t)
  }, [chamada])

  if (!estado) {
    return (
      <main className="mz-console mz-console--abrindo" aria-busy="true">
        <header className="mz-console__topo">
          <Letreiro luz="apagado" />
        </header>
        <p className="mz-so-leitor" role="status">
          Abrindo o console…
        </p>
      </main>
    )
  }

  const casa = estado.workspace.nome
  const modo = novo || !execucao ? 'vazio' : MODO[execucao.estado]
  const naChamada = !novo && execucao !== undefined && chamada === execucao.id
  const comBancada = estado.workspace.instalado && !!estado.workspace.raiz
  return (
    <main className={cx('mz-console', `mz-console--${modo}`, naChamada && 'mz-console--chamada', comBancada && 'mz-console--com-bancada')}>
      <header className="mz-console__topo">
        <Letreiro luz={novo ? 'apagado' : luzDo(execucao?.estado)} casa={casa} />
        <QuadroDoConsole
          estado={estado}
          atual={novo ? undefined : execucao}
          agora={agora}
          plaquetaDaOS={execucao && !novo ? <AbrirOSPequena execucao={execucao} estado={estado} /> : null}
          aoEscolher={escolher}
        />
        {estado.workspace.instalado && modo !== 'vazio' && <Tecla rotulo="Abrir OS" icone="mais" onClick={() => setNovo(true)} />}
      </header>
      <SoLeitor role="status">{modo === 'vazio' ? '' : anuncioDo(execucao, estado)}</SoLeitor>
      {modo === 'vazio' || !execucao ? (
        <Vazio estado={estado} aberto={execucao && novo ? execucao : undefined} aoVoltar={() => setNovo(false)} />
      ) : (
        <Pedido
          key={execucao.id}
          estado={estado}
          execucao={execucao}
          agora={agora}
          tempos={tempos[execucao.id]}
          naChamada={naChamada}
          aoNovo={() => setNovo(true)}
          focarAoAbrir={!primeiro.current}
        />
      )}
    </main>
  )
}

/* ───────────────────────── tentar de novo ───────────────────────── */

type Alvo = { agente: AgenteId; modelo?: string | null }

/** Quanto tempo as teclas de mandar de novo ficam travadas esperando a OS nova chegar. */
export const TRAVA_MS = 4000

type Marca = { em: number; vez: number | undefined }

/**
 * A tecla que mandou o serviço de novo solta quando a OS nova chega (o host anuncia outra vez em
 * `novaExecucao`) ou, se ela não chegar, depois de TRAVA_MS. Antes disso, outro clique não abre
 * uma segunda OS com o mesmo serviço.
 */
export function travaSolta(marca: Marca | null, agora: number, vez: number | undefined): boolean {
  return marca === null || vez !== marca.vez || agora - marca.em >= TRAVA_MS
}

/** A trava das teclas de mandar de novo (pane e parado): `[travada, mandar(agir)]`. */
function useTravaDoEnvio(): [boolean, (agir: () => void) => void] {
  const { novaExecucao } = useLoja()
  const vez = novaExecucao?.vez
  const [marca, setMarca] = useState<Marca | null>(null)
  // o clique duplo chega antes de o React redesenhar: a trava vale na hora, por referência
  const viva = useRef<Marca | null>(null)
  useEffect(() => {
    if (marca === null) return
    const t = window.setTimeout(() => {
      viva.current = null
      setMarca(null)
    }, TRAVA_MS)
    return () => window.clearTimeout(t)
  }, [marca])
  const travada = !travaSolta(marca, Date.now(), vez)
  const mandar = (agir: () => void): void => {
    if (!travaSolta(viva.current, Date.now(), vez)) return
    const nova = { em: Date.now(), vez }
    viva.current = nova
    setMarca(nova)
    agir()
  }
  return [travada, mandar]
}

/**
 * Manda o mesmo serviço de novo, com o motor (e o modelo) escolhidos. `agente` e `modelo` vão no
 * próprio `rodar` e valem só pra essa OS: o motor de sempre não muda, e nada espera temporizador.
 * Sem modelo escolhido, vai o modelo da OS que deu pane (tentar de novo com o mesmo).
 */
function mandarDeNovo(e: Execucao, alvo: Alvo): void {
  const modelo = alvo.modelo !== undefined ? alvo.modelo : alvo.agente === e.agente ? (e.modelo ?? null) : undefined
  enviar({ tipo: 'rodar', ...(e.skill ? { skill: e.skill } : {}), pedido: e.pedido, agente: alvo.agente, ...(modelo !== undefined ? { modelo } : {}) })
}

/** Outro motor que já pode trabalhar agora (conectado ou por chave), pra passar o serviço. */
function outroAgente(estado: Estado, e: Execucao) {
  return estado.agentes.find((a) => a.id !== e.agente && (situacaoDoAgente(a) === 'conectado' || situacaoDoAgente(a) === 'chave'))
}

/* ───────────────────────── a bancada do pé ───────────────────────── */

/**
 * O pé do console: o Mazy em pé atrás do tampo, e o que fica sobre a bancada (a prateleira, o
 * ajuste). O tampo de aço é desenhado pelo console de lado a lado (.mz-console--com-bancada::after).
 * O Mazy mora no seu próprio invólucro: o FLIP da Bancada não alcança a prateleira.
 */
function PeDaBancada({
  momento,
  pose,
  naChamada = false,
  presente = false,
  children,
  className,
}: {
  momento: MomentoDaBancada
  pose: Pose
  naChamada?: boolean
  /**
   * O Mazy de presença: nos estados quietos (vazio, pane, parado, pronto sem peça) sobra chão, e ele
   * sai do canto e ocupa esse chão, em pé atrás do tampo, com a pose do estado em tamanho grande.
   * O CSS decide a coluna e o tamanho pela largura e pela altura (e volta pro canto quando não cabe).
   */
  presente?: boolean
  children?: React.ReactNode
  className?: string
}) {
  return (
    <section className={cx('mz-console__bancada', presente && 'mz-console__bancada--presenca', className)} aria-label="A bancada">
      <div className={cx('mz-console__mazy', presente && 'mz-console__mazy--presente')}>
        <Bancada momento={momento} pose={pose} rotulo="O Mazy" naChamada={naChamada} />
      </div>
      {children}
    </section>
  )
}

/* ───────────────────────── uma OS ───────────────────────── */

type PropsPedido = {
  estado: Estado
  execucao: Execucao
  agora: number
  tempos: Array<number | undefined> | undefined
  naChamada: boolean
  aoNovo: () => void
  /** A OS abriu por uma ação da pessoa (tentar de novo, abrir OS): o foco vai pra ela. */
  focarAoAbrir: boolean
}

/**
 * Onde o foco cai quando o que tinha foco sumiu na troca de estado (ele não fica no body): na
 * bancada, a tecla Parar do aparelho; pronto, a resposta; pane e parado, o título que diz o que houve.
 */
function focoDoEstado(e: Execucao): HTMLElement | null {
  const seletor =
    e.estado === 'rodando' ? '.mz-visor--grande .mz-tecla' : e.estado === 'ok' ? '.mz-console__meio' : e.estado === 'erro' ? '.mz-pane__titulo' : '.mz-parou__titulo'
  return document.querySelector<HTMLElement>(seletor)
}

/** O último elemento que teve foco na página (pra saber se o foco sumiu com ele ou nunca esteve em nada). */
let ultimoFoco: Element | null = null
if (typeof document !== 'undefined') document.addEventListener('focusin', (ev) => (ultimoFoco = ev.target as Element | null))

/** O foco caiu no body porque o elemento que tinha foco saiu da página (e não porque a pessoa nunca focou nada). */
function focoPerdido(): boolean {
  const noBody = document.activeElement === null || document.activeElement === document.body
  return noBody && ultimoFoco !== null && !ultimoFoco.isConnected
}

type Passagem = 'pronto' | 'pane' | 'parou' | null

/** A OS acabou de sair da bancada aqui na frente: qual passagem, por ~1,3 s (antes de pintar). */
function usePassagem(estadoDaOS: Execucao['estado']): Passagem {
  const [passagem, setPassagem] = useState<Passagem>(null)
  const anterior = useRef(estadoDaOS)
  useLayoutEffect(() => {
    const antes = anterior.current
    anterior.current = estadoDaOS
    if (antes !== 'rodando' || estadoDaOS === 'rodando') return
    setPassagem(estadoDaOS === 'ok' ? 'pronto' : estadoDaOS === 'erro' ? 'pane' : 'parou')
    const t = window.setTimeout(() => setPassagem(null), PASSAGEM_MS)
    return () => window.clearTimeout(t)
  }, [estadoDaOS])
  return passagem
}

/**
 * A planta assenta (FLIP) quando a OS troca de estado: o aparelho encolhe de grande pra faixa e a
 * bancada do pé muda de altura, e o meio e a bancada partiam de onde estavam num quadro só. Aqui
 * eles saem de onde estavam e deslizam pro lugar novo (só transform).
 */
function usePlantaQueAssenta(estadoDaOS: Execucao['estado']): void {
  const antes = useRef<{ estado: Execucao['estado']; meio?: number; bancada?: number } | null>(null)
  useLayoutEffect(() => {
    const meio = document.querySelector<HTMLElement>('.mz-console__meio')
    const bancada = document.querySelector<HTMLElement>('.mz-console__bancada')
    const agora = { estado: estadoDaOS, meio: meio?.getBoundingClientRect().top, bancada: bancada?.getBoundingClientRect().top }
    const velho = antes.current
    antes.current = agora
    if (!velho || velho.estado === estadoDaOS || movimentoReduzido()) return
    const assentar = (el: HTMLElement | null, de?: number, para?: number) => {
      if (!el || de === undefined || para === undefined || Math.abs(de - para) < 1) return
      el.animate?.([{ transform: `translateY(${de - para}px)` }, { transform: 'none' }], { duration: 420, easing: curva('sai') })
    }
    assentar(meio, velho.meio, agora.meio)
    assentar(bancada, velho.bancada, agora.bancada)
  })
}

function Pedido({ estado, execucao: e, agora, tempos, naChamada, aoNovo, focarAoAbrir }: PropsPedido) {
  const [leituraAberta, setLeituraAberta] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const numero = textoDaOSDe(e, estado.execucoes)
  const rodando = e.estado === 'rodando'
  const passagem = usePassagem(e.estado)
  usePlantaQueAssenta(e.estado)

  // a OS saiu enquanto a confirmação estava aberta: ela some sozinha
  useEffect(() => {
    if (!rodando) setConfirmando(false)
  }, [rodando])

  // a troca de estado (ou a OS nova) tirou o foco de onde ele estava: ele não cai no body
  const abriu = useRef(false)
  useEffect(() => {
    const primeiraVez = !abriu.current
    abriu.current = true
    if (primeiraVez && !focarAoAbrir) return
    if (focoPerdido()) focoDoEstado(e)?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.estado])

  const pose = rodando
    ? poseDoMazy('rodando')
    : naChamada
      ? poseDoMazy('chamada')
      : poseDoMazy(e.estado === 'ok' ? 'pronto' : e.estado === 'erro' ? 'voltou' : 'cancelado')
  const momento: MomentoDaBancada = rodando ? 'recuado' : e.estado === 'erro' ? 'ops' : e.estado === 'cancelado' ? 'atendendo' : 'entregando'
  const verLeitura = () => setLeituraAberta(!leituraAberta)
  const lado = (
    <aside className="mz-console__lado" aria-label={`Plaqueta da OS ${numero}`}>
      <Plaqueta execucao={e} estado={estado} agora={agora} leituraAberta={leituraAberta} aoVerLeitura={verLeitura} />
      {leituraAberta && <LeituraInteira execucao={e} estado={estado} tempos={tempos} />}
    </aside>
  )
  const comAjuste = rodando || e.estado === 'ok'
  const comPeca = entreguesDa(e).length > 0
  // os estados quietos: nada trabalhando e nenhuma peça na prateleira. A prateleira vira uma linha e
  // o Mazy ocupa o chão que sobra (menos com a leitura inteira aberta: ela desce pelo lado)
  const quieto = !rodando && (e.estado !== 'ok' || !comPeca)

  return (
    <>
      {rodando ? (
        <VisorGrande execucao={e} estado={estado} agora={agora} aoCancelar={() => setConfirmando(true)} />
      ) : (
        // aqui a pessoa já está no console: a chamada diz só que ficou pronta (o "pode buscar" é do painel)
        <VisorFaixa execucao={e} estado={estado} agora={agora} chamada={naChamada ? `OS ${numero} tá pronta.` : undefined} />
      )}

      {rodando || e.estado === 'cancelado' ? (
        <div className={cx('mz-console__meio', 'mz-console__meio--bancada', passagem === 'parou' && 'mz-console__meio--parou-agora')}>
          {confirmando && <ConfirmarCancelar estado={estado} execucao={e} aoFechar={() => setConfirmando(false)} />}
          {rodando ? <Folhas estado={estado} execucao={e} tempos={tempos} /> : <Parou estado={estado} execucao={e} agora={agora} aoNovo={aoNovo} />}
          <div className="mz-console__maquina">
            <Leitura execucao={e} estado={estado} tempos={tempos} cortando={passagem === 'parou'} />
          </div>
        </div>
      ) : (
        <div
          className={cx('mz-console__meio', 'mz-console__meio--lendo', passagem && `mz-console__meio--${passagem}-agora`)}
          tabIndex={0}
          role="region"
          aria-label={e.estado === 'ok' ? `O que o motor entregou na OS ${numero}` : `O que deu pane na OS ${numero}`}
        >
          {e.estado === 'ok' ? <Entrega estado={estado} execucao={e} /> : <Pane estado={estado} execucao={e} />}
          {lado}
          {(passagem === 'pronto' || passagem === 'pane') && (
            // só a imagem que sai: inerte (nem o Tab nem o leitor de tela entram nela)
            <div className="mz-console__saindo" inert>
              <Folhas estado={estado} execucao={e} tempos={tempos} />
              <div className="mz-console__maquina">
                <Leitura execucao={e} estado={estado} tempos={tempos} />
              </div>
            </div>
          )}
        </div>
      )}

      <PeDaBancada
        momento={momento}
        pose={pose}
        naChamada={naChamada}
        presente={quieto && !leituraAberta}
        className={cx(!comAjuste && 'mz-console__bancada--sem-ajuste', quieto && 'mz-console__bancada--quieta')}
      >
        <div className="mz-console__prateleira">
          <Prateleira execucao={e} />
        </div>
        {/* o mesmo nó da bancada pro pronto: quem está escrevendo não perde o campo nem o cursor */}
        {comAjuste && (
          <div className="mz-console__ajuste">
            <Ajuste key={`ajuste-${e.id}`} execucao={e} estado={estado} />
          </div>
        )}
      </PeDaBancada>
    </>
  )
}

/** A leitura inteira, desenrolada da plaqueta (sem cabeça: a da plaqueta vale). */
function LeituraInteira({ execucao, estado, tempos }: { execucao: Execucao; estado: Estado; tempos: Array<number | undefined> | undefined }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: movimentoReduzido() ? 'auto' : 'smooth' })
  }, [])
  return (
    <div className="mz-console__maquina-inteira" ref={ref}>
      <Leitura execucao={execucao} estado={estado} tempos={tempos} semCabeca />
    </div>
  )
}

/* ───────────────────────── na bancada ───────────────────────── */

const PALAVRA_DA_FOLHA: Record<Lido['situacao'], string> = { lido: 'lida', 'nao-abriu': 'ainda não', branco: 'em branco' }

/**
 * A conferência da planta: as folhas em miniatura, presas na parede da bancada. A capa (o negócio)
 * deitada em cima, as Folhas 1 a 4 embaixo; cada uma com a sua lâmpada: verde acesa quando o motor
 * leu, apagada enquanto não leu, e a folha sem risco quando está em branco. A capa resume as quatro:
 * acende quando ele leu alguma.
 */
function Folhas({ estado, execucao: e, tempos }: { estado: Estado; execucao: Execucao; tempos: Array<number | undefined> | undefined }) {
  const lido = lidoDaPlanta(e, estado.workspace.arquivos, tempos)
  if (lido.length === 0) return <div className="mz-folhas mz-folhas--sem" />
  const capa: Lido['situacao'] = lido.some((l) => l.situacao === 'lido') ? 'lido' : 'nao-abriu'
  const id = `mz-folhas-${e.id}`
  return (
    <section className="mz-folhas" aria-labelledby={id}>
      <h2 className="mz-folhas__titulo" id={id}>
        O que o motor leu da planta
      </h2>
      <ol className="mz-folhas__parede">
        <li className="mz-mini-folha mz-mini-folha--capa" data-situacao={capa}>
          <span className="mz-mini-folha__desenho" aria-hidden>
            <i className="mz-mini-folha__lampada" />
          </span>
          <span className="mz-mini-folha__legenda">
            <span className="mz-mini-folha__numero">Capa</span>
            <b className="mz-mini-folha__nome">{estado.workspace.nome ?? 'O negócio'}</b>
            <span className="mz-mini-folha__estado">{capa === 'lido' ? 'lida' : 'ainda não'}</span>
          </span>
        </li>
        {lido.map((l, i) => (
          <li key={l.chave} className="mz-mini-folha" data-situacao={l.situacao}>
            <span className="mz-mini-folha__desenho" aria-hidden>
              <i className="mz-mini-folha__lampada" />
            </span>
            <span className="mz-mini-folha__legenda">
              <span className="mz-mini-folha__numero">Folha {i + 1}</span>
              <b className="mz-mini-folha__nome" title={l.caminho}>
                {l.rotulo}
              </b>
              <span className="mz-mini-folha__estado">
                {PALAVRA_DA_FOLHA[l.situacao]}
                {l.situacao === 'lido' && l.tempoMs !== undefined && (
                  <time>
                    <span className="mz-so-leitor"> aos</span> {relogio(l.tempoMs)}
                  </time>
                )}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** "Parar o serviço": a confirmação desce do aparelho, logo embaixo da tecla. Esc fecha. */
function ConfirmarCancelar({ estado, execucao: e, aoFechar }: { estado: Estado; execucao: Execucao; aoFechar: () => void }) {
  const ficar = useRef<HTMLButtonElement>(null)
  const numero = textoDaOSDe(e, estado.execucoes)
  const marca = estado.agentes.find((a) => a.id === e.agente)?.marca ?? e.agente
  const arquivos = entreguesDa(e).length
  // a mesma conta do aparelho e do parado: "para no passo 6" e depois "parada no passo 6"
  const passos = passosContados(e).length
  useEffect(() => {
    ficar.current?.focus()
  }, [])
  const fechar = (): void => {
    aoFechar()
    // o foco volta pra tecla que abriu
    window.requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.mz-visor--grande .mz-tecla')?.focus())
  }
  return (
    <div
      className="mz-confirmar"
      role="alertdialog"
      aria-modal="false"
      aria-labelledby={`confirmar-${e.id}`}
      aria-describedby={`confirmar-d-${e.id}`}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') {
          ev.preventDefault()
          fechar()
        }
        // a pergunta segura o foco: Tab anda só entre as duas teclas até a pessoa responder
        if (ev.key === 'Tab') {
          const teclas = [...ev.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
          const i = teclas.indexOf(document.activeElement as HTMLButtonElement)
          const prox = ev.shiftKey ? (i <= 0 ? teclas.length - 1 : i - 1) : i === teclas.length - 1 ? 0 : i + 1
          ev.preventDefault()
          teclas[prox]?.focus()
        }
      }}
    >
      <p className="mz-confirmar__titulo" id={`confirmar-${e.id}`}>
        Parar a OS {numero}?
      </p>
      <p className="mz-confirmar__texto" id={`confirmar-d-${e.id}`}>
        O motor {marca} para no passo {Math.max(1, passos)}.{' '}
        {arquivos > 0 ? `${arquivos === 1 ? 'A peça que já saiu fica' : `As ${arquivos} peças que já saíram ficam`} na prateleira.` : 'Até aqui, nenhuma peça saiu.'}
      </p>
      <p className="mz-confirmar__teclas">
        <Tecla rotulo="Deixa trabalhar" tamanho="p" refTecla={ficar} onClick={fechar} />
        <Tecla
          rotulo="Parar o serviço"
          icone="parar"
          cor="perigo"
          tamanho="p"
          onClick={() => {
            enviar({ tipo: 'cancelar', id: e.id })
            aoFechar()
            // até o parado chegar, o foco espera na tecla Parar do aparelho (depois vai pro título)
            window.requestAnimationFrame(() => {
              if (focoPerdido()) document.querySelector<HTMLButtonElement>('.mz-visor--grande .mz-tecla')?.focus()
            })
          }}
        />
      </p>
    </div>
  )
}

/* ───────────────────────── pronto ───────────────────────── */

/** A resposta: a protagonista. Uma coluna de leitura; o meio inteiro rola, o pé fica parado. */
function Entrega({ estado, execucao: e }: { estado: Estado; execucao: Execucao }) {
  const marca = estado.agentes.find((a) => a.id === e.agente)?.marca ?? e.agente
  const resposta = (e.resposta ?? '').trim()
  // a mesma chapa da resposta chegando (markdown.tsx): uma cabeça só, com as teclas dela
  return (
    <Resposta
      className="mz-console__resposta"
      execucao={e}
      marca={marca}
      escrevendo={false}
      acoes={
        resposta !== '' && (
          <>
            <BotaoTexto icone="copiar" onClick={() => copiar(e.resposta ?? '', 'Resposta copiada.')}>
              Copiar a resposta
            </BotaoTexto>
            <BotaoTexto icone="salvar" title="Guarda a resposta na pasta do negócio" onClick={() => enviar({ tipo: 'salvarSaida', id: e.id })}>
              Guardar na pasta
            </BotaoTexto>
          </>
        )
      }
    >
      {resposta === '' && <p className="mz-console__sem-texto">O motor {marca} não escreveu nada desta vez. O que ele fez tá na prateleira e na plaqueta.</p>}
    </Resposta>
  )
}

/* ───────────────────────── deu pane ───────────────────────── */

export function Pane({ estado, execucao: e }: { estado: Estado; execucao: Execucao }) {
  const [travada, comTrava] = useTravaDoEnvio()
  const [escolhendo, setEscolhendo] = useState(false)
  const mandar = (alvo: Alvo) => comTrava(() => mandarDeNovo(e, alvo))
  const agente = estado.agentes.find((a) => a.id === e.agente)
  const marca = agente?.marca ?? e.agente
  const mensagem = (erroDa(e) || e.resposta || '').trim()
  const falha = entenderFalha(mensagem, marca)
  const outro = outroAgente(estado, e)
  const arquivos = entreguesDa(e).length
  const doInicio = e.eventos.find((ev) => ev.tipo === 'inicio')
  // só o rótulo do catálogo vai pro título; o id cru ("gpt-5.5-codex") fica na placa do CLI
  const modeloQueVoltou = nomeDoModelo(agente, doInicio?.tipo === 'inicio' ? doInicio.modelo : (e.modelo ?? undefined))
  // os modelos que ainda não deram pane: o padrão (se não foi ele) e os da lista
  const falhou = e.modelo ?? null
  const modelos = agente ? [{ id: null as string | null, rotulo: `Padrão do ${marca}` }, ...agente.modelos].filter((m) => m.id !== falhou) : []
  const proximoModelo = modelos[0]
  const conectado = agente ? ['conectado', 'chave'].includes(situacaoDoAgente(agente)) : false
  const curto = (r: string) => r.split(',')[0]?.trim() ?? r
  const numero = textoDaOSDe(e, estado.execucoes)

  const titulo =
    falha.tipo === 'modelo'
      ? modeloQueVoltou
        ? `O ${marca} não aceitou o ${modeloQueVoltou} com essa conta.`
        : `O ${marca} não aceitou esse modelo com essa conta.`
      : falha.tipo === 'conta'
        ? `O ${marca} não reconheceu a sua conta.`
        : falha.tipo === 'limite'
          ? `A conta do ${marca} bateu o limite de uso.`
          : `O motor ${marca} parou no meio do serviço.`
  const explicacao =
    falha.tipo === 'modelo'
      ? `Com a conta que tá ligada, o ${marca} só trabalha com alguns modelos. Tenta de novo com outro${outro ? `, ou passa o serviço pro motor ${outro.marca}` : ''}.`
      : falha.tipo === 'conta'
        ? conectado
          ? `A conta já voltou. Dá pra tentar o mesmo serviço de novo.`
          : `Entra de novo e tenta o mesmo serviço${outro ? `, ou passa ele pro motor ${outro.marca}` : ''}.`
        : falha.tipo === 'limite'
          ? `Espera um pouco e tenta de novo${outro ? `, ou passa o serviço pro motor ${outro.marca}` : ''}.`
          : `O que ele respondeu tá aqui embaixo, do jeito que veio. Dá pra tentar o mesmo serviço de novo, do zero.`
  const pasta =
    arquivos === 0
      ? 'Nada foi mexido na pasta.'
      : `${arquivos === 1 ? 'A peça que já tinha saído continua' : `As ${arquivos} peças que já tinham saído continuam`} na prateleira.`

  // a saída provável vai na tecla laranja; a outra, do lado
  type Saida = { rotulo: string; icone: 'mandar' | 'entrar' | 'reler'; agir: () => void; soEsta: boolean }
  const passar: Saida | undefined = outro ? { rotulo: `Passar pro motor ${outro.marca}`, icone: 'mandar', agir: () => mandar({ agente: outro.id }), soEsta: true } : undefined
  const deNovo: Saida = { rotulo: 'Tentar de novo', icone: 'reler', agir: () => mandar({ agente: e.agente }), soEsta: false }
  let principal: Saida
  let segunda: Saida | undefined
  if (falha.tipo === 'modelo' && proximoModelo) {
    // a pessoa não escolhe modelo: a tecla usa o próximo, e o nome dele fica na linha de baixo
    principal = {
      rotulo: 'Tentar com outro modelo',
      icone: 'mandar',
      agir: () => mandar({ agente: e.agente, modelo: proximoModelo.id }),
      soEsta: true,
    }
    segunda = passar
  } else if (falha.tipo === 'conta' && !conectado) {
    principal = { rotulo: e.agente === 'antigravity' ? 'Entrar com o Google' : `Entrar no ${marca}`, icone: 'entrar', agir: () => enviar({ tipo: 'entrar', agente: e.agente }), soEsta: false }
    segunda = passar
  } else if (falha.tipo === 'limite' && passar) {
    principal = passar
    segunda = deNovo
  } else {
    principal = deNovo
    segunda = passar
  }
  const comModelo = falha.tipo === 'modelo' && proximoModelo !== undefined
  const outrosModelos = comModelo && agente ? modelos.slice(1) : []
  const soEsta = principal.soEsta || segunda?.soEsta
  const padrao = estado.agentes.find((a) => a.id === estado.config.agente)?.marca
  const proxima = textoDaOS(proximoNumero(estado.execucoes))
  const qualModelo = proximoModelo ? (proximoModelo.id === null ? `o padrão do ${marca}` : `o ${curto(proximoModelo.rotulo)}`) : ''
  const nota = `Abre a OS ${proxima}. Só ela ${comModelo ? 'vai com outro modelo' : 'muda de motor'}; as próximas ${padrao ? `continuam no motor ${padrao}` : 'não mudam'}.`

  return (
    <section className="mz-pane" aria-labelledby={`pane-${e.id}`}>
      <p className="mz-pane__etiqueta">
        <span className="mz-pane__lampada" aria-hidden />
        <span>Deu pane</span>
        <span className="mz-pane__onde">
          OS {numero} · motor {marca}
        </span>
      </p>
      <h2 className="mz-pane__titulo" id={`pane-${e.id}`} tabIndex={-1}>
        {titulo}
      </h2>
      <p className="mz-pane__texto">{explicacao}</p>
      <p className="mz-pane__pasta">
        <span className="mz-pane__marca" aria-hidden />
        {pasta}
      </p>
      <div className="mz-pane__saidas">
        <p className="mz-pane__teclas">
          <Tecla rotulo={principal.rotulo} icone={principal.icone} cor="acao" tamanho="g" travada={travada} onClick={principal.agir} />
          {segunda && <Tecla rotulo={segunda.rotulo} icone={segunda.icone} tamanho="g" travada={travada} onClick={segunda.agir} />}
        </p>
        {comModelo && (
          <p className="mz-pane__vai">
            <span>Vai com {qualModelo}.</span>
            {outrosModelos.length > 0 && (
              <button
                type="button"
                className="mz-pane__escolher"
                aria-expanded={escolhendo}
                aria-controls={`modelos-${e.id}`}
                onClick={() => setEscolhendo(!escolhendo)}
              >
                Escolher outro
              </button>
            )}
          </p>
        )}
        {comModelo && escolhendo && outrosModelos.length > 0 && agente && (
          <div className="mz-pane__modelos" id={`modelos-${e.id}`} role="group" aria-label={`Outro modelo do ${marca}`}>
            {outrosModelos.map((m) => (
              <Tecla key={m.id ?? 'padrao'} rotulo={curto(m.rotulo)} tamanho="p" travada={travada} onClick={() => mandar({ agente: agente.id, modelo: m.id })} />
            ))}
          </div>
        )}
        {soEsta && <p className="mz-pane__nota">{nota}</p>}
      </div>
      {mensagem && (
        <figure className="mz-pane__cli">
          <figcaption className="mz-pane__cli-cabeca">
            <span>O que o {marca} respondeu, do jeito que veio</span>
            <BotaoCopiar texto={mensagem} rotulo="Copiar a mensagem" />
          </figcaption>
          <pre className="mz-pane__mensagem" lang="en">
            {mensagem}
          </pre>
        </figure>
      )}
    </section>
  )
}

/* ───────────────────────── parado ───────────────────────── */

function Parou({ estado, execucao: e, agora, aoNovo }: { estado: Estado; execucao: Execucao; agora: number; aoNovo: () => void }) {
  const arquivos = entreguesDa(e).length
  // a mesma conta da confirmação: "para no passo N" e depois "parada no passo N"
  const passos = Math.max(1, passosContados(e).length)
  const marca = estado.agentes.find((a) => a.id === e.agente)?.marca ?? e.agente
  const [travada, comTrava] = useTravaDoEnvio()
  // quem parou (a pessoa, o editor fechando) é a manchete; onde parou vem logo embaixo (a OS é ela)
  const titulo = e.parada === 'usuario' || e.parada === 'encerrado' ? `${palavraDaParada(e)}.` : `Parada no passo ${passos}.`
  const quem =
    e.parada === 'encerrado'
      ? `O editor fechou no meio do serviço e o motor ${marca} parou no passo ${passos}.`
      : e.parada === 'usuario'
        ? `O motor ${marca} parou no passo ${passos}, como você mandou.`
        : `O motor ${marca} parou ali.`
  return (
    <section className="mz-parou" aria-labelledby={`parou-${e.id}`}>
      <p className="mz-parou__etiqueta">
        <span className="mz-parou__lampada" aria-hidden />
        OS {textoDaOSDe(e, estado.execucoes)} · motor {marca}
      </p>
      <h2 className="mz-parou__titulo" id={`parou-${e.id}`} tabIndex={-1}>
        {titulo}
      </h2>
      <p className="mz-parou__texto">
        {quem}{' '}
        {arquivos === 0
          ? 'Nada foi mexido na pasta.'
          : `${arquivos === 1 ? 'A peça que já tinha saído continua' : `As ${arquivos} peças que já tinham saído continuam`} na prateleira.`}
      </p>
      <p className="mz-parou__teclas">
        <Tecla rotulo="Tentar de novo" icone="reler" cor="acao" travada={travada} onClick={() => comTrava(() => mandarDeNovo(e, { agente: e.agente }))} />
        <Tecla rotulo="Abrir outra OS" icone="mais" onClick={aoNovo} />
      </p>
      <Plaqueta execucao={e} estado={estado} agora={agora} />
    </section>
  )
}

/* ───────────────────────── vazio ───────────────────────── */

/**
 * As ferramentas à mão, do lado de abrir OS: as seis que a casa mais usa (as das OS de antes
 * primeiro, depois a ordem das gavetas). Escolher uma põe ela no campo de abrir OS, como no painel.
 */
function NaMao({ estado, escolhida, estreia, aoEscolher }: { estado: Estado; escolhida: string | undefined; estreia: boolean; aoEscolher: (nome: string) => void }) {
  const uso = new Map<string, number>()
  for (const x of estado.execucoes) if (x.skill) uso.set(x.skill, (uso.get(x.skill) ?? 0) + 1)
  // sem histórico, vêm primeiro as que fazem peça na hora, das gavetas de conteúdo e anúncio
  const GAVETA: Record<string, number> = { conteudo: 0, ads: 1, prospeccao: 2, 'dia-a-dia': 3, producao: 4 }
  const ordem = estado.skills.map((s, i) => ({ s, i }))
  ordem.sort(
    (a, b) =>
      (uso.get(b.s.nome) ?? 0) - (uso.get(a.s.nome) ?? 0) ||
      Number(a.s.modo === 'conversa') - Number(b.s.modo === 'conversa') ||
      (GAVETA[a.s.grupo] ?? 9) - (GAVETA[b.s.grupo] ?? 9) ||
      a.i - b.i,
  )
  // seis sempre; na janela alta e larga cabem nove, e a coluna fecha até o pé (sem chão vazio
  // embaixo dela). Na estreia a placa dos três passos mora embaixo: cabem oito.
  const lista = ordem.slice(0, estreia ? 8 : 9).map((o) => o.s)
  if (lista.length === 0) return null
  return (
    <section className="mz-namao" aria-labelledby="mz-namao-t">
      <h2 className="mz-namao__titulo" id="mz-namao-t">
        Ou pega uma ferramenta
      </h2>
      <ul className="mz-namao__lista">
        {lista.map((s, i) => (
          <li key={s.nome} className={i >= 6 ? 'mz-namao__a-mais' : undefined}>
            <button type="button" className="mz-namao__ferramenta" aria-pressed={escolhida === s.nome} onClick={() => aoEscolher(s.nome)} title={s.descricao}>
              <span className="mz-namao__emblema" aria-hidden>
                <Emblema skill={s.nome} tamanho={22} />
              </span>
              <span className="mz-namao__nome">{s.rotulo}</span>
              {/* só a exceção é marcada: "na hora" é o padrão */}
              {s.modo === 'conversa' ? <span className="mz-namao__modo">conversa</span> : <span aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      <p className="mz-namao__nota">As {estado.skills.length} ficam nas gavetas de Ferramentas, no painel.</p>
    </section>
  )
}

/** Sem OS aberta (ou "Abrir OS"): o aparelho em repouso, a plaqueta de abrir OS no meio, a bancada esperando. */
function Vazio({ estado, aberto, aoVoltar }: { estado: Estado; aberto?: Execucao; aoVoltar: () => void }) {
  const [foco, setFoco] = useState(false)
  const [pedirFoco, setPedirFoco] = useState(0)
  const [skill, setSkill] = useState<string | undefined>(undefined)
  // "Abrir OS" leva o foco direto pro poço, uma vez: a OS aberta ganha objeto novo a cada evento
  // da máquina, e o foco (e o cursor de quem escreve) não pode ser puxado a cada um
  const abertoId = aberto?.id
  useEffect(() => {
    if (abertoId !== undefined) setPedirFoco((n) => n + 1)
  }, [abertoId])

  if (!estado.workspace.raiz || !estado.workspace.instalado) {
    const semPasta = !estado.workspace.raiz
    return (
      <>
        <VisorLivre estado={estado} />
        <section className="mz-console__meio mz-console__meio--porta">
          <Bancada
            momento="atendendo"
            pose="mestre"
            fala={
              semPasta
                ? { titulo: 'Falta a pasta do negócio.', sub: 'Abre a pasta onde mora o negócio e a oficina monta a bancada aqui.' }
                : { titulo: 'A oficina tá fechada.', sub: 'Antes da primeira OS, o Mazy conhece a casa e desenha a planta dela aqui na pasta.' }
            }
          >
            <p className="mz-console__porta">
              {semPasta ? (
                <Tecla rotulo="Abrir a pasta do negócio" icone="pasta" cor="acao" larga tamanho="g" onClick={() => enviar({ tipo: 'abrirPastaDoNegocio' })} />
              ) : (
                <Tecla rotulo="Abrir a oficina" icone="entrar" cor="acao" larga tamanho="g" onClick={() => enviar({ tipo: 'instalar' })} />
              )}
            </p>
          </Bancada>
        </section>
      </>
    )
  }

  // com OS na bancada o aparelho não está livre: quem conta o que roda é o quadro lá em cima
  const algumRodando = estado.execucoes.some((x) => x.estado === 'rodando')
  const estreia = estado.execucoes.length === 0
  const ferramenta = estado.skills.find((s) => s.nome === skill)
  return (
    <>
      {!algumRodando && <VisorLivre estado={estado} />}
      <section className="mz-console__meio mz-console__meio--abrir" aria-label="Abrir OS">
        <div className="mz-console__abrir">
          <AbrirOS
            estado={estado}
            numero={proximoNumero(estado.execucoes)}
            rodando={false}
            skill={ferramenta}
            aoTirarSkill={() => setSkill(undefined)}
            pedirFoco={pedirFoco}
            aoFocar={setFoco}
          />
          {aberto && (
            <p className="mz-console__voltar">
              <BotaoTexto icone="voltar" onClick={aoVoltar}>
                Voltar pra OS {textoDaOSDe(aberto, estado.execucoes)}
              </BotaoTexto>
            </p>
          )}
        </div>
        <NaMao
          estado={estado}
          escolhida={skill}
          estreia={estreia}
          aoEscolher={(nome) => {
            setSkill(nome)
            setPedirFoco((n) => n + 1)
          }}
        />
      </section>
      {/* sem OS e sem peça, a prateleira não tem o que dizer: o pé é o Mazy e, na estreia, a placa */}
      <PeDaBancada momento="atendendo" pose={poseDoMazy('livre', foco)} presente className="mz-console__bancada--livre">
        {estreia && (
          <ol className="mz-console__como" aria-label="Como a oficina trabalha">
            <li>
              <b>1</b>
              <span>Você diz qual é o serviço, do seu jeito.</span>
            </li>
            <li>
              <b>2</b>
              <span>O Mazy abre a OS e o motor trabalha aqui, na bancada.</span>
            </li>
            <li>
              <b>3</b>
              <span>A peça sai pronta aqui, na bancada.</span>
            </li>
          </ol>
        )}
      </PeDaBancada>
    </>
  )
}
