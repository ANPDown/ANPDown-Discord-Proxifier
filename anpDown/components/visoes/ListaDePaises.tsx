/*
 * ANPDown - plugin para Equicord/Vencord
 * Lista agrupada por região, colapsável. Uma linha por país, identificado pelo
 * código ISO em etiqueta monoespaçada, sem emoji de bandeira. A linha inteira
 * é clicável.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React } from "@webpack/common";

import { agruparPorRegiao } from "../../paises";
import { Acao, Caixa, Etiqueta, Seta } from "../base";
import { cores, forma } from "../cores";
import { PropsDaVisao } from "./tipos";

export function ListaDePaises({ paises, selecionados, alternar, alternarConjunto }: PropsDaVisao) {
    const [colapsadas, definirColapsadas] = React.useState(() => new Set<string>());
    const [sobVoo, definirSobVoo] = React.useState<string | null>(null);
    const grupos = agruparPorRegiao(paises);

    if (!grupos.length) {
        return (
            <p style={{ margin: 0, padding: "18px 4px", textAlign: "center", color: cores.apagado, fontSize: 13 }}>
                Nenhum país encontrado.
            </p>
        );
    }

    const alternarColapso = (regiao: string) => {
        const proximas = new Set(colapsadas);
        if (proximas.has(regiao)) proximas.delete(regiao);
        else proximas.add(regiao);
        definirColapsadas(proximas);
    };

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {grupos.map(([regiao, itens]) => {
                const codigos = itens.map(p => p.codigo);
                const marcados = codigos.filter(c => selecionados.has(c)).length;
                const todosMarcados = marcados === codigos.length;
                const fechada = colapsadas.has(regiao);

                return (
                    <div key={regiao}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, paddingBottom: 6 }}>
                            {/* O título inteiro abre e fecha a região: alvo maior que a seta sozinha. */}
                            <div
                                role="button"
                                tabIndex={0}
                                onClick={() => alternarColapso(regiao)}
                                onKeyDown={e => {
                                    if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        alternarColapso(regiao);
                                    }
                                }}
                                aria-expanded={!fechada}
                                aria-label={fechada ? `Expandir ${regiao}` : `Recolher ${regiao}`}
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 8,
                                    flex: 1,
                                    minWidth: 0,
                                    cursor: "pointer",
                                    color: cores.apagado
                                }}
                            >
                                <Seta aberta={!fechada} />
                                <span
                                    style={{
                                        fontSize: 12,
                                        fontWeight: 700,
                                        letterSpacing: "0.04em",
                                        textTransform: "uppercase",
                                        color: cores.texto,
                                        WebkitTextFillColor: cores.texto
                                    }}
                                >
                                    {regiao}
                                </span>
                            </div>

                            <Etiqueta tom={marcados ? "marca" : "neutro"}>
                                {marcados}/{codigos.length}
                            </Etiqueta>

                            <Acao aoClicar={() => alternarConjunto(codigos)}>
                                {todosMarcados ? "Desmarcar" : "Marcar tudo"}
                            </Acao>
                        </div>

                        {!fechada && (
                            <div style={{ display: "flex", flexDirection: "column" }}>
                                {itens.map(pais => {
                                    const marcado = selecionados.has(pais.codigo);
                                    const ativo = sobVoo === pais.codigo;

                                    return (
                                        <div
                                            key={pais.codigo}
                                            role="checkbox"
                                            aria-checked={marcado}
                                            tabIndex={0}
                                            onClick={() => alternar(pais.codigo)}
                                            onKeyDown={e => {
                                                if (e.key === "Enter" || e.key === " ") {
                                                    e.preventDefault();
                                                    alternar(pais.codigo);
                                                }
                                            }}
                                            onMouseEnter={() => definirSobVoo(pais.codigo)}
                                            onMouseLeave={() => definirSobVoo(atual => atual === pais.codigo ? null : atual)}
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 10,
                                                padding: "7px 8px",
                                                borderRadius: forma.raioPequeno,
                                                cursor: "pointer",
                                                fontSize: 14,
                                                color: marcado ? cores.texto : cores.corpo,
                                                /* marcado tem fundo próprio: a seleção precisa ler
                                                   sem depender do cursor estar em cima */
                                                background: ativo
                                                    ? cores.realce
                                                    : marcado
                                                        ? cores.selecionado
                                                        : "transparent",
                                                transition: "background 120ms ease"
                                            }}
                                        >
                                            {/* A caixa é decorativa: quem responde ao clique é a linha. */}
                                            <Caixa marcado={marcado} />
                                            <Etiqueta codigo tom={marcado ? "marca" : "neutro"}>{pais.codigo}</Etiqueta>
                                            <span style={{ flex: 1 }}>{pais.nome}</span>
                                            {pais.boaLatencia && (
                                                <span style={{ color: cores.positivo, fontSize: 11, fontWeight: 600 }}>
                                                    ping baixo
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
