// "Mais algum ajuste?": o mesmo objeto de abrir OS do painel, em pé na bancada do console. Uma
// plaqueta de alumínio rebitada com a pergunta e o número da OS que vai abrir, e embaixo o poço
// usinado onde se escreve. O ajuste é uma OS nova, com número novo, ligada a esta (`continuaDe`):
// a nota diz isso com todas as letras. Enquanto a OS está na bancada dá pra escrever, mas a tecla
// (sempre "Mandar o ajuste") fica travada, e uma explicação só, no pé, diz quando ela solta. Nada
// sai sozinho: quando a OS sair, a pessoa manda. Ctrl+Enter (⌘+Enter no Mac) manda; o atalho só
// aparece com o foco no poço.
import { useRef } from 'react'
import type { Estado, Execucao } from '../../src/shared/protocolo'
import { proximoNumero, textoDaOS, textoDaOSDe } from '../oficina'
import { Cracha } from '../emblemas'
import { useRascunhoDoAjuste } from '../estado'
import { enviar } from '../ponte'
import { Tecla, cx, ehMandar, useAlturaDoCampo } from './Pecas'

export function Ajuste({ execucao: e, estado }: { execucao: Execucao; estado: Estado }) {
  const [texto, setTexto] = useRascunhoDoAjuste(e.id, estado.execucoes)
  const campo = useRef<HTMLTextAreaElement>(null)
  useAlturaDoCampo(campo, texto, 5)
  const rodando = e.estado === 'rodando'
  const numero = textoDaOSDe(e, estado.execucoes)
  const proxima = textoDaOS(proximoNumero(estado.execucoes))
  const atalho = estado.ambiente.plataforma === 'mac' ? '⌘ Enter' : 'Ctrl Enter'
  const id = `mz-continuar-${e.id}`
  const idNota = `${id}-nota`
  const pode = !rodando && texto.trim() !== ''
  const mandar = () => {
    if (!pode) {
      if (!rodando) campo.current?.focus()
      return
    }
    enviar({ tipo: 'continuar', id: e.id, pedido: texto.trim() })
    setTexto('')
  }
  return (
    <form
      className={cx('mz-ajuste', rodando && 'mz-ajuste--esperando', texto !== '' && 'mz-ajuste--escrito')}
      onSubmit={(ev) => {
        ev.preventDefault()
        mandar()
      }}
    >
      <div className="mz-ajuste__plaqueta">
        <i className="mz-rebite mz-rebite--1" aria-hidden />
        <i className="mz-rebite mz-rebite--4" aria-hidden />
        <label className="mz-ajuste__rotulo" htmlFor={id}>
          Mais algum ajuste?
        </label>
        <span className="mz-ajuste__os" aria-hidden>
          <small>OS</small>
          {proxima}
        </span>
      </div>
      <div className="mz-poco mz-ajuste__poco">
        <textarea
          ref={campo}
          id={id}
          className="mz-poco__campo mz-ajuste__campo"
          rows={1}
          value={texto}
          aria-describedby={idNota}
          placeholder="Troca a capa, muda o tom…"
          onChange={(ev) => setTexto(ev.target.value)}
          onKeyDown={(ev) => {
            if (ehMandar(ev)) {
              ev.preventDefault()
              mandar()
            }
          }}
        />
        <kbd className="mz-ajuste__atalho" aria-hidden>
          {atalho}
        </kbd>
      </div>
      <footer className="mz-ajuste__pe">
        <p className="mz-ajuste__nota" id={idNota}>
          {rodando ? (
            <span>Solta quando a OS {numero} sair da bancada.</span>
          ) : (
            <>
              <Cracha agente={e.agente} className="mz-cracha" />
              <span>
                Abre a OS {proxima}, continuando a conversa da {numero}.
              </span>
            </>
          )}
        </p>
        <Tecla type="submit" rotulo="Mandar o ajuste" icone="mandar" cor="acao" travada={rodando} aria-describedby={idNota} />
      </footer>
    </form>
  )
}
