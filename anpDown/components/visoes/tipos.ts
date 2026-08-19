/*
 * ANPDown - plugin para Equicord/Vencord
 * Props da lista de países do seletor.
 *
 * A lista só desenha: toda a seleção fica no SeletorDePaises, que é quem sabe
 * salvar.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Pais } from "../../paises";

export interface PropsDaVisao {
    /** países já filtrados pela busca atual */
    paises: Pais[];
    selecionados: Set<string>;
    /** alterna um único país */
    alternar: (codigo: string) => void;
    /**
     * Alterna um conjunto de uma vez: marca todos se algum estiver desmarcado,
     * senão desmarca todos. Usado nos botões de região.
     */
    alternarConjunto: (codigos: string[]) => void;
}
