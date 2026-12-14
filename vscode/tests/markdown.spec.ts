// A leitura (webview/markdown.tsx): o conversor próprio de Markdown. Os blocos saem certos, o
// texto que ainda está chegando nunca mostra marca crua, e o React monta elementos (nunca HTML).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// a ponte fala com o editor (ou com o mock do navegador): aqui não há nenhum dos dois
vi.mock('../webview/ponte', () => ({
  enviar: () => undefined,
  aoReceber: () => () => undefined,
  lerGuardado: <T,>(_chave: string, padrao: T) => padrao,
  guardar: () => undefined,
  podarGuardado: () => undefined,
  emPreVisualizacao: true,
}))

// O módulo é .tsx da webview (outro tsconfig, com JSX): carregado pelo vitest em tempo de
// execução, com a forma que o teste usa declarada aqui.
type Bloco = { t: string; [campo: string]: unknown }
type Leitura = {
  analisar: (fonte: string) => Bloco[]
  semPontaCrua: (fonte: string) => string
  textoPlano: (fonte: string) => string
  caminhoDaPasta: (caminho: string) => boolean
  inline: (texto: string, chave?: string) => unknown[]
  Markdown: (props: { fonte: string; escrevendo?: boolean; compacto?: boolean }) => unknown
}

const ALVO = '../webview/markdown.tsx'
let m: Leitura
beforeAll(async () => {
  m = (await import(/* @vite-ignore */ ALVO)) as Leitura
})

const html = (fonte: string, escrevendo = false): string =>
  renderToStaticMarkup(createElement(m.Markdown as never, { fonte, escrevendo }))
/** A marcação sem os desenhos da casa (os <svg> dos ícones são nossos, não do texto). */
const semIcones = (saida: string): string => saida.replace(/<svg\b[\s\S]*?<\/svg>/g, '')
/** Só o texto que aparece. */
const textoVisivel = (saida: string): string => semIcones(saida).replace(/<[^>]+>/g, '')

describe('analisar: os blocos', () => {
  it('título, parágrafo, lista numerada (com o número de início), citação, regra e código', () => {
    const blocos = m.analisar('## Carrossel\n\nMontei os slides.\n\n3. três\n4. quatro\n\n> Marta, você tem razão.\n\n---\n\n```js\nconst a = 1\n```')
    expect(blocos.map((b) => b.t)).toEqual(['titulo', 'paragrafo', 'lista', 'citacao', 'regra', 'codigo'])
    expect(blocos[0]).toMatchObject({ nivel: 2, texto: 'Carrossel' })
    expect(blocos[2]).toMatchObject({ ordenada: true, inicio: 3 })
    expect(blocos[5]).toMatchObject({ lingua: 'js', texto: 'const a = 1' })
  })

  it('tabela com cabeçalho e alinhamento', () => {
    const [tabela] = m.analisar('| Campanha | Custo |\n|:--|--:|\n| Bolo | R$ 40 |')
    expect(tabela).toMatchObject({ t: 'tabela', cabecalho: ['Campanha', 'Custo'], alinhamentos: ['left', 'right'], linhas: [['Bolo', 'R$ 40']] })
  })

  it('tolera a cerca de código sem fechar (a resposta ainda chegando)', () => {
    const blocos = m.analisar('Segue:\n\n```\nlinha 1')
    expect(blocos.at(-1)).toMatchObject({ t: 'codigo', texto: 'linha 1' })
  })
})

describe('semPontaCrua: o que chega nunca mostra marca crua', () => {
  it('uma marca de bloco sozinha na última linha some até vir o texto', () => {
    expect(m.semPontaCrua('Pronto.\n\n## ').trimEnd()).toBe('Pronto.')
    expect(m.semPontaCrua('Itens:\n- ').trimEnd()).toBe('Itens:')
    expect(m.semPontaCrua('Passos:\n1.').trimEnd()).toBe('Passos:')
  })

  it('o negrito aberto fecha colado na última palavra', () => {
    expect(m.semPontaCrua('Isso é **importan')).toBe('Isso é **importan**')
    expect(m.semPontaCrua('Isso é **importante ')).toBe('Isso é **importante** ')
  })

  it('o código em linha aberto fecha; dentro de uma cerca aberta, nada muda', () => {
    expect(m.semPontaCrua('Roda `npm run')).toBe('Roda `npm run`')
    expect(m.semPontaCrua('```\nconst a = **b')).toBe('```\nconst a = **b')
  })
})

