// Ganchos pequenos da interface (as contas puras moram em oficina.ts).
import { useEffect, useState } from 'react'

export { nomeDoArquivo } from './oficina'
export { cx } from './componentes/Pecas'

/** Re-renderiza a cada `intervaloMs` e devolve o "agora". */
export function useAgora(intervaloMs: number, ligado = true): number {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    if (!ligado) return
    setAgora(Date.now())
    const t = window.setInterval(() => setAgora(Date.now()), intervaloMs)
    return () => window.clearInterval(t)
  }, [intervaloMs, ligado])
  return agora
}

/** A largura da webview (o painel é a própria barra lateral), atualizada quando ela muda. */
export function useLargura(): number {
  const [largura, setLargura] = useState(() => window.innerWidth)
  useEffect(() => {
    const medir = () => setLargura(window.innerWidth)
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [])
  return largura
}

/**
 * Os tempos de movimento do sistema, lidos dos tokens (`--mz-d-*` em tokens.css): o mesmo número
 * no CSS e no TypeScript. `tempo('chamada', 2400)` devolve ms; o reserva vale fora do navegador
 * (testes) ou se o token faltar.
 */
export function curva(nome: 'sai' | 'entra' | 'mola'): string {
  const reserva = { sai: 'cubic-bezier(0.2, 0.7, 0.1, 1)', entra: 'cubic-bezier(0.5, 0, 0.9, 0.4)', mola: 'cubic-bezier(0.34, 1.4, 0.5, 1)' }[nome]
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return reserva
  return getComputedStyle(document.documentElement).getPropertyValue(`--mz-${nome}`).trim() || reserva
}

/** A duração de um token `--mz-d-*` em ms (ver `curva` pras curvas `--mz-sai`, `--mz-entra`, `--mz-mola`). */
export function tempo(nome: string, reserva: number): number {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return reserva
  const bruto = getComputedStyle(document.documentElement).getPropertyValue(`--mz-d-${nome}`).trim()
  const n = Number.parseFloat(bruto)
  if (!Number.isFinite(n)) return reserva
  return bruto.endsWith('ms') ? n : bruto.endsWith('s') ? n * 1000 : n
}

/**
 * Quanto a OS chamada dura na tela, no painel e no console (o token --mz-d-chamada: a coreografia
 * e um respiro). Depois dela, o pronto continua no aparelho até a pessoa ir buscar.
 */
export const chamadaMs = () => tempo('chamada', 2400)

/**
 * Movimento reduzido: pedido pelo sistema ou pelo editor (`workbench.reduceMotion`, que o editor
 * põe na webview como a classe `vscode-reduce-motion` do body). O CSS ouve os dois do mesmo jeito
 * (movimento.css).
 */
export function movimentoReduzido(): boolean {
  if (typeof document !== 'undefined' && document.body?.classList.contains('vscode-reduce-motion')) return true
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
