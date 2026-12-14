// Dados de mentira pra abrir a interface no navegador (webview/dev.html), sem o editor.
// Imita o host: responde às intenções, manda `estado`, `execucao`, `evento` e `aviso`.
// Cenários por `?cenario=normal|vazio|nao-instalado|verificando`.
import type {
  AgenteId,
  AgenteInfo,
  Estado,
  EventoExecucao,
  Execucao,
  ParaExtensao,
  ParaWebview,
  Skill,
} from '../src/shared/protocolo'
import { METADADOS, verboDaSkill } from '../src/shared/catalogo'
import { NOME_DA_FOLHA } from '../src/shared/contas'
import { numeroSeguinte } from '../src/shared/protocolo'
import type { Canal } from './ponte'

type Entregar = (mensagem: ParaWebview) => void

const MIN = 60_000
const HORA = 60 * MIN
const DIA = 24 * HORA

// As ferramentas saem da mesma tabela do editor (src/shared/catalogo.ts): rótulo, descrição, grupo,
// modo, exemplo e verbo. Só os serviços abertos no mock são da Ótica Central.
const SKILLS: Skill[] = Object.entries(METADADOS).map(([nome, meta]) => ({ nome, ...meta, verbo: verboDaSkill(nome) }))

function agentes(verificando: boolean): AgenteInfo[] {
  const v = { estado: 'verificando' } as const
  return [
    {
      id: 'claude',
      nome: 'Claude Code',
      marca: 'Claude',
      descricao: 'Usa a sua conta Claude (Pro, Max ou Team) ou uma chave da Anthropic.',
      instalado: true,
      versao: '2.1.318',
      binario: '/Users/ana/.local/bin/claude',
      auth: verificando ? v : { estado: 'conectado', metodo: 'assinatura', conta: 'ana@oticacentral.com.br', detalhe: 'Max' },
      modelos: [
        { id: 'opus', rotulo: 'Opus, o mais capaz' },
        { id: 'sonnet', rotulo: 'Sonnet, equilíbrio' },
        { id: 'haiku', rotulo: 'Haiku, o mais rápido' },
      ],
      modelo: 'opus',
      aceitaChave: true,
      comandoInstalar: 'npm install -g @anthropic-ai/claude-code',
    },
    {
      id: 'codex',
      nome: 'Codex',
      marca: 'GPT',
      descricao: 'Usa a sua conta do ChatGPT (Plus, Pro ou Business) ou uma chave da OpenAI.',
      instalado: true,
      versao: '0.166.0',
      binario: '/opt/homebrew/bin/codex',
      auth: verificando ? v : { estado: 'conectado', metodo: 'chave', detalhe: 'Chave da OpenAI' },
      modelos: [
        { id: 'gpt-6-luna', rotulo: 'GPT-6 Luna' },
        { id: 'gpt-5.6-terra', rotulo: 'GPT-5.6 Terra' },
        { id: 'gpt-5.6-luna', rotulo: 'GPT-5.6 Luna' },
      ],
      modelo: null,
      aceitaChave: true,
      comandoInstalar: 'npm install -g @openai/codex',
    },
    {
      id: 'antigravity',
      nome: 'Antigravity CLI',
      marca: 'Antigravity',
      descricao: 'Usa a sua conta Google, pela cota do Antigravity (Gemini, Claude e GPT-OSS).',
      instalado: true,
      versao: '1.5.0',
      binario: '/Users/ana/.local/bin/agy',
      auth: verificando ? v : { estado: 'desconectado' },
      modelos: [
        { id: 'gemini-4-argon-high', rotulo: 'Gemini 4 Argon (alto)' },
        { id: 'gemini-4-argon-medium', rotulo: 'Gemini 4 Argon (médio)' },
        { id: 'gemini-3.8-flash-medium', rotulo: 'Gemini 3.8 Flash' },
        { id: 'claude-sonnet-5-5-medium', rotulo: 'Claude Sonnet 5.5' },
        { id: 'gpt-oss-120b-medium', rotulo: 'GPT-OSS 120B' },
      ],
      modelo: 'gemini-4-argon-high',
      aceitaChave: false,
      comandoInstalar: 'curl -fsSL https://antigravity.google/cli/install.sh | sh',
    },
  ]
}

const RESPOSTA_AVALIACOES = `## Cinco respostas prontas

Escrevi no tom da casa: próximo, sem frase pronta, citando o que cada pessoa contou. Ficou tudo em \`saidas/avaliacoes-2026-11-05.md\` pra você colar no Google.

**Marta S.** (3 estrelas, reclamou da espera de sábado)
> Marta, você tem razão: sábado às 9h a fila do exame dobra a esquina e isso não é justo com quem chega cedo. A partir deste sábado dá pra marcar o horário pelo WhatsApp até sexta às 18h e já entrar, sem fila. Obrigada por avisar, e volta pra buscar os óculos novos com calma!

**Ricardo T.** (5 estrelas)
> Ricardo, que bom saber que os óculos aguentaram a viagem inteira pra Holambra. É o antirreflexo que segura o farol na estrada à noite. Até a próxima!

**Fernanda L.** (5 estrelas)
> Fernanda, a primeira armação da sua filha foi escolhida com tanto cuidado que a loja inteira lembrou dela quando você contou. Obrigada por voltar com a foto.

1. Respondi primeiro a da Marta, porque crítica sem resposta pesa mais.
2. Nenhuma resposta repete o agradecimento de abertura.
3. Deixei as duas mais curtas sem emoji, do jeito que tá na sua preferência.

| Avaliação | Nota | Tema | Prioridade |
| --- | :---: | --- | --- |
| Marta S. | 3 | Espera de sábado | Alta |
| Ricardo T. | 5 | Antirreflexo | Normal |
| Fernanda L. | 5 | Armação infantil | Normal |
| João P. | 5 | Ajuste da armação | Normal |
| Lúcia M. | 4 | Preço da lente multifocal | Média |

Quer que eu transforme a resposta da Marta num aviso pro Instagram sobre o horário marcado? Dá pra usar a ferramenta de carrossel ou um post único.`

