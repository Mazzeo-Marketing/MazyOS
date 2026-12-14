// O scanner de bancada: o aparelho ligado na máquina, a única peça que acende. Escuro por dentro
// nos dois temas, carcaça com para-choque de borracha nos cantos. Mede o que existe: a OS, o
// passo, o tempo, as peças que já saíram (e, no fim, o custo). O conta-giros sobe com os passos.
// Formatos: `painel` (padrão, com o rastro aceso e a fenda da leitura curta), `grande` (console
// rodando, com a fenda da leitura), `faixa` (console entregue: pronto, voltou ou parou) e o
// <VisorLivre> (em repouso, baixo e apagado). Marcação de r3/mestre-b/cenas/*.html.
// Sem aria-live: quem anuncia a troca de estado é uma linha só pro leitor de tela, no Painel e no
// Console (o relógio mudando a cada segundo não vira anúncio).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLoja } from '../estado'
import type { Estado, Execucao } from '../../src/shared/protocolo'
import {
  custoDa,
  duracaoDa,
  ehIdCru,
  entreguesDa,
  estadoConjugado,
  maiuscula,
  modeloCurto,
  motivoDoVoltou,
  nomeDoModelo,
  palavraDaParada,
  passoDeAgora,
  passosContados,
  nomeDaPasta,
  pastaComum,
  programaDe,
  proximoNumero,
  quandoFoi,
  relogio,
  relogioFalado,
  situacaoDoAgente,
  textoDaCasa,
  textoDaOS,
  textoDaOSDe,
  tituloDoPedido,
  verboDa,
} from '../oficina'
import { Digitos, Rastro, Tecla, cx } from './Pecas'

/** "1 peça pronta", "3 peças prontas". */
export function pecas(n: number): string {
  return n === 1 ? '1 peça pronta' : `${n} peças prontas`
}

export type EstadoDoVisor = 'preparando' | 'pronto' | 'voltou' | 'cancelado'

export function estadoDoVisor(e: Execucao): EstadoDoVisor {
  return e.estado === 'rodando' ? 'preparando' : e.estado === 'ok' ? 'pronto' : e.estado === 'erro' ? 'voltou' : 'cancelado'
}

const PALAVRA: Record<EstadoDoVisor, string> = {
  preparando: 'Na bancada',
  pronto: 'Pronto, pode buscar',
  voltou: 'Deu pane',
  cancelado: 'Parada por você',
}

/** O que o visor diz de uma execução: quem fez, com que modelo, o título no tempo do verbo. */
export function falaDoVisor(e: Execucao, estado: Estado, agora: number, forcar?: EstadoDoVisor) {
  const agente = estado.agentes.find((a) => a.id === e.agente)
  const marca = agente?.marca ?? e.agente
  const doInicio = e.eventos.find((ev) => ev.tipo === 'inicio')
  // id cru de modelo ("gpt-5.5-codex") nunca vai pro visor: só o rótulo, ou só a marca
  const escolhido = modeloCurto(agente, e.modelo)
  const modeloLongo = nomeDoModelo(agente, doInicio?.tipo === 'inicio' ? doInicio.modelo : undefined) ?? (escolhido && !ehIdCru(escolhido) ? escolhido : undefined)
  const curtoBruto = modeloCurto(agente, e.modelo) ?? (modeloLongo?.startsWith(marca) ? modeloLongo.slice(marca.length).trim().split(' ')[0] : modeloLongo)
  // "padrão" não diz nada ao lado do nome: quem não escolheu modelo vê só "pelo Claude"
  // nem id cru de modelo ("gpt-5.5-codex"): no visor do painel só cabe o nome que a pessoa conhece
  const curto = curtoBruto && !/^padr[aã]o$/i.test(curtoBruto) && !ehIdCru(curtoBruto) ? curtoBruto : undefined
  const quemCompleto = modeloLongo ? (modeloLongo.startsWith(marca) ? modeloLongo : `${marca} ${modeloLongo}`) : marca
  const estadoVisor = forcar ?? estadoDoVisor(e)
  const conjugado = forcar === 'preparando' ? verboDa(e, estado.skills).fazendo : estadoConjugado(e, estado.skills)
  const passos = passosContados(e)
  const arquivos = entreguesDa(e)
  return {
    marca,
    curto,
    quemCompleto,
    estadoVisor,
    palavra: estadoVisor === 'cancelado' ? palavraDaParada(e) : PALAVRA[estadoVisor],
    titulo: semArtigoSolto(
      estadoVisor === 'voltou'
        ? motivoDoVoltou(e, estado.skills)
        : estadoVisor === 'cancelado'
          ? `Parada no passo ${Math.max(1, passos.length)}`
          : e.skill === undefined
            ? // pedido livre: "Preparando / Preparando" não diz nada; o título é o próprio pedido
              tituloDoPedido(e, estado.skills)
            : maiuscula(conjugado),
    ),
    numero: textoDaOSDe(e, estado.execucoes),
    duracao: duracaoDa(e, agora) ?? 0,
    passos: passos.length,
    arquivos,
    pasta: pastaComum(arquivos),
  }
}

