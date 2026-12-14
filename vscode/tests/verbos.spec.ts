// A guarda dos verbos (decisão 9). A tabela das 17 skills (fazer, fazendo, fez) existe em dois
// lugares porque o mod e a extensão são pacotes separados: `hooks/verbos.ts` (o terminal) e o
// catálogo da extensão (`src/nucleo/catalogo.ts`). Este teste importa as duas e falha se elas
// divergirem, se alguma skill de `skills/` ficar sem verbo ou se o pedido livre mudar num lado só.
// Mudou um verbo? Mude nos dois arquivos.
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { VERBO_LIVRE as VERBO_LIVRE_DO_MOD, VERBOS as VERBOS_DO_MOD } from '../../hooks/verbos'
import { lerCatalogo, METADADOS, verboDaSkill, VERBOS } from '../src/nucleo/catalogo'
import { VERBO_LIVRE } from '../src/shared/protocolo'

const raizRepositorio = path.resolve(__dirname, '..', '..')
const pastaSkills = path.join(raizRepositorio, 'skills')
const NOMES = readdirSync(pastaSkills, { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(path.join(pastaSkills, e.name, 'SKILL.md')))
  .map((e) => e.name)
  .sort()

/** O complemento é o mesmo nos três tempos: "o carrossel", "às avaliações". */
const complemento = (t: string) => t.split(' ').slice(1).join(' ')

describe('verbos das skills', () => {
  it('as 17 skills do plugin têm verbo nos três tempos, no catálogo da extensão', () => {
    expect(NOMES).toHaveLength(17)
    expect(Object.keys(VERBOS).sort()).toEqual(NOMES)
    for (const nome of NOMES) {
      const v = VERBOS[nome]
      expect(v, nome).toBeDefined()
      expect(v?.fazer, nome).toMatch(/^[a-zà-ú]+r\b/)
      expect(v?.fazendo, nome).toMatch(/^[a-zà-ú]+ndo\b/)
      expect(v?.fez, nome).not.toBe('')
      expect(complemento(v?.fazendo ?? ''), nome).toBe(complemento(v?.fazer ?? ''))
      expect(complemento(v?.fez ?? ''), nome).toBe(complemento(v?.fazer ?? ''))
    }
  })

  it('o mod do terminal (hooks/verbos.ts) tem as mesmas 17 skills', () => {
    expect(Object.keys(VERBOS_DO_MOD).sort()).toEqual(NOMES)
  })

  it('o terminal e a extensão dizem o mesmo verbo, nos três tempos', () => {
    for (const nome of NOMES) {
      expect(VERBOS_DO_MOD[nome], `${nome} no mod`).toEqual(VERBOS[nome])
    }
  })

  it('o serviço sem ferramenta é o mesmo nos dois lados: fazer o serviço, trabalhando no serviço, entregou o serviço', () => {
    expect(VERBO_LIVRE_DO_MOD).toEqual(VERBO_LIVRE)
    expect(VERBO_LIVRE).toEqual({ fazer: 'fazer o serviço', fazendo: 'trabalhando no serviço', fez: 'entregou o serviço' })
  })

  it('toda skill do catálogo tem metadados', () => {
    expect(Object.keys(METADADOS).sort()).toEqual(NOMES)
  })

  it('o catálogo lido expõe o verbo em cada Skill', async () => {
    const skills = await lerCatalogo(raizRepositorio)
    expect(skills).toHaveLength(17)
    expect(skills.find((s) => s.nome === 'carrossel')?.verbo).toEqual({
      fazer: 'montar o carrossel',
      fazendo: 'montando o carrossel',
      fez: 'montou o carrossel',
    })
    for (const s of skills) expect(s.verbo, s.nome).toEqual(VERBOS[s.nome])
  })

  it('skill desconhecida cai no verbo do pedido livre', () => {
    expect(verboDaSkill(undefined)).toEqual(VERBO_LIVRE)
    expect(verboDaSkill('nao-existe')).toEqual(VERBO_LIVRE)
  })
})
