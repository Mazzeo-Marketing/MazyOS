// As peças pequenas do Balcão, de todo mundo: tecla, campo, pontilhado, olhos, dígitos, rastro,
// carimbo e os botões calados. A marcação é a das cenas do sistema (r3/mestre-b/_gerador/pecas.mjs):
// as classes vêm de estilos/ e nenhuma regra depende de JavaScript.
import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { avisar } from '../estado'
import { enviar } from '../ponte'
import type { Luz } from '../oficina'
import { Icone, type NomeIcone } from '../emblemas'
export { curva, tempo } from '../util'

/** Junta classes, ignorando as falsas. */
export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}

/** Texto só pro leitor de tela. */
export function SoLeitor({ children, ...resto }: { children: ReactNode; role?: string; 'aria-live'?: 'polite' | 'assertive' }) {
  return (
    <span className="mz-so-leitor" {...resto}>
      {children}
    </span>
  )
}

/* ───────────────────────── dígitos de sete segmentos ───────────────────────── */

/**
 * Os dígitos do visor: desenho, não fonte. `texto` aceita 0 a 9, "-" e ":" ("048", "0:22", "---").
 * O tamanho é o font-size (1em = altura); a cor herda `--mz-led` do visor, ou `cor`.
 * Com `rotulo`, vira imagem com nome; sem, é decoração (aria-hidden).
 */
export function Digitos({
  texto,
  rotulo,
  className,
  cor,
  apagado = false,
}: {
  texto: string
  rotulo?: string
  className?: string
  cor?: 'verde' | 'vermelho' | 'cinza'
  apagado?: boolean
}) {
  return (
    <span
      className={cx('mz-digitos', cor && `mz-digitos--${cor}`, apagado && 'mz-digitos--apagado', className)}
      role={rotulo ? 'img' : undefined}
      aria-label={rotulo}
      aria-hidden={rotulo ? undefined : true}
    >
      {[...texto].map((c, i) =>
        c === ':' ? (
          <span key={i} className="mz-digitos__pontos" />
        ) : (
          <span key={i} className="mz-digito" data-d={c}>
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        ),
      )}
    </span>
  )
}

/* ───────────────────────── os olhos do Mazy ───────────────────────── */

/**
 * A marca fora dos momentos: dois recortes bravos que acendem na cor do LED do visor. A mesma
 * geometria medida do personagem que a casca usa (media/mazyos.svg): uma marca só.
 */
export function Olhos({ luz = 'apagado', className }: { luz?: Luz; className?: string }) {
  return (
    <svg className={cx('mz-olhos', className)} viewBox="0 6 24 13" data-luz={luz} aria-hidden focusable="false">
      <path d="M1 6.646L9.5 10.495L9.019 16.429L6.292 18.354L2.443 15.948ZM21.557 15.948L17.708 18.354L14.981 16.429L14.5 10.495L23 6.646Z" />
    </svg>
  )
}

/** O letreiro: os olhos à esquerda do nome, em linha (uma assinatura só, painel e console). */
export function Letreiro({ luz, casa }: { luz: Luz; casa?: string | null }) {
  return (
    <span className="mz-letreiro">
      <Olhos luz={luz} />
      MazyOS
      {casa ? <small>{casa}</small> : null}
    </span>
  )
}

/* ───────────────────────── o rastro e o pontilhado ───────────────────────── */

/**
 * O rastro do aparelho (DECISAO-OFICINA §1): uma célula por passo, só as últimas `celulas`, a mais
 * nova à direita e acesa, as de antes esfriando com a idade (`data-idade` 0 a 4). Lê como
 * atividade, não como "falta quanto": o protocolo não tem total de passos, então não existe
 * trilho apagado à espera. Só se desenha o passo que aconteceu; quando passa de `celulas`, a mais
 * velha sai pela esquerda. Cada célula é o mesmo elemento a vida toda (a chave é o número do
 * passo): ao envelhecer, ela esfria por opacidade, na frente da pessoa. A mais nova pisca enquanto
 * `vivo`, em fase com toda luz de "trabalhando" da tela.
 */
export function Rastro({ passos, celulas = 12, vivo = true, className }: { passos: number; celulas?: number; vivo?: boolean; className?: string }) {
  const total = Math.max(0, passos)
  const primeiro = Math.max(0, total - celulas)
  useLayoutEffect(() => {
    if (vivo) emFase()
  }, [total, vivo])
  return (
    <span className={cx('mz-rastro', vivo && 'mz-rastro--vivo', className)} aria-hidden style={{ ['--mz-rastro-n' as string]: celulas }}>
      {Array.from({ length: total - primeiro }, (_, k) => {
        const passo = primeiro + k
        return <i key={passo} data-idade={Math.min(4, total - 1 - passo)} />
      })}
    </span>
  )
}

