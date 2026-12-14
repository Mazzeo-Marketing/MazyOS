// Peças prontas: a prateleira de aço sobre a bancada do console. Uma fileira de nichos, cada um com
// o vão (onde a peça fica: a prévia real da imagem, ou o desenho do tipo) e a etiqueta de alumínio
// estampada com o nome. A prateleira mostra só o que existe: um nicho por peça, até quatro (ou os
// que a largura deixa), e a estante tem a largura das peças. Com mais peças que nichos, o último
// vira "+N na pasta" (abre a pasta), e "Abrir a pasta" fica sempre na cabeça. Sem peça, ela é uma
// linha ("O que ficar pronto pousa aqui."). A peça nova entra com um transform curto. O nome corta
// no meio e nunca perde a extensão; o tipo vem embaixo, em minúscula.
import { useLayoutEffect, useRef, useState } from 'react'
import type { Execucao } from '../../src/shared/protocolo'
import { contar, entreguesDa, nomeDaPasta, nomeDoArquivo, pastaComum, previaDe, tipoDoPacote } from '../oficina'
import { enviar } from '../ponte'
import { BotaoTexto, cx } from './Pecas'

/** O nome que cabe na etiqueta: corta no meio e guarda a extensão ("proposta-co…final.md"). */
export function nomeNaEtiqueta(nome: string, maximo = 18): string {
  if (nome.length <= maximo) return nome
  const ponto = nome.lastIndexOf('.')
  const ext = ponto > 0 && nome.length - ponto <= 6 ? nome.slice(ponto) : ''
  const base = ext ? nome.slice(0, ponto) : nome
  const sobra = maximo - ext.length - 1
  const fim = Math.min(4, Math.floor(sobra / 3))
  return `${base.slice(0, sobra - fim)}…${base.slice(base.length - fim)}${ext}`
}

/**
 * A peça desenhada pelo tipo, pousada no nicho: uma folha de chapa fina com o que ela é riscado na
 * face. Página: a faixa de cima, o bloco da imagem e as linhas. Texto: parágrafos e a quina dobrada.
 * Planilha: a grade com a linha de cabeça cheia. O resto: a folha com a quina dobrada e o furo.
 * Sem cor no componente: a matéria mora em prateleira.css.
 */
function PecaDesenhada({ tipo }: { tipo: ReturnType<typeof tipoDoPacote> }) {
  if (tipo === 'Planilha') {
    return (
      <svg className="mz-peca mz-peca--planilha" viewBox="0 0 48 40" aria-hidden>
        <rect className="mz-peca__folha" x="0.75" y="0.75" width="46.5" height="38.5" />
        <rect className="mz-peca__bloco" x="4" y="4" width="40" height="6" />
        <path className="mz-peca__fio" d="M4 16.5h40M4 22.5h40M4 28.5h40M4 34.5h40M17 10v26M30 10v26" />
        <rect className="mz-peca__tinta-forte" x="31.5" y="18" width="9" height="3" />
      </svg>
    )
  }
  if (tipo === 'Página') {
    return (
      <svg className="mz-peca mz-peca--pagina" viewBox="0 0 40 50" aria-hidden>
        <rect className="mz-peca__folha" x="0.75" y="0.75" width="38.5" height="48.5" />
        <rect className="mz-peca__bloco" x="0.75" y="0.75" width="38.5" height="6" />
        <rect className="mz-peca__tinta-forte" x="5" y="11" width="22" height="3.5" />
        <rect className="mz-peca__imagem" x="5" y="18" width="30" height="13" />
        <path className="mz-peca__tinta" d="M5 36h30M5 40h24M5 44h27" />
      </svg>
    )
  }
  if (tipo === 'Imagem') {
    // sem a prévia de verdade (fora do editor, ou o arquivo não abriu): a chapa com a cena riscada
    return (
      <svg className="mz-peca mz-peca--imagem" viewBox="0 0 48 40" aria-hidden>
        <rect className="mz-peca__folha" x="0.75" y="0.75" width="46.5" height="38.5" />
        <rect className="mz-peca__imagem" x="4" y="4" width="40" height="32" />
        <path className="mz-peca__bloco" d="M4 36l13-15 9 9 6-6 12 12z" />
        <circle className="mz-peca__tinta-forte" cx="33" cy="12" r="3.5" />
      </svg>
    )
  }
  if (tipo === 'Texto') {
    return (
      <svg className="mz-peca mz-peca--texto" viewBox="0 0 40 50" aria-hidden>
        <path className="mz-peca__folha" d="M0.75 0.75h28.5l10 10v38.5H0.75z" />
        <path className="mz-peca__dobra" d="M29.25 0.75v10h10" />
        <rect className="mz-peca__tinta-forte" x="5" y="7" width="18" height="3.5" />
        <path className="mz-peca__tinta" d="M5 16h30M5 20h30M5 24h22M5 31h30M5 35h30M5 39h26M5 43h14" />
      </svg>
    )
  }
  return (
    <svg className="mz-peca mz-peca--arquivo" viewBox="0 0 40 50" aria-hidden>
      <path className="mz-peca__folha" d="M0.75 0.75h28.5l10 10v38.5H0.75z" />
      <path className="mz-peca__dobra" d="M29.25 0.75v10h10" />
      <circle className="mz-peca__furo" cx="20" cy="30" r="5" />
    </svg>
  )
}

