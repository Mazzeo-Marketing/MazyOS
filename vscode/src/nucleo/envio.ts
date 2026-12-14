// Decisões do host sobre um envio, sem `vscode`: quem faz e com que modelo (só pra esse envio),
// como a conta estava ligada (a cobrança) e se a mensagem da interface tem a forma certa.
import type { AgenteId, EstadoAuth, Execucao, ParaExtensao } from '../shared/protocolo'

const AGENTES: readonly AgenteId[] = ['claude', 'codex', 'antigravity']

const ehAgente = (v: unknown): v is AgenteId => typeof v === 'string' && (AGENTES as readonly string[]).includes(v)

/**
 * Quem faz este envio e com que modelo. `agente` e `modelo` do `rodar` valem só praquele envio
 * (mandar de novo com outro, passar pra outro): sem eles, o padrão da casa. `modelo` undefined usa
 * o modelo configurado do agente; `null` ou em branco, o padrão do programa.
 */
export function quemFazOEnvio(
  pedido: { agente?: unknown; modelo?: unknown },
  padrao: AgenteId,
  modeloDe: (id: AgenteId) => string | null,
): { agente: AgenteId; modelo: string | null } {
  const agente = ehAgente(pedido.agente) ? pedido.agente : padrao
  if (pedido.modelo === undefined) return { agente, modelo: modeloDe(agente) }
  const modelo = typeof pedido.modelo === 'string' && pedido.modelo.trim() !== '' ? pedido.modelo.trim() : null
  return { agente, modelo }
}

/**
 * Como a execução é paga, gravado quando ela começa: com chave de API guardada, 'chave' (o
 * processo do programa recebe a chave); conectado pela conta, o método da conta. Sem conta
 * conhecida, nada: a interface usa o método atual do agente.
 */
export function cobrancaDe(auth: EstadoAuth, temChave: boolean): Execucao['cobranca'] {
  if (temChave) return 'chave'
  if (auth.estado !== 'conectado') return undefined
  return auth.metodo
}

const texto = (v: unknown) => typeof v === 'string'
const textoOpcional = (v: unknown) => v === undefined || typeof v === 'string'

/**
 * A mensagem que chegou da interface tem a forma de uma `ParaExtensao`? O host confere antes de
 * agir: os campos que viram caminho, endereço ou comando têm de ser texto, e agente, um dos três.
 */
export function mensagemValida(m: unknown): m is ParaExtensao {
  if (m === null || typeof m !== 'object' || Array.isArray(m)) return false
  const r = m as Record<string, unknown>
  switch (r.tipo) {
    case 'pronto':
    case 'recarregar':
    case 'instalar':
    case 'abrirPastaDoNegocio':
      return true
    case 'rodar':
      return (
        texto(r.pedido) &&
        textoOpcional(r.skill) &&
        (r.agente === undefined || ehAgente(r.agente)) &&
        (r.modelo === undefined || r.modelo === null || typeof r.modelo === 'string')
      )
    case 'conversar':
      return texto(r.skill)
    case 'continuar':
      return texto(r.id) && texto(r.pedido)
    case 'cancelar':
    case 'salvarSaida':
      return texto(r.id)
    case 'abrirConsole':
      return textoOpcional(r.id)
    case 'abrirArquivo':
      return texto(r.caminho) && (r.modo === undefined || r.modo === 'ver' || r.modo === 'editar')
    case 'abrirPasta':
      return texto(r.caminho)
    case 'escolherAgente':
    case 'entrar':
    case 'sair':
    case 'definirChave':
    case 'removerChave':
    case 'instalarAgente':
      return ehAgente(r.agente)
    case 'escolherModelo':
      return ehAgente(r.agente) && (r.modelo === null || typeof r.modelo === 'string')
    case 'copiar':
      return texto(r.texto)
    case 'configurar':
      return texto(r.chave)
    case 'abrirExterno':
      return texto(r.url)
    default:
      return false
  }
}
