/*
 * ANPDown - plugin para Equicord/Vencord
 * Tipos e utilitários compartilhados entre o renderer (index.ts) e o processo
 * principal do Electron (native.ts). Nada aqui importa React nem Electron, para
 * que os dois lados possam usar este arquivo sem arrastar dependências.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// ------------------------------------------------------------ endereços de proxy

/** esquema://[usuario:senha@]host:porta */
export const REGEX_PROXY =
    /^(socks4|socks5|https?):\/\/(?:([^:@/\s]{1,128}):([^:@/\s]{1,128})@)?([^:@/\s]{1,253}):(\d{1,5})$/;

/** host:porta, o que o formulário manual pede, sem esquema e sem credenciais. */
export const REGEX_ENDERECO = /^([^:@/\s]{1,253}):(\d{1,5})$/;

/** Só o esquema de uma entrada colada, quando ela vem com um. */
const REGEX_ESQUEMA = /^(socks4|socks5|https?):\/\/(.+)$/i;

export type EsquemaProxy = "http" | "https" | "socks4" | "socks5";

export const ESQUEMAS_PROXY: { id: EsquemaProxy; rotulo: string; }[] = [
    { id: "socks5", rotulo: "SOCKS5" },
    { id: "http", rotulo: "HTTP" },
    { id: "https", rotulo: "HTTPS" },
    { id: "socks4", rotulo: "SOCKS4" }
];

export interface ProxyAnalisada {
    esquema: EsquemaProxy;
    host: string;
    porta: number;
    usuario: string;
    senha: string;
    /** texto sem credenciais, seguro para toasts, painel e logs */
    rotulo: string;
    /** texto de regras aceito pelo Chromium (também sem credenciais) */
    regras: string;
    /**
     * Identidade completa, incluindo login. Dois túneis no mesmo host:porta com
     * usuários diferentes (país, sessão, etc.) são proxies distintas.
     */
    identidade: string;
}

/**
 * Converte texto solto em proxy validada. Devolve `null` para qualquer coisa que
 * não case com o formato, o que faz deste o único ponto de entrada confiável:
 * nenhuma outra parte do plugin precisa validar endereço de proxy.
 */
export function analisarProxy(entrada: unknown): ProxyAnalisada | null {
    if (typeof entrada !== "string") return null;

    const casou = REGEX_PROXY.exec(entrada.trim());
    if (!casou) return null;

    const [, esquema, usuario = "", senha = "", host, portaBruta] = casou;
    const porta = Number(portaBruta);
    if (!Number.isInteger(porta) || porta < 1 || porta > 65535) return null;

    const rotulo = `${esquema}://${host}:${porta}`;
    return {
        esquema: esquema as EsquemaProxy,
        host,
        porta,
        usuario,
        senha,
        rotulo,
        regras: rotulo,
        identidade: usuario ? `${esquema}://${usuario}:${senha}@${host}:${porta}` : rotulo
    };
}

/**
 * Interpreta uma proxy colada em qualquer um dos formatos que os provedores
 * usam, e devolve a proxy analisada para o formulário se repartir sozinho.
 *
 * `analisarProxy` aceita só a forma canônica (`esquema://usuario:senha@host:porta`),
 * mas ninguém recebe a proxy nessa forma: o painel de um provedor entrega
 * `host:porta:usuario:senha`, e às vezes com o esquema grudado na frente. Antes
 * o campo rejeitava esses dois casos e o usuário tinha que quebrar a linha em
 * quatro pedaços na mão - e a versão com esquema (`socks5://host:porta:u:s`) nem
 * era reconhecida, então caía como texto solto sem preencher nada.
 *
 * Formatos aceitos, com ou sem `esquema://` na frente:
 *   host:porta
 *   host:porta:usuario:senha
 *   usuario:senha@host:porta
 *
 * A porta é sempre o segundo campo, então não há ambiguidade entre um host com
 * pontos e um login com hífens. Toda a validação final continua em
 * `analisarProxy`: aqui só se reordena o texto para a forma canônica.
 */
