/*
 * ANPDown - plugin para Equicord/Vencord
 * Console ao vivo no fim das configurações. Lê o buffer do processo principal
 * e mostra extração, testes, requests e a sessão, com auto-seguir.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React } from "@webpack/common";

import { nativo } from "../ipc";
import { LinhaDoRegistro, NivelDoRegistro, ROTULO_DO_CANAL } from "../shared";
import { Aviso, BotaoContorno, CartaoComFaixa, CorpoDeCartao, Etiqueta, FaixaDeCartao, Ponto, Secao, Seta } from "./base";
import { cores, forma, mono } from "./cores";

type FiltroDoDiario = "tudo" | "extracao" | "proxy" | "sessao";

const FILTROS: { id: FiltroDoDiario; rotulo: string; }[] = [
    { id: "tudo", rotulo: "Tudo" },
    { id: "extracao", rotulo: "Extração" },
    { id: "proxy", rotulo: "Proxy" },
    { id: "sessao", rotulo: "Sessão" }
];

const RITMO_ABERTO_MS = 400;
const RITMO_FECHADO_MS = 1200;
const FRESCO_MS = 2500;

function corDoNivel(nivel: NivelDoRegistro) {
    if (nivel === "ok") return cores.positivo;
    if (nivel === "aviso") return cores.aviso;
    if (nivel === "erro") return cores.perigo;
    if (nivel === "rede") return cores.marca;
    return cores.apagado;
}

function passaNoFiltro(linha: LinhaDoRegistro, filtro: FiltroDoDiario) {
    if (filtro === "tudo") return true;
    if (filtro === "extracao") return linha.canal === "fonte" || linha.canal === "teste";
    if (filtro === "proxy") return linha.canal === "proxy" || linha.canal === "geo";
    return linha.canal === "boot" || linha.canal === "sessao";
}

function formatarHora(em: number) {
    const d = new Date(em);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    const ms = String(d.getMilliseconds()).padStart(3, "0");
    return `${hh}:${mm}:${ss}.${ms}`;
}

function textoDaLinha(linha: LinhaDoRegistro) {
    const canal = ROTULO_DO_CANAL[linha.canal].padEnd(6);
    const nivel = linha.nivel.toUpperCase().padEnd(5);
    return `${formatarHora(linha.em)}  ${nivel}  ${canal}  ${linha.texto}${linha.detalhe ? `  ·  ${linha.detalhe}` : ""}`;
}

function Chip({ ativo, children, aoClicar }: {
    ativo: boolean;
    children: React.ReactNode;
    aoClicar: () => void;
}) {
    return (
        <div
            role="button"
            aria-pressed={ativo}
            tabIndex={0}
            onClick={evento => {
                evento.stopPropagation();
                aoClicar();
            }}
            onKeyDown={evento => {
                if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    aoClicar();
                }
            }}
            style={{
                padding: "4px 9px",
                borderRadius: forma.raioPilula,
                border: `1px solid ${ativo ? cores.marca : cores.borda}`,
                background: ativo ? cores.marcaFraca : "transparent",
                color: ativo ? cores.texto : cores.corpo,
                fontSize: 11,
                fontWeight: 600,
                cursor: "pointer",
                userSelect: "none"
            }}
        >
            {children}
        </div>
    );
}

function Linha({ linha, ultima }: { linha: LinhaDoRegistro; ultima: boolean; }) {
    const cor = corDoNivel(linha.nivel);

    return (
        <div
            style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                padding: "3px 10px",
                borderLeft: `2px solid ${cor}`,
                background: ultima ? `color-mix(in srgb, ${cor} 8%, transparent)` : "transparent"
            }}
        >
            <span
                style={{
                    flexShrink: 0,
                    width: 92,
                    color: cores.apagado,
                    fontVariantNumeric: "tabular-nums"
                }}
            >
                {formatarHora(linha.em)}
            </span>
            <span
                style={{
                    flexShrink: 0,
                    width: 52,
                    color: cor,
                    fontWeight: 700,
                    letterSpacing: "0.04em"
                }}
            >
                {ROTULO_DO_CANAL[linha.canal]}
            </span>
            <span style={{ minWidth: 0, color: cores.corpo, wordBreak: "break-word" }}>
                {linha.texto}
                {linha.detalhe && (
                    <span style={{ color: cores.apagado }}>
                        {" · "}
                        {linha.detalhe}
                    </span>
                )}
                {ultima && (
                    <span
                        aria-hidden="true"
                        style={{
                            display: "inline-block",
                            width: 6,
                            marginLeft: 4,
                            color: cor,
                            animation: "anpdown-cursor 1s step-end infinite"
                        }}
                    >
                        ▌
                    </span>
                )}
            </span>
        </div>
    );
}

export function Diario() {
    const ponte = nativo;
    const [aberto, definirAberto] = React.useState(false);
    const [filtro, definirFiltro] = React.useState<FiltroDoDiario>("tudo");
    const [linhas, definirLinhas] = React.useState<LinhaDoRegistro[]>([]);
    const [agora, definirAgora] = React.useState(Date.now());
    const [copiado, definirCopiado] = React.useState(false);
    const caixa = React.useRef<HTMLDivElement | null>(null);
    const [seguindo, definirSeguindo] = React.useState(true);
    const ultimoId = React.useRef(0);
    const geracao = React.useRef(0);

    const puxar = React.useCallback(async () => {
        if (!ponte) return;
        const desta = geracao.current;
        try {
            const novas = await ponte.obterRegistro(ultimoId.current);
            if (desta !== geracao.current || !novas.length) return;
            ultimoId.current = novas[novas.length - 1].id;
            definirLinhas(prev => {
                const visto = new Set(prev.map(linha => linha.id));
                const extra = novas.filter(linha => !visto.has(linha.id));
                if (!extra.length) return prev;
                const junta = [...prev, ...extra];
                return junta.length > 400 ? junta.slice(-400) : junta;
            });
        } catch (e) {
            console.error("[ANPDown] Falhou ao ler o diário", e);
        }
    }, [ponte]);

    React.useEffect(() => {
        void puxar();
        const timer = setInterval(() => void puxar(), aberto ? RITMO_ABERTO_MS : RITMO_FECHADO_MS);
        return () => clearInterval(timer);
    }, [puxar, aberto]);

    React.useEffect(() => {
        const timer = setInterval(() => definirAgora(Date.now()), 500);
        return () => clearInterval(timer);
    }, []);

    React.useEffect(() => {
        if (!aberto || !seguindo) return;
        const el = caixa.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [linhas, aberto, filtro, seguindo]);

    const visiveis = linhas.filter(linha => passaNoFiltro(linha, filtro));
    const ultima = visiveis[visiveis.length - 1];
    const fresco = !!ultima && agora - ultima.em < FRESCO_MS;
    const ok = visiveis.filter(l => l.nivel === "ok").length;
    const avisos = visiveis.filter(l => l.nivel === "aviso").length;
    const erros = visiveis.filter(l => l.nivel === "erro").length;

    const copiar = async () => {
        const bloco = visiveis.map(textoDaLinha).join("\n");
        try {
            await navigator.clipboard.writeText(bloco);
            definirCopiado(true);
            setTimeout(() => definirCopiado(false), 1400);
        } catch (e) {
            console.error("[ANPDown] Falhou ao copiar o diário", e);
        }
    };

    const limpar = async () => {
        if (!ponte) return;
        try {
            geracao.current++;
            await ponte.limparRegistro();
            definirLinhas([]);
            ultimoId.current = 0;
            definirSeguindo(true);
            void puxar();
        } catch (e) {
            console.error("[ANPDown] Falhou ao limpar o diário", e);
        }
    };

    if (!ponte) {
        return (
            <>
                <Secao titulo="Diário" />
                <Aviso tom="erro">
                    O diário só existe no app de computador, onde o processo principal grava os eventos.
                </Aviso>
            </>
        );
    }

    return (
        <>
            <style>
                {"@keyframes anpdown-pulso{50%{opacity:.35}}@keyframes anpdown-cursor{50%{opacity:0}}"}
            </style>
            <Secao
                titulo="Diário"
                resumo="Console ao vivo do plugin. Extração, testes de proxy, requests e a sessão, na ordem em que acontecem."
            />
            <CartaoComFaixa destaque={fresco}>
                <div
                    role="button"
                    aria-expanded={aberto}
                    tabIndex={0}
                    onClick={() => {
                        definirAberto(v => !v);
                        definirSeguindo(true);
                    }}
                    onKeyDown={evento => {
                        if (evento.key === "Enter" || evento.key === " ") {
                            evento.preventDefault();
                            definirAberto(v => !v);
                            definirSeguindo(true);
                        }
                    }}
                    style={{ cursor: "pointer" }}
                >
                    <FaixaDeCartao>
                        <span
                            style={{
                                display: "inline-flex",
                                animation: fresco ? "anpdown-pulso 1.1s ease-in-out infinite" : undefined
                            }}
                        >
                            <Ponto tom={fresco ? "positivo" : "neutro"} />
                        </span>
                        <span style={{ fontSize: 14, fontWeight: 700, color: cores.texto }}>
                            Console
                        </span>
                        <Etiqueta tom={fresco ? "positivo" : "neutro"}>
                            {fresco ? "AO VIVO" : "STANDBY"}
                        </Etiqueta>
                        <span
                            style={{
                                flex: 1,
                                minWidth: 0,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                fontFamily: mono,
                                fontSize: 11,
                                color: ultima ? corDoNivel(ultima.nivel) : cores.apagado
                            }}
                        >
                            {ultima ? ultima.texto : "ainda sem eventos nesta sessão"}
                        </span>
                        <Etiqueta tom={linhas.length ? "marca" : "neutro"}>
                            {linhas.length === 1 ? "1 linha" : `${linhas.length} linhas`}
                        </Etiqueta>
                        <Seta aberta={aberto} />
                    </FaixaDeCartao>
                </div>

                {aberto && (
                    <CorpoDeCartao espaco={10}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            {FILTROS.map(item => (
                                <Chip
                                    key={item.id}
                                    ativo={filtro === item.id}
                                    aoClicar={() => definirFiltro(item.id)}
                                >
                                    {item.rotulo}
                                </Chip>
                            ))}
                            <span aria-hidden="true" style={{ flex: 1 }} />
                            <BotaoContorno aoClicar={() => void copiar()} desativado={!visiveis.length}>
                                {copiado ? "Copiado" : "Copiar"}
                            </BotaoContorno>
                            <BotaoContorno aoClicar={() => void limpar()} perigo desativado={!linhas.length}>
                                Limpar
                            </BotaoContorno>
                        </div>

                        <div
                            ref={caixa}
                            onScroll={evento => {
                                const el = evento.currentTarget;
                                definirSeguindo(el.scrollHeight - el.scrollTop - el.clientHeight < 48);
                            }}
                            style={{
                                height: 280,
                                overflow: "auto",
                                overflowAnchor: "none",
                                borderRadius: forma.raioPequeno,
                                border: `1px solid ${cores.borda}`,
                                background: cores.superficieFunda,
                                fontFamily: mono,
                                fontSize: 11,
                                lineHeight: 1.55,
                                userSelect: "text"
                            }}
                        >
                            {visiveis.length === 0
                                ? (
                                    <div
                                        style={{
                                            height: "100%",
                                            display: "flex",
                                            flexDirection: "column",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            gap: 6,
                                            padding: 16,
                                            textAlign: "center",
                                            color: cores.apagado
                                        }}
                                    >
                                        <span style={{ fontWeight: 700, color: cores.corpo }}>
                                            {linhas.length ? "Nada neste filtro" : "Aguardando o primeiro evento"}
                                        </span>
                                        <span>
                                            {linhas.length
                                                ? "Troque o filtro ou espere a próxima ação."
                                                : "Extraia uma lista, teste uma proxy ou deixe a sessão andar. Cada passo aparece aqui na hora."}
                                        </span>
                                    </div>
                                )
                                : visiveis.map((linha, i) => (
                                    <Linha
                                        key={linha.id}
                                        linha={linha}
                                        ultima={fresco && i === visiveis.length - 1}
                                    />
                                ))}
                        </div>

                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                flexWrap: "wrap",
                                fontSize: 11,
                                color: cores.apagado
                            }}
                        >
                            <span>
                                {seguindo ? "seguindo o fim" : "parado no histórico"}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span style={{ color: cores.positivo }}>{ok} ok</span>
                            <span style={{ color: cores.aviso }}>{avisos} avisos</span>
                            <span style={{ color: cores.perigo }}>{erros} erros</span>
                            <span aria-hidden="true" style={{ flex: 1 }} />
                            {!seguindo && (
                                <BotaoContorno
                                    tom="marca"
                                    aoClicar={() => {
                                        definirSeguindo(true);
                                        const el = caixa.current;
                                        if (el) el.scrollTop = el.scrollHeight;
                                    }}
                                >
                                    Voltar ao vivo
                                </BotaoContorno>
                            )}
                        </div>
                    </CorpoDeCartao>
                )}
            </CartaoComFaixa>
        </>
    );
}
