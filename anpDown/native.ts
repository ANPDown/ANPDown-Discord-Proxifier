/*
 * ANPDown - plugin para Equicord/Vencord
 * Processo principal (Electron). É aqui que a proxy realmente é aplicada, antes
 * de qualquer carregamento de página, para que a sessão do Discord nasça inteira
 * fora do Brasil.
 *
 * Este arquivo é carregado no boot do app, junto com o processo principal, e não
 * quando o plugin liga. Por isso ele confere `pluginAtivado()` antes de agir: sem
 * essa checagem, um plugin desligado ainda mexeria na proxy do Discord.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { NativeSettings, RendererSettings } from "@main/settings";
import { app, IpcMainInvokeEvent, session } from "electron";
import { request } from "https";
import { connect, Socket } from "net";
import { connect as conectarTls } from "tls";

import { CODIGOS_PERMITIDOS } from "./paises";
import {
    analisarColagem,
    analisarProxy,
    chaveDeBoot,
    COLETA_DESLIGADA,
    EscopoProxy,
    EstadoNativo,
    EXCECOES_PADRAO,
    FonteDeProxy,
    fonteDeProxy,
    FormaDeRota,
    ItemDaLista,
    listaDePaises,
    listaDeProxiesProprias,
    LinhaDoRegistro,
    minutosDaColeta,
    NivelDoRegistro,
    NIVEIS_DO_REGISTRO,
    CanalDoRegistro,
    CANAIS_DO_REGISTRO,
    ORCAMENTO_DA_COLETA_MS,
    ORCAMENTO_DA_GEO_MS,
    PAISES_SEMPRE_BLOQUEADOS,
    ProxyAnalisada,
    ResultadoNativo,
    separarLista,
    TIMEOUT_DA_FONTE_MS,
    TIMEOUT_DA_PROXY_MS,
    TIMEOUT_DO_PROXY_MS
} from "./shared";

/** Protocolos que a fonte pública entende. `https` da lista vira `http`. */
const PROTOCOLOS_VALIDOS = ["socks5", "socks4", "http"];

interface FontePublica {
    /** Nome curto no diário. */
    nome: string;
    url: (pais: string) => string;
    /** Esquema das linhas sem `socks5://` / `socks4://` / `http://`. */
    padrao: "http" | "socks4" | "socks5";
    /** Arquivo só daquele protocolo: não baixa se o usuário não pediu. */
    soSe?: "http" | "socks4" | "socks5";
}

/**
 * Listas públicas, uma URL por país. 404 (país sem arquivo) é ignorado.
 * O protocolo da linha ganha do nome do arquivo, exceto `https` que vira `http`.
 * A ordem é embaralhada a cada coleta; um país some da fila ao bater a meta.
 */
const FONTES_PUBLICAS: FontePublica[] = [
    {
        nome: "Proxifly",
        url: pais => `https://raw.githubusercontent.com/proxifly/free-proxy-list/refs/heads/main/proxies/countries/${pais}/data.txt`,
        padrao: "http"
    },
    {
        nome: "IPLocate",
        url: pais => `https://raw.githubusercontent.com/iplocate/free-proxy-list/refs/heads/main/countries/${pais}/proxies.txt`,
        padrao: "http"
    },
    {
        nome: "ProxyScrape",
        url: pais => `https://raw.githubusercontent.com/ProxyScrape/free-proxy-list/refs/heads/main/proxies/countries/${pais.toLowerCase()}/data.txt`,
        padrao: "http"
    },
    {
        nome: "MrMarble",
        url: pais => `https://raw.githubusercontent.com/MrMarble/proxy-list/refs/heads/main/country/${pais}.txt`,
        padrao: "http"
    },
    {
        nome: "AnutmaGang",
        url: pais => `https://raw.githubusercontent.com/anutmagang/Free-HighQuality-Proxy-Socks/refs/heads/main/results/countries/${pais}.txt`,
        padrao: "http"
    },
    {
        nome: "VMHeaven HTTP",
        url: pais => `https://raw.githubusercontent.com/vmheaven/VMHeaven.io-Free-Proxy-List/refs/heads/main/Country/${pais}/http.txt`,
        padrao: "http",
        soSe: "http"
    },
    {
        nome: "VMHeaven HTTPS",
        url: pais => `https://raw.githubusercontent.com/vmheaven/VMHeaven.io-Free-Proxy-List/refs/heads/main/Country/${pais}/https.txt`,
        padrao: "http",
        soSe: "http"
    },
    {
        nome: "VMHeaven SOCKS4",
        url: pais => `https://raw.githubusercontent.com/vmheaven/VMHeaven.io-Free-Proxy-List/refs/heads/main/Country/${pais}/socks4.txt`,
        padrao: "socks4",
        soSe: "socks4"
    },
    {
        nome: "VMHeaven SOCKS5",
        url: pais => `https://raw.githubusercontent.com/vmheaven/VMHeaven.io-Free-Proxy-List/refs/heads/main/Country/${pais}/socks5.txt`,
        padrao: "socks5",
        soSe: "socks5"
    }
];

/** Corta respostas absurdas antes de tentar parsear o texto. */
const LIMITE_DA_RESPOSTA = 2 * 1024 * 1024;
/** Quantas listas públicas baixar ao mesmo tempo. Evita enxurrada de 404 no GitHub. */
const DOWNLOADS_SIMULTANEOS = 10;
/**
 * Mínimo de endereços únicos por país antes de parar de abrir fontes novas
 * para ele. O arquivo que bate a meta entra inteiro: o extra não é descartado.
 */
const META_POR_PAIS = 10;
/** Workers em paralelo na extração. Cada um testa uma candidata da fila. */
const TESTES_SIMULTANEOS = 20;
/** Quantas proxies vivas bastam: para de checar, descarta o resto e grava só estas. */
const ALVO_DA_LISTA = 25;
/** Teto da lista guardada em disco, igual ao alvo da extração. */
const TAMANHO_MAXIMO_SALVO = ALVO_DA_LISTA;
/** De quanto em quanto tempo o relógio se pergunta se já é hora de coletar. */
const BATIDA_DA_COLETA_MS = 30_000;
/** Com a coleta automática desligada, a lista salva vale por este tempo. */
const VALIDADE_PADRAO_DA_LISTA_MS = 20 * 60_000;
/**
 * Uma proxy descartada ganha outra chance sozinha depois disto. É o que substitui
 * o botão antigo de zerar: coleta nova também zera na hora.
 */
const TTL_DESCARTADA_MS = 10 * 60_000;

// --------------------------------------------------------------------- estado

let escopo: EscopoProxy = "direto";
let forma: FormaDeRota = null;
let atual: ProxyAnalisada | null = null;
let paisAtual: string | null = null;
let lista: ItemDaLista[] = [];
let listaTestadaEm = 0;
let atualizandoLista: Promise<ItemDaLista[]> | null = null;
let protecaoDeReconexao = true;
let arrendamento: ReturnType<typeof setTimeout> | undefined;
let armandoReconexao: Promise<boolean> | undefined;
let guardaInstalada = false;
let relogioDaColeta: ReturnType<typeof setInterval> | undefined;
let proximaColetaEm = 0;
/** Intervalo que gerou `proximaColetaEm`, para detectar mudança na configuração. */
let minutosAgendados = -1;
/** Proxies que falharam recentemente. Cada uma guarda a hora em que foi marcada. */
const descartadas = new Map<string, number>();
/** País de cada proxy, chave = chaveDeBoot. Só entra o que a API de geo devolveu. */
const paisPorProxy = new Map<string, string>();
/** Ping medido, chave = chaveDeBoot. */
const latenciaPorProxy = new Map<string, number>();
/** Evita duas varreduras de geo das próprias ao mesmo tempo. */
let preenchendoGeo: Promise<void> | null = null;
/** Aplicações de proxy em andamento, para o trabalho de fundo sair da frente. */
let aplicando = 0;

// --------------------------------------------------------------- diário ao vivo

/** Quantas linhas o renderer consegue reler sem o buffer crescer para sempre. */
const TETO_DO_REGISTRO = 400;
const registro: LinhaDoRegistro[] = [];
let sequenciaDoRegistro = 0;

function recorte(texto: string, teto = 400) {
    return texto.length > teto ? `${texto.slice(0, teto - 1)}…` : texto;
}

/** O diário pode ser copiado. Login nunca entra, mesmo se alguém passar identidade. */
function semSegredo(texto: string) {
    return texto.replace(/:\/\/([^/@:\s]+):([^/@\s]+)@/g, "://***:***@");
}

function textoDoErro(e: unknown) {
    if (e instanceof Error && e.message) return recorte(semSegredo(e.message), 240);
    return recorte(semSegredo(String(e)), 240);
}

function anotar(nivel: NivelDoRegistro, canal: CanalDoRegistro, texto: string, detalhe?: string) {
    sequenciaDoRegistro++;
    registro.push({
        id: sequenciaDoRegistro,
        em: Date.now(),
        nivel,
        canal,
        texto: recorte(semSegredo(texto)),
        detalhe: detalhe ? recorte(semSegredo(detalhe)) : undefined
    });
    if (registro.length > TETO_DO_REGISTRO)
        registro.splice(0, registro.length - TETO_DO_REGISTRO);
}

function varrerDescartadas() {
    const limite = Date.now() - TTL_DESCARTADA_MS;
    for (const [proxy, quando] of descartadas)
        if (quando <= limite) descartadas.delete(proxy);
}

