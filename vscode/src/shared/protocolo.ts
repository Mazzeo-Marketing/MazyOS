// Contrato entre o host da extensão (Node, `src/`) e a interface (webview, `webview/`).
// Este arquivo é importado dos dois lados: nada de `vscode`, `node:*` ou DOM aqui.

/** Os três agentes que a extensão sabe operar. */
export type AgenteId = 'claude' | 'codex' | 'antigravity'

/** Estado da conta de um agente, visto pela extensão. */
export type EstadoAuth = {
  /** `ausente` = o CLI não está instalado; `verificando` = ainda não respondeu. */
  estado: 'conectado' | 'desconectado' | 'ausente' | 'verificando'
  /** `assinatura` = login na conta (Claude, ChatGPT, Google); `chave` = chave de API guardada. */
  metodo?: 'assinatura' | 'chave'
  /** E-mail ou nome da conta, quando o CLI informa. */
  conta?: string
  /** Plano ou detalhe curto: "Max", "ChatGPT", "Google". */
  detalhe?: string
}

export type Modelo = { id: string; rotulo: string }

export type AgenteInfo = {
  id: AgenteId
  /** Nome do produto que roda: "Claude Code", "Codex", "Antigravity". */
  nome: string
  /** Nome curto da marca pra interface: "Claude", "GPT", "Antigravity". */
  marca: string
  /** Uma frase sobre a conta que ele usa. */
  descricao: string
  instalado: boolean
  versao?: string
  /** Caminho do binário encontrado, pra diagnóstico. */
  binario?: string
  auth: EstadoAuth
  modelos: Modelo[]
  /** Modelo escolhido nas configurações; `null` usa o padrão do CLI. */
  modelo: string | null
  /** Se aceita uma chave de API guardada no cofre do editor (Claude e Codex sim, Antigravity não). */
  aceitaChave: boolean
  /** Comando de instalação pra mostrar quando o CLI não existe. */
  comandoInstalar: string
}

export type MazyosChave = 'empresa' | 'preferencias' | 'estrategia' | 'design'

export type MazyosArquivo = {
  chave: MazyosChave
  /** O nome da folha que a pessoa lê ("Identidade visual"), o de `NOME_DA_FOLHA`; nunca o do arquivo. */
  rotulo: string
  /** Relativo à raiz do workspace. */
  caminho: string
  existe: boolean
  /** Existe, tem conteúdo e é diferente do template. */
  preenchido: boolean
  mtimeMs: number
}

export type Workspace = {
  /** Pasta aberta no editor; `null` sem pasta aberta. */
  raiz: string | null
  /** Tem a pasta `_memoria/`. */
  instalado: boolean
  nome: string | null
  negocio: string | null
  foco: string | null
  tom: string | null
  arquivos: MazyosArquivo[]
  lidoEm: number
}

export type Grupo = 'dia-a-dia' | 'conteudo' | 'ads' | 'prospeccao' | 'producao'

export type Skill = {
  /** Nome da pasta da skill: "carrossel", "seo"... */
  nome: string
  /** Como aparece na interface: "Carrossel". */
  rotulo: string
  /** A descrição do frontmatter da SKILL.md, encurtada. */
  descricao: string
  grupo: Grupo
  /**
   * `tarefa` roda em uma passada no console do Mazy (carrossel, seo, e-mail).
   * `conversa` abre o agente num terminal com a skill carregada, porque ela entrevista o usuário (instalar, novo-projeto).
   */
  modo: 'tarefa' | 'conversa'
  /** Exemplo de pedido pra sugerir no campo de texto. */
  exemplo?: string
  /** O verbo da skill nos três tempos: "montar o carrossel", "montando…", "montou…". */
  verbo: Verbo
}

/** O estado é o tempo do verbo: fazer (nas ferramentas), fazendo (rodando), fez (entregue). */
export type Verbo = { fazer: string; fazendo: string; fez: string }

