// A porta (dono: porta). A primeira impressão do produto: a pasta ainda não tem MazyOS e a
// oficina está fechada. (A abertura do dia, depois de instalar, mora em Abertura.tsx.)
//
// A fachada é um vão de garagem visto da rua, um pouco de baixo: na parede, o aparelho de LED
// apagado; embaixo dele, o vão com o marco de aço dos dois lados, a caixa do rolo em cima e a porta
// de enrolar descendo pelas guias. Na frente de tudo, a soleira: a beira do piso da oficina, um degrau
// acima da rua, com a cantoneira de aço pintada de amarelo. Uma física só: o Mazy está de pé no piso,
// na frente da porta; a soleira é um objeto (face alta, quina acesa, sombra na rua) mais perto de quem
// olha, e esconde as pernas dele e o pé da porta, que descem pra sombra rente ao piso antes de sumir
// atrás dela (a barra de baixo da porta só aparece quando a porta sobe). A luz é uma só, a da luminária em cima e à esquerda: faz uma poça no
// alto da porta, e a sombra dele cai nas lâminas, pra direita. Da soleira pra baixo é a rua, onde
// fica o convite.
//
// - carregando: o aparelho apagado e o vão inteiro até o pé, quieto (o primeiro quadro da abertura).
// - sem pasta: a fachada, "Abre a pasta do seu negócio", a tecla Abrir uma pasta e a saída pra quem
//   não tem pasta.
// - fechada: o convite. Primeiro o que é e a tecla (acima da dobra mesmo a 240 × 600), depois quem
//   conversa e a plaqueta de instrução, uma linha por passo. Sem motor pronto, a tecla é o que falta
//   (entrar na conta, instalar o programa). Depois do clique a tela muda: o aparelho acorda e a
//   plaqueta marca em que passo está.
//
// A porta cresce pra ocupar a altura que sobra (nada de chão vazio embaixo do convite), e o Mazy
// cresce com ela, até o tamanho de presença.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { AgenteInfo, Estado } from '../../src/shared/protocolo'
import { programaDe, situacaoDoAgente, type Situacao } from '../oficina'
import { Cracha } from '../emblemas'
import { enviar, guardar, lerGuardado } from '../ponte'
import { Bancada } from './Bancada'
import { BotaoTexto, SoLeitor, Tecla, cx } from './Pecas'
import { VisorFechado } from './Visor'

export type ModoDaPorta = 'carregando' | 'sem-pasta' | 'fechada'

/* ───────────────────────── o vão e a porta de enrolar ───────────────────────── */

/** Altura de uma lâmina (porta.css desenha o perfil nessa medida). */
export const LAMINA_PX = 15
/** Lâminas da porta parada: sobram em cima, escondidas debaixo da caixa (a cortina sai do rolo). */
const LAMINAS_PARADA = 80
/** O Mazy nunca fica menor que isto na porta. */
const MAZY_MIN = 128

/**
 * O vão com a porta de aço: o marco de aço dos dois lados, a caixa do rolo em cima (com as tampas
 * do eixo), as duas guias e a cortina de lâminas (de cima pra baixo, cada uma sabe a distância até
 * o pé em `--j`) com a barra de baixo, o puxador e a fechadura. `children` entra dentro da cortina
 * e sobe com ela: a plaqueta da conferência, na abertura.
 */
export function PortaDeEnrolar({ className, laminas = LAMINAS_PARADA, children }: { className?: string; laminas?: number; children?: ReactNode }) {
  return (
    <div className={cx('mz-enrolar', className)} aria-hidden>
      <span className="mz-enrolar__vao">
        <span className="mz-enrolar__cortina">
          {Array.from({ length: laminas }, (_, k) => (
            <span key={k} className="mz-enrolar__lamina" style={{ '--j': laminas - k } as CSSProperties} />
          ))}
          <span className="mz-enrolar__barra">
            <i className="mz-enrolar__puxador" />
            <i className="mz-enrolar__fechadura" />
          </span>
          {children}
        </span>
      </span>
      <span className="mz-enrolar__guia mz-enrolar__guia--esq" />
      <span className="mz-enrolar__guia mz-enrolar__guia--dir" />
      <span className="mz-enrolar__marco mz-enrolar__marco--esq" />
      <span className="mz-enrolar__marco mz-enrolar__marco--dir" />
      <span className="mz-enrolar__caixa" />
    </div>
  )
}