function estaDescartada(proxy: string) {
    varrerDescartadas();
    return descartadas.has(proxy);
}

function descartar(proxy: string) {
    descartadas.set(proxy, Date.now());
}

function zerarDescartadas() {
    descartadas.clear();
}

// --------------------------------------------------------------- persistência

function armazem() {
    NativeSettings.store.plugins ??= {} as any;
    NativeSettings.store.plugins.ANPDown ??= {} as any;
    return NativeSettings.store.plugins.ANPDown as Record<string, unknown>;
}

function lerSalvo<T>(chave: string): T | undefined {
    return (NativeSettings.plain.plugins?.ANPDown as Record<string, unknown> | undefined)?.[chave] as T | undefined;
}

/**
 * Relê a lista do disco descartando o que não serve mais: endereços inválidos e
 * países que saíram do universo suportado por uma versão nova do plugin.
 */
function carregarLista() {
    const salvo = lerSalvo<unknown>("lista");
    if (Array.isArray(salvo)) {
        lista = salvo
            .filter((item): item is ItemDaLista => {
                if (typeof item !== "object" || item === null) return false;
                if (!analisarProxy((item as ItemDaLista).proxy)) return false;
                const pais = String((item as ItemDaLista).pais ?? "").toUpperCase();
                if (!pais) return true;
                if (PAISES_SEMPRE_BLOQUEADOS.includes(pais)) return false;
                return CODIGOS_PERMITIDOS.includes(pais);
            })
            .map(item => {
                const analisada = analisarProxy(item.proxy);
                const geo = analisada ? paisPorProxy.get(chaveDeBoot(analisada)) : undefined;
                return {
                    proxy: item.proxy,
                    pais: String((item as ItemDaLista).pais ?? "").toUpperCase() || geo || "",
                    latenciaMs: Number.isFinite(item.latenciaMs) ? item.latenciaMs : TIMEOUT_DA_PROXY_MS,
                    testadaEm: Number.isFinite(item.testadaEm) ? item.testadaEm : 0
                };
            })
            .slice(0, TAMANHO_MAXIMO_SALVO);

        for (const item of lista) {
            const analisada = analisarProxy(item.proxy);
            if (!analisada) continue;
            if (item.pais) paisPorProxy.set(chaveDeBoot(analisada), item.pais);
            if (item.latenciaMs > 0 && !latenciaPorProxy.has(chaveDeBoot(analisada)))
                latenciaPorProxy.set(chaveDeBoot(analisada), item.latenciaMs);
        }
    }

    listaTestadaEm = lerSalvo<number>("listaTestadaEm") ?? 0;
}

function salvarLista() {
    const store = armazem();
    store.lista = lista.slice(0, TAMANHO_MAXIMO_SALVO);
    store.listaTestadaEm = listaTestadaEm;
}

function carregarGeo() {
    const salvo = lerSalvo<unknown>("geoPorProxy");
    if (!salvo || typeof salvo !== "object" || Array.isArray(salvo)) return;

    for (const [chave, valor] of Object.entries(salvo as Record<string, unknown>)) {
        if (typeof valor === "string" && /^[A-Z]{2}$/.test(valor))
            paisPorProxy.set(chave, valor);
    }
}

function salvarGeo() {
    armazem().geoPorProxy = Object.fromEntries(paisPorProxy);
}

function guardarPais(proxy: ProxyAnalisada, pais: string) {
    if (!/^[A-Z]{2}$/.test(pais)) return;
    paisPorProxy.set(chaveDeBoot(proxy), pais);
    salvarGeo();
}

function paisDe(proxy: ProxyAnalisada) {
    return paisPorProxy.get(chaveDeBoot(proxy)) ?? null;
}

function carregarLatencias() {
    const salvo = lerSalvo<unknown>("latenciaPorProxy");
    if (!salvo || typeof salvo !== "object" || Array.isArray(salvo)) return;

    for (const [chave, valor] of Object.entries(salvo as Record<string, unknown>)) {
        const ms = Number(valor);
        if (Number.isFinite(ms) && ms > 0) latenciaPorProxy.set(chave, Math.round(ms));
    }
}

function salvarLatencias() {
    armazem().latenciaPorProxy = Object.fromEntries(latenciaPorProxy);
}

function guardarLatencia(proxy: ProxyAnalisada, ms: number) {
    if (!Number.isFinite(ms) || ms <= 0) return;
    const arredondado = Math.round(ms);
    latenciaPorProxy.set(chaveDeBoot(proxy), arredondado);
    salvarLatencias();
    for (const item of lista) {
        const analisada = analisarProxy(item.proxy);
        if (analisada && chaveDeBoot(analisada) === chaveDeBoot(proxy))
            item.latenciaMs = arredondado;
    }
}

function latenciaDe(proxy: ProxyAnalisada) {
    return latenciaPorProxy.get(chaveDeBoot(proxy));
}

/**
 * Cada fonte guarda sua própria "última que funcionou". Isso evita que uma proxy
 * pessoal seja usada no boot depois de você voltar para o modo gratuito, e vice
 * versa: os dois sistemas ficam realmente separados, inclusive no disco.
 */
function chaveDaUltimaProxy(fonte: FonteDeProxy) {
    return fonte === "manuais" ? "ultimaProxyManual" : "ultimaProxyGratuita";
}

/** Guarda um identificador sem senha da última proxy que funcionou naquele modo. */
function lembrarParaOBoot(proxy: ProxyAnalisada, fonte: FonteDeProxy) {
    armazem()[chaveDaUltimaProxy(fonte)] = chaveDeBoot(proxy);
}

// ------------------------------------------------------------------- settings

function settingsDoPlugin() {
    return RendererSettings.plain.plugins?.ANPDown as Record<string, unknown> | undefined;
}

function pluginAtivado() {
    return settingsDoPlugin()?.enabled === true;
}

interface Opcoes {
    fonte: FonteDeProxy;
    proxiesProprias: string[];
    fallbackGratuito: boolean;
    protocolos: string[];
    paisesPermitidos: string[];
    /** minutos entre coletas automáticas (0 = desligada) */
    minutosDaColeta: number;
}

function lerOpcoes(bruto: unknown): Opcoes {
    const entrada = (typeof bruto === "object" && bruto !== null ? bruto : {}) as Record<string, unknown>;
    const fonte = fonteDeProxy(entrada.fonte);

    return {
        fonte,
        proxiesProprias: fonte === "manuais" ? listaDeProxiesProprias(entrada.proxiesProprias) : [],
        // Os dois sistemas não se misturam: modo manual nunca cai na lista pública.
        fallbackGratuito: false,
        protocolos: separarLista(entrada.protocolos),
        paisesPermitidos: listaDePaises(entrada.paisesPermitidos),
        minutosDaColeta: minutosDaColeta(entrada.intervaloDaColeta)
    };
}

/**
 * O processo principal também precisa das opções quando age sozinho: no boot, na
 * coleta automática e na proteção de reconexão, sem nenhuma chamada do renderer.
 */
function opcoesDasSettings(): Opcoes {
    const s = settingsDoPlugin();
    return lerOpcoes({
        fonte: s?.fonte,
        proxiesProprias: s?.proxiesProprias,
        fallbackGratuito: s?.fallbackGratuito,
        protocolos: s?.protocolos,
        paisesPermitidos: s?.paisesPermitidos,
        intervaloDaColeta: s?.intervaloDaColeta
    });
}

/** A lista gratuita só entra no sistema de proxies gratuitas. */
function usaListaGratuita(opcoes: Opcoes) {
    return opcoes.fonte === "gratuitas";
}

function modoConfigurado(): "guardiao" | "boot" | "total" {
    const modo = settingsDoPlugin()?.modo;
    return modo === "boot" || modo === "total" ? modo : "guardiao";
}

function deveProtegerReconexoes() {
    return pluginAtivado()
        && protecaoDeReconexao
        && settingsDoPlugin()?.autoReconectar !== false;
}

/** Descobre de qual sistema veio a proxy escolhida, para lembrá-la no lugar certo. */
function origemDaProxy(proxy: ProxyAnalisada, opcoes: Opcoes): FonteDeProxy {
    return opcoes.proxiesProprias.some(p => analisarProxy(p)?.identidade === proxy.identidade)
        ? "manuais"
        : "gratuitas";
}

// ------------------------------------------------------- autenticação da proxy

const credenciais = new Map<string, { usuario: string; senha: string; }>();

function guardarCredenciais(proxy: ProxyAnalisada) {
    if (proxy.usuario)
        credenciais.set(`${proxy.host}:${proxy.porta}`, { usuario: proxy.usuario, senha: proxy.senha });
}

// O Chromium pede as credenciais da proxy por este evento, uma vez por sessão.
app.on("login", (evento, _wc, _detalhes, info, callback) => {
    if (!info.isProxy) return;

    const creds = credenciais.get(`${info.host}:${info.port}`);
    if (!creds) return;

    evento.preventDefault();
    callback(creds.usuario, creds.senha);
});

// ----------------------------------------------------------- aplicando escopos

function tokenPac(esquema: ProxyAnalisada["esquema"]) {
    switch (esquema) {
        case "socks5": return "SOCKS5";
        case "socks4": return "SOCKS4";
        case "https": return "HTTPS";
        default: return "PROXY";
    }
}