export function analisarColagem(
    entrada: unknown,
    esquemaPadrao: EsquemaProxy = "socks5"
): ProxyAnalisada | null {
    if (typeof entrada !== "string") return null;

    const bruto = entrada.trim();
    if (!bruto) return null;

    // 1. esquema explícito, se houver; senão o que já está escolhido no formulário
    let esquema: string = esquemaPadrao;
    let resto = bruto;
    const comEsquema = REGEX_ESQUEMA.exec(bruto);
    if (comEsquema) {
        esquema = comEsquema[1].toLowerCase();
        resto = comEsquema[2];
    }

    // 2. credenciais antes do @, quando vierem nessa forma
    let usuario = "";
    let senha = "";
    const arroba = resto.lastIndexOf("@");
    if (arroba !== -1) {
        const credencial = resto.slice(0, arroba);
        resto = resto.slice(arroba + 1);
        const corte = credencial.indexOf(":");
        if (corte === -1) return null;
        usuario = credencial.slice(0, corte);
        senha = credencial.slice(corte + 1);
    }

    // 3. o que sobrou é host:porta ou host:porta:usuario:senha
    const partes = resto.split(":");
    if (partes.length === 4) {
        // credencial nos dois lugares é entrada contraditória, não um formato
        if (usuario) return null;
        [, , usuario, senha] = partes;
    } else if (partes.length !== 2) {
        return null;
    }

    const [host, porta] = partes;
    return analisarProxy(usuario
        ? `${esquema}://${usuario}:${senha}@${host}:${porta}`
        : `${esquema}://${host}:${porta}`);
}

/**
 * Monta o texto que `analisarProxy` aceita a partir do formulário manual.
 * Devolve `null` enquanto o endereço ou as credenciais ainda não fecham.
 */
export function comporProxy(partes: {
    esquema: EsquemaProxy;
    endereco: string;
    usuario?: string;
    senha?: string;
}): string | null {
    const endereco = partes.endereco.trim();
    const casou = REGEX_ENDERECO.exec(endereco);
    if (!casou) return null;

    const porta = Number(casou[2]);
    if (!Number.isInteger(porta) || porta < 1 || porta > 65535) return null;

    const usuario = (partes.usuario ?? "").trim();
    const senha = partes.senha ?? "";
    if (!usuario) return `${partes.esquema}://${endereco}`;

    if (!/^[^:@/\s]{1,128}$/.test(usuario) || !/^[^:@/\s]{1,128}$/.test(senha)) return null;
    return `${partes.esquema}://${usuario}:${senha}@${endereco}`;
}

/** Host:porta para a lista, sem repetir o protocolo que já vai na etiqueta. */
export function enderecoVisivel(proxy: ProxyAnalisada) {
    return `${proxy.host}:${proxy.porta}`;
}

/**
 * Identidade sem senha, segura para gravar em disco e reconhecer a última proxy
 * usada. Dois logins no mesmo host continuam distintos.
 */
export function chaveDeBoot(proxy: ProxyAnalisada) {
    return proxy.usuario
        ? `${proxy.esquema}://${proxy.usuario}@${proxy.host}:${proxy.porta}`
        : proxy.regras;
}

/**
 * Dica curta do login, para distinguir dois túneis no mesmo host.
 *
 * Não tenta ler país daqui: o texto do usuário (ex.: `country-br` em proxies
 * residenciais) não é confiável e nunca é a fonte do país mostrado na tela -
 * isso é sempre responsabilidade da geolocalização do IP de saída. Fazer os
 * dois aqui só duplicava a coluna País com o mesmo código.
 */
export function dicaDeAuth(usuario: string) {
    if (!usuario) return "";
    return usuario.length > 18 ? `${usuario.slice(0, 16)}…` : usuario;
}

/** Quebra uma entrada de texto por vírgula, ponto e vírgula ou espaço. */
export function separarLista(valor: unknown): string[] {
    return typeof valor === "string"
        ? valor.split(/[\s,;]+/).map(v => v.trim()).filter(Boolean)
        : [];
}

/**
 * Teto da lista de proxies próprias. O native e a tela usam o mesmo número, para
 * o formulário não oferecer o 11º endereço que o processo principal ignoraria.
 */
export const MAX_PROXIES_PROPRIAS = 10;

/**
 * Lê o campo salvo e devolve só endereços válidos, na ordem da adição, sem
 * repetir a mesma identidade (esquema + host:porta + login) e sem passar do teto.
 */
export function listaDeProxiesProprias(valor: unknown): string[] {
    const vistos = new Set<string>();
    const saida: string[] = [];

    for (const bruto of separarLista(valor)) {
        const analisada = analisarProxy(bruto);
        if (!analisada || vistos.has(analisada.identidade)) continue;
        vistos.add(analisada.identidade);
        saida.push(bruto.trim());
        if (saida.length >= MAX_PROXIES_PROPRIAS) break;
    }

    return saida;
}

