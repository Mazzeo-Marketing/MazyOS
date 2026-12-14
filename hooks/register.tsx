// O mod do MazyOS no terminal: só os hooks. O resto mora em módulos com nome da
// oficina:
//
//   oficina.ts    o estado da sessão e as regras de turno (quando um turno vira OS,
//                 como ela fecha, os ajudantes, as peças que saíram)
//   aparelho.ts   o desenho do aparelho de LED, da carcaça e da porta de enrolar
//   bancada.tsx   as peças do painel: o aparelho, o quadro de OS, a plaqueta de
//                 abrir OS, a porta
//   letreiro.tsx  a linha de status, a linha que anima, a linha de fim e a dica
//   voz.ts        as palavras da oficina
//   regua.ts      a medida do texto em colunas de terminal
//
// Os hooks da oficina só observam a conversa: passam o turno e as ferramentas
// adiante intactos, nunca lançam (uma falha apaga o aparelho, não a conversa) e
// caem calados no desenho do engine quando o contrato não garante o que veem.

import type { Register, Timer } from 'claude-code'

import { lerNoColor, lerTema, lerTemaAnsi, temaAnsi, temaDe } from './aparelho'
import type { Tema } from './aparelho'
import { PAINEL, abertura, desenharPainel } from './bancada'
import {
  DICA_DO_MOTOR,
  aposEditar,
  atualizarStatus,
  chamarOS,
  falaDaDica,
  linhaDaConversa,
  linhaDeFim,
  palavraDaConversa,
  recarregar,
} from './letreiro'
import { arquivoVigiado } from './memoria'
import {
  ESCRITAS,
  ORDENS_GUARDADAS,
  abrirOS,
  ajudantesDe,
  anotarPasso,
  arquivosDeMemoria,
  chama,
  comArquivos,
  comOS,
  comecarTurno,
  concluirPasso,
  entregasDe,
  fecharTurno,
  lerOficina,
  mudarOficina,
  recomecar,
  terminandoCom,
  workspaceAtual,
  workspaceGuardado,
} from './oficina'
import { secaoSistema } from './sistema'
import { passoDe, relativo, relogio, resumo, skillDoMazyos, textoDaOS, verboDe } from './voz'

const COMANDO = 'mazyos'
const SIM = 'Sim, pode rodar'
const NAO = 'Não, cancela'

/**
 * O começo de um comando git, com as opções globais que podem vir antes do subcomando:
 * `git -C pasta`, `git -c chave=valor`, `git --git-dir pasta`, `git --no-pager`, `git -p`.
 */
const GIT = String.raw`\bgit(?:\s+(?:-[Cc]\s+\S+|--(?:git-dir|work-tree|namespace|exec-path|config-env)(?:=\S+|\s+\S+)|--[\w-]+(?:=\S+)?|-[a-zA-Z]+))*\s+`
const git = (resto: string) => new RegExp(GIT + resto)

/** Comandos git que apagam histórico ou mudanças sem volta, e o que cada um faz, em palavras simples. */
const PERIGOSOS: readonly { regra: RegExp; nome: string; efeito: string }[] = [
  {
    // --force, -f ou o refspec com + (`git push origin +main`), que força do mesmo jeito
    regra: git(String.raw`push\b(?:[^|;&\n]*\s)?(?:--force(?:-with-lease)?\b|-f\b|\+[^\s|;&]+)`),
    nome: 'git push --force',
    efeito: 'reescreve o histórico no GitHub e pode apagar o que outra pessoa enviou',
  },
  {
    regra: git(String.raw`reset\s+(?:[^|;&\n]*\s)?--hard\b`),
    nome: 'git reset --hard',
    efeito: 'descarta as mudanças que ainda não foram salvas',
  },
  {
    regra: git(String.raw`clean\b[^|;&\n]*\s-[a-zA-Z]*f`),
    nome: 'git clean -f',
    efeito: 'apaga os arquivos novos que o git ainda não guardou',
  },
  {
    regra: git(String.raw`checkout\s+--\s+\.(?:\s|$)`),
    nome: 'git checkout -- .',
    efeito: 'desfaz as mudanças que ainda não foram salvas',
  },
  {
    regra: git(String.raw`restore\s+(?:[^|;&\n]*\s)?\.(?:\s|$)`),
    nome: 'git restore .',
    efeito: 'desfaz as mudanças que ainda não foram salvas',
  },
  {
    regra: git(String.raw`branch\s+(?:[^|;&\n]*\s)?-D\b`),
    nome: 'git branch -D',
    efeito: 'apaga um ramo mesmo que o trabalho dele não esteja em outro lugar',
  },
]

