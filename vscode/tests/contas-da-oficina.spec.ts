// As contas do Balcão que a banca 3 achou erradas (webview/oficina.ts): o passo com uma definição só
// e o total que fecha, quem parou, quem paga, o id cru do modelo, as datas, o pronto que fica no
// visor até alguém ir buscar, a busca do cardápio e os nomes da casa na leitura.
import { describe, expect, it } from 'vitest'

import type { AgenteInfo, EventoExecucao, Execucao, Skill } from '../src/shared/protocolo'
import {
  cobrancaDa,
  contaDosPassos,
  custoDa,
  desfechoDoPainel,
  intervaloImpresso,
  momentoImpresso,
  nomeDoModelo,
  palavraDaParada,
  passosContados,
  passosDa,
  ferramentaCasaComABusca,
  quandoFoi,
  terminaramAgora,
  textoDaCasa,
} from '../webview/oficina'

function ex(id: string, campos: Partial<Execucao> = {}): Execucao {
  return { id, agente: 'claude', pedido: 'x', inicio: 1_000, estado: 'ok', eventos: [], ...campos }
}

function agente(campos: Partial<AgenteInfo> = {}): AgenteInfo {
  return {
    id: 'codex',
    nome: 'Codex',
    marca: 'GPT',
    descricao: '',
    instalado: true,
    auth: { estado: 'conectado', metodo: 'assinatura' },
    modelos: [{ id: 'gpt-6-luna', rotulo: 'GPT-6 Luna' }],
    modelo: null,
    aceitaChave: true,
    comandoInstalar: '',
    ...campos,
  }
}

const RESPOSTA = 'Pronto: seis slides.'
// o carrossel da banca: 3 leituras, 2 escritas, 1 comando, 3 falas (a última é a própria resposta)
const PRONTO: EventoExecucao[] = [
  { tipo: 'inicio', modelo: 'claude-opus-5-5' },
  { tipo: 'texto', texto: 'Vou ler a memória.' },
  { tipo: 'ferramenta', id: 't1', nome: 'Read', resumo: 'Leu _memoria/empresa.md', estado: 'ok' },
  { tipo: 'ferramenta', id: 't2', nome: 'Read', resumo: 'Leu _memoria/preferencias.md', estado: 'ok' },
  { tipo: 'ferramenta', id: 't3', nome: 'Read', resumo: 'Leu skills/carrossel/template.html', estado: 'ok' },
  { tipo: 'texto', texto: 'Agora os slides.' },
  { tipo: 'ferramenta', id: 't4', nome: 'Write', resumo: 'Escreveu saidas/c/slides.html', estado: 'ok' },
  { tipo: 'ferramenta', id: 't5', nome: 'Bash', resumo: 'Renderizou os PNG', estado: 'ok' },
  { tipo: 'ferramenta', id: 't6', nome: 'Write', resumo: 'Escreveu saidas/c/legenda.md', estado: 'ok' },
  { tipo: 'aviso', texto: 'Uma fonte faltou; usei a padrão.' },
  { tipo: 'texto', texto: RESPOSTA },
  { tipo: 'fim', status: 'ok', resposta: RESPOSTA },
]

describe('passos: uma definição só, e o total fecha', () => {
  it('o total do plaqueta é a soma das parcelas (a fala-resposta e o "recebido" não contam)', () => {
    const c = contaDosPassos(ex('a', { eventos: PRONTO, resposta: RESPOSTA }))
    expect(c).toMatchObject({ leituras: 3, escritas: 2, comandos: 1, falas: 2, avisos: 1, erros: 0, interrompidos: 0 })
    expect(c.total).toBe(c.leituras + c.escritas + c.comandos + c.falas + c.avisos + c.erros + c.interrompidos)
  })

  it('cancelar: "para no passo N" (rodando) e "cortada no passo N" (cancelado) dão o mesmo N', () => {
    const rodando: EventoExecucao[] = [
      { tipo: 'inicio' },
      { tipo: 'texto', texto: 'Começando.' },
      { tipo: 'ferramenta', id: 't1', nome: 'Read', resumo: 'Leu a.md', estado: 'ok' },
      { tipo: 'ferramenta', id: 't2', nome: 'Write', resumo: 'Escrevendo b.html', estado: 'rodando' },
    ]
    const antes = passosContados(ex('a', { estado: 'rodando', eventos: rodando })).length
    const cancelado = ex('a', { estado: 'cancelado', parada: 'usuario', eventos: [...rodando, { tipo: 'fim', status: 'cancelado', resposta: '' }] })
    expect(passosContados(cancelado).length).toBe(antes)
    expect(antes).toBe(3)
    // a escrita que não fechou não é escrita: é um passo cortado no meio
    expect(contaDosPassos(cancelado)).toMatchObject({ total: 3, leituras: 1, escritas: 0, falas: 1, interrompidos: 1 })
  })

  it('o "não saiu" do fim não é passo; a ferramenta que voltou com erro é, e tem parcela', () => {
    const e = ex('a', {
      estado: 'erro',
      eventos: [
        { tipo: 'ferramenta', id: 't1', nome: 'Bash', resumo: 'Rodou npm', estado: 'erro' },
        { tipo: 'fim', status: 'erro', resposta: '', erro: 'quebrou' },
      ],
    })
    expect(contaDosPassos(e)).toMatchObject({ total: 1, erros: 1 })
  })
})

