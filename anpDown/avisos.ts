/*
 * ANPDown - plugin para Equicord/Vencord
 * Todos os toasts do plugin saem daqui, com o prefixo ANPDown, para o fluxo
 * automático (index.ts) e os cliques da tela falarem da mesma forma.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { showToast, Toasts } from "@webpack/common";

/**
 * Importância de um aviso (mantida nos call sites; todos os níveis aparecem):
 * - `detalhe`    -> mudança de estado rotineira;
 * - `importante` -> conserto de gateway, troca de proxy, entrada em modo direto;
 * - `erro`       -> algo falhou e o bypass pode estar sem efeito.
 */
export type Nivel = "detalhe" | "importante" | "erro";

/** Prefixo comum: todo toast do plugin é identificável de relance. */
const MARCA = "ANPDown";

export function avisar(texto: string, nivel: Nivel = "detalhe") {
    showToast(
        `${MARCA} · ${texto}`,
        nivel === "erro" ? Toasts.Type.FAILURE : Toasts.Type.SUCCESS
    );
}

/**
 * Feedback de um clique na tela de configurações. É a resposta da ação, não um
 * aviso automático da sessão.
 */
export function avisarAcao(texto: string, ok = true) {
    showToast(
        `${MARCA} · ${texto}`,
        ok ? Toasts.Type.SUCCESS : Toasts.Type.FAILURE
    );
}

export function falhar(texto: string) {
    avisar(texto, "erro");
}
