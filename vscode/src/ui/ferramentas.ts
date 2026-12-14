// O gaveteiro rápido do editor (MazyOS: Abrir OS com uma ferramenta): as 17 ferramentas nas cinco
// gavetas, cada uma com o seu emblema (o mesmo desenho do gaveteiro da oficina, exportado por tema
// em media/emblemas/ por scripts/gerar-emblemas.mjs), o modo dela e o que ela faz. No fim, a saída
// de quem não achou: a OS avulsa.
import * as vscode from 'vscode'

import type { Skill } from '../shared/protocolo'
import { GRUPOS, textoDaOS } from '../shared/protocolo'

export type ItemDeFerramenta = vscode.QuickPickItem & { nome?: string; avulsa?: true }

/** O emblema de uma ferramenta, claro e escuro. */
export function emblemaDa(raiz: vscode.Uri, nome: string): { light: vscode.Uri; dark: vscode.Uri } {
  const arquivo = (tema: string) => vscode.Uri.joinPath(raiz, 'media', 'emblemas', `${nome}-${tema}.svg`)
  return { light: arquivo('claro'), dark: arquivo('escuro') }
}

/**
 * O modo, curto, do jeito que o gaveteiro da oficina diz: "na hora" (vai pra bancada e sai pronta
 * no console), "conversa · abre aqui embaixo" (o motor pergunta antes), ou "na bancada · OS 048" (a
 * ferramenta está em uso agora). O que cada uma faz vai no detalhe, embaixo.
 */
export function modoDa(skill: Skill, naBancada?: { skill?: string; numero?: number }): string {
  if (naBancada?.skill === skill.nome) return naBancada.numero === undefined ? 'na bancada' : `na bancada · OS ${textoDaOS(naBancada.numero)}`
  return skill.modo === 'conversa' ? 'conversa · abre aqui embaixo' : 'na hora'
}

export const TITULO_DAS_FERRAMENTAS = 'Ferramentas'
export const BUSCA_DAS_FERRAMENTAS = 'Procura pelo nome ou pelo que ela faz'

export function itensDasFerramentas(
  skills: readonly Skill[],
  raiz: vscode.Uri,
  naBancada?: { skill?: string; numero?: number },
): ItemDeFerramenta[] {
  const itens: ItemDeFerramenta[] = []
  let grupo: string | undefined
  for (const skill of skills) {
    if (skill.grupo !== grupo) {
      grupo = skill.grupo
      itens.push({ label: GRUPOS[skill.grupo], kind: vscode.QuickPickItemKind.Separator })
    }
    itens.push({
      label: skill.rotulo,
      iconPath: emblemaDa(raiz, skill.nome),
      description: modoDa(skill, naBancada),
      detail: skill.descricao,
      nome: skill.nome,
    })
  }
  itens.push(
    { label: 'Não achou?', kind: vscode.QuickPickItemKind.Separator },
    {
      label: 'Abrir uma OS avulsa',
      // o emblema genérico: o chaveiro da OS (o mesmo das ferramentas sem desenho próprio)
      iconPath: emblemaDa(raiz, 'avulsa'),
      description: 'sem ferramenta',
      detail: 'Descreve o serviço do seu jeito e o Mazy abre a OS.',
      alwaysShow: true,
      avulsa: true,
    },
  )
  return itens
}