/** O verbo do serviço sem ferramenta (igual em hooks/verbos.ts: o teste de guarda compara). */
export const VERBO_LIVRE: Verbo = { fazer: 'fazer o serviço', fazendo: 'trabalhando no serviço', fez: 'entregou o serviço' }

/** Um evento da execução de um agente, já normalizado entre os três CLIs. */
export type EventoExecucao =
  | { tipo: 'inicio'; modelo?: string; sessao?: string }
  | { tipo: 'texto'; texto: string }
  | { tipo: 'ferramenta'; id: string; nome: string; resumo: string; estado: 'rodando' | 'ok' | 'erro' }
  /**
   * `origem`: 'ferramenta' quando o agente escreveu o arquivo por uma ferramenta de escrita;
   * 'pasta' quando o host viu o arquivo aparecer ou mudar na pasta durante a execução (o que um
   * comando gerou, como as imagens de um carrossel). Sem `origem` = 'ferramenta'.
   */
  | { tipo: 'arquivo'; caminho: string; acao: 'criado' | 'editado' | 'apagado'; origem?: 'ferramenta' | 'pasta' }
  | { tipo: 'aviso'; texto: string }
  | {
      tipo: 'fim'
      status: 'ok' | 'erro' | 'cancelado'
      resposta: string
      custoUsd?: number
      duracaoMs?: number
      sessao?: string
      erro?: string
    }

export type Execucao = {
  id: string
  /**
   * O número da OS, dado pelo host em ordem, por pasta (001 a 999, depois volta
   * pro 001). Execução antiga, de antes da OS, não tem: a interface deriva pela ordem.
   */
  numero?: number
  agente: AgenteId
  modelo?: string
  /** Skill que originou o pedido, se houver. */
  skill?: string
  /** O que o usuário pediu, do jeito que digitou. */
  pedido: string
  inicio: number
  fim?: number
  estado: 'rodando' | 'ok' | 'erro' | 'cancelado'
  eventos: EventoExecucao[]
  /** Texto final do agente, quando terminou. */
  resposta?: string
  /** Id de sessão/thread do CLI, pra retomar quando o CLI permite. */
  sessao?: string
  custoUsd?: number
  /**
   * Como a conta do agente estava ligada quando a execução começou. Com 'assinatura' o custo não é
   * cobrança (está no plano) e a interface não mostra valor; com 'chave' o valor é o que saiu da chave.
   */
  cobranca?: 'assinatura' | 'chave'
  /**
   * Só quando `estado` é 'cancelado': 'usuario' = a pessoa mandou parar; 'encerrado' = o editor
   * fechou ou a extensão desligou com a execução rodando.
   */
  parada?: 'usuario' | 'encerrado'
  /** Id da execução que esta continua (a mesma conversa do agente), quando nasceu de um 'continuar'. */
  continuaDe?: string
}

export type Config = {
  agente: AgenteId
  permissoes: 'edicoes' | 'tudo'
  abrirConsoleAoRodar: boolean
}

export type Ambiente = {
  /** Qual editor está hospedando a extensão. */
  editor: 'vscode' | 'antigravity' | 'cursor' | 'outro'
  /** Versão do pacote da extensão. */
  versao: string
  /** Versão do plugin MazyOS embutido (skills e templates). */
  versaoPlugin: string
  plataforma: 'mac' | 'linux' | 'windows'
}

/** Foto completa do que a interface precisa pra desenhar. */
export type Estado = {
  ambiente: Ambiente
  workspace: Workspace
  agentes: AgenteInfo[]
  skills: Skill[]
  /** As execuções mais recentes primeiro. Os eventos vêm junto. */
  execucoes: Execucao[]
  config: Config
}

/** Mensagens do host pra interface. */
export type ParaWebview =
  | { tipo: 'estado'; estado: Estado }
  | { tipo: 'execucao'; execucao: Execucao }
  | { tipo: 'evento'; id: string; evento: EventoExecucao }
  | { tipo: 'aviso'; texto: string; nivel?: 'info' | 'erro' | 'ok' }
  | { tipo: 'foco'; alvo: 'pedido' }
  /**
   * A pessoa já viu essa OS aberta no console (o console mostrou a OS depois de ela sair da bancada).
   * O painel tira a OS do "pronta, pode buscar": ninguém precisa buscar o que já está na frente.
   */
  | { tipo: 'visto'; id: string }

