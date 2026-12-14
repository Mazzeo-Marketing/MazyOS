// A voz da oficina: como o terminal diz cada coisa. Todo serviço vira uma OS
// com número; o motor trabalha na bancada; a OS sai pronta (pode buscar), dá
// pane ou fica parada. Voz de oficina brasileira: direta, sem diminutivo, sem
// gíria de programador.

import type { MazyosArquivo, MazyosChave, MazyosOficina, MazyosOS, MazyosWorkspace } from '../types'
import { normalizar } from './memoria'
import { VERBO_LIVRE, VERBOS } from './verbos'
import type { Verbo } from './verbos'

/** Arquivo de trabalho, não peça: o script que gerou as imagens. */
export const SCRIPT = /\.(?:m?js|cjs|ts|py|sh|rb)$/i
export const IMAGEM = /\.(?:png|jpe?g|webp|gif|svg|avif)$/i

// ---------------------------------------------------------------------------
// O número e o verbo
// ---------------------------------------------------------------------------

/** O número com três dígitos: 7 vira 007. */
export function numeroDaOS(numero: number): string {
  return String(numero).padStart(3, '0')
}

/** "OS 048": como a OS é chamada em toda linha. */
export function textoDaOS(numero: number): string {
  return `OS ${numeroDaOS(numero)}`
}

/** O próximo número: depois de 999 volta pro 001. */
export function numeroSeguinte(numero: number): number {
  return numero >= 999 ? 1 : numero + 1
}

