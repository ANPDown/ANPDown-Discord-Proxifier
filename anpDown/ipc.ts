/*
 * ANPDown - plugin para Equicord/Vencord
 * Ponte com o processo principal.
 *
 * Fica num arquivo separado para que a interface e o plugin usem a mesma
 * referência sem precisar importar um ao outro, o que também evita dependências
 * circulares entre settings.tsx e index.ts.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { PluginNative } from "@utils/types";

/** Assinaturas de native.ts vistas do lado do renderer, já como promessas. */
export type Nativo = PluginNative<typeof import("./native")>;

/**
 * `undefined` quando o plugin roda fora do app de computador, no Discord do
 * navegador: ali não existe processo principal para aplicar proxy. Todo uso
 * precisa checar antes.
 */
export const nativo = VencordNative?.pluginHelpers?.ANPDown as Nativo | undefined;