/** PAC que manda apenas o WebSocket do gateway pela proxy. */
function montarPac(proxy: ProxyAnalisada) {
    const via = `${tokenPac(proxy.esquema)} ${proxy.host}:${proxy.porta}`;
    return `function FindProxyForURL(url, host) {
    host = ("" + host).toLowerCase();
    if (host === "gateway.discord.gg" || dnsDomainIs(host, ".gateway.discord.gg")) return "${via}";
    if (dnsDomainIs(host, ".discord.gg") && host.indexOf("gateway") === 0) return "${via}";
    return "DIRECT";
}`;
}

async function resolvePor(url: string, proxy: ProxyAnalisada) {
    try {
        const resolvido = await session.defaultSession.resolveProxy(url);
        return resolvido.includes(`${proxy.host}:${proxy.porta}`);
    } catch {
        return false;
    }
}

/** O Chromium ignora PAC quebrado em silêncio, então cada mudança é conferida. */
async function conferirSomenteGateway(proxy: ProxyAnalisada) {
    return await resolvePor("https://gateway.discord.gg/?v=9&encoding=json", proxy)
        && !await resolvePor("https://cdn.discordapp.com/", proxy);
}

/**
 * Aplica a proxy no escopo pedido e devolve a forma que o Chromium aceitou.
 * Para o escopo `gateway` há três tentativas, da mais precisa para a mais ampla:
 * PAC, lista de exceções e, por último, tudo pela proxy. `null` significa que
 * nenhuma delas colou e a proxy deve ser descartada.
 */
async function aplicar(proxy: ProxyAnalisada, desejado: Exclude<EscopoProxy, "direto">): Promise<FormaDeRota> {
    guardarCredenciais(proxy);
    anotar("rede", "proxy", `Aplicando ${proxy.rotulo}`, `escopo ${desejado}`);

    if (desejado === "total") {
        await session.defaultSession.setProxy({ proxyRules: proxy.regras, proxyBypassRules: "<local>" });
        if (!await resolvePor("https://discord.com/api/v9/gateway", proxy)) {
            anotar("erro", "proxy", `Rota total recusou ${proxy.rotulo}`);
            return null;
        }
        anotar("ok", "proxy", `Rota total em ${proxy.rotulo}`);
        return "total";
    }

    try {
        const pac = montarPac(proxy);
        await session.defaultSession.setProxy({
            pacScript: `data:application/x-ns-proxy-autoconfig;base64,${Buffer.from(pac, "utf8").toString("base64")}`
        });
        if (await conferirSomenteGateway(proxy)) {
            anotar("ok", "proxy", `PAC colou · ${proxy.rotulo}`);
            return "pac";
        }
        anotar("aviso", "proxy", `PAC não isolou o gateway · ${proxy.rotulo}`);
    } catch (e) {
        anotar("aviso", "proxy", `PAC recusado pelo Electron · ${proxy.rotulo}`, textoDoErro(e));
    }

    await session.defaultSession.setProxy({
        proxyRules: proxy.regras,
        proxyBypassRules: EXCECOES_PADRAO.join(";")
    });
    if (await conferirSomenteGateway(proxy)) {
        anotar("ok", "proxy", `Exceções colaram · ${proxy.rotulo}`);
        return "excecoes";
    }
    anotar("aviso", "proxy", `Exceções não isolaram o gateway · ${proxy.rotulo}`);

    await session.defaultSession.setProxy({ proxyRules: proxy.regras, proxyBypassRules: "<local>" });
    if (await resolvePor("https://gateway.discord.gg/", proxy)) {
        anotar("aviso", "proxy", `Caiu para rota total · ${proxy.rotulo}`);
        return "total";
    }

    anotar("erro", "proxy", `Nenhuma rota colou · ${proxy.rotulo}`);
    return null;
}

async function irDireto() {
    pararArrendamento();
    await session.defaultSession.setProxy({ mode: "direct" });
    escopo = "direto";
    forma = null;
    atual = null;
    paisAtual = null;
    anotar("info", "proxy", "Conexão direta");
}

/** Registra a proxy aplicada com sucesso como o estado corrente do processo. */
function adotar(proxy: ProxyAnalisada, novoEscopo: EscopoProxy, novaForma: FormaDeRota, opcoes: Opcoes) {
    atual = proxy;
    paisAtual = paisDe(proxy);
    escopo = novoEscopo;
    forma = novaForma;
    lembrarParaOBoot(proxy, origemDaProxy(proxy, opcoes));
    anotar(
        "ok",
        "proxy",
        `Aplicada ${proxy.rotulo}`,
        `escopo ${novoEscopo} · rota ${novaForma}${paisAtual ? ` · ${paisAtual}` : ""}`
    );
}

// ------------------------------------------------ proxy antes da página abrir

/**
 * Escolha instantânea para o boot: não há tempo de testar nada antes da primeira
 * requisição sair, então vale a última proxy que funcionou naquele modo.
 */
function proxyDoBoot(): ProxyAnalisada | null {
    if (!pluginAtivado()) return null;

    const opcoes = opcoesDasSettings();

    if (opcoes.fonte === "manuais") {
        const salva = lerSalvo<string>(chaveDaUltimaProxy("manuais"));
        if (salva) {
            for (const propria of opcoes.proxiesProprias) {
                const analisada = analisarProxy(propria);
                if (analisada && (chaveDeBoot(analisada) === salva || analisada.identidade === salva))
                    return analisada;
            }
        }

        for (const propria of opcoes.proxiesProprias) {
            const analisada = analisarProxy(propria);
            if (analisada) return analisada;
        }

        // Modo manual nunca usa a lista gratuita, nem no boot.
        return null;
    }

    const salva = analisarProxy(lerSalvo<string>(chaveDaUltimaProxy(opcoes.fonte)));
    if (salva) return salva;

    carregarLista();
    return analisarProxy(lista[0]?.proxy);
}

function aplicarCedo() {
    const proxy = proxyDoBoot();
    if (!proxy || (atual && atual.identidade === proxy.identidade && escopo === "total")) return;

    anotar("info", "boot", `Aplicando proxy de boot ${proxy.rotulo}`);
    guardarCredenciais(proxy);
    session.defaultSession.setProxy({ proxyRules: proxy.regras, proxyBypassRules: "<local>" })
        .then(() => {
            atual = proxy;
            paisAtual = paisDe(proxy);
            escopo = "total";
            forma = "total";
            anotar("ok", "boot", `Boot pela proxy ${proxy.rotulo}`);
        })
        .catch(e => {
            anotar("erro", "boot", "Boot não aplicou a proxy", textoDoErro(e));
        });
}

// ------------------------------------------- guarda do WebSocket do gateway

function ehWebSocketDoGateway(url: string, tipo: string) {
    if (tipo !== "webSocket") return false;

    try {
        const { protocol, hostname } = new URL(url);
        if (protocol !== "wss:" && protocol !== "ws:") return false;

        const host = hostname.toLowerCase();
        return host === "gateway.discord.gg"
            || host.endsWith(".gateway.discord.gg")
            || (host.endsWith(".discord.gg") && host.startsWith("gateway"));
    } catch {
        return false;
    }
}

function pararArrendamento() {
    if (arrendamento !== undefined) {
        clearTimeout(arrendamento);
        arrendamento = undefined;
    }
}

/**
 * A proxy levantada só para salvar uma reconexão é temporária: se o renderer não
 * confirmar o novo escopo dentro do orçamento de proxy, ela sai sozinha para não
 * deixar a sessão presa num túnel que ninguém pediu.
 */
function iniciarArrendamento() {
    pararArrendamento();
    arrendamento = setTimeout(() => {
        arrendamento = undefined;
        void irDireto().catch(() => { });
    }, TIMEOUT_DO_PROXY_MS);
}

async function garantirProxyParaReconexao() {
    if (atual && escopo !== "direto") return true;
    if (armandoReconexao) return armandoReconexao;

    armandoReconexao = (async () => {
        aplicando++;
        try {
            if (!deveProtegerReconexoes()) {
                anotar("aviso", "sessao", "Gateway tentou sair direto, mas a proteção de reconexão está desligada");
                return false;
            }

            anotar("info", "sessao", "Gateway tentou sair direto. Preparando proxy…");
            const opcoes = opcoesDasSettings();
            const candidata = await escolherProxy(opcoes);
            if (!candidata || !deveProtegerReconexoes()) {
                anotar("erro", "sessao", "Não deu para armar proxy na reconexão do gateway");
                return false;
            }

            const alvo: Exclude<EscopoProxy, "direto"> = modoConfigurado() === "total" ? "total" : "gateway";
            const aplicada = await aplicar(candidata, alvo);
            if (!aplicada) {
                descartar(candidata.identidade);
                anotar("erro", "sessao", `Reconexão recusou ${candidata.rotulo}`);
                return false;
            }

            adotar(candidata, alvo, aplicada, opcoes);
            iniciarArrendamento();
            /* Aqui há um WebSocket do gateway parado esperando esta resposta:
               esperar pelo país deixaria o Discord sem conexão por um enfeite. */
            completarPais(candidata);
            anotar("ok", "sessao", `Reconexão armada por ${candidata.rotulo}`);
            return true;
        } catch (e) {
            console.error("[ANPDown] Falhou ao preparar a proxy para a reconexão do gateway", e);
            anotar("erro", "sessao", "Falha ao preparar a proxy da reconexão", textoDoErro(e));
            return false;
        } finally {
            aplicando--;
            armandoReconexao = undefined;
        }
    })();

    return armandoReconexao;
}

/**
 * O Electron vê o WebSocket antes dele sair. Seguramos apenas o socket do gateway
 * enquanto a proxy é preparada. Se não der, o pedido é cancelado em vez de vazar
 * pelo IP real: o Discord tenta de novo em seguida e aí já encontra a proxy de pé.
 */
