// A plaqueta da peça: a chapa de alumínio rebitada que fica com o serviço depois que ele sai da
// bancada, como a plaqueta de identificação de um motor. Primeiro a linha-resumo ("Montou o
// carrossel" sob "OS 048"), depois o motor, os passos com as parcelas em caixas (o total é a soma
// delas: contaDosPassos), o tempo de bancada, as peças e o custo. No canto, a punção do mestre.
// Custo pela regra da cobrança: plano = "incluso no seu plano"; chave = o valor; rodando = "sai no
// fim"; sem número, a linha some. Hora única quando começo e fim caem no mesmo minuto.
import type { Estado, Execucao } from '../../src/shared/protocolo'
import { plaquetaDa, contaDosPassos, custoDa, duracaoDa, estadoConjugado, intervaloImpresso, maiuscula, nomeDoModelo, relogio, textoDaOSDe } from '../oficina'
import { Icone } from '../emblemas'
import { cx } from './Pecas'

function Campo({ rotulo, valor, children, largo = false }: { rotulo: string; valor: string | number; children?: React.ReactNode; largo?: boolean }) {
  return (
    <div className={cx('mz-plaqueta__campo', largo && 'mz-plaqueta__campo--largo')}>
      <dt>{rotulo}</dt>
      <dd>
        <b>{valor}</b>
        {children}
      </dd>
    </div>
  )
}

/**
 * As parcelas dos passos, nos nomes que a leitura usa: o aviso é a máquina falando (a leitura o
 * grava como FALOU), então ele conta como fala. O total continua fechando com as parcelas.
 */
export function parcelasDaPlaqueta(passos: ReturnType<typeof contaDosPassos>): [number, string, string][] {
  const todas: [number, string, string][] = [
    [passos.leituras, 'leitura', 'leituras'],
    [passos.escritas, 'escrita', 'escritas'],
    [passos.comandos, 'comando', 'comandos'],
    [passos.falas + passos.avisos, 'fala', 'falas'],
    [passos.erros, 'com pane', 'com pane'],
    [passos.interrompidos, 'cortado no meio', 'cortados no meio'],
  ]
  return todas.filter(([n]) => n > 0)
}

/** As peças na plaqueta: o número, ou "nenhuma" (e "nenhuma nova" quando ele escreveu numa que já existia). */
export function pecasDaPlaqueta(pecas: number, escritas: number): string | number {
  if (pecas > 0) return pecas
  return escritas > 0 ? 'nenhuma nova' : 'nenhuma'
}

/** A lâmpada do estado, pequena, na linha-resumo: verde pronto, vermelha pane, apagada parada. */
const LAMPADA: Record<Execucao['estado'], string> = { ok: 'pronto', erro: 'pane', cancelado: 'parada', rodando: 'bancada' }

export function Plaqueta({
  execucao: e,
  estado,
  agora,
  leituraAberta,
  aoVerLeitura,
}: {
  execucao: Execucao
  estado: Estado
  agora: number
  /** Sem `aoVerLeitura`, não tem "Ver a leitura inteira" (a leitura já está na mesa). */
  leituraAberta?: boolean
  aoVerLeitura?: () => void
}) {
  const c = plaquetaDa(e)
  const agente = estado.agentes.find((a) => a.id === e.agente)
  const marca = agente?.marca ?? e.agente
  const numero = textoDaOSDe(e, estado.execucoes)
  // uma conta só: o total é a soma das parcelas (contaDosPassos)
  const passos = contaDosPassos(e)
  const parcelas = parcelasDaPlaqueta(passos)
  const custo = custoDa(e, agente)
  const tempo = duracaoDa(e, agora)
  const rodando = e.estado === 'rodando'
  const doInicio = e.eventos.find((ev) => ev.tipo === 'inicio')
  const modelo = nomeDoModelo(agente, doInicio?.tipo === 'inicio' ? doInicio.modelo : undefined)
  const quem = modelo ? (modelo.startsWith(marca) ? modelo : `${marca} ${modelo}`) : marca
  const resumo = maiuscula(estadoConjugado(e, estado.skills))
  return (
    <section className={cx('mz-plaqueta', `mz-plaqueta--${e.estado}`, leituraAberta && 'mz-plaqueta--aberto')} aria-label={`Plaqueta da OS ${numero}`}>
      <div className="mz-plaqueta__chapa">
        <i className="mz-rebite mz-rebite--1" aria-hidden />
        <i className="mz-rebite mz-rebite--2" aria-hidden />
        <i className="mz-rebite mz-rebite--3" aria-hidden />
        <i className="mz-rebite mz-rebite--4" aria-hidden />
        <header className="mz-plaqueta__cabeca">
          <p className="mz-plaqueta__os">
            <small>OS</small> {numero}
          </p>
          <p className="mz-plaqueta__resumo">
            <span className="mz-plaqueta__lampada" data-luz={LAMPADA[e.estado]} aria-hidden />
            {resumo}
          </p>
          <p className="mz-plaqueta__quando">{intervaloImpresso(c.inicio, c.fim)}</p>
        </header>
        <dl className="mz-plaqueta__campos">
          <Campo rotulo="Motor" valor={quem} largo />
          <Campo rotulo="Passos" valor={passos.total === 0 ? 'nenhum' : passos.total} largo>
            {parcelas.length > 0 && (
              <span className="mz-plaqueta__parcelas">
                {parcelas.map(([n, um, varios]) => (
                  <span key={um} className="mz-plaqueta__parcela">
                    <b>{n}</b> {n === 1 ? um : varios}
                  </span>
                ))}
              </span>
            )}
          </Campo>
          {tempo !== undefined && <Campo rotulo={rodando ? 'Na bancada há' : 'Tempo'} valor={relogio(tempo)} />}
          <Campo rotulo="Peças" valor={pecasDaPlaqueta(c.arquivos, passos.escritas)} />
          {custo?.tipo === 'plano' ? (
            <Campo rotulo="Custo" valor="incluso no seu plano" />
          ) : rodando ? (
            <Campo rotulo="Custo" valor="sai no fim" />
          ) : (
            custo !== undefined && <Campo rotulo="Custo estimado" valor={custo.valor} />
          )}
        </dl>
        <footer className="mz-plaqueta__pe">
          {aoVerLeitura && (
            <button type="button" className="mz-plaqueta__abrir" aria-expanded={leituraAberta} onClick={aoVerLeitura}>
              <Icone nome={leituraAberta ? 'acima' : 'abaixo'} className="mz-icone" />
              {leituraAberta ? 'Recolher a leitura' : 'Ver a leitura inteira'}
            </button>
          )}
          {/* a punção do mestre: os olhos do Mazy batidos em rebaixo, sem texto */}
          <svg className="mz-plaqueta__puncao" viewBox="0 0 24 12" aria-hidden>
            <path d="M2 3 L10 6 L10 10 L3 10 Z M22 3 L14 6 L14 10 L21 10 Z" />
          </svg>
        </footer>
      </div>
    </section>
  )
}
