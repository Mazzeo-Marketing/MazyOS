// Os avisos: o recado curto do Mazy (planta relida, abri o terminal, o GPT não reconheceu a
// conta). Cada um é uma etiqueta de aço presa um instante acima do pé, com a lâmpada do nível.
// Somem sozinhos (erro fica mais); com o mouse em cima ou o foco dentro, o tempo para. Quem sai
// desce e apaga (--mz-d-sai) antes de sair da pilha, e os que ficam assentam no lugar novo (FLIP).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { dispensarAviso, useLoja, type Aviso } from '../estado'
import { curva, movimentoReduzido, tempo } from '../util'
import { BotaoIcone, SoLeitor, cx } from './Pecas'

const TEMPO = { info: 4200, ok: 3200, erro: 9000 }

function UmAviso({ aviso, refDe }: { aviso: Aviso; refDe: (el: HTMLLIElement | null) => void }) {
  const [parado, setParado] = useState(false)
  const [saindo, setSaindo] = useState(false)
  const restante = useRef(TEMPO[aviso.nivel])
  const comecou = useRef(Date.now())
  const sair = useCallback(() => {
    setSaindo(true)
    window.setTimeout(() => dispensarAviso(aviso.id), movimentoReduzido() ? 0 : tempo('sai', 160))
  }, [aviso.id])

  useEffect(() => {
    if (parado || saindo) return
    comecou.current = Date.now()
    const t = window.setTimeout(sair, restante.current)
    return () => {
      window.clearTimeout(t)
      restante.current = Math.max(0, restante.current - (Date.now() - comecou.current))
    }
  }, [parado, saindo, sair])

  const marca = aviso.nivel === 'ok' ? 'ok' : aviso.nivel === 'erro' ? 'erro' : undefined
  return (
    <li
      ref={refDe}
      className={cx('mz-aviso', aviso.nivel !== 'info' && `mz-aviso--${aviso.nivel}`, saindo && 'mz-aviso--saindo')}
      onMouseEnter={() => setParado(true)}
      onMouseLeave={() => setParado(false)}
      onFocus={() => setParado(true)}
      onBlur={() => setParado(false)}
    >
      <span className={cx('mz-marca', marca && `mz-marca--${marca}`)} aria-hidden />
      <span className="mz-aviso__texto">{aviso.texto}</span>
      <BotaoIcone icone="fechar" rotulo="Fechar o aviso" onClick={sair} />
    </li>
  )
}

/**
 * A pilha que se vê, e as duas regiões que o leitor de tela ouve (sempre montadas, uma por nível):
 * o erro vai pela de alerta, o resto pela de status. Antes o erro tinha role=alert dentro de uma
 * região polite e podia ser lido duas vezes.
 */
export function Avisos() {
  const { avisos } = useLoja()
  const ultimo = (erro: boolean) => [...avisos].reverse().find((a) => (a.nivel === 'erro') === erro)?.texto ?? ''
  // FLIP: quem fica parte de onde estava e assenta (só transform)
  const elementos = useRef(new Map<number, HTMLLIElement>())
  const topos = useRef(new Map<number, number>())
  useLayoutEffect(() => {
    const agora = new Map<number, number>()
    for (const [id, el] of elementos.current) agora.set(id, el.offsetTop)
    if (!movimentoReduzido())
      for (const [id, topo] of agora) {
        const de = topos.current.get(id)
        if (de !== undefined && de !== topo)
          elementos.current.get(id)?.animate?.([{ transform: `translateY(${de - topo}px)` }, { transform: 'none' }], { duration: tempo('curta', 160), easing: curva('sai') })
      }
    topos.current = agora
  }, [avisos])
  return (
    <>
      <ol className="mz-avisos">
        {avisos.map((a) => (
          <UmAviso
            key={a.id}
            aviso={a}
            refDe={(el) => {
              if (el) elementos.current.set(a.id, el)
              else elementos.current.delete(a.id)
            }}
          />
        ))}
      </ol>
      <SoLeitor role="status">{ultimo(false)}</SoLeitor>
      <SoLeitor role="alert">{ultimo(true)}</SoLeitor>
    </>
  )
}
