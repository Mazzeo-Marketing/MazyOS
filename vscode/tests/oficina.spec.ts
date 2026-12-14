// As derivações puras da interface do Balcão (webview/oficina.ts).
import { describe, expect, it } from 'vitest'

import type { AgenteInfo, Estado, EventoExecucao, Execucao, MazyosArquivo, Skill } from '../src/shared/protocolo'
import { VERBO_LIVRE } from '../src/shared/protocolo'
import {
  caminhoCurto,
  plaquetaDa,
  contar,
  dolares,
  encurtarCaminhos,
  entenderFalha,
  entreguesDa,
  estadoConjugado,
  fotoDosEstados,
  lidoDaPlanta,
  linhaDoPedido,
  linhasDaLeitura,
  luzDo,
  momentoDoPainel,
  motivoDoVoltou,
  palavraDoChaveiro,
  passosDa,
  pastaComum,
  pedidoDoVisor,
  poseDoMazy,
  previaDe,
  proximoNumero,
  quandoCurto,
  quandoLongo,
  rastroDa,
  relogio,
  relogioFalado,
  respostaChegando,
  numeroDa,
  numerosDerivados,
  situacaoDoAgente,
  teclaDeAbrirOS,
  terminouAgora,
  textoDaPausa,
  textoDeFala,
  textoDaOSDe,
  tipoDaFerramenta,
  tipoDoPacote,
  tituloDoPedido,
} from '../webview/oficina'

const SKILLS: Skill[] = [
  {
    nome: 'carrossel',
    rotulo: 'Carrossel',
    descricao: 'x',
    grupo: 'conteudo',
    modo: 'tarefa',
    verbo: { fazer: 'montar o carrossel', fazendo: 'montando o carrossel', fez: 'montou o carrossel' },
  },
  {
    nome: 'relatorio-ads',
    rotulo: 'Relatório de anúncios',
    descricao: 'x',
    grupo: 'ads',
    modo: 'tarefa',
    verbo: { fazer: 'fechar o relatório', fazendo: 'fechando o relatório', fez: 'fechou o relatório' },
  },
  {
    nome: 'prospecta-maps',
    rotulo: 'Prospectar no Google Maps',
    descricao: 'x',
    grupo: 'prospeccao',
    modo: 'conversa',
    verbo: { fazer: 'prospectar no Maps', fazendo: 'prospectando no Maps', fez: 'prospectou no Maps' },
  },
]

function ex(id: string, extra: Partial<Execucao> = {}): Execucao {
  return { id, agente: 'claude', pedido: `pedido ${id}`, inicio: 1_000_000, estado: 'ok', eventos: [], ...extra }
}

describe('numero', () => {
  it('usa a do host quando tem', () => {
    const lista = [ex('b', { numero: 48 }), ex('a', { numero: 47 })]
    expect(textoDaOSDe(lista[0]!, lista)).toBe('048')
    expect(proximoNumero(lista)).toBe(49)
  })

  it('deriva pela ordem quando a execução é antiga', () => {
    // a mais recente primeiro: c (sem), b (47), a (sem)
    const lista = [ex('c'), ex('b', { numero: 47 }), ex('a')]
    const numeros = numerosDerivados(lista)
    expect(numeros.get('a')).toBe(1)
    expect(numeros.get('b')).toBe(47)
    expect(numeros.get('c')).toBe(48)
    expect(numeroDa(lista[0]!, lista)).toBe(48)
  })

  it('sem pedido nenhum, a próxima é 001; depois do 999, 001', () => {
    expect(proximoNumero([])).toBe(1)
    expect(proximoNumero([ex('z', { numero: 999 })])).toBe(1)
  })
})