function instalarGuarda() {
    if (guardaInstalada) return;
    guardaInstalada = true;

    session.defaultSession.webRequest.onBeforeRequest({ urls: ["<all_urls>"] }, (detalhes, callback) => {
        const precisaProteger = ehWebSocketDoGateway(detalhes.url, detalhes.resourceType)
            && deveProtegerReconexoes()
            && escopo === "direto";

        if (!precisaProteger) {
            callback({});
            return;
        }

        void garantirProxyParaReconexao()
            .then(ok => callback(ok ? {} : { cancel: true }))
            .catch(() => callback({ cancel: true }));
    });
}

app.whenReady().then(() => {
    carregarGeo();
    carregarLatencias();
    carregarLista();
    instalarGuarda();
    aplicarCedo();
    iniciarRelogioDaColeta();
    anotar("info", "boot", "Processo principal pronto. Guarda, lista e relógio ligados.");

    // Cada janela nova e cada reload voltam a passar pela proxy do boot.
    app.on("browser-window-created", (_evento, janela) => {
        aplicarCedo();
        janela.webContents.on("did-start-navigation", e => {
            if (e.isMainFrame) aplicarCedo();
        });
    });
});

// ------------------------------------------------------ teste de alcance real

/**
 * Completa o handshake da proxy até `alvo:portaAlvo` e devolve o socket já
 * tunelado, ou `null` se a proxy recusou. Quem chama é dono do socket.
 *
 * O teto é de parede, não de inatividade. `socket.setTimeout` do Node só conta
 * silêncio depois de algum evento, então um TCP que demora a ligar ou um
 * CONNECT que pinga um byte recomeça o relógio — a extração parecia travada e
 * uma proxy de 7 s passava num teto de 5 s. O `setTimeout` de parede corta isso.
 */
function abrirTunel(
    proxy: ProxyAnalisada,
    alvo: string,
    portaAlvo: number,
    timeoutMs: number,
    signal?: AbortSignal
): Promise<Socket | null> {
    if (timeoutMs <= 0 || signal?.aborted) return Promise.resolve(null);

    return new Promise(resolve => {
        const ipv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(proxy.host);
        const socket = ipv4
            ? connect({ host: proxy.host, port: proxy.porta, family: 4 })
            : connect({ host: proxy.host, port: proxy.porta });
        let resolvido = false;

        const pronto = (ok: boolean) => {
            if (resolvido) return;
            resolvido = true;
            clearTimeout(parede);
            signal?.removeEventListener("abort", noAbort);
            socket.setTimeout(0);
            socket.removeListener("timeout", noTimeout);
            socket.removeListener("error", noErro);
            socket.removeListener("close", noClose);
            if (!ok) {
                socket.destroy();
                resolve(null);
                return;
            }
            resolve(socket);
        };

        const noTimeout = () => pronto(false);
        const noErro = () => pronto(false);
        const noClose = () => pronto(false);
        const noAbort = () => pronto(false);
        const parede = setTimeout(() => pronto(false), timeoutMs);

        socket.setTimeout(timeoutMs, noTimeout);
        socket.on("error", noErro);
        socket.on("close", noClose);
        signal?.addEventListener("abort", noAbort);
        if (signal?.aborted) {
            pronto(false);
            return;
        }

        socket.once("connect", () => {
            if (resolvido) return;

            if (proxy.esquema === "http" || proxy.esquema === "https") {
                const auth = proxy.usuario
                    ? `Proxy-Authorization: Basic ${Buffer.from(`${proxy.usuario}:${proxy.senha}`).toString("base64")}\r\n`
                    : "";
                socket.once("data", res => pronto(/^HTTP\/1\.[01] 200/.test(res.toString("latin1"))));
                socket.write(`CONNECT ${alvo}:${portaAlvo} HTTP/1.1\r\nHost: ${alvo}:${portaAlvo}\r\n${auth}\r\n`);
                return;
            }

            const hostBuf = Buffer.from(alvo, "latin1");

            if (proxy.esquema === "socks5") {
                const metodos = proxy.usuario ? [0x00, 0x02] : [0x00];

                const enviarPedido = () => {
                    if (resolvido) return;
                    socket.once("data", res => pronto(res.length >= 2 && res[1] === 0x00));
                    socket.write(Buffer.concat([
                        Buffer.from([0x05, 0x01, 0x00, 0x03, hostBuf.length]),
                        hostBuf,
                        Buffer.from([portaAlvo >> 8, portaAlvo & 0xff])
                    ]));
                };

                socket.once("data", saudacao => {
                    if (resolvido) return;
                    if (saudacao.length < 2) return pronto(false);
                    if (saudacao[1] === 0x00) return enviarPedido();

                    if (saudacao[1] === 0x02 && proxy.usuario) {
                        const usuario = Buffer.from(proxy.usuario, "latin1");
                        const senha = Buffer.from(proxy.senha, "latin1");
                        socket.once("data", resposta => {
                            if (resolvido) return;
                            if (resposta.length < 2 || resposta[1] !== 0x00) return pronto(false);
                            enviarPedido();
                        });
                        socket.write(Buffer.concat([
                            Buffer.from([0x01, usuario.length]), usuario,
                            Buffer.from([senha.length]), senha
                        ]));
                        return;
                    }

                    pronto(false);
                });
                socket.write(Buffer.from([0x05, metodos.length, ...metodos]));
                return;
            }

            socket.once("data", res => pronto(res.length >= 2 && res[1] === 0x5a));
            socket.write(Buffer.concat([
                Buffer.from([0x04, 0x01, portaAlvo >> 8, portaAlvo & 0xff, 0, 0, 0, 1, 0]),
                hostBuf,
                Buffer.from([0])
            ]));
        });
    });
}

function medir(proxy: ProxyAnalisada, timeoutMs: number, signal?: AbortSignal) {
    if (signal?.aborted) return Promise.resolve(-1);
    const inicio = Date.now();
    return abrirTunel(proxy, "gateway.discord.gg", 443, timeoutMs, signal).then(socket => {
        if (!socket) return -1;
        socket.destroy();
        return Date.now() - inicio;
    });
}

function separarHttp(bruto: string) {
    const corte = bruto.indexOf("\r\n\r\n");
    const cabeca = corte >= 0 ? bruto.slice(0, corte) : bruto;
    const corpo = corte >= 0 ? bruto.slice(corte + 4) : "";
    const status = Number(/HTTP\/\d\.\d\s+(\d+)/.exec(cabeca)?.[1] ?? 0);
    return { status, corpo };
}

function codigoDoPais(json: unknown) {
    if (!json || typeof json !== "object") return "";
    const o = json as Record<string, unknown>;
    if (o.success === false || o.status === "fail") return "";
    const bruto = o.country_code ?? o.countryCode ?? o.country;
    if (typeof bruto !== "string") return "";
    const pais = bruto.trim().toUpperCase();
    return /^[A-Z]{2}$/.test(pais) ? pais : "";
}

function lerPeloTunel(
    socket: Socket,
    host: string,
    caminho: string,
    usarTls: boolean,
    timeoutMs: number
): Promise<string> {
    return new Promise((resolve, reject) => {
        const pedido = `GET ${caminho} HTTP/1.1\r\nHost: ${host}\r\nAccept: application/json\r\nConnection: close\r\n\r\n`;
        const pedacos: Buffer[] = [];
        let resolvido = false;
        const fluxo = usarTls
            ? conectarTls({ socket, servername: host })
            : socket;

        const fechar = (erro?: Error) => {
            if (resolvido) return;
            resolvido = true;
            fluxo.destroy();
            socket.destroy();
            if (erro) reject(erro);
            else resolve(Buffer.concat(pedacos).toString("utf8"));
        };

        fluxo.setTimeout(timeoutMs, () => fechar(new Error("tempo")));
        fluxo.on("data", (pedaco: Buffer) => pedacos.push(pedaco));
        fluxo.on("end", () => fechar());
        fluxo.on("error", (erro: Error) => fechar(erro));
        if (usarTls) fluxo.once("secureConnect", () => fluxo.write(pedido));
        else socket.write(pedido);
    });
}

/**
 * Descobre o país do IP de saída pedindo JSON a uma API de geo *através* da
 * proxy. O hostname da proxy e o texto do login nunca entram nessa conta.
 */
