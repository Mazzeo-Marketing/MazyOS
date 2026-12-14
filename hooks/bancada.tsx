// As peças do painel da oficina (o Pane do /mazyos), no terminal e nas
// superfícies gráficas:
//
//   o aparelho      o LEITOR DE OS: o número em sete segmentos no vidro, a frase do
//                   que está acontecendo, o rastro dos passos, a brasa sob o vidro e
//                   os contadores mecânicos (passo e peças) na carcaça
//   o quadro de OS  a régua com ganchos e um chaveiro por OS: o número e o verbo
//   a plaqueta      abrir OS: a chapa rebitada com o negócio, a próxima OS, o foco
//                   e a planta da casa; recolhida enquanto o aparelho manda
//   a porta         a porta de enrolar fechada, na pasta sem MazyOS
//
// Em cada momento uma peça manda: livre, a plaqueta; na bancada e na chamada, o
// aparelho.

import type { Elements, EngineInterface, RenderChildren, RenderInput } from 'claude-code'

import type { MazyosArquivo, MazyosOS, MazyosWorkspace } from '../types'
import {
  APAGADO,
  DIGITO_PARADO,
  DIGITO_LINHAS,
  LARANJA,
  LARGURA_APARELHO_LADO,
  LED,
  NANQUIM,
  SVG_ALTURA,
  SVG_LARGURA,
  TINTA_VIDRO,
  TINTA_VIDRO_FRACA,
  VIDRO,
  APARELHO_COLUNAS,
  carcacaDe,
  celulasDaPorta,
  celulasDoAparelho,
  corDoNumero,
  coresDoRastro,
  empacotar,
  misturar,
  aparelhoSvg,
} from './aparelho'
import type { Carcaca, Tema } from './aparelho'
import { chipDaOS, fimDe, recarregar } from './letreiro'
import { lerOficina, luzDe, momento, workspaceGuardado } from './oficina'
import { caber, completarAte, equilibrar, larguraDe, linhasEquilibradas, quebrar, semPartir } from './regua'
import {
  CONVITE,
  CONVITE_NOTA,
  ESTADO,
  NOME,
  OFICINA_FECHADA,
  SEM_FOCO,
  cartaz,
  comoParou,
  contagem,
  entrega,
  estadoDaFolha,
  explicacaoDaPane,
  frase,
  nomeDoNegocio,
  numeroDaOS,
  numeroSeguinte,
  palavraDoChaveiro,
  pecasProntas,
  relogio,
  textoDaOS,
  verboDe,
} from './voz'

export const PAINEL = 'mazyos'

/** Folha da planta desenhada é estado: o verde do tema. */
const OK = 'success'

/** A coluna de leitura: num painel largo, a composição para aqui e não estica até a borda. */
const LARGURA_MAXIMA = 64
/** A largura que o painel pede ao encaixar do lado da conversa. */
const LARGURA_DOCA = 50
/** A partir daqui a serigrafia LEITOR DE OS cabe na carcaça, longe dos contadores. */
const LARGURA_SERIGRAFIA = 46

/** O que o painel pede pra abrir: a largura na doca e, acima do prompt, a altura da versão compacta. */
export function abertura(ws: MazyosWorkspace) {
  return { id: PAINEL, title: 'MAZYOS', columns: LARGURA_DOCA, rows: ws.instalado ? 4 : 3 }
}

type Acao = {
  chave: string
  rotulo: string
  tecla: string
  fazer: () => unknown
  primaria?: boolean
  discreta?: boolean
}

type Frase = { texto: string; cor: string; forte?: boolean }

/** A brasa sob o vidro em trechos: fria nas pontas, quente no meio. Lê como calor, não como barra de progresso. */
function brasa(carcaca: Carcaca, largura: number): { cor: string; largura: number }[] {
  const trechos = Math.min(9, largura)
  const saida: { cor: string; largura: number }[] = []
  let usado = 0
  for (let i = 0; i < trechos; i++) {
    const ate = Math.round(((i + 1) * largura) / trechos)
    const meio = (i + 0.5) / trechos - 0.5
    const calor = Math.max(0, 1 - Math.abs(meio) * 2) ** 1.4
    saida.push({ cor: misturar(carcaca.corpo, carcaca.brasa, calor), largura: ate - usado })
    usado = ate
  }
  return saida
}