describe('verbo conjugado', () => {
  it('o estado é o tempo do verbo', () => {
    expect(estadoConjugado({ skill: 'carrossel', estado: 'rodando' }, SKILLS)).toBe('montando o carrossel')
    expect(estadoConjugado({ skill: 'carrossel', estado: 'ok' }, SKILLS)).toBe('montou o carrossel')
    expect(estadoConjugado({ skill: 'carrossel', estado: 'erro' }, SKILLS)).toBe('deu pane')
    expect(estadoConjugado({ skill: 'carrossel', estado: 'cancelado' }, SKILLS)).toBe('parada')
  })

  it('serviço avulso: trabalhando no serviço e entregou o serviço', () => {
    expect(estadoConjugado({ estado: 'rodando' }, SKILLS)).toBe(VERBO_LIVRE.fazendo)
    expect(estadoConjugado({ estado: 'ok' }, SKILLS)).toBe('entregou o serviço')
  })

  it('a ficha leva só o verbo', () => {
    expect(palavraDoChaveiro({ skill: 'carrossel', estado: 'rodando' }, SKILLS)).toBe('montando')
    expect(palavraDoChaveiro({ skill: 'carrossel', estado: 'ok' }, SKILLS)).toBe('montou')
    expect(palavraDoChaveiro({ skill: 'relatorio-ads', estado: 'erro' }, SKILLS)).toBe('pane')
    expect(palavraDoChaveiro({ estado: 'cancelado' }, SKILLS)).toBe('parada')
    expect(palavraDoChaveiro({ estado: 'rodando' }, SKILLS)).toBe('trabalhando')
  })

  it('a linha do pedido e o motivo do voltou', () => {
    const lista = [ex('a', { numero: 48, skill: 'carrossel', estado: 'rodando' })]
    expect(linhaDoPedido(lista[0]!, lista, SKILLS)).toBe('OS 048 montando o carrossel')
    expect(motivoDoVoltou({ skill: 'relatorio-ads' }, SKILLS)).toBe('Deu pane no relatório')
    expect(motivoDoVoltou({ skill: 'prospecta-maps' }, SKILLS)).toBe('Deu pane no serviço')
    expect(motivoDoVoltou({}, SKILLS)).toBe('Deu pane no serviço')
  })

  it('o título do pedido', () => {
    expect(tituloDoPedido({ skill: 'carrossel', pedido: 'x' }, SKILLS)).toBe('Carrossel')
    expect(tituloDoPedido({ pedido: '  Post do Dia do Pão\nsem promoção' }, SKILLS)).toBe('Post do Dia do Pão')
    expect(tituloDoPedido({ pedido: '' }, SKILLS)).toBe('Serviço avulso')
  })
})

const EVENTOS: EventoExecucao[] = [
  { tipo: 'inicio', modelo: 'claude-opus-5-5' },
  { tipo: 'texto', texto: 'Vou ler a memória ' },
  { tipo: 'texto', texto: 'antes de montar.' },
  { tipo: 'ferramenta', id: 't1', nome: 'Read', resumo: 'Leu _memoria/empresa.md', estado: 'ok' },
  { tipo: 'ferramenta', id: 't2', nome: 'Write', resumo: 'Escrevendo saidas/c/slides.html', estado: 'rodando' },
  { tipo: 'ferramenta', id: 't2', nome: 'Write', resumo: 'Escreveu saidas/c/slides.html', estado: 'ok' },
  { tipo: 'arquivo', caminho: 'saidas/c/slides.html', acao: 'criado' },
  { tipo: 'ferramenta', id: 't3', nome: 'Bash', resumo: 'Renderizando os slides', estado: 'rodando' },
]

