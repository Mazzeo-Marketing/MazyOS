// As ferramentas: o gaveteiro de rolar da oficina. Cinco gavetas (os cinco grupos), uma em cima
// da outra, cada uma com a frente de chapa, o puxador de barra, o número estampado e a etiqueta
// no porta-etiqueta. Puxar a gaveta abre a espuma: cada ferramenta deitada no bolso recortado no
// contorno dela (com o rebaixo do dedo), o nome e o que faz. Só a exceção leva marca: "conversa".
// "Na hora" é o padrão e não se marca (o tampo explica a marca numa linha).
// - Ferramenta "na hora": sai do bolso, volta pra bancada com ela na OS (Painel) e o campo à mão.
// - Ferramenta "conversa": abre por baixo dela a chapa que explica (abre uma conversa aqui embaixo, o motor
//   pergunta antes) e a tecla. O que a pessoa já escreveu no campo de abrir OS fica onde está.
// - Ferramenta na bancada: o bolso vazio com o contorno aceso em laranja e o número da OS.
// Teclado: "/" ou qualquer letra vai pra busca; setas andam pelas frentes e pelas ferramentas;
// Enter puxa a gaveta ou escolhe; Esc limpa a busca, fecha a chapa e, por fim, fecha o lugar
// (LugarAberto).
// Movimento: abrir e fechar a gaveta é FLIP medido (só transform): a espuma desce de trás da frente
// e o que está embaixo desce junto; ao fechar, sobe tudo e só então a gaveta sai do layout.
import { flushSync } from 'react-dom'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Estado, Execucao, Grupo, Skill } from '../../src/shared/protocolo'
import { GRUPOS } from '../../src/shared/protocolo'
import { ferramentaCasaComABusca, teclaDeAbrirOS, textoDaOSDe } from '../oficina'
import { Recorte } from '../emblemas'
import { aplicar, useGuardado } from '../estado'
import { enviar, guardar, lerGuardado } from '../ponte'
import { movimentoReduzido, useLargura } from '../util'
import { BotaoIcone, BotaoTexto, SoLeitor, Tecla, cx } from './Pecas'

/** A ordem das gavetas, de cima pra baixo: o que mais se usa fica na altura da mão. */
const ORDEM: readonly Grupo[] = ['conteudo', 'ads', 'prospeccao', 'producao', 'dia-a-dia']

/** Sem acento e em minúscula, letra por letra (o índice bate com o texto original). */
function semAcento(texto: string): string {
  return [...texto].map((c) => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().charAt(0) || c).join('')
}

/** O texto com o termo da busca marcado (sem ligar pra acento). */
function marcado(texto: string, termo: string): ReactNode {
  if (!termo) return texto
  const i = semAcento(texto).indexOf(termo)
  if (i < 0) return texto
  return (
    <>
      {texto.slice(0, i)}
      <mark className="mz-ferramentas__achado">{texto.slice(i, i + termo.length)}</mark>
      {texto.slice(i + termo.length)}
    </>
  )
}

/**
 * Volta pro campo de abrir OS com o texto da busca, sem jogar fora o que a pessoa já tinha
 * escrito: campo vazio recebe o texto; campo com texto ganha o da busca numa linha nova.
 */
function irPraAbrirOS(texto?: string): void {
  const novo = texto?.trim()
  if (novo) {
    const antes = lerGuardado<string>('rascunho', '').trim()
    if (!antes) guardar('rascunho', novo)
    else if (!semAcento(antes).includes(semAcento(novo))) guardar('rascunho', `${antes}\n${novo}`)
  }
  aplicar({ tipo: 'foco', alvo: 'pedido' })
}

const ehLetra = (e: KeyboardEvent) => e.key.length === 1 && e.key !== ' ' && e.key !== '/' && !e.metaKey && !e.ctrlKey && !e.altKey

