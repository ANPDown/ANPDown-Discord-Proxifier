/*
 * ANPDown - plugin para Equicord/Vencord
 *
 * Sobe o Discord inteiro atrás de uma proxy fora do Brasil, faz o gate de região
 * liberar Go Live e câmera, e depois mantém apenas o WebSocket do gateway
 * protegido, inclusive nas reconexões automáticas.
 *
 * Este arquivo é o lado renderer: ele acompanha o ciclo de vida da sessão e pede
 * mudanças de escopo ao processo principal (native.ts), que é quem mexe na proxy
 * de verdade. Nenhuma decisão de rede acontece aqui.
 *
 * Criado por https://github.com/ANPDown
 * Projeto: https://github.com/ANPDown/ANPDown-Discord-Proxifier
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { SelectedChannelStore } from "@webpack/common";

import { avisar, falhar } from "./avisos";
import { nativo } from "./ipc";
import { rotuloDoPais } from "./paises";
import { modoAtual, opcoesAtuais, settings } from "./settings";
import { CanalDoRegistro, EscopoProxy, EstadoNativo, NivelDoRegistro, TIMEOUT_DO_PROXY_MS } from "./shared";

const AcoesDeVoz = findByPropsLazy("selectVoiceChannel");

/**
 * Vigias: se o login ou o conserto do gateway não terminarem dentro do orçamento
 * de proxy, a conexão direta volta. Perder o bypass é ruim; deixar o Discord sem
 * conexão nenhuma é pior.
 */
const VIGIA_DO_BOOT_MS = TIMEOUT_DO_PROXY_MS;
const VIGIA_DO_CONSERTO_MS = TIMEOUT_DO_PROXY_MS;
/** Quanto esperar o gateway voltar antes de assumir que a proxy morreu. */
const ESPERA_ANTES_DE_TROCAR_MS = 20_000;
/** Folga antes de reentrar na voz, para o gateway novo já estar de pé. */
const ATRASO_PARA_REENTRAR_MS = 900;
/** Marca de boot proxeado em andamento, usada para detectar boot que não fecha. */
const CHAVE_DE_BOOT = "ANPDown_bootPendente";
const TOLERANCIA_DO_BOOT_MS = 3 * 60_000;
/** Trocas de proxy por sessão, para não entrar em rodízio infinito. */
const MAX_TROCAS = 3;

// -------------------------------------------------------------------- estado

let escopo: EscopoProxy = "direto";
let gatewayProtegido = false;
let sessaoAberta = false;
let trocas = 0;
let consertando = false;
let esperaParaTrocar: ReturnType<typeof setTimeout> | undefined;
let vigia: ReturnType<typeof setTimeout> | undefined;
let socketVivo: WebSocket | undefined;
let desfazerHook: (() => void) | undefined;

/** Texto de proxy usado nos toasts, sempre sem credenciais e sem emoji. */
function descreverProxy(estado: EstadoNativo | null) {
    if (!estado?.proxy) return "a proxy";
    if (!estado.pais) return estado.proxy;
    return `${estado.proxy} (${rotuloDoPais(estado.pais)})`;
}

function noDiario(nivel: NivelDoRegistro, texto: string, detalhe?: string, canal: CanalDoRegistro = "sessao") {
    void nativo?.anotarDoRenderer(nivel, canal, texto, detalhe);
}

/** Escopo em que a sessão deve repousar depois do login, conforme o modo. */
function escopoDeRepouso(): EscopoProxy {
    switch (modoAtual()) {
        case "total": return "total";
        case "boot": return "direto";
        default: return "gateway";
    }
}

/**
 * Registra que o sistema já subiu pelo menos uma vez neste computador. É o que
 * apaga o aviso de reiniciar o Discord no topo das configurações.
 */
function marcarSistemaAplicado() {
    if (settings.store.sistemaAplicado !== true) settings.store.sistemaAplicado = true;
}

// -------------------------------------------------------------------- vigias

function pararVigia() {
    if (vigia !== undefined) {
        clearTimeout(vigia);
        vigia = undefined;
    }
}

function armarVigia(ms: number, oQue: string) {
    pararVigia();
    vigia = setTimeout(() => {
        vigia = undefined;
        // Chegou onde devia chegar: nada a resgatar.
        if (sessaoAberta && escopo === escopoDeRepouso()) return;

        falhar(`${oQue} demorou demais. Voltando para a conexão direta para não travar o Discord.`);
        noDiario("erro", `${oQue} demorou demais. Voltando para direto.`);
        void definirEscopo("direto");
    }, ms);
}

