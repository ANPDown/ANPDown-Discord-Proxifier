/*
 * ANPDown - plugin para Equicord/Vencord
 * Cartão de comportamento: o que continua passando pela proxy depois que a
 * sessão abre, e o que o plugin faz quando a conexão cai.
 *
 * Eram quatro faixas nativas do Vencord empilhadas, cada uma com o próprio
 * título e uma descrição que repetia o título. As duas últimas dependiam da
 * reconexão protegida e simplesmente desapareciam quando ela era desligada, o
 * que parecia defeito em vez de dependência. Aqui as três viram linhas de um
 * cartão só, e as dependentes ficam sempre visíveis, recuadas atrás de uma guia
 * vertical e em meio tom quando a de cima está desligada.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import {
    Aninhado,
    CartaoComFaixa,
    CartaoDeEscolha,
    CorpoDeCartao,
    Divisor,
    Etiqueta,
    FaixaDeCartao,
    Interruptor,
    LinhaDeOpcao,
    Rotulo,
    Selo
} from "./base";
import { cores } from "./cores";

/**
 * Os três modos, com o nome curto que vai para a etiqueta da faixa e a frase que
 * explica a troca. Ficam aqui, e não nas settings, porque são texto de tela.
 */
const MODOS = [
    {
        id: "guardiao",
        curto: "Guardião",
        titulo: "Guardião",
        descricao: "Só o gateway continua pela proxy. Bypass permanente com a velocidade normal em todo o resto - é o equilíbrio recomendado."
    },
    {
        id: "boot",
        curto: "Só no boot",
        titulo: "Só no boot",
        descricao: "A proxy sai depois do login. Velocidade máxima, mas o bypass vale só até a próxima reconexão."
    },
    {
        id: "total",
        curto: "Total",
        titulo: "Tudo pela proxy",
        descricao: "A sessão inteira segue proxeada, inclusive imagens e vídeo. É o mais discreto e o mais lento."
    }
] as const;

interface Props {
    modo: string;
    autoReconectar: boolean;
    reentrarNaVoz: boolean;
    rotacionarAoFalhar: boolean;
    aoMudarModo: (modo: string) => void;
    aoMudarAutoReconectar: (valor: boolean) => void;
    aoMudarReentrarNaVoz: (valor: boolean) => void;
    aoMudarRotacionar: (valor: boolean) => void;
}

export function Comportamento({
    modo,
    autoReconectar,
    reentrarNaVoz,
    rotacionarAoFalhar,
    aoMudarModo,
    aoMudarAutoReconectar,
    aoMudarReentrarNaVoz,
    aoMudarRotacionar
}: Props) {
    const escolhido = MODOS.find(item => item.id === modo) ?? MODOS[0];

    return (
        <CartaoComFaixa>
            <FaixaDeCartao>
                <span style={{ fontSize: 14, fontWeight: 700, color: cores.texto }}>
                    Comportamento
                </span>
                <span aria-hidden="true" style={{ flex: 1 }} />
                <Etiqueta tom="marca">{escolhido.curto}</Etiqueta>
            </FaixaDeCartao>

            <CorpoDeCartao espaco={14}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Rotulo>Depois do login</Rotulo>
                    <Selo tom="atencao">reinicia</Selo>
                </div>

                {/* Empilhados, não em grade: cada modo precisa de uma frase para
                    ser escolhido com consciência, e três colunas de texto nessa
                    largura de modal viram três parágrafos ilegíveis. */}
                <div role="radiogroup" aria-label="O que continua pela proxy depois do login" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {MODOS.map(item => (
                        <CartaoDeEscolha
                            key={item.id}
                            marcado={escolhido.id === item.id}
                            titulo={item.titulo}
                            descricao={item.descricao}
                            aoClicar={() => aoMudarModo(item.id)}
                        />
                    ))}
                </div>

                <Divisor sangra />

                <LinhaDeOpcao
                    nome="Reconexão protegida"
                    descricao="Segurar o gateway quando a conexão cai e reaplicar a proxy antes de deixar sair. Dispensa Ctrl+R."
                >
                    <Interruptor
                        ligado={autoReconectar}
                        rotuloAcessivel="Reconexão protegida"
                        aoAlternar={() => aoMudarAutoReconectar(!autoReconectar)}
                    />
                </LinhaDeOpcao>

                <Aninhado>
                    <LinhaDeOpcao
                        nome="Reentrar na voz"
                        descricao="Sair e voltar ao canal depois de um conserto, para o Discord reavaliar sua região."
                        desativada={!autoReconectar}
                    >
                        <Interruptor
                            ligado={autoReconectar && reentrarNaVoz}
                            desativado={!autoReconectar}
                            rotuloAcessivel="Reentrar na voz"
                            aoAlternar={() => aoMudarReentrarNaVoz(!reentrarNaVoz)}
                        />
                    </LinhaDeOpcao>

                    <LinhaDeOpcao
                        nome="Trocar de proxy ao falhar"
                        descricao="Se a proxy morrer e o gateway não voltar em cerca de 20 segundos, pular para a próxima da lista."
                        desativada={!autoReconectar}
                    >
                        <Interruptor
                            ligado={autoReconectar && rotacionarAoFalhar}
                            desativado={!autoReconectar}
                            rotuloAcessivel="Trocar de proxy ao falhar"
                            aoAlternar={() => aoMudarRotacionar(!rotacionarAoFalhar)}
                        />
                    </LinhaDeOpcao>

                    {!autoReconectar && (
                        <span style={{ fontSize: 11, lineHeight: 1.5, color: cores.apagado }}>
                            Estas duas só agem durante um conserto, então dependem da reconexão protegida.
                        </span>
                    )}
                </Aninhado>
            </CorpoDeCartao>
        </CartaoComFaixa>
    );
}