/** 0:31, 1:04, 12:00: o relógio do aparelho. */
export function relogio(ms: number): string {
  const segundos = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`
}

export function verboDe(os: MazyosOS): Verbo {
  return (os.skill !== null ? VERBOS[os.skill] : undefined) ?? VERBO_LIVRE
}

/** A skill do MazyOS por trás de um nome de skill (`mazyos:carrossel` ou `carrossel` do plugin). */
export function skillDoMazyos(nome: string, plugin: string | undefined): string | null {
  const curto = nome.startsWith('mazyos:') ? nome.slice('mazyos:'.length) : plugin === 'mazyos' ? nome : null
  return curto !== null && curto in VERBOS ? curto : null
}

// ---------------------------------------------------------------------------
// As peças prontas
// ---------------------------------------------------------------------------

/** As peças da OS: sem os scripts que geraram o resto (o render.js do carrossel), quando há resto. */
export function pecasProntas(arquivos: readonly string[]): string[] {
  const pecas = arquivos.filter(arquivo => !SCRIPT.test(arquivo))
  return pecas.length > 0 ? pecas : arquivos.slice()
}

/** A pasta de um caminho relativo (`saidas/carrossel`), ou '' na raiz. */
export function pastaDe(caminho: string): string {
  const corte = caminho.lastIndexOf('/')
  return corte < 0 ? '' : caminho.slice(0, corte)
}

/**
 * O que saiu da bancada, dito pelo que é: o caminho, quando é uma peça só;
 * "6 imagens em saidas/carrossel/", quando tudo saiu numa pasta; a conta,
 * quando saiu espalhado. Null quando a OS não entregou peça.
 */
export function entrega(arquivos: readonly string[]): string | null {
  const itens = pecasProntas(arquivos)
  if (itens.length === 0) return null
  if (itens.length === 1) return itens[0]!
  const tipo = itens.every(arquivo => IMAGEM.test(arquivo)) ? 'imagens' : 'peças'
  const pastas = new Set(itens.map(pastaDe))
  const pasta = pastas.size === 1 ? [...pastas][0]! : null
  if (pasta === null) return `${itens.length} ${tipo} prontas`
  return pasta === '' ? `${itens.length} ${tipo}` : `${itens.length} ${tipo} em ${pasta}/`
}

// ---------------------------------------------------------------------------
// Os estados da OS
// ---------------------------------------------------------------------------

/** O estado por extenso, pro texto alternativo do aparelho nas superfícies gráficas. */
export const ESTADO: Record<MazyosOS['desfecho'], string> = {
  bancada: 'na bancada',
  pronto: 'pronta, pode buscar',
  esperando: 'esperando a sua resposta',
  pane: 'deu pane',
  parado: 'parada',
}

/**
 * A palavra do chaveiro no quadro de OS: o verbo no passado ("montou"),
 * "pane", "parada"; e "esperando" enquanto a pessoa não responde.
 */
export function palavraDoChaveiro(os: MazyosOS): string {
  if (os.desfecho === 'pronto') return verboDe(os).fez.split(' ')[0] ?? ''
  if (os.desfecho === 'pane') return 'pane'
  if (os.desfecho === 'parado') return 'parada'
  return os.desfecho
}

/** Como parou, sem acusar ninguém quando não se sabe. A OS é feminina: "Parada por você". */
export function comoParou(os: MazyosOS): string {
  return os.motivo === 'usuario' ? 'Parada por você' : 'Parou antes do fim'
}

/** A pane em português, sem código de erro: o que aconteceu com o motor. */
export function explicacaoDaPane(os: MazyosOS, comeco: 'maiuscula' | 'minuscula' = 'maiuscula'): string {
  const texto = os.motivo === 'recusa' ? 'o Claude recusou o serviço' : 'erro no motor Claude'
  return comeco === 'maiuscula' ? frase(texto) : texto
}

// ---------------------------------------------------------------------------
// A casa: o negócio, o foco e a planta
// ---------------------------------------------------------------------------

/** Como a planta da casa chama cada folha: o nome da coisa, o mesmo da extensão. */
export const NOME: Record<MazyosChave, string> = {
  empresa: 'Empresa',
  preferencias: 'Preferências e tom',
  estrategia: 'Estratégia e foco',
  design: 'Identidade visual',
}

/** O aviso de um arquivo vigiado editado: a folha da planta que mudou. */
export const ATUALIZADO: Record<string, string> = {
  '_memoria/empresa.md': 'Planta da casa atualizada: empresa.',
  '_memoria/preferencias.md': 'Planta da casa atualizada: preferências e tom.',
  '_memoria/estrategia.md': 'Planta da casa atualizada: estratégia e foco.',
  'identidade/design-guide.md': 'Planta da casa atualizada: identidade visual.',
  'claude.md': 'Regras da casa atualizadas.',
}

export const OFICINA_FECHADA = 'A oficina tá fechada.'
export const CONVITE =
  'Antes da primeira OS, o Mazy conhece a casa e desenha a planta dela aqui na pasta: quem é o negócio, como ele fala e o que importa agora.'
export const CONVITE_NOTA = 'Nada é sobrescrito sem perguntar.'
export const SEM_FOCO = 'Em branco. Escreve o foco na folha Estratégia e foco.'

const DIA = 24 * 60 * 60 * 1000

/** Caixa alta de plaqueta, com os acentos do português. */
export function cartaz(texto: string): string {
  return texto.toLocaleUpperCase('pt-BR')
}

export function haQuanto(agora: number, mtimeMs: number): string {
  const dias = Math.floor(Math.max(0, agora - mtimeMs) / DIA)
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'ontem'
  if (dias < 14) return `há ${dias} dias`
  if (dias < 60) return `há ${Math.floor(dias / 7)} semanas`
  return `há ${Math.floor(dias / 30)} meses`
}

/** O estado de uma folha da planta em poucas letras. */
export function estadoDaFolha(arquivo: MazyosArquivo, agora: number): string {
  if (!arquivo.existe) return 'não existe'
  if (!arquivo.preenchido) return 'em branco'
  return arquivo.mtimeMs > 0 ? haQuanto(agora, arquivo.mtimeMs) : 'desenhada'
}

/** O último trecho do caminho: o nome da pasta. */
export function nomeDaPasta(caminho: string): string {
  return caminho.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || caminho
}

export function nomeDoNegocio(ws: MazyosWorkspace): string {
  return ws.nome ?? (nomeDaPasta(ws.raiz) || 'Seu negócio')
}

/** A descrição vem do arquivo como fragmento ("pães de fermentação..."): abre com maiúscula. */
export function frase(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1)
}

export function contagem(ws: MazyosWorkspace): { cheios: number; total: number; faltam: string[] } {
  const faltam = ws.arquivos.filter(arquivo => !arquivo.preenchido).map(arquivo => NOME[arquivo.chave])
  return { cheios: ws.arquivos.length - faltam.length, total: ws.arquivos.length, faltam }
}

/** "A, B e C". */
export function lista(itens: string[]): string {
  if (itens.length <= 1) return itens.join('')
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`
}