const RESPOSTA_CARROSSEL = `## Carrossel pronto: seis slides

Montei no tom da Ótica Central e renderizei os seis PNGs em 1080×1350. O guia de identidade ainda tá em branco: desenhando essa folha da planta, o próximo sai com as cores da casa.

1. **Capa:** "Por que o antirreflexo cansa menos a vista?"
2. **O reflexo:** a luz que bate na lente e volta pro olho.
3. **Na tela:** oito horas de computador com metade do brilho.
4. **À noite:** o farol do carro sem o halo em volta.
5. **Como cuidar:** pano de microfibra, nunca a barra da camisa.
6. **Chamada:** marca o exame pelo WhatsApp e entra sábado sem fila.

A legenda tá em \`saidas/carrossel-antirreflexo/legenda.md\` e os slides em \`saidas/carrossel-antirreflexo/\`. Se quiser, troco a capa por uma foto da vitrine.`

// `?md=1`: vitrine de tudo que o Markdown da resposta entende (títulos, listas, tarefas, citações,
// código, tabela, links, caminhos). Troca a resposta da b2c9 e o que a a7f3 escreve.
const RESPOSTA_VITRINE = `# Semana da Ótica Central

Resumo de 4 a 10 de novembro: anúncios, avaliações e o que fazer até sábado. Li os exports que estão em \`dados/\` e a planta da casa antes de escrever, e conferi cada número com o extrato do cartão.

## O que mudou nos anúncios

A campanha de **exame de vista** pagou a semana: cada real gasto voltou como R$ 4,80 em venda. Já a de *óculos de sol* gastou mais do que vendeu, porque o anúncio aparecia pra quem buscava "óculos de sol barato", uma busca que a gente não atende. Adicionei o termo como palavra negativa e deixei a lista completa em saidas/negativas-2026-11.csv.

Curto: o Meta rendeu mais no sábado.

### Números da semana

| Campanha | Gasto | Cliques | Vendas | Custo por venda |
| --- | --- | --- | --- | --- |
| Exame de vista | R$ 210,00 | 412 | 31 | R$ 6,77 |
| Óculos de sol | R$ 180,50 | 655 | 9 | R$ 20,06 |
| Lente de contato (Meta) | R$ 96,20 | 1.204 | 14 | R$ 6,87 |
| **Total** | **R$ 486,70** | **2.271** | **54** | **R$ 9,01** |

#### O que eu faria agora

1. Subir o orçamento do exame de R$ 30 pra **R$ 40 por dia** até o fim de novembro, enquanto o custo por venda ficar abaixo de R$ 8.
2. Pausar o anúncio "Sol com 30% off" e deixar só o de lente polarizada.
3. Testar duas chamadas novas no Meta:
   - "Marca até sexta, faz o exame sábado sem fila"
   - "A primeira armação a gente escolhe junto"
4. Rever os números na segunda, com o export novo em \`dados/google-ads/\`.

## Avaliações novas

Duas chegaram desde segunda. A resposta da Marta vai primeiro, porque crítica sem resposta pesa mais:

> Marta, você tem razão: sábado às 9h a fila do exame dobra a esquina e isso não é justo com quem chega cedo. A partir deste sábado dá pra marcar o horário pelo WhatsApp até sexta às 18h e já entrar, sem fila.
>
> Obrigada por avisar, e volta pra buscar os óculos novos com calma!

E uma frase curta, que serve pra plaquinha da vitrine:

> Enxergar bem não pode esperar a fila.

##### Lista de sábado

- [x] Responder a avaliação da Marta
- [x] Atualizar o horário no Google Meu Negócio
- [ ] Postar o aviso do horário marcado
- [ ] Imprimir a plaquinha da porta

- Os PNGs do carrossel ficaram em \`saidas/carrossel-antirreflexo/\`.
- A legenda está em \`saidas/carrossel-antirreflexo/legenda.md\`, pronta pra colar.

![A capa do carrossel](saidas/carrossel-antirreflexo/slide-1.png)

###### Detalhes técnicos

O export do Google Ads veio com vírgula decimal e ponto e vírgula como separador; converti antes de somar. Se precisar refazer, o comando é \`python3 scripts/somar.py\`:

\`\`\`bash
python3 scripts/somar.py dados/google-ads/semana-45.csv --moeda BRL --separador ";" --saida saidas/relatorio-semana-45.md
\`\`\`

E o texto do aviso, sem formatação:

\`\`\`
Marca até sexta, faz o exame sábado sem fila.
Exame de vista, ajuste de armação e lente pronta em 3 dias.
\`\`\`

---

Os números completos estão no [painel do Google Ads](https://ads.google.com/aw/overview) e em https://business.facebook.com/adsmanager/manage/campaigns?act=123456789&nav_entry_point=lep. Deixei um rascunho ~~de e-mail~~ de mensagem pro laboratório em \`saidas/mensagem-laboratorio.md\`, e o relatório inteiro em saidas/relatorios/2026/novembro/semana-45/anuncios-google-e-meta-comparativo-completo.md. O preço com \\*desconto\\* não entrou na conta.`

// `?md=simples`: a resposta mais comum, só parágrafos (a marca não pode depender de tabela e citação)
const RESPOSTA_SIMPLES = `Pronto: atualizei o horário de sábado no Google Meu Negócio e deixei a mesma frase no rodapé do site, pra ninguém chegar às 7h achando que já abriu.

Aproveitei e conferi as fotos do perfil. Três eram de 2022, ainda com a fachada antiga, e uma mostrava a entrada sem a vitrine nova. Troquei pelas do mês passado, que estavam em \`identidade/fotos/\`, e escrevi uma descrição curta pra cada uma.

Uma coisa pra você decidir: o perfil ainda diz que vocês fazem entrega. Se isso parou de vez, eu tiro **hoje** e aviso no Instagram; se volta em dezembro, deixo e só ajusto o texto pra "entregas a partir de 1º de dezembro".`