/** Mensagens da interface pro host. */
export type ParaExtensao =
  | { tipo: 'pronto' }
  | { tipo: 'recarregar' }
  | { tipo: 'instalar' }
  /**
   * `agente` e `modelo` valem só pra esta execução (mandar de novo com outro, passar pra outro
   * agente): não mudam quem faz por padrão. Sem eles, roda com o padrão da casa.
   */
  | { tipo: 'rodar'; skill?: string; pedido: string; agente?: AgenteId; modelo?: string | null }
  | { tipo: 'conversar'; skill: string }
  | { tipo: 'continuar'; id: string; pedido: string }
  | { tipo: 'cancelar'; id: string }
  | { tipo: 'abrirConsole'; id?: string }
  /**
   * `modo` 'ver' (o padrão do que foi entregue) abre do jeito de quem vai usar: página no
   * navegador, texto em Markdown na prévia, imagem na prévia. 'editar' abre no editor de texto.
   */
  | { tipo: 'abrirArquivo'; caminho: string; modo?: 'ver' | 'editar' }
  /** Mostra a pasta no gerenciador de arquivos do sistema. */
  | { tipo: 'abrirPasta'; caminho: string }
  | { tipo: 'abrirPastaDoNegocio' }
  | { tipo: 'escolherAgente'; agente: AgenteId }
  | { tipo: 'escolherModelo'; agente: AgenteId; modelo: string | null }
  | { tipo: 'entrar'; agente: AgenteId }
  | { tipo: 'sair'; agente: AgenteId }
  | { tipo: 'definirChave'; agente: AgenteId }
  | { tipo: 'removerChave'; agente: AgenteId }
  | { tipo: 'instalarAgente'; agente: AgenteId }
  | { tipo: 'copiar'; texto: string }
  | { tipo: 'salvarSaida'; id: string }
  | { tipo: 'configurar'; chave: keyof Config; valor: Config[keyof Config] }
  | { tipo: 'abrirExterno'; url: string }

/** O host injeta isto em `window.mazyos` antes de carregar o bundle da interface. */
export type DadosIniciais = {
  view: 'painel' | 'console'
  /** No console, a execução que deve aparecer aberta. */
  execucaoId?: string
  /**
   * A pasta do negócio como URI de webview (termina em `/`): a interface monta `<img>` dos
   * arquivos entregues com `raizUri + caminho`. Sem pasta aberta, não vem.
   */
  raizUri?: string
}

/** O número da OS com três dígitos: 7 vira "007". A mesma no painel, no console e na barra de status. */
export function textoDaOS(numero: number): string {
  return String(numero).padStart(3, '0')
}

/** O número que vem depois: de 1 a 999 e, depois de 999, volta pro 001. Sem anterior, 001. */
export function numeroSeguinte(anterior: number | undefined): number {
  if (anterior === undefined || !Number.isFinite(anterior) || anterior < 1 || anterior >= 999) return 1
  return Math.floor(anterior) + 1
}

/** Rótulo de cada agente, pra usar dos dois lados. */
export const MARCAS: Record<AgenteId, { nome: string; marca: string }> = {
  claude: { nome: 'Claude Code', marca: 'Claude' },
  codex: { nome: 'Codex', marca: 'GPT' },
  antigravity: { nome: 'Antigravity CLI', marca: 'Antigravity' },
}

export const GRUPOS: Record<Grupo, string> = {
  'dia-a-dia': 'Pra tocar o dia a dia',
  conteudo: 'Conteúdo e SEO',
  ads: 'Google Ads e Meta Ads',
  prospeccao: 'Prospecção de clientes',
  producao: 'Dados e ferramentas novas',
}
