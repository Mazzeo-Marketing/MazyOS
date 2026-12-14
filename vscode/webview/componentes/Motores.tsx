// Os motores (dono: motores). O rack da parede da oficina: dois montantes de aço furado e, entre
// eles, uma gaveta por motor (Claude, GPT, Antigravity), sempre na mesma ordem, como num rack de
// verdade. A frente de cada gaveta tem a marca do motor, o nome estampado, a lâmpada da conta e a
// alavanca, que é o único controle de "Usar este": pra cima, o motor está em uso; pra baixo, não.
// A gaveta do motor em uso está puxada pra fora do rack (o tampo dela aparece, a frente fica mais
// perto e mais clara, as orelhas soltam do montante) e mostra a plaqueta de dados, que é a bandeja
// da gaveta puxada, embaixo da frente (fundo de aço, laterais, parede de trás): conta, plano,
// modelo, sair, usar uma chave e, no fim, os detalhes do programa recolhidos. Quem não está em uso
// e falta alguma coisa mostra, na própria frente, a tecla que resolve.
// No pé do mesmo rack, o painel de comando: as regras da oficina, duas chaves de alavanca.
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { AgenteId, AgenteInfo, Estado } from '../../src/shared/protocolo'
import { programaDe, situacaoDoAgente, type Situacao } from '../oficina'
import { Cracha, Icone } from '../emblemas'
import { enviar } from '../ponte'
import { BotaoCopiar, BotaoTexto, SoLeitor, Tecla, cx } from './Pecas'
import { curva, movimentoReduzido, tempo } from '../util'

/** O estado em palavras, ao lado da lâmpada. */
const ESTADO: Record<Situacao, string> = {
  conectado: 'Ligado',
  chave: 'Ligado por chave',
  desconectado: 'Falta entrar na conta',
  'sem-cli': 'Falta instalar',
  verificando: 'Conferindo',
}

const pronto = (s: Situacao) => s === 'conectado' || s === 'chave'

/** O rótulo do botão de entrar: o Antigravity entra com a conta Google. */
export function rotuloEntrar(a: AgenteInfo): string {
  return a.id === 'antigravity' ? 'Entrar com o Google' : `Entrar no ${a.marca}`
}

/** A opção "sem modelo escolhido": o motor decide. */
export function rotuloDoPadrao(a: AgenteInfo): string {
  return `O que o ${a.marca} escolher`
}

/** De quem é a chave, em palavras: a empresa que vende o uso da API. */
function donoDaChave(a: AgenteInfo): string {
  return a.id === 'claude' ? 'a Anthropic' : a.id === 'codex' ? 'a OpenAI' : 'o Google'
}

/** O caminho do programa, curto: a pasta de casa vira ~. */
function caminhoCurto(binario: string): string {
  return binario.replace(/^\/(?:Users|home)\/[^/]+/, '~').replace(/^[A-Za-z]:\\Users\\[^\\]+/, '~')
}

/** A cor da lâmpada: verde ligado, laranja conferindo (piscando), vermelho só quando falta. */
function luzDa(s: Situacao): 'verde' | 'laranja' | 'vermelha' {
  return pronto(s) ? 'verde' : s === 'verificando' ? 'laranja' : 'vermelha'
}

/* ───────────────────────── as peças ───────────────────────── */

/** A lâmpada de painel: aro e lente. Acesa na cor do estado. */
function Lampada({ s }: { s: Situacao }) {
  return <span className="mz-lampada-painel" data-luz={luzDa(s)} aria-hidden />
}

/** A chave de alavanca (só o desenho), peça de máquina: o espelho rebaixado, a guarda dos dois
 *  lados (o que impede de virar sem querer), a porca sextavada que prende a bucha, a haste e o pomo
 *  serrilhado onde o dedo pega. */
