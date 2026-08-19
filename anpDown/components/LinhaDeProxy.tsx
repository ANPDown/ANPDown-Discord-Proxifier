/*
 * ANPDown - plugin para Equicord/Vencord
 * Tabela de proxies: cabeçalho e linhas usam o mesmo template de colunas, então
 * tipo, endereço, país, ping e ação alinham de verdade. O cabeçalho fica fora
 * do scroll.
 *
 * Cada linha é uma grade própria (em vez de células soltas caindo numa grade
 * única) para que a linha ativa possa ter fundo, realce e cantos arredondados
 * sem os vãos do `columnGap` cortando o fundo no meio.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React } from "@webpack/common";

import { analisarProxy, dicaDeAuth, enderecoVisivel, ESQUEMAS_PROXY, EstadoNativo } from "../shared";
import { BotaoContorno, Etiqueta } from "./base";
import { cores, forma, mono } from "./cores";

const COLUNA_ACAO = 28;
const FOLGA_ACOES = 6;

/**
 * Tipo compacto, endereço elástico com teto (ellipsis), país e ping em largura
 * fixa à direita, ações no fim. O endereço fica com o 1fr: é o único valor que
 * varia de tamanho, e as colunas fixas depois dele mantêm o alinhamento.
 */
export function colunasDaLista(remover: boolean) {
    const acoes = remover
        ? `${COLUNA_ACAO + FOLGA_ACOES + COLUNA_ACAO}px`
        : `${COLUNA_ACAO}px`;
    return `4.5rem minmax(0, 1fr) 2.5rem 3.6rem ${acoes}`;
}

const GRADE = {
    display: "grid",
    alignItems: "center",
    columnGap: 10
} as const;

export function rotuloDoEsquema(id: string) {
    return ESQUEMAS_PROXY.find(item => item.id === id)?.rotulo ?? id.toUpperCase();
}

export function estaEmUso(estado: EstadoNativo | null, proxy: string) {
    const analisada = analisarProxy(proxy);
    if (!analisada || !estado) return false;
    if (estado.identidade) return estado.identidade === analisada.identidade;
    return estado.proxy === proxy || estado.proxy === analisada.rotulo;
}

function RotuloDeColuna({ children, direita }: { children?: React.ReactNode; direita?: boolean; }) {
    return (
        <span
            style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: cores.apagado,
                textAlign: direita ? "right" : "left",
                whiteSpace: "nowrap"
            }}
        >
            {children}
        </span>
    );
}

export function TabelaDeProxies({
    remover,
    ariaLabel,
    children
}: {
    remover: boolean;
    ariaLabel: string;
    children: React.ReactNode;
}) {
    const colunas = colunasDaLista(remover);

    return (
        /*
         * O cabeçalho mora DENTRO do elemento que rola, e não acima dele.
         *
         * Antes ele era irmão da área rolável: como só a área rolável perde
         * largura para a barra de rolagem, as duas grades tinham larguras
         * diferentes e as colunas da direita (Ping e Ação) saíam de esquadro com
         * os valores e os botões logo abaixo. `scrollbarGutter` não resolvia,
         * porque reservava a calha só de um dos dois lados.
         *
         * Estando no mesmo bloco de rolagem, as duas grades medem o mesmo e o
         * alinhamento passa a ser estrutural: não há largura de barra para
         * medir, nem sistema operacional onde a conta mude. O cabeçalho fica
         * grudado no topo com `sticky`, então continua visível durante a rolagem.
         */
        <div
            style={{
                maxHeight: 244,
                overflowY: "auto",
                overflowX: "hidden",
                scrollbarGutter: "stable"
            }}
        >
            <div
                style={{
                    ...GRADE,
                    gridTemplateColumns: colunas,
                    position: "sticky",
                    top: 0,
                    zIndex: 1,
                    /* opaco de verdade: `cores.superficie` é 96% transparente e
                       deixava as linhas aparecerem por baixo do texto do
                       cabeçalho ao rolar, embaralhando os dois. */
                    background: cores.superficieOpaca,
                    padding: "2px 10px 8px",
                    borderBottom: `1px solid ${cores.linha}`,
                    marginBottom: 4
                }}
            >
                <RotuloDeColuna>Tipo</RotuloDeColuna>
                <RotuloDeColuna>Endereço</RotuloDeColuna>
                <RotuloDeColuna>País</RotuloDeColuna>
                <RotuloDeColuna direita>Ping</RotuloDeColuna>
                <RotuloDeColuna direita>Ação</RotuloDeColuna>
            </div>

            {/* O `listbox` embrulha só as opções: um cabeçalho de coluna dentro
                dele seria filho inválido para quem usa leitor de tela. */}
            <div
                role="listbox"
                aria-label={ariaLabel}
                style={{ display: "flex", flexDirection: "column", gap: 2 }}
            >
                {children}
            </div>
        </div>
    );
}