/**
 * Uma fase só pra máquina inteira: toda animação `mz-piscar` (o rastro, o cabeçote da leitura, o
 * do chaveiro, o cursor da resposta) passa a contar do zero do documento. Sem isso, cada luz que
 * nasce num passo novo começa o ciclo do zero e as luzes piscam fora de compasso. Chamado por
 * quem acende uma luz nova; barato (só olha as animações que existem).
 */
export function emFase(): void {
  if (typeof document === 'undefined' || typeof document.getAnimations !== 'function') return
  for (const a of document.getAnimations()) {
    if ((a as CSSAnimation).animationName === 'mz-piscar' && a.startTime !== 0) a.startTime = 0
  }
}

/**
 * A lâmpada de estado: cúpula colorida num aro de metal (fora do aparelho, é a única coisa que
 * acende). `luz`: laranja (na bancada), verde (pronto), vermelho (pane), apagada (parado, livre).
 * `rotulo` dá nome pro leitor de tela; sem ele, é decoração (o estado está escrito ao lado).
 */
export function Lampada({ luz, rotulo, className }: { luz: Luz | 'apagada'; rotulo?: string; className?: string }) {
  return <i className={cx('mz-lampada', className)} data-luz={luz === 'apagado' || luz === 'cinza' ? 'apagada' : luz} role={rotulo ? 'img' : undefined} aria-label={rotulo} aria-hidden={rotulo ? undefined : true} />
}

/** A marca de tinta do estado (fora do visor nada acende). */
export function Marca({ estado, title }: { estado?: 'ok' | 'erro' | 'vazia' | 'espera'; title?: string }) {
  return <span className={cx('mz-marca', estado && `mz-marca--${estado}`)} title={title} aria-hidden={title ? undefined : true} />
}

/* ───────────────────────── teclas e botões ───────────────────────── */

type BotaoNativo = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>

/**
 * A tecla física. `cor`: neutra (padrão), `acao` (Mandar: uma por tela), `visor`, `perigo`.
 * `tamanho`: padrão 34 px, `p` 28, `g` 42. `travada` = afundada com o LED aceso (o pedido na
 * produção): pro leitor de tela é uma tecla indisponível (aria-disabled), não um botão de alternar;
 * o desenho pega `data-travada`. `ocupada` = aria-busy (conferindo).
 */
export function Tecla({
  rotulo,
  icone,
  cor,
  tamanho,
  larga = false,
  soIcone = false,
  travada = false,
  ocupada = false,
  className,
  refTecla,
  type = 'button',
  ...resto
}: BotaoNativo & {
  rotulo: string
  icone?: NomeIcone
  cor?: 'acao' | 'visor' | 'perigo'
  tamanho?: 'p' | 'g'
  larga?: boolean
  soIcone?: boolean
  travada?: boolean
  ocupada?: boolean
  refTecla?: Ref<HTMLButtonElement>
}) {
  return (
    <button
      ref={refTecla}
      type={type}
      className={cx('mz-tecla', cor && `mz-tecla--${cor}`, tamanho && `mz-tecla--${tamanho}`, larga && 'mz-tecla--larga', soIcone && 'mz-tecla--so-icone', className)}
      aria-disabled={travada ? true : undefined}
      data-travada={travada ? '' : undefined}
      aria-busy={ocupada ? true : undefined}
      aria-label={soIcone ? rotulo : resto['aria-label']}
      title={soIcone ? rotulo : resto.title}
      {...resto}
    >
      <span className="mz-tecla__tampa">
        <span className="mz-tecla__led" aria-hidden />
        {icone && <Icone nome={icone} className="mz-icone" />}
        {!soIcone && <span>{rotulo}</span>}
      </span>
    </button>
  )
}

/** O botão de ícone calado (topo, pacote, fechar aviso): quadrado, com o nome no title. */
export function BotaoIcone({ icone, rotulo, className, refBotao, ...resto }: BotaoNativo & { icone: NomeIcone; rotulo: string; refBotao?: Ref<HTMLButtonElement> }) {
  return (
    <button ref={refBotao} type="button" className={cx('mz-botao-icone', className)} aria-label={rotulo} title={rotulo} {...resto}>
      <Icone nome={icone} className="mz-icone" />
    </button>
  )
}

/** A ação de segunda ordem, em texto. */
export function BotaoTexto({ icone, children, className, ...resto }: BotaoNativo & { icone?: NomeIcone; children: ReactNode }) {
  return (
    <button type="button" className={cx('mz-botao-texto', className)} {...resto}>
      {icone && <Icone nome={icone} className="mz-icone" />}
      {children}
    </button>
  )
}

