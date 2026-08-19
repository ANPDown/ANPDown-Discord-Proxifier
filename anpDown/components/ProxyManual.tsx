/*
 * ANPDown - plugin para Equicord/Vencord
 * Formulário do sistema de proxies próprias: protocolo, host:porta, autenticação
 * opcional e o botão que testa o handshake com o gateway. Só entra na lista o
 * endereço que passou. O rascunho nunca é gravado enquanto se digita.
 *
 * Não traz moldura própria: mora dentro do cartão de conexão, abaixo da régua
 * que o separa da escolha do tipo de proxy. Cartão dentro de cartão só empilhava
 * duas bordas com uma calha morta entre elas.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button, React, showToast, Toasts } from "@webpack/common";

import { nativo } from "../ipc";
import {
    analisarColagem,
    analisarProxy,
    comporProxy,
    EsquemaProxy,
    ESQUEMAS_PROXY,
    MAX_PROXIES_PROPRIAS,
    REGEX_ENDERECO
} from "../shared";
import { CampoTexto, Divisor, GrupoSegmentado, Marca, Rotulo, Segmento } from "./base";
import { cores } from "./cores";

type CampoComErro = "endereco" | "usuario" | "senha";

export type ResultadoDaAdicao = "ok" | "duplicada" | "cheia";

function toast(texto: string, tipo: "ok" | "erro") {
    showToast(
        `ANPDown · ${texto}`,
        tipo === "erro" ? Toasts.Type.FAILURE : Toasts.Type.SUCCESS
    );
}

function credencialValida(valor: string) {
    return /^[^:@/\s]{1,128}$/.test(valor);
}

interface Props {
    lista: string[];
    aoAdicionar: (proxy: string) => ResultadoDaAdicao;
}

export function ProxyManual({ lista, aoAdicionar }: Props) {
    const [esquema, definirEsquema] = React.useState<EsquemaProxy>("socks5");
    const [endereco, definirEndereco] = React.useState("");
    const [autenticar, definirAutenticar] = React.useState(false);
    const [usuario, definirUsuario] = React.useState("");
    const [senha, definirSenha] = React.useState("");
    const [ocupado, definirOcupado] = React.useState(false);
    const [erros, definirErros] = React.useState<Set<CampoComErro>>(new Set());

    const limparErro = (campo: CampoComErro) => {
        definirErros(atual => {
            if (!atual.has(campo)) return atual;
            const proximo = new Set(atual);
            proximo.delete(campo);
            return proximo;
        });
    };

    /**
     * Reparte uma proxy completa nos campos do formulário. Devolve `false` se o
     * texto não for uma proxy reconhecível, para quem chamou decidir o que fazer.
     *
     * Só roda na colagem e ao sair do campo, nunca a cada tecla: reinterpretar o
     * valor durante a digitação reescreve o campo no meio da frase, e o resto do
     * que se está digitando passa a ser concatenado no lugar errado.
     */
    const repartir = (texto: string) => {
        /* O esquema já escolhido entra como padrão: colar "host:porta" puro não
           deve reverter o protocolo que o usuário selecionou à mão. */
        const url = analisarColagem(texto, esquema);
        if (!url) return false;

        definirEsquema(url.esquema);
        definirEndereco(`${url.host}:${url.porta}`);

        if (url.usuario) {
            definirAutenticar(true);
            definirUsuario(url.usuario);
            definirSenha(url.senha);
            /* Sem isso a repartição é invisível: os campos de login ficam fora de
               vista até a seção de autenticação abrir, e parecia que metade da
               linha colada tinha sido descartada. */
            toast("Proxy reconhecida: protocolo e login preenchidos.", "ok");
        }

        definirErros(new Set());
        return true;
    };

    const aoEndereco = (texto: string) => {
        definirEndereco(texto);
        limparErro("endereco");
    };

    const adicionar = async () => {
        const faltando = new Set<CampoComErro>();
        const enderecoLimpo = endereco.trim();
        const casou = REGEX_ENDERECO.exec(enderecoLimpo);
        const porta = casou ? Number(casou[2]) : 0;
        if (!casou || !Number.isInteger(porta) || porta < 1 || porta > 65535)
            faltando.add("endereco");
        if (autenticar) {
            if (!credencialValida(usuario.trim())) faltando.add("usuario");
            if (!credencialValida(senha)) faltando.add("senha");
        }

        if (faltando.size) {
            definirErros(faltando);
            if (faltando.has("endereco") && faltando.size === 1)
                toast("Preencha o host e a porta.", "erro");
            else if (!faltando.has("endereco"))
                toast("Preencha usuário e senha.", "erro");
            else
                toast("Preencha os campos marcados em vermelho.", "erro");
            return;
        }

        const composto = comporProxy({
            esquema,
            endereco,
            usuario: autenticar ? usuario : "",
            senha: autenticar ? senha : ""
        });
        if (!composto) {
            definirErros(new Set(["endereco"]));
            toast("Esse endereço não fecha. Confira host e porta.", "erro");
            return;
        }

        if (lista.length >= MAX_PROXIES_PROPRIAS) {
            toast("No máximo 10 proxies na lista.", "erro");
            return;
        }

        const identidade = analisarProxy(composto)?.identidade;
        if (identidade && lista.some(item => analisarProxy(item)?.identidade === identidade)) {
            toast("Essa proxy já está na lista.", "erro");
            return;
        }

        if (!nativo) {
            toast("O teste só roda no Discord de computador.", "erro");
            return;
        }

        definirErros(new Set());
        definirOcupado(true);
        try {
            const resultado = await nativo.testarProxy(composto);
            if (!resultado.ok) {
                toast(resultado.erro ?? "A proxy não respondeu.", "erro");
                return;
            }

            const saida = aoAdicionar(composto);
            if (saida === "duplicada") {
                toast("Essa proxy já está na lista.", "erro");
                return;
            }
            if (saida === "cheia") {
                toast("No máximo 10 proxies na lista.", "erro");
                return;
            }

            definirEndereco("");
            definirUsuario("");
            definirSenha("");
            definirAutenticar(false);
            definirErros(new Set());
            toast(`Adicionada. Gateway respondeu em ${resultado.latenciaMs}ms${resultado.pais ? ` · ${resultado.pais}` : ""}.`, "ok");
        } catch (e) {
            console.error("[ANPDown] Teste da proxy própria falhou", e);
            toast("Não consegui falar com o processo do app.", "erro");
        } finally {
            definirOcupado(false);
        }
    };

    const cheia = lista.length >= MAX_PROXIES_PROPRIAS;

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <Rotulo>Protocolo</Rotulo>
                <GrupoSegmentado>
                    {ESQUEMAS_PROXY.map(item => (
                        <Segmento
                            key={item.id}
                            ativo={esquema === item.id}
                            aoClicar={() => definirEsquema(item.id)}
                        >
                            {item.rotulo}
                        </Segmento>
                    ))}
                </GrupoSegmentado>
            </div>

            <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <CampoTexto
                        rotulo="Host e porta"
                        valor={endereco}
                        aoMudar={aoEndereco}
                        aoColar={repartir}
                        /* Quem digitou a linha inteira à mão também tem a
                           repartição feita, ao sair do campo. Se o campo já tem
                           só host:porta, não há nada a repartir. */
                        aoSair={valor => {
                            if (!REGEX_ENDERECO.test(valor.trim())) repartir(valor);
                        }}
                        /* um endereço plausível ensina o formato de uma vez: com
                           "host:porta" ainda restava dúvida sobre onde vai a porta
                           e se o host aceita nome ou só número */
                        placeholder="185.199.229.156:7492"
                        erro={erros.has("endereco")}
                    />
                </div>
                <Marca
                    compacto
                    marcado={autenticar}
                    aoClicar={() => {
                        const proximo = !autenticar;
                        definirAutenticar(proximo);
                        if (!proximo) {
                            limparErro("usuario");
                            limparErro("senha");
                        }
                    }}
                >
                    Autenticação
                </Marca>
            </div>

            {autenticar && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                    <CampoTexto
                        rotulo="Usuário"
                        valor={usuario}
                        aoMudar={proximo => {
                            definirUsuario(proximo);
                            limparErro("usuario");
                        }}
                        placeholder="usuario1234"
                        erro={erros.has("usuario")}
                    />
                    <CampoTexto
                        rotulo="Senha"
                        valor={senha}
                        aoMudar={proximo => {
                            definirSenha(proximo);
                            limparErro("senha");
                        }}
                        placeholder="••••••••"
                        senha
                        erro={erros.has("senha")}
                    />
                </div>
            )}

            <Divisor sangra />

            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                <Button
                    size={Button.Sizes.MEDIUM}
                    color={Button.Colors.BRAND}
                    disabled={ocupado || cheia}
                    onClick={() => void adicionar()}
                >
                    {ocupado ? "Testando" : "Testar e adicionar"}
                </Button>

                {cheia && (
                    <span style={{ fontSize: 11, lineHeight: 1.5, color: cores.apagado, textAlign: "center" }}>
                        {`Lista cheia: ${MAX_PROXIES_PROPRIAS} de ${MAX_PROXIES_PROPRIAS}. Remova uma em Gerenciamento para abrir espaço.`}
                    </span>
                )}
            </div>
        </div>
    );
}
