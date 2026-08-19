/*
 * ANPDown - plugin para Equicord/Vencord
 * Peças visuais reaproveitadas pela tela de configurações: divisor de seção,
 * cartão, etiqueta, aviso, código e linha de campo.
 *
 * Existem para que todo bloco tenha o mesmo espaçamento e a mesma tipografia,
 * em vez de estilos soltos repetidos em cada arquivo. Quem for mexer no visual
 * do plugin deve mexer aqui primeiro.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React, useState } from "@webpack/common";

import { cores, forma, mono } from "./cores";

/**
 * Recuo padrão do corpo de um cartão. Fica aqui porque a régua que sangra
 * precisa do mesmo número para alcançar a borda exatamente.
 */
const RECUO_DO_CORPO = 14;

/**
 * Régua fina de largura total. Agrupa blocos dentro de um cartão (protocolo e
 * host, autenticação, botão) e separa itens de lista sem criar um cartão novo.
 *
 * Com `sangra`, a régua avança sobre o recuo do corpo e encosta nas duas bordas
 * do cartão, virando divisão de faixa em vez de traço solto no meio do conteúdo.
 */
export function Divisor({ sangra }: { sangra?: boolean; } = {}) {
    return (
        <div
            role="separator"
            style={{
                height: 1,
                background: cores.linha,
                /* sem `width`: dentro de uma coluna flex o estirão já resolve, e
                   com margem negativa um 100% fixo brigaria com o recuo */
                marginLeft: sangra ? -RECUO_DO_CORPO : undefined,
                marginRight: sangra ? -RECUO_DO_CORPO : undefined
            }}
        />
    );
}

/**
 * Roda de carregamento. Traz as próprias keyframes num `<style>`: estilo inline
 * não anima, e o plugin não tem folha de estilo própria para declarar isso.
 * Repetir a regra em duas instâncias é inofensivo, o nome é o mesmo.
 */
export function Girando({ tamanho = 16 }: { tamanho?: number; }) {
    return (
        <>
            <style>{"@keyframes anpdown-girar{to{transform:rotate(360deg)}}"}</style>
            <span
                aria-hidden="true"
                style={{
                    width: tamanho,
                    height: tamanho,
                    flexShrink: 0,
                    borderRadius: "50%",
                    border: `2px solid ${cores.linha}`,
                    borderTopColor: cores.marca,
                    animation: "anpdown-girar 700ms linear infinite"
                }}
            />
        </>
    );
}

/** Ponto de estado, do tamanho de um bullet, para o cartão de status. */
export function Ponto({ tom = "neutro" }: { tom?: "marca" | "positivo" | "neutro"; }) {
    const cor = tom === "positivo" ? cores.positivo
        : tom === "marca" ? cores.marca
            : cores.apagado;

    return (
        <span
            aria-hidden="true"
            style={{
                width: 8,
                height: 8,
                flexShrink: 0,
                borderRadius: "50%",
                background: cor,
                boxShadow: `0 0 0 3px color-mix(in srgb, ${cor} 22%, transparent)`
            }}
        />
    );
}

/**
 * Seta de expandir/recolher. É um SVG, não o caractere `▼`: o glifo muda de
 * tamanho e de linha de base conforme a fonte do sistema e desalinha o cabeçalho.
 */
