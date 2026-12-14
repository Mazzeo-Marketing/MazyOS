// O seletor de motor (dono: motores), no pé de Abrir OS: quem vai fazer o serviço, com o modelo e a
// lâmpada da conta. Um toque abre, logo embaixo do pé e na largura inteira, a chave seletora: uma
// placa de aço com o botão de ponteiro (baquelite serrilhado, o índice em laranja) e as três
// posições gravadas, uma por motor, cada uma com a lâmpada da conta dele. Escolher uma posição gira
// o botão até ela; embaixo, na mesma placa, a escala dos modelos do motor em uso, com o índice no
// modelo escolhido. Escolheu, o botão gira e o painel fecha: trocar é um toque só.
// No fluxo, nada flutua por cima: a linha do seletor e da tecla fica como estava (o seletor nunca
// encolhe abaixo do nome), e o painel abre numa linha nova embaixo dela.
// Teclado: setas, Home/End, Esc fecha e devolve o foco ao seletor, Tab sai; clique fora fecha.
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { AgenteId, AgenteInfo, Estado } from '../../src/shared/protocolo'
import { modeloCurto, situacaoDoAgente, type Situacao } from '../oficina'
import { Cracha, Icone } from '../emblemas'
import { enviar } from '../ponte'
import { Marca, cx } from './Pecas'
import { rotuloDoPadrao } from './Motores'
import { movimentoReduzido, tempo } from '../util'

const ROTULO_SITUACAO: Record<Situacao, string> = {
  conectado: 'ligado',
  chave: 'ligado por chave',
  desconectado: 'falta entrar na conta',
  'sem-cli': 'falta instalar',
  verificando: 'conferindo',
}

const pronto = (s: Situacao) => s === 'conectado' || s === 'chave'
const luzDa = (s: Situacao) => (pronto(s) ? 'verde' : s === 'verificando' ? 'laranja' : 'vermelha')

/** A mesma ordem do rack: a posição de cada motor na chave não muda com a ordem do host. */
const ORDEM: AgenteId[] = ['claude', 'codex', 'antigravity']
/** O ângulo de cada posição da chave: o meio aponta reto, as outras abrem 45° pra cima e pra baixo
 *  (é onde fica a lâmpada da linha de 44 px, vista do eixo do botão). */
const angulo = (i: number, n: number) => `${(i - (n - 1) / 2) * 45}deg`
/** O risco de cada posição vai do botão até perto da lâmpada: o do meio é curto, os de lado mais longos. */
const comprimento = (i: number, n: number) => `${10 + Math.abs(i - (n - 1) / 2) * 16}px`
const reduzido = movimentoReduzido