async function consultarGeo(proxy: ProxyAnalisada, tetoMs = TIMEOUT_DA_PROXY_MS): Promise<string> {
    const fontes: { host: string; porta: number; tls: boolean; caminho: string; }[] = [
        { host: "ipwho.is", porta: 443, tls: true, caminho: "/" },
        { host: "get.geojs.io", porta: 443, tls: true, caminho: "/v1/ip/country.json" },
        { host: "ip-api.com", porta: 80, tls: false, caminho: "/json/?fields=status,countryCode" }
    ];

    /* Cada request tem o teto de 20 s, mas a descoberta inteira também precisa de
       um: são três fontes com dois requests cada, e numa proxy muda isso somaria
       minutos de espera por um dado que é só enfeite do cartão de status. */
    const orcamento = abrirOrcamento(Math.min(ORCAMENTO_DA_GEO_MS, tetoMs * fontes.length * 2));
    anotar("rede", "geo", `Consultando país de ${proxy.rotulo}`);

    for (const fonte of fontes) {
        const fatia = Math.min(tetoMs, orcamento.fatia());
        // Fatia 0 viraria socket sem timeout, isto é, espera infinita.
        if (fatia <= 0) break;

        try {
            anotar("rede", "geo", `${proxy.rotulo} → ${fonte.host}`);
            const socket = await abrirTunel(proxy, fonte.host, fonte.porta, fatia);
            if (!socket) {
                anotar("aviso", "geo", `${fonte.host} inacessível via ${proxy.rotulo}`);
                continue;
            }

            const leitura = Math.min(tetoMs, orcamento.fatia());
            if (leitura <= 0) {
                socket.destroy();
                break;
            }

            const bruto = await lerPeloTunel(socket, fonte.host, fonte.caminho, fonte.tls, leitura);
            const { status, corpo } = separarHttp(bruto);
            if (status !== 200) {
                anotar("aviso", "geo", `${fonte.host} HTTP ${status}`, proxy.rotulo);
                continue;
            }
            const pais = codigoDoPais(JSON.parse(corpo));
            if (pais) {
                anotar("ok", "geo", `${proxy.rotulo} → ${pais}`, fonte.host);
                return pais;
            }
            anotar("aviso", "geo", `${fonte.host} sem código de país`, proxy.rotulo);
        } catch (e) {
            anotar("aviso", "geo", `${fonte.host} falhou`, textoDoErro(e));
        }
    }

    anotar("aviso", "geo", `${proxy.rotulo} sem país nas APIs`);
    return "";
}

async function garantirPais(proxy: ProxyAnalisada) {
    const ja = paisDe(proxy);
    if (ja) return ja;
    const pais = await consultarGeo(proxy);
    if (pais) guardarPais(proxy, pais);
    return pais || null;
}

/**
 * Descobre o país em segundo plano e atualiza o cartão quando a resposta chegar.
 *
 * Aplicar uma proxy NÃO espera por isto. A consulta viaja dentro do túnel que
 * acabou de ser aberto, então numa proxy que não responde a APIs de geo ela
 * gastava o orçamento inteiro antes de o IPC voltar - e o botão da linha ficava
 * em "..." todo esse tempo. A tela já sabe mostrar "conferindo o país da saída…"
 * enquanto o código não chega, e o painel relê o estado a cada 5 s.
 */
function completarPais(proxy: ProxyAnalisada) {
    if (paisDe(proxy)) return;

    const daLista = lista.find(item => {
        const analisada = analisarProxy(item.proxy);
        return analisada && chaveDeBoot(analisada) === chaveDeBoot(proxy);
    });
    if (daLista?.pais) {
        guardarPais(proxy, daLista.pais);
        if (atual && chaveDeBoot(atual) === chaveDeBoot(proxy)) paisAtual = daLista.pais;
        return;
    }

    // Lista gratuita: o país já veio do repositório. Só as próprias pedem geo.
    if (daLista) return;

    void garantirPais(proxy)
        .then(pais => {
            if (pais && atual && chaveDeBoot(atual) === chaveDeBoot(proxy)) paisAtual = pais;
        })
        .catch(() => { });
}

function garantirGeoDasProprias() {
    /* Enquanto o usuário espera um handshake, a varredura não abre túneis nas
       mesmas proxies: ela competia pela banda e pelo socket da proxy que estava
       sendo aplicada, e atrasava justamente o que estava na frente dele. */
    if (preenchendoGeo || aplicando > 0) return;

    const opcoes = opcoesDasSettings();
    const faltando: ProxyAnalisada[] = [];

    if (opcoes.fonte !== "manuais") return;

    for (const propria of opcoes.proxiesProprias) {
        const analisada = analisarProxy(propria);
        if (analisada && !paisDe(analisada)) faltando.push(analisada);
    }

    if (!faltando.length) return;

    preenchendoGeo = (async () => {
        /* Uma lista cheia de proxies sem país, a 20 s por request, encheria a
           tarde inteira de trabalho de fundo. A varredura pega o que consegue
           dentro do orçamento e o resto fica para a próxima leitura de estado. */
        const orcamento = abrirOrcamento(ORCAMENTO_DA_COLETA_MS);

        for (const proxy of faltando) {
            if (orcamento.esgotado() || aplicando > 0) break;

            const pais = await garantirPais(proxy);
            if (!pais) continue;
            if (atual && chaveDeBoot(atual) === chaveDeBoot(proxy)) paisAtual = pais;
            for (const item of lista) {
                const analisada = analisarProxy(item.proxy);
                if (analisada && chaveDeBoot(analisada) === chaveDeBoot(proxy))
                    item.pais = pais;
            }
            salvarLista();
        }
    })().catch(e => {
        console.error("[ANPDown] Geolocalização das proxies falhou", e);
    }).finally(() => {
        preenchendoGeo = null;
    });
}

/**
 * Orçamento de tempo compartilhado por uma sequência de tentativas: o teto vale
 * para a operação inteira, e cada request recebe no máximo TIMEOUT_DA_PROXY_MS
 * para que uma proxy travada não coma o resto.
 *
 * `fatia()` devolve 0 quando o orçamento acabou. Todo mundo que recebe uma fatia
 * precisa tratar o 0 como "não tente", porque `setTimeout(0)` num socket significa
 * "sem timeout" - ou seja, esperar para sempre.
 */
function abrirOrcamento(total = TIMEOUT_DO_PROXY_MS) {
    const fim = Date.now() + total;

    return {
        fatia: () => {
            const restante = fim - Date.now();
            return restante <= 0 ? 0 : Math.min(TIMEOUT_DA_PROXY_MS, restante);
        },
        esgotado: () => Date.now() >= fim
    };
}

// ------------------------------------------------ lista de proxies gratuitas

interface Candidata { proxy: string; pais: string; }

function fontesAtivas(aceitos: Set<string>) {
    return FONTES_PUBLICAS.filter(fonte => !fonte.soSe || aceitos.has(fonte.soSe));
}

/**
 * Abre as fontes numa ordem nova a cada coleta. Para cada país, só pede a
 * próxima lista enquanto ele tiver menos de `META_POR_PAIS` endereços únicos.
 * O arquivo que estoura a meta entra inteiro.
 */
async function colherListas(
    paises: string[],
    aceitos: Set<string>,
    bloqueados: Set<string>,
    permitidos: Set<string>
): Promise<{ candidatas: Candidata[]; brutas: number; arquivos: number; abertas: number; naFila: number; }> {
    const fontes = embaralhar(fontesAtivas(aceitos));
    anotar(
        "info",
        "fonte",
        `Ordem desta coleta: ${fontes.map(fonte => fonte.nome).join(" → ") || "nenhuma"}`,
        `meta ${META_POR_PAIS} únicos por país`
    );

    const porPais = new Map<string, Candidata[]>();
    const unicas = new Map<string, Set<string>>();
    for (const pais of paises) {
        porPais.set(pais, []);
        unicas.set(pais, new Set());
    }

    const abaixoDaMeta = () => paises.filter(pais => (unicas.get(pais)?.size ?? 0) < META_POR_PAIS);
    const serve = (candidata: Candidata) =>
        !estaDescartada(candidata.proxy)
        && !!candidata.pais
        && !bloqueados.has(candidata.pais)
        && permitidos.has(candidata.pais);

    let brutas = 0;
    let arquivos = 0;
    let abertas = 0;

    for (const fonte of fontes) {
        const pendentes = abaixoDaMeta();
        if (!pendentes.length) break;

        abertas++;
        const lotes = await mapearComTeto(pendentes, DOWNLOADS_SIMULTANEOS, async pais => {
            try {
                const corpo = await baixar(fonte.url(pais));
                return lerListaDoPais(corpo, pais, aceitos, fonte.padrao);
            } catch {
                return [] as Candidata[];
            }
        });

        const resumo: string[] = [];
        for (let i = 0; i < pendentes.length; i++) {
            const pais = pendentes[i];
            const lote = lotes[i];
            brutas += lote.length;
            if (lote.length) arquivos++;

            const lista = porPais.get(pais)!;
            const vistas = unicas.get(pais)!;
            for (const candidata of lote) {
                if (vistas.has(candidata.proxy) || !serve(candidata)) continue;
                vistas.add(candidata.proxy);
                lista.push(candidata);
            }
            resumo.push(`${pais} ${vistas.size}${vistas.size >= META_POR_PAIS ? "+" : `/${META_POR_PAIS}`}`);
        }

        const faltam = abaixoDaMeta();
        anotar(
            faltam.length ? "info" : "ok",
            "fonte",
            `${fonte.nome}: ${resumo.join(" · ")}`,
            faltam.length
                ? `${faltam.length} país${faltam.length === 1 ? "" : "es"} ainda abaixo da meta`
                : "meta batida, próximas fontes ficam de fora"
        );
    }

    const faltam = abaixoDaMeta();
    if (faltam.length) {
        anotar(
            "aviso",
            "fonte",
            `Abaixo da meta: ${faltam.map(pais => `${pais} ${unicas.get(pais)!.size}/${META_POR_PAIS}`).join(", ")}`,
            `${abertas} de ${fontes.length} fontes abertas`
        );
    } else if (abertas < fontes.length) {
        anotar(
            "ok",
            "fonte",
            `Só ${abertas} de ${fontes.length} fontes precisaram abrir`,
            `${fontes.length - abertas} nem foram baixadas`
        );
    }

    return {
        candidatas: paises.flatMap(pais => porPais.get(pais)!),
        brutas,
        arquivos,
        abertas,
        naFila: fontes.length
    };
}