function pararEspera() {
    if (esperaParaTrocar !== undefined) {
        clearTimeout(esperaParaTrocar);
        esperaParaTrocar = undefined;
    }
}

// ------------------------------------------------------- conversa com o nativo

async function definirEscopo(desejado: EscopoProxy): Promise<EstadoNativo | null> {
    if (!nativo) return null;

    try {
        const resultado = await nativo.definirEscopo(desejado, opcoesAtuais());
        if (!resultado.ok) {
            falhar(resultado.erro);
            return null;
        }

        escopo = resultado.estado.escopo;
        if (escopo !== "direto") marcarSistemaAplicado();
        return resultado.estado;
    } catch (e) {
        console.error("[ANPDown] IPC falhou", e);
        falhar("Não consegui falar com o processo do app.");
        return null;
    }
}

async function trocarDeProxy(): Promise<boolean> {
    if (!nativo || trocas >= MAX_TROCAS) return false;
    trocas++;

    try {
        const resultado = await nativo.rotacionarProxy(opcoesAtuais());
        if (!resultado.ok) {
            falhar(resultado.erro);
            return false;
        }

        escopo = resultado.estado.escopo;
        avisar(`troquei para ${descreverProxy(resultado.estado)}.`, "importante");
        return true;
    } catch {
        return false;
    }
}

// ------------------------------------------------- acompanhando o gateway

function ehUrlDoGateway(bruta: string) {
    try {
        const host = new URL(bruta).hostname.toLowerCase();
        return host === "gateway.discord.gg"
            || host.endsWith(".gateway.discord.gg")
            || (host.endsWith(".discord.gg") && host.startsWith("gateway"));
    } catch {
        return false;
    }
}

function acompanhar(socket: WebSocket) {
    socketVivo = socket;
    // Nos modos guardião e total a proxy é permanente: o socket já nasce protegido.
    gatewayProtegido = escopo === "gateway" || escopo === "total";
    noDiario("rede", "Novo WebSocket do gateway", gatewayProtegido ? "já protegido" : "ainda sem proxy");

    const caiu = () => {
        socket.removeEventListener("close", caiu);
        socket.removeEventListener("error", caiu);
        if (socketVivo === socket) socketVivo = undefined;
        gatewayCaiu();
    };

    socket.addEventListener("close", caiu);
    socket.addEventListener("error", caiu);
}

/**
 * Envolve o construtor de WebSocket para saber qual socket é o do gateway. Sem
 * isso não há como derrubar exatamente aquela conexão quando ela nasce sem proxy.
 */
function instalarHookDoWebSocket() {
    const Original = window.WebSocket;
    if ((Original as any).__anpDown) return;

    const remendado = new Proxy(Original, {
        construct(alvo, args: [string, (string | string[])?]) {
            const socket = new (alvo as any)(...args) as WebSocket;
            try {
                if (typeof args[0] === "string" && ehUrlDoGateway(args[0])) acompanhar(socket);
            } catch (e) {
                console.error("[ANPDown] Falhou ao acompanhar o socket do gateway", e);
            }
            return socket;
        }
    });

    Object.defineProperty(remendado, "__anpDown", { value: true });
    window.WebSocket = remendado as unknown as typeof WebSocket;
    desfazerHook = () => { window.WebSocket = Original; };
}

/** Derruba o socket vivo para o Discord rediscar já atrás da proxy. */
function forcarRediscagem(motivo: string) {
    const socket = socketVivo;
    if (!socket) return false;

    try {
        // 4000 é o código de fechamento retomável do próprio Discord: a sessão sobrevive.
        socket.close(4000, motivo);
        return true;
    } catch {
        return false;
    }
}

/**
 * Uma proxy morta deixaria o gateway offline para sempre. Se o socket não voltar
 * no tempo esperado, trocamos de proxy e a própria retentativa do Discord assume.
 */
function armarTrocaDeEmergencia() {
    if (esperaParaTrocar !== undefined || !settings.store.rotacionarAoFalhar) return;

    esperaParaTrocar = setTimeout(async () => {
        esperaParaTrocar = undefined;
        if (socketVivo?.readyState === WebSocket.OPEN) return;

        avisar("o gateway não voltou, trocando de proxy.", "importante");
        noDiario("aviso", "Gateway não voltou. Trocando de proxy.");
        if (!await trocarDeProxy()) {
            falhar("acabaram as proxies. Indo direto para o Discord conseguir reconectar.");
            noDiario("erro", "Acabaram as proxies na troca de emergência. Indo direto.");
            await definirEscopo("direto");
            gatewayProtegido = false;
        }
    }, ESPERA_ANTES_DE_TROCAR_MS);
}

