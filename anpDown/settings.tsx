/*
 * ANPDown - plugin para Equicord/Vencord
 * Tela de configurações.
 *
 * A ordem das chaves aqui é a ordem na tela, então ela é escrita como um roteiro
 * em três cartões: tipo de proxy, comportamento e gerenciamento.
 *
 * Quase tudo aqui é `OptionType.COMPONENT` com as chaves de valor escondidas
 * atrás. O motivo: o Vencord desenha BOOLEAN e SELECT como faixas de largura
 * total, uma por opção, fora de qualquer moldura - meia tela ficava em uma
 * linguagem visual e a outra metade na nossa. Desenhando os controles aqui, cada
 * grupo cabe em um cartão e a dependência entre as opções fica visível.
 *
 * O que se perde nessa troca é o aviso automático de reinício que o Vencord
 * pendura em campo com `restartNeeded`. Ele é reposto de duas formas: o `Selo`
 * "reinicia" junto do grupo afetado e o aviso do `Cabecalho` no topo da tela.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import { Cabecalho } from "./components/Cabecalho";
import { Comportamento } from "./components/Comportamento";
import { Conexao } from "./components/Conexao";
import { Diario } from "./components/Diario";
import { Escolha, ParDeEscolhas } from "./components/Escolhas";
import { Painel } from "./components/Painel";
import { ProxyManual } from "./components/ProxyManual";
import { SeletorDePaises } from "./components/SeletorDePaises";
import { nativo } from "./ipc";
import { CODIGOS_DE_PING_BAIXO } from "./paises";
import {
    analisarProxy,
    COLETA_DESLIGADA,
    COLETA_MAXIMA_MIN,
    COLETA_MINIMA_MIN,
    COLETA_PADRAO_MIN,
    FonteDeProxy,
    fonteDeProxy,
    listaDeProxiesProprias,
    MAX_PROXIES_PROPRIAS,
    minutosDaColeta
} from "./shared";

/** O que continua passando pela proxy depois que a sessão abre. */
export type Modo = "guardiao" | "boot" | "total";

export const settings = definePluginSettings({
    cabecalho: {
        type: OptionType.COMPONENT,
        description: "Aviso de reinício",
        component: () => <BlocoDeCabecalho />
    },

    // -------------------------------------------------------- tipo de proxy

    /**
     * Cartão único: a escolha entre os dois sistemas e, abaixo da régua, os
     * ajustes daquele sistema. Antes eram três entradas irmãs nesta lista, e a
     * ordem era a única pista de que uma dependia da outra.
     */
    conexao: {
        type: OptionType.COMPONENT,
        description: "Tipo de proxy",
        component: () => <BlocoDeConexao />
    },

    /**
     * Escondida: quem desenha a escolha é o cartão acima. Continua um SELECT
     * para o Vencord seguir aplicando o padrão e validando o valor no disco.
     */
    fonte: {
        type: OptionType.SELECT,
        description: "Qual dos dois sistemas de proxy está valendo.",
        options: [
            {
                label: "Proxies gratuitas",
                value: "gratuitas",
                default: true
            },
            {
                label: "Minhas proxies",
                value: "manuais"
            }
        ],
        restartNeeded: true,
        hidden: true
    },

    /**
     * Lista de proxies próprias, uma URL completa por item, junta por vírgula.
     * A edição acontece no cartão acima: este campo só guarda o resultado.
     */
    proxiesProprias: {
        type: OptionType.STRING,
        description: "Lista de proxies próprias, montada pelo formulário.",
        default: "",
        hidden: true
    },

    /**
     * Mantido no disco por compatibilidade com versões antigas. Os dois sistemas
     * não se misturam mais, então o valor é ignorado em opcoesAtuais.
     */
    fallbackGratuito: {
        type: OptionType.BOOLEAN,
        description: "Legado. O modo manual não cai mais na lista gratuita.",
        default: false,
        hidden: true
    },

    /*
     * Protocolos e coleta são desenhados dentro do cartão de tipo de proxy, pelo
     * `BlocoDeEscolhas`. As duas chaves abaixo só guardam os valores.
     */
    protocolos: {
        type: OptionType.STRING,
        description: "O que procurar na lista gratuita.",
        default: "socks5",
        hidden: true
    },

    intervaloDaColeta: {
        type: OptionType.STRING,
        description: "De quanto em quanto tempo uma lista nova é extraída em segundo plano.",
        default: String(COLETA_PADRAO_MIN),
        hidden: true
    },

    seletorDePaises: {
        type: OptionType.COMPONENT,
        description: "Países das proxies",
        component: () => (
            <SeletorDePaises
                valorInicial={settings.store.paisesPermitidos}
                aoMudar={codigos => { settings.store.paisesPermitidos = codigos; }}
            />
        ),
        hidden: () => fonteAtual() !== "gratuitas"
    },

    /**
     * Espelho invisível do seletor acima: é só onde os códigos são guardados.
     * Já vem com os países de ping baixo marcados, que é o preset recomendado.
     */
    paisesPermitidos: {
        type: OptionType.STRING,
        description: "Códigos dos países escolhidos no seletor.",
        default: CODIGOS_DE_PING_BAIXO.join(","),
        hidden: true
    },

    // --------------------------------------------------------- comportamento

    /**
     * Cartão único para o modo e os três interruptores de reconexão. As quatro
     * chaves abaixo continuam no disco, escondidas: quem desenha é o cartão.
     */
    comportamento: {
        type: OptionType.COMPONENT,
        description: "Comportamento",
        component: () => <BlocoDeComportamento />
    },

    modo: {
        type: OptionType.SELECT,
        description: "O que continua passando pela proxy depois do login.",
        options: [
            {
                label: "Guardião: só o gateway continua pela proxy",
                value: "guardiao",
                default: true
            },
            {
                label: "Só no boot: remove a proxy depois do login",
                value: "boot"
            },
            {
                label: "Tudo pela proxy: mantém a sessão inteira proxeada",
                value: "total"
            }
        ],
        restartNeeded: true,
        hidden: true
    },

    autoReconectar: {
        type: OptionType.BOOLEAN,
        description: "Segurar o gateway quando a conexão cai e reaplicar a proxy antes de deixar sair.",
        default: true,
        hidden: true,
        onChange: (valor: boolean) => {
            // O processo principal precisa saber na hora: é ele que segura o socket.
            void nativo?.definirProtecaoReconexao(valor === true);
        }
    },

    /*
     * As duas seguintes dependem da reconexão protegida, mas não são mais
     * escondidas quando ela desliga: o cartão as mostra recuadas e em meio tom.
     * Opção que desaparece não ensina que existe uma dependência.
     */
    reentrarNaVoz: {
        type: OptionType.BOOLEAN,
        description: "Sair e voltar ao canal depois de um conserto, para o Discord reavaliar sua região.",
        default: true,
        hidden: true
    },

    rotacionarAoFalhar: {
        type: OptionType.BOOLEAN,
        description: "Se a proxy morrer e o gateway não voltar em cerca de 20 segundos, pular para a próxima da lista.",
        default: true,
        hidden: true
    },

    // ------------------------------------------------------------ gerenciamento

    painel: {
        type: OptionType.COMPONENT,
        description: "Status e controles",
        component: () => <BlocoDeDiagnostico />
    },

    diario: {
        type: OptionType.COMPONENT,
        description: "Diário ao vivo",
        component: () => <Diario />
    },

    /**
     * Marcado por index.ts na primeira vez que a proxy sobe de verdade. Enquanto
     * for false, o cabeçalho mostra o aviso de reiniciar o Discord.
     */
    sistemaAplicado: {
        type: OptionType.BOOLEAN,
        description: "O sistema já foi aplicado alguma vez neste computador.",
        default: false,
        hidden: true
    }
});