function Previa({ caminho }: { caminho: string }) {
  const [falhou, setFalhou] = useState(false)
  const src = previaDe(caminho, window.mazyos?.raizUri)
  if (src && !falhou) {
    return (
      <span className="mz-nicho__peca mz-nicho__peca--imagem">
        <img src={src} alt="" loading="lazy" onError={() => setFalhou(true)} />
      </span>
    )
  }
  const tipo = tipoDoPacote(caminho)
  return (
    <span className={cx('mz-nicho__peca', 'mz-nicho__peca--desenho')} data-tipo={tipo.toLowerCase()}>
      <PecaDesenhada tipo={tipo} />
    </span>
  )
}

/** No máximo quatro nichos: a prateleira mostra o que existe, e o resto fica na pasta. */
export const NICHOS_NO_MAXIMO = 4

/**
 * Os nichos que a prateleira mostra: um por peça, até `cabem` (nunca mais que quatro). Com mais
 * peças que isso, o último nicho vira "+N na pasta". Nicho vazio não existe: a estante tem a
 * largura das peças.
 */
export function nichosDaPrateleira<T>(pecas: readonly T[], cabem: number): { aVista: T[]; mais: number } {
  const limite = Math.max(1, Math.min(NICHOS_NO_MAXIMO, Math.floor(cabem)))
  if (pecas.length <= limite) return { aVista: [...pecas], mais: 0 }
  // com um nicho só, ele mostra a primeira peça: a conta e "Abrir a pasta" já estão na cabeça
  if (limite === 1) return { aVista: pecas.slice(0, 1), mais: 0 }
  const aVista = pecas.slice(0, limite - 1)
  return { aVista, mais: pecas.length - aVista.length }
}

/** A linha da prateleira: quantas peças, ou o que ela diz quando não tem nenhuma. */
export function contaDaPrateleira(execucao: Pick<Execucao, 'estado'> | undefined, pecas: number): string {
  if (pecas > 0) return `${contar(pecas, 'peça', 'peças')}${execucao?.estado === 'rodando' ? ' até agora' : ''}`
  if (!execucao || execucao.estado === 'rodando') return 'O que ficar pronto pousa aqui.'
  return execucao.estado === 'ok' ? 'Desta vez a peça é a resposta.' : 'Nada saiu da bancada.'
}

/**
 * Quantos nichos cabem no lugar que o tampo dá à prateleira (a largura mínima do nicho e o vão
 * moram no CSS) e quantas letras cabem na etiqueta de cada um. A estante tem a largura das peças,
 * então o lugar se mede no pai dela, descontando o que não é nicho (o aro e, na bancada baixa, a
 * cabeça ao lado); as letras se medem na coluna que o nicho ganhou de verdade.
 */
/**
 * O lugar que o tampo dá à prateleira. No pé do console, com o ajuste ao lado, a coluna dela tem a
 * largura das peças (o ajuste fica com o resto): medir o pai seria medir a própria estante. Ali o
 * lugar é a bancada menos o Mazy, o mínimo do ajuste e os vãos (a bancada avisa com
 * --mz-prateleira-lugar: tampo). Nos outros casos a coluna é fixa e o lugar é o do pai.
 */
export function lugarDaPrateleira(pai: HTMLElement): number {
  const grade = pai.parentElement
  if (!grade) return pai.clientWidth
  const e = getComputedStyle(grade)
  if (e.getPropertyValue('--mz-prateleira-lugar').trim() !== 'tampo') return pai.clientWidth
  const px = (v: string) => Number.parseFloat(v) || 0
  const mazy = grade.querySelector<HTMLElement>(':scope > .mz-console__mazy')
  const dentro = grade.clientWidth - px(e.paddingLeft) - px(e.paddingRight)
  return Math.max(0, dentro - (mazy?.offsetWidth ?? 0) - px(e.getPropertyValue('--mz-ajuste-min')) - 2 * px(e.columnGap))
}

