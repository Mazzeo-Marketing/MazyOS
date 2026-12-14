// A tabela fixa das ferramentas do MazyOS: rótulo, descrição, grupo, modo, exemplo e o verbo de cada
// skill. Sem `vscode`, `node:*` nem DOM: o host (`nucleo/catalogo.ts`, que junta com o frontmatter das
// SKILL.md) e o mock da interface (`webview/mock.ts`) leem daqui, pra o que a captura mostra ser o
// que o editor mostra.
import type { Grupo, Skill, Verbo } from './protocolo'
import { VERBO_LIVRE } from './protocolo'

export type Meta = {
  rotulo: string
  /** Descrição curta pra interface, em segunda pessoa; substitui a do frontmatter. */
  descricao: string
  grupo: Grupo
  modo: Skill['modo']
  exemplo: string
}

/**
 * Metadados de cada skill, na ordem em que aparecem dentro do grupo.
 * Modo `conversa` = a skill entrevista o usuário em várias rodadas (abre no terminal).
 * As que só pedem uma confirmação pontual ficam em `tarefa`: o agente pergunta no fim e o
 * usuário responde pelo "continuar" do console.
 */
export const METADADOS: Readonly<Record<string, Meta>> = {
  // Pra tocar o dia a dia
  instalar: {
    rotulo: 'Abrir a oficina',
    descricao: 'Uma conversa de umas dez perguntas, e o Mazy desenha a planta da casa nesta pasta.',
    grupo: 'dia-a-dia',
    modo: 'conversa',
    exemplo: 'abre a oficina nesta pasta',
  },
  abrir: {
    rotulo: 'Abrir o dia',
    descricao: 'Resume a planta da casa e o foco do negócio pra começar o dia sem repetir nada.',
    grupo: 'dia-a-dia',
    modo: 'tarefa',
    exemplo: 'abre o dia com o resumo do negócio',
  },
  atualizar: {
    rotulo: 'Atualizar a planta',
    descricao: 'Vê o que mudou na pasta e atualiza a planta da casa com você.',
    grupo: 'dia-a-dia',
    modo: 'conversa',
    exemplo: 'confere a pasta e atualiza a planta',
  },
  salvar: {
    rotulo: 'Salvar no GitHub',
    descricao: 'Guarda o trabalho no GitHub. Na primeira vez, prepara o lugar com você.',
    grupo: 'dia-a-dia',
    modo: 'tarefa',
    exemplo: 'salva o trabalho de hoje no GitHub',
  },
  'mapear-rotinas': {
    rotulo: 'Mapear rotinas',
    descricao: 'Levanta o que você faz toda semana e diz o que dá pra deixar com o Mazy.',
    grupo: 'dia-a-dia',
    modo: 'conversa',
    exemplo: 'o que dá pra automatizar na minha semana?',
  },
  'novo-projeto': {
    rotulo: 'Novo projeto',
    descricao: 'Cria a pasta de um projeto ou cliente novo, com o contexto dele separado.',
    grupo: 'dia-a-dia',
    modo: 'conversa',
    exemplo: 'novo projeto pro cliente Clínica Aurora',
  },
  // Conteúdo e SEO
  carrossel: {
    rotulo: 'Carrossel',
    descricao: 'Carrossel pro Instagram na sua identidade, com os slides e a legenda.',
    grupo: 'conteudo',
    modo: 'tarefa',
    exemplo: 'um carrossel sobre os 3 erros que mais vejo em clientes novos',
  },
  'aprovar-post': {
    rotulo: 'Aprovar post',
    descricao: 'Revisa um post antes de publicar: tom, erros, gancho e chamada.',
    grupo: 'conteudo',
    modo: 'tarefa',
    exemplo: 'aprova o post sobre o horário de fim de ano',
  },
  'publicar-tema': {
    rotulo: 'Publicar tema',
    descricao: 'Transforma um tema em conteúdo pronto, em vários formatos.',
    grupo: 'conteudo',
    modo: 'tarefa',
    exemplo: 'transforma o tema "como escolher a ração certa pro seu cão" em artigo e carrossel',
  },
  seo: {
    rotulo: 'SEO e GEO',
    descricao: 'Acha palavras-chave e diz como aparecer no Google e nas IAs.',
    grupo: 'conteudo',
    modo: 'tarefa',
    exemplo: 'pesquisa as palavras-chave do meu nicho em Curitiba',
  },
  'email-profissional': {
    rotulo: 'E-mail profissional',
    descricao: 'Escreve um e-mail no seu tom, do assunto à assinatura.',
    grupo: 'conteudo',
    modo: 'tarefa',
    exemplo: 'um e-mail cobrando com educação a fatura atrasada da Loja Lima',
  },
  'responder-avaliacoes': {
    rotulo: 'Responder avaliações',
    descricao: 'Responde avaliações do Google e das redes com a sua voz.',
    grupo: 'conteudo',
    modo: 'tarefa',
    exemplo: 'responde esta avaliação: "atendimento ótimo, mas demorou"',
  },
  // Google Ads e Meta Ads
  'anuncio-google': {
    rotulo: 'Campanha no Google Ads',
    descricao: 'Campanha de pesquisa no Google Ads: palavras, anúncios e orçamento.',
    grupo: 'ads',
    modo: 'tarefa',
    exemplo: 'uma campanha de pesquisa pro serviço principal, R$ 30 por dia',
  },
  'relatorio-ads': {
    rotulo: 'Relatório de anúncios',
    descricao: 'Lê as campanhas e entrega um relatório pronto pro cliente.',
    grupo: 'ads',
    modo: 'tarefa',
    exemplo: 'o relatório da semana com as planilhas da pasta dados',
  },
  // Prospecção de clientes
  'prospecta-maps': {
    rotulo: 'Prospectar no Google Maps',
    descricao: 'Acha negócios no Google Maps, monta a prévia de um site e a abordagem.',
    grupo: 'prospeccao',
    modo: 'conversa',
    exemplo: 'pega 20 óticas sem site em Curitiba',
  },
  // Produção
  'analisar-dados': {
    rotulo: 'Analisar dados',
    descricao: 'Lê as planilhas da pasta dados e diz o que mudou e o que fazer.',
    grupo: 'producao',
    modo: 'tarefa',
    exemplo: 'analisa a planilha de vendas da pasta dados e me diz o que mudou',
  },
  'criacao-canonica-de-skills': {
    rotulo: 'Criar uma ferramenta',
    descricao: 'Cria uma ferramenta nova pra um serviço que você repete, no padrão do MazyOS.',
    grupo: 'producao',
    modo: 'conversa',
    exemplo: 'cria uma ferramenta pro orçamento que eu faço toda semana',
  },
}