export function Seta({ aberta }: { aberta: boolean; }) {
    return (
        <svg
            aria-hidden="true"
            width="10"
            height="10"
            viewBox="0 0 10 10"
            style={{
                flexShrink: 0,
                transform: aberta ? "none" : "rotate(-90deg)",
                transition: "transform 120ms ease"
            }}
        >
            <path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

/**
 * Quadrado de marcação. Só desenha: quem escuta o clique é sempre a linha em
 * volta. Compartilhado pelo `Marca` e pela lista de países, para as duas
 * marcações do plugin serem visualmente a mesma coisa.
 */
export function Caixa({ marcado }: { marcado: boolean; }) {
    return (
        <span
            aria-hidden="true"
            style={{
                width: 18,
                height: 18,
                borderRadius: 4,
                flexShrink: 0,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                border: `1.5px solid ${marcado ? cores.marca : cores.rotulo}`,
                background: marcado ? cores.marca : "transparent",
                color: "var(--white-500, #fff)",
                WebkitTextFillColor: "var(--white-500, #fff)",
                fontSize: 11,
                fontWeight: 800,
                lineHeight: 1,
                transition: "background 120ms ease, border-color 120ms ease"
            }}
        >
            {marcado ? "✓" : ""}
        </span>
    );
}

/**
 * Bolinha de escolha única, irmã do `Caixa`. Existe para separar visualmente o
 * que é acumulável (países, autenticação) do que é exclusivo (tipo de proxy):
 * quadrado marca vários, redondo marca um.
 */
export function Radio({ marcado }: { marcado: boolean; }) {
    return (
        <span
            aria-hidden="true"
            style={{
                width: 16,
                height: 16,
                flexShrink: 0,
                borderRadius: "50%",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                border: `2px solid ${marcado ? cores.marca : cores.rotulo}`,
                transition: "border-color 120ms ease"
            }}
        >
            {marcado && (
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: cores.marca }} />
            )}
        </span>
    );
}

/** Rótulo curto em caixa alta, o mesmo dos campos do formulário. */
export function Rotulo({ children, perigo }: { children: React.ReactNode; perigo?: boolean; }) {
    return (
        <span
            style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: perigo ? cores.perigoSolido : cores.rotulo
            }}
        >
            {children}
        </span>
    );
}

/**
 * Selo minúsculo grudado no nome de uma opção. Serve para marcar a única coisa
 * que o usuário precisa saber antes de mexer: se aquilo só vale no próximo boot.
 * É menor e mais discreto que a `Etiqueta`, que carrega estado, não metadado.
 */
export function Selo({ children, tom = "neutro" }: {
    children: React.ReactNode;
    tom?: "neutro" | "atencao";
}) {
    const cor = tom === "atencao" ? cores.aviso : cores.apagado;

    return (
        <span
            style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "1px 6px",
                borderRadius: 4,
                border: `1px solid color-mix(in srgb, ${cor} 45%, transparent)`,
                color: cor,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                whiteSpace: "nowrap"
            }}
        >
            {children}
        </span>
    );
}

/**
 * Divisor de seção: rótulo curto em caixa alta, uma régua fina ocupando o resto
 * da linha e um acessório opcional à direita (contador, etiqueta de estado).
 * É o que separa "de onde vem a proxy" de "como ela se comporta".
 */
export function Secao({ titulo, resumo, acessorio }: {
    titulo: string;
    resumo?: string;
    acessorio?: React.ReactNode;
}) {
    return (
        <div style={{ marginTop: 20, marginBottom: 4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span
                    style={{
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        color: cores.apagado,
                        whiteSpace: "nowrap"
                    }}
                >
                    {titulo}
                </span>
                <span aria-hidden="true" style={{ flex: 1, height: 1, background: cores.linha }} />
                {acessorio}
            </div>

            {resumo && (
                <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.5, color: cores.apagado }}>
                    {resumo}
                </p>
            )}
        </div>
    );
}

/**
 * Cartão de faixa: um cabeçalho em fundo mais fundo e um corpo abaixo.
 *
 * Ele não tem recuo próprio de propósito. Quem recua são a faixa e o corpo,
 * e é isso que permite às réguas internas sangrarem até as bordas: um recuo no
 * cartão deixaria uma calha morta que a régua não conseguiria atravessar.
 */
export function CartaoComFaixa({ children, destaque }: {
    children: React.ReactNode;
    /** borda na cor da marca, para quando o cartão representa algo ativo */
    destaque?: boolean;
}) {
    return (
        <div
            style={{
                background: cores.superficie,
                border: `1px solid ${destaque ? cores.marca : cores.borda}`,
                borderRadius: forma.raio,
                /* recorta o fundo da faixa nos cantos arredondados */
                overflow: "hidden",
                display: "flex",
                flexDirection: "column"
            }}
        >
            {children}
        </div>
    );
}

