/*
 * ANPDown - plugin para Equicord/Vencord
 * Cartão do tipo de proxy: a escolha entre os dois sistemas e, logo abaixo da
 * régua, os ajustes que só existem dentro do sistema escolhido.
 *
 * Antes isso eram três blocos irmãos e soltos na tela - um divisor de seção, uma
 * lista suspensa e um cartão de formulário -, e nada dizia que os dois últimos
 * dependiam do primeiro. Aqui a dependência é o próprio desenho: o que vem
 * depois da régua está dentro do cartão da escolha, então trocar a escolha
 * visivelmente troca o conteúdo do mesmo cartão.
 *
 * O componente não sabe o que vem depois da régua. Ele recebe isso pronto em
 * `children`, o que mantém protocolos, coleta e formulário fora daqui e este
 * arquivo livre de qualquer import das settings.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React } from "@webpack/common";

import { FonteDeProxy } from "../shared";
import {
    CartaoComFaixa,
    CartaoDeEscolha,
    CorpoDeCartao,
    Divisor,
    Etiqueta,
    FaixaDeCartao,
    GradeDeEscolhas,
    Selo
} from "./base";
import { cores } from "./cores";

interface Props {
    fonte: FonteDeProxy;
    aoMudarFonte: (fonte: FonteDeProxy) => void;
    /** os ajustes do sistema escolhido: protocolos e coleta, ou o formulário */
    children: React.ReactNode;
}

export function Conexao({ fonte, aoMudarFonte, children }: Props) {
    const manuais = fonte === "manuais";

    return (
        <CartaoComFaixa>
            <FaixaDeCartao>
                <span style={{ fontSize: 14, fontWeight: 700, color: cores.texto }}>
                    Tipo de proxy
                </span>
                <span aria-hidden="true" style={{ flex: 1 }} />
                <Etiqueta tom="marca">{manuais ? "Próprias" : "Gratuitas"}</Etiqueta>
            </FaixaDeCartao>

            <CorpoDeCartao espaco={14}>
                <GradeDeEscolhas>
                    <CartaoDeEscolha
                        marcado={!manuais}
                        titulo="Proxies gratuitas"
                        descricao="O plugin busca, testa e troca de endereço sozinho. Nada para preencher."
                        aoClicar={() => aoMudarFonte("gratuitas")}
                    />
                    <CartaoDeEscolha
                        marcado={manuais}
                        titulo="Minhas proxies"
                        descricao="Você informa os endereços. Estáveis e rápidas, mas nada é buscado sozinho."
                        aoClicar={() => aoMudarFonte("manuais")}
                    />
                </GradeDeEscolhas>

                {/* O selo fica aqui, e não na faixa: o que exige boot novo é a
                    troca de sistema, não os ajustes que vêm depois da régua. */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Selo tom="atencao">reinicia</Selo>
                    <span style={{ fontSize: 12, lineHeight: 1.5, color: cores.apagado }}>
                        Trocar de sistema só vale por completo no próximo boot do Discord.
                    </span>
                </div>

                <Divisor sangra />

                {children}
            </CorpoDeCartao>
        </CartaoComFaixa>
    );
}
