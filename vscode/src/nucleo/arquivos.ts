// Abrir o que foi entregue, sem `vscode`: o caminho tem de ficar dentro da pasta do negócio, e
// cada tipo abre do jeito de quem vai usar. O host (`host.ts`) faz só a chamada do editor.
import path from 'node:path'

/**
 * O caminho absoluto do alvo, se ele fica dentro da raiz (a própria raiz conta); senão, undefined.
 * Vale pra caminho relativo e absoluto, com `..` no meio ou não. `caminhos` é o `path` da
 * plataforma (os testes passam `path.posix` ou `path.win32`).
 */
export function dentroDaRaiz(raiz: string, caminho: string, caminhos: path.PlatformPath = path): string | undefined {
  if (caminho.trim() === '' || caminho.includes('\0')) return undefined
  const alvo = caminhos.resolve(raiz, caminho)
  const rel = caminhos.relative(caminhos.resolve(raiz), alvo)
  if (rel === '') return alvo
  if (caminhos.isAbsolute(rel)) return undefined // outro disco, no Windows
  if (rel === '..' || rel.startsWith(`..${caminhos.sep}`) || rel.startsWith('../')) return undefined
  return alvo
}

/**
 * Como abrir um arquivo entregue. 'ver' (o padrão): página HTML no navegador, Markdown na prévia,
 * PDF e documento de escritório no programa do sistema; o resto (imagem, texto, planilha CSV) no
 * editor, que mostra imagem na prévia. 'editar' abre sempre no editor.
 */
export type ComoAbrir = 'navegador' | 'previa-markdown' | 'programa' | 'editor'

const NAVEGADOR = new Set(['.html', '.htm'])
const MARKDOWN = new Set(['.md', '.markdown'])
const PROGRAMA = new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.ods', '.odp', '.key', '.pages', '.numbers'])

export function comoAbrir(caminho: string, modo: 'ver' | 'editar' = 'ver'): ComoAbrir {
  if (modo === 'editar') return 'editor'
  const ext = path.extname(caminho).toLowerCase()
  if (NAVEGADOR.has(ext)) return 'navegador'
  if (MARKDOWN.has(ext)) return 'previa-markdown'
  if (PROGRAMA.has(ext)) return 'programa'
  return 'editor'
}