// `?md=cinco`: cinco respostas prontas seguidas, cada uma numa citação
const RESPOSTA_CINCO = `## Cinco respostas prontas

Escrevi no tom da casa, citando o que cada pessoa contou.

**Marta S.** (3 estrelas)
> Marta, você tem razão: sábado às 9h a fila do exame dobra a esquina. A partir deste sábado dá pra marcar o horário pelo WhatsApp até sexta às 18h e já entrar, sem fila.

**Ricardo T.** (5 estrelas)
> Ricardo, que bom saber que os óculos aguentaram a viagem inteira pra Holambra. É o antirreflexo que segura o farol na estrada. Até a próxima!

**Fernanda L.** (5 estrelas)
> Fernanda, a primeira armação da sua filha foi escolhida com tanto cuidado que a loja inteira lembrou dela quando você contou.

**João P.** (5 estrelas)
> João, o ajuste da armação é por nossa conta sempre que precisar. Vou contar pro Seu Antônio que você notou o capricho.

**Lúcia M.** (4 estrelas)
> Lúcia, entendo: a lente multifocal subiu esse mês porque o laboratório subiu junto. A gente preferiu manter o laboratório a trocar a lente.`

// `?md=estresse`: a resposta que testa a coluna no limite (tabela de 9 colunas, linha de código
// comprida, link comprido, caminhos fora da pasta, imagem da web, link javascript:)
const RESPOSTA_ESTRESSE = `# Fechamento de outubro, campanha por campanha
Li os quatro exports em \`dados/\`, cruzei com o extrato do cartão e com a planta da casa. O que importa cabe em três linhas; o resto fica aqui embaixo, pra quando você quiser conferir.

## O que fazer esta semana

1. Subir o orçamento do **exame de vista** pra R$ 40 por dia.
2. Cortar o anúncio "Sol com 30% off", que gastou R$ 180,50 e trouxe 9 vendas.
   1. Antes, salvar o texto dele em \`saidas/arquivo/sol-30-off.md\`.
   2. Depois, conferir se o grupo de anúncios ficou vazio.
3. Testar duas chamadas no Meta:
   - "Marca até sexta, faz o exame sábado sem fila"
   - "A primeira armação a gente escolhe junto"

> Marca até sexta às 18h pelo WhatsApp e faz o exame no sábado, com hora certa, sem fila. Vale pra exame de vista, ajuste de armação e retirada de lente.

## Os números do mês

| Campanha | Rede | Gasto | Impressões | Cliques | CTR | Vendas | Custo por venda | Retorno |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Exame de vista | Google | R$ 840,00 | 38.120 | 1.648 | 4,3% | 124 | R$ 6,77 | 4,8× |
| Óculos de sol | Google | R$ 722,00 | 51.904 | 2.620 | 5,0% | 36 | R$ 20,06 | 1,1× |
| Lente de contato | Meta | R$ 384,80 | 96.410 | 4.816 | 5,0% | 56 | R$ 6,87 | 3,9× |
| **Total** | | **R$ 1.946,80** | **186.434** | **9.084** | **4,9%** | **216** | **R$ 9,01** | **3,4×** |

O comando que somou tudo, se precisar refazer:

\`\`\`bash
python3 scripts/somar.py dados/google-ads/outubro.csv dados/meta/outubro.csv --moeda BRL --separador ";" --saida saidas/relatorios/2026/outubro/fechamento-campanhas-google-e-meta.md
\`\`\`

---

O relatório inteiro está em saidas/relatorios/2026/outubro/fechamento-campanhas-google-e-meta-comparativo-completo.md e a planilha em \`saidas/fechamento-outubro.csv\`. Os números do Google batem com https://ads.google.com/aw/reporting/reporteditor/view?ocid=123456789&reportId=987654321&__u=4455667788&__c=1122334455 e a pasta com tudo é \`saidas/relatorios/\`.

![O gráfico de vendas por dia](saidas/carrossel-antirreflexo/slide-2.png)

Não abri dois caminhos que o export citava, porque ficam fora da pasta do negócio: \`../financeiro/extrato.csv\` e \`/Users/ana/Downloads/cartao.pdf\`. A foto que o laboratório mandou está na web: ![Foto da vitrine nova](https://exemplo.com.br/fotos/vitrine-nova.jpg). Um link estranho do export ficou como texto: [abrir o painel](javascript:abrirPainel).`