/** As frases do vidro: o estado na luz do LED, o serviço, e o que mais importa agora. */
function frasesDoVidro(os: MazyosOS): Frase[] {
  const luz = LED[luzDe(os)]
  const verbo = verboDe(os)
  const quanto = os.duracaoMs !== null ? `em ${relogio(os.duracaoMs)}` : ''
  if (os.desfecho === 'bancada') {
    return [
      { texto: '● Na bancada', cor: luz, forte: true },
      { texto: frase(verbo.fazendo), cor: TINTA_VIDRO, forte: true },
      { texto: 'no motor Claude', cor: TINTA_VIDRO_FRACA },
    ]
  }
  if (os.desfecho === 'esperando') {
    return [
      { texto: '● Esperando', cor: luz, forte: true },
      { texto: 'a sua resposta', cor: TINTA_VIDRO, forte: true },
      { texto: frase(verbo.fazendo), cor: TINTA_VIDRO_FRACA },
    ]
  }
  if (os.desfecho === 'pronto') {
    return [
      { texto: '● Pronto, pode buscar', cor: luz, forte: true },
      { texto: `${textoDaOS(os.numero)} tá pronta.`, cor: TINTA_VIDRO, forte: true },
      { texto: frase(verbo.fez), cor: TINTA_VIDRO },
      { texto: quanto, cor: TINTA_VIDRO_FRACA },
    ]
  }
  if (os.desfecho === 'pane') {
    return [
      { texto: '● Deu pane', cor: luz, forte: true },
      { texto: frase(verbo.fazendo), cor: TINTA_VIDRO, forte: true },
      { texto: `${explicacaoDaPane(os)}.`, cor: TINTA_VIDRO },
      { texto: quanto, cor: TINTA_VIDRO_FRACA },
    ]
  }
  if (os.motivo === 'usuario') {
    return [
      { texto: '● Parada por você', cor: luz, forte: true },
      { texto: frase(verbo.fazendo), cor: TINTA_VIDRO, forte: true },
      { texto: quanto, cor: TINTA_VIDRO_FRACA },
    ]
  }
  return [
    { texto: '● Parada', cor: luz, forte: true },
    { texto: frase(verbo.fazendo), cor: TINTA_VIDRO, forte: true },
    { texto: comoParou(os), cor: TINTA_VIDRO },
  ]
}

/**
 * A linha de baixo do vidro: na bancada, o rastro e o passo de agora; nos
 * outros estados, a fala do mestre. `comEntrega`: no pronto, a linha diz as
 * peças (acima do prompt, a primeira linha já diz).
 */
function rodapeDoVidro(os: MazyosOS, comEntrega = true): { rastro: boolean; texto: string } {
  if (os.desfecho === 'bancada') return { rastro: true, texto: os.passo ?? 'abrindo a OS' }
  if (os.desfecho === 'esperando') return { rastro: false, texto: 'Responde no campo de baixo pra continuar.' }
  if (os.desfecho === 'pronto') {
    const pecas = comEntrega ? entrega(os.arquivos) : null
    return { rastro: false, texto: pecas !== null ? `Peças prontas: ${pecas}` : 'Mais algum ajuste? É só dizer.' }
  }
  if (os.desfecho === 'pane') return { rastro: false, texto: 'Explica de novo e o Mazy abre outra OS.' }
  return { rastro: false, texto: 'O que já saiu da bancada continua na pasta.' }
}

