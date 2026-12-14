/**
 * Contrato do estado do MazyOS em `$.state`: o que o painel, a linha de
 * status e os hooks leem sobre o workspace do negócio e sobre a oficina (as
 * ordens de serviço da sessão, cada uma com o seu número).
 */

export type MazyosChave = 'empresa' | 'preferencias' | 'estrategia' | 'design'

export type MazyosArquivo = {
  /** Qual memória é: empresa, preferencias, estrategia ou design (identidade). */
  chave: MazyosChave
  /** Como o painel chama o arquivo (`empresa.md`). */
  rotulo: string
  /** Caminho absoluto no workspace. */
  caminho: string
  /** O arquivo existe no disco. */
  existe: boolean
  /** Tem conteúdo real, além do template em branco. */
  preenchido: boolean
  /** Última modificação, em milissegundos desde a época; 0 quando não há. */
  mtimeMs: number
}

export type MazyosWorkspace = {
  /** A raiz do workspace (a pasta do negócio), absoluta. */
  raiz: string
  /** A pasta tem `_memoria/`: é um workspace MazyOS. */
  instalado: boolean
  /** Nome do negócio, lido de `_memoria/empresa.md`; null se não achou. */
  nome: string | null
  /** O que o negócio faz, em uma linha; null se não achou. */
  negocio: string | null
  /** Prioridade principal de `_memoria/estrategia.md`; null se não achou. */
  foco: string | null
  /** Resumo do tom de voz de `_memoria/preferencias.md`; null se não achou. */
  tom: string | null
  /** Os arquivos de memória, na ordem do painel. */
  arquivos: MazyosArquivo[]
  /** Quando essa leitura foi feita (`$.clock.now()`). */
  lidoEm: number
}

/**
 * Onde a OS está: o estado que a tela mostra.
 * `bancada` enquanto o turno roda (ou enquanto os ajudantes que ele chamou
 * ainda trabalham); `pronto` (pode buscar) quando o Claude respondeu e a OS
 * escreveu arquivo; `esperando` quando o Claude respondeu sem escrever nada
 * (fez uma pergunta, respondeu na tela): o próximo turno continua a mesma OS,
 * com o mesmo número; `pane` num erro ou numa recusa; `parado` quando foi
 * interrompido, ou quando o fim do turno não chegou.
 */
export type MazyosDesfecho = 'bancada' | 'pronto' | 'esperando' | 'pane' | 'parado'

/**
 * Uma ordem de serviço: um turno da conversa principal que chamou uma skill do
 * MazyOS ou escreveu arquivo, com o seu número. Conversa solta não abre OS.
 */
export type MazyosOS = {
  /** O número, de 1 a 999 (depois de 999 volta pro 1); mostrado com três dígitos. */
  numero: number
  /** O turno que a OS é (`turn.start` e `turn.complete` carregam o mesmo id). */
  turnId: string
  /** A skill do MazyOS que fez o serviço (`carrossel`), sem o prefixo; null num serviço avulso. */
  skill: string | null
  desfecho: MazyosDesfecho
  /**
   * Por que deu pane ou parou: erro do motor, recusa, a pessoa mandou parar
   * (`usuario`), ou o fim do turno nunca chegou à oficina (`perdido`: a sessão
   * recomeçou ou o mod recarregou no meio).
   */
  motivo: 'erro' | 'recusa' | 'usuario' | 'perdido' | null
  /** Quando a OS foi aberta (`$.clock.now()`). */
  inicio: number
  /** Quanto o serviço levou, em milissegundos; null enquanto está na bancada. */
  duracaoMs: number | null
  /** O que o motor fez por último, em palavras simples (`escrevendo saidas/x.html`). */
  passo: string | null
  /** Quantos passos a OS já deu: cada ferramenta que o motor chamou depois que ela abriu. */
  passos: number
  /**
   * As peças que o motor entregou, relativas à pasta, sem repetir: os arquivos
   * que ele escreveu ou ajustou (fora as folhas da planta da casa) e os que
   * apareceram em `saidas/` e `marketing/` durante a OS (o que um script gerou).
   */
  arquivos: string[]
  /** A OS escreveu algum arquivo (a planta da casa conta): só assim ela fica pronta. */
  escreveu: boolean
}

/** O turno da conversa principal que está rodando: vira OS no primeiro sinal de trabalho. */
export type MazyosTurno = {
  turnId: string
  /** Quando o turno começou (`$.clock.now()`). */
  inicio: number
}

/**
 * A oficina da sessão: o contador de OS e as últimas ordens. É o atendimento
 * da sessão do Claude Code, contado à parte da numeração da extensão.
 */
export type MazyosOficina = {
  /** O último número dado; 0 quando a sessão ainda não abriu OS. */
  ultima: number
  /** O turno da conversa principal rodando agora, OS ou não; null entre turnos. */
  turno: MazyosTurno | null
  /** As últimas ordens, a mais nova primeiro. */
  ordens: MazyosOS[]
  /** Até quando (`$.clock.now()`) o aparelho chama a última OS; 0 quando não chama. */
  chamadaAte: number
  /** Uma skill pedida antes de o turno começar, que a próxima OS leva. */
  pendente: string | null
}

declare module 'claude-code' {
  interface PluginState {
    mazyos: {
      workspace: Shaped<MazyosWorkspace | null>
      /** As ordens da sessão e o contador: acende o aparelho, a linha de status e a linha de fim. */
      oficina: Shaped<MazyosOficina>
    }
  }
}