function execucoesIniciais(agora: number): Execucao[] {
  const inicioRodando = agora - 18_000
  return [
    {
      id: 'a7f3',
      numero: 48,
      agente: 'claude',
      modelo: 'opus',
      skill: 'carrossel',
      pedido: 'Um carrossel de 6 slides sobre por que o antirreflexo cansa menos a vista, pra postar sábado de manhã',
      inicio: inicioRodando,
      estado: 'rodando',
      cobranca: 'assinatura',
      eventos: [
        { tipo: 'inicio', modelo: 'claude-opus-5-5', sessao: 'sess-a7f3' },
        { tipo: 'texto', texto: 'Vou ler a planta da casa e o tom antes de montar os slides.' },
        { tipo: 'ferramenta', id: 't1', nome: 'Read', resumo: 'Leu _memoria/empresa.md', estado: 'ok' },
        { tipo: 'ferramenta', id: 't2', nome: 'Read', resumo: 'Leu _memoria/preferencias.md', estado: 'ok' },
        { tipo: 'ferramenta', id: 't3', nome: 'Read', resumo: 'Leu skills/carrossel/template.html', estado: 'ok' },
      ],
    },
    {
      id: 'b2c9',
      numero: 47,
      agente: 'claude',
      modelo: 'sonnet',
      skill: 'responder-avaliacoes',
      pedido: 'Responde as 5 avaliações novas do Google. A da Marta reclamou da fila de sábado, quero explicar a retirada sem fila.',
      inicio: agora - 3 * HORA,
      fim: agora - 3 * HORA + 74_000,
      estado: 'ok',
      sessao: 'sess-b2c9',
      custoUsd: 0.38,
      cobranca: 'assinatura',
      resposta: RESPOSTA_AVALIACOES,
      eventos: [
        { tipo: 'inicio', modelo: 'claude-sonnet-5-5', sessao: 'sess-b2c9' },
        { tipo: 'ferramenta', id: 'u1', nome: 'Read', resumo: 'Leu _memoria/preferencias.md', estado: 'ok' },
        { tipo: 'ferramenta', id: 'u2', nome: 'Read', resumo: 'Leu dados/avaliacoes-google.csv', estado: 'ok' },
        { tipo: 'texto', texto: 'Cinco avaliações novas desde segunda. Uma de 3 estrelas, sobre a fila de sábado: começo por ela.' },
        { tipo: 'ferramenta', id: 'u3', nome: 'Write', resumo: 'Escreveu saidas/avaliacoes-2026-11-05.md', estado: 'ok' },
        { tipo: 'arquivo', caminho: 'saidas/avaliacoes-2026-11-05.md', acao: 'criado' },
        { tipo: 'aviso', texto: 'O CSV tinha duas linhas repetidas; considerei só uma de cada.' },
        { tipo: 'texto', texto: RESPOSTA_AVALIACOES },
        { tipo: 'fim', status: 'ok', resposta: RESPOSTA_AVALIACOES, custoUsd: 0.38, duracaoMs: 74_000, sessao: 'sess-b2c9' },
      ],
    },
    {
      id: 'c1d0',
      numero: 46,
      agente: 'codex',
      skill: 'relatorio-ads',
      pedido: 'Relatório da semana com os CSVs do Google Ads e do Meta que tão em dados/',
      inicio: agora - 26 * HORA,
      fim: agora - 26 * HORA + 6_000,
      estado: 'erro',
      cobranca: 'chave',
      eventos: [
        { tipo: 'inicio', modelo: 'gpt-5.5-codex', sessao: 'th-c1d0' },
        {
          tipo: 'fim',
          status: 'erro',
          resposta: '',
          duracaoMs: 6_000,
          erro: "The 'gpt-5.5-codex' model is not supported when using Codex with a ChatGPT account.",
        },
      ],
    },
    {
      id: 'e9a1',
      numero: 45,
      agente: 'claude',
      modelo: 'haiku',
      pedido: 'Escreve um post curto sobre os 30 anos da loja, sem promoção, só contando a história da primeira vitrine',
      inicio: agora - 2 * DIA - 3 * HORA,
      fim: agora - 2 * DIA - 3 * HORA + 21_000,
      estado: 'cancelado',
      cobranca: 'assinatura',
      parada: 'usuario',
      eventos: [
        { tipo: 'inicio', modelo: 'claude-haiku-5' },
        { tipo: 'texto', texto: 'Começo pela história da primeira vitrine, que o Seu Antônio montou em 1996…' },
        { tipo: 'fim', status: 'cancelado', resposta: '', duracaoMs: 21_000 },
      ],
    },
  ]
}

function estadoBase(cenario: string, agora: number): Estado {
  const semPasta = cenario === 'vazio'
  const naoInstalado = cenario === 'nao-instalado'
  const instalado = !semPasta && !naoInstalado
  return {
    ambiente: { editor: 'vscode', versao: '0.1.0', versaoPlugin: '1.4.0', plataforma: /Mac/i.test(navigator.platform) ? 'mac' : 'windows' },
    workspace: {
      raiz: semPasta ? null : '/Users/ana/Negócios/Ótica Central',
      instalado,
      nome: instalado ? 'Ótica Central' : null,
      negocio: instalado ? 'Ótica de bairro no Cambuí, em Campinas. Exame de vista, óculos de grau e lente de contato.' : null,
      foco: instalado ? 'Encher a agenda de exame de sábado pelo WhatsApp' : null,
      tom: instalado ? 'Próximo e bem-humorado, sem gíria demais' : null,
      arquivos: instalado
        ? [
            { chave: 'empresa', rotulo: NOME_DA_FOLHA.empresa, caminho: '_memoria/empresa.md', existe: true, preenchido: true, mtimeMs: agora - 2 * DIA },
            { chave: 'preferencias', rotulo: NOME_DA_FOLHA.preferencias, caminho: '_memoria/preferencias.md', existe: true, preenchido: true, mtimeMs: agora - 5 * DIA },
            { chave: 'estrategia', rotulo: NOME_DA_FOLHA.estrategia, caminho: '_memoria/estrategia.md', existe: true, preenchido: true, mtimeMs: agora - 40 * MIN },
            { chave: 'design', rotulo: NOME_DA_FOLHA.design, caminho: 'identidade/design-guide.md', existe: true, preenchido: false, mtimeMs: agora - 9 * DIA },
          ]
        : [],
      lidoEm: agora - 3 * MIN,
    },
    agentes: agentes(cenario === 'verificando'),
    skills: SKILLS,
    execucoes: instalado ? execucoesIniciais(agora) : [],
    config: { agente: 'claude', permissoes: 'edicoes', abrirConsoleAoRodar: true },
  }
}

type Passo = { espera: number; evento: EventoExecucao }

/** Fatia o texto em pedaços de umas poucas palavras, sem perder nada. */
function fatiar(texto: string, tamanho: number): string[] {
  const pedacos: string[] = []
  let atual = ''
  for (const palavra of texto.split(/(?<=\s)/)) {
    if (atual && atual.length + palavra.length > tamanho) {
      pedacos.push(atual)
      atual = ''
    }
    atual += palavra
  }
  if (atual) pedacos.push(atual)
  return pedacos
}