/** Artigo e preposição curtos não ficam soltos no fim da linha ("Montou o / carrossel"). */
function semArtigoSolto(texto: string): string {
  return texto.replace(/ (o|a|os|as|no|na|nos|nas|de|do|da|às|ao) /gi, ' $1\u00a0')
}

/** O que o rodapé da carcaça conta: passo e peças. Sem número, o contador fica apagado. */
export type Rodape = { passo?: number; pecas?: number }

/**
 * Um contador mecânico do rodapé: o rótulo serigrafado e um tambor por algarismo, cada um na sua
 * janela. Quando o número muda, só o tambor que mudou gira uma casa (a chave é o algarismo).
 */
function Contador({ rotulo, valor }: { rotulo: string; valor?: number }) {
  const texto = valor === undefined ? '--' : String(Math.min(99, valor)).padStart(2, '0')
  // o tambor só gira quando o número muda com o aparelho já montado (montar não é mudar)
  const montado = useRef(false)
  useEffect(() => {
    montado.current = true
  }, [])
  return (
    <span className={cx('mz-contador', valor === undefined && 'mz-contador--apagado')}>
      <small aria-hidden>{rotulo}</small>
      <b aria-hidden>
        {[...texto].map((c, i) => (
          <span key={i} className="mz-contador__janela">
            <span key={c} className={cx('mz-contador__tambor', montado.current && 'mz-contador__tambor--gira')}>
              {c}
            </span>
          </span>
        ))}
      </b>
      <span className="mz-so-leitor">{`${rotulo}: ${valor === undefined ? 'nenhum' : valor}`}</span>
    </span>
  )
}

/**
 * O invólucro: a sombra do aparelho na parede, a carcaça (grafite à noite, alumínio escovado de
 * dia) com o vidro e o rodapé, os quatro para-choques de borracha. O rodapé tem altura fixa
 * (--mz-aparelho-rodape) com os contadores de passo e de peças, os dois parafusos que prendem a
 * tampa e a serigrafia "LEITOR DE OS". `brasa`: o calor parado na aba de baixo, enquanto a OS está
 * na bancada (some devagar quando ela sai). No vidro ficam só a OS, a frase e o tempo.
 */
function Aparelho({ children, className, rodape, brasa = false }: { children: ReactNode; className?: string; rodape?: Rodape; brasa?: boolean }) {
  return (
    <div className={cx('mz-aparelho', brasa && 'mz-aparelho--brasa', className)}>
      <div className="mz-aparelho__caixa">
        {children}
        <span className="mz-aparelho__brasa" aria-hidden />
        <div className="mz-aparelho__rodape">
          <Contador rotulo="Passo" valor={rodape?.passo} />
          <Contador rotulo="Peças" valor={rodape?.pecas} />
          <span className="mz-aparelho__selo" aria-hidden>
            Leitor de OS
          </span>
        </div>
      </div>
      <i className="mz-aparelho__canto mz-aparelho__canto--1" aria-hidden />
      <i className="mz-aparelho__canto mz-aparelho__canto--2" aria-hidden />
      <i className="mz-aparelho__canto mz-aparelho__canto--3" aria-hidden />
      <i className="mz-aparelho__canto mz-aparelho__canto--4" aria-hidden />
    </div>
  )
}

/**
 * O aparelho acende uma vez por OS: na primeira vez que esta OS aparece no vidro, os dígitos
 * acendem em degrau, um depois do outro. Se o mesmo aparelho é montado de novo pra mesma OS
 * (a chamada acabou, a gaveta fechou), ele já está aceso: nada pisca de novo.
 */
