/*
 * ANPDown - plugin para Equicord/Vencord
 * Painel de gerenciamento, no fim das configurações nos dois sistemas.
 *
 * A tela responde a três perguntas, nesta ordem: o que está valendo agora
 * (cartão de status), o que posso escolher (lista) e o que posso disparar
 * (botões). O estado da coleta fica junto da lista que ele descreve, não no
 * título, para o cabeçalho não competir por espaço com o contador.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button, React } from "@webpack/common";

import { avisarAcao } from "../avisos";
import { nativo } from "../ipc";
import { nomeDoPais } from "../paises";
import { analisarProxy, chaveDeBoot, enderecoVisivel, EscopoProxy, EstadoNativo, FormaDeRota, ItemDaLista, TIMEOUT_DO_PROXY_MS } from "../shared";
import { Aviso, Campo, CartaoComFaixa, Codigo, CorpoDeCartao, Divisor, EstadoVazio, Etiqueta, FaixaDeCartao, Girando, Ponto, Rotulo, Secao } from "./base";
import { cores } from "./cores";
import { estaEmUso, LinhaDeProxy, rotuloDoEsquema, TabelaDeProxies } from "./LinhaDeProxy";

interface Props {
    obterOpcoes: () => Record<string, unknown>;
    usaGratuitas: boolean;
    minutosDaColeta: number;
    proxiesProprias: string[];
    aoRemoverPropria?: (proxy: string) => void;
}

const RITMO_DA_LEITURA_MS = 5000;

/**
 * Prazo máximo que a tela espera por uma resposta do processo principal antes de
 * liberar os botões.
 *
 * Todo caminho nativo já tem teto próprio, mas o botão da linha só sai de "..."
 * quando a promessa do IPC volta. Sem este prazo, uma única resposta que não
 * chegasse deixava a lista inteira travada, sem outra saída além de fechar e
 * reabrir as configurações. Vale como rede de segurança, não como o teto real:
 * bater aqui é sinal de bug, e por isso a mensagem é diferente das outras.
 */
const PRAZO_DA_RESPOSTA_MS = 3 * TIMEOUT_DO_PROXY_MS;

class PrazoEstourado extends Error { }

function comPrazo<T>(promessa: Promise<T>): Promise<T> {
    let relogio: ReturnType<typeof setTimeout> | undefined;

    return Promise.race([
        promessa,
        new Promise<never>((_, rejeitar) => {
            relogio = setTimeout(() => rejeitar(new PrazoEstourado()), PRAZO_DA_RESPOSTA_MS);
        })
    ]).finally(() => clearTimeout(relogio));
}

/** Como o escopo aplicado se chama na tela, com uma linha do que ele faz. */
function rotuloDoEscopo(escopo: EscopoProxy) {
    if (escopo === "gateway") return { curto: "Guardião", longo: "só o gateway passa pela proxy" };
    if (escopo === "total") return { curto: "Total", longo: "todo o tráfego passa pela proxy" };
    return { curto: "Direto", longo: "nenhuma proxy aplicada" };
}

/** Primeira letra em maiúscula, para quando um rótulo abre uma frase. */
function maiuscula(texto: string) {
    return texto ? texto[0].toUpperCase() + texto.slice(1) : texto;
}

/** Como o Chromium efetivou o escopo guardião. */
function rotuloDaRota(forma: FormaDeRota) {
    if (forma === "pac") return "PAC";
    if (forma === "excecoes") return "Exceções · rota de emergência";
    if (forma === "total") return "Tudo pela proxy";
    return "";
}

function toastDaExtracao(itens: ItemDaLista[]) {
    const n = itens.length;
    const melhor = itens[0];
    if (!melhor) return "A fonte não devolveu nenhuma proxy viva.";
    const pais = melhor.pais ? ` (${melhor.pais})` : "";
    return n === 1
        ? `1 proxy viva, ${melhor.latenciaMs}ms${pais}.`
        : `Pronto: ${n} na lista. Melhor ping: ${melhor.latenciaMs}ms${pais}.`;
}