function useNichosQueCabem(estante: { current: HTMLElement | null }, lista: { current: HTMLUListElement | null }): { cabem: number; letras: number } {
  const [medida, setMedida] = useState({ cabem: NICHOS_NO_MAXIMO, letras: 16 })
  useLayoutEffect(() => {
    const secao = estante.current
    const el = lista.current
    const pai = secao?.parentElement
    if (!secao || !el || !pai) return
    const medir = () => {
      if (el.hidden || el.clientWidth <= 0) return
      const estilo = getComputedStyle(el)
      const largura = Number.parseFloat(estilo.getPropertyValue('--mz-nicho-w')) || 112
      const vao = Number.parseFloat(estilo.columnGap) || 8
      const fora = secao.offsetWidth - el.clientWidth
      const util = lugarDaPrateleira(pai) - fora
      if (util <= 0) return
      const cabem = Math.max(1, Math.min(NICHOS_NO_MAXIMO, Math.floor((util + vao) / (largura + vao))))
      // a coluna que o nicho ganhou (entre a largura mínima e a máxima do CSS)
      const coluna = Number.parseFloat(estilo.gridTemplateColumns) || largura
      // 12 px de Bricolage seminegrito: ~6,9 px por letra; a etiqueta tem 14 px de respiro (e, na
      // bancada baixa, divide o nicho com o vão: --mz-nicho-recuo)
      const recuo = Number.parseFloat(estilo.getPropertyValue('--mz-nicho-recuo')) || 0
      const letras = Math.max(8, Math.floor((coluna - recuo - 14) / 6.9))
      setMedida((m) => (m.cabem === cabem && m.letras === letras ? m : { cabem, letras }))
    }
    medir()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(medir)
    ro.observe(pai)
    ro.observe(el)
    // onde o lugar vem da bancada, é ela que muda de largura com a janela
    if (pai.parentElement) ro.observe(pai.parentElement)
    return () => ro.disconnect()
  }, [estante, lista])
  return medida
}

export function Prateleira({ execucao: e }: { execucao?: Execucao }) {
  const arquivos = e ? entreguesDa(e) : []
  const pasta = pastaComum(arquivos)
  const id = `mz-prateleira-${e?.id ?? 'livre'}`
  const estante = useRef<HTMLElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const { cabem, letras } = useNichosQueCabem(estante, lista)

  // a peça que chegou depois da primeira pintura entra no nicho; a classe fica (a chave é estável)
  const [primeiras] = useState(() => new Set(arquivos))

  const n = arquivos.length
  const { aVista, mais } = nichosDaPrateleira(arquivos, cabem)
  const transborda = mais > 0
  const onde = contaDaPrateleira(e, n)
  const abrirPasta = () => enviar(pasta ? { tipo: 'abrirPasta', caminho: pasta.replace(/\/$/, '') } : { tipo: 'abrirPastaDoNegocio' })
  // sem peça nenhuma (na bancada ainda sem peça, pronto, pane, parado): a prateleira é uma linha
  const linha = n === 0

  return (
    <section
      ref={estante}
      className={cx('mz-prateleira', linha && 'mz-prateleira--linha')}
      aria-labelledby={id}
      data-nichos={Math.max(1, aVista.length + (transborda ? 1 : 0))}
      style={{ '--mz-nichos': Math.max(1, aVista.length + (transborda ? 1 : 0)) } as React.CSSProperties}
    >
      <header className="mz-prateleira__cabeca">
        <h2 className="mz-prateleira__titulo" id={id}>
          Peças prontas
        </h2>
        <p className="mz-prateleira__conta">
          {onde}
          {pasta && n > 0 && (
            <span className="mz-prateleira__onde" title={pasta}>
              {' '}
              na pasta {nomeDaPasta(pasta)}
            </span>
          )}
        </p>
        {n > 0 && (
          <BotaoTexto icone="pasta" className="mz-prateleira__pasta" onClick={abrirPasta} title={pasta || undefined}>
            Abrir a pasta
          </BotaoTexto>
        )}
      </header>
      <ul ref={lista} className="mz-prateleira__nichos" hidden={linha}>
        {aVista.map((caminho) => {
          const nome = nomeDoArquivo(caminho)
          return (
            <li key={caminho} className={cx('mz-nicho', !primeiras.has(caminho) && 'mz-nicho--novo')}>
              <button type="button" className="mz-nicho__botao" title={caminho} onClick={() => enviar({ tipo: 'abrirArquivo', caminho, modo: 'ver' })}>
                <span className="mz-nicho__vao">
                  <Previa caminho={caminho} />
                </span>
                <span className="mz-nicho__etiqueta">
                  <b className="mz-nicho__nome">
                    <span className="mz-so-leitor">Abrir {nome}</span>
                    <span aria-hidden>{nomeNaEtiqueta(nome, letras)}</span>
                  </b>
                  <span className="mz-nicho__tipo">{tipoDoPacote(caminho).toLowerCase()}</span>
                </span>
              </button>
            </li>
          )
        })}
        {transborda && (
          <li className="mz-nicho mz-nicho--mais">
            <button type="button" className="mz-nicho__botao" onClick={abrirPasta} title={pasta || undefined}>
              <span className="mz-nicho__vao">
                <span className="mz-nicho__mais">+{mais}</span>
              </span>
              <span className="mz-nicho__etiqueta">
                <b className="mz-nicho__nome">na pasta</b>
                <span className="mz-nicho__tipo">abrir a pasta</span>
              </span>
            </button>
          </li>
        )}
      </ul>
    </section>
  )
}