/** O tempo e a curva dos tokens (o movimento da casa mora em tokens.css). */
function tempoDaCasa(nome: string, padrao: number): number {
  const v = getComputedStyle(document.body).getPropertyValue(nome).trim()
  const n = parseFloat(v)
  if (!Number.isFinite(n)) return padrao
  return v.endsWith('ms') ? n : v.endsWith('s') ? n * 1000 : n
}
const curvaDaCasa = (nome: string) => getComputedStyle(document.body).getPropertyValue(nome).trim() || 'ease-out'
const semMovimento = movimentoReduzido

export function Ferramentas({ estado, aoEscolher }: { estado: Estado; aoEscolher: (skill: Skill) => void }) {
  const [busca, setBusca] = useState('')
  const [dobra, setDobra] = useState<string | null>(null)
  const [saindo, setSaindo] = useState<string | null>(null)
  const [guardadas, setGuardadas] = useGuardado<Grupo[]>('gavetas', ['conteudo'])
  const [ativo, setAtivo] = useState<string | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  const alvos = useRef(new Map<string, HTMLButtonElement>())
  const gavetas = useRef(new Map<Grupo, HTMLElement>())
  const pe = useRef<HTMLDivElement>(null)
  const antes = useRef<{ tops: Map<Element, number>; abriu: Grupo | null } | null>(null)
  const movendo = useRef(false)

  const termo = semAcento(busca.trim())
  const lista = useMemo(() => (termo ? estado.skills.filter((s) => ferramentaCasaComABusca(s, busca, GRUPOS[s.grupo])) : estado.skills), [estado.skills, termo, busca])
  const naBancada = useMemo(() => {
    const m = new Map<string, Execucao>()
    for (const e of estado.execucoes) if (e.estado === 'rodando' && e.skill && !m.has(e.skill)) m.set(e.skill, e)
    return m
  }, [estado.execucoes])

  const grupos = ORDEM.filter((g) => estado.skills.some((s) => s.grupo === g)).map((g, i) => ({
    g,
    n: i + 1,
    todas: estado.skills.filter((s) => s.grupo === g),
    achadas: lista.filter((s) => s.grupo === g),
  }))
  // com busca, abrem as gavetas que acharam alguma coisa (e só elas); sem busca, as que a pessoa puxou
  const aberta = (g: Grupo) => (termo ? lista.some((s) => s.grupo === g) : guardadas.includes(g))
  // com busca que achou, só aparecem as gavetas que acharam; sem achar nada, o armário fica fechado
  const vistas = termo && lista.length > 0 ? grupos.filter((x) => x.achadas.length > 0) : grupos

  // a ordem de quem recebe as setas: frente, as ferramentas da gaveta aberta, a próxima frente…
  const ordem: string[] = vistas.flatMap(({ g, achadas }) => [`g:${g}`, ...(aberta(g) ? achadas.map((s) => `f:${s.nome}`) : [])])
  // uma parada de Tab por gaveta aberta: a ferramenta da vez (a última focada) ou a primeira
  const daVez = (g: Grupo, achadas: Skill[]) => (ativo && achadas.some((s) => s.nome === ativo) ? ativo : achadas[0]?.nome)

  const agente = estado.agentes.find((a) => a.id === estado.config.agente)
  const marca = agente?.marca ?? 'Claude'

  // "/" de qualquer lugar do gaveteiro vai pra busca
  useEffect(() => {
    const tecla = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || e.defaultPrevented) return
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA')) return
      e.preventDefault()
      campo.current?.focus()
      campo.current?.select()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  // a chapa de conversa aberta fica à vista
  useEffect(() => {
    if (!dobra) return
    document.getElementById(`mz-dobra-${dobra}`)?.scrollIntoView({ block: 'nearest' })
  }, [dobra])

  /** Tudo o que anda quando uma gaveta abre ou fecha: as gavetas de baixo e o pé do armário. */
  const abaixoDe = (g: Grupo): HTMLElement[] => {
    const i = vistas.findIndex((x) => x.g === g)
    const els = vistas.slice(i + 1).map((x) => gavetas.current.get(x.g)).filter((x): x is HTMLElement => !!x)
    if (pe.current) els.push(pe.current)
    return els
  }

  // abrir: a gaveta já entrou no layout; a espuma desce de trás da frente e o resto desce junto
  useLayoutEffect(() => {
    const a = antes.current
    antes.current = null
    if (!a || !a.abriu) return
    const gaveta = gavetas.current.get(a.abriu)
    // a gaveta puxada lá embaixo sobe pra vista (a frente fica logo abaixo da busca)
    const frente = gaveta?.getBoundingClientRect()
    if (frente && frente.top > window.innerHeight * 0.62) window.scrollBy({ top: frente.top - 96, behavior: semMovimento() ? 'auto' : 'smooth' })
    if (semMovimento()) return
    const d = tempoDaCasa('--mz-d-media', 360)
    const curva = curvaDaCasa('--mz-sai')
    const espuma = gaveta?.querySelector<HTMLElement>('.mz-gfer__bandeja')
    if (espuma) espuma.animate([{ transform: `translateY(-${espuma.offsetHeight}px)` }, { transform: 'none' }], { duration: d, easing: curva })
    for (const [el, top] of a.tops) {
      const delta = top - el.getBoundingClientRect().top
      if (Math.abs(delta) > 0.5) el.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: d, easing: curva })
    }
  })

  const puxar = (g: Grupo) => {
    if (termo || movendo.current) return
    const estava = guardadas.includes(g)
    if (!estava) {
      antes.current = { tops: new Map(abaixoDe(g).map((el) => [el, el.getBoundingClientRect().top])), abriu: g }
      setGuardadas([...guardadas, g])
      return
    }
    // fechar: a espuma sobe pra trás da frente e o de baixo sobe junto; no fim, sai do layout
    const espuma = gavetas.current.get(g)?.querySelector<HTMLElement>('.mz-gfer__bandeja')
    const fechar = () => setGuardadas(guardadas.filter((x) => x !== g))
    if (!espuma || semMovimento()) return fechar()
    const h = espuma.offsetHeight
    const d = tempoDaCasa('--mz-d-media', 360) * 0.8
    const curva = curvaDaCasa('--mz-sai')
    const quadros = [{ transform: 'none' }, { transform: `translateY(-${h}px)` }]
    const anims = [espuma, ...abaixoDe(g)].map((el) => el.animate(quadros, { duration: d, easing: curva, fill: 'forwards' }))
    movendo.current = true
    void (anims[0] as Animation).finished
      .catch(() => undefined)
      .then(() => {
        flushSync(fechar)
        for (const a of anims) a.cancel()
        movendo.current = false
      })
  }

  const focar = (chave: string | undefined) => {
    if (!chave) return
    if (chave.startsWith('f:')) setAtivo(chave.slice(2))
    alvos.current.get(chave)?.focus()
  }

  const escolher = (s: Skill) => {
    if (s.modo === 'conversa') {
      setAtivo(s.nome)
      setDobra((d) => (d === s.nome ? null : s.nome))
      return
    }
    // na hora: a ferramenta sai do bolso e o painel volta pra bancada com ela na OS
    if (semMovimento()) return aoEscolher(s)
    setSaindo(s.nome)
    window.setTimeout(() => aoEscolher(s), tempoDaCasa('--mz-d-curta', 160) + 60)
  }

  const teclaNaLista = (e: KeyboardEvent<HTMLButtonElement>, chave: string) => {
    const i = ordem.indexOf(chave)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      focar(ordem[Math.min(ordem.length - 1, i + 1)])
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (i <= 0) campo.current?.focus()
      else focar(ordem[i - 1])
    } else if (e.key === 'Home') {
      e.preventDefault()
      focar(ordem[0])
    } else if (e.key === 'End') {
      e.preventDefault()
      focar(ordem[ordem.length - 1])
    } else if (e.key === 'Escape' && dobra !== null && chave === `f:${dobra}`) {
      e.preventDefault()
      setDobra(null)
    } else if (ehLetra(e)) {
      // digitou em cima do gaveteiro: a letra vai pra busca
      e.preventDefault()
      setBusca((b) => b + e.key)
      campo.current?.focus()
    }
  }

  const teclaNaBusca = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      focar(ordem.find((c) => c.startsWith('f:')) ?? ordem[0])
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const primeira = termo ? lista.find((s) => ordem.includes(`f:${s.nome}`)) : undefined
      if (primeira) {
        focar(`f:${primeira.nome}`)
        escolher(primeira)
      } else if (busca.trim()) irPraAbrirOS(busca)
    } else if (e.key === 'Escape' && busca) {
      e.preventDefault()
      setBusca('')
    }
  }

  const anuncio = termo ? (lista.length === 0 ? `Nenhuma ferramenta com ${busca.trim()}.` : `${lista.length} ${lista.length === 1 ? 'ferramenta' : 'ferramentas'} com ${busca.trim()}.`) : ''
  const registrar = (chave: string) => (el: HTMLButtonElement | null) => {
    if (el) alvos.current.set(chave, el)
    else alvos.current.delete(chave)
  }

  // a 280 ou menos o exemplo da busca encurta (cortado no meio da palavra não se lê)
  const estreito = useLargura() <= 280
  return (
    <div className="mz-ferramentas-lugar">
      <div className="mz-ferramentas__barra">
        <div className="mz-campo mz-ferramentas__busca">
          <label className="mz-ferramentas__busca-rotulo" htmlFor="mz-ferramentas-busca">
            Achar
          </label>
          <input
            ref={campo}
            id="mz-ferramentas-busca"
            className="mz-ferramentas__busca-texto"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={busca}
            placeholder={estreito ? 'carrossel, e-mail…' : 'carrossel, e-mail, anúncio…'}
            aria-describedby="mz-ferramentas-dica"
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={teclaNaBusca}
          />
          {busca ? (
            <BotaoIcone
              icone="fechar"
              rotulo="Limpar a busca"
              onClick={() => {
                setBusca('')
                campo.current?.focus()
              }}
            />
          ) : (
            <kbd className="mz-ferramentas__atalho" title="A tecla / vem pra cá" aria-hidden>
              /
            </kbd>
          )}
        </div>
        <span id="mz-ferramentas-dica" className="mz-so-leitor">
          Seta pra baixo vai pras ferramentas. Enter pega a primeira.
        </span>
      </div>
      <SoLeitor role="status">{anuncio}</SoLeitor>

      {estado.skills.length === 0 ? (
        <div className="mz-ferramentas__vazio">
          <p className="mz-ferramentas__vazio-titulo">O gaveteiro veio vazio.</p>
          <p>A extensão não achou as ferramentas do MazyOS. Reinstalar a extensão traz elas de volta. Enquanto isso, o Mazy faz o serviço do seu jeito.</p>
          <Tecla rotulo="Descrever o serviço" icone="mandar" onClick={() => irPraAbrirOS()} />
        </div>
      ) : (
        <>
          {termo && lista.length === 0 && (
            <div className="mz-ferramentas__vazio" role="group" aria-label="Nenhuma ferramenta achada">
              <p className="mz-ferramentas__vazio-titulo">Nenhuma ferramenta com “{busca.trim()}”.</p>
              <p>Sem ferramenta também sai serviço: o Mazy abre uma OS avulsa com o que você descrever.</p>
              <Tecla rotulo="Abrir OS avulsa com isso" icone="mandar" cor="acao" onClick={() => irPraAbrirOS(busca)} />
            </div>
          )}

          <div className="mz-ferramentas" role="group" aria-label={`Gaveteiro de ferramentas: ${estado.skills.length} ferramentas em ${grupos.length} gavetas`}>
            {/* o tampo do armário: sem busca, a linha que explica a única marca das ferramentas
                (conversa); "na hora" é o padrão e não se marca */}
            <div className={cx('mz-ferramentas__tampo', termo && 'mz-ferramentas__tampo--busca')}>
              {termo ? (
                <p className="mz-ferramentas__tampo-titulo">{lista.length ? `Achou em ${vistas.length} ${vistas.length === 1 ? 'gaveta' : 'gavetas'}` : 'Nada nas gavetas'}</p>
              ) : (
                <p className="mz-ferramentas__legenda">
                  <span className="mz-modo" data-modo="conversa">
                    conversa
                  </span>{' '}
                  abre uma conversa aqui embaixo e o motor pergunta antes. As outras vão na hora pra bancada.
                </p>
              )}
            </div>

            {vistas.map(({ g, n, todas, achadas }) => {
              const aberto = aberta(g)
              const emUso = todas.find((s) => naBancada.has(s.nome))
              const idEspuma = `mz-espuma-${g}`
              const conta = termo && lista.length > 0 ? `${achadas.length} de ${todas.length}` : `${todas.length} ${todas.length === 1 ? 'ferramenta' : 'ferramentas'}`
              return (
                <section
                  key={g}
                  ref={(el) => {
                    if (el) gavetas.current.set(g, el)
                    else gavetas.current.delete(g)
                  }}
                  className={cx('mz-gfer', aberto && 'mz-gfer--aberta')}
                  // a gaveta funda guarda muitas ferramentas; a rasa, poucas (como num gaveteiro de verdade)
                  data-fundo={todas.length >= 4 ? 'funda' : 'rasa'}
                  aria-labelledby={`mz-gfer-${g}`}
                >
                  <h3 className="mz-gfer__cabeca">
                    <button
                      ref={registrar(`g:${g}`)}
                      type="button"
                      id={`mz-gfer-${g}`}
                      className="mz-gfer__frente"
                      aria-expanded={aberto}
                      aria-controls={aberto ? idEspuma : undefined}
                      aria-disabled={termo !== '' || undefined}
                      aria-label={`Gaveta ${n}, ${GRUPOS[g]}: ${conta}${emUso ? `, ${emUso.rotulo} na bancada` : ''}`}
                      onClick={() => puxar(g)}
                      onKeyDown={(e) => teclaNaLista(e, `g:${g}`)}
                    >
                      <span className="mz-gfer__puxador" aria-hidden />
                      <span className="mz-gfer__n" aria-hidden>
                        {n}
                      </span>
                      <span className="mz-gfer__porta-etiqueta" aria-hidden>
                        <span className="mz-gfer__etiqueta">{GRUPOS[g]}</span>
                      </span>
                      {!emUso && (
                        <span className="mz-gfer__conta" aria-hidden>
                          <b>{termo && lista.length > 0 ? `${achadas.length} de ${todas.length}` : todas.length}</b>
                          {todas.length === 1 && !termo ? ' ferramenta' : ' ferramentas'}
                        </span>
                      )}
                      {emUso && (
                        <span className="mz-gfer__uso" aria-hidden>
                          <i className="mz-gfer__lampada" />
                          {emUso.rotulo} na bancada
                        </span>
                      )}
                    </button>
                  </h3>
                  {aberto && (
                    <div className="mz-gfer__caixa">
                      <div className="mz-gfer__bandeja">
                      <div className="mz-gfer__gaveta">
                      <ul className="mz-gfer__espuma" id={idEspuma} aria-label={`Ferramentas da gaveta ${n}`}>
                        {achadas.map((s) => {
                          const os = naBancada.get(s.nome)
                          const numero = os ? textoDaOSDe(os, estado.execucoes) : ''
                          const conversa = s.modo === 'conversa'
                          const comDobra = conversa && dobra === s.nome
                          const modo = conversa ? 'conversa' : 'na hora'
                          return (
                            <li
                              key={s.nome}
                              className={cx('mz-ferramenta', os && 'mz-ferramenta--na-bancada', comDobra && 'mz-ferramenta--aberta', saindo === s.nome && 'mz-ferramenta--saindo')}
                            >
                              <button
                                ref={registrar(`f:${s.nome}`)}
                                type="button"
                                className="mz-ferramenta__botao"
                                tabIndex={s.nome === daVez(g, achadas) ? 0 : -1}
                                aria-expanded={conversa ? comDobra : undefined}
                                aria-controls={comDobra ? `mz-dobra-${s.nome}` : undefined}
                                aria-label={`${s.rotulo}, ${modo}${os ? `, na bancada na OS ${numero}` : ''}. ${s.descricao}${conversa ? ' Explica antes de abrir.' : ' Leva pra OS.'}`}
                                onFocus={() => setAtivo(s.nome)}
                                onKeyDown={(e) => teclaNaLista(e, `f:${s.nome}`)}
                                onClick={() => escolher(s)}
                              >
                                <span className="mz-ferramenta__bolso" aria-hidden>
                                  <Recorte skill={s.nome} vazio={!!os} className="mz-ferramenta__recorte" />
                                </span>
                                <span className="mz-ferramenta__nome">{marcado(s.rotulo, termo)}</span>
                                {conversa && (
                                  <span className="mz-modo mz-ferramenta__modo" data-modo="conversa" aria-hidden>
                                    conversa
                                  </span>
                                )}
                                <span className="mz-ferramenta__desc">{marcado(s.descricao, termo)}</span>
                                {os && (
                                  <span className="mz-ferramenta__numero">
                                    Na bancada, na <b>OS {numero}</b>
                                  </span>
                                )}
                              </button>
                              {comDobra && (
                                <Dobra
                                  skill={s}
                                  marca={marca}
                                  estado={estado}
                                  aoFechar={() => {
                                    setDobra(null)
                                    alvos.current.get(`f:${s.nome}`)?.focus()
                                  }}
                                />
                              )}
                            </li>
                          )
                        })}
                      </ul>
                      </div>
                      </div>
                    </div>
                  )}
                </section>
              )
            })}

            <div className="mz-ferramentas__pe" ref={pe}>
              <span>Não achou?</span>
              <button type="button" className="mz-ferramentas__fora" onClick={() => irPraAbrirOS(busca)}>
                Descreve o serviço e abre uma OS avulsa.
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/** A chapa da ferramenta de conversa: o que vai acontecer e a tecla que abre a conversa. */
function Dobra({ skill, marca, estado, aoFechar }: { skill: Skill; marca: string; estado: Estado; aoFechar: () => void }) {
  const agente = estado.agentes.find((a) => a.id === estado.config.agente)
  const tecla = teclaDeAbrirOS(agente)
  const estreito = useLargura() <= 300
  const temRascunho = lerGuardado<string>('rascunho', '').trim() !== ''
  const rotulo =
    tecla.tipo === 'resolver'
      ? tecla.rotulo.replace(/ pra abrir a OS$/, estreito ? '' : ' pra conversar')
      : tecla.tipo === 'verificando'
        ? tecla.rotulo
        : 'Abrir a conversa'
  return (
    <div
      className="mz-ferramenta__dobra"
      id={`mz-dobra-${skill.nome}`}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        aoFechar()
      }}
    >
      <p>
        Abre uma conversa aqui embaixo, no editor, com o motor {marca} e a ferramenta “{skill.rotulo}” na mão. Ele pergunta antes de fazer;
        você responde por lá.
      </p>
      {temRascunho && <p className="mz-ferramenta__dobra-nota">O que você escreveu em “Qual é o serviço?” continua lá.</p>}
      <div className="mz-ferramenta__dobra-pe">
        <Tecla
          rotulo={rotulo}
          icone={tecla.tipo === 'resolver' ? 'entrar' : tecla.tipo === 'mandar' ? 'terminal' : undefined}
          cor="acao"
          tamanho="p"
          ocupada={tecla.tipo === 'verificando'}
          onClick={() => {
            if (tecla.tipo === 'resolver') enviar(tecla.mensagem)
            else if (tecla.tipo === 'mandar') {
              enviar({ tipo: 'conversar', skill: skill.nome })
              aoFechar()
            }
          }}
        />
        <BotaoTexto onClick={aoFechar}>Agora não</BotaoTexto>
      </div>
    </div>
  )
}