export const register: Register = (on, options) => {
  const abrirPainel = options.abrirPainel !== false
  const comLinha = options.linhaDeStatus !== false
  const protegerGit = options.protegerGit !== false
  /** O timer que apaga a chamada; um por vez. Some num reload, e a chamada se resolve pelo relógio. */
  let fimDaChamada: Timer | undefined
  /** O turno que acabou de fechar, à espera da linha de fim de turno que vai levar a OS dele. */
  let aguardandoLinha: string | null = null
  /** Cada linha de fim de turno já vista (palavra e duração) e o turno da OS dela. */
  const linhasDeFim = new Map<string, string>()
  /** O tema do terminal: claro, escuro, ou null quando não dá pra saber. */
  let tema: Tema = null
  /**
   * O terminal sem cor (NO_COLOR, um tema `-ansi`): o aparelho e a porta são
   * desenhados a cor e leriam "888" sem ela; aí o número sai em texto.
   */
  let semCor = false
  /** NO_COLOR ligado no ambiente da sessão. */
  let noColor = false
  /** Cada ajudante (subagente) e o turno da conversa principal que o chamou. Some num reload. */
  const donos = new Map<string, string>()
  /** As OS que fecharam o turno com ajudantes ainda trabalhando: o fim do turno e quando foi. */
  const adiados = new Map<string, { durationMs: number; em: number }>()

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMANDO,
      description: 'Abre a oficina do MazyOS: o negócio, o foco, a planta da casa e a próxima OS.',
    })
    // Sessão nova ou mod recarregado entre turnos: nenhuma OS está na bancada.
    // A que estava não teve fim avisado: para, sem dizer que alguém parou.
    try {
      await mudarOficina($, recomecar)
    } catch {
      // a oficina fica como estava
    }
    tema = await lerTema($)
    noColor = await lerNoColor($)
    semCor = noColor || (await lerTemaAnsi($))
    const ws = await recarregar($, comLinha, e.cwd)

    if (ws.instalado) {
      if (abrirPainel && e.isInteractive) void $.ui.open(abertura(ws))
    } else if (e.isInteractive) {
      // Um aviso por pasta, uma vez só: o plugin pode estar instalado no
      // escopo do usuário e aparecer em projetos que nada têm a ver com ele.
      const chave = `avisado:${ws.raiz}`
      if ((await $.store.get(chave)) === undefined) {
        await $.store.set(chave, true)
        $.ui.toast('A oficina do MazyOS tá fechada nesta pasta. Pra abrir, rode /mazyos:instalar.')
      }
    }

    return next(e)
  })

  // O turno da conversa principal vira OS quando chama uma skill do MazyOS ou
  // escreve arquivo; conversa solta passa sem número, sem aparelho e sem
  // "pode buscar".
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      try {
        if (fimDaChamada !== undefined) fimDaChamada.cancel()
        fimDaChamada = undefined
        aguardandoLinha = null
        const agora = await $.clock.now()
        // Um ajudante que sumiu sem avisar o fim (morto, perdido) não segura a OS pra sempre.
        for (const [dono, adiado] of [...adiados]) {
          if ((await ajudantesDe($, donos, dono)) > 0) continue
          adiados.delete(dono)
          const achados = await entregasDe($, dono)
          await fecharTurno($, dono, 'answer', adiado.durationMs + Math.max(0, agora - adiado.em), achados)
        }
        const comAjudantes = new Set(adiados.keys())
        await mudarOficina($, o => comecarTurno(o, e.turnId, agora, comAjudantes))
        await atualizarStatus($, comLinha)
      } catch {
        // o aparelho fica como estava; o turno não depende dele
      }
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      try {
        // A linha que fecha este turno é a próxima que aparecer: ela leva a OS
        // deste turno, se ele foi OS. Marcado antes de gravar o fechamento,
        // que redesenha a linha que já tiver aparecido.
        aguardandoLinha = e.turnId
        const respondeu = e.reason === 'answer'
        const achados = respondeu ? await entregasDe($, e.turnId) : []
        const ajudantes = respondeu ? await ajudantesDe($, donos, e.turnId) : 0
        if (ajudantes > 0) adiados.set(e.turnId, { durationMs: e.durationMs, em: await $.clock.now() })
        const fechada = await fecharTurno($, e.turnId, e.reason, e.durationMs, achados, ajudantes)
        if (fechada !== null && chama(fechada)) fimDaChamada = await chamarOS($, comLinha, fimDaChamada)
        else await atualizarStatus($, comLinha)
      } catch {
        // idem
      }
    } else {
      // O fim de um ajudante: se ele era o último de uma OS que esperava, ela sai agora.
      try {
        const dono = donos.get(e.agentId)
        const adiado = dono !== undefined ? adiados.get(dono) : undefined
        if (dono !== undefined && adiado !== undefined) {
          const restam = await ajudantesDe($, donos, dono, e.agentId)
          if (restam > 0) {
            await mudarOficina($, o =>
              comOS(o, dono, os => (os.desfecho === 'bancada' ? { ...os, passo: terminandoCom(restam) } : os)),
            )
            await atualizarStatus($, comLinha)
          } else {
            adiados.delete(dono)
            const achados = await entregasDe($, dono)
            const espera = Math.max(0, (await $.clock.now()) - adiado.em)
            const fechada = await fecharTurno($, dono, 'answer', adiado.durationMs + espera, achados)
            if (fechada !== null && chama(fechada)) fimDaChamada = await chamarOS($, comLinha, fimDaChamada)
            else await atualizarStatus($, comLinha)
          }
        }
      } catch {
        // a OS fica na bancada até o próximo turno
      }
    }
    return next(e)
  })

  // Quem chamou cada ajudante: o que ele escrever entra na OS de quem o
  // chamou, mesmo depois que o turno fechou ou durante outro turno.
  on('agent.spawn', async ($, e, next) => {
    const feito = await next(e)
    try {
      if (feito.agentId !== undefined) {
        const dono = e.parentAgentId === undefined ? (await lerOficina($)).turno?.turnId : donos.get(e.parentAgentId)
        if (dono !== undefined) {
          donos.set(feito.agentId, dono)
          if (donos.size > 256) donos.delete(donos.keys().next().value!)
        }
      }
    } catch {
      // o ajudante fica sem dono: o que ele escrever vai pro turno que estiver rodando
    }
    return feito
  })

  // Skill do MazyOS (digitada como /mazyos:carrossel ou chamada pelo Claude):
  // o turno vira OS com o verbo dela. Só observa o texto da skill.
  on('skill.prompt', async ($, e, next) => {
    try {
      const skill = skillDoMazyos(e.skill, e.pluginName)
      if (skill !== null) {
        await mudarOficina($, o => abrirOS(o, { skill }))
        await atualizarStatus($, comLinha)
      }
    } catch {
      // a OS fica com o verbo que tinha
    }
    return next(e)
  })

  // A leitura da máquina: numa OS, cada ferramenta que o Claude chama é um
  // passo, e vira o passo de agora no aparelho, no gerúndio enquanto corre
  // ("lendo") e no passado quando volta ("leu"), a mesma regra do console. Um
  // arquivo escrito com sucesso faz do turno uma OS, e o que foi escrito vai
  // pras peças prontas. Passa a chamada intacta e devolve o resultado como veio.
  on('tool.call', async ($, e, next) => {
    const ferramenta = String(e.tool)
    let passo: string | null = null
    let feito: string | null = null
    // A chamada de um ajudante conhecido é da OS de quem o chamou; a do loop
    // principal (ou de um ajudante que o mod não viu nascer), do turno de agora.
    const dono = e.agentId !== undefined ? donos.get(e.agentId) : undefined
    try {
      const o = await lerOficina($)
      const raiz = (await workspaceGuardado($))?.raiz
      const entrada = e as unknown as Record<string, unknown>
      passo = passoDe(ferramenta, entrada, raiz)
      feito = passoDe(ferramenta, entrada, raiz, 'feito')
      const alvo = dono ?? o.turno?.turnId
      const atual = alvo !== undefined ? o.ordens.find(os => os.turnId === alvo) : undefined
      if (atual?.desfecho === 'bancada') {
        const agora = passo
        await mudarOficina($, x => anotarPasso(x, atual.turnId, agora))
        await atualizarStatus($, comLinha)
      }
    } catch {
      // o aparelho fica no passo anterior
    }
    const ran = await next(e)
    const deuCerto = ran.deny === undefined && ran.isError !== true
    if (ESCRITAS.has(ferramenta) && deuCerto) {
      try {
        const bruto = e as unknown as { file_path?: unknown; notebook_path?: unknown }
        const caminhoBruto = typeof bruto.file_path === 'string' ? bruto.file_path : bruto.notebook_path
        const raiz = (await workspaceGuardado($))?.raiz
        // O que foi escrito ou ajustado é peça; a folha da planta da casa é anotação, não peça.
        const arquivo =
          typeof caminhoBruto === 'string' && (raiz === undefined || arquivoVigiado(raiz, caminhoBruto) === undefined)
            ? relativo(raiz, caminhoBruto)
            : undefined
        await mudarOficina($, atual => {
          const turnId = atual.turno?.turnId
          if (dono === undefined || dono === turnId) {
            // A OS que esta escrita abre já nasce com o passo feito; a que já
            // estava aberta só troca o passo se ele ainda for este.
            const jaEra = turnId !== undefined && atual.ordens.some(os => os.turnId === turnId)
            const sinal = { passo: jaEra ? undefined : (feito ?? undefined), arquivo, escreveu: true }
            const aberta = abrirOS(atual, sinal)
            return jaEra && turnId !== undefined && passo !== null && feito !== null
              ? concluirPasso(aberta, turnId, passo, feito)
              : aberta
          }
          // Um ajudante de outro turno: entra na OS dele, se aquele turno foi OS; nunca no turno de agora.
          const comPeca = comOS(atual, dono, os => ({
            ...os,
            arquivos: arquivo === undefined ? os.arquivos : comArquivos(os.arquivos, [arquivo]),
            escreveu: true,
          }))
          return passo !== null && feito !== null ? concluirPasso(comPeca, dono, passo, feito) : comPeca
        })
        await atualizarStatus($, comLinha)
      } catch {
        // as peças ficam como estavam
      }
    } else if (deuCerto && passo !== null && feito !== null) {
      // Leu, rodou, procurou: o passo voltou e vira passado, se ainda é ele na tela.
      try {
        const o = await lerOficina($)
        const alvo = dono ?? o.turno?.turnId
        if (alvo !== undefined && concluirPasso(o, alvo, passo, feito) !== o) {
          const [de, para] = [passo, feito]
          await mudarOficina($, x => concluirPasso(x, alvo, de, para))
          await atualizarStatus($, comLinha)
        }
      } catch {
        // o passo fica no gerúndio até o próximo
      }
    }
    return ran
  })

  on('command.run', { command: COMANDO }, async $ => {
    const ws = await recarregar($, comLinha)
    const aberto = await $.ui.open(abertura(ws))
    return { text: resumo(ws, await lerOficina($), aberto.isPlaced) }
  })

  // As regras de operação do MazyOS entram no fim do system prompt.
  on('prompt.compose', async ($, e, next) => {
    const composto = await next(e)
    if (e.traits.includes('bare')) return composto
    const ws = await workspaceAtual($)
    return {
      sections: [
        ...composto.sections,
        { id: 'mazyos:sistema', text: secaoSistema(ws, $.plugin.root), scope: 'session' },
      ],
    }
  })

  // A memória do negócio entra como arquivo de instrução, ao lado do CLAUDE.md:
  // o engine a reenvia quando o arquivo muda, como faz com o CLAUDE.md.
  on('prompt.context', async ($, e, next) => {
    const composto = await next(e)
    const ws = await workspaceAtual($)
    if (!ws.instalado || composto.instructionFiles === undefined) return composto
    const presentes = new Set(composto.instructionFiles.map(arquivo => arquivo.path))
    const novos = await arquivosDeMemoria($, ws, presentes)
    if (novos.length === 0) return composto
    return { ...composto, instructionFiles: [...composto.instructionFiles, ...novos] }
  })

  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const ran = await next(e)
    await aposEditar($, e.file_path, ran, comLinha).catch(() => undefined)
    return ran
  })

  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const ran = await next(e)
    await aposEditar($, e.file_path, ran, comLinha).catch(() => undefined)
    return ran
  })

  // Guarda: um comando git que apaga trabalho só roda com o sim do usuário.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    if (!protegerGit) return next(e)
    const perigo = PERIGOSOS.find(candidato => candidato.regra.test(e.command))
    if (perigo === undefined) return next(e)
    const ws = await workspaceGuardado($)
    if (ws === null || !ws.instalado) return next(e)

    // O "não" vem primeiro: um Enter apressado cancela em vez de apagar.
    const resposta = await $.ui.ask(
      `O Claude quer rodar ${perigo.nome}. Isso ${perigo.efeito}. Não tem volta. Pode rodar?`,
      { header: 'MAZYOS', options: [NAO, SIM] },
    )
    if (resposta !== SIM) {
      return {
        deny: `MazyOS: a pessoa disse não a ${perigo.nome}. Explique em palavras simples o que ele faria e proponha um caminho que não perca trabalho.`,
      }
    }
    return next(e)
  }).catch(($, e, next) =>
    next.called
      ? next(e)
      : {
          deny: 'MazyOS: não deu pra confirmar com a pessoa um comando git que apaga trabalho, então ele não rodou. Peça confirmação explícita antes de tentar de novo.',
        },
  )

  // A linha que anima enquanto o turno roda: numa OS, o número e o serviço
  // ("OS 048 montando o carrossel…"); numa conversa solta, uma palavra em
  // português pelo que o turno faz. O tempo e os tokens continuam do engine.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    try {
      if (e.surface !== 'terminal' || e.props.message !== null) return next(e)
      const ws = await workspaceGuardado($)
      if (ws === null || !ws.instalado) return next(e)
      const o = await lerOficina($)
      // A OS deste turno: uma anterior que ainda espera os ajudantes não fala por uma conversa nova.
      const turnId = o.turno?.turnId
      const os = turnId !== undefined ? o.ordens.find(candidata => candidata.turnId === turnId) : undefined
      const word = os?.desfecho === 'bancada' ? `${textoDaOS(os.numero)} ${verboDe(os).fazendo}` : palavraDaConversa(e.props.mode)
      return next({ ...e, props: { ...e.props, word } })
    } catch {
      return next(e)
    }
  })

  // A linha que fecha o turno ("Baked for 31s") vira a chamada da OS: o
  // aparelho em miniatura, o estado em palavra e o que saiu. Casa sem
  // adivinhar: a primeira linha nova depois de uma OS fechada é a dela, e fica
  // dela (reconhecida pela palavra e pela duração que o engine sorteou pra
  // ela). As outras linhas, numa pasta da oficina, dizem em português só o que
  // elas mesmas carregam: quanto o turno levou. Enquanto uma OS está na
  // bancada, a linha que aparecer fica como o engine desenha, até se saber de quem é.
  on('ui.render', { component: 'TurnDuration' }, async ($, e, next) => {
    try {
      if (e.surface !== 'terminal') return next(e)
      const ws = await workspaceGuardado($)
      if (ws === null || !ws.instalado || e.props.isExpanded === true || e.props.waitingFor !== undefined) {
        return next(e)
      }
      const o = await lerOficina($)
      const linha = `${e.props.word}|${e.props.durationMs}`
      let turnId = linhasDeFim.get(linha)
      if (turnId === undefined && aguardandoLinha !== null) {
        // Só uma OS já fechada leva a linha; conversa solta não tem OS.
        const esperado = aguardandoLinha
        if (o.ordens.some(os => os.turnId === esperado && os.desfecho !== 'bancada')) {
          turnId = esperado
          aguardandoLinha = null
          linhasDeFim.set(linha, turnId)
          // A oficina guarda poucas ordens; a memória das linhas também.
          if (linhasDeFim.size > 4 * ORDENS_GUARDADAS) linhasDeFim.delete(linhasDeFim.keys().next().value!)
        }
      }
      const { Text } = $.ui.resolve(e)
      const os = turnId !== undefined ? o.ordens.find(candidata => candidata.turnId === turnId) : undefined
      if (os !== undefined && os.desfecho !== 'bancada') {
        return linhaDeFim(Text, os, relogio(os.duracaoMs ?? e.props.durationMs))
      }
      if (os !== undefined || o.ordens.some(candidata => candidata.desfecho === 'bancada')) return next(e)
      return linhaDaConversa(Text, relogio(e.props.durationMs))
    } catch {
      return next(e)
    }
  })

  // A voz da oficina na linha de dicas, só quando a linha é a dica de repouso
  // do engine e nada mais (nenhum aviso, nenhuma pílula): aí ela troca a linha
  // inteira, em português. Em qualquer outro caso, a dica do engine fica intacta.
  on('ui.render', { component: 'PromptHint' }, async ($, e, next) => {
    try {
      if (e.surface !== 'terminal' || e.props.isDraft || e.props.isWorking) return next(e)
      if (e.props.hint.trim() !== DICA_DO_MOTOR || e.props.tail !== undefined) return next(e)
      const ws = await workspaceGuardado($)
      if (ws === null || !ws.instalado) return next(e)
      return next({ ...e, props: { ...e.props, hint: falaDaDica(await lerOficina($)) } })
    } catch {
      return next(e)
    }
  })

  // O tema do terminal decide a carcaça do aparelho e a cor do número; trocou, redesenha.
  on('config.set', { key: 'theme' }, async ($, e, next) => {
    const feito = await next(e)
    try {
      if (feito.deny === undefined) {
        tema = temaDe(feito.value ?? e.value)
        semCor = noColor || temaAnsi(feito.value ?? e.value)
        $.ui.invalidate('ui.render')
      }
    } catch {
      // o aparelho fica como estava
    }
    return feito
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PAINEL }, ($, e) =>
    desenharPainel($, e, { tema, semCor, comLinha }),
  )
}