describe('quem parou', () => {
  it('a pessoa, o editor fechando, ou ninguém acusado (execução antiga)', () => {
    expect(palavraDaParada({ parada: 'usuario' })).toBe('Parada por você')
    expect(palavraDaParada({ parada: 'encerrado' })).toBe('Parou quando o editor fechou')
    expect(palavraDaParada({})).toBe('Parada')
    const e = ex('a', { estado: 'cancelado', parada: 'encerrado', eventos: [{ tipo: 'fim', status: 'cancelado', resposta: '' }] })
    expect(passosDa(e).at(-1)?.texto).toBe('Parou quando o editor fechou')
  })
})

describe('quem paga (decisão 1)', () => {
  it('no plano não sai valor; por chave, o valor; sem o campo, a conta atual do agente', () => {
    const fim: EventoExecucao = { tipo: 'fim', status: 'ok', resposta: '', custoUsd: 0.61 }
    expect(custoDa(ex('a', { cobranca: 'assinatura', custoUsd: 0.61 }), agente())).toEqual({ tipo: 'plano' })
    expect(custoDa(ex('a', { cobranca: 'chave', eventos: [fim] }), agente())).toEqual({ tipo: 'chave', valor: 'US$ 0,61' })
    // execução antiga: decide a conta de agora
    expect(cobrancaDa(ex('a'), agente({ auth: { estado: 'conectado', metodo: 'chave' } }))).toBe('chave')
    expect(custoDa(ex('a', { custoUsd: 0.61 }), agente())).toEqual({ tipo: 'plano' })
    // não se sabe quem paga: o valor, como estimativa
    expect(custoDa(ex('a', { custoUsd: 0.61 }), agente({ auth: { estado: 'desconectado' } }))).toEqual({ tipo: 'estimado', valor: 'US$ 0,61' })
    expect(custoDa(ex('a'), agente({ auth: { estado: 'desconectado' } }))).toBeUndefined()
  })
})

describe('nome do modelo (decisão 9)', () => {
  it('rótulo da lista ou o nome do Claude; id cru nunca vira nome', () => {
    expect(nomeDoModelo(agente(), 'gpt-6-luna')).toBe('GPT-6 Luna')
    expect(nomeDoModelo(agente(), 'claude-opus-5-5')).toBe('Claude Opus 5.5')
    expect(nomeDoModelo(agente(), 'gpt-5.5-codex')).toBeUndefined()
    expect(nomeDoModelo(agente(), 'padrão')).toBeUndefined()
  })
})

describe('datas (decisão 11)', () => {
  const hoje = new Date(2026, 10, 12, 15, 0).getTime()
  it('no papel, um formato só; intervalo no mesmo minuto vira uma hora só', () => {
    const inicio = new Date(2026, 10, 9, 22, 45, 3).getTime()
    expect(momentoImpresso(inicio)).toBe('9 nov, 22:45')
    expect(intervaloImpresso(inicio, inicio + 20_000)).toBe('9 nov, 22:45')
    expect(intervaloImpresso(inicio, inicio + 3 * 60_000)).toBe('9 nov, 22:45 a 22:48')
    expect(intervaloImpresso(new Date(2026, 10, 9, 23, 58).getTime(), new Date(2026, 10, 10, 0, 2).getTime())).toBe('9 nov, 23:58 a 10 nov, 00:02')
  })
  it('"saiu às 23:00" diz o dia quando não foi hoje', () => {
    expect(quandoFoi(new Date(2026, 10, 12, 9, 5).getTime(), hoje)).toBe('às 09:05')
    expect(quandoFoi(new Date(2026, 10, 11, 23, 0).getTime(), hoje)).toBe('ontem, às 23:00')
    expect(quandoFoi(new Date(2026, 10, 7, 23, 0).getTime(), hoje)).toBe('em 7 nov')
  })
})

