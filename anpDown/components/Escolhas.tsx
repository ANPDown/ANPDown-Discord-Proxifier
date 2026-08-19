/*
 * ANPDown - plugin para Equicord/Vencord
 * Par de escolhas lado a lado.
 *
 * Protocolos e coleta automática são duas listas curtas e independentes. Como
 * `OptionType.SELECT` o Vencord desenha cada uma como uma faixa de largura
 * total, e as duas empilhadas ocupavam mais altura que o resto da tela inteira.
 * Aqui elas viram um par: as chaves seguem no disco como valores escondidos e
 * quem desenha é este componente.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React, Select } from "@webpack/common";

import { Rotulo } from "./base";
import { cores } from "./cores";

export interface OpcaoDeEscolha {
    label: string;
    value: string;
}

/**
 * Duas colunas que viram uma só quando não couber. O modal de configurações do
 * Discord muda de largura conforme a janela, então a quebra é por espaço
 * disponível (`auto-fit`) e não por uma medida de tela fixa.
 */
export function ParDeEscolhas({ children }: { children: React.ReactNode; }) {
    return (
        <div
            style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                gap: 16,
                alignItems: "start"
            }}
        >
            {children}
        </div>
    );
}

/**
 * Uma escolha: rótulo curto, a lista do Discord e uma linha de explicação.
 * A explicação fica embaixo para as duas colunas alinharem o topo dos selects
 * mesmo quando um dos textos ocupa duas linhas.
 */
export function Escolha({ rotulo, ajuda, valor, opcoes, aoMudar }: {
    rotulo: string;
    ajuda: string;
    valor: string;
    opcoes: OpcaoDeEscolha[];
    aoMudar: (valor: string) => void;
}) {
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
            <Rotulo>{rotulo}</Rotulo>

            <Select
                options={opcoes}
                serialize={String}
                isSelected={escolhido => escolhido === valor}
                select={escolhido => aoMudar(String(escolhido))}
                closeOnSelect
            />

            <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: cores.apagado }}>
                {ajuda}
            </p>
        </div>
    );
}