// ------------------------------------------------------------------- leituras

export function fonteAtual(): FonteDeProxy {
    return fonteDeProxy(settings.store.fonte);
}

/**
 * A lista gratuita só aparece na tela (e só é usada) no sistema de proxies
 * gratuitas. O modo manual é um formulário e uma lista à parte, sem coleta nem países.
 */
export function usaGratuitas() {
    return fonteAtual() === "gratuitas";
}

export function modoAtual(): Modo {
    const modo = settings.store.modo;
    return modo === "boot" || modo === "total" ? modo : "guardiao";
}

/** Pacote de opções enviado ao processo principal em cada chamada. */
export function opcoesAtuais() {
    const fonte = fonteAtual();

    return {
        fonte,
        proxiesProprias: fonte === "manuais" ? settings.store.proxiesProprias : "",
        fallbackGratuito: false,
        protocolos: settings.store.protocolos,
        paisesPermitidos: settings.store.paisesPermitidos,
        intervaloDaColeta: settings.store.intervaloDaColeta
    };
}

// ------------------------------------------------------------------- blocos

/**
 * Os blocos abaixo existem só para ligar componentes puros às settings. Assim os
 * componentes não importam este arquivo de volta e a interface fica testável e
 * livre de dependência circular.
 */
function BlocoDeCabecalho() {
    const { sistemaAplicado } = settings.use(["sistemaAplicado"]);

    return <Cabecalho aplicado={sistemaAplicado === true} />;
}

/**
 * Cartão do tipo de proxy. O conteúdo depois da régua é montado aqui e entregue
 * pronto ao `Conexao`: assim ele não precisa conhecer nem as settings nem qual
 * formulário pertence a qual sistema.
 */
function BlocoDeConexao() {
    const { fonte } = settings.use(["fonte"]);
    const manuais = fonteDeProxy(fonte) === "manuais";

    return (
        <Conexao
            fonte={manuais ? "manuais" : "gratuitas"}
            aoMudarFonte={proxima => { settings.store.fonte = proxima; }}
        >
            {manuais ? <BlocoDeProxyManual /> : <BlocoDeEscolhas />}
        </Conexao>
    );
}

const OPCOES_DE_PROTOCOLO = [
    { label: "SOCKS5", value: "socks5" },
    { label: "SOCKS5 e HTTP", value: "socks5 http" },
    { label: "HTTP", value: "http" },
    { label: "SOCKS4", value: "socks4" },
    { label: "Todos", value: "socks5 http socks4" }
];

