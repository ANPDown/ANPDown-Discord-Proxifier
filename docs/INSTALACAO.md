# Instalação do ANPDown, passo a passo

Projeto: <https://github.com/ANPDown/ANPDown-Discord-Proxifier>

Este guia tem dois caminhos. O primeiro é automático e resolve tudo no Windows. O segundo é
manual, funciona em qualquer sistema e explica o que o automático faz por dentro.

---

## Caminho fácil: `start.bat`

Se você está no Windows, é só isso:

1. Baixe ou extraia este repositório inteiro numa pasta.
2. Dê **duplo clique em `start.bat`**, que fica na raiz do projeto, ao lado da pasta `anpDown`.
3. Uma janela preta vai abrir e fazer tudo:
   - Confere se você tem **Node.js 22 ou superior**, **pnpm** e **Git**. O que faltar é baixado em
     versão portátil para a pasta `_tools/` do próprio projeto.
   - Pergunta se você quer usar **Vencord** ou **Equicord** como base do Discord modificado, e
     guarda a resposta para a próxima vez.
   - Traz a base escolhida para dentro de `_build/`, sem bagunçar nada fora dessa pasta.
   - Copia a pasta `anpDown/` para `src/userplugins/anpDown` dentro da base.
   - Roda `pnpm install` e `pnpm build`.
   - Pergunta em qual Discord aplicar o patch, fecha só o escolhido, aplica com `pnpm inject` e
     confere no disco se ele realmente foi aplicado.
4. Quando terminar, **feche o Discord por completo**, inclusive pelo ícone da bandeja do sistema
   perto do relógio, e abra de novo.
5. Vá em **Configurações, Vencord ou Equicord, Plugins**, ative o **ANPDown** e clique na
   engrenagem dele para revisar as opções.

Se algum passo falhar, a janela mostra `[ERRO]` explicando o motivo antes de fechar. Leia a
mensagem, corrija o que ela pedir e rode o `start.bat` de novo. Ele pode ser executado quantas
vezes quiser: reaproveita o que já baixou e só refaz o que mudou.

Rodar de novo também é como você **atualiza** o plugin depois de baixar uma versão nova deste
repositório: apague a pasta antiga, coloque a nova no lugar e rode o `start.bat` outra vez.

### Nada é instalado no sistema, e nunca precisa de administrador

O instalador não usa `winget`, não mexe no seu PATH e não abre janela de permissão do Windows.
Quando falta uma ferramenta, ele baixa a versão portátil oficial e a guarda dentro de `_tools/`:

- **Node.js**: o pacote `.zip` da versão LTS atual, direto de `nodejs.org`.
- **Git**: o **MinGit**, que é o Git oficial para Windows distribuído em `.zip`.
- **pnpm**: instalado pelo `npm` do Node que ele acabou de resolver, o que grava apenas em pastas
  do seu usuário.

Duas consequências práticas. A primeira é que dá para instalar numa conta sem privilégios, ou num
computador de trabalho onde você não consegue aprovar instaladores. A segunda é que não existe o
problema clássico de instalar uma ferramenta e a janela do terminal continuar sem enxergar ela: o
instalador chama cada programa pelo caminho completo.

Se você preferir instalar Node e Git de verdade no sistema, pode: o `start.bat` detecta e
reaproveita instalações existentes, inclusive as que ficaram fora do PATH.

### Se algo der errado, comece pelo diagnóstico

```bat
start.bat /diagnostico
```

Ele mostra qual Node, pnpm e Git encontrou, com o caminho de cada um, a arquitetura do
computador e as pastas que vai usar. Não baixa a base, não compila e não toca no Discord.

Outras opções aceitas na linha de comando:

| Comando | O que faz |
| --- | --- |
| `start.bat vencord` | Usa Vencord sem perguntar. Também aceita `equicord`. |
| `start.bat /noinject` | Instala e compila, mas não aplica o patch no Discord. |

Toda execução também deixa um histórico em `_tools/instalacao.log`, útil para entender uma falha
de download depois que a janela já fechou.

---

## Caminho manual, para Windows, Linux ou macOS

Use este caminho se preferir controlar cada passo, se estiver em Linux ou macOS, ou se quiser
entender o que o `start.bat` faz.