/**
 * O que está valendo agora. Antes isso só existia no toast que aparece ao
 * aplicar uma proxy, então bastava fechar e reabrir as configurações para
 * perder de vista qual túnel estava no ar.
 */
function BlocoDeStatus({ estado, ping, ativa, descricao }: {
    estado: EstadoNativo | null;
    ping?: number;
    ativa: boolean;
    descricao: string;
}) {
    const analisada = analisarProxy(estado?.identidade ?? estado?.proxy ?? "");
    const rota = rotuloDaRota(estado?.forma ?? null);
    const pais = estado?.pais ?? "";

    if (!ativa) {
        return (
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: cores.apagado }}>
                {/* `descricao` vem em minúscula porque também é usada como
                    complemento no meio de frase; aqui ela abre o parágrafo. */}
                {maiuscula(descricao)}. Escolha uma proxy na lista abaixo com o botão +.
            </p>
        );
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <Campo rotulo="Proxy">
                <Etiqueta>{rotuloDoEsquema(analisada?.esquema ?? "socks5")}</Etiqueta>
                <Codigo>{analisada ? enderecoVisivel(analisada) : estado?.proxy}</Codigo>
            </Campo>

            <Campo rotulo="Saída">
                {pais
                    ? (
                        <>
                            <Etiqueta codigo tom="positivo">{pais}</Etiqueta>
                            <span>{nomeDoPais(pais)}</span>
                        </>
                    )
                    : <span style={{ color: cores.apagado }}>conferindo o país da saída…</span>}
            </Campo>

            <Campo rotulo="Ping">
                {typeof ping === "number"
                    ? <Codigo>{`${ping}ms`}</Codigo>
                    : <span style={{ color: cores.apagado }}>não medido</span>}
            </Campo>

            {rota && (
                <Campo rotulo="Rota">
                    <span>{rota}</span>
                </Campo>
            )}
        </div>
    );
}

/** Estado vazio da lista: diz o que aconteceu e qual é o próximo passo. */
function ListaVazia({ usaGratuitas }: { usaGratuitas: boolean; }) {
    return (
        <EstadoVazio
            titulo="Nenhuma proxy na lista"
            descricao={usaGratuitas
                ? "Use “Extrair lista nova” logo abaixo para buscar e testar endereços."
                : "Monte um endereço no cartão “Tipo de proxy”, no começo da tela, e ele aparece aqui depois de passar no teste."}
        />
    );
}