function gatewayCaiu() {
    if (!settings.store.autoReconectar || !sessaoAberta) return;

    // Guardião e total mantêm a proxy aplicada, então a rediscagem já é protegida.
    if (escopo === "gateway" || escopo === "total") {
        armarTrocaDeEmergencia();
        return;
    }

    void consertarGateway("o gateway caiu");
}

/**
 * Reaplica a proxy e garante que o socket vivo do gateway seja um que nasceu
 * através dela. É isso que elimina o Ctrl+R manual depois de uma reconexão.
 */
async function consertarGateway(motivo: string) {
    if (consertando || !nativo) return;
    consertando = true;
    noDiario("aviso", "Consertando o gateway", motivo);

    try {
        const alvo: EscopoProxy = modoAtual() === "total" ? "total" : "gateway";
        let estado = await definirEscopo(alvo);
        // Falhou com a proxy atual: tenta a próxima antes de desistir.
        if (!estado && await trocarDeProxy()) estado = await definirEscopo(alvo);
        if (!estado) return;

        pararEspera();
        armarVigia(VIGIA_DO_CONSERTO_MS, "o conserto do gateway");

        const rediscou = forcarRediscagem("conserto do ANPDown");
        gatewayProtegido = true;
        avisar(`consertei o gateway (${motivo}) por ${descreverProxy(estado)}.`, "importante");
        noDiario("ok", `Gateway consertado por ${descreverProxy(estado)}`, motivo);

        if (rediscou && settings.store.reentrarNaVoz) reentrarNaVoz();
    } finally {
        consertando = false;
    }
}

/** Um voice state enviado por socket sem proxy já foi julgado como BR: reenvia. */
function reentrarNaVoz() {
    const canal = SelectedChannelStore?.getVoiceChannelId?.();
    if (!canal) return;

    setTimeout(() => {
        try {
            AcoesDeVoz.selectVoiceChannel(null);
            setTimeout(() => AcoesDeVoz.selectVoiceChannel(canal), 350);
            avisar("voltei para o canal de voz para o Discord reavaliar sua região.", "importante");
        } catch (e) {
            console.error("[ANPDown] Falhou ao reentrar no canal de voz", e);
        }
    }, ATRASO_PARA_REENTRAR_MS);
}

// ---------------------------------------------------------- fluxo da sessão

/**
 * A sessão abriu, ou seja, o gate de região já leu o IP proxeado. Daqui em diante
 * o escopo pode ser estreitado para o modo escolhido sem perder o bypass.
 */
async function sessaoPronta() {
    if (sessaoAberta) return;
    sessaoAberta = true;
    trocas = 0;
    pararVigia();
    pararEspera();
    await DataStore.del(CHAVE_DE_BOOT);
    noDiario("ok", "Sessão aberta. Gate de região já leu o IP proxeado.");

    const repouso = escopoDeRepouso();
    if (escopo === repouso) {
        gatewayProtegido = repouso !== "direto";
        noDiario("info", `Sessão já no escopo de repouso (${repouso})`);
        return;
    }

    const estado = await definirEscopo(repouso);

    if (repouso === "direto") {
        gatewayProtegido = false;
        avisar("proxy removida. Conexão direta restaurada, com Go Live liberado nesta sessão.", "importante");
        noDiario("info", "Proxy removida depois do login (modo só no boot)");
        return;
    }

    if (!estado) {
        // Não deu para estreitar o escopo: melhor seguir proxeado do que perder o bypass.
        gatewayProtegido = escopo !== "direto";
        noDiario("aviso", "Não deu para estreitar o escopo. Segui proxeado.");
        return;
    }

    gatewayProtegido = true;
    avisar(
        estado.forma === "pac"
            ? `guardando o gateway por ${descreverProxy(estado)}. Todo o resto vai direto.`
            : `guardando o gateway por ${descreverProxy(estado)}, por rota alternativa.`,
        "importante"
    );
    noDiario("ok", `Guardião ativo por ${descreverProxy(estado)}`, estado.forma ?? undefined);
}

/**
 * Entrada do plugin no boot e depois de um logout. Duas situações:
 * o processo principal já aplicou a proxy antes da página carregar, e aí é só
 * adotar; ou a página nasceu direta, e aí a proxy é aplicada agora.
 */