/**
 * Uma linha por proxy. Sem esquema vira o padrão da fonte (`http` na maioria,
 * `socks4`/`socks5` quando o arquivo é óbvio). `https://` e `https.txt` viram HTTP.
 */
function lerListaDoPais(
    corpo: string,
    pais: string,
    protocolos: Set<string>,
    padrao: "http" | "socks4" | "socks5"
): Candidata[] {
    const saida: Candidata[] = [];
    for (const linha of corpo.split(/\r?\n/)) {
        let bruto = linha.trim().replace(/^\uFEFF/, "");
        if (!bruto || bruto.startsWith("#") || bruto.startsWith("//")) continue;
        const comentario = bruto.search(/\s+#/);
        if (comentario >= 0) bruto = bruto.slice(0, comentario).trim();
        if (
            (bruto.startsWith('"') && bruto.endsWith('"')) ||
            (bruto.startsWith("'") && bruto.endsWith("'"))
        ) {
            bruto = bruto.slice(1, -1).trim();
        }
        bruto = bruto.replace(/\/+$/, "");
        bruto = bruto.replace(/^https:\/\//i, "http://");
        const analisada = analisarColagem(bruto, padrao);
        if (!analisada) continue;

        const esquema = analisada.esquema === "https" ? "http" : analisada.esquema;
        if (!protocolos.has(esquema)) continue;

        const proxy = esquema === analisada.esquema
            ? analisada.regras
            : `http://${analisada.host}:${analisada.porta}`;
        saida.push({ proxy, pais });
    }
    return saida;
}

/** Embaralha para que coletas seguidas não caiam sempre nas mesmas candidatas. */
function embaralhar<T>(itens: T[]) {
    for (let i = itens.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [itens[i], itens[j]] = [itens[j], itens[i]];
    }
    return itens;
}

async function mapearComTeto<T, R>(itens: T[], teto: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const saida = new Array<R>(itens.length);
    let proximo = 0;
    const trabalhador = async () => {
        while (true) {
            const i = proximo++;
            if (i >= itens.length) return;
            saida[i] = await fn(itens[i]);
        }
    };
    await Promise.all(Array.from({ length: Math.min(teto, itens.length) }, trabalhador));
    return saida;
}

function baixar(url: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const req = request(url, {
            headers: {
                "User-Agent": "ANPDown",
                Accept: "text/plain"
            }
        }, res => {
            if (res.statusCode !== 200) {
                res.resume();
                return reject(new Error(`Status inesperado ${res.statusCode}`));
            }

            let tamanho = 0;
            const pedacos: Buffer[] = [];
            res.on("data", (pedaco: Buffer) => {
                tamanho += pedaco.length;
                if (tamanho > LIMITE_DA_RESPOSTA) req.destroy(new Error("Resposta muito grande"));
                else pedacos.push(pedaco);
            });
            res.on("end", () => resolve(Buffer.concat(pedacos).toString("utf8")));
        });
        req.on("error", reject);
        req.setTimeout(TIMEOUT_DA_FONTE_MS, () => req.destroy(new Error("Tempo esgotado")));
        req.end();
    });
}

/**
 * Junta as listas públicas dos países escolhidos até a meta por país, tira
 * duplicata (`esquema://host:porta`), embaralha e testa em paralelo. Ao achar
 * 25 vivas, para, descarta o resto e devolve só essas, da mais rápida para a
 * mais lenta.
 */
async function montarLista(opcoes: Opcoes): Promise<ItemDaLista[]> {
    const protocolos = opcoes.protocolos.filter(p => PROTOCOLOS_VALIDOS.includes(p));
    if (!protocolos.length) protocolos.push("socks5");

    const bloqueados = new Set(PAISES_SEMPRE_BLOQUEADOS);
    const suportados = new Set(CODIGOS_PERMITIDOS.filter(c => !bloqueados.has(c)));
    const escolhidos = opcoes.paisesPermitidos.filter(c => suportados.has(c));
    // Seleção vazia significa "qualquer país suportado", não "nenhum país".
    const permitidos = new Set(escolhidos.length ? escolhidos : suportados);
    const aceitos = new Set(protocolos);
    const vistas = new Set<string>();
    const candidatas: Candidata[] = [];

    anotar("info", "fonte", `Extração: ${[...permitidos].join(", ")}`, protocolos.join(", "));

    const colheita = await colherListas([...permitidos], aceitos, bloqueados, permitidos);
    embaralhar(colheita.candidatas);

    for (const candidata of colheita.candidatas) {
        if (vistas.has(candidata.proxy) || estaDescartada(candidata.proxy)) continue;
        if (!candidata.pais || bloqueados.has(candidata.pais)) continue;
        if (!permitidos.has(candidata.pais)) continue;

        vistas.add(candidata.proxy);
        candidatas.push(candidata);
    }

    anotar(
        "ok",
        "fonte",
        `Juntas: ${colheita.brutas} linhas → ${candidatas.length} únicas`,
        `${colheita.arquivos} arquivos · ${colheita.abertas}/${colheita.naFila} fontes`
    );

    if (!candidatas.length) {
        anotar("aviso", "fonte", "Nenhuma candidata depois do download");
        return [];
    }

    const fila = embaralhar(candidatas);
    const encontradas: ItemDaLista[] = [];
    let cursor = 0;
    let emVoo = 0;
    const corte = new AbortController();

    anotar("info", "teste", `Fila embaralhada: ${fila.length} candidatas, alvo ${ALVO_DA_LISTA}`, `${TESTES_SIMULTANEOS} workers · ping ${TIMEOUT_DA_PROXY_MS}ms`);

    const orcamento = abrirOrcamento(ORCAMENTO_DA_COLETA_MS);

    const trabalhador = async () => {
        while (cursor < fila.length && encontradas.length < ALVO_DA_LISTA && !corte.signal.aborted && !orcamento.esgotado()) {
            const candidata = fila[cursor++];
            const analisada = analisarProxy(candidata.proxy);
            if (!analisada) continue;

            const teto = Math.min(TIMEOUT_DA_PROXY_MS, orcamento.fatia());
            if (teto <= 0) break;

            emVoo++;
            const latencia = await medir(analisada, teto, corte.signal);
            emVoo--;
            if (corte.signal.aborted) break;
            if (latencia < 0) {
                anotar("aviso", "teste", `${analisada.rotulo} morta`, `${candidata.pais} · teto ${teto}ms`);
                continue;
            }
            if (encontradas.length >= ALVO_DA_LISTA) break;

            const pais = candidata.pais;
            if (!pais || bloqueados.has(pais)) continue;
            if (!permitidos.has(pais)) continue;
            guardarPais(analisada, pais);
            guardarLatencia(analisada, latencia);

            encontradas.push({
                proxy: candidata.proxy,
                pais,
                latenciaMs: latencia,
                testadaEm: Date.now()
            });
            anotar("ok", "teste", `${analisada.rotulo} viva ${latencia}ms`, `${pais} · ${encontradas.length}/${ALVO_DA_LISTA}`);
            if (encontradas.length >= ALVO_DA_LISTA) {
                anotar("info", "teste", `Alvo de ${ALVO_DA_LISTA} vivas. Cortando o resto.`);
                corte.abort();
                break;
            }
        }
    };

    const pulso = setInterval(() => {
        if (!emVoo) return;
        anotar(
            "info",
            "teste",
            `Ainda testando… ${encontradas.length} vivas, ${emVoo} no ar`,
            `${Math.min(cursor, fila.length)}/${fila.length} olhadas`
        );
    }, 2_000);

    try {
        await Promise.all(Array.from({ length: Math.min(TESTES_SIMULTANEOS, fila.length) }, trabalhador));
    } finally {
        clearInterval(pulso);
    }

    encontradas.sort((a, b) => a.latenciaMs - b.latenciaMs);
    if (orcamento.esgotado() && encontradas.length < ALVO_DA_LISTA)
        anotar("aviso", "fonte", `Orçamento esgotou com ${encontradas.length}/${ALVO_DA_LISTA} vivas`);
    else
        anotar("ok", "fonte", `Parou com ${encontradas.length} vivas. O resto foi descartado.`, encontradas.map(i => `${i.latenciaMs}ms`).join(" · "));
    return encontradas.slice(0, ALVO_DA_LISTA);
}

/** Com coleta automática ligada, a lista vale exatamente até a próxima coleta. */
function validadeDaLista(opcoes: Opcoes) {
    return opcoes.minutosDaColeta > COLETA_DESLIGADA
        ? opcoes.minutosDaColeta * 60_000
        : VALIDADE_PADRAO_DA_LISTA_MS;
}

/**
 * Ponto único de atualização da lista. Coletas simultâneas compartilham a mesma
 * promessa, e o resultado novo é mesclado na frente do que já estava salvo.
 */
function atualizarLista(opcoes: Opcoes, forcar: boolean) {
    if (forcar) zerarDescartadas();
    if (atualizandoLista) return atualizandoLista;
    if (!forcar && lista.length && Date.now() - listaTestadaEm < validadeDaLista(opcoes))
        return Promise.resolve(lista);

    anotar("info", "fonte", forcar ? "Coleta forçada" : "Coleta: lista velha ou vazia");
    atualizandoLista = montarLista(opcoes)
        .then(encontradas => {
            if (encontradas.length) {
                const mescladas = [
                    ...encontradas,
                    ...lista.filter(item =>
                        !encontradas.some(nova => nova.proxy === item.proxy) && !estaDescartada(item.proxy))
                ];
                lista = mescladas.slice(0, TAMANHO_MAXIMO_SALVO);
                listaTestadaEm = Date.now();
                salvarLista();
                anotar("ok", "fonte", `Lista gravada: ${lista.length} vivas`, lista.map(i => `${i.latenciaMs}ms ${i.pais}`).join(" · "));
            } else {
                anotar("aviso", "fonte", "Coleta não gravou nada: nenhuma viva");
            }
            return lista;
        })
        .finally(() => { atualizandoLista = null; });

    return atualizandoLista;
}