> Depois de instalar cada programa, **feche e abra o terminal de novo**. O sistema só reconhece
> programas novos em terminais abertos depois da instalação.

### Parte 1: dependências

**1. Git**, para baixar código do GitHub.

- Windows: `winget install Git.Git` ou [git-scm.com/download/win](https://git-scm.com/download/win).
- Linux: `sudo apt install git` no Debian e Ubuntu, ou o equivalente da sua distro.
- macOS: `brew install git`.

Confira num terminal novo: `git --version`.

**2. Node.js 22 ou superior**, que compila o plugin. Versão menor quebra o build.

- Windows e macOS: baixe o botão verde **LTS** em [nodejs.org](https://nodejs.org), ou use
  `winget install OpenJS.NodeJS.LTS`.
- Linux: use o [NodeSource](https://github.com/nodesource/distributions), porque o Node dos
  repositórios das distros costuma ser velho demais.

Confira: `node --version` precisa mostrar `v22.x.x` ou maior.

**3. pnpm**, o instalador de dependências do projeto.

```bash
corepack enable
corepack prepare pnpm@latest --activate
```

Se der erro de permissão no Windows, abra o terminal **como administrador** e rode de novo. Se o
Corepack não existir na sua instalação: `npm install -g pnpm`.

Confira: `pnpm --version`.

**4. Discord para computador.** O plugin usa recursos do Electron que o navegador não tem:

- **Discord normal**, em [discord.com/download](https://discord.com/download), nas versões
  Stable, PTB ou Canary; ou
- **Vesktop** ou **Equibop**, apps alternativos que já vêm com o mod embutido.

Não funciona no Discord do navegador nem no celular.

**Opcional, recomendado para anonimato de verdade:** instale o
[Tor Browser](https://www.torproject.org/download/) e abra ele **antes** do Discord. O endereço
para colar nas configurações do plugin é `socks5://127.0.0.1:9150` com o Tor Browser aberto, ou
`socks5://127.0.0.1:9050` com o daemon Tor instalado como serviço.

### Parte 2: compilando com o plugin

Escolha **Equicord** ou **Vencord**. Os dois funcionam e o processo é idêntico. Os exemplos usam
Equicord; para Vencord, troque o endereço do clone por `https://github.com/Vendicated/Vencord` e
o nome da pasta para `Vencord`.

**Passo 1, baixe o código:**

```bash
git clone https://github.com/Equicord/Equicord
cd Equicord
```

**Passo 2, instale as bibliotecas do build:**

```bash
pnpm install
```

**Passo 3, coloque o ANPDown na pasta certa.** Copie a pasta **`anpDown`** deste repositório, a
que contém `index.ts` e `native.ts`, para dentro de:

```
Equicord/src/userplugins/anpDown
```

Os detalhes que mais quebram este passo:

- A pasta `userplugins` **não existe por padrão**. Crie ela dentro de `src/`.
- Ela fica em `src/userplugins`, **ao lado** de `src/plugins`, nunca dentro de `src/plugins`.
  Colocar dentro gera o erro `Could not resolve "./plugins/userplugins"` no build.
- No final o caminho deve ser exatamente `src/userplugins/anpDown/index.ts`,
  `src/userplugins/anpDown/native.ts` e os outros arquivos ao lado.

**Passo 4, compile:**

```bash
pnpm build
```

Isso gera a pasta `dist/` com o Equicord já incluindo o plugin.

**Passo 5, injete no Discord.** Feche o Discord **por completo** antes: clique com o botão direito
no ícone da bandeja, perto do relógio, e escolha sair. Depois:

```bash
pnpm inject
```

Esse comando baixa o instalador oficial da base que você escolheu, procura as instalações do Discord
na sua máquina e aplica o patch.

Vale saber de três detalhes dele. O primeiro é que, com mais de uma instalação disponível, ele abre
um menu de setas e fica esperando você escolher e apertar Enter. Para não depender disso, dá para
dizer o destino na linha de comando:

```bash
node scripts/runInstaller.mjs -- --install -branch canary
```

Troque `canary` por `stable` ou `ptb`, conforme o Discord que você usa. O `-branch auto` deixa a
escolha com o injetor.

O segundo detalhe é que ele **não devolve erro** quando falha, então confira o resultado antes de
comemorar. Numa instalação com patch, dentro de `%LOCALAPPDATA%\Discord\app-<versão>\resources\`, o
`app.asar` original aparece renomeado como `_app.asar` e no lugar dele fica um `app.asar` de poucos
bytes cuja única função é carregar a pasta `dist` do build. Um Discord sem modificação não tem esse
`_app.asar`.

O terceiro é que ele precisa do Discord fechado para trocar os arquivos. O `start.bat` resolve os
três por você: pergunta qual Discord deve receber o patch, fecha só esse, injeta dizendo o destino
e no fim confere no disco se o patch existe e se ele aponta para este build.

Para desfazer depois, rode `pnpm uninject` na mesma pasta.

**Passo 6, ative e use:**

1. Abra o Discord.
2. Vá em **Configurações, Equicord ou Vencord, Plugins** e ative **ANPDown**.
3. Abra as opções do plugin. Por padrão ele já vem no sistema de proxies gratuitas, com os países
   de ping baixo marcados e a coleta automática a cada 10 minutos, então não é obrigatório mudar
   nada.
4. **Feche o Discord por completo e abra de novo.** Esta é a única etapa manual do plugin: a
   proxy é aplicada antes de a janela existir, então só um boot inteiro liga o sistema.
5. Você verá o toast `ANPDown · ativo. O boot está passando por ...` e, depois do login,
   `ANPDown · guardando o gateway por ...`.
6. Entre num canal de voz: **Go Live e câmera liberados**.

Os toasts do plugin começam com `ANPDown ·` e aparecem para cada mudança de estado.

### Atualizando o plugin manualmente

```bash
cd Equicord
git pull
# substitua a pasta src/userplugins/anpDown pela nova versão
pnpm build
```

Se o Discord já estava injetado, não precisa rodar `pnpm inject` de novo. Basta reiniciar o app.

---

## Problemas comuns

| Sintoma | Causa provável | O que fazer |
| --- | --- | --- |
| O `start.bat` não consegue baixar nada | Rede corporativa, proxy ou firewall barrando | Instale Node 22 ou superior de [nodejs.org](https://nodejs.org) e rode o `start.bat` de novo, que ele reaproveita a instalação |
| Alguma ferramenta parece corrompida | Download interrompido numa execução anterior | Apague a pasta `_tools/` e rode o `start.bat` de novo para baixar do zero |
| `pnpm build` falha logo depois de colocar o plugin | Pasta `anpDown` em `src/plugins` em vez de `src/userplugins` | Mova a pasta para `src/userplugins/anpDown` |
| `pnpm build` falha reclamando da versão do Node | Node abaixo de 22 | Instale o Node LTS e abra um terminal novo |
| `pnpm inject` fecha sem fazer nada | Discord ainda aberto | Feche todo o Discord pela bandeja do sistema e rode de novo |
| `pnpm inject` para numa lista de instalações | O injetor está esperando você escolher com as setas e apertar Enter | Confirme a instalação, ou rode `node scripts/runInstaller.mjs -- --install -branch canary` para dizer o destino direto |
| O `start.bat` avisa que o patch aponta para outra instalação | Sobra de um Vencord ou Equicord instalado antes | Feche o Discord por completo e rode o `start.bat` de novo; se continuar, rode `pnpm uninject` na pasta da base antiga |
| `rename ... app.asar ... _app.asar: The system cannot find the file specified` | Discord no meio de uma atualização: a pasta `app-*` mais nova existe, mas `resources` ainda não tem `app.asar` | Abra o Discord, espere a janela normal, feche pela bandeja e rode o `start.bat` de novo. Se o app não abrir, apague só essa pasta `app-*` incompleta (não as mais antigas) e abra o Discord outra vez |
| Plugin não aparece na lista de plugins | Build antigo ainda injetado | Rode `pnpm build` e `pnpm inject` de novo, ou o `start.bat` outra vez |
| Plugin aparece mas nada acontece | Faltou o reinício completo do Discord | Feche pela bandeja do sistema e abra de novo |
| As opções de países e coleta desapareceram | Você está no sistema de Minhas proxies | Volte para **Proxies gratuitas** em Sistema de proxy |

Uma referência completa de cada opção está no [README](../README.md).
