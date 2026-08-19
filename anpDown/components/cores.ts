/*
 * ANPDown - plugin para Equicord/Vencord
 * Tokens visuais compartilhados pela interface do plugin. Tudo sai das variáveis
 * CSS do próprio Discord, então o plugin acompanha o tema (claro, escuro,
 * midnight) sem nenhuma cor fixa em lugar nenhum.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * Superfícies e bordas saem de `color-mix` sobre a cor de texto, e não dos
 * tokens de fundo do Discord, pelo mesmo motivo já anotado no `linha` mais
 * abaixo: `--background-secondary` e `--background-modifier-accent` são quase
 * transparentes em vários temas. No modal de configurações o fundo atrás do
 * cartão já é essa mesma cor, então cartão, faixa e etiquetas ficavam
 * invisíveis: só a moldura da marca aparecia, e apenas com proxy ativa.
 *
 * Derivar da cor do texto é à prova de tema: ela sempre contrasta com o fundo
 * em que está, seja claro, escuro ou midnight. E como são camadas
 * translúcidas, cada nível aninhado (cartão < faixa < etiqueta) fica um passo
 * mais claro sozinho, o que é exatamente a hierarquia desejada.
 */
const TINTA = "var(--header-primary, #fff)";

export const cores = {
    /** superfície dos cartões: um degrau acima do fundo atrás dele */
    superficie: `color-mix(in srgb, ${TINTA} 4%, transparent)`,
    /** superfície interna, para faixas e etiquetas lerem sobre o cartão */
    superficieFunda: `color-mix(in srgb, ${TINTA} 9%, transparent)`,
    /**
     * Mesmo tom da superfície, mas com um fundo sólido por baixo. As duas
     * variantes translúcidas acima deixam passar o que está atrás - o que é
     * o efeito certo para o cartão em repouso, mas é o errado para o
     * cabeçalho fixo da lista: enquanto rola, as linhas por baixo aparecem
     * por trás do texto do cabeçalho e as duas ficam embaralhadas. Aqui a
     * mesma tinta é pintada sobre `--background-primary`, que é a camada
     * mais de baixo do próprio Discord e por isso não fica transparente nos
     * temas onde `--background-secondary` fica.
     */
    superficieOpaca: `linear-gradient(color-mix(in srgb, ${TINTA} 4%, transparent), color-mix(in srgb, ${TINTA} 4%, transparent)), var(--background-primary, #232428)`,
    /**
     * Mesma ideia acima, mas no tom da superfície interna. Usado pela
     * `Etiqueta`: um selo translúcido de 9% encostado direto na borda de
     * outro elemento (como o contador "N na lista" colado na régua da lista
     * abaixo dele) deixa a emenda dos dois visível como uma mancha escura,
     * em vez de um selo com fundo próprio e definido.
     */
    superficieFundaOpaca: `linear-gradient(color-mix(in srgb, ${TINTA} 9%, transparent), color-mix(in srgb, ${TINTA} 9%, transparent)), var(--background-primary, #232428)`,
    /** realce de linha sob o cursor */
    realce: "var(--background-modifier-hover)",
    /** realce de linha selecionada */
    selecionado: "var(--background-modifier-selected)",

    /** borda externa: um degrau mais forte que o divisor interno */
    borda: `color-mix(in srgb, ${TINTA} 28%, transparent)`,

    /** títulos e valores em destaque */
    texto: "var(--header-primary, var(--text-normal))",
    /** texto corrido */
    corpo: "var(--text-normal)",
    /** rótulos, legendas e tudo que é secundário */
    apagado: "var(--text-muted)",
    /** rótulo de campo: um degrau acima do muted, para continuar lendo no tema escuro */
    rotulo: "var(--header-secondary, var(--text-muted))",
    /** fundo de input, distinto do cartão; fallback translúcido pelo mesmo motivo */
    input: `var(--input-background, color-mix(in srgb, ${TINTA} 9%, transparent))`,
    /** divisor interno, sem depender da borda do Discord que às vezes some */
    linha: `color-mix(in srgb, ${TINTA} 20%, transparent)`,

    marca: "var(--brand-500, var(--brand-experiment))",
    /**
     * Fundo de item escolhido: a cor da marca diluída o bastante para o texto
     * continuar sendo lido por cima dela em qualquer tema.
     */
    marcaFraca: "color-mix(in srgb, var(--brand-500, var(--brand-experiment)) 14%, transparent)",
    /**
     * Trilho de interruptor desligado. Sai da cor do texto, e não de um
     * `--primary-*`, para dar cinza médio tanto no tema claro quanto no escuro:
     * um token fixo do Discord ficaria quase invisível em um dos dois.
     */
    desligado: `color-mix(in srgb, ${TINTA} 38%, transparent)`,
    positivo: "var(--text-positive)",
    perigo: "var(--text-danger)",
    /**
     * Vermelho do Discord em hex. `var(--text-danger)` às vezes não é uma cor
     * pronta (token RGB), e `color-mix` com ela invalida a propriedade inteira:
     * a borda some em vez de ficar vermelha. Este valor não some.
     */
    perigoSolido: "#ed4245",
    aviso: "var(--text-warning)"
};

/** Raios e espaçamentos: manter estes valores é o que dá ritmo à tela. */
export const forma = {
    raio: 10,
    raioPequeno: 6,
    raioPilula: 999
};

/** Fonte monoespaçada do Discord, para endereços de proxy, códigos e latências. */
export const mono = "var(--font-code, ui-monospace, SFMono-Regular, Menlo, monospace)";