const jaAcesas = new Set<string>()
function useAcende(id: string): boolean {
  // decidido uma vez por montagem: o estado chega em várias mensagens seguidas e a classe não pode
  // sair no meio do acender (a animação só roda quando o dígito nasce, então ela pode ficar)
  const [novo] = useState(() => !jaAcesas.has(id))
  useEffect(() => {
    jaAcesas.add(id)
  }, [id])
  return novo
}

/** Há quanto tempo a máquina está no mesmo passo, quando passa de meio minuto (senão, nada). */
const PARADO_MS = 30_000
function useParadoNoPasso(e: Execucao, agora: number): number | undefined {
  const { tempos } = useLoja()
  if (e.estado !== 'rodando') return undefined
  const passos = passosContados(e, tempos[e.id])
  const desde = passos.length > 0 ? passos[passos.length - 1]?.tempoMs : 0
  if (desde === undefined) return undefined
  const ms = agora - e.inicio - desde
  return ms >= PARADO_MS ? ms : undefined
}

/** "Parado neste passo há 0:45": a máquina não travou necessariamente, mas a pessoa fica sabendo. */
function Parado({ ms }: { ms: number }) {
  return (
    <span className="mz-visor__parado">
      Parado neste passo há <b>{relogio(ms)}</b>
    </span>
  )
}

/* ───────────────────────── painel ───────────────────────── */

function CamadaDoPainel({
  e,
  estado,
  agora,
  forcar,
  comRastro,
  parado,
  rotulo = 'OS',
}: {
  e: Execucao
  estado: Estado
  agora: number
  forcar?: EstadoDoVisor
  comRastro: boolean
  parado?: number
  rotulo?: string
}) {
  const f = falaDoVisor(e, estado, agora, forcar)
  const estadoVisor = forcar ?? f.estadoVisor
  // na pane, o canto já diz "Deu pane" (e o Mazy embaixo também): a manchete é o serviço
  const titulo = estadoVisor === 'voltou' ? semArtigoSolto(tituloDoPedido(e, estado.skills)) : f.titulo
  return (
    <>
      <div className="mz-visor__topo">
        <span className="mz-led" />
        <span className="mz-visor__estado">{f.palavra}</span>
        <span className="mz-visor__rotulo">{rotulo}</span>
      </div>
      <div className="mz-visor__corpo">
        <Digitos texto={f.numero} className={cx('mz-visor__numero', estadoVisor === 'cancelado' && 'mz-visor__resto')} rotulo={`OS ${f.numero}`} />
        <div className="mz-visor__info">
          <b className="mz-visor__titulo">{titulo}</b>
          <span className="mz-visor__quem">
            {f.estadoVisor === 'pronto' && forcar === undefined && f.arquivos.length > 0 ? (
              pecas(f.arquivos.length)
            ) : (
              <>
                motor {f.marca}
                {f.curto && <span className="mz-visor__modelo"> {f.curto}</span>}
              </>
            )}
          </span>
          <Digitos texto={relogio(f.duracao)} className="mz-visor__relogio" />
        </div>
      </div>
      {comRastro && (
        <p className={cx('mz-visor__rastro', parado !== undefined && 'mz-visor__rastro--parado')}>
          {/* fora da bancada o rastro fica, frio: a medida do aparelho não pula na chamada */}
          <Rastro passos={Math.max(1, f.passos)} vivo={estadoVisor === 'preparando'} className={estadoVisor === 'preparando' ? undefined : 'mz-rastro--frio'} />
          {parado !== undefined && <Parado ms={parado} />}
        </p>
      )}
    </>
  )
}

/**
 * O aparelho do painel com uma OS. `chamada`: as duas camadas juntas (a laranja pisca e some, a
 * verde acende) enquanto o contêiner tem `.mz-chamada`; a camada de agora é o mesmo elemento antes,
 * durante e depois da chamada (o aparelho não remonta, só troca de luz). `outros`: quantas OS mais
 * estão na bancada (o aparelho mostra a mais antiga; o rótulo de cima conta o resto). `saida`: as
 * teclas do pé, quando a OS deu pane ou parou (ver no console, dispensar).
 */
