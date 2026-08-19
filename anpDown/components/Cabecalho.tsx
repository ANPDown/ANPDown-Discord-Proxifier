/*
 * ANPDown - plugin para Equicord/Vencord
 * Topo da tela de configurações.
 *
 * Mostra uma coisa só, e a mais importante: o reinício do Discord, que é o único
 * passo manual do plugin. O aviso desaparece assim que o sistema sobe pela
 * primeira vez, para não virar ruído permanente em cima das opções.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Aviso } from "./base";
import { cores } from "./cores";

interface Props {
    /** true depois que a proxy foi aplicada pelo menos uma vez neste computador */
    aplicado: boolean;
}

export function Cabecalho({ aplicado }: Props) {
    if (!aplicado) {
        return (
            <Aviso tom="atencao">
                <strong>Reinicie o Discord para ativar.</strong> Feche por completo, inclusive o ícone na
                bandeja perto do relógio, e abra de novo. A proxy é aplicada antes da janela existir, então
                só um boot inteiro liga o sistema.
            </Aviso>
        );
    }

    return (
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: cores.apagado }}>
            Sistema ativo. O Discord sobe atrás de uma proxy fora do Brasil, o Go Live nasce liberado e as
            reconexões são consertadas sem você dar Ctrl+R.
        </p>
    );
}