describe('Markdown: o que vai pra tela', () => {
  it('monta elementos: texto com < e > sai escapado, nunca como HTML', () => {
    const saida = html('Um <script>alert(1)</script> no meio')
    expect(saida).not.toContain('<script>')
    expect(saida).toContain('&lt;script&gt;')
  })

  it('negrito, itálico e código em linha viram as tags certas', () => {
    const saida = html('**forte**, *leve* e `codigo`')
    expect(saida).toContain('<strong>forte</strong>')
    expect(saida).toContain('<em>leve</em>')
    expect(saida).toContain('<code>codigo</code>')
  })

  it('é português do Brasil, e enquanto chega o texto marca que está escrevendo', () => {
    expect(html('Oi.')).toContain('lang="pt-BR"')
    expect(html('Oi, tô escrevendo **agor', true)).toContain('data-escrevendo="true"')
    expect(html('Oi, tô escrevendo **agor', true)).not.toContain('**')
  })

  it('textoPlano tira as marcas (é o que vai pra área de transferência)', () => {
    expect(m.textoPlano('**Marta**, [veja](https://exemplo.com) o `slides.html`')).toBe('Marta, veja o slides.html')
  })
})

describe('o fim da resposta: nenhum sinal solto', () => {
  it('entregue, não sobra traço nem cabeçote no fim do texto', () => {
    for (const fonte of ['Se quiser, troco a capa por uma foto do forno.', '- um\n- dois', '```\nnpm test\n```', '| a | b |\n|---|---|\n| 1 | 2 |']) {
      const saida = html(fonte)
      expect(saida).not.toContain('mz-md-fim')
      expect(saida).not.toContain('mz-cabecote')
      expect(saida).not.toContain('mz-md-ponta')
    }
  })

  it('chegando, o cabeçote fica no fim do texto (e sai numa linha própria depois de código ou tabela)', () => {
    expect(html('Montei os slides e', true)).toMatch(/slides e<span class="mz-cabecote mz-md-cabecote"/)
    expect(html('Roda isto:\n\n```\nnpm test', true)).toContain('<p class="mz-md-ponta"><span class="mz-cabecote mz-md-cabecote"')
  })
})