describe('passos e leitura', () => {
  it('junta as falas, um passo por ferramenta, o que roda é o de agora', () => {
    const passos = passosDa(ex('a', { estado: 'rodando', eventos: EVENTOS }), [0, 2000, 2100, 5000, 6000, 9000, 9100, 16000], 'Claude Opus 5.5')
    expect(passos.map(p => [p.tipo, p.texto])).toEqual([
      ['inicio', 'OS aberta no motor Claude Opus 5.5'],
      ['fala', 'Vou ler a memória antes de montar.'],
      ['leu', 'Leu _memoria/empresa.md'],
      ['escreveu', 'Escreveu saidas/c/slides.html'],
      ['agora', 'Renderizando os slides'],
    ])
    expect(passos[3]?.tempoMs).toBe(6000)
  })

  it('a leitura: o mais novo no alto, com a pausa de mais de 5 s', () => {
    const passos = passosDa(ex('a', { estado: 'rodando', eventos: EVENTOS }), [0, 2000, 2100, 5000, 6000, 9000, 9100, 16000])
    const linhas = linhasDaLeitura(passos)
    expect(linhas[0]?.tipo).toBe('agora')
    expect(linhas[1]).toMatchObject({ tipo: 'pausa', texto: '10 segundos depois' })
    expect(linhas.at(-1)?.tipo).toBe('inicio')
  })

  it('sem tempo conhecido, não inventa pausa', () => {
    const linhas = linhasDaLeitura(passosDa(ex('a', { estado: 'rodando', eventos: EVENTOS })))
    expect(linhas.some(l => l.tipo === 'pausa')).toBe(false)
  })

  it('pronto: a fala que é a resposta sai da leitura; o erro e o parou viram linha', () => {
    const pronto = ex('a', {
      estado: 'ok',
      resposta: 'Tudo pronto.',
      eventos: [{ tipo: 'texto', texto: 'Começando.' }, { tipo: 'ferramenta', id: 'x', nome: 'Read', resumo: 'Leu a', estado: 'ok' }, { tipo: 'texto', texto: 'Tudo pronto.' }],
    })
    expect(passosDa(pronto).map(p => p.texto)).toEqual(['Começando.', 'Leu a'])
    const voltou = ex('b', { estado: 'erro', eventos: [{ tipo: 'fim', status: 'erro', resposta: '', erro: 'quota' }] })
    expect(passosDa(voltou)).toMatchObject([{ tipo: 'erro', texto: 'Deu pane: quota' }])
    const parou = ex('c', { estado: 'cancelado', eventos: [{ tipo: 'fim', status: 'cancelado', resposta: '' }] })
    expect(passosDa(parou)).toMatchObject([{ tipo: 'parou' }])
  })

  it('ferramenta: leitura, escrita, o resto e o erro', () => {
    expect(tipoDaFerramenta({ nome: 'Grep', resumo: 'x', estado: 'ok' })).toBe('leu')
    expect(tipoDaFerramenta({ nome: 'shell', resumo: 'Leu dados.csv', estado: 'ok' })).toBe('leu')
    expect(tipoDaFerramenta({ nome: 'Edit', resumo: 'x', estado: 'ok' })).toBe('escreveu')
    expect(tipoDaFerramenta({ nome: 'Bash', resumo: 'Rodou npm', estado: 'ok' })).toBe('rodou')
    expect(tipoDaFerramenta({ nome: 'Read', resumo: 'x', estado: 'erro' })).toBe('erro')
  })

  it('a fala sai sem Markdown e cortada em palavra quando é longa', () => {
    // título e item de lista não têm ponto: na linha corrida, a quebra vira ponto
    expect(textoDeFala('## Título\n\n**Negrito** e `código`.')).toBe('Título. Negrito e código.')
    expect(textoDeFala('Pronto:\n- Capa\n- Legenda')).toBe('Pronto: Capa. Legenda')
    const longa = textoDeFala('palavra '.repeat(80), 60)
    expect(longa.length).toBeLessThanOrEqual(60)
    expect(longa.endsWith('…')).toBe(true)
  })

  it('pausa por extenso', () => {
    expect(textoDaPausa(7000)).toBe('7 segundos depois')
    expect(textoDaPausa(65_000)).toBe('1 minuto depois')
    expect(textoDaPausa(150_000)).toBe('3 minutos depois')
  })

  it('o texto chegando enquanto roda', () => {
    const e = ex('a', { estado: 'rodando', eventos: [...EVENTOS, { tipo: 'texto', texto: '## Pronto' }, { tipo: 'texto', texto: ' quase' }] })
    expect(respostaChegando(e)).toBe('## Pronto quase')
    expect(respostaChegando({ ...e, estado: 'ok' })).toBe('')
  })
})

describe('rastro', () => {
  it('um traço por evento real', () => {
    expect(rastroDa({ eventos: EVENTOS }).join(' ')).toBe('f l e a e')
    expect(rastroDa({ eventos: [{ tipo: 'fim', status: 'erro', resposta: '' }] })).toEqual(['x'])
  })

  it('corta nos últimos', () => {
    const muitos: EventoExecucao[] = Array.from({ length: 30 }, (_, i) => ({ tipo: 'ferramenta', id: `${i}`, nome: 'Read', resumo: 'Leu', estado: 'ok' }))
    expect(rastroDa({ eventos: muitos })).toHaveLength(16)
    expect(rastroDa({ eventos: muitos }, 8)).toHaveLength(8)
  })
})