export function QuemFaz({ estado }: { estado: Estado }) {
  const [aberto, setAberto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const gatilho = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()
  // a posição escolhida agora, antes do host responder: o botão já gira até ela
  const [girou, setGirou] = useState<AgenteId | null>(null)
  const fechando = useRef(0)
  useEffect(() => () => window.clearTimeout(fechando.current), [])
  const agente = estado.agentes.find((a) => a.id === estado.config.agente)
  const situacao = agente ? situacaoDoAgente(agente) : 'verificando'
  const modelo = modeloCurto(agente, agente?.modelo)
  const ok = pronto(situacao)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node
      if (!gatilho.current?.contains(alvo) && !menu.current?.contains(alvo)) setAberto(false)
    }
    document.addEventListener('pointerdown', fora)
    return () => document.removeEventListener('pointerdown', fora)
  }, [aberto])

  useLayoutEffect(() => {
    if (!aberto) return
    const itens = [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    ;(itens.find((el) => el.getAttribute('aria-checked') === 'true') ?? itens[0])?.focus({ preventScroll: true })
    menu.current?.scrollIntoView({ block: 'nearest' })
  }, [aberto])

  const fechar = (devolver: boolean) => {
    window.clearTimeout(fechando.current)
    setAberto(false)
    setGirou(null)
    if (devolver) gatilho.current?.focus()
  }

  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const itens = [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
    const i = itens.indexOf(document.activeElement as HTMLElement)
    const ir = (j: number) => {
      e.preventDefault()
      itens[(j + itens.length) % itens.length]?.focus()
    }
    if (e.key === 'ArrowDown') ir(i + 1)
    else if (e.key === 'ArrowUp') ir(i - 1)
    else if (e.key === 'Home') ir(0)
    else if (e.key === 'End') ir(itens.length - 1)
    else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      fechar(true)
    } else if (e.key === 'Tab') fechar(false)
  }

  const escolherAgente = (a: AgenteInfo) => {
    const mudou = a.id !== (girou ?? estado.config.agente)
    if (a.id !== estado.config.agente) enviar({ tipo: 'escolherAgente', agente: a.id })
    if (!mudou || reduzido()) return fechar(true)
    // o botão gira até a posição nova, e só então a chave fecha (o giro é a resposta do toque)
    setGirou(a.id)
    window.clearTimeout(fechando.current)
    fechando.current = window.setTimeout(() => fechar(true), tempo('curta', 160) + 120)
  }
  const escolherModelo = (m: string | null) => {
    if (agente && (agente.modelo ?? null) !== m) enviar({ tipo: 'escolherModelo', agente: agente.id, modelo: m })
    fechar(true)
  }

  const marca = agente?.marca ?? 'ninguém'
  const motores = [...estado.agentes].sort((x, y) => ORDEM.indexOf(x.id) - ORDEM.indexOf(y.id))
  const posicao = Math.max(0, motores.findIndex((a) => a.id === (girou ?? estado.config.agente)))
  return (
    <div className={cx('mz-quem-escolha', aberto && 'mz-quem-escolha--aberta')} ref={raiz}>
      <button
        ref={gatilho}
        type="button"
        className="mz-quem"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={aberto ? id : undefined}
        aria-label={`Motor: ${marca}${modelo ? `, modelo ${modelo}` : ''}, ${ROTULO_SITUACAO[situacao]}. Trocar`}
        onClick={() => setAberto(!aberto)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setAberto(true)
          }
        }}
      >
        {agente && <Cracha agente={agente.id} estado={situacao === 'sem-cli' ? 'vago' : ok ? 'ativo' : 'apagado'} className="mz-cracha" />}
        <span className="mz-quem__nome">
          <b>{marca}</b>
          {modelo && <span className="mz-quem__modelo"> {modelo}</span>}
        </span>
        <Marca estado={ok ? 'ok' : situacao === 'verificando' ? 'espera' : 'vazia'} title={ROTULO_SITUACAO[situacao]} />
        <Icone nome={aberto ? 'acima' : 'abaixo'} className="mz-icone" />
      </button>
      {aberto && (
        <div className="mz-seletor" role="menu" id={id} aria-label="Motor e modelo da OS" ref={menu} onKeyDown={teclas}>
          <p className="mz-seletor__grupo" id={`${id}-motor`}>
            Quem faz o serviço
          </p>
          <div className="mz-seletor__chave">
            <span className="mz-seletor__dial" aria-hidden style={{ '--mz-giro': angulo(posicao, motores.length) } as CSSProperties}>
              {motores.map((a, j) => (
                <span key={a.id} className="mz-seletor__risco" data-aceso={j === posicao ? '' : undefined} style={{ '--mz-risco': angulo(j, motores.length), '--mz-risco-comp': comprimento(j, motores.length) } as CSSProperties} />
              ))}
              <span className="mz-seletor__botao">
                <span className="mz-seletor__indice" />
              </span>
            </span>
            <div className="mz-seletor__motores" role="group" aria-labelledby={`${id}-motor`}>
              {motores.map((a) => {
                const s = situacaoDoAgente(a)
                const marcado = a.id === estado.config.agente
                const naPosicao = a.id === (girou ?? estado.config.agente)
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={marcado}
                    aria-label={`Motor ${a.marca}, ${ROTULO_SITUACAO[s]}`}
                    className="mz-seletor__motor"
                    data-situacao={s}
                    data-posicao={naPosicao ? '' : undefined}
                    tabIndex={-1}
                    onClick={() => escolherAgente(a)}
                  >
                    <span className="mz-lampada-painel" data-luz={luzDa(s)} aria-hidden />
                    <span className="mz-seletor__texto">
                      <span className="mz-seletor__nome">
                        <Cracha agente={a.id} estado={s === 'sem-cli' ? 'vago' : pronto(s) ? 'ativo' : 'apagado'} tamanho={16} className="mz-seletor__marca" />
                        {a.marca}
                      </span>
                      <span className="mz-seletor__conta">{ROTULO_SITUACAO[s]}</span>
                    </span>
                    <span className="mz-seletor__em-uso" aria-hidden>
                      {naPosicao ? 'em uso' : ''}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          {agente && agente.modelos.length > 0 && (
            <>
              <p className="mz-seletor__grupo" id={`${id}-modelo`}>
                Modelo do {agente.marca}
              </p>
              <div className="mz-seletor__modelos" role="group" aria-labelledby={`${id}-modelo`}>
                {[{ id: null as string | null, rotulo: rotuloDoPadrao(agente) }, ...agente.modelos].map((m) => {
                  const marcado = (agente.modelo ?? null) === m.id
                  return (
                    <button
                      key={m.id ?? 'padrao'}
                      type="button"
                      role="menuitemradio"
                      aria-checked={marcado}
                      className="mz-seletor__modelo"
                      tabIndex={-1}
                      onClick={() => escolherModelo(m.id)}
                    >
                      <span className="mz-seletor__ponto" aria-hidden />
                      <span className="mz-seletor__rotulo">{m.rotulo}</span>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
