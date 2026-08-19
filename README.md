# ANPDown Discord Proxifier

Plugin para **Equicord** e **Vencord** que devolve o **Go Live** e a **câmera** para contas
brasileiras e, de quebra, tira o seu IP real do momento mais sensível da sessão: a autenticação.

Criado por **[ANPDown](https://github.com/ANPDown)** ·
repositório oficial: **<https://github.com/ANPDown/ANPDown-Discord-Proxifier>**

Na lista de plugins do Discord ele aparece com o nome curto **ANPDown**, e é assim que o restante
deste documento se refere a ele.

O ANPDown sobe o Discord inteiro atrás de uma proxy fora do Brasil em toda abertura e todo
reload do app. Como o gate de região do Discord olha o IP do WebSocket do gateway, a sessão
nasce liberada. Depois do login o plugin estreita a rota: **só o gateway continua pela proxy**,
e todo o resto (mídia, CDN, uploads) volta a sair direto, na sua velocidade normal.

É o bypass manual "ligar VPN, abrir o Discord, entrar na call, desligar a VPN", só que
automático, com troca de proxy sozinho, reconexão protegida e sem você tocar em nada.

---

## Índice

1. [Por que este plugin existe](#por-que-este-plugin-existe)
2. [Como funciona](#como-funciona)
3. [O que ele faz](#o-que-ele-faz)
4. [Os dois sistemas de proxy](#os-dois-sistemas-de-proxy)
5. [Coleta automática de listas](#coleta-automática-de-listas)
6. [Tempo limite de 90 segundos](#tempo-limite-de-90-segundos)
7. [Seleção de países](#seleção-de-países)
8. [Instalação](#instalação)
9. [Todas as configurações](#todas-as-configurações)
10. [Painel de gerenciamento](#painel-de-gerenciamento)
11. [Avisos importantes](#avisos-importantes)
12. [Problemas comuns](#problemas-comuns)
13. [Estrutura do projeto](#estrutura-do-projeto)

---

## Por que este plugin existe

Em agosto de 2026 a [ANPD determinou que o Discord suspendesse as transmissões ao vivo no
Brasil](https://www.gov.br/anpd/pt-br/assuntos/noticias/em-medida-preventiva-anpd-determina-que-discord-suspenda-transmissoes-ao-vivo-no-brasil),
pouco depois do bloqueio do X no país. Para quem usa essas plataformas para trabalhar, estudar,
se organizar e denunciar, o recado foi claro: acesso e privacidade de brasileiros na internet
podem ser cortados por canetaço.

O ANPDown é uma ferramenta de privacidade e de resistência à censura. Ele garante que a
autenticação, o momento em que sua conta é vinculada ao seu endereço de IP, aconteça atrás de
uma proxy, e que os recursos cortados por decisão administrativa voltem a funcionar.

---

## Como funciona

Testes práticos mostram que o bloqueio funciona assim:

1. O Discord verifica sua região **apenas** quando você entra num canal de voz
   (`VOICE_STATE_UPDATE`), usando o IP da **conexão WebSocket do gateway**, e nunca reavalia
   durante a chamada.
2. O WebSocket do gateway é aberto no boot do app. Se ele nasce atrás de uma proxy fora do
   Brasil, o gate libera tela e câmera para contas brasileiras.
3. A mídia (UDP) não passa por verificação nenhuma: ela sai direta pelo seu IP real sem
   derrubar a liberação, então a qualidade da call não muda.

O ANPDown automatiza esse fluxo e cobre o caso que quebrava o bypass manual: **a reconexão**.
Quando o gateway cai porque o wi-fi oscilou, você trocou de rede ou o PC voltou do sono, o
Discord abre um WebSocket novo, e é aí que o seu IP brasileiro voltaria a ser lido. O plugin
intercepta esse socket no processo principal do Electron, garante a proxy e só então deixa a
conexão sair.

Em números, a arquitetura é esta:

| Camada | Arquivo | Responsabilidade |
| --- | --- | --- |
| Processo principal | `anpDown/native.ts` | Aplica a proxy no Chromium, mantém a lista de proxies, segura o WebSocket do gateway e roda a coleta automática. |
| Renderer | `anpDown/index.ts` | Acompanha o ciclo de vida da sessão, pede mudanças de escopo e conserta reconexões. |
| Interface | `anpDown/settings.tsx` e `anpDown/components/` | Tela de configurações, seletor de países e painel de gerenciamento. |

Nenhuma decisão de rede acontece no renderer, e nenhuma decisão de interface acontece no
processo principal. Os dois lados conversam pelos tipos de `anpDown/shared.ts`.

> Tudo isso depende do comportamento atual do Discord, que pode mudar a qualquer momento.
> Usar proxy ou VPN para contornar a restrição pode violar os Termos de Serviço do Discord.
> O risco de punição é baixo, mas existe: considere usar uma conta secundária.

---

## O que ele faz

| Recurso | O que acontece |
| --- | --- |
| **Boot proxeado** | A proxy é aplicada no processo principal do Electron, antes de qualquer requisição: na abertura, em todo `Ctrl+R` e depois de um logout. |
| **Modo guardião** | Depois do login, só `gateway.discord.gg` continua pela proxy, via script PAC. Toda reconexão nasce liberada e o resto do Discord fica direto. |
| **Reconexão protegida** | Ligada por padrão. O WebSocket do gateway é interceptado no processo principal: sem proxy pronta, ele não sai. Nada de `Ctrl+R` manual. |
| **Reentrada na voz** | Depois de consertar um gateway que estava sem proxy, o plugin sai e volta ao canal de voz para o Discord reavaliar sua região. |
| **Dois sistemas separados** | Proxies gratuitas automáticas ou apenas os seus endereços. Ao trocar de sistema, as opções que não valem desaparecem da tela. |
| **Coleta automática** | Uma lista nova é extraída em segundo plano a cada 10 minutos por padrão, configurável de 5 a 60 minutos ou desligável. |
| **Lista testada e persistida** | Até 12 proxies validadas por handshake real contra `gateway.discord.gg`, ordenadas por latência e reaproveitadas até no boot frio. |
| **Troca automática** | Se a proxy morrer e o gateway não voltar em cerca de 20 segundos, o plugin pula para a próxima da lista antes de desistir. |
| **Seletor de países** | Só Américas e Europa, lista agrupada por região, com atalhos e códigos ISO em vez de bandeiras. O Brasil é bloqueado sempre. |
| **Painel de gerenciamento** | Nos dois sistemas, no fim da tela. Lista com **+** para usar e, nas próprias, **×** para remover. |
| **Toasts** | Toda mudança de estado, falha e ação da tela aparece em toast com o prefixo ANPDown. |
| **Proteções antitravamento** | Orçamento de 90 s em tudo que usa proxy, vigia de login, vigia de conserto e quebra-loop de 3 minutos para boot que não fecha. |

---

## Os dois sistemas de proxy

A opção **Sistema de proxy**, no topo das configurações, escolhe entre dois caminhos que não se
misturam. Trocar de sistema esconde da tela tudo que não vale para o outro.

### Proxies gratuitas (padrão)

O plugin baixa várias listas públicas (Proxifly, IPLocate, ProxyScrape, MrMarble, AnutmaGang e VMHeaven)
em ordem aleatória. Para cada país marcado, para de abrir fontes novas assim que juntar pelo menos
10 endereços únicos; o que vier a mais no mesmo arquivo entra na fila. Depois remove duplicatas,
embaralha e testa cada candidata com um handshake real contra `gateway.discord.gg`. Guarda as que
passaram, ordenadas da mais rápida para a mais lenta. Quando uma morre, ele troca sozinho.

Opções visíveis neste modo: protocolos, coleta automática e seleção de países.

### Minhas proxies

Até 10 endereços entram no Discord, na ordem em que você adicionou. Protocolo, host:porta e
autenticação ficam em campos separados: você escolhe SOCKS5, HTTP, HTTPS ou SOCKS4 numa barra,
preenche `127.0.0.1:9050` (ou o host da sua proxy) e, se ela pedir login, liga a autenticação
para aparecer usuário e senha. O botão **Adicionar Proxy** testa o handshake com o gateway e,
se passar, coloca o endereço na lista de **Gerenciamento**, no fim da tela.

Esse painel é o mesmo das gratuitas: ponto de status, escopo, colunas (tipo, endereço, país,
ping) e **+** para aplicar. A adaptação é o **×** em cada linha e a ausência de extrair /
revalidar / coleta. O país só aparece depois de uma consulta de geolocalização feita **pelo
túnel da própria proxy**. O texto do endereço ou do login nunca define o país. O mesmo host e
porta com logins diferentes entram como proxies distintas.

Para Tor, escolha SOCKS5 e use `127.0.0.1:9050` com o daemon ou `127.0.0.1:9150` com o Tor
Browser aberto.

Opções visíveis neste modo: o cartão de adicionar e o **Gerenciamento** no fim. Protocolos da
lista pública, coleta automática e países somem, porque não fazem parte deste sistema. Também
não existe mais cair para as gratuitas: se nenhuma das suas proxies responder, o plugin não
busca outra na lista pública.

O campo de host aceita só `host:porta`. Usuário e senha ficam nos campos de autenticação. Se
você colar uma URL completa (`socks5://host:porta`), só o host e a porta entram nesse campo.

Cada sistema guarda a sua própria "última proxy que funcionou" em disco, então voltar de um modo
para o outro não faz o boot usar o endereço errado. Senhas nunca são gravadas.

---

## Coleta automática de listas

No sistema de proxies gratuitas, o processo principal mantém um relógio próprio que extrai uma
lista nova de tempos em tempos, sem você abrir as configurações e mesmo enquanto o renderer
recarrega.

- Padrão: **a cada 10 minutos**.
- Faixa configurável: **5 a 60 minutos**, ou **desligada**.
- Com a coleta desligada, a lista salva vale por 20 minutos e só é renovada quando o plugin
  precisa de uma proxy ou quando você clica em um dos botões do painel.
- Cada coleta baixa a lista pública, sonda até 72 candidatas em 12 testes paralelos e para
  quando encontra 5 proxies vivas.
- **Extrair lista nova** e **Revalidar lista**, no painel, reiniciam a contagem para a coleta
  seguinte.

O painel mostra quanto falta para a próxima coleta e avisa quando uma está em andamento.

---

## Tempo limite de 90 segundos

Tudo que depende de proxy tem o mesmo teto de **90 segundos**, e ele vale como orçamento da
operação inteira, não por tentativa. Isso evita os dois extremos: desistir cedo de uma proxy
lenta e ficar preso para sempre numa proxy morta.

| Onde | Limite |
| --- | --- |
| Escolher e aplicar uma proxy, somando todas as tentativas | 90 s |
| Um único handshake dentro desse orçamento | 15 s |
| Espera pelo login enquanto o boot passa pela proxy | 90 s |
| Espera pelo conserto do gateway | 90 s |
| Arrendamento de uma proxy levantada só para salvar uma reconexão | 90 s |
| Sondagem em massa da lista gratuita, por candidata | 5 s |
| Download da lista pública, que não passa por proxy | 20 s |

A sondagem em massa é curta de propósito: dezenas de proxies gratuitas estão mortas, e testá-las
com 90 s cada uma travaria a coleta. Quem passa na sondagem só entra na lista; na hora de ser
usada de verdade, vale o orçamento cheio.

Quando o orçamento acaba sem nenhuma proxy viva, o plugin desiste em vez de insistir, e a
tentativa seguinte, seja uma reconexão ou o botão de trocar de proxy, começa com os 90 s
inteiros de novo. Uma coleta nova também só é iniciada se ainda houver tempo no orçamento.

---

## Seleção de países

O seletor aparece no sistema de proxies gratuitas: uma linha por país, agrupada por região, com
contador e "marcar tudo" por região.

Os países são identificados pelo **código ISO de duas letras**, nunca por emoji de bandeira, o
que garante que a tela renderize igual em qualquer sistema operacional.

Atalhos prontos:

| Atalho | O que seleciona |
| --- | --- |
| **Ping baixo** | Países com a menor latência medida a partir do Brasil. É o padrão de fábrica. |
| **Américas** | América do Sul, Central e do Norte. |
| **Europa** | Proxies europeias: mais opções e geralmente mais estáveis, com ping maior. |
| **Qualquer país** | Aceita a primeira proxy viva das Américas ou da Europa. Maior chance de sucesso, ping imprevisível. |

### Por que só Américas e Europa

Proxies de Ásia, Oceania e África adicionam de 250 ms a 400 ms de latência no caminho até o
gateway a partir do Brasil, o que atrasa o login e aumenta a chance de o handshake estourar o
tempo. Só entram países dessas duas regiões: qualquer proxy de outra região é descartada antes
mesmo de ser testada, e códigos salvos por versões antigas do plugin são ignorados na leitura.

O Brasil está bloqueado em código, por motivos óbvios.

---

## Instalação

### Automática, recomendada

Dê **duplo clique em [`start.bat`](start.bat)**. A única pergunta que ele faz é qual base você
quer. O resto é automático:

1. Confere se você tem Node.js 22 ou superior, pnpm e Git. O que faltar é baixado em versão
   portátil para a pasta `_tools/` do projeto, sem instalar nada no sistema e **sem pedir
   administrador**. Instalações que você já tenha são reaproveitadas, mesmo que estejam fora do
   PATH desta janela.
2. Pergunta se você quer **Vencord** ou **Equicord** como base, e lembra a escolha na próxima vez.
3. Clona a base escolhida em `_build/`. Se o Git não estiver disponível, baixa o zip oficial.
4. Copia a pasta `anpDown/` para `src/userplugins/anpDown` dentro dela.
5. Roda `pnpm install` e `pnpm build`.
6. Pergunta em qual Discord aplicar o patch, fecha só o escolhido, injeta e confere no disco se
   o patch realmente pegou e se aponta para este build, porque o injetor não avisa quando falha.

No final, **feche o Discord por completo, inclusive o ícone na bandeja do sistema**, abra de novo
e ative o **ANPDown** em Configurações, Plugins.

Rodar o `start.bat` de novo é também como você atualiza tudo: ele reaproveita o que já baixou e
só refaz o que mudou. Duas opções úteis na linha de comando:

| Comando | O que faz |
| --- | --- |
| `start.bat /diagnostico` | Mostra Node, pnpm, Git, arquitetura e pastas que ele usaria, sem baixar, compilar ou injetar nada. É o primeiro passo quando algo dá errado. |
| `start.bat /noinject` | Compila mas não toca no Discord. |
| `start.bat equicord` | Já escolhe a base, sem perguntar. Também aceita `vencord`. |

Guia detalhado, com o que fazer se algum passo falhar: **[docs/INSTALACAO.md](docs/INSTALACAO.md)**

### Manual

```bash
git clone https://github.com/Equicord/Equicord
cd Equicord
pnpm install

# copie a pasta anpDown deste repositório para:
#   Equicord/src/userplugins/anpDown

pnpm build
pnpm inject
```

Depois vá em **Configurações, Equicord ou Vencord, Plugins**, ative o **ANPDown** e reinicie o
Discord.

> A pasta `src/userplugins` não existe por padrão. Crie-a dentro de `src/`, **ao lado** de
> `src/plugins`, nunca dentro dela.

### O primeiro reinício é obrigatório

A proxy é aplicada pelo processo principal do Electron **antes de a janela existir**, então
ativar o plugin com o Discord aberto não liga o sistema inteiro. Feche o app por completo,
inclusive pelo ícone na bandeja perto do relógio, e abra de novo.

Enquanto isso não acontecer, o topo das configurações mostra um aviso lembrando do reinício. O
aviso desaparece sozinho na primeira vez que a proxy sobe de verdade.

---

## Todas as configurações

Todas ficam em **Configurações, Plugins, ANPDown**, organizadas em três blocos.

### Origem da proxy

| Opção | Padrão | O que faz |
| --- | --- | --- |
| **Sistema de proxy** | Proxies gratuitas | Escolhe entre a busca automática e as proxies que você montar. Vale por completo no próximo boot. |
| **Minhas proxies** | vazia | Só no modo manual. Formulário no topo; a lista fica em **Gerenciamento**, no fim, com + / ×. |
| **Protocolos** | SOCKS5 | Só no sistema gratuito. O que procurar na lista pública. SOCKS5 é o mais confiável com o gateway. |
| **Coleta automática** | 10 minutos | Só no sistema gratuito. De quanto em quanto tempo uma lista nova é extraída em segundo plano. De 5 a 60 minutos, ou desligada. |
| **Países aceitos** | Ping baixo | Só no sistema gratuito. Quais países as proxies podem ter. Sem nada marcado, qualquer país das Américas ou da Europa serve. |

### Comportamento

| Opção | Padrão | O que faz |
| --- | --- | --- |
| **Depois do login** | Guardião | O que continua passando pela proxy quando a sessão já abriu. Vale por completo no próximo boot. |
| **Reconexão protegida** | ligado | Segura o gateway quando a conexão cai e reaplica a proxy antes de deixar sair. Dispensa `Ctrl+R`. |
| **Reentrar na voz** | ligado | Sai e volta ao canal depois de um conserto, para o Discord reavaliar sua região. |
| **Trocar de proxy ao falhar** | ligado | Pula para a próxima proxy quando o gateway não volta em cerca de 20 segundos. |

As duas últimas só aparecem com a reconexão protegida ligada. **Trocar de proxy ao falhar** vale
nos dois sistemas: na lista gratuita e na lista de proxies próprias.

Os três modos de **Depois do login**:

- **Guardião**, recomendado: só o gateway fica pela proxy. Melhor equilíbrio entre bypass
  permanente e velocidade, porque mídia, CDN e uploads voltam a sair direto.
- **Só no boot**: remove a proxy depois do login, como no bypass manual. A liberação vale para a
  sessão atual, e as reconexões continuam protegidas pelo processo principal.
- **Tudo pela proxy**: mantém a sessão inteira proxeada. Mais privacidade, menos velocidade.

---

## Painel de gerenciamento

Fica no fim das configurações nos **dois** sistemas e lê o processo principal a cada 5 segundos.
No modo próprio o formulário fica em cima; a lista e o status ficam aqui.

O cartão mostra o escopo aplicado e **todas** as proxies da lista. Cada linha traz tipo,
endereço, país, ping, **+** para usar e, nas próprias, **×** para remover. A que está em uso
mostra um visto. Nas gratuitas, o cartão também mostra quando a lista foi atualizada e a
próxima coleta. O resultado de extrair, revalidar, trocar ou escolher uma proxy aparece em toast.

Proxies que falham saem de circulação sozinhas por 10 minutos, e uma coleta nova zera essa lista.
Não existe botão para fazer isso na mão.

| Botão | Quando aparece | O que faz |
| --- | --- | --- |
| **Extrair lista nova** | lista gratuita | Descarta tudo que estava salvo e busca proxies do zero, testando cada uma contra o gateway. |
| **Revalidar lista** | lista gratuita | Reconfere e completa o que já existe, sem jogar nada fora. |

---

## Avisos importantes

- Só funciona no **app de computador**: Discord com Equicord ou Vencord injetado, Vesktop ou
  Equibop. A versão de navegador não tem processo principal para aplicar a proxy, e o plugin
  avisa em vez de fingir que funciona.
- **Proxies gratuitas são fracas para anonimato.** O operador da proxy vê seus metadados de
  conexão, muitas estão mortas ou lentas, e o Discord pode pedir captcha ou verificação extra
  para IPs de proxy pública. Para anonimato de verdade, use **Tor** no modo de proxies próprias.
- Usar clientes modificados viola os Termos de Serviço do Discord. Use por sua conta e risco.
- No modo **Só no boot**, depois do login o tráfego volta todo ao seu IP real.
- Num `Ctrl+R`, os primeiros instantes do boot podem sair diretos antes de o plugin aplicar a
  proxy. Com proxy própria configurada, a aplicação acontece o mais cedo possível.
- Senhas de proxy ficam apenas em memória. Só endereços sem credenciais são gravados em disco.

---

## Problemas comuns

| Sintoma | Causa provável | O que fazer |
| --- | --- | --- |
| Nada muda depois de ativar o plugin | Faltou o reinício completo | Feche o Discord pela bandeja do sistema e abra de novo |
| "Nenhuma proxy funcional encontrada" | Poucos países marcados | Use o atalho **Qualquer país** ou clique em **Extrair lista nova** |
| Go Live segue bloqueado com a proxy ativa | O gateway atual nasceu sem proxy | Saia e entre no canal de voz, ou escolha outra proxy na lista |
| Discord lento com a proxy ligada | Modo **Tudo pela proxy** | Troque para **Guardião**, que deixa mídia e CDN diretos |
| Nenhuma das suas proxies responde | Endereço, porta ou credenciais errados | Confira o **Gerenciamento** e teste de novo com **Adicionar Proxy** |
| Plugin não aparece na lista de plugins | Build antigo ainda injetado | Rode `pnpm build` e `pnpm inject` de novo, ou o `start.bat` outra vez |
| `start.bat` termina com erro de `rename app.asar` / `Failed!` | Discord Canary (ou outro) atualizou pela metade: a pasta `app-*` mais nova não tem `app.asar` | Abra o Discord, espere atualizar, feche pela bandeja e rode o `start.bat` de novo. Se não abrir, apague só a pasta `app-*` incompleta |
| O `start.bat` reclama de alguma ferramenta | Node, pnpm ou Git em estado estranho | Rode `start.bat /diagnostico` para ver o que ele encontrou, e apague a pasta `_tools/` para forçar um download limpo |

Mais detalhes de build e injeção em **[docs/INSTALACAO.md](docs/INSTALACAO.md)**.

---

## Estrutura do projeto

```
start.bat                        instalador automático: ferramentas, build e inject
anpDown/                         copie esta pasta para src/userplugins/
├── index.ts                     renderer: ciclo da sessão, reconexão e consertos
├── native.ts                    processo principal: proxy, PAC, lista e coleta automática
├── settings.tsx                 tela de configurações em três blocos
├── shared.ts                    tipos, tempos e utilitários usados pelos dois lados
├── paises.ts                    países aceitos, atalhos de seleção e rótulos
├── avisos.ts                    toasts do plugin
├── ipc.ts                       ponte com o processo principal
└── components/
    ├── base.tsx                 peças visuais reaproveitadas (seção, cartão, etiqueta)
    ├── cores.ts                 tokens de cor, raio e fonte monoespaçada
    ├── Cabecalho.tsx            aviso de reinício no topo
    ├── ProxyManual.tsx          formulário para testar e adicionar proxy própria
    ├── LinhaDeProxy.tsx         linha e cabeçalho da lista
    ├── Painel.tsx               gerenciamento (gratuitas e próprias)
    ├── SeletorDePaises.tsx      seleção de países com atalhos
    └── visoes/
        ├── tipos.ts             props da lista de países
        └── ListaDePaises.tsx    países agrupados por região
docs/
└── INSTALACAO.md                guia detalhado de instalação
```

O `start.bat` também cria duas pastas que não fazem parte do código e podem ser apagadas a
qualquer momento: `_tools/`, com as ferramentas portáteis e o log da última instalação, e
`_build/`, com a base do Vencord ou do Equicord já compilada.

---

## Licença

GPL-3.0-or-later.

## Créditos

Criado por [ANPDown](https://github.com/ANPDown).