function Alavanca({ ligada, pequena = false }: { ligada: boolean; pequena?: boolean }) {
  return (
    <span className={cx('mz-alavanca', pequena && 'mz-alavanca--p')} data-ligada={ligada ? '' : undefined} aria-hidden>
      <span className="mz-alavanca__placa" />
      <span className="mz-alavanca__guarda mz-alavanca__guarda--e" />
      <span className="mz-alavanca__guarda mz-alavanca__guarda--d" />
      <span className="mz-alavanca__porca" />
      <span className="mz-alavanca__haste" />
      <span className="mz-alavanca__pomo" />
    </span>
  )
}

/* ───────────────────────── o modelo, na plaqueta de dados ───────────────────────── */

function EscolhaDeModelo({ a }: { a: AgenteInfo }) {
  const [aberto, setAberto] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const id = useId()
  const opcoes: Array<{ id: string | null; rotulo: string }> = [{ id: null, rotulo: rotuloDoPadrao(a) }, ...a.modelos]
  const atual = opcoes.find((m) => m.id === (a.modelo ?? null)) ?? { id: a.modelo, rotulo: a.modelo ?? '' }

  useEffect(() => {
    if (!aberto) return
    lista.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }, [aberto])

  const fechar = () => {
    setAberto(false)
    gatilho.current?.focus()
  }
  const escolher = (m: string | null) => {
    if ((a.modelo ?? null) !== m) enviar({ tipo: 'escolherModelo', agente: a.id, modelo: m })
    fechar()
  }
  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const itens = [...(lista.current?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])]
    const i = itens.indexOf(document.activeElement as HTMLElement)
    const ir = (j: number) => {
      e.preventDefault()
      itens[(j + itens.length) % itens.length]?.focus()
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') ir(i + 1)
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') ir(i - 1)
    else if (e.key === 'Home') ir(0)
    else if (e.key === 'End') ir(itens.length - 1)
    else if (e.key === 'Escape') {
      // fecha a lista, não a gaveta
      e.preventDefault()
      e.stopPropagation()
      fechar()
    }
  }

  return (
    <div className="mz-dados__campo mz-dados__campo--modelo">
      <span className="mz-dados__rotulo" id={`${id}-rotulo`}>
        Modelo
      </span>
      <span className="mz-dados__valor">
        <button
          ref={gatilho}
          type="button"
          className="mz-dados__modelo"
          aria-expanded={aberto}
          aria-controls={aberto ? id : undefined}
          aria-label={`Modelo do ${a.marca}: ${atual.rotulo}. Trocar o modelo`}
          onClick={() => setAberto(!aberto)}
        >
          <span>{atual.rotulo}</span>
          <span className="mz-dados__trocar" aria-hidden>
            {aberto ? 'fechar' : 'trocar'}
            <Icone nome={aberto ? 'acima' : 'abaixo'} className="mz-icone" />
          </span>
        </button>
      </span>
      {aberto && (
        <div className="mz-modelos" role="radiogroup" id={id} aria-label={`Modelo do ${a.marca}`} ref={lista} onKeyDown={teclas}>
          {opcoes.map((m) => {
            const marcado = (a.modelo ?? null) === m.id
            return (
              <button
                key={m.id ?? 'padrao'}
                type="button"
                role="radio"
                aria-checked={marcado}
                tabIndex={marcado ? 0 : -1}
                className="mz-modelos__opcao"
                onClick={() => escolher(m.id)}
              >
                <span className="mz-modelos__marca" aria-hidden />
                <span className="mz-modelos__rotulo">{m.rotulo}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ───────────────────────── a plaqueta de dados do motor em uso ───────────────────────── */

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="mz-dados__campo">
      <dt className="mz-dados__rotulo">{rotulo}</dt>
      <dd className="mz-dados__valor">{children}</dd>
    </div>
  )
}

/** Os detalhes do programa: versão e caminho, recolhidos. Detalhe técnico, não texto principal. */
function Programa({ a }: { a: AgenteInfo }) {
  if (!a.versao && !a.binario) return null
  return (
    <details className="mz-dados__programa">
      <summary>
        <Icone nome="seta" className="mz-icone" />
        Detalhes do programa
      </summary>
      <p>
        {programaDe(a)}
        {a.versao ? `, versão ${a.versao}` : ''}
      </p>
      {a.binario && (
        <p className="mz-dados__caminho" title={a.binario}>
          <bdi>{caminhoCurto(a.binario)}</bdi>
        </p>
      )}
    </details>
  )
}

/** "Usar uma chave", com a linha que diz o que é chave pra quem não é programador. */
function UsarChave({ a }: { a: AgenteInfo }) {
  const id = useId()
  if (!a.aceitaChave) return null
  return (
    <div className="mz-dados__chave">
      <BotaoTexto icone="chave" aria-describedby={id} onClick={() => enviar({ tipo: 'definirChave', agente: a.id })}>
        Usar uma chave
      </BotaoTexto>
      <p className="mz-dados__nota" id={id}>
        Chave é um código que {donoDaChave(a)} te dá pra pagar pelo uso, em vez de um plano por mês. Fica guardada no cofre do editor.
      </p>
    </div>
  )
}

function Dados({ a, s, recolhe = false, sai = false }: { a: AgenteInfo; s: Situacao; recolhe?: boolean; sai?: boolean }) {
  const programa = programaDe(a)
  let corpo: ReactNode
  if (s === 'sem-cli') {
    corpo = (
      <>
        <p className="mz-dados__texto">
          O {programa} não está instalado neste computador. É ele que faz o serviço com a sua conta {a.marca}.
        </p>
        <div className="mz-dados__comando">
          <span className="mz-dados__rotulo">O comando de instalar</span>
          <code>{a.comandoInstalar}</code>
          <BotaoCopiar texto={a.comandoInstalar} rotulo={`Copiar o comando de instalar o ${programa}`} />
        </div>
        <div className="mz-dados__acoes">
          <Tecla rotulo="Instalar aqui embaixo" icone="terminal" cor="acao" tamanho="p" onClick={() => enviar({ tipo: 'instalarAgente', agente: a.id })} />
        </div>
        <p className="mz-dados__nota">Abre uma janela aqui embaixo, no editor, com esse comando. Leva um ou dois minutos; depois é só entrar na conta.</p>
      </>
    )
  } else if (s === 'verificando') {
    corpo = <p className="mz-dados__texto">Perguntando ao {programa} com que conta ele entra. Leva uns segundos.</p>
  } else if (s === 'desconectado') {
    corpo = (
      <>
        <p className="mz-dados__texto">{a.descricao}</p>
        <div className="mz-dados__acoes">
          <Tecla rotulo={rotuloEntrar(a)} icone="entrar" cor="acao" tamanho="p" onClick={() => enviar({ tipo: 'entrar', agente: a.id })} />
        </div>
        {a.id === 'antigravity' && <p className="mz-dados__nota">O login é no navegador: abre uma janela aqui embaixo, no editor, que pede pra você entrar com a conta Google.</p>}
        {a.id !== 'antigravity' && <p className="mz-dados__nota">Abre o login do {a.marca} no navegador. Volta aqui quando terminar.</p>}
        <UsarChave a={a} />
        <Programa a={a} />
      </>
    )
  } else {
    const chave = s === 'chave'
    corpo = (
      <>
        <dl className="mz-dados__grade">
          {chave ? (
            <>
              <Campo rotulo="Conta">{a.auth.detalhe ?? 'Chave de API'}</Campo>
              <Campo rotulo="Paga">por uso, na chave</Campo>
            </>
          ) : (
            <>
              {a.auth.conta && <Campo rotulo="Conta">{a.auth.conta}</Campo>}
              {a.auth.detalhe && <Campo rotulo="Plano">{a.auth.detalhe}</Campo>}
            </>
          )}
        </dl>
        {a.modelos.length > 0 && <EscolhaDeModelo a={a} />}
        {chave ? (
          <>
            <div className="mz-dados__acoes">
              <Tecla rotulo="Tirar a chave" icone="chave" tamanho="p" onClick={() => enviar({ tipo: 'removerChave', agente: a.id })} />
              <BotaoTexto icone="entrar" onClick={() => enviar({ tipo: 'entrar', agente: a.id })}>
                Entrar com a conta
              </BotaoTexto>
            </div>
            <p className="mz-dados__nota">A chave fica no cofre do editor e só vai pro {programa} quando ele roda. Com a conta, o uso entra no seu plano.</p>
          </>
        ) : (
          <>
            <div className="mz-dados__acoes">
              <BotaoTexto icone="sair" onClick={() => enviar({ tipo: 'sair', agente: a.id })}>
                Sair da conta
              </BotaoTexto>
            </div>
            <UsarChave a={a} />
          </>
        )}
        <Programa a={a} />
      </>
    )
  }
  // recolhendo: a plaqueta do motor que saiu de uso volta pra fenda, fora do fluxo, enquanto a
  // gaveta de baixo sobe e a empurra pra dentro (nada de buraco no rack). Saindo: só na troca de
  // motor a plaqueta corre pra fora; quem só abre a gaveta Motores encontra ela já pendurada.
  return (
    <div
      className={cx('mz-dados__fenda', recolhe && 'mz-dados__fenda--recolhe', sai && 'mz-dados__fenda--sai')}
      aria-hidden={recolhe || undefined}
      inert={recolhe || undefined}
    >
      <div className="mz-dados" data-situacao={s}>
        {corpo}
      </div>
    </div>
  )
}

/* ───────────────────────── uma gaveta do rack ───────────────────────── */

function Gaveta({
  a,
  emUso,
  recolhe,
  puxa,
  refGaveta,
}: {
  a: AgenteInfo
  emUso: boolean
  recolhe: boolean
  /** acabou de entrar em uso: a gaveta sai do rack agora (só na troca, não a cada visita) */
  puxa: boolean
  refGaveta: (el: HTMLElement | null) => void
}) {
  const s = situacaoDoAgente(a)
  const idNome = useId()
  const idEstado = useId()
  const programa = programaDe(a)

  // quem não está em uso e falta alguma coisa: a tecla que resolve, na frente
  let resolve: ReactNode = null
  if (!emUso) {
    if (s === 'desconectado')
      resolve = <Tecla rotulo="Entrar" icone="entrar" tamanho="p" aria-label={rotuloEntrar(a)} onClick={() => enviar({ tipo: 'entrar', agente: a.id })} />
    else if (s === 'sem-cli')
      resolve = <Tecla rotulo="Instalar" icone="terminal" tamanho="p" aria-label={`Instalar o ${programa} aqui embaixo, no editor`} onClick={() => enviar({ tipo: 'instalarAgente', agente: a.id })} />
  }

  const visivel = emUso ? 'Em uso' : 'Usar este'
  return (
    <section
      ref={refGaveta}
      className={cx('mz-gaveta', `mz-gaveta--${s}`, emUso && 'mz-gaveta--em-uso', emUso && puxa && 'mz-gaveta--puxa')}
      aria-labelledby={idNome}
      data-agente={a.id}
    >
      {/* o tampo da gaveta puxada, visto de cima: só aparece quando ela sai do rack */}
      {emUso && <span className="mz-gaveta__tampo" aria-hidden />}
      <div className="mz-gaveta__frente">
        <span className="mz-gaveta__orelha mz-gaveta__orelha--e" aria-hidden />
        <span className="mz-gaveta__orelha mz-gaveta__orelha--d" aria-hidden />
        <Cracha agente={a.id} estado={s === 'sem-cli' ? 'vago' : pronto(s) ? 'ativo' : 'apagado'} tamanho={30} className="mz-gaveta__marca" />
        <div className="mz-gaveta__quem">
          <h3 className="mz-gaveta__nome" id={idNome}>
            <span className="mz-so-leitor">Motor </span>
            {a.marca}
          </h3>
          <p className="mz-gaveta__estado" id={idEstado}>
            <Lampada s={s} />
            <span>{ESTADO[s]}</span>
          </p>
          {resolve && <div className="mz-gaveta__resolve">{resolve}</div>}
        </div>
        <button
          type="button"
          role="radio"
          aria-checked={emUso}
          aria-label={`${visivel}: motor ${a.marca}`}
          aria-describedby={idEstado}
          tabIndex={emUso ? 0 : -1}
          className="mz-gaveta__alavanca"
          data-agente={a.id}
          onClick={() => {
            if (!emUso) enviar({ tipo: 'escolherAgente', agente: a.id })
          }}
        >
          {/* "em uso" nunca quebra; "usar este" pode descer em duas linhas no estreito */}
          <span className="mz-gaveta__gravado">
            {emUso ? (
              'em uso'
            ) : (
              <>
                <span>usar</span> <span>este</span>
              </>
            )}
          </span>
          <Alavanca ligada={emUso} />
        </button>
      </div>
      {emUso && <Dados a={a} s={s} sai={puxa} />}
      {!emUso && recolhe && <Dados a={a} s={s} recolhe />}
    </section>
  )
}

/* ───────────────────────── as regras da oficina ───────────────────────── */

function Regra({ rotulo, ligado, aoTrocar, explicaLigado, explicaDesligado }: { rotulo: string; ligado: boolean; aoTrocar: (v: boolean) => void; explicaLigado: string; explicaDesligado: string }) {
  const id = useId()
  return (
    <div className="mz-regra">
      <button type="button" role="switch" aria-checked={ligado} aria-describedby={id} className="mz-regra__chave" onClick={() => aoTrocar(!ligado)}>
        <span className="mz-regra__posicoes" aria-hidden>
          <span className="mz-regra__posicao" data-ativa={ligado ? '' : undefined}>
            sim
          </span>
          <Alavanca ligada={ligado} pequena />
          <span className="mz-regra__posicao" data-ativa={ligado ? undefined : ''}>
            não
          </span>
        </span>
        <span className="mz-regra__rotulo">{rotulo}</span>
      </button>
      <p className="mz-regra__explica" id={id}>
        {ligado ? explicaLigado : explicaDesligado}
      </p>
    </div>
  )
}

/* ───────────────────────── o lugar ───────────────────────── */

const ORDEM: AgenteId[] = ['claude', 'codex', 'antigravity']

const reduzido = movimentoReduzido

export function Motores({ estado }: { estado: Estado }) {
  const naVez = estado.config.agente
  const anterior = useRef(naVez)
  const anunciado = useRef<string | null>(null)
  const [anuncio, setAnuncio] = useState('')
  const [recolhendo, setRecolhendo] = useState<AgenteId | null>(null)
  const [puxada, setPuxada] = useState<AgenteId | null>(null)
  const pecas = useRef(new Map<string, HTMLElement>())
  const posicoes = useRef(new Map<string, number>())
  const rack = useRef<HTMLDivElement>(null)

  const agentes = [...estado.agentes].sort((x, y) => ORDEM.indexOf(x.id) - ORDEM.indexOf(y.id))
  const conferindo = agentes.some((a) => situacaoDoAgente(a) === 'verificando')
  const assinatura = naVez + agentes.map((a) => situacaoDoAgente(a)).join()

  // trocou o motor em uso: a plaqueta do que saiu recolhe (antes de pintar, sem quadro com buraco)
  useLayoutEffect(() => {
    if (anterior.current === naVez) return
    const saiu = anterior.current
    anterior.current = naVez
    if (!reduzido()) {
      setRecolhendo(saiu)
      setPuxada(naVez)
    }
  }, [naVez])

  useEffect(() => {
    if (!recolhendo && !puxada) return
    const t = window.setTimeout(() => {
      setRecolhendo(null)
      setPuxada(null)
    }, 420)
    return () => window.clearTimeout(t)
  }, [recolhendo, puxada])

  // e o leitor de tela ouve uma linha
  useEffect(() => {
    const a = estado.agentes.find((x) => x.id === naVez)
    if (a && anunciado.current !== naVez) {
      if (anunciado.current) setAnuncio(`Agora quem faz o serviço é o motor ${a.marca}.`)
      anunciado.current = naVez
    }
  }, [naVez, estado.agentes])

  // a plaqueta de dados entra e sai: o que está embaixo desliza até o lugar novo (FLIP, só transform)
  useLayoutEffect(() => {
    const antes = posicoes.current
    const agora = new Map<string, number>()
    for (const [chave, el] of pecas.current) agora.set(chave, el.offsetTop)
    if (antes.size && !reduzido()) {
      for (const [chave, el] of pecas.current) {
        const de = antes.get(chave)
        const para = agora.get(chave)
        if (de === undefined || para === undefined || de === para) continue
        el.animate([{ transform: `translateY(${de - para}px)` }, { transform: 'none' }], {
          duration: tempo('media', 360),
          easing: curva('sai'),
        })
      }
    }
    posicoes.current = agora
  }, [assinatura])

  const guardar = (chave: string) => (el: HTMLElement | null) => {
    if (el) pecas.current.set(chave, el)
    else pecas.current.delete(chave)
  }

  // as alavancas são um grupo só: setas andam entre elas e põem o motor em uso
  const teclas = (e: KeyboardEvent<HTMLDivElement>) => {
    const alvo = e.target as HTMLElement
    if (!alvo.classList.contains('mz-gaveta__alavanca')) return
    const passo = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    const itens = [...(rack.current?.querySelectorAll<HTMLElement>('.mz-gaveta__alavanca') ?? [])]
    let j = -1
    if (passo) j = (itens.indexOf(alvo) + passo + itens.length) % itens.length
    else if (e.key === 'Home') j = 0
    else if (e.key === 'End') j = itens.length - 1
    if (j < 0) return
    e.preventDefault()
    const proxima = itens[j]
    const id = proxima?.dataset.agente as AgenteId | undefined
    proxima?.focus()
    if (id && id !== naVez) enviar({ tipo: 'escolherAgente', agente: id })
  }

  return (
    <div className="mz-motores">
      {/* o rack inteiro: os montantes vão do teto ao pé; em cima as gavetas dos motores, no fim o
          painel de comando com as regras da oficina, aparafusado nos mesmos montantes */}
      <div className="mz-rack">
        <span className="mz-rack__montante mz-rack__montante--e" aria-hidden />
        <span className="mz-rack__montante mz-rack__montante--d" aria-hidden />
        <div className="mz-rack__motores" role="radiogroup" aria-label="Motor que faz o serviço" aria-busy={conferindo || undefined} ref={rack} onKeyDown={teclas}>
          {agentes.map((a) => (
            <Gaveta key={a.id} a={a} emUso={a.id === naVez} recolhe={a.id === recolhendo} puxa={a.id === puxada} refGaveta={guardar(a.id)} />
          ))}
        </div>

        <section className="mz-regras" aria-labelledby="mz-regras-titulo" ref={guardar('regras')}>
          <span className="mz-gaveta__orelha mz-gaveta__orelha--e" aria-hidden />
          <span className="mz-gaveta__orelha mz-gaveta__orelha--d" aria-hidden />
          <h3 className="mz-regras__titulo" id="mz-regras-titulo">
            Regras da oficina
          </h3>
          <Regra
            rotulo="Abrir o console quando uma OS começa"
            ligado={estado.config.abrirConsoleAoRodar}
            aoTrocar={(v) => enviar({ tipo: 'configurar', chave: 'abrirConsoleAoRodar', valor: v })}
            explicaLigado="O console abre do lado e você acompanha a leitura da máquina."
            explicaDesligado="Você segue no painel. O leitor de OS mostra o andamento e chama a OS no fim."
          />
          <Regra
            rotulo="Deixar o motor rodar comando sem perguntar"
            ligado={estado.config.permissoes === 'tudo'}
            aoTrocar={(v) => enviar({ tipo: 'configurar', chave: 'permissoes', valor: v ? 'tudo' : 'edicoes' })}
            explicaLigado="Ele roda o que precisar, sem pedir licença. Deixa ligado só numa pasta em que você confia."
            explicaDesligado="Ele lê e edita os arquivos desta pasta. Comando que pediria licença fica de fora."
          />
        </section>
      </div>
      <SoLeitor role="status">{anuncio}</SoLeitor>
    </div>
  )
}