// ------------------------------------------------------- coleta automática

function agendarColeta(minutos: number) {
    minutosAgendados = minutos;
    proximaColetaEm = minutos > COLETA_DESLIGADA ? Date.now() + minutos * 60_000 : 0;
}

function garantirColetaAgendada() {
    const opcoes = opcoesDasSettings();
    if (!pluginAtivado() || opcoes.minutosDaColeta === COLETA_DESLIGADA || !usaListaGratuita(opcoes)) {
        proximaColetaEm = 0;
        minutosAgendados = -1;
        return;
    }

    if (opcoes.minutosDaColeta !== minutosAgendados || !proximaColetaEm)
        agendarColeta(opcoes.minutosDaColeta);
}

/**
 * Uma batida do relógio: decide se já é hora de extrair uma lista nova. Fica no
 * processo principal de propósito, para continuar rodando com as configurações
 * fechadas e mesmo enquanto o renderer recarrega.
 */
async function baterORelogio() {
    garantirColetaAgendada();
    if (!proximaColetaEm || atualizandoLista) return;
    if (Date.now() < proximaColetaEm) return;

    const opcoes = opcoesDasSettings();
    agendarColeta(opcoes.minutosDaColeta);
    anotar("info", "fonte", "Coleta automática disparada");
    try {
        await atualizarLista(opcoes, true);
    } catch (e) {
        console.error("[ANPDown] Coleta automática falhou", e);
        anotar("erro", "fonte", "Coleta automática falhou", textoDoErro(e));
    }
}

function iniciarRelogioDaColeta() {
    if (relogioDaColeta) return;

    relogioDaColeta = setInterval(() => void baterORelogio(), BATIDA_DA_COLETA_MS);
    void baterORelogio();
}

// ------------------------------------------------------------ escolha da proxy

function paisPermitido(proxy: string, opcoes: Opcoes) {
    const analisada = analisarProxy(proxy);
    const pais = analisada ? paisDe(analisada) : paisPorProxy.get(proxy);
    if (!pais || PAISES_SEMPRE_BLOQUEADOS.includes(pais)) return false;

    // Fora de Américas e Europa nada passa, mesmo que a lista antiga tenha guardado.
    if (!CODIGOS_PERMITIDOS.includes(pais)) return false;

    const escolhidos = opcoes.paisesPermitidos.filter(c => CODIGOS_PERMITIDOS.includes(c));
    return escolhidos.length ? escolhidos.includes(pais) : true;
}

/**
 * Ordem de escolha, respeitando a separação entre os dois sistemas:
 * - modo manual: as proxies da lista própria, na ordem da adição;
 * - modo gratuito: lista salva primeiro, coleta nova depois.
 *
 * `ignorarIdentidade` pula a proxy atual na troca manual, para o ciclo A -> B -> A
 * não ficar preso no mesmo login.
 *
 * A busca inteira cabe no orçamento de 90 s, não 90 s por proxy testada.
 */
async function escolherProxy(opcoes: Opcoes, ignorarIdentidade?: string): Promise<ProxyAnalisada | null> {
    const orcamento = abrirOrcamento();
    anotar("info", "proxy", opcoes.fonte === "manuais" ? "Procurando nas próprias…" : "Procurando na lista salva…");

    if (opcoes.fonte === "manuais") {
        for (const propria of opcoes.proxiesProprias) {
            if (orcamento.esgotado()) return null;

            const analisada = analisarProxy(propria);
            if (!analisada) continue;
            if (analisada.identidade === ignorarIdentidade) continue;
            if (estaDescartada(analisada.identidade)) continue;
            const ping = await medir(analisada, orcamento.fatia());
            if (ping >= 0) {
                anotar("ok", "teste", `${analisada.rotulo} escolhida ${ping}ms`);
                return analisada;
            }
            anotar("aviso", "teste", `${analisada.rotulo} não respondeu na escolha`);
        }

        anotar("erro", "proxy", "Nenhuma própria respondeu");
        return null;
    }

    for (const item of lista) {
        if (orcamento.esgotado()) break;
        if (estaDescartada(item.proxy) || !paisPermitido(item.proxy, opcoes)) continue;

        const analisada = analisarProxy(item.proxy);
        if (!analisada) continue;
        const ping = await medir(analisada, orcamento.fatia());
        if (ping >= 0) {
            anotar("ok", "teste", `${analisada.rotulo} escolhida ${ping}ms`, item.pais);
            return analisada;
        }
        anotar("aviso", "teste", `${analisada.rotulo} não respondeu na escolha`, item.pais);
    }

    // Sem orçamento não vale começar uma coleta: melhor desistir agora e tentar
    // de novo na próxima oportunidade, com o tempo cheio.
    if (orcamento.esgotado()) {
        anotar("aviso", "proxy", "Orçamento da escolha esgotou antes de coletar");
        return null;
    }

    // A lista salva não serviu: coleta uma nova, que já vem testada e ordenada.
    anotar("info", "fonte", "Lista salva não serviu. Coletando outra.");
    const novas = await atualizarLista(opcoes, true);
    for (const item of novas) {
        if (estaDescartada(item.proxy) || !paisPermitido(item.proxy, opcoes)) continue;

        const analisada = analisarProxy(item.proxy);
        if (analisada) {
            anotar("ok", "proxy", `Escolhida da coleta nova: ${analisada.rotulo}`, item.pais);
            return analisada;
        }
    }

    anotar("erro", "proxy", "Nenhuma proxy funcional encontrada");
    return null;
}

// --------------------------------------------------------------------- IPC

function estado(): EstadoNativo {
    garantirColetaAgendada();
    garantirGeoDasProprias();
    return {
        escopo,
        proxy: atual?.rotulo ?? null,
        identidade: atual?.identidade ?? null,
        pais: paisAtual,
        paises: Object.fromEntries(paisPorProxy),
        latencias: Object.fromEntries(latenciaPorProxy),
        forma,
        tamanhoDaLista: lista.length,
        listaTestadaEm,
        descartadas: (varrerDescartadas(), descartadas.size),
        fonte: fonteDeProxy(settingsDoPlugin()?.fonte),
        proximaColetaEm,
        coletando: atualizandoLista !== null
    };
}

export function obterEstado(_: IpcMainInvokeEvent): EstadoNativo {
    return estado();
}

export function obterLista(_: IpcMainInvokeEvent): ItemDaLista[] {
    return lista.slice(0, TAMANHO_MAXIMO_SALVO);
}

/** Muda o escopo aplicado, reaproveitando a proxy atual quando ela ainda serve. */
export async function definirEscopo(
    _: IpcMainInvokeEvent,
    desejado: unknown,
    opcoesBrutas: unknown
): Promise<ResultadoNativo<{ estado: EstadoNativo; }>> {
    if (desejado !== "total" && desejado !== "gateway" && desejado !== "direto")
        return { ok: false, erro: "Escopo inválido." };

    anotar("info", "proxy", `Escopo pedido: ${desejado}`);

    if (desejado === "direto") {
        try {
            await irDireto();
            return { ok: true, estado: estado() };
        } catch {
            return { ok: false, erro: "Não foi possível restaurar a conexão direta." };
        }
    }

    const opcoes = lerOpcoes(opcoesBrutas);

    aplicando++;
    try {
        const aindaServe = atual
            && !estaDescartada(atual.identidade)
            && await medir(atual, TIMEOUT_DA_PROXY_MS) >= 0;

        anotar("info", "proxy", aindaServe && atual
            ? `Atual ainda serve: ${atual.rotulo}`
            : "Atual não serve, escolhendo outra");

        const candidata = aindaServe ? atual : await escolherProxy(opcoes);

        if (!candidata) {
            anotar("erro", "proxy", "Definir escopo: nenhuma candidata");
            return {
                ok: false,
                erro: opcoes.fonte === "manuais"
                    ? (opcoes.proxiesProprias.length > 1
                        ? "Nenhuma das suas proxies respondeu. Confira os endereços na lista."
                        : "Sua proxy não respondeu. Confira endereço, protocolo e autenticação.")
                    : "Nenhuma proxy funcional encontrada nos países selecionados."
            };
        }

        try {
            const aplicada = await aplicar(candidata, desejado);
            if (!aplicada) {
                descartar(candidata.identidade);
                anotar("erro", "proxy", `Definir escopo recusou ${candidata.rotulo}`);
                return { ok: false, erro: `Não consegui rotear o tráfego por ${candidata.rotulo}.` };
            }

            pararArrendamento();
            adotar(candidata, desejado, aplicada, opcoes);
            completarPais(candidata);
            return { ok: true, estado: estado() };
        } catch (e) {
            anotar("erro", "proxy", "Electron recusou a configuração de proxy", textoDoErro(e));
            return { ok: false, erro: "O Electron recusou essa configuração de proxy." };
        }
    } finally {
        aplicando--;
    }
}