/** Mesma quebra, mas aceitando apenas códigos ISO de duas letras. */
export function listaDePaises(valor: unknown): string[] {
    return separarLista(valor).map(c => c.toUpperCase()).filter(c => /^[A-Z]{2}$/.test(c));
}

// ------------------------------------------------------------- fonte das proxies

/**
 * De onde as proxies vêm. São dois sistemas independentes na interface:
 * - `gratuitas` -> o plugin busca, testa, ordena e troca sozinho;
 * - `manuais`   -> só as proxies da lista própria, na ordem em que foram adicionadas.
 *
 * A troca entre os dois esconde as opções que não fazem sentido no outro modo.
 * Os dois sistemas não se misturam: modo manual nunca cai na lista pública.
 */
export type FonteDeProxy = "gratuitas" | "manuais";

/** Normaliza o valor salvo nas settings. O padrão de fábrica é `gratuitas`. */
export function fonteDeProxy(valor: unknown): FonteDeProxy {
    return valor === "manuais" ? "manuais" : "gratuitas";
}

// ------------------------------------------------------------------- tempos

/**
 * Teto de tempo de tudo que depende de proxy: escolher e aplicar uma, esperar o
 * login passar por ela, consertar o gateway e manter o arrendamento de uma
 * reconexão protegida. Vale como orçamento, não por tentativa: uma sequência de
 * proxies testadas nunca soma mais do que isto.
 */
export const TIMEOUT_DO_PROXY_MS = 90_000;

/**
 * Teto de QUALQUER request que passe por uma proxy: o handshake com o gateway, a
 * sondagem em massa da lista gratuita, o botão "Testar e adicionar" e as consultas
 * de país que viajam dentro do túnel.
 *
 * É um número só de propósito. Antes cada caminho tinha o seu, então o mesmo
 * endereço passava em um lugar e era reprovado no outro só por causa do relógio.
 */
export const TIMEOUT_DA_PROXY_MS = 20_000;

/** Teto do download da lista pública, que é feito sem proxy nenhuma. */
export const TIMEOUT_DA_FONTE_MS = 30_000;

/**
 * Orçamento da coleta inteira. Com 20 s por sondagem e dezenas de candidatas
 * mortas, a fila poderia rodar por muitos minutos; aqui ela para e entrega o que
 * já achou.
 */
export const ORCAMENTO_DA_COLETA_MS = 120_000;

/**
 * Orçamento da descoberta de país de uma proxy, somando as fontes tentadas. São
 * três fontes com dois requests cada, então sem teto agregado uma proxy muda
 * custaria minutos. País é enfeite do cartão: a proxy vale sem ele.
 */
export const ORCAMENTO_DA_GEO_MS = 60_000;

// ------------------------------------------------------- coleta automática

/** Intervalo de fábrica da extração automática de listas novas, em minutos. */
export const COLETA_PADRAO_MIN = 40;
export const COLETA_MINIMA_MIN = 5;
export const COLETA_MAXIMA_MIN = 60;
/** Valor salvo que representa a coleta automática desligada. */
export const COLETA_DESLIGADA = 0;

/**
 * Normaliza o intervalo salvo nas settings. Devolve 0 quando a coleta está
 * desligada e, em qualquer outro caso, um valor preso entre 5 e 60 minutos.
 */
export function minutosDaColeta(valor: unknown): number {
    const numero = typeof valor === "string" ? Number(valor)
        : typeof valor === "number" ? valor
            : NaN;

    if (numero === COLETA_DESLIGADA) return COLETA_DESLIGADA;
    if (!Number.isFinite(numero)) return COLETA_PADRAO_MIN;

    return Math.min(COLETA_MAXIMA_MIN, Math.max(COLETA_MINIMA_MIN, Math.round(numero)));
}

// ------------------------------------------------------------ escopo da proxy

/**
 * Escopo da proxy aplicada no processo principal:
 * - `total`   -> todo o tráfego do Discord passa pela proxy (usado no boot e login);
 * - `gateway` -> apenas o WebSocket do gateway passa pela proxy (modo guardião);
 * - `direto`  -> nenhuma proxy, conexão direta.
 */
export type EscopoProxy = "total" | "gateway" | "direto";

