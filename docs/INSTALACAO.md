# Instalação

[ANPDown Discord Proxifier](https://github.com/ANPDown/ANPDown-Discord-Proxifier)

No Windows, o `start.bat` resolve tudo. Nos outros sistemas, o caminho é manual — e é o mesmo que o instalador faz por dentro.

## Windows

1. Extraia o repositório numa pasta.
2. Dê duplo clique em `start.bat`, na raiz, ao lado de `anpDown/`.
3. Escolha **Vencord** ou **Equicord**, depois em qual Discord aplicar o patch.
4. Feche o Discord **pela bandeja**, abra, ative **ANPDown** em Configurações → Plugins e **feche de novo**. Sem esse segundo reinício a proxy não liga no boot.

O instalador baixa Node 22, pnpm e Git para `_tools/` se faltar — sem administrador, sem mexer no PATH. O que você já tiver instalado é reaproveitado.

Rodar de novo atualiza: reaproveita o que já baixou e só refaz o que mudou. Troque a pasta do projeto pela versão nova e execute outra vez.

```bat
start.bat /diagnostico    :: o que ele encontrou, sem baixar nem injetar
start.bat /noinject       :: compila, não toca no Discord
start.bat equicord        :: ou vencord — escolhe a base sem perguntar
```

O log fica em `_tools/instalacao.log`.

## Linux, macOS e instalação manual

Depois de instalar Git, Node ou pnpm, abra um **terminal novo**.

### Dependências

- **Git** — Windows: `winget install Git.Git` · Linux: `sudo apt install git` · macOS: `brew install git`
- **Node.js 22+** — [nodejs.org](https://nodejs.org) (LTS). Abaixo de 22 o build quebra.
- **pnpm** — `corepack enable` e `corepack prepare pnpm@latest --activate`
- **Discord** — app de computador ([download](https://discord.com/download)), Vesktop ou Equibop. Não funciona no navegador nem no celular.

Confira: `git --version`, `node --version` (`v22` ou maior), `pnpm --version`.

Para anonimato de verdade, abra o [Tor Browser](https://www.torproject.org/download/) antes do Discord e use `socks5://127.0.0.1:9150` no plugin — ou `socks5://127.0.0.1:9050` com o daemon.

### Build

Equicord e Vencord seguem o mesmo processo. Trocando a base, troque o clone e o nome da pasta.

```bash
git clone https://github.com/Equicord/Equicord
cd Equicord
pnpm install
```

Copie a pasta `anpDown/` deste repositório para:

```
Equicord/src/userplugins/anpDown
```

`userplugins` não existe por padrão. Crie-a **ao lado** de `src/plugins`, nunca dentro. O caminho final precisa ser `src/userplugins/anpDown/index.ts`.

```bash
pnpm build
```

Feche o Discord pela bandeja e injete:

```bash
pnpm inject
```

Com várias instalações, o injetor espera as setas e Enter. Dá para pular o menu:

```bash
node scripts/runInstaller.mjs -- --install -branch stable
```

`stable`, `ptb` ou `canary`. Ele **não avisa** quando falha: numa pasta com patch, em `%LOCALAPPDATA%\Discord\app-<versão>\resources\`, o `app.asar` original vira `_app.asar`. Sem esse arquivo, o Discord não está modificado.

Desfazer: `pnpm uninject` na mesma pasta.

### Ativar

1. Abra o Discord e ative **ANPDown** em Configurações → Plugins.
2. Feche pela bandeja e abra de novo.
3. Entre num canal de voz. Go Live e câmera devem estar liberados.

O padrão já serve: proxies gratuitas, países de ping baixo, coleta a cada 40 minutos.

### Atualizar

```bash
cd Equicord
git pull
# troque src/userplugins/anpDown pela pasta nova
pnpm build
```

Se o Discord já estava injetado, não precisa de `pnpm inject` de novo. Reinicie o app.

## Problemas

| Sintoma | O que fazer |
| --- | --- |
| O `start.bat` não baixa nada | Instale o Node 22 em [nodejs.org](https://nodejs.org) e rode de novo |
| Ferramenta corrompida | Apague `_tools/` e rode o `start.bat` outra vez |
| `pnpm build` não acha o plugin | A pasta precisa estar em `src/userplugins/anpDown`, não em `src/plugins` |
| Build reclama do Node | Precisa da versão 22 ou maior, num terminal novo |
| `pnpm inject` não faz nada | Discord ainda aberto na bandeja |
| Injetor para numa lista | Escolha com as setas e Enter, ou use `--install -branch stable` |
| Patch aponta para outra pasta | `pnpm uninject` na base antiga e rode o `start.bat` de novo |
| `rename app.asar` / arquivo não encontrado | Discord atualizou pela metade. Abra, espere a janela, feche pela bandeja e injete de novo. Se não abrir, apague só a pasta `app-*` incompleta |
| Plugin não aparece | `pnpm build` e `pnpm inject` (ou o `start.bat`) outra vez |
| Plugin aparece e nada muda | Faltou fechar pela bandeja depois de ativar |
| Países e coleta sumiram | Você está em **Minhas proxies**. Volte para **Proxies gratuitas** |

O plugin em si está descrito no [README](../README.md).
