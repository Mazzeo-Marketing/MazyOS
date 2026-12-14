// O catálogo das skills do MazyOS embutido: lê `mazyos/skills/*/SKILL.md`, pega
// `name` e `description` do frontmatter e junta com os metadados fixos da extensão
// (grupo, modo, exemplo e o verbo). Sem `vscode`.
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import { METADADOS, verboDaSkill } from '../shared/catalogo'
import type { Grupo, Skill } from '../shared/protocolo'

// A tabela fixa (rótulo, descrição, grupo, modo, exemplo e verbo) mora em `shared/catalogo.ts`,
// sem Node, pra o mock da interface sair dela também e não mascarar o produto.
export { METADADOS, VERBOS, verboDaSkill } from '../shared/catalogo'


const ORDEM_GRUPOS: readonly Grupo[] = ['dia-a-dia', 'conteudo', 'ads', 'prospeccao', 'producao']

export type Frontmatter = { campos: Record<string, string>; corpo: string }

function tirarAspas(valor: string): string {
  const v = valor.trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1)
  }
  return v
}

/**
 * Lê o frontmatter YAML de uma SKILL.md, só o bastante pra `name` e `description`:
 * valores de uma linha, entre aspas, e blocos `>` / `|` (com ou sem `-`/`+`).
 * Chaves aninhadas (como `metadata:`) são ignoradas.
 */
export function lerFrontmatter(texto: string): Frontmatter {
  const linhas = texto.replace(/^\uFEFF/, '').split(/\r?\n/)
  if (linhas[0]?.trim() !== '---') return { campos: {}, corpo: texto }
  const fim = linhas.findIndex((linha, i) => i > 0 && linha.trim() === '---')
  if (fim < 0) return { campos: {}, corpo: texto }

  const campos: Record<string, string> = {}
  for (let i = 1; i < fim; i++) {
    const linha = linhas[i] ?? ''
    const chave = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(linha)
    if (chave === null) continue
    const nome = chave[1] ?? ''
    const resto = (chave[2] ?? '').trim()
    if (/^[>|][-+]?$/.test(resto)) {
      const bloco: string[] = []
      while (i + 1 < fim && (/^\s+\S/.test(linhas[i + 1] ?? '') || (linhas[i + 1] ?? '').trim() === '')) {
        bloco.push((linhas[++i] ?? '').trim())
      }
      campos[nome] = resto.startsWith('>')
        ? bloco.join(' ').replace(/\s+/g, ' ').trim()
        : bloco.join('\n').trim()
    } else if (resto !== '') {
      campos[nome] = tirarAspas(resto)
    }
  }
  return { campos, corpo: linhas.slice(fim + 1).join('\n').replace(/^\s*\n/, '') }
}

/** O corpo da SKILL.md sem o frontmatter. */
export function corpoSemFrontmatter(texto: string): string {
  return lerFrontmatter(texto).corpo
}

/**
 * A descrição pronta pra interface: sem os gatilhos ("Use quando..."), sem
 * `/mazyos:`, e com no máximo `maximo` caracteres, cortando em fim de frase.
 */
export function encurtar(descricao: string, maximo = 170): string {
  let texto = descricao
    .replace(/`?\/mazyos:([a-z0-9-]+)`?/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  const gatilho = /\s(?:Use|Acione|Usar)\s+(?:quando|sempre|when)\b/i.exec(texto)
  if (gatilho !== null && gatilho.index > 20) texto = texto.slice(0, gatilho.index).trim()
  if (texto.length <= maximo) return texto
  const frases = texto.match(/[^.!?]+[.!?]+/g) ?? []
  let curto = ''
  for (const frase of frases) {
    if ((curto + frase).trim().length > maximo) break
    curto += frase
  }
  if (curto.trim() !== '') return curto.trim()
  return `${texto.slice(0, maximo - 1).trimEnd()}…`
}

function rotuloPadrao(nome: string): string {
  const texto = nome.replace(/-/g, ' ')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** Lê as skills de `raizPlugin/skills`, na ordem dos grupos. Pasta ausente devolve lista vazia. */
export async function lerCatalogo(raizPlugin: string): Promise<Skill[]> {
  const pasta = path.join(raizPlugin, 'skills')
  let nomes: string[]
  try {
    const entradas = await readdir(pasta, { withFileTypes: true })
    nomes = entradas.filter(e => e.isDirectory()).map(e => e.name)
  } catch {
    return []
  }

  const skills: Skill[] = []
  for (const pastaSkill of nomes) {
    let texto: string
    try {
      texto = await readFile(path.join(pasta, pastaSkill, 'SKILL.md'), 'utf8')
    } catch {
      continue
    }
    const { campos } = lerFrontmatter(texto)
    const nome = pastaSkill
    const meta = METADADOS[nome]
    skills.push({
      nome,
      rotulo: meta?.rotulo ?? rotuloPadrao(campos.name ?? nome),
      descricao: meta?.descricao ?? encurtar(campos.description ?? ''),
      grupo: meta?.grupo ?? 'producao',
      modo: meta?.modo ?? 'tarefa',
      exemplo: meta?.exemplo,
      verbo: verboDaSkill(nome),
    })
  }

  const ordem = Object.keys(METADADOS)
  const posicao = (s: Skill) => {
    const i = ordem.indexOf(s.nome)
    return i < 0 ? ordem.length : i
  }
  return skills.sort(
    (a, b) =>
      ORDEM_GRUPOS.indexOf(a.grupo) - ORDEM_GRUPOS.indexOf(b.grupo) ||
      posicao(a) - posicao(b) ||
      a.nome.localeCompare(b.nome),
  )
}

/** O texto da SKILL.md de uma skill (com frontmatter), ou null se ela não existe. */
export async function lerSkill(raizPlugin: string, nome: string): Promise<string | null> {
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(nome)) return null
  try {
    return await readFile(path.join(raizPlugin, 'skills', nome, 'SKILL.md'), 'utf8')
  } catch {
    return null
  }
}