/**
 * Como o escopo `gateway` foi efetivado pelo Chromium. O PAC é a rota precisa;
 * as outras são degradações aceitas quando o Chromium recusa o script.
 */
export type FormaDeRota = "pac" | "excecoes" | "total" | null;

/** O Brasil nunca pode ser usado: é justamente o bloqueio que queremos contornar. */
export const PAISES_SEMPRE_BLOQUEADOS = ["BR"];

/**
 * Hosts que nunca devem passar pela proxy quando o escopo é `gateway`. Usado
 * apenas como rota de emergência, quando o PAC preciso não é aceito: manter
 * mídia e CDN fora da proxy é o que preserva a velocidade da sessão.
 */
export const EXCECOES_PADRAO = [
    "<local>",
    "discord.com",
    "*.discord.com",
    "discordapp.com",
    "*.discordapp.com",
    "*.discordapp.net",
    "*.discord.media",
    "*.discord.dev",
    "*.discordstatus.com",
    "*.tenor.com",
    "*.giphy.com",
    "*.gstatic.com",
    "*.googleapis.com",
    "*.spotify.com",
    "*.scdn.co",
    "*.twitch.tv",
    "*.ttvnw.net",
    "*.youtube.com",
    "*.ggpht.com",
    "*.sentry.io",
    "*.cloudflare.com"
];

// -------------------------------------------------------------- contratos IPC

/** Uma proxy gratuita já testada contra o gateway do Discord. */
export interface ItemDaLista {
    proxy: string;
    /** código ISO de duas letras, obtido por geolocalização do IP de saída */
    pais: string;
    /** latência do handshake com gateway.discord.gg, em milissegundos */
    latenciaMs: number;
    testadaEm: number;
}

/** Retrato do processo principal, lido pelo painel a cada poucos segundos. */
export interface EstadoNativo {
    escopo: EscopoProxy;
    /** rótulo sem credenciais da proxy aplicada agora */
    proxy: string | null;
    /** identidade completa da proxy aplicada, para distinguir logins no mesmo host */
    identidade: string | null;
    /** país da proxy aplicada, quando a geolocalização do IP de saída já respondeu */
    pais: string | null;
    /**
     * País de cada proxy conhecida, chave = chaveDeBoot. Nunca sai do texto do
     * endereço: só de uma consulta de geo feita pelo túnel da própria proxy.
     */
    paises: Record<string, string>;
    /** Ping medido (ms) de cada proxy, chave = chaveDeBoot. Atualiza ao aplicar com +. */
    latencias: Record<string, number>;
    forma: FormaDeRota;
    tamanhoDaLista: number;
    listaTestadaEm: number;
    /** proxies descartadas nesta sessão por não funcionarem */
    descartadas: number;
    /** de onde as proxies estão saindo agora */
    fonte: FonteDeProxy;
    /** quando a próxima coleta automática roda (0 = coleta desligada) */
    proximaColetaEm: number;
    /** true enquanto uma coleta ou revalidação está em andamento */
    coletando: boolean;
}

export type NivelDoRegistro = "info" | "ok" | "aviso" | "erro" | "rede";
export type CanalDoRegistro = "fonte" | "teste" | "proxy" | "geo" | "boot" | "sessao";

export const NIVEIS_DO_REGISTRO: readonly NivelDoRegistro[] = ["info", "ok", "aviso", "erro", "rede"];
export const CANAIS_DO_REGISTRO: readonly CanalDoRegistro[] = ["fonte", "teste", "proxy", "geo", "boot", "sessao"];

export const ROTULO_DO_CANAL: Record<CanalDoRegistro, string> = {
    fonte: "FONTE",
    teste: "TESTE",
    proxy: "PROXY",
    geo: "GEO",
    boot: "BOOT",
    sessao: "SESSÃO"
};

/** Uma linha do diário do processo principal, para a aba ao vivo nas configurações. */
export interface LinhaDoRegistro {
    id: number;
    em: number;
    nivel: NivelDoRegistro;
    canal: CanalDoRegistro;
    texto: string;
    detalhe?: string;
}

/**
 * Resposta padrão das funções nativas: ou deu certo e vem o payload, ou vem um
 * erro em português pronto para ser mostrado sem tradução no meio do caminho.
 */
export type ResultadoNativo<T = {}> =
    | ({ ok: true } & T)
    | { ok: false; erro: string };
