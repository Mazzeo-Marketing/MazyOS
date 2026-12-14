// Abrir uma OS: a estação montada na frente da bancada. Em cima, a plaqueta de alumínio rebitada
// com o nome do negócio e o número da próxima OS; o foco do negócio serigrafado na chapa; "Qual é o
// serviço?" sempre em cima do poço usinado onde se escreve; no pé, a chave do motor e a tecla Abrir
// OS com a dica de teclado gravada nela.
// Aberta (bancada livre, ou campo com foco) ou recolhida (OS na bancada, ou um pronto esperando a
// pessoa, e o campo sem foco: a plaqueta, a pergunta e uma linha de poço).
// Abrir a OS: a tecla afunda, o que foi escrito sobe pra dentro da máquina e some, e quando o número
// novo chega a plaqueta leva a batida do punção (o número é estampado).
// E a plaqueta da OS pequena do console (.mz-abrir-p): a OS aberta, no cabeçalho, com a lâmpada.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Estado, Execucao, Skill } from '../../src/shared/protocolo'
import { programaDe, quandoFoi, situacaoDoAgente, textoDaOS, teclaDeAbrirOS, textoDaOSDe } from '../oficina'
import { Emblema } from '../emblemas'
import { useGuardado } from '../estado'
import { enviar } from '../ponte'
import { curva, movimentoReduzido, tempo } from '../util'
import { BotaoIcone, Tecla, cx, ehMandar, useAlturaDoCampo } from './Pecas'
import { QuemFaz } from './QuemFaz'

/** Quanto o texto mandado leva pra subir pra dentro da máquina (o token --mz-d-sobe, o mesmo do abrir.css). */
const sobeMs = () => tempo('sobe', 380)

type Props = {
  estado: Estado
  /** A próxima OS: o número estampado na plaqueta. */
  numero: number
  /** Há OS na bancada: a tecla trava (com o próprio rótulo) enquanto o campo está vazio, e a estação recolhe. */
  rodando: boolean
  /** Recolhe sem travar a tecla (um pronto ou uma pane esperando a pessoa no painel). */
  recolher?: boolean
  /** A ferramenta escolhida na gaveta (vem preenchida; o ✕ guarda de volta). */
  skill: Skill | undefined
  aoTirarSkill: () => void
  /** Muda quando alguém (o host, a gaveta de ferramentas) pede foco no campo. */
  pedirFoco: number
  /** O campo ganhou ou perdeu o foco. */
  aoFocar?: (focado: boolean) => void
  /** Painel estreito: o rótulo da tecla e o recado encurtam. */
  estreito?: boolean
  /** A OS saiu da estação (o painel tira do aparelho o que estava pronto pra buscar). */
  aoMandar?: () => void
}

