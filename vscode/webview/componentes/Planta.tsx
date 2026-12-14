// A planta da casa (dono: ferramentas). O que o Mazy sabe do negócio é o projeto da oficina: uma
// prancha de desenho técnico. Malha só na margem; o desenho é área limpa com o quadro, as marcas de
// zona no meio de cada lado e o carimbo técnico no pé (obra, folha, revisão, desenho, conferida).
// A conta fecha: a capa ("O negócio", sem número) e as Folhas 1 a 4, uma por arquivo da memória.
//   Capa: o nome, a cota "3 de 4 folhas desenhadas" com setas, os fatos (cada um com o balão da
//         folha de onde veio, na margem) e o que falta escrever, com o atalho pra folha.
//   Folha: pra que serve, quando foi desenhada, o que o Mazy tira dela e Abrir o arquivo; em
//         branco, a área do desenho marcada "em branco", "Falta escrever: …", a conversa que
//         desenha a folha e, se o arquivo existe, abrir e escrever na mão.
// Em cima, as abas das folhas (setas, Home e End folheiam). No pé, quando foi conferida e Conferir
// de novo. A prancha tem o tamanho do desenho (mais a Lista de folhas, quando cabe na vista): sem
// campo vazio esticado dentro do quadro.
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Estado, MazyosArquivo, MazyosChave, Workspace } from '../../src/shared/protocolo'
import { teclaDeAbrirOS } from '../oficina'
import { enviar } from '../ponte'
import { useAgora, useLargura } from '../util'
import { BotaoTexto, SoLeitor, Tecla, cx } from './Pecas'

const MIN = 60_000
const HORA = 60 * MIN
const DIA = 24 * HORA

/** "há 3 min", "há 2 h", "ontem", "há 9 dias". */
function haQuanto(ms: number, agora: number): string {
  const d = Math.max(0, agora - ms)
  if (d < MIN) return 'agora há pouco'
  if (d < HORA) return `há ${Math.round(d / MIN)} min`
  if (d < DIA) return `há ${Math.round(d / HORA)} h`
  if (d < 2 * DIA) return 'ontem'
  return `há ${Math.floor(d / DIA)} dias`
}