describe('o Mazy e o painel', () => {
  it('a pose de cada momento', () => {
    expect(poseDoMazy('livre')).toBe('mestre')
    expect(poseDoMazy('livre', true)).toBe('mestre')
    expect(poseDoMazy('rodando')).toBe('bancada')
    expect(poseDoMazy('chamada')).toBe('pronto')
    expect(poseDoMazy('pronto')).toBe('pronto')
    expect(poseDoMazy('voltou')).toBe('pane')
    expect(poseDoMazy('cancelado')).toBe('mestre')
    expect(poseDoMazy('porta')).toBe('mestre')
  })

  it('o visor mostra o pedido mais antigo que ainda roda', () => {
    const lista = [ex('c', { estado: 'rodando', inicio: 30 }), ex('b', { estado: 'rodando', inicio: 20 }), ex('a', { estado: 'ok', inicio: 10 })]
    expect(pedidoDoVisor(lista)?.id).toBe('b')
    expect(pedidoDoVisor([ex('a')])).toBeUndefined()
  })

  it('a OS chamada: o que estava rodando e terminou bem', () => {
    const antes = fotoDosEstados([ex('a', { estado: 'rodando' }), ex('b', { estado: 'rodando' })])
    expect(terminouAgora(antes, [ex('a', { estado: 'erro' }), ex('b', { estado: 'ok' })])?.id).toBe('b')
    expect(terminouAgora(antes, [ex('a', { estado: 'rodando' })])).toBeUndefined()
  })

  it('o momento do painel', () => {
    const base: Estado = {
      ambiente: { editor: 'vscode', versao: '0', versaoPlugin: '0', plataforma: 'mac' },
      workspace: { raiz: '/x', instalado: true, nome: 'X', negocio: null, foco: null, tom: null, arquivos: [], lidoEm: 0 },
      agentes: [],
      skills: [],
      execucoes: [],
      config: { agente: 'claude', permissoes: 'edicoes', abrirConsoleAoRodar: true },
    }
    expect(momentoDoPainel(null, null)).toBe('carregando')
    expect(momentoDoPainel({ ...base, workspace: { ...base.workspace, raiz: null } }, null)).toBe('sem-pasta')
    expect(momentoDoPainel({ ...base, workspace: { ...base.workspace, instalado: false } }, null)).toBe('fechada')
    expect(momentoDoPainel(base, null)).toBe('livre')
    expect(momentoDoPainel({ ...base, execucoes: [ex('a', { estado: 'rodando' })] }, null)).toBe('rodando')
    expect(momentoDoPainel({ ...base, execucoes: [ex('a')] }, 'a')).toBe('chamada')
  })

  it('a luz de cada estado', () => {
    expect(luzDo(undefined)).toBe('apagado')
    expect(luzDo('rodando')).toBe('laranja')
    expect(luzDo('ok')).toBe('verde')
    expect(luzDo('erro')).toBe('vermelho')
  })
})

describe('tempo', () => {
  const agora = 10 * 24 * 3_600_000
  it('relógio', () => {
    expect(relogio(22_000)).toBe('0:22')
    expect(relogio(727_000)).toBe('12:07')
    expect(relogioFalado(22_000)).toBe('22 segundos')
    expect(relogioFalado(64_000)).toBe('1 minuto e 4 segundos')
  })
  it('o quando da ficha', () => {
    expect(quandoCurto(ex('a', { estado: 'rodando', inicio: agora - 22_000 }), agora)).toBe('0:22')
    expect(quandoCurto(ex('a', { fim: agora - 2 * 60_000 }), agora)).toBe('2 min')
    expect(quandoCurto(ex('a', { fim: agora - 3 * 3_600_000 }), agora)).toBe('3 h')
    expect(quandoCurto(ex('a', { fim: agora - 26 * 3_600_000 }), agora)).toBe('ontem')
    expect(quandoCurto(ex('a', { fim: agora - 50 * 3_600_000 }), agora)).toBe('2 dias')
    expect(quandoLongo(ex('a', { fim: agora - 3 * 3_600_000 }), agora)).toBe('há 3 horas')
  })
})