export function AbrirOS({ estado, numero, rodando, recolher = false, skill, aoTirarSkill, pedirFoco, aoFocar, estreito = false, aoMandar }: Props) {
  const [texto, setTexto] = useGuardado('rascunho', '')
  const [focado, setFocado] = useState(false)
  // o que acabou de ser mandado: sobe de dentro do poço e some (o campo já está limpo embaixo)
  const [mandado, setMandado] = useState<{ texto: string; vez: number } | null>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  const plaqueta = useRef<HTMLElement>(null)
  const digitos = useRef<HTMLElement>(null)
  const timer = useRef<number | undefined>(undefined)
  useAlturaDoCampo(campo, texto)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  useEffect(() => {
    if (!pedirFoco) return
    const el = campo.current
    if (!el) return
    // quem já está escrevendo não perde o lugar do cursor
    if (document.activeElement === el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [pedirFoco])

  // o número novo é estampado: a plaqueta leva a batida (1 px) e os dígitos assentam
  const numeroVisto = useRef(numero)
  useLayoutEffect(() => {
    if (numeroVisto.current === numero) return
    const subiu = numero > numeroVisto.current
    numeroVisto.current = numero
    if (!subiu || movimentoReduzido()) return
    plaqueta.current?.animate?.([{ transform: 'translateY(0)' }, { transform: 'translateY(1.5px)', offset: 0.3 }, { transform: 'translateY(0)' }], { duration: 200, easing: 'ease-out' })
    digitos.current?.animate?.([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 160, delay: 50, easing: curva('sai'), fill: 'backwards' })
  }, [numero])

  const agente = estado.agentes.find((a) => a.id === estado.config.agente)
  const tecla = teclaDeAbrirOS(agente)
  const recolhida = (rodando || recolher) && !focado && texto === '' && skill === undefined
  const conversa = skill?.modo === 'conversa'
  const vazio = texto.trim() === '' && skill === undefined
  // travada: a OS está na bancada e não há outro serviço escrito
  const travada = tecla.tipo === 'mandar' && rodando && vazio
  // serviço em branco não sai (a ferramenta de conversa sai: quem pergunta é ela, na conversa aqui embaixo)
  const semTexto = texto.trim() === '' && !conversa

  const mandar = () => {
    if (tecla.tipo === 'resolver') {
      enviar(tecla.mensagem)
      return
    }
    if (tecla.tipo === 'verificando') return
    if (semTexto) {
      campo.current?.focus()
      return
    }
    // a ferramenta de conversa também vai por `rodar`: o host abre a conversa com o que a pessoa escreveu
    enviar(skill ? { tipo: 'rodar', skill: skill.nome, pedido: texto.trim() } : { tipo: 'rodar', pedido: texto.trim() })
    aoMandar?.()
    if (!movimentoReduzido() && texto.trim()) {
      setMandado({ texto: texto.trim(), vez: Date.now() })
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setMandado(null), sobeMs())
    }
    setTexto('')
    aoTirarSkill()
  }

  // no painel estreito, "Entrar no Claude pra abrir a OS" vira "Entrar no Claude" (o recado diz o resto)
  const rotuloResolver = tecla.tipo === 'resolver' ? (estreito ? tecla.rotulo.replace(/ pra abrir a OS$/, '') : tecla.rotulo) : ''
  const rotuloTecla =
    tecla.tipo === 'resolver' ? rotuloResolver : tecla.tipo === 'verificando' ? tecla.rotulo : conversa ? 'Conversar' : 'Abrir OS'
  const situacao = agente ? situacaoDoAgente(agente) : undefined
  const temTexto = texto.trim() !== ''
  // conferindo a conta: o aparelho e a fala do Mazy já dizem isso; a estação só trava a tecla
  const recado =
    tecla.tipo === 'verificando'
      ? null
      : situacao === 'sem-cli' && agente
        ? temTexto
          ? `O serviço fica escrito aqui até o ${programaDe(agente)} ficar pronto.`
          : null // a fala do Mazy, logo acima, já diz o que é o programa
        : situacao === 'desconectado' && agente
          ? temTexto
            ? 'O serviço fica escrito aqui enquanto você entra.'
            : `Entra com a conta que você já tem no ${agente.marca}.`
          : conversa
            ? 'Essa ferramenta é de conversa: abre uma conversa aqui embaixo e o motor pergunta antes.'
            : null
  const casa = estado.workspace.nome ?? 'Seu negócio'
  const placeholder = recolhida
    ? estreito
      ? 'pode trazer o próximo'
      : 'o próximo serviço já pode vir'
    : skill?.exemplo
      ? `Conta o que precisa. Ex.: ${skill.exemplo}…`
      : 'Um carrossel, um e-mail, um anúncio…'
  // ⌘ Enter (Ctrl Enter fora do Mac) abre a OS; Enter quebra a linha. A dica fica gravada na tecla.
  const mac = estado.ambiente.plataforma === 'mac'
  const comAtalho = tecla.tipo === 'mandar' && !travada

  return (
    <form
      className={cx('mz-abrir', recolhida && 'mz-abrir--recolhida', focado && 'mz-abrir--focado', mandado && 'mz-abrir--mandando')}
      aria-label={`Abrir a OS ${textoDaOS(numero)}`}
      onSubmit={(e) => {
        e.preventDefault()
        mandar()
      }}
      onFocus={() => {
        setFocado(true)
        aoFocar?.(true)
      }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setFocado(false)
        aoFocar?.(false)
      }}
    >
      <header className="mz-abrir__plaqueta" ref={plaqueta}>
        <span className={cx('mz-abrir__casa', casa.length > 18 && 'mz-abrir__casa--longa')} title={casa}>
          {casa}
        </span>
        <span className="mz-abrir__numero">
          <span className="mz-so-leitor">Próxima: OS {textoDaOS(numero)}</span>
          <span className="mz-abrir__os" aria-hidden>
            OS
          </span>
          <span className="mz-abrir__digitos" ref={digitos} aria-hidden>
            {textoDaOS(numero)}
          </span>
        </span>
      </header>
      {estado.workspace.foco && (
        <p className="mz-abrir__foco">
          <span className="mz-abrir__rotulo">Foco do negócio</span>
          {estado.workspace.foco.replace(/\.?$/, '.')}
        </p>
      )}
      <div className="mz-abrir__pedido">
        <label className="mz-abrir__pergunta" htmlFor="mz-pedido">
          Qual é o serviço?
        </label>
        {skill && (
          <p className="mz-abrir__ferramenta">
            <Emblema skill={skill.nome} tamanho={18} className="mz-emblema" />
            <span>
              <span className="mz-so-leitor">Ferramenta: </span>
              {skill.rotulo}
            </span>
            <BotaoIcone icone="fechar" rotulo={`Guardar ${skill.rotulo} de volta na gaveta`} onClick={aoTirarSkill} />
          </p>
        )}
        <div className="mz-poco mz-abrir__poco">
          <textarea
            ref={campo}
            id="mz-pedido"
            className="mz-poco__campo mz-abrir__campo"
            rows={recolhida ? 1 : 3}
            value={texto}
            placeholder={placeholder}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (skill && e.key === 'Backspace' && texto === '') {
                e.preventDefault()
                aoTirarSkill()
                return
              }
              if (ehMandar(e)) {
                e.preventDefault()
                mandar()
              }
            }}
          />
          {mandado && (
            <p key={mandado.vez} className="mz-abrir__mandado" aria-hidden>
              {mandado.texto}
            </p>
          )}
        </div>
      </div>
      <footer className={cx('mz-abrir__pe', tecla.tipo !== 'mandar' && 'mz-abrir__pe--resolver', tecla.tipo === 'verificando' && 'mz-abrir__pe--conferindo')}>
        <QuemFaz estado={estado} />
        <span className={cx('mz-abrir__acionar', comAtalho && 'mz-abrir__acionar--com-atalho')}>
          <Tecla
            type="submit"
            rotulo={rotuloTecla}
            icone={tecla.tipo === 'resolver' ? 'entrar' : undefined}
            cor="acao"
            travada={travada}
            ocupada={tecla.tipo === 'verificando'}
            aria-keyshortcuts={tecla.tipo === 'mandar' ? (mac ? 'Meta+Enter' : 'Control+Enter') : undefined}
          />
          {comAtalho && (
            <kbd className="mz-abrir__atalho" aria-hidden title={`${mac ? '⌘' : 'Ctrl'} + Enter abre a OS; Enter pula a linha`}>
              {mac ? '⌘' : 'Ctrl'}
              <span>↵</span>
            </kbd>
          )}
        </span>
      </footer>
      {recado && <p className={cx('mz-abrir__recado', tecla.tipo === 'resolver' && 'mz-abrir__recado--falta')}>{recado}</p>}
    </form>
  )
}