/**
 * O verbo de cada skill nos três tempos (decisão 9: o estado é o tempo do verbo). "Fazendo" e
 * "fez" são os mesmos do mod do terminal (`hooks/`): o teste `verbos.spec.ts` falha se divergirem.
 */
export const VERBOS: Readonly<Record<string, Verbo>> = {
  instalar: { fazer: 'abrir a oficina', fazendo: 'abrindo a oficina', fez: 'abriu a oficina' },
  abrir: { fazer: 'abrir o dia', fazendo: 'abrindo o dia', fez: 'abriu o dia' },
  atualizar: { fazer: 'atualizar a planta', fazendo: 'atualizando a planta', fez: 'atualizou a planta' },
  salvar: { fazer: 'guardar no GitHub', fazendo: 'guardando no GitHub', fez: 'guardou no GitHub' },
  'mapear-rotinas': { fazer: 'mapear as rotinas', fazendo: 'mapeando as rotinas', fez: 'mapeou as rotinas' },
  'novo-projeto': { fazer: 'abrir o projeto', fazendo: 'abrindo o projeto', fez: 'abriu o projeto' },
  carrossel: { fazer: 'montar o carrossel', fazendo: 'montando o carrossel', fez: 'montou o carrossel' },
  'aprovar-post': { fazer: 'revisar o post', fazendo: 'revisando o post', fez: 'revisou o post' },
  'publicar-tema': { fazer: 'desdobrar o tema', fazendo: 'desdobrando o tema', fez: 'desdobrou o tema' },
  seo: { fazer: 'pesquisar as buscas', fazendo: 'pesquisando as buscas', fez: 'pesquisou as buscas' },
  'email-profissional': { fazer: 'escrever o e-mail', fazendo: 'escrevendo o e-mail', fez: 'escreveu o e-mail' },
  'responder-avaliacoes': {
    fazer: 'responder às avaliações',
    fazendo: 'respondendo às avaliações',
    fez: 'respondeu às avaliações',
  },
  'anuncio-google': { fazer: 'montar o anúncio', fazendo: 'montando o anúncio', fez: 'montou o anúncio' },
  'relatorio-ads': { fazer: 'fechar o relatório', fazendo: 'fechando o relatório', fez: 'fechou o relatório' },
  'prospecta-maps': { fazer: 'prospectar no Maps', fazendo: 'prospectando no Maps', fez: 'prospectou no Maps' },
  'analisar-dados': { fazer: 'analisar os dados', fazendo: 'analisando os dados', fez: 'analisou os dados' },
  'criacao-canonica-de-skills': { fazer: 'criar a ferramenta', fazendo: 'criando a ferramenta', fez: 'criou a ferramenta' },
}

/** O verbo de uma skill pelo nome; skill sem verbo (ou pedido livre) usa o do pedido livre. */
export function verboDaSkill(nome: string | undefined): Verbo {
  return (nome !== undefined ? VERBOS[nome] : undefined) ?? VERBO_LIVRE
}