describe('arquivos e números', () => {
  it('entregues, pasta comum, caminho curto', () => {
    const e = { eventos: [
      { tipo: 'arquivo', caminho: 'saidas/c/a.png', acao: 'criado' },
      { tipo: 'arquivo', caminho: 'saidas/c/b.md', acao: 'criado' },
      { tipo: 'arquivo', caminho: 'saidas/c/a.png', acao: 'editado' },
      { tipo: 'arquivo', caminho: 'saidas/c/x.tmp', acao: 'criado' },
      { tipo: 'arquivo', caminho: 'saidas/c/x.tmp', acao: 'apagado' },
    ] as EventoExecucao[] }
    expect(entreguesDa(e)).toEqual(['saidas/c/a.png', 'saidas/c/b.md'])
    expect(pastaComum(entreguesDa(e))).toBe('saidas/c/')
    expect(pastaComum(['a.md', 'b.md'])).toBe('')
    expect(caminhoCurto('saidas/carrossel-fermentacao/slides.html', 24)).toBe('saidas/…/slides.html')
    expect(caminhoCurto('curto.md')).toBe('curto.md')
    expect(encurtarCaminhos('Escreveu saidas/carrossel-fermentacao/slides.html', 24)).toBe('Escreveu saidas/…/slides.html')
  })
  it('tipo do pacote e a prévia real', () => {
    expect(tipoDoPacote('a/b.PNG')).toBe('Imagem')
    expect(tipoDoPacote('a.html')).toBe('Página')
    expect(tipoDoPacote('a.md')).toBe('Texto')
    expect(tipoDoPacote('a.csv')).toBe('Planilha')
    expect(previaDe('saidas/c/slide 1.png', 'vscode-webview://x/pasta/')).toBe('vscode-webview://x/pasta/saidas/c/slide%201.png')
    expect(previaDe('saidas/c/a.md', 'vscode-webview://x/')).toBeUndefined()
    // nada de fora da pasta vira prévia
    expect(previaDe('../x.png', 'vscode-webview://x/')).toBeUndefined()
    expect(previaDe('saidas/../../x.png', 'vscode-webview://x/')).toBeUndefined()
    expect(previaDe('~/x.png', 'vscode-webview://x/')).toBeUndefined()
    expect(previaDe('C:\\x.png', 'vscode-webview://x/')).toBeUndefined()
    expect(previaDe('saidas/a.png', undefined)).toBeUndefined()
  })
  it('contar e dólares', () => {
    expect(contar(1, 'arquivo')).toBe('1 arquivo')
    expect(contar(4, 'arquivo')).toBe('4 arquivos')
    expect(dolares(0.61)).toBe('US$ 0,61')
  })
  it('plaqueta', () => {
    const c = plaquetaDa(ex('a', { custoUsd: 0.61, eventos: EVENTOS }))
    expect(c).toMatchObject({ ferramentas: 3, falas: 1, arquivos: 1, custoUsd: 0.61 })
  })
})

describe('caderneta lida', () => {
  it('lido, em branco, não abriu', () => {
    const arquivos: MazyosArquivo[] = [
      { chave: 'empresa', rotulo: 'Empresa', caminho: '_memoria/empresa.md', existe: true, preenchido: true, mtimeMs: 0 },
      { chave: 'design', rotulo: 'Identidade visual', caminho: 'identidade/design-guide.md', existe: true, preenchido: false, mtimeMs: 0 },
      { chave: 'estrategia', rotulo: 'Estratégia e foco', caminho: '_memoria/estrategia.md', existe: true, preenchido: true, mtimeMs: 0 },
    ]
    const lido = lidoDaPlanta(ex('a', { eventos: EVENTOS }), arquivos, [0, 0, 0, 5000])
    expect(lido.map(l => [l.chave, l.situacao, l.tempoMs])).toEqual([
      ['empresa', 'lido', 5000],
      ['design', 'branco', undefined],
      ['estrategia', 'nao-abriu', undefined],
    ])
  })
})

describe('quem faz', () => {
  const agente = (auth: AgenteInfo['auth'], instalado = true): AgenteInfo => ({
    id: 'claude',
    nome: 'Claude Code',
    marca: 'Claude',
    descricao: '',
    instalado,
    auth,
    modelos: [],
    modelo: null,
    aceitaChave: true,
    comandoInstalar: 'npm i -g x',
  })
  it('situação e a tecla de abrir OS', () => {
    expect(situacaoDoAgente(agente({ estado: 'conectado', metodo: 'chave' }))).toBe('chave')
    expect(situacaoDoAgente(agente({ estado: 'conectado' }, false))).toBe('sem-cli')
    expect(teclaDeAbrirOS(agente({ estado: 'conectado' }))).toEqual({ tipo: 'mandar' })
    expect(teclaDeAbrirOS(agente({ estado: 'desconectado' }))).toEqual({ tipo: 'resolver', rotulo: 'Entrar no Claude pra abrir a OS', mensagem: { tipo: 'entrar', agente: 'claude' } })
    expect(teclaDeAbrirOS(agente({ estado: 'ausente' }, false))).toMatchObject({ tipo: 'resolver', mensagem: { tipo: 'instalarAgente' } })
    expect(teclaDeAbrirOS(agente({ estado: 'verificando' }))).toMatchObject({ tipo: 'verificando' })
  })
  it('a falha em português', () => {
    expect(entenderFalha("The 'x' model is not supported", 'GPT').tipo).toBe('modelo')
    expect(entenderFalha('authentication required', 'GPT').tipo).toBe('conta')
    expect(entenderFalha('429 rate limit', 'GPT').tipo).toBe('limite')
    expect(entenderFalha('boom', 'GPT').tipo).toBe('outro')
  })
})