function roteiroDoCarrossel(): Passo[] {
  const passos: Passo[] = [
    { espera: 1400, evento: { tipo: 'texto', texto: 'Tenho o tom da casa. Agora os seis slides.' } },
    { espera: 900, evento: { tipo: 'ferramenta', id: 't4', nome: 'Write', resumo: 'Escrevendo saidas/carrossel-antirreflexo/slides.html', estado: 'rodando' } },
    { espera: 1600, evento: { tipo: 'ferramenta', id: 't4', nome: 'Write', resumo: 'Escreveu saidas/carrossel-antirreflexo/slides.html', estado: 'ok' } },
    { espera: 200, evento: { tipo: 'arquivo', caminho: 'saidas/carrossel-antirreflexo/slides.html', acao: 'criado' } },
    { espera: 700, evento: { tipo: 'ferramenta', id: 't5', nome: 'Bash', resumo: 'Gerando as imagens dos 6 slides', estado: 'rodando' } },
    { espera: 2600, evento: { tipo: 'ferramenta', id: 't5', nome: 'Bash', resumo: 'Gerou as imagens dos 6 slides', estado: 'ok' } },
    // os seis PNG saem de um comando (node render.js), não de uma ferramenta de escrita: quem conta é
    // o host, que viu os arquivos aparecerem na pasta (origem 'pasta')
    ...[1, 2, 3, 4, 5, 6].map((n): Passo => ({ espera: n === 1 ? 200 : 120, evento: { tipo: 'arquivo', caminho: `saidas/carrossel-antirreflexo/slide-${n}.png`, acao: 'criado', origem: 'pasta' } })),
    { espera: 500, evento: { tipo: 'ferramenta', id: 't6', nome: 'Write', resumo: 'Escreveu saidas/carrossel-antirreflexo/legenda.md', estado: 'ok' } },
    { espera: 150, evento: { tipo: 'arquivo', caminho: 'saidas/carrossel-antirreflexo/legenda.md', acao: 'criado' } },
  ]
  // A resposta chega aos pedaços, como num streaming.
  // `?md=1`: a a7f3 escreve a vitrine do Markdown (pra ver o cursor em cada tipo de bloco)
  const pedacos = fatiar(new URLSearchParams(location.search).get('md') === '1' ? RESPOSTA_VITRINE : RESPOSTA_CARROSSEL, 28)
  pedacos.forEach((p, i) => passos.push({ espera: i === 0 ? 900 : 70, evento: { tipo: 'texto', texto: p } }))
  passos.push({ espera: 400, evento: { tipo: 'fim', status: 'ok', resposta: RESPOSTA_CARROSSEL, custoUsd: 0.61, sessao: 'sess-a7f3' } })
  return passos
}

function roteiroGenerico(pedido: string, skill: Skill | undefined, conectado: boolean, marca: string): Passo[] {
  if (!conectado) {
    return [
      {
        espera: 1200,
        evento: {
          tipo: 'fim',
          status: 'erro',
          resposta: '',
          erro: `authentication required: você não entrou no ${marca}.`,
        },
      },
    ]
  }
  const arquivo = `saidas/${skill?.nome ?? 'pedido'}-${new Date().toISOString().slice(0, 10)}.md`
  const resposta = `## Feito\n\nServiço: *${pedido || skill?.exemplo || skill?.rotulo || 'sem texto'}*.\n\nDeixei o resultado em \`${arquivo}\`. Isto é uma pré-visualização: no editor quem responde é o agente de verdade.\n\n- Li a planta da Ótica Central\n- Segui o tom: **próximo e bem-humorado**\n- Nada foi publicado`
  const passos: Passo[] = [
    { espera: 500, evento: { tipo: 'inicio', modelo: 'padrão' } },
    { espera: 700, evento: { tipo: 'ferramenta', id: 'g1', nome: 'Read', resumo: 'Leu _memoria/empresa.md', estado: 'ok' } },
    { espera: 600, evento: { tipo: 'ferramenta', id: 'g2', nome: 'Write', resumo: `Escrevendo ${arquivo}`, estado: 'rodando' } },
    { espera: 1400, evento: { tipo: 'ferramenta', id: 'g2', nome: 'Write', resumo: `Escreveu ${arquivo}`, estado: 'ok' } },
    { espera: 100, evento: { tipo: 'arquivo', caminho: arquivo, acao: 'criado' } },
  ]
  const pedacos = fatiar(resposta, 24)
  pedacos.forEach((p) => passos.push({ espera: 60, evento: { tipo: 'texto', texto: p } }))
  passos.push({ espera: 300, evento: { tipo: 'fim', status: 'ok', resposta, custoUsd: 0.07 } })
  return passos
}

/**
 * Ajustes de teste por query string, pra conferir estados que o cenário normal não mostra:
 * `?nome=<texto>` troca o nome do negócio, `?foco=0` tira o foco, `?tom=0` tira o tom,
 * `?parado=1` deixa todas as execuções terminadas (nada rodando), `?recentes=0` tira todas,
 * `?memoria=cheia|branco` muda o estado dos arquivos de memória.
 */