/** Cabeçalho do `CartaoComFaixa`: fundo mais fundo e uma régua embaixo. */
export function FaixaDeCartao({ children }: { children: React.ReactNode; }) {
    return (
        <div
            style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: `10px ${RECUO_DO_CORPO}px`,
                background: cores.superficieFunda,
                borderBottom: `1px solid ${cores.borda}`
            }}
        >
            {children}
        </div>
    );
}

/** Corpo do `CartaoComFaixa`, onde o recuo de fato acontece. */
export function CorpoDeCartao({ children, espaco = 12 }: {
    children: React.ReactNode;
    espaco?: number;
}) {
    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                gap: espaco,
                padding: RECUO_DO_CORPO,
                minWidth: 0
            }}
        >
            {children}
        </div>
    );
}

/**
 * Grade de cartões-escolha. Duas colunas que viram uma quando não couber: o
 * modal de configurações do Discord muda de largura com a janela, então a quebra
 * é por espaço disponível e não por uma medida de tela fixa.
 */
export function GradeDeEscolhas({ children }: { children: React.ReactNode; }) {
    return (
        <div
            style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: 10,
                alignItems: "stretch"
            }}
        >
            {children}
        </div>
    );
}

/**
 * Cartão-escolha: bloco clicável com bolinha, título e uma linha do que aquilo
 * significa. Substitui a lista suspensa quando as opções são poucas e a
 * diferença entre elas importa - numa lista fechada só uma fica visível, e a
 * escolha vira adivinhação.
 *
 * É um `div`, não um `button`, pelo mesmo motivo anotado no `Marca`: o Discord
 * pinta `button { color }` no modal e o texto sumiria no fundo.
 */
export function CartaoDeEscolha({ marcado, titulo, descricao, aoClicar }: {
    marcado: boolean;
    titulo: string;
    descricao: string;
    aoClicar: () => void;
}) {
    return (
        <div
            role="radio"
            aria-checked={marcado}
            tabIndex={0}
            onClick={aoClicar}
            onKeyDown={evento => {
                if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    aoClicar();
                }
            }}
            style={{
                display: "flex",
                flexDirection: "column",
                gap: 5,
                padding: "11px 12px",
                boxSizing: "border-box",
                borderRadius: forma.raioPequeno,
                border: `1px solid ${marcado ? cores.marca : cores.linha}`,
                background: marcado ? cores.marcaFraca : cores.input,
                cursor: "pointer",
                minWidth: 0,
                color: cores.texto,
                WebkitTextFillColor: cores.texto,
                transition: "border-color 120ms ease, background 120ms ease"
            }}
        >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Radio marcado={marcado} />
                <span style={{ fontSize: 13, fontWeight: 700, color: cores.texto, WebkitTextFillColor: cores.texto }}>
                    {titulo}
                </span>
            </div>
            <span style={{ fontSize: 11, lineHeight: 1.45, color: cores.apagado, WebkitTextFillColor: cores.apagado }}>
                {descricao}
            </span>
        </div>
    );
}

/** Etiqueta compacta: código de país, forma de rota, contadores. */
export function Etiqueta({ children, tom = "neutro", codigo }: {
    children: React.ReactNode;
    tom?: "neutro" | "marca" | "positivo" | "perigo";
    /** fonte monoespaçada e largura mínima fixa, para códigos de país alinharem */
    codigo?: boolean;
}) {
    const cor = tom === "marca" ? cores.marca
        : tom === "positivo" ? cores.positivo
            : tom === "perigo" ? cores.perigo
                : cores.apagado;

    return (
        <span
            style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: codigo ? 30 : undefined,
                padding: "2px 7px",
                borderRadius: forma.raioPequeno,
                background: cores.superficieFundaOpaca,
                border: `1px solid ${cores.borda}`,
                color: cor,
                fontFamily: codigo ? mono : undefined,
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: codigo ? "0.04em" : undefined,
                lineHeight: 1.6,
                whiteSpace: "nowrap"
            }}
        >
            {children}
        </span>
    );
}

