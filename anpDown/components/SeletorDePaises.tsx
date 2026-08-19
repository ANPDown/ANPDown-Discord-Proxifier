/*
 * ANPDown - plugin para Equicord/Vencord
 * Seletor dos países aceitos na busca de proxies gratuitas.
 *
 * Lista agrupada por região, com atalhos de seleção. Este componente é o único
 * que escreve a seleção.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { React } from "@webpack/common";

import { CODIGOS_PERMITIDOS, PAISES, PRESETS } from "../paises";
import { listaDePaises } from "../shared";
import { Acao, CartaoComFaixa, CorpoDeCartao, Divisor, Etiqueta, FaixaDeCartao, Opcao } from "./base";
import { cores, forma } from "./cores";
import { ListaDePaises } from "./visoes/ListaDePaises";

interface Props {
    /** códigos já salvos, no formato "US,DE,NL" */
    valorInicial: string;
    aoMudar: (codigos: string) => void;
}

export function SeletorDePaises({ valorInicial, aoMudar }: Props) {
    const [codigos, definirCodigos] = React.useState(
        // Códigos salvos por versões antigas, de regiões que saíram, são descartados.
        () => listaDePaises(valorInicial).filter(c => CODIGOS_PERMITIDOS.includes(c))
    );
    const selecionados = React.useMemo(() => new Set(codigos), [codigos]);

    /** Único caminho de escrita: normaliza, guarda no estado e salva nas settings. */
    const aplicar = (novos: string[]) => {
        const unicos = Array.from(new Set(novos.filter(c => CODIGOS_PERMITIDOS.includes(c))));
        definirCodigos(unicos);
        aoMudar(unicos.join(","));
    };

    const alternar = (codigo: string) => {
        const proximos = new Set(selecionados);
        if (proximos.has(codigo)) proximos.delete(codigo);
        else proximos.add(codigo);
        aplicar([...proximos]);
    };

    const alternarConjunto = (alvo: string[]) => {
        const todosMarcados = alvo.every(c => selecionados.has(c));
        const proximos = new Set(selecionados);
        alvo.forEach(c => todosMarcados ? proximos.delete(c) : proximos.add(c));
        aplicar([...proximos]);
    };

    const presetAtivo = PRESETS.find(preset =>
        preset.codigos.length === selecionados.size
        && preset.codigos.every(c => selecionados.has(c)));

    return (
        <CartaoComFaixa>
            <FaixaDeCartao>
                <span style={{ fontSize: 14, fontWeight: 700, color: cores.texto }}>
                    Países de saída
                </span>
                <span aria-hidden="true" style={{ flex: 1 }} />
                <Etiqueta tom={selecionados.size ? "marca" : "neutro"}>
                    {selecionados.size ? `${selecionados.size} marcados` : "qualquer país"}
                </Etiqueta>
            </FaixaDeCartao>

            <CorpoDeCartao espaco={12}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {PRESETS.map(preset => (
                        <Opcao
                            key={preset.id}
                            ativo={presetAtivo?.id === preset.id}
                            titulo={preset.descricao}
                            aoClicar={() => aplicar(preset.codigos)}
                        >
                            {preset.nome}
                        </Opcao>
                    ))}
                </div>

                <Divisor sangra />

                {/* Fundo e borda de campo, não de cartão: aqui dentro já é o corpo
                    de um cartão, e repetir a superfície elevada empilharia duas
                    molduras quase iguais em volta da mesma lista. */}
                <div
                    role="group"
                    aria-label="Países disponíveis"
                    style={{
                        maxHeight: 320,
                        overflowY: "auto",
                        background: cores.input,
                        border: `1px solid ${cores.linha}`,
                        borderRadius: forma.raioPequeno,
                        padding: 12
                    }}
                >
                    <ListaDePaises
                        paises={PAISES}
                        selecionados={selecionados}
                        alternar={alternar}
                        alternarConjunto={alternarConjunto}
                    />
                </div>

                {selecionados.size > 0 && (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ fontSize: 12, lineHeight: 1.5, color: cores.apagado }}>
                            {`${selecionados.size} ${selecionados.size === 1 ? "país" : "países"} na busca de proxies.`}
                        </span>
                        <Acao aoClicar={() => aplicar([])}>Limpar</Acao>
                    </div>
                )}
            </CorpoDeCartao>
        </CartaoComFaixa>
    );
}