/** Descarta a proxy atual e reaplica o mesmo escopo com a próxima melhor. */
export async function rotacionarProxy(
    _: IpcMainInvokeEvent,
    opcoesBrutas: unknown
): Promise<ResultadoNativo<{ estado: EstadoNativo; }>> {
    const opcoes = lerOpcoes(opcoesBrutas);
    const anterior = atual;
    anotar("aviso", "proxy", `Rotacionando. Sai ${anterior?.rotulo ?? "nenhuma"}`);

    if (anterior) {
        if (usaListaGratuita(opcoes)) {
            descartar(anterior.identidade);
            lista = lista.filter(item => item.proxy !== anterior.regras);
            salvarLista();
        }
    }

    const desejado: Exclude<EscopoProxy, "direto"> = escopo === "total" ? "total" : "gateway";
    atual = null;

    aplicando++;
    try {
        const candidata = await escolherProxy(opcoes, anterior?.identidade);
        if (!candidata) {
            // Sem alternativa, é melhor manter a proxy antiga do que perder o bypass.
            atual = anterior;
            anotar("erro", "proxy", "Rotação sem alternativa. Mantive a anterior.");
            return { ok: false, erro: "Não sobrou nenhuma proxy alternativa funcionando." };
        }

        try {
            const aplicada = await aplicar(candidata, desejado);
            if (!aplicada) {
                descartar(candidata.identidade);
                atual = anterior;
                return { ok: false, erro: `Não consegui rotear o tráfego por ${candidata.rotulo}.` };
            }

            pararArrendamento();
            adotar(candidata, desejado, aplicada, opcoes);
            completarPais(candidata);
            return { ok: true, estado: estado() };
        } catch {
            atual = anterior;
            return { ok: false, erro: "O Electron recusou essa configuração de proxy." };
        }
    } finally {
        aplicando--;
    }
}

/** Revalida e completa a lista atual, sem jogar fora o que já funciona. */
export async function aquecerLista(
    _: IpcMainInvokeEvent,
    opcoesBrutas: unknown,
    forcar?: unknown
): Promise<ResultadoNativo<{ itens: ItemDaLista[]; }>> {
    const opcoes = lerOpcoes(opcoesBrutas);
    anotar("info", "fonte", forcar === true ? "Revalidando lista (forçado)" : "Aquecendo lista se estiver velha");
    const itens = await atualizarLista(opcoes, forcar === true);

    if (itens.length) {
        agendarColeta(opcoes.minutosDaColeta);
        return { ok: true, itens };
    }

    return { ok: false, erro: "Nenhuma proxy funcional nos países selecionados." };
}

/**
 * Extrai uma lista totalmente nova: joga fora a salva, zera as descartadas e
 * busca tudo de novo na fonte gratuita. É o oposto de "revalidar", que reaproveita
 * o que já existe, e também reinicia a contagem da coleta automática.
 */
export async function extrairListaNova(
    _: IpcMainInvokeEvent,
    opcoesBrutas: unknown
): Promise<ResultadoNativo<{ itens: ItemDaLista[]; }>> {
    const opcoes = lerOpcoes(opcoesBrutas);
    anotar("info", "fonte", "Extração nova: lista e descartadas zeradas");

    lista = [];
    listaTestadaEm = 0;
    salvarLista();

    const itens = await atualizarLista(opcoes, true);
    agendarColeta(opcoes.minutosDaColeta);

    return itens.length
        ? { ok: true, itens }
        : { ok: false, erro: "A fonte não devolveu nenhuma proxy viva nos países selecionados." };
}

/** Teste de um endereço, usado pelo botão Adicionar Proxy da lista própria. */
export async function testarProxy(
    _: IpcMainInvokeEvent,
    proxyBruta: unknown
): Promise<ResultadoNativo<{ latenciaMs: number; pais: string; }>> {
    const analisada = analisarProxy(proxyBruta);
    if (!analisada) return { ok: false, erro: "Endereço inválido. Confira host, porta, protocolo e autenticação." };

    anotar("rede", "teste", `Teste manual de ${analisada.rotulo}`);
    const latencia = await medir(analisada, TIMEOUT_DA_PROXY_MS);
    if (latencia < 0) {
        anotar("erro", "teste", `${analisada.rotulo} recusou o gateway`);
        return { ok: false, erro: "A proxy não aceitou conexão com gateway.discord.gg." };
    }

    guardarLatencia(analisada, latencia);
    /* Este é o único lugar onde vale esperar pelo país: o usuário acabou de pedir
       um teste e o código do país é parte do resultado. O orçamento de geo limita
       a espera, e sem resposta a proxy é aprovada mesmo assim. */
    const pais = (await garantirPais(analisada)) ?? "";
    anotar("ok", "teste", `${analisada.rotulo} ok ${latencia}ms`, pais || "sem país");
    return { ok: true, latenciaMs: latencia, pais };
}

/**
 * Aplica uma proxy específica da lista, escolhida na tela. Serve tanto para a
 * lista gratuita quanto para as próprias. Não descarta a anterior: o usuário
 * pode voltar nela pela mesma lista.
 */
export async function usarProxy(
    _: IpcMainInvokeEvent,
    proxyBruta: unknown,
    opcoesBrutas: unknown
): Promise<ResultadoNativo<{ estado: EstadoNativo; latenciaMs: number; }>> {
    const opcoes = lerOpcoes(opcoesBrutas);
    const analisada = analisarProxy(proxyBruta);
    if (!analisada) return { ok: false, erro: "Essa proxy não está na lista." };

    const naPropria = opcoes.proxiesProprias.some(p => analisarProxy(p)?.identidade === analisada.identidade);
    const naGratuita = !naPropria && lista.some(item => item.proxy === analisada.regras || item.proxy === proxyBruta);
    if (!naGratuita && !naPropria)
        return { ok: false, erro: "Essa proxy saiu da lista." };

    if (atual?.identidade === analisada.identidade && escopo !== "direto")
        return { ok: true, estado: estado(), latenciaMs: latenciaDe(analisada) ?? 0 };

    anotar("info", "proxy", `Pedido para usar ${analisada.rotulo}`);
    aplicando++;
    try {
        const latencia = await medir(analisada, TIMEOUT_DA_PROXY_MS);
        if (latencia < 0) {
            descartar(analisada.identidade);
            anotar("erro", "teste", `${analisada.rotulo} não respondeu ao usar`);
            if (naGratuita) {
                lista = lista.filter(item => item.proxy !== analisada.regras && item.proxy !== proxyBruta);
                salvarLista();
                return { ok: false, erro: `${analisada.rotulo} não respondeu. Tirei da lista.` };
            }
            return { ok: false, erro: `${analisada.rotulo} não respondeu.` };
        }

        const desejado: Exclude<EscopoProxy, "direto"> = escopo === "total" ? "total" : "gateway";

        try {
            const aplicada = await aplicar(analisada, desejado);
            if (!aplicada) {
                descartar(analisada.identidade);
                if (naGratuita) {
                    lista = lista.filter(item => item.proxy !== analisada.regras && item.proxy !== proxyBruta);
                    salvarLista();
                }
                return { ok: false, erro: `Não consegui rotear o tráfego por ${analisada.rotulo}.` };
            }

            pararArrendamento();
            guardarLatencia(analisada, latencia);
            adotar(analisada, desejado, aplicada, opcoes);
            /* A proxy já está valendo: o país entra no cartão quando chegar, sem
               segurar o botão da linha em "..." esperando três APIs de geo. */
            completarPais(analisada);
            return { ok: true, estado: estado(), latenciaMs: latencia };
        } catch {
            return { ok: false, erro: "O Electron recusou essa configuração de proxy." };
        }
    } finally {
        aplicando--;
    }
}

export function definirProtecaoReconexao(_: IpcMainInvokeEvent, ativa: unknown) {
    protecaoDeReconexao = ativa === true;
    anotar("info", "sessao", protecaoDeReconexao ? "Proteção de reconexão ligada" : "Proteção de reconexão desligada");
    return { ok: true as const, ativa: protecaoDeReconexao };
}

export function limparDescartadas(_: IpcMainInvokeEvent) {
    zerarDescartadas();
    anotar("info", "proxy", "Descartadas zeradas");
    return { ok: true as const };
}

/** Linhas novas do diário, a partir de `depoisDe` (id exclusivo). Sem argumento, devolve o buffer inteiro. */
export function obterRegistro(_: IpcMainInvokeEvent, depoisDe?: unknown): LinhaDoRegistro[] {
    const corte = typeof depoisDe === "number" && Number.isFinite(depoisDe) ? depoisDe : 0;
    return registro.filter(linha => linha.id > corte);
}

export function limparRegistro(_: IpcMainInvokeEvent) {
    registro.length = 0;
    sequenciaDoRegistro = 0;
    anotar("info", "sessao", "Diário limpo");
    return { ok: true as const };
}

export function anotarDoRenderer(
    _: IpcMainInvokeEvent,
    nivelBruto: unknown,
    canalBruto: unknown,
    textoBruto: unknown,
    detalheBruto?: unknown
) {
    const nivel = NIVEIS_DO_REGISTRO.includes(nivelBruto as NivelDoRegistro)
        ? nivelBruto as NivelDoRegistro
        : "info";
    const canal = CANAIS_DO_REGISTRO.includes(canalBruto as CanalDoRegistro)
        ? canalBruto as CanalDoRegistro
        : "sessao";
    const texto = typeof textoBruto === "string" ? textoBruto.trim() : "";
    if (!texto) return { ok: false as const };

    const detalhe = typeof detalheBruto === "string" && detalheBruto.trim()
        ? detalheBruto.trim()
        : undefined;
    anotar(nivel, canal, texto, detalhe);
    return { ok: true as const };
}