describe('o pronto que ninguém foi buscar (decisão 6)', () => {
  const agora = 100_000
  it('fica no visor até ir buscar; dois prontos, o mais antigo primeiro', () => {
    const a = ex('a', { inicio: 1_000, fim: 50_000 })
    const b = ex('b', { inicio: 2_000, fim: 40_000 })
    expect(desfechoDoPainel([a, b], agora, null, ['a', 'b'])?.id).toBe('b')
    expect(desfechoDoPainel([a, b], agora, null, ['a'])?.id).toBe('a')
    expect(desfechoDoPainel([a, b], agora, null, [])).toBeUndefined()
  })
  it('um pedido que começou depois que ele saiu tira o pronto do visor', () => {
    const pronto = ex('a', { inicio: 1_000, fim: 50_000 })
    const novo = ex('n', { inicio: 60_000, estado: 'rodando' })
    expect(desfechoDoPainel([novo, pronto], agora, null, ['a'])).toBeUndefined()
  })
  it('o que voltou continua com a regra de antes: o último, por meia hora, até dispensar', () => {
    const voltou = ex('v', { estado: 'erro', fim: 90_000 })
    expect(desfechoDoPainel([voltou], agora, null, [])?.id).toBe('v')
    expect(desfechoDoPainel([voltou], agora, 'v', [])).toBeUndefined()
    expect(desfechoDoPainel([voltou], 90_000 + 31 * 60_000, null, [])).toBeUndefined()
  })
  it('dois que terminam juntos são chamados os dois, na ordem em que saíram', () => {
    const antes = new Map<string, Execucao['estado']>([
      ['a', 'rodando'],
      ['b', 'rodando'],
    ])
    expect(terminaramAgora(antes, [ex('b', { fim: 9 }), ex('a', { fim: 5 })]).map((e) => e.id)).toEqual(['a', 'b'])
  })
})

describe('a busca do cardápio (fluxo-11)', () => {
  const email: Skill = {
    nome: 'email-profissional',
    rotulo: 'E-mail profissional',
    descricao: 'Escreve um e-mail no seu tom.',
    grupo: 'conteudo',
    modo: 'tarefa',
    verbo: { fazer: 'escrever o e-mail', fazendo: '', fez: '' },
  }
  const carrossel: Skill = { ...email, nome: 'carrossel', rotulo: 'Carrossel', descricao: 'Carrossel pro Instagram.', verbo: { fazer: 'montar o carrossel', fazendo: '', fez: '' } }
  it('sem pontuação e sem acento, palavra por palavra, com sinônimos', () => {
    expect(ferramentaCasaComABusca(email, 'email')).toBe(true)
    expect(ferramentaCasaComABusca(email, 'E-MAIL')).toBe(true)
    expect(ferramentaCasaComABusca(carrossel, 'post instagram')).toBe(true)
    expect(ferramentaCasaComABusca(carrossel, 'instagram post')).toBe(true)
    expect(ferramentaCasaComABusca(carrossel, 'email')).toBe(false)
  })
})

describe('os nomes da casa na leitura (primeira-vez-7)', () => {
  const arquivos = [{ caminho: '_memoria/empresa.md', rotulo: 'Empresa' }]
  const skills = [{ nome: 'carrossel', rotulo: 'Carrossel' }]
  it('folhas da planta e instruções pelo nome; o resto como veio', () => {
    expect(textoDaCasa('Leu _memoria/empresa.md', arquivos, skills)).toBe('Leu a planta: Empresa')
    expect(textoDaCasa('Leu /Users/ana/x/mazyos/skills/carrossel/template.html', arquivos, skills)).toBe('Leu as instruções: Carrossel')
    expect(textoDaCasa('Escreveu saidas/c/slides.html', arquivos, skills)).toBe('Escreveu saidas/c/slides.html')
  })
})