export function Painel({
    obterOpcoes,
    usaGratuitas,
    minutosDaColeta,
    proxiesProprias,
    aoRemoverPropria
}: Props) {
    const ponte = nativo;

    const [estado, definirEstado] = React.useState<EstadoNativo | null>(null);
    const [listaGratuita, definirListaGratuita] = React.useState<ItemDaLista[]>([]);
    const [ocupado, definirOcupado] = React.useState<string | null>(null);

    const atualizar = React.useCallback(async () => {
        if (!ponte) return;
        try {
            definirEstado(await ponte.obterEstado());
            if (usaGratuitas) definirListaGratuita(await ponte.obterLista());
        } catch (e) {
            console.error("[ANPDown] Falhou ao ler o estado", e);
        }
    }, [usaGratuitas]);

    React.useEffect(() => {
        void atualizar();
        const timer = setInterval(() => void atualizar(), RITMO_DA_LEITURA_MS);
        return () => clearInterval(timer);
    }, [atualizar]);

    const pingDe = (proxy: string, fallback?: number) => {
        const analisada = analisarProxy(proxy);
        const medido = analisada ? estado?.latencias?.[chaveDeBoot(analisada)] : undefined;
        return medido ?? fallback;
    };

    const linhas: { proxy: string; pais: string; latenciaMs?: number; }[] = usaGratuitas
        ? listaGratuita.map(item => ({
            ...item,
            latenciaMs: pingDe(item.proxy, item.latenciaMs)
        }))
        : proxiesProprias.map(proxy => {
            const analisada = analisarProxy(proxy);
            return {
                proxy,
                pais: analisada ? estado?.paises?.[chaveDeBoot(analisada)] ?? "" : "",
                latenciaMs: pingDe(proxy)
            };
        });

    if (!ponte) {
        return (
            <>
                <Secao titulo="Gerenciamento" />
                <Aviso tom="erro">
                    O ANPDown só funciona no app de computador: Discord com Equicord ou Vencord injetado,
                    Vesktop ou Equibop. No navegador não existe processo principal para aplicar a proxy.
                </Aviso>
            </>
        );
    }

    const executar = async (
        nome: string,
        acao: () => Promise<{ ok: boolean; erro?: string; estado?: EstadoNativo; itens?: ItemDaLista[]; }>,
        sucesso: (resultado: { estado?: EstadoNativo; itens?: ItemDaLista[]; }) => string
    ) => {
        definirOcupado(nome);
        try {
            const resultado = await comPrazo(acao());
            if (resultado.ok) avisarAcao(sucesso(resultado));
            else avisarAcao(resultado.erro ?? "Não deu certo.", false);
        } catch (e) {
            console.error("[ANPDown] Ação do painel falhou", e);
            avisarAcao(e instanceof PrazoEstourado
                ? "O processo do app não respondeu a tempo. Tente de novo."
                : "Não consegui falar com o processo do app.", false);
        } finally {
            definirOcupado(null);
            void atualizar();
        }
    };

    const usar = async (proxy: string, latenciaMs?: number, paisDaLinha?: string) => {
        if (ocupado || estaEmUso(estado, proxy)) return;

        definirOcupado(proxy);
        try {
            const resultado = await comPrazo(ponte.usarProxy(proxy, obterOpcoes()));
            if (resultado.ok) {
                const analisada = analisarProxy(proxy);
                const endereco = analisada ? enderecoVisivel(analisada) : proxy;
                const pais = resultado.estado?.pais || paisDaLinha || "";
                const ms = resultado.latenciaMs > 0 ? resultado.latenciaMs : pingDe(proxy, latenciaMs);
                const ping = typeof ms === "number" ? ` (${ms}ms${pais ? `, ${pais}` : ""})` : (pais ? ` · ${pais}` : "");
                avisarAcao(`Essa é a proxy agora: ${endereco}${ping}.`);
            } else {
                avisarAcao(resultado.erro ?? "Não deu para aplicar essa proxy.", false);
            }
        } catch (e) {
            console.error("[ANPDown] Falhou ao aplicar a proxy escolhida", e);
            avisarAcao(e instanceof PrazoEstourado
                ? "O processo do app não respondeu a tempo. Tente de novo."
                : "Não consegui falar com o processo do app.", false);
        } finally {
            definirOcupado(null);
            void atualizar();
        }
    };

    const travado = ocupado !== null;
    const buscando = usaGratuitas && (!!estado?.coletando || ocupado === "extrair" || ocupado === "aquecer");
    const n = linhas.length;
    const pingAtivo = estado?.proxy ? pingDe(estado.identidade ?? estado.proxy) : undefined;
    const escopo = estado?.escopo ?? "direto";
    const ativa = escopo !== "direto" && !!estado?.proxy;
    const nomes = rotuloDoEscopo(escopo);

    return (
        <CartaoComFaixa destaque={ativa}>
            {/* A faixa concentra o cabeçalho: estado da conexão à esquerda, escopo
                aplicado à direita. Antes isso disputava a linha com o contador. */}
            <FaixaDeCartao>
                <Ponto tom={ativa ? "positivo" : "neutro"} />
                <span style={{ fontSize: 14, fontWeight: 700, color: cores.texto }}>
                    Gerenciamento
                </span>
                <span aria-hidden="true" style={{ flex: 1 }} />
                <Etiqueta tom={ativa ? "positivo" : "neutro"}>{nomes.curto}</Etiqueta>
            </FaixaDeCartao>

            <CorpoDeCartao>
                {/* Sem proxy aplicada E sem lista, o parágrafo de status mandava
                    escolher uma proxy "na lista abaixo" que não existe, e ficava
                    logo acima do estado vazio dizendo a mesma coisa - dois avisos
                    de vazio empilhados, separados por uma régua. Com a lista
                    cheia ele volta, porque aí a instrução tem para onde apontar. */}
                {(ativa || n > 0 || buscando) && (
                    <>
                        <BlocoDeStatus
                            estado={estado}
                            ping={pingAtivo}
                            ativa={ativa}
                            descricao={nomes.longo}
                        />

                        <Divisor sangra />
                    </>
                )}

                {/* Com a lista vazia o cabeçalho não informava nada: repetia o
                    sistema já anunciado no primeiro cartão e anunciava um
                    contador em zero logo acima de um bloco que já diz "nenhuma
                    proxy". Ele volta assim que houver o que contar. */}
                {(n > 0 || buscando) && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Rotulo>{usaGratuitas ? "Proxies gratuitas" : "Proxies próprias"}</Rotulo>
                        <Etiqueta tom={n ? "marca" : "neutro"}>
                            {n === 1 ? "1 na lista" : `${n} na lista`}
                        </Etiqueta>
                        <span aria-hidden="true" style={{ flex: 1 }} />
                        {buscando && <Girando tamanho={14} />}
                    </div>
                )}

                {buscando
                    ? (
                        <div
                            style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: 10,
                                padding: "26px 12px"
                            }}
                        >
                            <Girando />
                            <span style={{ fontSize: 13, fontWeight: 600, color: cores.corpo }}>
                                {ocupado === "aquecer" ? "Revalidando a lista…" : "Buscando e testando proxies…"}
                            </span>
                            <span style={{ fontSize: 12, color: cores.apagado, textAlign: "center" }}>
                                Cada endereço é testado contra o gateway do Discord. Isso leva alguns segundos.
                            </span>
                        </div>
                    )
                    : n === 0
                        ? <ListaVazia usaGratuitas={usaGratuitas} />
                        : (
                            <TabelaDeProxies
                                remover={!usaGratuitas}
                                ariaLabel={usaGratuitas ? "Proxies gratuitas validadas" : "Proxies próprias"}
                            >
                                {linhas.map(item => (
                                    <LinhaDeProxy
                                        key={analisarProxy(item.proxy)?.identidade ?? item.proxy}
                                        proxy={item.proxy}
                                        latenciaMs={item.latenciaMs}
                                        pais={item.pais}
                                        emUso={estaEmUso(estado, item.proxy)}
                                        ocupada={ocupado === item.proxy}
                                        travado={travado}
                                        remover={!usaGratuitas}
                                        aoUsar={() => void usar(item.proxy, item.latenciaMs, item.pais)}
                                        aoRemover={!usaGratuitas && aoRemoverPropria
                                            ? () => aoRemoverPropria(item.proxy)
                                            : undefined}
                                    />
                                ))}
                            </TabelaDeProxies>
                        )}

                {usaGratuitas && (
                    <>
                        <Divisor sangra />
                        <div
                            style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: 8
                            }}
                        >
                            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 8 }}>
                                <Button
                                    size={Button.Sizes.SMALL}
                                    color={Button.Colors.BRAND}
                                    disabled={travado}
                                    onClick={() => void executar(
                                        "extrair",
                                        () => ponte.extrairListaNova(obterOpcoes()),
                                        resultado => toastDaExtracao(resultado.itens ?? [])
                                    )}
                                >
                                    {ocupado === "extrair" ? "Extraindo" : "Extrair lista nova"}
                                </Button>

                                <Button
                                    size={Button.Sizes.SMALL}
                                    color={Button.Colors.PRIMARY}
                                    disabled={travado}
                                    onClick={() => void executar(
                                        "aquecer",
                                        () => ponte.aquecerLista(obterOpcoes(), true),
                                        resultado => {
                                            const nItens = resultado.itens?.length ?? 0;
                                            return nItens === 1
                                                ? "Lista conferida: 1 proxy viva."
                                                : `Lista conferida: ${nItens} proxies vivas.`;
                                        }
                                    )}
                                >
                                    {ocupado === "aquecer" ? "Testando" : "Revalidar lista"}
                                </Button>
                            </div>

                        </div>
                    </>
                )}
            </CorpoDeCartao>
        </CartaoComFaixa>
    );
}