export async function desenharPainel(
  $: EngineInterface,
  e: RenderInput<'Pane'>,
  { tema, semCor, comLinha }: { tema: Tema; semCor: boolean; comLinha: boolean },
) {
  const { Box, Text, Button } = $.ui.resolve(e)
  const ws = await workspaceGuardado($)
  const o = await lerOficina($)
  const agora = await $.clock.now()
  const m = momento(o, agora)
  const preencher = (texto: string) => () => $.prompt.fill({ text: texto, mode: 'replace' })

  // O terminal desenha em células e fonte fixa; desktop, VS Code e celular, em
  // fonte proporcional com tamanhos de texto. Cada um recebe a sua composição.
  const terminal = e.surface === 'terminal'
  const largura = Math.max(20, e.props.bodyColumns)
  /** A largura da composição: a do painel, até a coluna de leitura. */
  const L = Math.min(largura, LARGURA_MAXIMA)
  const compacto = terminal && e.props.placement === 'inline'
  const focado = e.props.isFocused
  /** Relê a pasta: pra quando a pessoa mexeu nos arquivos por fora. Discreto, no fim da fila. */
  const releitura: Acao = {
    chave: 'recarregar',
    rotulo: 'Conferir a pasta',
    tecla: 'r',
    discreta: true,
    fazer: () => recarregar($, comLinha),
  }
  /** Texto corrido: no terminal, quebrado em linhas equilibradas; nas outras, a superfície quebra. */
  const texto = (corrido: string, colunas: number) => (terminal ? equilibrar(corrido, colunas) : corrido)

  /** A tecla principal no terminal: laranja da marca com tinta por cima. */
  const tecla = (rotulo: string) => (
    <Text backgroundColor={LARANJA} color={NANQUIM} weight="bold">
      {` ${rotulo} `}
    </Text>
  )

  /** Os botões no jeito de cada superfície. No terminal, com o teclado no painel, cada um mostra a tecla. */
  const botoes = (acoes: Acao[]) => (
    <Box flexDirection="row" columnGap={2} rowGap={0} flexWrap="wrap">
      {acoes.map(acao => {
        const principal = acao.primaria === true
        if (!terminal) {
          return (
            <Button
              key={acao.chave}
              label={acao.rotulo}
              hotkey={acao.tecla}
              variant={principal ? 'primary' : undefined}
              dimColor={acao.discreta}
              onPress={acao.fazer}
            />
          )
        }
        if (principal) {
          return (
            <Button
              key={acao.chave}
              label={acao.rotulo}
              plain
              variant="primary"
              hotkey={focado ? acao.tecla : undefined}
              onPress={acao.fazer}
            >
              {tecla(acao.rotulo)}
            </Button>
          )
        }
        return (
          <Button
            key={acao.chave}
            plain
            label={acao.rotulo}
            hotkey={focado ? acao.tecla : undefined}
            dimColor={acao.discreta}
            onPress={acao.fazer}
          />
        )
      })}
    </Box>
  )

  /**
   * Dicas de teclado, só no terminal: como pegar o teclado e como devolver.
   * Tudo em uma linha, sem reticências: numa coluna estreita a dica encurta.
   */
  const rodape = () => {
    if (!terminal || compacto) return null
    const [atalho, resto] = focado
      ? ['esc', ' volta pra conversa']
      : L >= 41
        ? ['ctrl+x tab', ' pra usar o painel pelo teclado']
        : ['ctrl+x tab', ' usa o teclado']
    const reabrir = ' · /mazyos reabre'
    const cabeReabrir = atalho.length + resto.length + reabrir.length <= L
    return (
      <Text>
        {atalho}
        <Text dimColor>
          {resto}
          {cabeReabrir ? reabrir : ''}
        </Text>
      </Text>
    )
  }

  // -------------------------------------------------------------------------
  // A pasta sem MazyOS: a oficina fechada, a porta de enrolar abaixada.
  // -------------------------------------------------------------------------
  if (ws === null || !ws.instalado) {
    const acoes: Acao[] = [
      {
        chave: 'instalar',
        rotulo: 'Abrir a oficina',
        tecla: 'i',
        primaria: true,
        fazer: preencher('/mazyos:instalar'),
      },
      releitura,
    ]
    if (compacto) {
      return (
        <Box flexDirection="column" gap={1}>
          <Text wrap="wrap">
            <Text weight="bold">{OFICINA_FECHADA}</Text>
            <Text dimColor> Esta pasta ainda não tem o MazyOS.</Text>
          </Text>
          {botoes(acoes)}
        </Box>
      )
    }
    if (e.surface !== 'terminal') {
      const { Svg } = $.ui.resolve(e)
      return (
        <Box flexDirection="column" gap="md">
          <Svg
            source={aparelhoSvg('---', LED.cinza)}
            alt="Leitor de OS apagado: a oficina está fechada"
            width={SVG_LARGURA}
            height={SVG_ALTURA}
          />
          <Text weight="bold" size="title" wrap="wrap">
            {OFICINA_FECHADA}
          </Text>
          <Text wrap="wrap">{CONVITE}</Text>
          {botoes(acoes)}
          <Text dimColor size="footnote" wrap="wrap">
            {CONVITE_NOTA}
          </Text>
        </Box>
      )
    }
    const { Raster } = $.ui.resolve(e)
    return (
      <Box flexDirection="column" gap={1}>
        {!semCor && <Raster key="porta" columns={L} rows={5} cells={empacotar(celulasDaPorta(L))} />}
        <Box flexDirection="column">
          <Text weight="bold">{OFICINA_FECHADA}</Text>
          <Text dimColor wrap="wrap">
            {texto(CONVITE, L)}
          </Text>
        </Box>
        {botoes(acoes)}
        <Text dimColor wrap="wrap">
          {texto(CONVITE_NOTA, L)}
        </Text>
        {rodape()}
      </Box>
    )
  }

  // -------------------------------------------------------------------------
  // A pasta com MazyOS: a oficina aberta.
  // -------------------------------------------------------------------------
  const nome = cartaz(nomeDoNegocio(ws))
  const { cheios, total } = contagem(ws)
  const emBranco = cheios === 0
  const proxima = numeroSeguinte(o.ultima)
  const acoes: Acao[] = [
    {
      chave: 'abrir',
      rotulo: 'Abrir o dia',
      tecla: 'a',
      primaria: !emBranco,
      fazer: preencher('/mazyos:abrir'),
    },
    {
      chave: 'atualizar',
      rotulo: emBranco ? 'Desenhar a planta' : 'Atualizar a planta',
      tecla: 'm',
      primaria: emBranco,
      fazer: preencher('/mazyos:atualizar'),
    },
    { chave: 'salvar', rotulo: 'Salvar no GitHub', tecla: 's', fazer: preencher('/mazyos:salvar') },
    releitura,
  ]
  // Com a planta em branco, a tecla principal é desenhá-la: vem primeiro.
  if (emBranco) acoes.unshift(acoes.splice(1, 1)[0]!)

  // -------------------------------------------------------------------------
  // Superfícies gráficas: o aparelho em SVG, a plaqueta em texto.
  // -------------------------------------------------------------------------
  if (e.surface !== 'terminal') {
    const { Svg } = $.ui.resolve(e)
    const os = m.tipo === 'livre' ? undefined : m.os
    const frases = os !== undefined ? frasesDoVidro(os) : []
    return (
      <Box flexDirection="column" gap="md">
        <Box gap="sm" alignItems="center">
          <Svg
            source={aparelhoSvg(os !== undefined ? numeroDaOS(os.numero) : '---', os !== undefined ? LED[luzDe(os)] : LED.cinza)}
            alt={os !== undefined ? `${textoDaOS(os.numero)}, ${ESTADO[os.desfecho]}` : `Livre. Próxima: ${textoDaOS(proxima)}`}
            width={SVG_LARGURA}
            height={SVG_ALTURA}
          />
          <Box flexDirection="column">
            {os !== undefined ? (
              frases.slice(0, 3).map((linha, i) => (
                <Text key={`v${i}`} weight={linha.forte ? 'bold' : undefined} size={i === 0 ? 'caption' : undefined}>
                  {linha.texto.replace(/^● /, '')}
                </Text>
              ))
            ) : (
              <Text dimColor>{`Livre. Próxima: ${textoDaOS(proxima)}`}</Text>
            )}
          </Box>
        </Box>
        <Box flexDirection="column" gap="xs">
          <Text weight="bold" size="title" wrap="wrap">
            {nome}
          </Text>
          {ws.negocio !== null && (
            <Text dimColor size="footnote" wrap="wrap">
              {frase(ws.negocio)}
            </Text>
          )}
        </Box>
        <Box flexDirection="column" gap="xs">
          <Text dimColor size="caption">
            Foco do negócio
          </Text>
          <Text wrap="wrap">{ws.foco ?? SEM_FOCO}</Text>
        </Box>
        <Box flexDirection="column" gap="xs">
          <Text dimColor size="caption">{`Planta da casa, ${cheios} de ${total} folhas`}</Text>
          {ws.arquivos.map(arquivo => (
            <Text key={arquivo.chave} dimColor={!arquivo.preenchido} size="footnote">
              {`${NOME[arquivo.chave]}: ${estadoDaFolha(arquivo, agora)}`}
            </Text>
          ))}
        </Box>
        {m.tipo !== 'bancada' && botoes(acoes)}
      </Box>
    )
  }

  const { Raster } = $.ui.resolve(e)
  const carcaca = carcacaDe(tema)
  /** O tamanho do vidro dentro da carcaça (uma coluna de carcaça de cada lado). */
  const vidro = L - 2

  /**
   * As abas da carcaça: o fio de luz em cima e o pé na sombra, em meio-bloco.
   * Sem cor, um meio-bloco na cor do texto seria uma barra cheia: vira um fio.
   */
  const aba = (lado: 'cima' | 'baixo') =>
    semCor ? (
      <Text key={`aba-${lado}`} dimColor>
        {'─'.repeat(L)}
      </Text>
    ) : (
      <Text key={`aba-${lado}`} color={lado === 'cima' ? carcaca.luz : carcaca.pe}>
        {(lado === 'cima' ? '▄' : '▀').repeat(L)}
      </Text>
    )

  /** O rastro dos passos, a mais nova à direita, e o passo de agora; sem cor, o cabeçote. */
  const rastroEPasso = (os: MazyosOS, passo: string, colunas: number) => {
    const luz = LED[luzDe(os)]
    const cores = semCor ? [] : coresDoRastro(Math.max(1, os.passos), luz)
    const cabeca = semCor ? 2 : cores.length + 1
    return (
      <Text wrap="truncate-end" color={TINTA_VIDRO_FRACA}>
        {semCor ? <Text color={luz}>{'▌ '}</Text> : ''}
        {cores.map((corDaCelula, i) => (
          <Text key={`r${i}`} color={corDaCelula}>
            ■
          </Text>
        ))}
        {semCor ? '' : ' '}
        {caber(passo, Math.max(0, colunas - cabeca))}
      </Text>
    )
  }

  /** Os contadores mecânicos da carcaça: o passo e as peças, e a serigrafia do aparelho. */
  const contadores = (os: MazyosOS) => {
    const pecas = pecasProntas(os.arquivos).length
    const contador = (rotulo: string, valor: number) => (
      <Text color={carcaca.gravado}>
        {`${rotulo} `}
        <Text backgroundColor={VIDRO} color={valor > 0 ? TINTA_VIDRO : TINTA_VIDRO_FRACA} weight="bold">
          {` ${String(Math.min(valor, 99)).padStart(2, '0')} `}
        </Text>
      </Text>
    )
    return (
      <Box backgroundColor={semCor ? undefined : carcaca.corpo} paddingX={1} justifyContent="space-between" width={L}>
        <Text>
          {contador('PASSO', os.passos)}
          <Text color={carcaca.gravado}>{'  '}</Text>
          {contador('PEÇAS', pecas)}
        </Text>
        {L >= LARGURA_SERIGRAFIA ? <Text color={carcaca.gravado}>LEITOR DE OS</Text> : null}
      </Box>
    )
  }

  /**
   * O aparelho grande, protagonista na bancada e na chamada: a carcaça, o
   * vidro com o número e a frase, o rastro, a brasa e os contadores.
   */
  const aparelho = (os: MazyosOS) => {
    const lado = L >= LARGURA_APARELHO_LADO
    const interna = vidro - 2
    const colunaTexto = lado ? interna - APARELHO_COLUNAS - 2 : interna
    const frases = frasesDoVidro(os)
    const baixo = rodapeDoVidro(os)
    const naBancada = os.desfecho === 'bancada'
    return (
      <Box flexDirection="column" width={L}>
        {aba('cima')}
        <Box backgroundColor={semCor ? undefined : carcaca.corpo} paddingX={1} flexDirection="column" width={L}>
          <Box
            backgroundColor={VIDRO}
            paddingX={1}
            paddingTop={1}
            flexDirection={lado ? 'row' : 'column'}
            columnGap={2}
            rowGap={1}
            width={vidro}
          >
            <Box flexDirection="column" flexShrink={0}>
              <Text color={TINTA_VIDRO_FRACA} weight="bold">
                OS
              </Text>
              {semCor ? (
                // Sem cor, os segmentos apagados e os acesos seriam iguais: o número vai em texto.
                <Text key="numero" weight="bold">
                  {numeroDaOS(os.numero)}
                </Text>
              ) : (
                <Raster
                  key="aparelho"
                  columns={APARELHO_COLUNAS}
                  rows={DIGITO_LINHAS}
                  cells={empacotar(celulasDoAparelho(numeroDaOS(os.numero), luzDe(os) === 'cinza' ? DIGITO_PARADO : LED[luzDe(os)]))}
                />
              )}
            </Box>
            <Box flexDirection="column" width={colunaTexto}>
              {lado ? <Text> </Text> : null}
              {frases
                .filter(linha => linha.texto !== '')
                // Embaixo dos dígitos, no estreito, o vidro diz só o essencial: estado, serviço e o quê.
                .slice(0, lado ? 5 : 3)
                .map((linha, i) => (
                  <Text key={`f${i}`} color={linha.cor} weight={linha.forte ? 'bold' : undefined} wrap="truncate-end">
                    {caber(linha.texto, colunaTexto)}
                  </Text>
                ))}
            </Box>
          </Box>
          <Box backgroundColor={VIDRO} paddingX={1} paddingTop={1} width={vidro}>
            {baixo.rastro ? (
              rastroEPasso(os, baixo.texto, interna)
            ) : (
              <Text wrap="wrap" color={TINTA_VIDRO_FRACA}>
                {equilibrar(semPartir(baixo.texto, interna), interna)}
              </Text>
            )}
          </Box>
          {semCor ? null : (
            // A aba de baixo do vidro: a brasa, mais quente no meio, acesa enquanto a OS está na bancada.
            <Text key="brasa" color={VIDRO}>
              {(naBancada ? brasa(carcaca, vidro) : [{ cor: carcaca.corpo, largura: vidro }]).map((trecho, i) => (
                <Text key={`b${i}`} backgroundColor={trecho.cor}>
                  {'▀'.repeat(trecho.largura)}
                </Text>
              ))}
            </Text>
          )}
        </Box>
        {contadores(os)}
        {aba('baixo')}
      </Box>
    )
  }

  /** O aparelho em repouso: baixo, apagado, só a próxima OS. */
  const aparelhoLivre = () => (
    <Box flexDirection="column" width={L}>
      {aba('cima')}
      <Box backgroundColor={semCor ? undefined : carcaca.corpo} paddingX={1} width={L}>
        <Box backgroundColor={VIDRO} paddingX={1} justifyContent="space-between" width={vidro}>
          <Text color={TINTA_VIDRO_FRACA}>
            <Text color={APAGADO}>●</Text> Livre
          </Text>
          <Text color={TINTA_VIDRO_FRACA}>
            {L >= 34 ? 'Próxima: ' : ''}
            <Text color={TINTA_VIDRO} weight="bold">
              {textoDaOS(proxima)}
            </Text>
          </Text>
        </Box>
      </Box>
      {aba('baixo')}
    </Box>
  )

  /**
   * O quadro de OS: uma régua com um gancho por OS, e cada chaveiro pendurado
   * com o número no LED do estado e o verbo. O que não cabe sai inteiro, contado
   * no fim (+2), nunca cortado ao meio.
   */
  const quadro = (excluir: MazyosOS | undefined) => {
    const chaveiros = o.ordens.filter(os => os !== excluir && os.desfecho !== 'bancada')
    const cabem: MazyosOS[] = []
    let usado = 0
    for (const os of chaveiros) {
      const largo = 5 + 1 + larguraDe(palavraDoChaveiro(os))
      const mais = (cabem.length > 0 ? 3 : 0) + largo
      // Guarda lugar pro "+N" quando ainda sobra chaveiro.
      const resto = chaveiros.length - cabem.length - 1
      const batente = resto > 0 ? 3 + `+${resto}`.length : 0
      if (usado + mais + batente > L) break
      usado += mais
      cabem.push(os)
    }
    if (cabem.length === 0) return null
    const fora = chaveiros.length - cabem.length
    // A régua: um gancho (┬) sobre o meio do número de cada chaveiro.
    const regua = Array.from({ length: L }, () => '─')
    let x = 0
    for (const os of cabem) {
      regua[x + 2] = '┬'
      x += 5 + 1 + larguraDe(palavraDoChaveiro(os)) + 3
    }
    return (
      <Box flexDirection="column">
        <Text dimColor>{regua.join('')}</Text>
        <Box columnGap={3} flexWrap="nowrap">
          {cabem.map(os => (
            <Text key={`q${os.numero}-${os.turnId}`}>
              {chipDaOS(Text, os, false)}
              <Text dimColor>{` ${palavraDoChaveiro(os)}`}</Text>
            </Text>
          ))}
          {fora > 0 ? <Text dimColor>{`+${fora}`}</Text> : null}
        </Box>
      </Box>
    )
  }

  /**
   * A plaqueta de abrir OS: a chapa rebitada com o nome do negócio estampado e
   * o número da próxima OS, o foco e a planta da casa. Os rebites são os cantos.
   * Aberta quando a bancada está livre; recolhida (só o cabeçalho) quando o
   * aparelho manda.
   */
  const plaqueta = (aberta: boolean) => {
    const interna = L - 4
    // Na bancada e esperando, o que se escreve vai pra OS de agora: a próxima ainda não está à vista.
    const numero = m.tipo === 'bancada' || m.tipo === 'esperando' ? '' : textoDaOS(proxima)
    const larguraNome = numero === '' ? interna : Math.max(8, interna - larguraDe(numero) - 2)
    const linhasDoNome = quebrar(nome, larguraNome)
    const borda = (chave: string, fio: string) => (
      <Text key={chave}>
        <Text weight="bold">•</Text>
        <Text dimColor>{fio.repeat(L - 2)}</Text>
        <Text weight="bold">•</Text>
      </Text>
    )
    const chapa = (conteudo: RenderChildren, chave: string) => (
      <Text key={chave}>
        <Text dimColor>┃ </Text>
        {conteudo}
        <Text dimColor> ┃</Text>
      </Text>
    )
    const vazio = (chave: string) => chapa(' '.repeat(interna), chave)
    const corrido = (corpo: string, chave: string, apagado = false) =>
      linhasEquilibradas(corpo, interna).map((linha, i) =>
        chapa(<Text dimColor={apagado}>{completarAte(linha, interna)}</Text>, `${chave}${i}`),
      )
    const linhas: RenderChildren[] = [borda('topo', '━')]
    linhasDoNome.forEach((parte, i) => {
      const direita = i === 0 ? numero : ''
      linhas.push(
        chapa(
          <Text>
            <Text weight="bold">{parte}</Text>
            {' '.repeat(Math.max(0, interna - larguraDe(parte) - larguraDe(direita)))}
            <Text color={corDoNumero(tema)} weight="bold">
              {direita}
            </Text>
          </Text>,
          `nome${i}`,
        ),
      )
    })
    if (!aberta) {
      // Na bancada, o que se escreve não abre outra OS: o Claude lê junto com o que está fazendo.
      const [longo, curto] =
        m.tipo === 'bancada'
          ? ['O que escrever agora, o Claude lê em seguida', 'O Claude lê o que escrever']
          : m.tipo === 'esperando'
            ? [`Sua resposta continua a ${textoDaOS(m.os.numero)}`, 'Responde no campo de baixo']
            : ['Mais algum ajuste? Já pode dizer.', 'Mais algum ajuste?']
      const recado = larguraDe(longo) <= interna ? longo : caber(curto, interna)
      linhas.push(chapa(<Text dimColor>{completarAte(recado, interna)}</Text>, 'recado'))
      linhas.push(borda('pe', '━'))
      return <Box flexDirection="column">{linhas}</Box>
    }

    if (ws.negocio !== null) linhas.push(...corrido(frase(ws.negocio), 'negocio', true))
    linhas.push(vazio('v1'))
    linhas.push(chapa(<Text dimColor>{completarAte('Foco do negócio', interna)}</Text>, 'rotulo-foco'))
    linhas.push(...corrido(ws.foco ?? SEM_FOCO, 'foco', ws.foco === null))
    linhas.push(vazio('v2'))
    const rotuloPlanta = 'Planta da casa'
    const contaLonga = emBranco ? 'em branco' : `${cheios} de ${total} folhas`
    const conta =
      larguraDe(contaLonga) + larguraDe(rotuloPlanta) + 1 <= interna ? contaLonga : emBranco ? 'em branco' : `${cheios} de ${total}`
    linhas.push(
      chapa(
        <Text dimColor>{`${rotuloPlanta}${' '.repeat(Math.max(1, interna - larguraDe(rotuloPlanta) - larguraDe(conta)))}${conta}`}</Text>,
        'rotulo-planta',
      ),
    )
    // As folhas em duas colunas quando cabem; uma embaixo da outra, senão.
    const folha = (arquivo: MazyosArquivo, largo: number) => {
      const marca = arquivo.preenchido ? '■' : '□'
      const rotulo = caber(NOME[arquivo.chave], Math.max(1, largo - 3))
      return (
        <Text key={arquivo.chave}>
          <Text color={arquivo.preenchido ? OK : undefined} dimColor={!arquivo.preenchido}>
            {marca}
          </Text>
          <Text dimColor={!arquivo.preenchido}>{completarAte(` ${rotulo}`, largo - 1)}</Text>
        </Text>
      )
    }
    // O nome da folha é um só (o da extensão): duas colunas só quando todos cabem inteiros.
    const maisLongo = Math.max(...ws.arquivos.map(a => larguraDe(NOME[a.chave])))
    if (Math.floor(interna / 2) - 3 >= maisLongo) {
      const meia = Math.floor(interna / 2)
      for (let i = 0; i < ws.arquivos.length; i += 2) {
        const esquerda = ws.arquivos[i]!
        const direita = ws.arquivos[i + 1]
        linhas.push(
          chapa(
            <Text>
              {folha(esquerda, meia)}
              {direita !== undefined ? folha(direita, interna - meia) : ' '.repeat(interna - meia)}
            </Text>,
            `p${i}`,
          ),
        )
      }
    } else {
      ws.arquivos.forEach((arquivo, i) => linhas.push(chapa(folha(arquivo, interna), `p${i}`)))
    }
    linhas.push(borda('pe', '━'))
    return <Box flexDirection="column">{linhas}</Box>
  }

  /** A fala do mestre acima da plaqueta aberta. */
  const fala = () => {
    const pergunta = o.ordens.length === 0 ? 'Qual é o serviço?' : 'Mais algum ajuste?'
    const jeito = L >= 36 ? 'Fala do seu jeito. O Mazy abre a OS.' : 'Fala do seu jeito.'
    if (larguraDe(pergunta) + 1 + larguraDe(jeito) > L) {
      return (
        <Box flexDirection="column">
          <Text weight="bold">{pergunta}</Text>
          <Text dimColor>{jeito}</Text>
        </Box>
      )
    }
    return (
      <Text>
        <Text weight="bold">{pergunta}</Text>
        <Text dimColor>{` ${jeito}`}</Text>
      </Text>
    )
  }

  // Acima do prompt, num terminal sem tela cheia: o essencial em poucas linhas.
  if (compacto) {
    if (m.tipo === 'livre') {
      const proximaOS = ` · Livre. Próxima: ${textoDaOS(proxima)}`
      return (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="column">
            <Text wrap="truncate-end">
              <Text weight="bold">{caber(nome, largura)}</Text>
              <Text dimColor>{caber(proximaOS, Math.max(0, largura - larguraDe(nome)))}</Text>
            </Text>
            <Text wrap="truncate-end">
              <Text dimColor>Foco do negócio: </Text>
              {caber(ws.foco ?? SEM_FOCO, largura - larguraDe('Foco do negócio: '))}
            </Text>
          </Box>
          {botoes(acoes)}
        </Box>
      )
    }
    const os = m.os
    const baixo = rodapeDoVidro(os, false)
    // Uma vez o número (o aparelho em miniatura), e depois o que houve: o verbo, o tempo e as peças.
    const fim = fimDe(os, relogio(os.duracaoMs ?? 0))
    const estado = ` ${fim.estado}`
    const detalhe = fim.detalhe !== '' ? ` · ${fim.detalhe}` : ''
    const chip = larguraDe(` OS ${numeroDaOS(os.numero)} `)
    return (
      <Box flexDirection="column">
        <Text wrap="truncate-end">
          {chipDaOS(Text, os)}
          <Text weight="bold">{caber(estado, largura - chip)}</Text>
          <Text dimColor>{caber(detalhe, Math.max(0, largura - chip - larguraDe(estado)))}</Text>
        </Text>
        {baixo.rastro ? (
          rastroEPasso(os, baixo.texto, largura)
        ) : (
          <Text wrap="truncate-end" dimColor>
            {caber(baixo.texto, largura)}
          </Text>
        )}
      </Box>
    )
  }

  if (m.tipo === 'bancada') {
    return (
      <Box flexDirection="column" gap={1}>
        {aparelho(m.os)}
        {quadro(m.os)}
        {plaqueta(false)}
        {rodape()}
      </Box>
    )
  }

  if (m.tipo === 'chamada' || m.tipo === 'esperando') {
    return (
      <Box flexDirection="column" gap={1}>
        {aparelho(m.os)}
        {quadro(m.os)}
        {plaqueta(false)}
        {botoes(acoes)}
        {rodape()}
      </Box>
    )
  }

  return (
    <Box flexDirection="column" gap={1}>
      {aparelhoLivre()}
      {quadro(undefined)}
      {fala()}
      {plaqueta(true)}
      {botoes(acoes)}
      {rodape()}
    </Box>
  )
}
