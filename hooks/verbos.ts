// A voz da oficina: cada skill tem o seu verbo, e o estado da OS é o tempo do
// verbo. "fazer" é o serviço que se traz, "fazendo" é enquanto o motor trabalha
// na bancada, "fez" é quando a OS sai pronta. A pane e o parado são iguais pra
// todas: "deu pane" e "parada".
//
// Módulo puro, sem import: a extensão (vscode/) tem uma cópia desta tabela no
// catálogo e um teste de lá importa este arquivo pra garantir que as duas são
// iguais. As chaves são os nomes das pastas de skills/.

export type Verbo = {
  /** O serviço, no infinitivo: "montar o carrossel". */
  fazer: string
  /** Na bancada: "montando o carrossel". */
  fazendo: string
  /** Quando sai pronto: "montou o carrossel". */
  fez: string
}

export const VERBOS: Readonly<Record<string, Verbo>> = {
  abrir: { fazer: 'abrir o dia', fazendo: 'abrindo o dia', fez: 'abriu o dia' },
  'analisar-dados': { fazer: 'analisar os dados', fazendo: 'analisando os dados', fez: 'analisou os dados' },
  'anuncio-google': { fazer: 'montar o anúncio', fazendo: 'montando o anúncio', fez: 'montou o anúncio' },
  'aprovar-post': { fazer: 'revisar o post', fazendo: 'revisando o post', fez: 'revisou o post' },
  atualizar: {
    fazer: 'atualizar a planta',
    fazendo: 'atualizando a planta',
    fez: 'atualizou a planta',
  },
  carrossel: { fazer: 'montar o carrossel', fazendo: 'montando o carrossel', fez: 'montou o carrossel' },
  'criacao-canonica-de-skills': { fazer: 'criar a ferramenta', fazendo: 'criando a ferramenta', fez: 'criou a ferramenta' },
  'email-profissional': { fazer: 'escrever o e-mail', fazendo: 'escrevendo o e-mail', fez: 'escreveu o e-mail' },
  instalar: { fazer: 'abrir a oficina', fazendo: 'abrindo a oficina', fez: 'abriu a oficina' },
  'mapear-rotinas': { fazer: 'mapear as rotinas', fazendo: 'mapeando as rotinas', fez: 'mapeou as rotinas' },
  'novo-projeto': { fazer: 'abrir o projeto', fazendo: 'abrindo o projeto', fez: 'abriu o projeto' },
  'prospecta-maps': { fazer: 'prospectar no Maps', fazendo: 'prospectando no Maps', fez: 'prospectou no Maps' },
  'publicar-tema': { fazer: 'desdobrar o tema', fazendo: 'desdobrando o tema', fez: 'desdobrou o tema' },
  'relatorio-ads': { fazer: 'fechar o relatório', fazendo: 'fechando o relatório', fez: 'fechou o relatório' },
  'responder-avaliacoes': {
    fazer: 'responder às avaliações',
    fazendo: 'respondendo às avaliações',
    fez: 'respondeu às avaliações',
  },
  salvar: { fazer: 'guardar no GitHub', fazendo: 'guardando no GitHub', fez: 'guardou no GitHub' },
  seo: { fazer: 'pesquisar as buscas', fazendo: 'pesquisando as buscas', fez: 'pesquisou as buscas' },
}

/**
 * O serviço sem ferramenta (a OS avulsa). O mesmo de `vscode/src/shared/protocolo.ts`:
 * o teste de guarda da extensão compara os dois.
 */
export const VERBO_LIVRE: Verbo = { fazer: 'fazer o serviço', fazendo: 'trabalhando no serviço', fez: 'entregou o serviço' }