/** A revisão da folha: o dia em que o arquivo mudou ("12/11"). */
function revisao(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

type ChaveFato = keyof Pick<Workspace, 'negocio' | 'foco' | 'tom'> | 'nome'
type Fato = { rotulo: string; chave: ChaveFato; fonte: MazyosChave }

/** Os fatos da capa e de onde cada um vem (memoria.ts do host). */
const FATOS: readonly Fato[] = [
  { rotulo: 'O que é', chave: 'negocio', fonte: 'empresa' },
  { rotulo: 'Tom', chave: 'tom', fonte: 'preferencias' },
  { rotulo: 'Foco do negócio', chave: 'foco', fonte: 'estrategia' },
]

/** Pra que serve cada folha e o que o Mazy tira dela. */
const FOLHA: Record<MazyosChave, { serve: string; usa: string; fatos: ChaveFato[] }> = {
  empresa: { serve: 'Quem é a casa: o nome, o que vende e pra quem.', usa: 'o nome e o que a casa é', fatos: ['nome', 'negocio'] },
  preferencias: { serve: 'Como a casa fala e o que ela não faz de jeito nenhum.', usa: 'o tom de cada texto', fatos: ['tom'] },
  estrategia: { serve: 'Pra onde a casa vai agora e o que vem primeiro.', usa: 'o foco do negócio', fatos: ['foco'] },
  design: { serve: 'As cores, as fontes e o logo da casa.', usa: 'as cores e as fontes do carrossel e das peças', fatos: [] },
}

const ROTULO_FATO: Record<ChaveFato, string> = { nome: 'Nome', negocio: 'O que é', foco: 'Foco do negócio', tom: 'Tom' }

type Situacao = 'escrita' | 'branco' | 'falta'
const situacaoDe = (a: MazyosArquivo): Situacao => (!a.existe ? 'falta' : a.preenchido ? 'escrita' : 'branco')
const PALAVRA: Record<Situacao, string> = { escrita: 'desenhada', branco: 'em branco', falta: 'em branco, ainda não foi criada' }

/** A folga que fica entre o desenho e o carimbo quando a prancha se ajusta ao conteúdo. */
const FOLGA_DO_CAMPO = 24
/** A altura da Lista de folhas antes de ela existir (linha de 24 px mais o título). */
const alturaDaLista = (folhas: number) => folhas * 24 + 26

/**
 * A prancha do tamanho do desenho: cresce até o fim da vista só o que o conteúdo pede (mais a
 * Lista de folhas, quando ela cabe), sem campo vazio esticado dentro do quadro. Mede onde a
 * prancha começa pelo layout (não pela tela: a gaveta pode estar entrando com transform) e quanto
 * do quadro está vazio agora; daí sai a altura natural e se a lista cabe.
 */
function usePranchaNaMedida(folhas: number) {
  const lugar = useRef<HTMLDivElement>(null)
  const folha = useRef<HTMLDivElement>(null)
  const desenho = useRef<HTMLDivElement>(null)
  const carimbo = useRef<HTMLDivElement>(null)
  const [alto, setAlto] = useState<number | undefined>(undefined)
  const [comLista, setComLista] = useState(false)
  useLayoutEffect(() => {
    const medir = () => {
      const l = lugar.current
      const f = folha.current
      const d = desenho.current
      const c = carimbo.current
      if (!l || !f || !d || !c) return
      let topo = 0
      for (let e: HTMLElement | null = l; e; e = e.offsetParent as HTMLElement | null) topo += e.offsetTop
      const vista = Math.max(0, window.innerHeight - topo - 20)
      const lista = f.querySelector<HTMLElement>('.mz-planta__lista')
      const naLista = lista ? lista.offsetHeight : 0
      const campo = Math.max(0, f.clientHeight - d.offsetHeight - naLista - c.offsetHeight)
      // a altura da prancha sem campo vazio e sem a lista
      const base = l.offsetHeight - campo - naLista
      const listaAlta = lista ? naLista : alturaDaLista(folhas)
      const cabe = vista - base >= listaAlta + FOLGA_DO_CAMPO
      const alvo = Math.min(vista, base + (cabe ? listaAlta : 0) + FOLGA_DO_CAMPO)
      if (cabe !== comLista) setComLista(cabe)
      if (alto === undefined || Math.abs(alvo - alto) > 1) setAlto(alvo)
    }
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  })
  return { lugar, folha, desenho, carimbo, alto, comLista }
}

export function Planta({ estado }: { estado: Estado }) {
  const agora = useAgora(30_000)
  const ws = estado.workspace
  const [pagina, setPagina] = useState(0)
  const abas = useRef<Array<HTMLButtonElement | null>>([])
  const total = ws.arquivos.length + 1
  // a lista de folhas (como no conjunto de pranchas) entra só onde ela cabe na vista
  const { lugar, folha, desenho, carimbo, alto, comLista: cabeLista } = usePranchaNaMedida(total)
  const atual = Math.min(pagina, total - 1)
  const desenhadas = ws.arquivos.filter((a) => a.preenchido).length
  // o número da folha: a capa não tem número; Folha 1 a 4 são os quatro arquivos
  const numeroDe = (chave: MazyosChave) => ws.arquivos.findIndex((a) => a.chave === chave) + 1

  const virar = (i: number, focar = true) => {
    const n = (i + total) % total
    setPagina(n)
    if (focar) abas.current[n]?.focus()
  }
  const folhear = (e: KeyboardEvent) => {
    const passo = e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'PageUp' ? -1 : 0
    if (passo !== 0) {
      e.preventDefault()
      virar(atual + passo)
    } else if (e.key === 'Home') {
      e.preventDefault()
      virar(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      virar(total - 1)
    }
  }

  const situacaoCapa: Situacao = ws.nome || ws.negocio || ws.foco || ws.tom ? 'escrita' : 'branco'
  const arquivo = atual > 0 ? ws.arquivos[atual - 1] : undefined
  const tituloDa = (i: number) => (i === 0 ? 'O negócio' : (ws.arquivos[i - 1]?.rotulo ?? ''))
  const s = arquivo ? situacaoDe(arquivo) : situacaoCapa

  return (
    <div className="mz-planta-lugar" ref={lugar} style={alto ? { minHeight: alto } : undefined}>
      <div className="mz-planta__abas" role="tablist" aria-label="Folhas da planta da casa">
        {Array.from({ length: total }, (_, i) => {
          const si = i === 0 ? situacaoCapa : situacaoDe(ws.arquivos[i - 1] as MazyosArquivo)
          return (
            <button
              key={i}
              ref={(el) => {
                abas.current[i] = el
              }}
              type="button"
              role="tab"
              id={`mz-planta-aba-${i}`}
              className="mz-planta__aba"
              data-situacao={si}
              aria-selected={i === atual}
              aria-controls="mz-planta-folha"
              aria-label={i === 0 ? `Capa, ${tituloDa(i)}` : `Folha ${i}, ${tituloDa(i)}, ${PALAVRA[si]}`}
              title={tituloDa(i)}
              tabIndex={i === atual ? 0 : -1}
              onClick={() => virar(i, false)}
              onKeyDown={folhear}
            >
              <span className="mz-planta__aba-topo">
                <span className="mz-planta__aba-num">{i === 0 ? 'Capa' : <><span className="mz-planta__aba-palavra">Folha&nbsp;</span>{i}</>}</span>
                {i > 0 && <span className="mz-planta__lampada" aria-hidden />}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mz-planta" data-situacao={s}>
        <div
          key={atual}
          ref={folha}
          className="mz-planta__folha"
          role="tabpanel"
          id="mz-planta-folha"
          aria-labelledby={`mz-planta-aba-${atual}`}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget) folhear(e)
          }}
        >
          <div className="mz-planta__desenho" ref={desenho}>
            {arquivo ? (
              <FolhaDoArquivo arquivo={arquivo} ws={ws} estado={estado} agora={agora} />
            ) : (
              <Capa ws={ws} estado={estado} desenhadas={desenhadas} numeroDe={numeroDe} aoVirar={(i) => virar(i)} />
            )}
          </div>

          {cabeLista && (
            <table className="mz-planta__lista" aria-hidden>
              <caption>Lista de folhas</caption>
              <tbody>
                {Array.from({ length: total }, (_, i) => {
                  const si = i === 0 ? situacaoCapa : situacaoDe(ws.arquivos[i - 1] as MazyosArquivo)
                  return (
                    <tr key={i} data-atual={i === atual || undefined} data-situacao={si}>
                      <td>{i === 0 ? 'capa' : i}</td>
                      <td>{tituloDa(i)}</td>
                      <td>{i === 0 ? `${desenhadas} de ${ws.arquivos.length}` : si === 'escrita' ? 'desenhada' : 'em branco'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          <div className="mz-planta__carimbo" ref={carimbo}>
            <span className="mz-planta__campo mz-planta__campo--obra">
              <small>obra</small>
              <b>{ws.nome ?? 'A casa'}</b>
            </span>
            <span className="mz-planta__campo">
              <small>folha</small>
              {atual === 0 ? 'capa' : `${atual} de ${total - 1}`}
            </span>
            <span className="mz-planta__campo">
              <small>revisão</small>
              {revisao(arquivo?.mtimeMs ?? ws.lidoEm)}
            </span>
            <span className="mz-planta__campo mz-planta__campo--desenho">
              <small>desenho</small>
              {tituloDa(atual)}
            </span>
            <span className="mz-planta__campo mz-planta__campo--situacao" data-situacao={s}>
              <small>situação</small>
              {atual === 0 ? `${desenhadas} de ${ws.arquivos.length}` : s === 'escrita' ? 'desenhada' : 'em branco'}
            </span>
          </div>
        </div>
      </div>

      <footer className="mz-planta__pe">
        <span className="mz-planta__lida">
          Conferida <time dateTime={new Date(ws.lidoEm).toISOString()}>{haQuanto(ws.lidoEm, agora)}</time>
        </span>
        <Tecla rotulo="Conferir de novo" icone="reler" tamanho="p" onClick={() => enviar({ tipo: 'recarregar' })} />
      </footer>
    </div>
  )
}

/** Um fato na prancha: o rótulo, o texto e, na margem, o balão da folha de onde ele veio. */
function Fato({ rotulo, origem, children, vazio = false }: { rotulo: string; origem?: number; children: ReactNode; vazio?: boolean }) {
  return (
    <div className={cx('mz-planta__fato', vazio && 'mz-planta__fato--vazio')}>
      <dt>
        {origem ? (
          <span className="mz-planta__balao" aria-hidden title={`Da Folha ${origem}`}>
            {origem}
          </span>
        ) : null}
        {rotulo}
        {origem ? <SoLeitor>, da Folha {origem}</SoLeitor> : null}
      </dt>
      <dd>{children}</dd>
    </div>
  )
}

/** A conversa que desenha a planta (a skill "atualizar": o Mazy pergunta e escreve). */
function TeclaDesenhar({ estado }: { estado: Estado }) {
  const estreito = useLargura() <= 300
  const agente = estado.agentes.find((a) => a.id === estado.config.agente)
  const tecla = teclaDeAbrirOS(agente)
  if (!estado.skills.some((sk) => sk.nome === 'atualizar')) return null
  return (
    <Tecla
      rotulo={
        tecla.tipo === 'resolver'
          ? tecla.rotulo.replace(/ pra abrir a OS$/, estreito ? '' : ' pra conversar')
          : tecla.tipo === 'verificando'
            ? tecla.rotulo
            : estreito
              ? 'Desenhar'
              : 'Desenhar conversando'
      }
      icone={tecla.tipo === 'resolver' ? 'entrar' : tecla.tipo === 'mandar' ? 'terminal' : undefined}
      cor="acao"
      tamanho="p"
      ocupada={tecla.tipo === 'verificando'}
      onClick={() => {
        if (tecla.tipo === 'resolver') enviar(tecla.mensagem)
        else if (tecla.tipo === 'mandar') enviar({ tipo: 'conversar', skill: 'atualizar' })
      }}
    />
  )
}

function Capa({ ws, estado, desenhadas, numeroDe, aoVirar }: { ws: Workspace; estado: Estado; desenhadas: number; numeroDe: (c: MazyosChave) => number; aoVirar: (i: number) => void }) {
  const brancas = ws.arquivos.map((a, i) => ({ a, n: i + 1 })).filter(({ a }) => !a.preenchido)
  const nada = !ws.nome && !ws.negocio && !ws.foco && !ws.tom
  const fatos = [...FATOS].sort((x, y) => numeroDe(x.fonte) - numeroDe(y.fonte))
  return (
    <>
      <h3 className={cx('mz-planta__titulo', !ws.nome && 'mz-planta__titulo--sem')}>{ws.nome ?? 'A casa ainda sem nome'}</h3>
      {ws.arquivos.length > 0 && (
        <p className="mz-planta__cota">
          <span>
            {desenhadas} de {ws.arquivos.length} folhas desenhadas
          </span>
        </p>
      )}
      <dl className="mz-planta__fatos">
        {fatos.map((f) => {
          const valor = ws[f.chave as 'negocio' | 'foco' | 'tom']
          const n = numeroDe(f.fonte)
          return (
            <Fato key={f.chave} rotulo={f.rotulo} origem={n > 0 ? n : undefined} vazio={!valor}>
              {valor ? valor.replace(/\.?$/, '.') : <span className="mz-planta__branco">em branco</span>}
            </Fato>
          )
        })}
      </dl>
      {nada ? (
        <div className="mz-planta__falta">
          <p>A planta tá em branco, então o Mazy trabalha sem conhecer a casa. Numa conversa ele conhece o negócio e desenha a planta aqui.</p>
          <div className="mz-planta__acoes">
            <TeclaDesenhar estado={estado} />
          </div>
        </div>
      ) : brancas.length > 0 ? (
        <div className="mz-planta__falta">
          <p className="mz-planta__falta-titulo">Falta escrever:</p>
          <ul>
            {brancas.map(({ a, n }) => (
              <li key={a.chave}>
                <button type="button" className="mz-planta__ir" onClick={() => aoVirar(n)}>
                  <span className="mz-planta__ir-nome">{a.rotulo}</span>
                  <span className="mz-planta__ir-folha">Folha {n}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mz-planta__falta mz-planta__falta--ok">Planta conferida: as quatro folhas desenhadas.</p>
      )}
    </>
  )
}

function FolhaDoArquivo({ arquivo: a, ws, estado, agora }: { arquivo: MazyosArquivo; ws: Workspace; estado: Estado; agora: number }) {
  const sobre = FOLHA[a.chave]
  const s = situacaoDe(a)
  const abrir = (
    <p className="mz-planta__arquivo">
      <BotaoTexto icone="abrir" onClick={() => enviar({ tipo: 'abrirArquivo', caminho: a.caminho, modo: 'ver' })}>
        Abrir a folha
      </BotaoTexto>
      <code className="mz-planta__caminho">{a.caminho}</code>
    </p>
  )
  return (
    <>
      <h3 className="mz-planta__titulo mz-planta__titulo--folha">{a.rotulo}</h3>
      <p className="mz-planta__serve">{sobre.serve}</p>
      {s === 'escrita' ? (
        <>
          <p className="mz-planta__quando">
            Desenhada <time dateTime={new Date(a.mtimeMs).toISOString()}>{haQuanto(a.mtimeMs, agora)}</time>. Daqui o Mazy tira {sobre.usa}.
          </p>
          {sobre.fatos.length > 0 && (
            <dl className="mz-planta__fatos">
              {sobre.fatos.map((f) => {
                const valor = ws[f]
                return (
                  <Fato key={f} rotulo={ROTULO_FATO[f]} vazio={!valor}>
                    {valor ? valor.replace(/\.?$/, f === 'nome' ? '' : '.') : <span className="mz-planta__branco">não achei nesta folha</span>}
                  </Fato>
                )
              })}
            </dl>
          )}
          {abrir}
        </>
      ) : (
        <>
          <div className="mz-planta__vazia" aria-hidden>
            <span>em branco</span>
          </div>
          <div className="mz-planta__falta">
            <p className="mz-planta__falta-titulo">
              Falta escrever: <b>{a.rotulo}</b>
            </p>
            <p>
              {s === 'falta' ? 'Esta folha ainda não foi criada. ' : 'A folha existe, mas está em branco. '}Sem esta folha, o Mazy não sabe {sobre.usa}. Numa conversa ele pergunta e desenha por você.
            </p>
            <div className="mz-planta__acoes">
              <TeclaDesenhar estado={estado} />
              {s === 'branco' && (
                <BotaoTexto icone="editar" onClick={() => enviar({ tipo: 'abrirArquivo', caminho: a.caminho, modo: 'editar' })}>
                  Abrir a folha pra escrever
                </BotaoTexto>
              )}
            </div>
            {s === 'branco' && <code className="mz-planta__caminho mz-planta__caminho--solto">{a.caminho}</code>}
          </div>
        </>
      )}
    </>
  )
}