/** Bloco de recado com uma barra de cor à esquerda indicando a gravidade. */
export function Aviso({ children, tom = "neutro" }: {
    children: React.ReactNode;
    tom?: "neutro" | "atencao" | "erro" | "ok";
}) {
    const cor = tom === "atencao" ? cores.aviso
        : tom === "erro" ? cores.perigo
            : tom === "ok" ? cores.positivo
                : cores.apagado;

    return (
        <div
            style={{
                display: "flex",
                gap: 10,
                background: cores.superficieFunda,
                borderRadius: forma.raioPequeno,
                padding: "10px 12px"
            }}
        >
            <span aria-hidden="true" style={{ width: 2, borderRadius: 2, background: cor, flexShrink: 0 }} />
            <div style={{ fontSize: 13, lineHeight: 1.5, color: cores.corpo }}>{children}</div>
        </div>
    );
}

/**
 * Estado vazio de uma lista: um desenho de lista vazia dentro de um anel
 * tracejado, o que aconteceu e qual é o próximo passo.
 *
 * O anel é tracejado de propósito - contorno cheio parece um botão desabilitado,
 * e tracejado é a convenção de "espaço reservado, ainda sem conteúdo".
 *
 * O glifo era um X, e X é o símbolo de erro, recusa e fechar. Lista vazia não é
 * falha - é uma lista que ainda vai ser preenchida -, então aqui são três linhas
 * de lista que perdem opacidade de cima para baixo. E é SVG, nunca o caractere
 * `✕` ou um emoji: glifo de texto muda de tamanho e de linha de base conforme a
 * fonte do sistema e sai do centro do anel.
 */
export function EstadoVazio({ titulo, descricao }: { titulo: string; descricao: string; }) {
    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 5,
                padding: "28px 16px",
                textAlign: "center"
            }}
        >
            <span
                aria-hidden="true"
                style={{
                    width: 44,
                    height: 44,
                    marginBottom: 7,
                    borderRadius: "50%",
                    border: `1.5px dashed ${cores.borda}`,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: cores.apagado
                }}
            >
                <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                >
                    <path d="M5 7h14" />
                    <path d="M5 12h14" opacity="0.55" />
                    <path d="M5 17h8" opacity="0.28" />
                </svg>
            </span>

            <span style={{ fontSize: 14, fontWeight: 600, color: cores.texto }}>
                {titulo}
            </span>
            <span style={{ fontSize: 12, lineHeight: 1.5, color: cores.apagado, maxWidth: 300 }}>
                {descricao}
            </span>
        </div>
    );
}

/** Endereço de proxy ou qualquer valor que precise alinhar caractere a caractere. */
export function Codigo({ children }: { children: React.ReactNode; }) {
    return (
        <span style={{ fontFamily: mono, fontSize: 12, color: cores.corpo, wordBreak: "break-all" }}>
            {children}
        </span>
    );
}

/** Linha de rótulo e valor usada dentro do cartão de status. */
export function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode; }) {
    return (
        <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 20, fontSize: 13 }}>
            <span
                style={{
                    width: 62,
                    flexShrink: 0,
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    color: cores.apagado
                }}
            >
                {rotulo}
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, color: cores.corpo, minWidth: 0 }}>
                {children}
            </span>
        </div>
    );
}

/**
 * Botão de escolha em forma de pílula, usado nos atalhos de países.
 * Não usa o Button do Discord de propósito: ali o estado "escolhido" não existe,
 * e é justamente isso que precisa ficar claro aqui.
 */
export function Opcao({ ativo, children, aoClicar, titulo }: {
    ativo: boolean;
    children: React.ReactNode;
    aoClicar: () => void;
    /** texto de tooltip nativa, para explicar a opção sem poluir a tela */
    titulo?: string;
}) {
    return (
        <button
            type="button"
            title={titulo}
            aria-pressed={ativo}
            onClick={aoClicar}
            style={{
                padding: "5px 11px",
                borderRadius: forma.raioPilula,
                border: `1px solid ${ativo ? cores.marca : cores.borda}`,
                background: ativo ? cores.marca : "transparent",
                color: ativo ? "var(--white-500, #fff)" : cores.corpo,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                transition: "background 120ms ease, border-color 120ms ease"
            }}
        >
            {children}
        </button>
    );
}