export function LinhaDeProxy({
    proxy,
    latenciaMs,
    pais,
    emUso,
    ocupada,
    travado,
    remover,
    aoUsar,
    aoRemover
}: {
    proxy: string;
    latenciaMs?: number;
    pais?: string;
    emUso: boolean;
    ocupada: boolean;
    travado: boolean;
    /** a tabela reserva a coluna do × — precisa bater com o template do cabeçalho */
    remover: boolean;
    aoUsar: () => void;
    aoRemover?: () => void;
}) {
    const [sobVoo, definirSobVoo] = React.useState(false);

    const analisada = analisarProxy(proxy);
    const onde = analisada ? enderecoVisivel(analisada) : proxy;
    /** dois túneis no mesmo host:porta com logins diferentes são proxies distintas */
    const login = analisada ? dicaDeAuth(analisada.usuario) : "";
    const paisLimpo = pais && /^[A-Z]{2}$/.test(pais) ? pais : "";
    const apagada = travado && !ocupada && !emUso;

    return (
        <div
            role="option"
            aria-selected={emUso}
            onMouseEnter={() => definirSobVoo(true)}
            onMouseLeave={() => definirSobVoo(false)}
            style={{
                ...GRADE,
                gridTemplateColumns: colunasDaLista(remover),
                padding: "7px 10px",
                borderRadius: forma.raioPequeno,
                /* a barra vira a moldura da linha ativa, sem empurrar as colunas */
                boxShadow: emUso ? `inset 2px 0 0 ${cores.positivo}` : undefined,
                background: emUso
                    ? `color-mix(in srgb, ${cores.positivo} 10%, transparent)`
                    : sobVoo && !apagada
                        ? cores.realce
                        : "transparent",
                opacity: apagada ? 0.5 : 1,
                transition: "background 120ms ease, opacity 120ms ease"
            }}
        >
            <div style={{ minWidth: 0 }}>
                <Etiqueta>{rotuloDoEsquema(analisada?.esquema ?? "socks5")}</Etiqueta>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", gap: 6, minWidth: 0 }}>
                <span
                    title={onde}
                    style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        fontFamily: mono,
                        fontSize: 12,
                        color: emUso ? cores.texto : cores.corpo,
                        fontWeight: emUso ? 600 : 400
                    }}
                >
                    {onde}
                </span>
                {login && (
                    <span
                        title={`login ${login}`}
                        style={{
                            flexShrink: 0,
                            fontSize: 11,
                            color: cores.apagado,
                            whiteSpace: "nowrap"
                        }}
                    >
                        {login}
                    </span>
                )}
            </div>

            <div style={{ minWidth: 0 }}>
                {paisLimpo
                    ? <Etiqueta codigo tom={emUso ? "positivo" : "neutro"}>{paisLimpo}</Etiqueta>
                    : <span style={{ fontSize: 12, color: cores.apagado }}>—</span>}
            </div>

            <span
                style={{
                    fontSize: 12,
                    color: emUso ? cores.positivo : cores.apagado,
                    fontVariantNumeric: "tabular-nums",
                    fontFamily: mono,
                    textAlign: "right",
                    whiteSpace: "nowrap"
                }}
            >
                {typeof latenciaMs === "number" ? `${latenciaMs}ms` : "—"}
            </span>

            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: aoRemover ? `${COLUNA_ACAO}px ${COLUNA_ACAO}px` : `${COLUNA_ACAO}px`,
                    gap: FOLGA_ACOES,
                    justifyContent: "end",
                    alignItems: "center"
                }}
            >
                {emUso
                    ? (
                        /* Nada de botão desativado aqui: em uso é estado, não ação. */
                        <span
                            aria-label={`${onde} em uso`}
                            title="Em uso agora"
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                width: COLUNA_ACAO,
                                height: COLUNA_ACAO,
                                color: cores.positivo,
                                WebkitTextFillColor: cores.positivo,
                                fontSize: 15,
                                fontWeight: 800,
                                lineHeight: 1
                            }}
                        >
                            ✓
                        </span>
                    )
                    : (
                        <BotaoContorno
                            icone
                            tom="marca"
                            desativado={travado}
                            rotulo={ocupada ? `Aplicando ${onde}` : `Usar ${onde}`}
                            aoClicar={aoUsar}
                        >
                            {ocupada ? "…" : "+"}
                        </BotaoContorno>
                    )}
                {aoRemover && (
                    <BotaoContorno
                        icone
                        tom="perigo"
                        desativado={travado}
                        rotulo={`Remover ${onde}`}
                        aoClicar={aoRemover}
                    >
                        ×
                    </BotaoContorno>
                )}
            </div>
        </div>
    );
}