/** O caminho relativo à pasta do negócio, pra leitura da máquina: `saidas/x.html`, não o caminho inteiro. */
export function relativo(raiz: string | undefined, caminho: string): string {
  const alvo = normalizar(caminho)
  if (raiz === undefined) return nomeDaPasta(alvo)
  const base = `${normalizar(raiz)}/`
  return alvo.startsWith(base) ? alvo.slice(base.length) : nomeDaPasta(alvo)
}

/**
 * O tempo do passo, a mesma regra da leitura da máquina no console: enquanto
 * a ferramenta corre, o verbo é gerúndio ("lendo"); quando ela volta, passado
 * ("leu"). O passo que ficou na tela depois de terminar não finge que corre.
 */
export type TempoDoPasso = 'correndo' | 'feito'

/** Cada ferramenta do motor nos dois tempos: [correndo, feito] e o complemento. */
function verboDoPasso(ferramenta: string): { verbo: [string, string]; resto: string | null } {
  switch (ferramenta) {
    case 'Read':
      return { verbo: ['lendo', 'leu'], resto: 'um arquivo' }
    case 'Write':
      return { verbo: ['escrevendo', 'escreveu'], resto: 'um arquivo' }
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return { verbo: ['ajustando', 'ajustou'], resto: 'um arquivo' }
    case 'Bash':
      return { verbo: ['rodando', 'rodou'], resto: 'um comando' }
    case 'Grep':
    case 'Glob':
      return { verbo: ['procurando', 'procurou'], resto: 'nos arquivos' }
    case 'WebFetch':
    case 'WebSearch':
      return { verbo: ['pesquisando', 'pesquisou'], resto: 'na internet' }
    case 'Agent':
    case 'Task':
      return { verbo: ['chamando', 'chamou'], resto: 'um ajudante' }
    case 'TodoWrite':
      return { verbo: ['organizando', 'organizou'], resto: 'os passos' }
    case 'Skill':
      return { verbo: ['pegando', 'pegou'], resto: 'a ferramenta' }
    case 'AskUserQuestion':
      return { verbo: ['esperando', 'recebeu'], resto: 'a sua resposta' }
    default:
      return { verbo: ['trabalhando', 'fez um passo'], resto: null }
  }
}

/**
 * O passo em português simples, a partir da ferramenta que o motor chamou:
 * `lendo _memoria/empresa.md` enquanto corre, `leu _memoria/empresa.md` quando
 * volta. Com caminho, o caminho no lugar de "um arquivo".
 */
export function passoDe(
  ferramenta: string,
  entrada: Record<string, unknown>,
  raiz: string | undefined,
  tempo: TempoDoPasso = 'correndo',
): string {
  const caminho = typeof entrada.file_path === 'string' ? relativo(raiz, entrada.file_path) : null
  const { verbo, resto } = verboDoPasso(ferramenta)
  const palavra = tempo === 'correndo' ? verbo[0] : verbo[1]
  const complemento = resto === 'um arquivo' && caminho !== null ? caminho : resto
  return complemento === null ? palavra : `${palavra} ${complemento}`
}

/** A resposta do /mazyos: o que está aberto, em três linhas no máximo. */
export function resumo(ws: MazyosWorkspace, oficina: MazyosOficina, painelColocado: boolean): string {
  if (!ws.instalado) {
    return [
      `${OFICINA_FECHADA} A pasta ${nomeDaPasta(ws.raiz)} ainda não tem o MazyOS.`,
      'Pra abrir, rode /mazyos:instalar. Antes da primeira OS, o Mazy conhece a casa e desenha a planta dela.',
    ].join('\n')
  }
  const { cheios, total, faltam } = contagem(ws)
  const planta =
    faltam.length === 0 ? 'planta conferida' : `planta ${cheios} de ${total} folhas, falta escrever ${lista(faltam)}`
  const proxima = `Próxima: ${textoDaOS(numeroSeguinte(oficina.ultima))}.`
  return [
    `${cartaz(nomeDoNegocio(ws))} · ${planta}`,
    `Foco do negócio: ${ws.foco ?? SEM_FOCO}`,
    painelColocado ? `${proxima} Painel aberto.` : `${proxima} O painel abre quando a janela tiver espaço.`,
  ].join('\n')
}