/**
 * Barra de segmentos colados. Usada para escolher um protocolo sem misturar
 * isso com o campo de endereço.
 */
export function GrupoSegmentado({ children }: { children: React.ReactNode; }) {
    return (
        <div
            role="radiogroup"
            style={{
                display: "flex",
                gap: 4,
                padding: 4,
                background: cores.input,
                border: `1px solid ${cores.linha}`,
                borderRadius: forma.raio
            }}
        >
            {children}
        </div>
    );
}

export function Segmento({ ativo, children, aoClicar }: {
    ativo: boolean;
    children: React.ReactNode;
    aoClicar: () => void;
}) {
    return (
        <button
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={aoClicar}
            onMouseEnter={evento => {
                if (!ativo) evento.currentTarget.style.background = cores.realce;
            }}
            onMouseLeave={evento => {
                evento.currentTarget.style.background = ativo ? cores.marca : "transparent";
            }}
            style={{
                flex: 1,
                padding: "8px 0",
                border: "none",
                borderRadius: forma.raioPequeno,
                background: ativo ? cores.marca : "transparent",
                color: ativo ? "var(--white-500, #fff)" : cores.rotulo,
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.04em",
                cursor: "pointer"
            }}
        >
            {children}
        </button>
    );
}

/** Checkbox de uma linha. É um `div`, não um `button`: o Discord pinta
 * `button { color }` de preto neste tema e o rótulo sumiria no fundo. */
export function Marca({ marcado, children, aoClicar, compacto }: {
    marcado: boolean;
    children: React.ReactNode;
    aoClicar: () => void;
    /** altura de um campo, para sentar ao lado de host:porta */
    compacto?: boolean;
}) {
    return (
        <div
            role="checkbox"
            aria-checked={marcado}
            tabIndex={0}
            onClick={aoClicar}
            onKeyDown={evento => {
                if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    aoClicar();
                }
            }}
            style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                width: compacto ? "auto" : "100%",
                height: compacto ? 40 : undefined,
                flexShrink: 0,
                boxSizing: "border-box",
                background: cores.input,
                border: `1px solid ${marcado ? cores.marca : cores.linha}`,
                borderRadius: forma.raioPequeno,
                padding: compacto ? "0 12px" : "10px 12px",
                cursor: "pointer",
                color: cores.texto,
                WebkitTextFillColor: cores.texto,
                whiteSpace: "nowrap"
            }}
        >
            <Caixa marcado={marcado} />
            <span style={{ fontSize: 13, fontWeight: 600, color: cores.texto, WebkitTextFillColor: cores.texto }}>
                {children}
            </span>
        </div>
    );
}

/**
 * Interruptor de liga/desliga. O Vencord desenha os `OptionType.BOOLEAN` como
 * faixas de largura total, cada uma com o próprio título e a própria descrição
 * repetindo o rótulo: três opções ligadas viravam três blocos soltos sem relação
 * visível entre si. Aqui o controle é pequeno e mora na ponta da linha que ele
 * governa.
 *
 * É um `div` com `role="switch"` pelo mesmo motivo do `Marca`.
 */
export function Interruptor({ ligado, aoAlternar, rotuloAcessivel, desativado }: {
    ligado: boolean;
    aoAlternar: () => void;
    rotuloAcessivel: string;
    desativado?: boolean;
}) {
    const acionar = () => {
        if (!desativado) aoAlternar();
    };

    return (
        <div
            role="switch"
            aria-checked={ligado}
            aria-label={rotuloAcessivel}
            aria-disabled={desativado || undefined}
            tabIndex={desativado ? -1 : 0}
            onClick={acionar}
            onKeyDown={evento => {
                if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    acionar();
                }
            }}
            style={{
                position: "relative",
                width: 40,
                height: 24,
                flexShrink: 0,
                marginTop: 1,
                borderRadius: forma.raioPilula,
                background: ligado ? cores.marca : cores.desligado,
                cursor: desativado ? "default" : "pointer",
                transition: "background 140ms ease"
            }}
        >
            <span
                aria-hidden="true"
                style={{
                    position: "absolute",
                    top: 4,
                    left: ligado ? 20 : 4,
                    width: 16,
                    height: 16,
                    borderRadius: "50%",
                    background: "var(--white-500, #fff)",
                    transition: "left 140ms ease"
                }}
            />
        </div>
    );
}