/**
 * O aparelho de LED na parede, apagado: o `VisorFechado` do aparelho (a mesma carcaça da oficina
 * aberta, com o rodapé), pra a abertura não trocar de aparelho. O invólucro só diz se ele está
 * `acordado`: a conversa da planta está acontecendo e a frase acende (os dígitos continuam
 * apagados: OS ainda não tem).
 */
function AparelhoApagado({ titulo, sub, acordado = false }: { titulo: string; sub: string; acordado?: boolean }) {
  return (
    <div className={cx('mz-porta__aparelho', acordado && 'mz-porta__aparelho--acordado')}>
      <VisorFechado titulo={titulo} sub={sub} />
    </div>
  )
}

/**
 * A fachada: o vão com a porta, a poça de luz, o Mazy de pé no piso e a soleira na frente (o
 * `tampo` da bancada, que aqui é a beira do piso). Da soleira pra baixo, a rua com o convite.
 */
function Fachada({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const luz = useRef<HTMLSpanElement>(null)
  // o Mazy cresce com o vão (a porta ocupa a altura que sobra): mede o palco e dá a ele o tamanho
  // de presença, sem passar da cabeça da porta nem de 70 % da largura (300 px no máximo)
  useLayoutEffect(() => {
    const palco = luz.current?.parentElement
    if (!palco || typeof ResizeObserver !== 'function') return
    const medir = () => {
      const { width, height } = palco.getBoundingClientRect()
      const vao = Math.min(height, width * 1.5 - 40)
      const w = Math.round(Math.max(MAZY_MIN, Math.min(vao - 30, width * 0.7, 300)))
      palco.style.setProperty('--mz-mazy-w', `${w}px`)
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(palco)
    return () => ro.disconnect()
  }, [])
  return (
    <Bancada
      momento="atendendo"
      pose="mestre"
      rotulo={rotulo}
      className="mz-porta__cena"
      bancada
      cabeca={
        <>
          <PortaDeEnrolar />
          <span className="mz-porta__luz" ref={luz} aria-hidden />
          <span className="mz-porta__rente" aria-hidden />
        </>
      }
    >
      {children}
    </Bancada>
  )
}

/* ───────────────────────── o motor ───────────────────────── */

type Falta = { tipo: 'conta' | 'programa' | 'conferindo'; tecla: string; explica: string }

/** O que falta pro motor poder conversar, dito pra quem não é programador. */
function faltaDo(a: AgenteInfo, s: Situacao = situacaoDoAgente(a)): Falta | null {
  if (s === 'sem-cli')
    return {
      tipo: 'programa',
      tecla: `Instalar o ${programaDe(a)}`,
      explica: `O motor ${a.marca} anda num programa chamado ${programaDe(a)}, que ainda não está neste computador. A instalação acontece aqui no editor e leva uns minutos.`,
    }
  if (s === 'desconectado')
    return {
      tipo: 'conta',
      tecla: `Entrar no ${a.marca}`,
      explica: `O motor ${a.marca} usa a sua conta. Entrar abre o login aqui no editor e manda você pro navegador pra confirmar; depois é só voltar.`,
    }
  if (s === 'verificando') return { tipo: 'conferindo', tecla: `Conferindo o motor ${a.marca}`, explica: `Conferindo se a conta do ${a.marca} tá ligada. Leva uns segundos.` }
  return null
}

/** A palavra do estado do motor (a mesma da gaveta dos Motores). */
function palavraDoMotor(a: AgenteInfo, s: Situacao): string {
  if (s === 'conectado') return a.auth.detalhe ? `Ligado, ${a.auth.detalhe}` : 'Ligado'
  if (s === 'chave') return 'Ligado por chave'
  if (s === 'verificando') return 'Conferindo'
  if (s === 'sem-cli') return 'Falta instalar'
  return 'Falta entrar na conta'
}

const LAMPADA: Record<Situacao, 'ok' | 'espera' | 'falta'> = {
  conectado: 'ok',
  chave: 'ok',
  verificando: 'espera',
  desconectado: 'falta',
  'sem-cli': 'falta',
}

/**
 * A linha do motor, logo embaixo da tecla: quem vai conversar, a lâmpada e a palavra do estado.
 * "Trocar" abre os outros motores ali mesmo, cada um com o que pode fazer agora.
 */
function Motor({ estado, agente }: { estado: Estado; agente: AgenteInfo }) {
  const [trocando, setTrocando] = useState(false)
  const s = situacaoDoAgente(agente)
  const outros = estado.agentes.filter((a) => a.id !== agente.id)
  return (
    <div className="mz-porta__motor">
      <div className="mz-porta__motor-linha">
        <Cracha agente={agente.id} tamanho={18} className="mz-porta__cracha" />
        <p className="mz-porta__motor-nome">
          <SoLeitor>Quem conversa: </SoLeitor>
          <b>Motor {agente.marca}</b>
          <span className={cx('mz-porta__lampada', `mz-porta__lampada--${LAMPADA[s]}`)} aria-hidden />
          <span className="mz-porta__motor-estado">{palavraDoMotor(agente, s)}</span>
        </p>
        {outros.length > 0 && (
          <BotaoTexto className="mz-porta__trocar" aria-expanded={trocando} aria-controls="mz-porta-outros" aria-label="Trocar de motor" onClick={() => setTrocando(!trocando)}>
            Trocar
          </BotaoTexto>
        )}
      </div>
      {trocando && (
        <ul className="mz-porta__outros" id="mz-porta-outros" aria-label="Os outros motores">
          {outros.map((a) => {
            const so = situacaoDoAgente(a)
            const falta = faltaDo(a, so)
            return (
              <li key={a.id} className="mz-porta__outro">
                <Cracha agente={a.id} tamanho={16} className="mz-porta__cracha" />
                <span className="mz-porta__outro-texto">
                  <b>{a.marca}</b>
                  <span className={cx('mz-porta__lampada', `mz-porta__lampada--${LAMPADA[so]}`)} aria-hidden />
                  <span className="mz-porta__outro-estado">{palavraDoMotor(a, so)}</span>
                </span>
                {falta === null ? (
                  <button type="button" className="mz-porta__outro-acao" onClick={() => enviar({ tipo: 'escolherAgente', agente: a.id })} aria-label={`Usar o motor ${a.marca}`}>
                    Usar este
                  </button>
                ) : falta.tipo === 'conta' ? (
                  <button type="button" className="mz-porta__outro-acao" onClick={() => enviar({ tipo: 'entrar', agente: a.id })} aria-label={`Entrar no ${a.marca}`}>
                    Entrar
                  </button>
                ) : falta.tipo === 'programa' ? (
                  <button type="button" className="mz-porta__outro-acao" onClick={() => enviar({ tipo: 'instalarAgente', agente: a.id })} aria-label={`Instalar o ${programaDe(a)}`}>
                    Instalar
                  </button>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/* ───────────────────────── a plaqueta de instrução ───────────────────────── */

type PassoDaAbertura = { feito: string; fazer: string }

/** Uma linha por passo: o que vai acontecer e, depois do clique, onde está. */
const PASSOS: PassoDaAbertura[] = [
  { feito: 'A conversa abriu aqui embaixo', fazer: 'Uma conversa abre aqui embaixo.' },
  { feito: 'Responde as perguntas por lá', fazer: 'Dez perguntas, uns minutos.' },
  { feito: 'A porta sobe sozinha', fazer: 'A planta fica salva e a porta sobe.' },
]

/**
 * A plaqueta rebitada de instrução, como a de máquina: os três passos de abrir a oficina, uma
 * linha cada. Depois do clique, ela vira o que está acontecendo: o passo 1 feito, o 2 aceso, o 3
 * esperando. O invólucro dá a espessura da chapa e a sombra dela (a chapa é recortada no chanfro).
 */
function Instrucao({ emCurso }: { emCurso: boolean }) {
  return (
    <div className="mz-porta__chapa">
      <section className={cx('mz-porta__instrucao', emCurso && 'mz-porta__instrucao--em-curso')} aria-labelledby="mz-porta-instrucao">
        <h3 className="mz-porta__instrucao-titulo" id="mz-porta-instrucao">
          {emCurso ? 'Abrindo a oficina' : 'Como a oficina abre'}
        </h3>
        <ol className="mz-porta__passos">
          {PASSOS.map((p, i) => {
            const situacao = !emCurso ? 'antes' : i === 0 ? 'feito' : i === 1 ? 'agora' : 'depois'
            return (
              <li key={i} className="mz-porta__passo" data-situacao={situacao} aria-current={situacao === 'agora' ? 'step' : undefined}>
                <span className="mz-porta__passo-n" aria-hidden>
                  {i + 1}
                </span>
                <span className="mz-porta__passo-texto">
                  {emCurso ? p.feito : p.fazer}
                  {situacao === 'feito' && <SoLeitor> (feito)</SoLeitor>}
                  {situacao === 'agora' && <SoLeitor> (agora)</SoLeitor>}
                </span>
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}

/* ───────────────────────── a porta ───────────────────────── */

/** Quanto tempo a conversa da planta conta como "aberta" sem notícia do host (a pessoa pode ter fechado). */
const CONVERSA_VALE_MS = 3 * 60 * 60 * 1000

/** A conversa da planta foi aberta (o clique em Abrir a oficina), guardada pra sobreviver ao painel escondido. */
function useConversaAberta(): [boolean, () => void, () => void] {
  const [em, setEm] = useState<number | null>(() => {
    const t = lerGuardado<number | null>('portaConversa', null)
    return t !== null && Date.now() - t < CONVERSA_VALE_MS ? t : null
  })
  const abrir = () => {
    const t = Date.now()
    setEm(t)
    guardar('portaConversa', t)
  }
  const esquecer = () => {
    setEm(null)
    guardar('portaConversa', null)
  }
  return [em !== null, abrir, esquecer]
}

export function Porta({ modo, estado, aoAbrirPasta, aoInstalar }: { modo: ModoDaPorta; estado: Estado | null; aoAbrirPasta: () => void; aoInstalar: () => void }) {
  const [conversando, abrirConversa, esquecerConversa] = useConversaAberta()
  const tecla = useRef<HTMLButtonElement>(null)
  const status = useRef<HTMLParagraphElement>(null)

  // a conversa foi aberta: o foco vai pra frase que diz o que está acontecendo
  useEffect(() => {
    if (conversando && document.activeElement === document.body) status.current?.focus()
  }, [conversando])

  if (modo === 'carregando' || estado === null) {
    return (
      <section className="mz-porta mz-porta--carregando" aria-busy="true">
        <SoLeitor role="status">Abrindo a oficina…</SoLeitor>
        <AparelhoApagado titulo="Fechada." sub="Ligando o leitor de OS." />
        <PortaDeEnrolar className="mz-enrolar--cheia" />
      </section>
    )
  }

  if (modo === 'sem-pasta') {
    return (
      <section className="mz-porta mz-porta--sem-pasta" aria-labelledby="mz-porta-titulo">
        <AparelhoApagado titulo="Fechada." sub="Nenhuma pasta aberta." />
        <Fachada rotulo="A porta da oficina">
          <div className="mz-porta__frente">
            <h2 className="mz-porta__titulo" id="mz-porta-titulo">
              Abre a pasta do seu negócio.
            </h2>
            <p className="mz-porta__texto">O MazyOS mora numa pasta do seu computador. Lá ficam a planta da casa, as OS e as peças prontas.</p>
            <div className="mz-porta__acionar">
              <Tecla rotulo="Abrir uma pasta" icone="pasta" cor="acao" tamanho="g" larga onClick={aoAbrirPasta} />
            </div>
            <p className="mz-porta__nota">
              <b>Ainda não tem uma?</b> Cria uma pasta vazia em Documentos, com o nome do negócio, e escolhe ela aqui.
            </p>
          </div>
        </Fachada>
      </section>
    )
  }

  const agente = estado.agentes.find((a) => a.id === estado.config.agente) ?? estado.agentes[0]
  const falta = agente ? faltaDo(agente) : null
  const emCurso = conversando && falta === null

  const abrir = () => {
    abrirConversa()
    aoInstalar()
  }
  const resolverFalta = () => {
    if (!agente || !falta) return
    if (falta.tipo === 'conta') enviar({ tipo: 'entrar', agente: agente.id })
    else if (falta.tipo === 'programa') enviar({ tipo: 'instalarAgente', agente: agente.id })
  }
  const pronto = estado.agentes.find((a) => a.id !== agente?.id && faltaDo(a) === null)

  return (
    <section className={cx('mz-porta', 'mz-porta--fechada', emCurso && 'mz-porta--conversando')} aria-labelledby="mz-porta-titulo">
      <AparelhoApagado
        titulo={emCurso ? 'Desenhando a planta.' : 'Fechada.'}
        sub={emCurso ? 'Responde aqui embaixo.' : falta?.tipo === 'conferindo' ? 'Conferindo o motor…' : 'Nenhuma OS ainda.'}
        acordado={emCurso}
      />
      <Fachada rotulo="A porta da oficina">
        <div className="mz-porta__frente">
          {emCurso ? (
            <>
              <h2 className="mz-porta__titulo" id="mz-porta-titulo">
                A conversa tá aberta.
              </h2>
              <p className="mz-porta__texto mz-porta__agora" ref={status} tabIndex={-1} role="status">
                Olha a parte de baixo do editor: o Mazy tá perguntando por lá. Responde escrevendo e aperta Enter.
              </p>
              <Instrucao emCurso />
              <div className="mz-porta__acionar">
                <Tecla rotulo="Conversa aberta" icone="terminal" cor="acao" tamanho="g" larga travada aria-describedby="mz-porta-reabrir" />
              </div>
              <p className="mz-porta__nota" id="mz-porta-reabrir">
                Fechou a conversa sem querer?{' '}
                <BotaoTexto className="mz-porta__link" onClick={aoInstalar}>
                  Abrir a conversa de novo
                </BotaoTexto>{' '}
                ·{' '}
                <BotaoTexto className="mz-porta__link" onClick={esquecerConversa}>
                  Voltar pro começo
                </BotaoTexto>
              </p>
              {agente && <Motor estado={estado} agente={agente} />}
            </>
          ) : (
            <>
              <h2 className="mz-porta__titulo" id="mz-porta-titulo">
                A oficina tá fechada.
              </h2>
              <p className="mz-porta__texto">Antes da primeira OS, o Mazy conhece a casa e desenha a planta dela aqui na pasta.</p>
              {falta ? (
                <>
                  <p className={cx('mz-porta__falta', `mz-porta__falta--${falta.tipo}`)} id="mz-porta-falta">
                    {falta.explica}
                  </p>
                  <div className="mz-porta__acionar">
                    <Tecla
                      refTecla={tecla}
                      rotulo={falta.tecla}
                      icone={falta.tipo === 'conta' ? 'entrar' : undefined}
                      cor="acao"
                      tamanho="g"
                      larga
                      ocupada={falta.tipo === 'conferindo'}
                      aria-disabled={falta.tipo === 'conferindo' ? true : undefined}
                      aria-describedby="mz-porta-falta"
                      onClick={falta.tipo === 'conferindo' ? undefined : resolverFalta}
                    />
                  </div>
                  <p className="mz-porta__nota">
                    Depois, a tecla vira <b>Abrir a oficina</b>.
                    {pronto && (
                      <>
                        {' '}
                        O motor {pronto.marca} já tá ligado:{' '}
                        <BotaoTexto className="mz-porta__link" onClick={() => enviar({ tipo: 'escolherAgente', agente: pronto.id })}>
                          abrir com ele
                        </BotaoTexto>
                        .
                      </>
                    )}
                  </p>
                </>
              ) : (
                <div className="mz-porta__acionar">
                  <Tecla refTecla={tecla} rotulo="Abrir a oficina" icone="entrar" cor="acao" tamanho="g" larga onClick={abrir} />
                </div>
              )}
              {agente && <Motor estado={estado} agente={agente} />}
              <Instrucao emCurso={false} />
            </>
          )}
        </div>
      </Fachada>
    </section>
  )
}