/** Copiar um texto pela área de transferência do editor, com o recado. */
export function copiar(texto: string, recado = 'Copiado.'): void {
  enviar({ tipo: 'copiar', texto })
  avisar(recado, 'ok')
}

/** O botão de copiar (no código, na citação, no comando de instalar). */
export function BotaoCopiar({ texto, rotulo = 'Copiar', soIcone = true }: { texto: string; rotulo?: string; soIcone?: boolean; discreto?: boolean }) {
  return soIcone ? (
    <BotaoIcone icone="copiar" rotulo={rotulo} onClick={() => copiar(texto)} />
  ) : (
    <BotaoTexto icone="copiar" onClick={() => copiar(texto)}>
      {rotulo}
    </BotaoTexto>
  )
}

/* ───────────────────────── o campo ───────────────────────── */

/** Cmd+Enter / Ctrl+Enter manda. */
export function ehMandar(e: KeyboardEvent): boolean {
  return e.key === 'Enter' && (e.metaKey || e.ctrlKey)
}

/** Altura de 1 a `linhasMax` linhas pra editores sem `field-sizing` (o Chromium do VS Code tem). */
export function useAlturaDoCampo(campo: { current: HTMLTextAreaElement | null }, valor: string, linhasMax = 8): void {
  useLayoutEffect(() => {
    const el = campo.current
    if (!el || (typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content'))) return
    el.style.height = 'auto'
    const estilo = getComputedStyle(el)
    const linha = Number.parseFloat(estilo.lineHeight) || 24
    el.style.height = `${Math.min(el.scrollHeight, linha * linhasMax)}px`
  }, [campo, valor, linhasMax])
}

/**
 * O campo chanfrado de escrever, um degrau acima do chão (não é papel): "Mais alguma coisa?" no
 * console, e a busca de uma linha nas ferramentas. Com `aoEnviar`, ganha o pé com a nota e o Mandar.
 */
export function Campo({
  rotulo,
  valor,
  aoMudar,
  aoEnviar,
  placeholder,
  nota,
  rotuloEnviar = 'Mandar o ajuste',
  bloqueado = false,
  linhas = 2,
  umaLinha = false,
  refCampo,
  id,
  className,
  aoTeclar,
}: {
  rotulo: string
  valor: string
  aoMudar: (valor: string) => void
  aoEnviar?: () => void
  placeholder?: string
  nota?: ReactNode
  rotuloEnviar?: string
  bloqueado?: boolean
  linhas?: number
  umaLinha?: boolean
  refCampo?: { current: HTMLTextAreaElement | null }
  id?: string
  className?: string
  aoTeclar?: (e: KeyboardEvent<HTMLTextAreaElement>) => void
}) {
  const interno = useRef<HTMLTextAreaElement | null>(null)
  const campo = refCampo ?? interno
  useAlturaDoCampo(campo, valor)
  const pode = !bloqueado && valor.trim() !== ''
  const idCampo = id ?? `mz-campo-${rotulo.replace(/\W+/g, '-').toLowerCase()}`
  const idNota = `${idCampo}-nota`
  const mandar = () => {
    if (pode && aoEnviar) aoEnviar()
    else if (!bloqueado) campo.current?.focus()
  }
  return (
    <form
      className={cx('mz-campo', className)}
      onSubmit={(e) => {
        e.preventDefault()
        mandar()
      }}
    >
      <label className="mz-campo__rotulo" htmlFor={idCampo}>
        {rotulo}
      </label>
      <textarea
        ref={campo}
        id={idCampo}
        className="mz-campo__texto"
        rows={umaLinha ? 1 : linhas}
        value={valor}
        placeholder={placeholder}
        style={umaLinha ? { minHeight: 24 } : undefined}
        onChange={(e) => aoMudar(umaLinha ? e.target.value.replace(/\n/g, ' ') : e.target.value)}
        onKeyDown={(e) => {
          aoTeclar?.(e)
          if (e.defaultPrevented) return
          if (ehMandar(e) || (umaLinha && e.key === 'Enter')) {
            e.preventDefault()
            mandar()
          }
        }}
      />
      {aoEnviar && (
        <footer className="mz-campo__pe">
          <span className="mz-campo__nota" id={idNota}>
            {nota}
          </span>
          <Tecla type="submit" rotulo={rotuloEnviar} icone="mandar" cor="acao" travada={bloqueado} aria-describedby={bloqueado && nota ? idNota : undefined} />
        </footer>
      )}
    </form>
  )
}