/**
 * Linha de opção: nome à esquerda, uma frase do que ela faz embaixo e o controle
 * na ponta direita. Todas as opções ficam com a mesma métrica, e a coluna de
 * controles alinha por si só sem largura fixa.
 */
export function LinhaDeOpcao({ nome, descricao, selo, desativada, children }: {
    nome: string;
    descricao?: string;
    /** metadado colado no nome, como o aviso de que a opção só vale no boot */
    selo?: React.ReactNode;
    /** meio tom, para quando a opção depende de outra que está desligada */
    desativada?: boolean;
    /** o controle da direita: interruptor, etiqueta ou botão */
    children?: React.ReactNode;
}) {
    return (
        <div
            style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                opacity: desativada ? 0.45 : 1,
                transition: "opacity 140ms ease"
            }}
        >
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: cores.texto }}>{nome}</span>
                    {selo}
                </div>
                {descricao && (
                    <p style={{ margin: "3px 0 0", fontSize: 12, lineHeight: 1.45, color: cores.apagado }}>
                        {descricao}
                    </p>
                )}
            </div>
            {children}
        </div>
    );
}

/**
 * Recuo com guia vertical. Marca o que só existe por causa da opção logo acima,
 * em vez de sumir da tela quando ela é desligada: opção que desaparece não
 * ensina que existe uma dependência, só parece um bug.
 */
export function Aninhado({ children }: { children: React.ReactNode; }) {
    return (
        <div
            style={{
                marginLeft: 1,
                paddingLeft: 15,
                borderLeft: `2px solid ${cores.linha}`,
                display: "flex",
                flexDirection: "column",
                gap: 14,
                minWidth: 0
            }}
        >
            {children}
        </div>
    );
}

/** Campo de texto do próprio plugin.
 *
 * A moldura fica num `div`, nunca no `input`. O Discord zera `border` (e às
 * vezes `background`) de qualquer input nativo no modal de configurações, o que
 * fazia a borda vermelha do erro desaparecer em vez de aparecer.
 */
export function CampoTexto({ valor, aoMudar, aoColar, aoSair, placeholder, senha, rotulo, erro }: {
    valor: string;
    aoMudar: (valor: string) => void;
    /**
     * Recebe o texto da área de transferência antes de ele entrar no campo.
     * Devolver `true` significa "eu tratei", e a colagem padrão é cancelada.
     *
     * Existe porque colagem e digitação não são a mesma coisa: um campo que
     * tenta reinterpretar o valor a cada tecla embaralha o texto no meio da
     * digitação, enquanto a colagem chega inteira num evento só.
     */
    aoColar?: (texto: string) => boolean;
    /** última chance de normalizar o valor, quando o campo perde o foco */
    aoSair?: (valor: string) => void;
    placeholder?: string;
    senha?: boolean;
    rotulo?: string;
    /** borda vermelha quando a verificação achou este campo vazio ou inválido */
    erro?: boolean;
}) {
    const [focado, definirFocado] = useState(false);
    const moldura = erro
        ? `inset 0 0 0 2px ${cores.perigoSolido}, 0 0 0 3px rgba(237, 66, 69, 0.28)`
        : focado
            ? `inset 0 0 0 2px ${cores.marca}`
            : `inset 0 0 0 1px ${cores.linha}`;

    return (
        <label style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
            {rotulo && <Rotulo perigo={erro}>{rotulo}</Rotulo>}
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    height: 40,
                    padding: "0 12px",
                    borderRadius: forma.raioPequeno,
                    background: erro ? "rgba(237, 66, 69, 0.12)" : cores.input,
                    boxShadow: moldura
                }}
            >
                <input
                    type={senha ? "password" : "text"}
                    value={valor}
                    aria-invalid={erro || undefined}
                    onChange={evento => aoMudar(evento.currentTarget.value)}
                    onPaste={evento => {
                        if (!aoColar) return;
                        const texto = evento.clipboardData?.getData("text") ?? "";
                        if (texto && aoColar(texto)) evento.preventDefault();
                    }}
                    onFocus={() => definirFocado(true)}
                    onBlur={evento => {
                        definirFocado(false);
                        aoSair?.(evento.currentTarget.value);
                    }}
                    placeholder={placeholder}
                    autoComplete={senha ? "new-password" : "off"}
                    spellCheck={false}
                    style={{
                        flex: 1,
                        minWidth: 0,
                        height: "100%",
                        padding: 0,
                        border: "none",
                        outline: "none",
                        boxShadow: "none",
                        background: "transparent",
                        color: cores.texto,
                        fontFamily: senha ? undefined : mono,
                        fontSize: 13
                    }}
                />
            </div>
        </label>
    );
}