const OPCOES_DE_COLETA = [
    { label: `A cada ${COLETA_MINIMA_MIN} minutos`, value: String(COLETA_MINIMA_MIN) },
    { label: "A cada 10 minutos", value: "10" },
    { label: "A cada 15 minutos", value: "15" },
    { label: "A cada 20 minutos", value: "20" },
    { label: "A cada 30 minutos", value: "30" },
    { label: `A cada ${COLETA_PADRAO_MIN} minutos (padrão)`, value: String(COLETA_PADRAO_MIN) },
    { label: "A cada 45 minutos", value: "45" },
    { label: `A cada ${COLETA_MAXIMA_MIN} minutos`, value: String(COLETA_MAXIMA_MIN) },
    { label: "Desligada: só quando eu pedir", value: String(COLETA_DESLIGADA) }
];

function BlocoDeEscolhas() {
    const { protocolos, intervaloDaColeta } = settings.use(["protocolos", "intervaloDaColeta"]);

    return (
        <ParDeEscolhas>
            <Escolha
                rotulo="Protocolos"
                ajuda="O que procurar nas listas públicas. SOCKS5 é o mais confiável com o gateway."
                valor={protocolos}
                opcoes={OPCOES_DE_PROTOCOLO}
                aoMudar={valor => { settings.store.protocolos = valor; }}
            />

            <Escolha
                rotulo="Coleta automática"
                ajuda={`Com que frequência uma lista nova é extraída em segundo plano, de ${COLETA_MINIMA_MIN} a ${COLETA_MAXIMA_MIN} minutos.`}
                valor={intervaloDaColeta}
                opcoes={OPCOES_DE_COLETA}
                aoMudar={valor => {
                    settings.store.intervaloDaColeta = valor;
                    // Reagenda no processo principal na hora, sem esperar a próxima batida.
                    void nativo?.obterEstado();
                }}
            />
        </ParDeEscolhas>
    );
}

/**
 * Cartão de comportamento. O `onChange` da chave `autoReconectar` continua sendo
 * o que avisa o processo principal: escrever na store aqui dispara aquele mesmo
 * gancho, então a proteção do socket não precisa ser reavisada neste ponto.
 */
function BlocoDeComportamento() {
    // "modo" é assinado para redesenhar, mas lido por modoAtual, que normaliza
    // valores antigos gravados no disco.
    const { autoReconectar, reentrarNaVoz, rotacionarAoFalhar } = settings.use([
        "modo",
        "autoReconectar",
        "reentrarNaVoz",
        "rotacionarAoFalhar"
    ]);

    return (
        <Comportamento
            modo={modoAtual()}
            autoReconectar={autoReconectar !== false}
            reentrarNaVoz={reentrarNaVoz !== false}
            rotacionarAoFalhar={rotacionarAoFalhar !== false}
            aoMudarModo={valor => { settings.store.modo = valor as Modo; }}
            aoMudarAutoReconectar={valor => { settings.store.autoReconectar = valor; }}
            aoMudarReentrarNaVoz={valor => { settings.store.reentrarNaVoz = valor; }}
            aoMudarRotacionar={valor => { settings.store.rotacionarAoFalhar = valor; }}
        />
    );
}

function BlocoDeProxyManual() {
    const { proxiesProprias } = settings.use(["proxiesProprias"]);
    const lista = listaDeProxiesProprias(proxiesProprias);

    return (
        <ProxyManual
            lista={lista}
            aoAdicionar={nova => {
                const atuais = listaDeProxiesProprias(settings.store.proxiesProprias);
                const analisada = analisarProxy(nova);
                if (!analisada) return "duplicada";
                if (atuais.some(item => analisarProxy(item)?.identidade === analisada.identidade))
                    return "duplicada";
                if (atuais.length >= MAX_PROXIES_PROPRIAS) return "cheia";
                settings.store.proxiesProprias = [...atuais, nova].join(",");
                return "ok";
            }}
        />
    );
}

/**
 * O painel precisa de props que mudam com a fonte escolhida, então ele assina a
 * chave que importa para não redesenhar por qualquer alteração.
 */
function BlocoDeDiagnostico() {
    const { intervaloDaColeta, proxiesProprias } = settings.use(["fonte", "intervaloDaColeta", "proxiesProprias"]);
    const manuais = fonteAtual() === "manuais";

    return (
        <Painel
            obterOpcoes={opcoesAtuais}
            usaGratuitas={!manuais}
            minutosDaColeta={minutosDaColeta(intervaloDaColeta)}
            proxiesProprias={manuais ? listaDeProxiesProprias(proxiesProprias) : []}
            aoRemoverPropria={manuais
                ? alvo => {
                    const identidade = analisarProxy(alvo)?.identidade;
                    settings.store.proxiesProprias = listaDeProxiesProprias(settings.store.proxiesProprias)
                        .filter(item => identidade
                            ? analisarProxy(item)?.identidade !== identidade
                            : item !== alvo)
                        .join(",");
                }
                : undefined}
        />
    );
}