export function VisorDoPainel({
  execucao: e,
  estado,
  agora,
  chamada = false,
  comFenda = true,
  outros = 0,
  saida,
}: {
  execucao: Execucao
  estado: Estado
  agora: number
  chamada?: boolean
  comFenda?: boolean
  outros?: number
  saida?: ReactNode
}) {
  const ev = estadoDoVisor(e)
  const f = falaDoVisor(e, estado, agora)
  const acende = useAcende(e.id)
  const parado = useParadoNoPasso(e, agora)
  const rotulo = outros > 0 ? `+${outros} na bancada` : 'OS'
  return (
    <Aparelho rodape={{ passo: ev === 'preparando' ? Math.max(1, f.passos) : f.passos, pecas: f.arquivos.length }} brasa={ev === 'preparando'}>
      <section
        className={cx('mz-visor', `mz-visor--${chamada ? 'preparando' : ev}`, comFenda && 'mz-visor--com-fenda', saida !== undefined && 'mz-visor--desfecho', acende && 'mz-visor--acende')}
        aria-label={`OS ${f.numero}: ${f.palavra.toLowerCase()}, ${(ev === 'voltou' && !chamada ? tituloDoPedido(e, estado.skills) : f.titulo).toLowerCase()}, no motor ${f.marca}${outros > 0 ? `; mais ${outros} na bancada` : ''}`}
      >
        <div className="mz-visor__vidro">
          <div className="mz-visor__camadas">
            {chamada && (
              <div className="mz-visor__camada mz-visor__camada--laranja" aria-hidden>
                <CamadaDoPainel e={e} estado={estado} agora={agora} forcar="preparando" comRastro rotulo={rotulo} />
              </div>
            )}
            <div className={cx('mz-visor__camada', chamada && 'mz-visor__camada--verde')}>
              <CamadaDoPainel e={e} estado={estado} agora={agora} comRastro={chamada || ev === 'preparando' || (ev === 'pronto' && saida === undefined)} parado={parado} rotulo={chamada || ev === 'preparando' ? rotulo : quandoSaiu(e)} />
            </div>
          </div>
          {saida !== undefined && <div className="mz-visor__saida">{saida}</div>}
        </div>
        {comFenda && <span className="mz-visor__fenda" aria-hidden />}
      </section>
    </Aparelho>
  )
}

/** "às 19:21" (ou "ontem, às 19:21"): quando a OS saiu (pane, parada), no canto do aparelho. */
function quandoSaiu(e: Execucao): string {
  return e.fim !== undefined ? quandoFoi(e.fim, Date.now()) : 'OS'
}

const VERBO_DO_FIM: Record<Execucao['estado'], string> = { ok: 'saiu pronta', erro: 'deu pane', cancelado: 'foi parada', rodando: 'está na bancada' }

/**
 * O aparelho em repouso: baixo e apagado, nenhum LED aceso. Os dígitos mostram a próxima OS no
 * nível de apagado (ainda se lê: é o número que vai acender), a mesma do texto ao lado; os
 * contadores do rodapé ficam em traço. `testando`: o teste de segmentos (abertura da oficina,
 * conferindo o motor): duas voltas de um segmento por dígito, depois o 888 aceso; `aviso` no lugar
 * da segunda linha.
 */
