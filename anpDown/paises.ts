/*
 * ANPDown - plugin para Equicord/Vencord
 * Países selecionáveis na busca de proxies gratuitas, com nomes em português.
 *
 * Só existem países da América do Sul e da América do Norte/Central: são as
 * regiões com latência utilizável a partir do Brasil. Proxies de qualquer outra
 * região são descartadas antes de serem testadas.
 *
 * Nenhum emoji de bandeira é usado em lugar nenhum do plugin. A identificação é
 * sempre pelo código ISO de duas letras, que renderiza igual em qualquer sistema
 * e alinha em fonte monoespaçada.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export type Regiao = "América do Sul" | "América do Norte";

export interface Pais {
    /** código ISO 3166-1 alpha-2 */
    codigo: string;
    nome: string;
    /** região usada para agrupar e ordenar por proximidade do Brasil */
    regiao: Regiao;
    /** true para países com boa latência medida a partir do Brasil */
    boaLatencia?: boolean;
}

export const PAISES: Pais[] = [
    // América do Sul: menor latência a partir do Brasil.
    { codigo: "AR", nome: "Argentina", regiao: "América do Sul", boaLatencia: true },
    { codigo: "CL", nome: "Chile", regiao: "América do Sul", boaLatencia: true },
    { codigo: "UY", nome: "Uruguai", regiao: "América do Sul", boaLatencia: true },
    { codigo: "PY", nome: "Paraguai", regiao: "América do Sul", boaLatencia: true },
    { codigo: "BO", nome: "Bolívia", regiao: "América do Sul" },
    { codigo: "PE", nome: "Peru", regiao: "América do Sul", boaLatencia: true },
    { codigo: "CO", nome: "Colômbia", regiao: "América do Sul", boaLatencia: true },
    { codigo: "EC", nome: "Equador", regiao: "América do Sul" },
    { codigo: "VE", nome: "Venezuela", regiao: "América do Sul" },

    // América do Norte e Central.
    { codigo: "US", nome: "Estados Unidos", regiao: "América do Norte", boaLatencia: true },
    { codigo: "CA", nome: "Canadá", regiao: "América do Norte" },
    { codigo: "MX", nome: "México", regiao: "América do Norte" },
    { codigo: "PA", nome: "Panamá", regiao: "América do Norte", boaLatencia: true },
    { codigo: "CR", nome: "Costa Rica", regiao: "América do Norte" },
    { codigo: "DO", nome: "República Dominicana", regiao: "América do Norte" },
    { codigo: "GT", nome: "Guatemala", regiao: "América do Norte" }
];

const POR_CODIGO = new Map(PAISES.map(p => [p.codigo, p]));

/** Universo aceito pelo plugin: nada fora das Américas entra. */
export const CODIGOS_PERMITIDOS = PAISES.map(p => p.codigo);

/** Países de ping baixo, que já vêm marcados de fábrica na instalação. */
export const CODIGOS_DE_PING_BAIXO = PAISES.filter(p => p.boaLatencia).map(p => p.codigo);

export function nomeDoPais(codigo: string | null | undefined) {
    if (!codigo) return "país desconhecido";
    return POR_CODIGO.get(codigo.toUpperCase())?.nome ?? codigo.toUpperCase();
}

/**
 * Texto curto usado em toasts e no painel, no formato `Argentina (AR)`.
 * É o substituto das bandeiras: informa o mesmo sem depender de emoji.
 */
export function rotuloDoPais(codigo: string | null | undefined) {
    if (!codigo) return "país desconhecido";

    const upper = codigo.toUpperCase();
    const pais = POR_CODIGO.get(upper);
    return pais ? `${pais.nome} (${upper})` : upper;
}

/**
 * Atalhos de seleção oferecidos no seletor. O primeiro é o padrão de fábrica,
 * então a ordem aqui também é a ordem de prioridade mostrada na tela.
 */
export const PRESETS: { id: string; nome: string; descricao: string; codigos: string[]; }[] = [
    {
        id: "rapidas",
        nome: "Ping mais baixo",
        descricao: "Países com a menor latência medida a partir do Brasil.",
        codigos: CODIGOS_DE_PING_BAIXO
    },
    {
        id: "qualquer",
        nome: "Qualquer país",
        descricao: "Marca todos os países da lista.",
        codigos: [...CODIGOS_PERMITIDOS]
    }
];

/** Ordem de exibição das regiões: da mais próxima do Brasil para a mais distante. */
export const REGIOES: Regiao[] = [
    "América do Sul",
    "América do Norte"
];

/** Agrupa países por região, na ordem de REGIOES, pulando regiões sem itens. */
export function agruparPorRegiao(paises: Pais[]): [Regiao, Pais[]][] {
    return REGIOES
        .map(regiao => [regiao, paises.filter(p => p.regiao === regiao)] as [Regiao, Pais[]])
        .filter(([, itens]) => itens.length > 0);
}