async function iniciar() {
    if (!nativo) return;

    try {
        const vivo = await nativo.obterEstado();
        escopo = vivo.escopo;

        if (vivo.escopo !== "direto") {
            marcarSistemaAplicado();
            armarVigia(VIGIA_DO_BOOT_MS, "o login");
            await DataStore.set(CHAVE_DE_BOOT, Date.now());
            avisar(`ativo. O boot está passando por ${descreverProxy(vivo)}.`);
            noDiario("ok", `Renderer adotou o boot por ${descreverProxy(vivo)}`, undefined, "boot");
            void nativo.aquecerLista(opcoesAtuais(), false);
            return;
        }
    } catch (e) {
        console.error("[ANPDown] Falhou ao ler o estado nativo", e);
    }

    // Quebra-loop: o boot proxeado anterior nunca chegou a abrir sessão.
    const pendente = await DataStore.get<number>(CHAVE_DE_BOOT);
    if (pendente && Date.now() - pendente < TOLERANCIA_DO_BOOT_MS) {
        await DataStore.del(CHAVE_DE_BOOT);
        try { await nativo.limparDescartadas(); } catch { }
        falhar("pulei este boot: a última tentativa com proxy não terminou. Dê Ctrl+R para tentar de novo.");
        noDiario("aviso", "Boot pulado: a tentativa anterior não terminou.", undefined, "boot");
        return;
    }

    const estado = await definirEscopo("total");
    if (!estado) return;

    await DataStore.set(CHAVE_DE_BOOT, Date.now());
    armarVigia(VIGIA_DO_BOOT_MS, "o login");
    avisar(`ativo. O boot está passando por ${descreverProxy(estado)}.`);
    noDiario("ok", `Renderer pediu boot total por ${descreverProxy(estado)}`, undefined, "boot");
    void nativo.aquecerLista(opcoesAtuais(), false);
}

/** A máquina voltou da rede: o gateway pode ter caído sem avisar. */
function voltouParaOnline() {
    noDiario("aviso", "A máquina voltou para a rede");
    if (settings.store.autoReconectar) gatewayCaiu();
}

export default definePlugin({
    name: "ANPDown",
    description:
        "Sobe o Discord atrás de uma proxy fora do Brasil para destravar Go Live e câmera, mantém só o gateway protegido depois do login e conserta reconexões sozinho, sem Ctrl+R.",
    authors: [{ name: "ANPDown", id: 0n }],
    tags: ["Privacy", "Voice", "Utility"],
    // A proxy é aplicada antes da janela existir, então a primeira ativação
    // precisa de um boot completo do Discord para valer.
    requiresRestart: true,
    settings,

    flux: {
        LOGIN_SUCCESS() {
            void sessaoPronta();
        },

        CONNECTION_OPEN() {
            void sessaoPronta();
        },

        RESUMED() {
            // Sessão retomada: o socket antigo valeu, nada a consertar.
            pararVigia();
            pararEspera();
            trocas = 0;
            gatewayProtegido = escopo === "gateway" || escopo === "total";
            noDiario("ok", "Sessão retomada (RESUME)");
        },

        CONNECTION_CLOSED() {
            noDiario("aviso", "Gateway fechou");
            gatewayCaiu();
        },

        VOICE_CHANNEL_SELECT({ channelId }: { channelId: string | null; }) {
            if (!channelId || !settings.store.autoReconectar) return;
            if (gatewayProtegido || escopo === "gateway" || escopo === "total") return;

            // Entrando na voz com um socket já julgado como BR: conserta e reentra.
            void consertarGateway("entrada na voz com gateway sem proxy");
        },

        LOGOUT() {
            sessaoAberta = false;
            gatewayProtegido = false;
            noDiario("info", "Logout. Reiniciando o fluxo de boot.");
            void iniciar();
        }
    },

    async start() {
        if (!nativo) {
            falhar("só funciona no app de computador: Discord injetado, Vesktop ou Equibop.");
            return;
        }

        instalarHookDoWebSocket();
        window.addEventListener("online", voltouParaOnline);
        noDiario("info", "Renderer ligado");

        try {
            await nativo.definirProtecaoReconexao(settings.store.autoReconectar);
        } catch (e) {
            console.error("[ANPDown] Falhou ao configurar a proteção de reconexão", e);
        }

        await iniciar();
    },

    stop() {
        pararVigia();
        pararEspera();
        window.removeEventListener("online", voltouParaOnline);
        desfazerHook?.();
        desfazerHook = undefined;
        socketVivo = undefined;
        gatewayProtegido = false;
        sessaoAberta = false;

        // Desligar o plugin tem de devolver a rede ao estado original.
        if (nativo) {
            noDiario("aviso", "Plugin desligado. Restaurando conexão direta.");
            void nativo.definirProtecaoReconexao(false);
            void definirEscopo("direto");
        }
    }
});