/** Link discreto para ações secundárias, como limpar uma seleção. */
export function Acao({ children, aoClicar }: { children: React.ReactNode; aoClicar: () => void; }) {
    return (
        <button
            type="button"
            onClick={aoClicar}
            style={{
                background: "none",
                border: "none",
                padding: 0,
                color: cores.marca,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer"
            }}
        >
            {children}
        </button>
    );
}

/**
 * Botão compacto de contorno. É um `div`, não um `button`: o Discord pinta
 * `button { color }` de preto neste tema e o rótulo sumiria no fundo.
 *
 * `icone` vira um quadrado (usar, remover). O tom escolhe a cor da borda.
 */
export function BotaoContorno({ children, aoClicar, perigo, rotulo, tom, icone, desativado }: {
    children: React.ReactNode;
    aoClicar?: () => void;
    perigo?: boolean;
    rotulo?: string;
    tom?: "marca" | "perigo" | "positivo" | "neutro";
    /** quadrado 28x28, para + e × */
    icone?: boolean;
    desativado?: boolean;
}) {
    const efetivo = tom ?? (perigo ? "perigo" : "neutro");
    const cor = efetivo === "perigo" ? cores.perigoSolido
        : efetivo === "marca" ? cores.marca
            : efetivo === "positivo" ? cores.positivo
                : cores.corpo;
    const borda = efetivo === "perigo"
        ? "rgba(237, 66, 69, 0.55)"
        : efetivo === "marca"
            ? `color-mix(in srgb, ${cores.marca} 55%, transparent)`
            : efetivo === "positivo"
                ? `color-mix(in srgb, ${cores.positivo} 55%, transparent)`
                : cores.linha;
    const hover = efetivo === "perigo"
        ? "rgba(237, 66, 69, 0.12)"
        : efetivo === "marca"
            ? `color-mix(in srgb, ${cores.marca} 14%, transparent)`
            : efetivo === "positivo"
                ? `color-mix(in srgb, ${cores.positivo} 14%, transparent)`
                : cores.realce;

    return (
        <div
            role="button"
            aria-label={rotulo}
            aria-disabled={desativado || undefined}
            tabIndex={desativado ? -1 : 0}
            onClick={evento => {
                evento.stopPropagation();
                if (!desativado) aoClicar?.();
            }}
            onKeyDown={evento => {
                evento.stopPropagation();
                if (desativado) return;
                if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    aoClicar?.();
                }
            }}
            onMouseEnter={evento => {
                if (!desativado) evento.currentTarget.style.background = hover;
            }}
            onMouseLeave={evento => {
                evento.currentTarget.style.background = "transparent";
            }}
            style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                width: icone ? 28 : undefined,
                height: icone ? 28 : undefined,
                minWidth: icone ? 28 : undefined,
                boxSizing: "border-box",
                padding: icone ? 0 : "6px 10px",
                borderRadius: forma.raioPequeno,
                border: `1px solid ${borda}`,
                background: "transparent",
                color: cor,
                WebkitTextFillColor: cor,
                fontSize: icone ? 16 : 12,
                fontWeight: icone ? 700 : 600,
                lineHeight: 1,
                cursor: desativado ? "default" : "pointer",
                opacity: desativado ? 0.55 : 1,
                userSelect: "none"
            }}
        >
            {children}
        </div>
    );
}