function ajustarParaTeste(e: Estado): Estado {
  const p = new URLSearchParams(location.search)
  const ws = { ...e.workspace }
  const nome = p.get('nome')
  if (nome !== null && ws.instalado) ws.nome = nome
  if (p.get('foco') === '0') ws.foco = null
  if (p.get('tom') === '0') ws.tom = null
  let execucoes = p.get('parado') === '1' ? e.execucoes.filter((x) => x.estado !== 'rodando') : e.execucoes
  // `?recentes=0` esvazia a lista de execuções (o vazio de Recentes).
  if (p.get('recentes') === '0') execucoes = []
  // `?ultima=voltou|parou`: nada rodando e o último pedido voltou (ou parou) há 2 min.
  const ultima = p.get('ultima')
  if (ultima === 'voltou' || ultima === 'parou') {
    const id = ultima === 'voltou' ? 'c1d0' : 'e9a1'
    const alvo = execucoes.find((x) => x.id === id)
    if (alvo) {
      const fim = Date.now() - 2 * 60_000
      // uma OS nova (049): a 048 é o carrossel das outras capturas
      const movido = { ...alvo, numero: 49, inicio: fim - (alvo.fim! - alvo.inicio), fim }
      execucoes = [movido, ...execucoes.filter((x) => x.id !== id && x.estado !== 'rodando')]
    }
  }
  // `?dois=1`: um segundo pedido rodando (049, responder avaliações), mais novo que o 048.
  if (p.get('dois') === '1') {
    const segundo: Execucao = {
      id: 'f2b8', numero: 49, agente: 'claude', modelo: 'sonnet', skill: 'responder-avaliacoes',
      pedido: 'Responde as avaliações novas do Google', inicio: Date.now() - 6_000, estado: 'rodando',
      eventos: [
        { tipo: 'inicio', modelo: 'claude-sonnet-5-5', sessao: 'sess-f2b8' },
        { tipo: 'ferramenta', id: 'v1', nome: 'Read', resumo: 'Leu dados/avaliacoes-google.csv', estado: 'ok' },
      ],
    }
    execucoes = [segundo, ...execucoes]
  }
  // `?md=1`: a b2c9 responde com a vitrine do Markdown
  // (`?md=simples`: três parágrafos sem nada além de texto; `?md=cinco`: cinco citações seguidas)
  const vitrines: Record<string, string> = { '1': RESPOSTA_VITRINE, simples: RESPOSTA_SIMPLES, cinco: RESPOSTA_CINCO, estresse: RESPOSTA_ESTRESSE }
  const vitrine = vitrines[p.get('md') ?? '']
  if (vitrine) {
    const trocar = (ev: EventoExecucao): EventoExecucao =>
      ev.tipo === 'fim' ? { ...ev, resposta: vitrine } : ev.tipo === 'texto' && ev.texto === RESPOSTA_AVALIACOES ? { ...ev, texto: vitrine } : ev
    execucoes = execucoes.map((x) => (x.id === 'b2c9' ? { ...x, resposta: vitrine, eventos: x.eventos.map(trocar) } : x))
  }
  // `?longo=1`: a a7f3 chega com uma porção de passos já feitos (execução longa no console).
  if (p.get('longo') === '1') {
    const extras: EventoExecucao[] = []
    for (let i = 1; i <= 12; i++) {
      extras.push({ tipo: 'ferramenta', id: `l${i}`, nome: i % 3 === 0 ? 'Grep' : 'Read', resumo: i % 3 === 0 ? `Procurou "antirreflexo" em _memoria/ (${i} resultados)` : `Leu identidade/referencias/post-${i}.md`, estado: 'ok' })
      if (i === 6) extras.push({ tipo: 'texto', texto: 'Já sei o que funcionou nos posts antigos. Agora os slides.' })
    }
    execucoes = execucoes.map((x) => (x.id === 'a7f3' ? { ...x, eventos: [...x.eventos, ...extras] } : x))
  }
  // `?pecas=0`: a b2c9 sai sem arquivo (a peça é a resposta); `?pecas=14`: sai com 14 (a prateleira cheia).
  const pecas = p.get('pecas')
  if (pecas !== null) {
    const n = Math.max(0, Math.min(40, Number(pecas) || 0))
    const nomes = ['proposta-comercial-otica-central-v2-final.md', 'tabela-de-lentes-de-sabado.pdf', 'slide-1.png', 'slide-2.png', 'slide-3.png', 'legenda-instagram.md', 'planilha-de-exames.xlsx', 'pagina-de-agendamento.html']
    const extras: EventoExecucao[] = Array.from({ length: n }, (_, i) => ({ tipo: 'arquivo', caminho: `saidas/sabado/${i < nomes.length ? nomes[i] : `foto-da-vitrine-${i}.jpg`}`, acao: 'criado' }))
    execucoes = execucoes.map((x) => (x.id === 'b2c9' ? { ...x, eventos: [...x.eventos.filter((ev) => ev.tipo !== 'arquivo'), ...extras] } : x))
  }
  // `?memoria=cheia` preenche os quatro arquivos; `?memoria=branco` mistura em branco e não existe.
  const memoria = p.get('memoria')
  if (memoria === 'cheia') ws.arquivos = ws.arquivos.map((a) => ({ ...a, existe: true, preenchido: true }))
  if (memoria === 'branco') {
    ws.arquivos = ws.arquivos.map((a, i) =>
      i === 0 ? a : i === 2 ? { ...a, existe: false, preenchido: false } : { ...a, preenchido: false },
    )
  }
  return { ...e, workspace: ws, execucoes }
}

/**
 * Ajustes de teste dos agentes: `?agente=codex` escolhe o agente; `?auth=codex:ausente,claude:chave`
 * força a conta de cada um (conectado | chave | desconectado | ausente | verificando).
 */
function ajustarAgentes(e: Estado): Estado {
  const p = new URLSearchParams(location.search)
  const escolhido = p.get('agente') as AgenteId | null
  const auth = new Map((p.get('auth') ?? '').split(',').filter(Boolean).map((par) => par.split(':') as [string, string]))
  const agentes = e.agentes.map((a): AgenteInfo => {
    const forcado = auth.get(a.id)
    if (forcado === 'ausente') return { ...a, instalado: false, versao: undefined, binario: undefined, auth: { estado: 'ausente' } }
    if (forcado === 'chave')
      return { ...a, auth: { estado: 'conectado', metodo: 'chave', detalhe: a.id === 'claude' ? 'Chave da Anthropic' : 'Chave da OpenAI' } }
    if (forcado === 'conectado') {
      const detalhe = a.id === 'antigravity' ? 'Google' : a.id === 'codex' ? 'ChatGPT Plus' : 'Max'
      return { ...a, auth: { estado: 'conectado', metodo: 'assinatura', conta: 'ana@oticacentral.com.br', detalhe } }
    }
    if (forcado === 'desconectado' || forcado === 'verificando') return { ...a, auth: { estado: forcado } }
    return a
  })
  return { ...e, agentes, config: escolhido ? { ...e.config, agente: escolhido } : e.config }
}