export function VisorLivre({ estado, testando = false, aviso }: { estado: Estado; testando?: boolean; aviso?: string }) {
  const ultima = estado.execucoes[0]
  const textoProxima = textoDaOS(proximoNumero(estado.execucoes))
  const numeroUltima = ultima ? textoDaOSDe(ultima, estado.execucoes) : '---'
  // "às 23:00" hoje; "ontem, às 23:00"; "em 7 nov" antes disso
  const saiu =
    ultima && ultima.fim !== undefined && ultima.estado !== 'rodando' ? `A OS ${numeroUltima} ${VERBO_DO_FIM[ultima.estado]} ${quandoFoi(ultima.fim, Date.now())}.` : ultima ? null : 'Nenhuma OS aberta ainda.'
  // sem conta ou sem programa no motor em uso, a bancada não está livre: o aparelho diz o que falta
  // (a mesma coisa que o Mazy diz embaixo), e a próxima OS fica pra linha de baixo
  const motor = estado.agentes.find((a) => a.id === estado.config.agente)
  const situacao = motor ? situacaoDoAgente(motor) : undefined
  const falta = testando
    ? null
    : situacao === 'desconectado'
      ? 'Falta entrar na conta.'
      : situacao === 'sem-cli' && motor
        ? `Falta instalar o ${programaDe(motor)}.`
        : null
  // o aparelho não tem nome na tela: o que a serigrafia diz é "leitor de OS"
  const titulo = testando ? 'Ligando o leitor de OS.' : (falta ?? `Livre. Próxima: OS ${textoProxima}`)
  return (
    <Aparelho rodape={testando ? { passo: 88, pecas: 88 } : undefined}>
      <section
        className={cx('mz-visor', 'mz-visor--livre', testando && 'mz-visor--testando', !ultima && 'mz-visor--estreia')}
        aria-label={`${testando ? 'Ligando o leitor de OS.' : (falta ?? 'Bancada livre.')} Próxima OS: ${textoProxima}${aviso ? `. ${aviso}` : ''}`}
      >
        <div className="mz-visor__vidro">
          <div className="mz-visor__repouso">
            <Digitos texto={testando ? '888' : textoProxima} className={testando ? undefined : 'mz-visor__resto'} />
            <p>
              <b>{titulo}</b>
              <span>{aviso ?? (falta ? `Próxima: OS ${textoProxima}` : saiu)}</span>
            </p>
          </div>
        </div>
      </section>
    </Aparelho>
  )
}

/**
 * O aparelho apagado da oficina fechada: os traços em espera, nenhum LED aceso, o rodapé em traço.
 * (Pra `Porta.tsx` trocar o dela por este: a mesma carcaça, com o rodapé de altura fixa.)
 */
export function VisorFechado({ titulo, sub }: { titulo: string; sub: string }) {
  return (
    <Aparelho>
      <section className="mz-visor mz-visor--livre mz-visor--fechado" aria-label={`Leitor de OS apagado. ${titulo} ${sub}`}>
        <div className="mz-visor__vidro">
          <div className="mz-visor__repouso">
            <Digitos texto="---" className="mz-visor__resto" />
            <p>
              <b>{titulo}</b>
              <span>{sub}</span>
            </p>
          </div>
        </div>
      </section>
    </Aparelho>
  )
}

/* ───────────────────────── console ───────────────────────── */

/**
 * O aparelho grande do console na bancada: a OS, a frase do passo de agora, o rastro e o tempo;
 * passo e peças no rodapé. Em janela baixa (até 760 px de altura) o CSS dobra ele na forma da
 * faixa (número, frase, tempo e Parar o serviço), pra a leitura da máquina mostrar mais linhas.
 */
export function VisorGrande({ execucao: e, estado, agora, aoCancelar }: { execucao: Execucao; estado: Estado; agora: number; aoCancelar: () => void }) {
  const f = falaDoVisor(e, estado, agora)
  const acende = useAcende(e.id)
  const parado = useParadoNoPasso(e, agora)
  const agoraPasso = passoDeAgora(passosContados(e))
  // no aparelho, caminho comprido vira só o nome do arquivo (o caminho inteiro está na leitura)
  // a fala do agente é prosa (e às vezes chega pela metade): o aparelho é máquina e diz só que ele
  // tá falando; o que ele diz sai na leitura, logo embaixo
  const linhaAgora = !agoraPasso || agoraPasso.tipo === 'inicio'
    ? 'Lendo a OS e a planta da casa'
    : agoraPasso.tipo === 'fala'
      ? `O motor ${f.marca} tá explicando`
      : textoDaCasa(agoraPasso.texto, estado.workspace.arquivos, estado.skills).replace(/(?:[\w.-]+\/)+([\w.-]+)/g, '$1')
  const passo = Math.max(1, f.passos)
  return (
    <Aparelho rodape={{ passo, pecas: f.arquivos.length }} brasa>
      <section className={cx('mz-visor mz-visor--preparando mz-visor--grande mz-visor--com-fenda', acende && 'mz-visor--acende')} aria-label={`OS ${f.numero}, na bancada: ${linhaAgora}`}>
        <div className="mz-visor__vidro">
          <div className="mz-visor__numero-bloco">
            <span className="mz-visor__rotulo">OS</span>
            <Digitos texto={f.numero} className="mz-visor__numero" rotulo={`OS ${f.numero}`} />
          </div>
          <div className="mz-visor__meio">
            <div className="mz-visor__topo">
              <span className="mz-led" />
              <span className="mz-visor__estado">Na bancada</span>
              <span className="mz-visor__quem">
                {f.titulo}, no motor {f.marca}
              </span>
            </div>
            <div>
              <p className="mz-visor__agora">
                {/* sem espaço entre a frase e o cabeçote: quando a frase quebra, ele desce junto com
                    a última palavra (visor.css) e nunca fica sozinho numa linha */}
                <span>{linhaAgora}</span>
                <span className="mz-cabecote" aria-hidden />
              </p>
              <p className={cx('mz-visor__rastro-linha', parado !== undefined && 'mz-visor__rastro--parado')}>
                {/* doze casas do tamanho da coluna do meio (visor.css): a mais nova entra pela direita */}
                <Rastro passos={passo} celulas={12} />
                {parado !== undefined && <Parado ms={parado} />}
              </p>
            </div>
          </div>
          <div className="mz-visor__mostradores">
            <p className="mz-visor__mostrador mz-visor__mostrador--tempo">
              <span className="mz-visor__rotulo">tempo</span>
              <Digitos texto={relogio(f.duracao)} className="mz-visor__relogio" />
              <span className="mz-so-leitor">{relogioFalado(f.duracao)}</span>
            </p>
            <Tecla rotulo="Parar o serviço" icone="cancelar" cor="visor" tamanho="p" onClick={aoCancelar} />
          </div>
        </div>
        <span className="mz-visor__fenda" aria-hidden />
      </section>
    </Aparelho>
  )
}

