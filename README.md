# ANPDown Discord Proxifier

Plugin para [Equicord](https://github.com/Equicord/Equicord) e [Vencord](https://github.com/Vendicated/Vencord) que devolve **Go Live** e **câmera** a contas brasileiras.

A autenticação — o instante em que o Discord amarra a conta ao IP — deixa de sair do seu endereço real.

Na lista de plugins o nome é **ANPDown**.

[Repositório oficial](https://github.com/ANPDown/ANPDown-Discord-Proxifier) · criado por [ANPDown](https://github.com/ANPDown)

---

## Por que existe

Em agosto de 2026 a [ANPD determinou que o Discord suspendesse as transmissões ao vivo no Brasil](https://www.gov.br/anpd/pt-br/assuntos/noticias/em-medida-preventiva-anpd-determina-que-discord-suspenda-transmissoes-ao-vivo-no-brasil).

Para quem usa a plataforma para trabalhar, estudar, se organizar e denunciar, o recado foi claro: acesso e privacidade de brasileiros na internet podem ser cortados por canetaço.

O ANPDown é uma ferramenta de privacidade e de resistência à censura. A sessão nasce atrás de uma proxy fora do Brasil, e os recursos cortados por decisão administrativa voltam a funcionar.

---

## Como funciona

O Discord lê a região **só** no IP do WebSocket do gateway, quando você entra em voz. A mídia da call não passa por essa checagem.

1. **Abertura** — o app sobe inteiro atrás de uma proxy fora do Brasil.
2. **Depois do login** — a rota encolhe. Fica na proxy apenas o gateway. Call, CDN e uploads saem direto, na velocidade da sua rede.
3. **Reconexão** — se o wi-fi oscila ou o PC acorda, o Discord abre um socket novo. É aí que o IP brasileiro voltaria a ser lido. O plugin intercepta no processo principal e só deixa sair com proxy.

O truque manual era ligar a VPN, abrir o Discord, entrar na call e desligar a VPN. O ANPDown faz isso sozinho.

> Depende do comportamento atual do Discord, que pode mudar. Contornar a restrição pode violar os Termos de Serviço. O risco de punição é baixo, mas existe: considere uma conta secundária.

---

## Uso

Dois sistemas, que não se misturam.

### Proxies gratuitas

É o padrão. Busca listas públicas, testa contra o gateway e troca sozinho.

Só países das Américas. O Brasil está bloqueado.

### Minhas proxies

Até 10 endereços seus.

Para Tor, SOCKS5 em `127.0.0.1:9050` (daemon) ou `127.0.0.1:9150` (Tor Browser).

### Depois do login

O modo **Guardião** deixa só o gateway na proxy.

Dá para manter a sessão inteira nela, ou tirar depois do boot. As reconexões continuam protegidas.

---

## Instalação

### Windows

Duplo clique em [`start.bat`](start.bat). Ele instala o que faltar (sem administrador), pergunta Vencord ou Equicord, compila e injeta.

1. Feche o Discord **pela bandeja** e abra de novo.
2. Ative **ANPDown** em Configurações → Plugins.
3. Feche pela bandeja **outra vez**. A proxy liga no processo principal, antes da janela existir.

Atualizar é baixar a versão nova e rodar o `start.bat` de novo.

### Linux e macOS

O passo a passo, e o que fazer se algo falhar, estão em **[docs/INSTALACAO.md](docs/INSTALACAO.md)**.

---

## Avisos

- Só no **app de computador** (Discord com Equicord/Vencord, Vesktop ou Equibop). No navegador não há processo principal para aplicar a proxy.
- Proxy gratuita não é anonimato. O operador vê metadados da conexão, e o Discord pode pedir captcha. Para anonimato de verdade, use Tor nas proxies próprias.
- Clientes modificados violam os Termos do Discord. Use por sua conta e risco.
- Senhas de proxy ficam só na memória. Em disco entram apenas endereços sem login.

---

## Licença

GPL-3.0-or-later