export function criarMock(entregar: Entregar): Canal {
  const params = new URLSearchParams(location.search)
  let cenario = params.get('cenario') ?? 'normal'
  // `?so=1` deixa uma execução só, pra conferir o console sem a lista lateral.
  const montarEstado = (c: string): Estado => {
    const base = estadoBase(c, Date.now())
    return ajustarAgentes(ajustarParaTeste(params.get('so') === '1' ? { ...base, execucoes: base.execucoes.slice(0, 1) } : base))
  }
  let estado = montarEstado(cenario)
  const timers = new Map<string, number>()
  let roteiroInicialFeito = false
  let contador = 1

  const mandarEstado = () => entregar({ tipo: 'estado', estado: structuredClone(estado) })
  const aviso = (texto: string, nivel: 'info' | 'erro' | 'ok' = 'info') => entregar({ tipo: 'aviso', texto, nivel })

  const mudarAgente = (id: AgenteId, mudar: (a: AgenteInfo) => AgenteInfo) => {
    estado = { ...estado, agentes: estado.agentes.map((a) => (a.id === id ? mudar(a) : a)) }
    mandarEstado()
  }
  const marca = (id: AgenteId) => estado.agentes.find((a) => a.id === id)?.marca ?? id

  const atualizarExecucao = (id: string, evento: EventoExecucao) => {
    estado = {
      ...estado,
      execucoes: estado.execucoes.map((e) => {
        if (e.id !== id) return e
        const ultimo = e.eventos[e.eventos.length - 1]
        // texto seguido de texto vira um evento só, como o host guarda
        const eventos: EventoExecucao[] =
          evento.tipo === 'texto' && ultimo?.tipo === 'texto'
            ? [...e.eventos.slice(0, -1), { tipo: 'texto', texto: ultimo.texto + evento.texto }]
            : [...e.eventos, evento]
        const nova: Execucao = { ...e, eventos }
        if (evento.tipo === 'fim') {
          nova.estado = evento.status
          nova.resposta = evento.resposta
          // o mesmo relógio do roteiro: o fim é o início mais o que durou
          nova.fim = e.inicio + (evento.duracaoMs ?? Date.now() - e.inicio)
          if (evento.custoUsd !== undefined) nova.custoUsd = evento.custoUsd
        }
        return nova
      }),
    }
  }

  // `?ritmo=0.25`: o roteiro anda 4 vezes mais rápido (pra capturar a chamada sem esperar 11 s)
  const ritmo = Math.max(0.01, Number(params.get('ritmo') ?? '1') || 1)
  const tocar = (id: string, passos: Passo[]) => {
    let i = 0
    const proximo = () => {
      const passo = passos[i++]
      if (!passo) {
        timers.delete(id)
        return
      }
      timers.set(
        id,
        window.setTimeout(() => {
          // o fim diz quanto durou, como o host: o visor, o plaqueta e o carimbo contam do mesmo relógio
          const atual = estado.execucoes.find((e) => e.id === id)
          const evento: EventoExecucao = passo.evento.tipo === 'fim' && passo.evento.duracaoMs === undefined && atual ? { ...passo.evento, duracaoMs: Date.now() - atual.inicio } : passo.evento
          atualizarExecucao(id, evento)
          entregar({ tipo: 'evento', id, evento })
          if (evento.tipo === 'fim') {
            timers.delete(id)
            return
          }
          proximo()
        }, passo.espera * ritmo),
      )
    }
    proximo()
  }

  // a OS anda como o contador do host: a seguinte da última dada (de 999 volta pro 001)
  let ultimaNumero = estado.execucoes[0]?.numero
  /** `agente` e `modelo` valem só pra esta execução (mandar de novo com outro): o padrão não muda. */
  const novaExecucao = (pedido: string, skillNome?: string, extra: { agente?: AgenteId; modelo?: string | null; continuaDe?: string } = {}) => {
    const agente = extra.agente ?? estado.config.agente
    const info = estado.agentes.find((a) => a.id === agente)
    const skill = estado.skills.find((s) => s.nome === skillNome)
    ultimaNumero = numeroSeguinte(ultimaNumero)
    const modelo = extra.modelo !== undefined ? extra.modelo : info?.modelo
    const execucao: Execucao = {
      id: `m${contador++}`,
      numero: ultimaNumero,
      agente,
      modelo: modelo ?? undefined,
      skill: skillNome,
      // o que a pessoa escreveu, do jeito que veio (o host não troca o vazio pelo exemplo)
      pedido,
      inicio: Date.now(),
      estado: 'rodando',
      eventos: [],
      ...(info?.auth.estado === 'conectado' && info.auth.metodo ? { cobranca: info.auth.metodo } : {}),
      ...(extra.continuaDe ? { continuaDe: extra.continuaDe } : {}),
    }
    estado = { ...estado, execucoes: [execucao, ...estado.execucoes].slice(0, 20) }
    entregar({ tipo: 'execucao', execucao: structuredClone(execucao) })
    tocar(execucao.id, roteiroGenerico(pedido, skill, info?.auth.estado === 'conectado', info?.marca ?? agente))
  }

  const tratar = (m: ParaExtensao) => {
    switch (m.tipo) {
      case 'pronto': {
        // `?carregando=1`: o estado nunca chega (a porta do carregando)
        if (params.get('carregando') === '1') return
        const espera = cenario === 'verificando' ? 1100 : 250
        window.setTimeout(() => {
          estado = montarEstado(cenario)
          mandarEstado()
          if (cenario === 'verificando') {
            window.setTimeout(() => {
              estado = { ...estado, agentes: agentes(false) }
              mandarEstado()
            }, 2600)
          }
          // `?avisos=1` mostra um aviso de cada nível, pra conferir o desenho dos três.
          if (params.get('avisos') === '1') {
            aviso('Abrir a oficina: a conversa abriu aqui embaixo, no editor, com o motor Claude. Responde as perguntas por lá.')
            aviso('Planta relida.', 'ok')
            aviso('O GPT não reconheceu a sua conta. Entra de novo e tenta outra vez.', 'erro')
          }
          // `?congelar=1`: a a7f3 fica rodando parada onde está (o roteiro não toca).
          if (!roteiroInicialFeito && params.get('congelar') !== '1' && estado.execucoes.some((e) => e.id === 'a7f3')) {
            roteiroInicialFeito = true
            tocar('a7f3', roteiroDoCarrossel())
          }
        }, espera)
        return
      }
      case 'recarregar':
        estado = { ...estado, workspace: { ...estado.workspace, lidoEm: Date.now() } }
        mandarEstado()
        aviso('Planta relida.', 'ok')
        return
      case 'instalar':
        aviso('Abrir a oficina: a conversa abriu aqui embaixo, no editor, com o motor Claude. Responde as perguntas por lá.')
        window.setTimeout(() => {
          cenario = 'normal'
          estado = { ...estadoBase('normal', Date.now()), execucoes: [], agentes: estado.agentes, config: estado.config }
          mandarEstado()
          aviso('A oficina tá aberta nesta pasta.', 'ok')
        }, 3000)
        return
      case 'rodar': {
        // ferramenta de conversa abre o terminal, com o que a pessoa escreveu (como o host)
        const skill = estado.skills.find((s) => s.nome === m.skill)
        if (skill?.modo === 'conversa') {
          aviso(`${skill.rotulo}: a conversa abriu aqui embaixo, no editor, com o motor ${marca(m.agente ?? estado.config.agente)}${m.pedido ? ', com o que você escreveu' : ''}. Responde as perguntas por lá.`)
          return
        }
        if (m.pedido.trim() === '' && !m.skill) {
          aviso('O serviço tá em branco: escreve o que você precisa.')
          return
        }
        novaExecucao(m.pedido, m.skill, { agente: m.agente, modelo: m.modelo })
        return
      }
      case 'continuar': {
        const anterior = estado.execucoes.find((e) => e.id === m.id)
        novaExecucao(m.pedido, anterior?.skill, { agente: anterior?.agente, modelo: anterior?.modelo ?? null, continuaDe: m.id })
        return
      }
      case 'conversar': {
        const skill = estado.skills.find((s) => s.nome === m.skill)
        aviso(`${skill?.rotulo ?? m.skill}: a conversa abriu aqui embaixo, no editor, com o motor ${marca(estado.config.agente)}. Responde as perguntas por lá.`)
        return
      }
      case 'cancelar': {
        const t = timers.get(m.id)
        if (t !== undefined) window.clearTimeout(t)
        timers.delete(m.id)
        const fim: EventoExecucao = { tipo: 'fim', status: 'cancelado', resposta: '' }
        atualizarExecucao(m.id, fim)
        // quem parou foi a pessoa (o host grava `parada` e manda a execução de novo)
        estado = { ...estado, execucoes: estado.execucoes.map((e) => (e.id === m.id ? { ...e, parada: 'usuario' } : e)) }
        entregar({ tipo: 'evento', id: m.id, evento: fim })
        const parada = estado.execucoes.find((e) => e.id === m.id)
        if (parada) entregar({ tipo: 'execucao', execucao: structuredClone(parada) })
        return
      }
      case 'abrirConsole': {
        // de dentro do console, é só a ficha escolhida: o host anota e não faz nada (ui/console.ts)
        if (window.mazyos?.view === 'console' && m.id) return
        const url = new URL(location.href)
        url.searchParams.set('view', 'console')
        if (m.id) url.searchParams.set('exec', m.id)
        aviso(`No editor, o console abre ao lado. Aqui: ${url.search}`)
        return
      }
      case 'abrirArquivo':
        aviso(m.modo === 'editar' ? `Abrindo ${m.caminho} no editor` : `Abrindo ${m.caminho} pra ver (página no navegador, texto na prévia, imagem na prévia)`)
        return
      case 'abrirPasta':
        aviso(`Mostrando a pasta ${m.caminho} no gerenciador de arquivos`)
        return
      case 'escolherAgente':
        estado = { ...estado, config: { ...estado.config, agente: m.agente } }
        mandarEstado()
        return
      case 'escolherModelo':
        mudarAgente(m.agente, (a) => ({ ...a, modelo: m.modelo }))
        return
      case 'entrar': {
        const ag = m.agente
        aviso(ag === 'antigravity' ? 'O login da conta Google abre no navegador. Entrou? Fecha a janela do Antigravity aqui embaixo, no editor, que o MazyOS confere o motor.' : `Abri o login do ${marca(ag)} no navegador.`)
        mudarAgente(ag, (a) => ({ ...a, auth: { estado: 'verificando' } }))
        window.setTimeout(() => {
          const detalhe = ag === 'antigravity' ? 'Google' : ag === 'codex' ? 'ChatGPT Plus' : 'Pro'
          mudarAgente(ag, (a) => ({ ...a, auth: { estado: 'conectado', metodo: 'assinatura', conta: 'ana@oticacentral.com.br', detalhe } }))
          aviso(`Motor ${marca(ag)} ligado.`, 'ok')
        }, 2200)
        return
      }
      case 'sair':
        mudarAgente(m.agente, (a) => ({ ...a, auth: { estado: 'desconectado' } }))
        aviso(`Você saiu do ${marca(m.agente)}.`)
        return
      case 'definirChave':
        mudarAgente(m.agente, (a) => ({ ...a, auth: { estado: 'conectado', metodo: 'chave', detalhe: m.agente === 'claude' ? 'Chave da Anthropic' : 'Chave da OpenAI' } }))
        aviso('Chave guardada no cofre do editor.', 'ok')
        return
      case 'removerChave':
        mudarAgente(m.agente, (a) => ({ ...a, auth: { estado: 'desconectado' } }))
        aviso('Chave removida.')
        return
      case 'instalarAgente':
        aviso(`A instalação do motor ${marca(m.agente)} abriu aqui embaixo, no editor. Terminou? Clica em conferir (as duas setas), no topo da oficina.`)
        window.setTimeout(() => mudarAgente(m.agente, (a) => ({ ...a, instalado: true, auth: { estado: 'desconectado' } })), 2500)
        return
      case 'copiar':
        void navigator.clipboard?.writeText(m.texto).catch(() => undefined)
        return
      case 'salvarSaida':
        aviso(`Salvo em saidas/resposta-${m.id}.md`, 'ok')
        return
      case 'configurar':
        estado = { ...estado, config: { ...estado.config, [m.chave]: m.valor } }
        mandarEstado()
        return
      case 'abrirExterno':
        window.open(m.url, '_blank', 'noopener')
        return
    }
  }

  const memoria = (() => {
    try {
      return JSON.parse(sessionStorage.getItem('mazyos-dev') ?? '{}') as Record<string, unknown>
    } catch {
      return {}
    }
  })()

  return {
    enviar: (m) => {
      console.debug('[mazyos → host]', m)
      tratar(m)
    },
    lerTudo: () => memoria,
    gravarTudo: (dados) => {
      // como o setState do editor: o que foi gravado substitui o estado inteiro
      for (const chave of Object.keys(memoria)) if (!(chave in dados)) delete memoria[chave]
      Object.assign(memoria, dados)
      try {
        sessionStorage.setItem('mazyos-dev', JSON.stringify(memoria))
      } catch {
        /* sem armazenamento, segue em memória */
      }
    },
  }
}