describe('segurança: o que não é da web nem da pasta não vira link', () => {
  it('javascript:, data:, vbscript: e file: ficam só texto, sem <a>', () => {
    for (const href of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html;base64,PHNjcmlwdD4=', 'vbscript:msgbox(1)', 'file:///etc/passwd']) {
      const saida = html(`Abre [o painel](${href}) agora.`)
      expect(saida, href).not.toContain('<a')
      expect(saida, href).toContain('o painel')
      expect(saida, href).not.toMatch(/href="(?:javascript|data|vbscript|file):/i)
    }
  })

  it('link da web abre fora; mailto também; o href é escapado pelo React', () => {
    expect(html('[painel](https://ads.google.com/x)')).toContain('href="https://ads.google.com/x"')
    expect(html('[escreve](mailto:ana@exemplo.com)')).toContain('href="mailto:ana@exemplo.com"')
    const injecao = html('[x](https://a.com/"onmouseover="alert(1))')
    expect(injecao).not.toContain('onmouseover="alert')
  })

  it('HTML dentro de link, código, citação e tabela sai escapado', () => {
    const saida = html('[<img src=x onerror=alert(1)>](https://a.com)\n\n`<b>`\n\n> <script>x</script>\n\n| <i>a</i> | b |\n|---|---|\n| <svg onload=1> | 2 |')
    expect(semIcones(saida)).not.toMatch(/<(img|b|script|i|svg)[\s>]/)
    expect(saida).toContain('&lt;script&gt;')
  })

  it('caminho fora da pasta do negócio não vira etiqueta nem link', () => {
    expect(m.caminhoDaPasta('saidas/carrossel/legenda.md')).toBe(true)
    expect(m.caminhoDaPasta('./saidas/x.md')).toBe(true)
    for (const fora of ['../financeiro/extrato.csv', 'saidas/../../segredo.md', '/etc/passwd', '~/Downloads/cartao.pdf', 'C:\\Users\\ana\\x.md', '\\\\servidor\\x.md', 'javascript:x.md']) {
      expect(m.caminhoDaPasta(fora), fora).toBe(false)
    }
    const saida = html('Veja `../financeiro/extrato.csv`, `/Users/ana/cartao.pdf`, ../dados/x.csv e [o extrato](../financeiro/extrato.csv).')
    expect(saida).not.toContain('mz-md-arquivo')
    expect(saida).not.toContain('<a')
    expect(saida).toContain('<code>../financeiro/extrato.csv</code>')
  })

  it('caminho da pasta vira a etiqueta que abre o arquivo; pasta vira a etiqueta da pasta', () => {
    const saida = html('A legenda tá em `saidas/carrossel/legenda.md` e os slides em `saidas/carrossel/`.')
    expect(saida.match(/class="mz-md-arquivo"/g)?.length).toBe(2)
    expect(saida).toContain('title="Abrir o arquivo saidas/carrossel/legenda.md"')
    expect(saida).toContain('title="Abrir a pasta saidas/carrossel/"')
  })

  it('comando com caminho dentro é código, não etiqueta', () => {
    expect(html('Roda `python3 scripts/somar.py`')).toContain('<code>python3 scripts/somar.py</code>')
  })

  it('imagem da web não é baixada: vira link que diz que é imagem; data: e caminho de fora não viram nada', () => {
    const web = html('![Foto do forno](https://exemplo.com/forno.jpg)')
    expect(web).not.toContain('<img')
    expect(web).toContain('href="https://exemplo.com/forno.jpg"')
    expect(textoVisivel(web)).toContain('Foto do forno')
    for (const src of ['data:image/png;base64,AAAA', 'javascript:alert(1)', '../fora/foto.png', '/etc/foto.png']) {
      const saida = html(`![foto](${src})`)
      expect(saida, src).not.toContain('<img')
      expect(saida, src).not.toContain('<a')
    }
  })
})

describe('o que é largo rola pro lado e diz', () => {
  it('o bloco de código tem o poço que rola, o pre focável com o nome e o copiar', () => {
    const saida = html('```bash\npython3 scripts/somar.py dados/google-ads/outubro.csv --saida saidas/relatorio.md\n```')
    expect(saida).toContain('class="mz-md-codigo-poco"')
    expect(saida).toMatch(/<pre tabindex="0" aria-label="Código em bash\. Linha comprida rola pro lado com as setas\.">/)
    expect(saida).toContain('aria-label="Copiar o código"')
    expect(saida).toContain('class="mz-md-mais"')
  })

  it('o bloco de texto (sem linguagem) quebra a linha: sem aviso de rolar, copia como texto', () => {
    for (const fonte of ['```\nExame de vista, ajuste de armação e lente pronta em 3 dias\n```', '```texto\nUma frase pra plaquinha\n```']) {
      const saida = html(fonte)
      expect(saida, fonte).toContain('data-prosa="true"')
      expect(saida, fonte).not.toContain('class="mz-md-mais"')
      expect(saida, fonte).not.toContain('rola pro lado')
      expect(saida, fonte).toContain('aria-label="Copiar o texto"')
    }
    // código de verdade continua rolando
    expect(html('```bash\nls\n```')).not.toContain('data-prosa')
  })

  it('os títulos da resposta ficam abaixo das seções do console (h2): # vira h3, e o tamanho vem do nível', () => {
    const saida = html('# Carrossel pronto\n\n## Os slides\n\n#### Detalhe\n\n###### Fundo')
    expect(saida).toContain('<h3 class="mz-md-t1">')
    expect(saida).toContain('<h4 class="mz-md-t2">')
    expect(saida).toContain('<h6 class="mz-md-t4">')
    expect(saida).toContain('<h6 class="mz-md-t6">')
    expect(saida).not.toMatch(/<h[12][ >]/)
  })

  it('a tabela fica numa região focável com o número de colunas, e a nota de transbordo existe', () => {
    const saida = html('| a | b | c |\n|---|---|---|\n| 1 | 2 | 3 |')
    expect(saida).toContain('role="region" aria-label="Tabela de 3 colunas. Se não couber, rola pro lado com as setas."')
    expect(saida).toContain('tabindex="0"')
    expect(saida).toContain('Tem mais colunas (3 ao todo): rola pro lado')
  })

  it('número de relatório alinha à direita; a última linha em negrito fecha a tabela', () => {
    const saida = html('| Campanha | Gasto |\n|---|---|\n| Bolo | R$ 840,00 |\n| **Total** | **R$ 1.946,80** |')
    expect(saida).toContain('data-num="true"')
    expect(saida).toContain('data-total="true"')
  })

  it('a pausa (---) é uma gravação: um hr, não três segmentos', () => {
    expect(html('um\n\n---\n\ndois')).toContain('<hr class="mz-md-regra"/>')
  })
})