/** A plaqueta da OS pequena do console: o pedido aberto, no cabeçalho, com o carimbo quando saiu. */
export function AbrirOSPequena({ execucao: e, estado }: { execucao: Execucao; estado: Estado }) {
  const [inteira, setInteira] = useState(false)
  const numero = textoDaOSDe(e, estado.execucoes)
  const marca = estado.agentes.find((a) => a.id === e.agente)?.marca ?? e.agente
  const skill = estado.skills.find((s) => s.nome === e.skill)
  const pedido = e.pedido.trim() || (skill ? `${skill.rotulo}, da gaveta de ferramentas` : 'Serviço sem descrição')
  // a continuação ganha número novo: a plaqueta diz de qual conversa ela vem
  const anterior = e.continuaDe !== undefined ? estado.execucoes.find((x) => x.id === e.continuaDe) : undefined
  return (
    <article className="mz-abrir-p" aria-current="true" aria-label={`OS ${numero}, aberta`}>
      <div>
        <p className="mz-abrir-p__linha">
          <span className="mz-abrir-p__numero"><small>OS</small>{numero}</span>
          <span className="mz-abrir-p__casa">{estado.workspace.nome ?? 'Seu negócio'}</span>
          <span className="mz-abrir-p__quem">
            motor {marca}, {quandoFoi(e.inicio, Date.now())}
            {anterior && `, continua a OS ${textoDaOSDe(anterior, estado.execucoes)}`}
          </span>
        </p>
        <button type="button" className="mz-abrir-p__pedido" aria-expanded={inteira} title={inteira ? undefined : pedido} onClick={() => setInteira(!inteira)}>
          {pedido}
        </button>
      </div>
      {/* o estado da OS: lâmpada e uma palavra pequena (sem selo com data) */}
      <span className="mz-abrir-p__estado" data-estado={e.estado}>
        <i className="mz-abrir-p__lampada" aria-hidden />
        {e.estado === 'rodando' ? 'na bancada' : e.estado === 'ok' ? 'pronta' : e.estado === 'erro' ? 'pane' : 'parada'}
      </span>
    </article>
  )
}