/** A faixa do console depois que a OS saiu da bancada: pronto, pane ou parada. */
export function VisorFaixa({ execucao: e, estado, agora, chamada }: { execucao: Execucao; estado: Estado; agora: number; chamada?: string }) {
  const f = falaDoVisor(e, estado, agora)
  const ev = f.estadoVisor
  const acende = useAcende(`${e.id}:${ev}`)
  const custo = custoDa(e, estado.agentes.find((a) => a.id === e.agente))
  const linhaDeBaixo =
    chamada ??
    (ev === 'pronto'
      ? f.arquivos.length > 0
        ? `${pecas(f.arquivos.length)}${f.pasta ? ` na pasta ${nomeDaPasta(f.pasta)}` : ''}`
        : 'Desta vez a peça é a resposta'
      : ev === 'voltou'
        ? // na pane, o vidro diz qual serviço foi (o "Deu pane" já está na linha de cima e no título)
          semArtigoSolto(tituloDoPedido(e, estado.skills))
        : f.titulo)
  // no aparelho, só a marca; o modelo fica na plaqueta
  const quem = ev === 'pronto' ? `${f.titulo}, no motor ${f.marca}` : `no motor ${f.marca}`
  return (
    <Aparelho rodape={{ passo: f.passos, pecas: f.arquivos.length }}>
      <section className={cx('mz-visor', `mz-visor--${ev}`, 'mz-visor--faixa', acende && 'mz-visor--acende')} aria-label={`OS ${f.numero}, ${f.palavra.toLowerCase()}`}>
        <div className="mz-visor__vidro">
          <Digitos texto={f.numero} className={cx('mz-visor__numero', ev === 'cancelado' && 'mz-visor__resto')} rotulo={`OS ${f.numero}`} />
          <div className="mz-visor__meio">
            <div className="mz-visor__topo">
              <span className="mz-led" />
              <span className="mz-visor__estado">{f.palavra}</span>
              <span className="mz-visor__quem">{quem}</span>
            </div>
            <p className="mz-visor__chamada">{linhaDeBaixo}</p>
          </div>
          <div className="mz-visor__fatos">
            <p className="mz-visor__fato">
              <span>{ev === 'pronto' ? 'tempo de bancada' : ev === 'voltou' ? 'até a pane' : 'até parar'}</span>
              <b>{relogio(f.duracao)}</b>
            </p>
            {/* no plano não sai valor; por chave, o valor é estimativa do que saiu da chave */}
            {custo !== undefined && (
              <p className="mz-visor__fato">
                <span>{custo.tipo === 'plano' ? 'no seu plano' : custo.tipo === 'chave' ? 'estimado, saiu da sua chave' : 'custo estimado'}</span>
                <b>{custo.tipo === 'plano' ? 'incluso' : custo.valor}</b>
              </p>
            )}
          </div>
        </div>
      </section>
    </Aparelho>
  )
}
