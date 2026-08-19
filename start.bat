@echo off
REM ============================================================================
REM  ANPDown - instalador automatico para Windows 10 e Windows 11
REM
REM  Projeto: https://github.com/ANPDown/ANPDown-Discord-Proxifier
REM
REM  Objetivo: sair do zero e chegar no Discord com o plugin instalado sem pedir
REM  nada ao usuario alem de escolher a base, e sem nunca precisar de admin.
REM
REM  Como ele consegue isso:
REM    - Node e Git, quando faltam, vem em versao portatil para a pasta _tools
REM      do proprio projeto. Nada e instalado no sistema, nenhuma janela de UAC
REM      aparece e nao existe o problema classico de instalar uma ferramenta e o
REM      PATH desta janela continuar sem ver. Instalacoes ja existentes sao
REM      reaproveitadas quando atendem a versao minima.
REM    - Se o Git nao puder ser obtido, a base vem em zip e o build roda com as
REM      variaveis de hash e de remote preenchidas na mao, que e o que os
REM      scripts do Vencord e do Equicord aceitam no lugar do repositorio.
REM    - Cada ferramenta e chamada pelo caminho absoluto, nunca por sorte do PATH.
REM
REM  Uso:
REM    start.bat                  pergunta a base e faz tudo
REM    start.bat vencord          usa Vencord sem perguntar
REM    start.bat equicord         usa Equicord sem perguntar
REM    start.bat /noinject        compila mas nao aplica o patch no Discord
REM    start.bat /diagnostico     so mostra o que foi detectado e sai
REM
REM  Todo o texto e sem acento de proposito: o console do Windows usa uma pagina
REM  de codigo que embaralha caracteres acentuados.
REM
REM  SPDX-License-Identifier: GPL-3.0-or-later
REM ============================================================================

title ANPDown - Instalador
color 0B

REM pnpm.cmd e npm.cmd as vezes terminam com "exit" (sem /b). Isso mata o
REM cmd inteiro e a janela some antes de dar para ler o erro. O primeiro
REM processo so lanca o instalador num cmd filho e SEMPRE espera uma tecla
REM depois, mesmo quando o filho morre no meio.
if defined ANPDOWN_BAT_INTERNO goto rodar
set "ANPDOWN_BAT_INTERNO=1"
cmd /d /s /c ""%~f0" %*"
set "COD_SAIDA=%ERRORLEVEL%"
set "ANPDOWN_BAT_INTERNO="

echo.
echo   ============================================================
if "%COD_SAIDA%"=="0" goto fim_ok
echo     O instalador parou por causa de um erro acima.
echo     Corrija o que foi indicado e rode o start.bat de novo.
echo     O historico tambem ficou em _tools\instalacao.log
goto fim_comum
:fim_ok
echo     Concluido. Leia os passos finais acima antes de fechar.
:fim_comum
echo   ============================================================
echo.
echo   Pressione qualquer tecla para fechar esta janela...
pause >nul
exit /b %COD_SAIDA%

:rodar
setlocal EnableExtensions EnableDelayedExpansion

REM Versoes minimas. Node 22 e requisito declarado no package.json das duas
REM bases, e o build para com erro abaixo disso. pnpm 10 e o piso para ler o
REM formato atual do lockfile.
set "MINIMO_DO_NODE=22"
set "MINIMO_DO_PNPM=10"
REM Usada so se a consulta a lista de versoes do Node falhar.
set "RESERVA_DO_NODE=v22.11.0"

REM ProgramFiles(x86) tem parenteses no nome, o que quebra dentro de blocos de
REM codigo. Copiado aqui, fora de qualquer bloco, para uso seguro mais adiante.
set "PROGRAMAS_86=%ProgramFiles(x86)%"

call :principal %*
exit /b %errorlevel%


REM ============================================================================
REM  ROTINA PRINCIPAL
REM ============================================================================
:principal

REM ------------------------------------------------------------------- caminhos
REM Todos derivados da posicao deste arquivo, para o script funcionar de
REM qualquer pasta, inclusive com espacos no caminho.
REM
REM Esta leitura vem antes do laco de argumentos de proposito: o comando shift
REM desloca tambem o %0, e depois dele o %~dp0 deixaria de apontar para c
REM script.
set "RAIZ=%~dp0"
set "RAIZ=%RAIZ:~0,-1%"
set "PLUGIN=%RAIZ%\anpDown"
set "FERRAMENTAS=%RAIZ%\_tools"
set "BASES=%RAIZ%\_build"
set "TMPD=%FERRAMENTAS%\tmp"
set "LOG=%FERRAMENTAS%\instalacao.log"

REM ---------------------------------------------------------------- argumentos
set "BASE_ESCOLHIDA="
set "PULAR_INJECAO="
set "SO_DIAGNOSTICO="
set "MODO_ZIP="

:ler_argumentos
if "%~1"=="" goto fim_dos_argumentos
if /i "%~1"=="vencord"       set "BASE_ESCOLHIDA=Vencord"
if /i "%~1"=="equicord"      set "BASE_ESCOLHIDA=Equicord"
if /i "%~1"=="/noinject"     set "PULAR_INJECAO=1"
if /i "%~1"=="/sem-injecao"  set "PULAR_INJECAO=1"
if /i "%~1"=="/diagnostico"  set "SO_DIAGNOSTICO=1"
if /i "%~1"=="/d"            set "SO_DIAGNOSTICO=1"
REM O /1 mantem o %0 intacto, preservando o caminho do script.
shift /1
goto ler_argumentos
:fim_dos_argumentos

REM Variaveis de ambiente herdadas que sabotam o build, limpas so nesta janela:
REM CI faz o pnpm exigir lockfile congelado, NODE_OPTIONS estranho derruba o
REM esbuild, e as tres do Git fazem o build procurar o repositorio no lugar
REM errado ao rodar "git rev-parse" para descobrir o hash da versao.
REM
REM Pelo mesmo motivo, nenhuma variavel deste script usa os prefixos GIT_,
REM NODE_ ou PNPM_: eles pertencem as ferramentas que o script chama.
set "CI="
set "NODE_OPTIONS="
set "GIT_DIR="
set "GIT_WORK_TREE="
set "GIT_INDEX_FILE="

echo.
echo   ============================================================
echo     ANPDown - Instalador automatico
echo   ============================================================
echo.

REM Caminho de rede: o cmd nao entra em UNC e o pnpm quebra em cima disso.
if not "%RAIZ:~0,2%"=="\\" goto caminho_local
echo   [ERRO] Este projeto esta numa pasta de rede.
echo          Copie a pasta para o disco local, por exemplo a area de trabalho,
echo          e rode o start.bat de la.
exit /b 1
:caminho_local

REM Sem a pasta do plugin ao lado nao ha nada para instalar.
if exist "%PLUGIN%\index.ts" goto plugin_presente
echo   [ERRO] Nao encontrei a pasta "anpDown" ao lado deste start.bat.
echo          Extraia o projeto inteiro e rode o start.bat de dentro dele.
exit /b 1
:plugin_presente

if not exist "%FERRAMENTAS%" mkdir "%FERRAMENTAS%" >nul 2>nul
if not exist "%TMPD%" mkdir "%TMPD%" >nul 2>nul
echo [%DATE% %TIME%] inicio da instalacao> "%LOG%"

REM ------------------------------------------------- ferramentas do proprio SO
REM curl e tar existem no Windows 10 1803 e mais novos. O PowerShell cobre o
REM resto. As rotinas de download e de extracao usam o primeiro que existir.
set "TEM_CURL="
set "TEM_TAR="
set "PS_EXE="
where curl.exe >nul 2>nul && set "TEM_CURL=1"
where tar.exe >nul 2>nul && set "TEM_TAR=1"
where powershell.exe >nul 2>nul && set "PS_EXE=powershell.exe"
if not defined PS_EXE where pwsh.exe >nul 2>nul && set "PS_EXE=pwsh.exe"

if defined TEM_CURL goto tem_como_baixar
if defined PS_EXE goto tem_como_baixar
echo   [ERRO] Este Windows nao tem curl nem PowerShell, entao o instalador nao
echo          tem como baixar nada sozinho. Instale o Node.js 22 ou superior e
echo          o Git manualmente e rode o start.bat de novo.
exit /b 1
:tem_como_baixar

REM ------------------------------------------------------- arquitetura do micro
REM Define o pacote certo de Node e de Git. Cobre x64, ARM64 e o x86 antigo.
REM Cada teste fica na sua propria linha de proposito: juntar dois "set" com o
REM operador & faria o segundo rodar mesmo com a condicao falsa.
set "ARCO_DO_NODE=x64"
set "ARCO_DO_GIT=64-bit"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ARCO_DO_NODE=arm64"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ARCO_DO_GIT=arm64"
if /i "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "ARCO_DO_NODE=arm64"
if /i "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "ARCO_DO_GIT=arm64"
if /i not "%PROCESSOR_ARCHITECTURE%"=="x86" goto arco_definido
if defined PROCESSOR_ARCHITEW6432 goto arco_definido
set "ARCO_DO_NODE=x86"
set "ARCO_DO_GIT=32-bit"
:arco_definido

REM Informativo apenas: nada aqui exige elevacao, mas saber ajuda no suporte.
set "TEM_ADMIN=nao"
net session >nul 2>nul && set "TEM_ADMIN=sim"
echo [ambiente] arco=%ARCO_DO_NODE% admin=%TEM_ADMIN% curl=%TEM_CURL% tar=%TEM_TAR% ps=%PS_EXE%>> "%LOG%"

REM Caminho comprido estoura o limite de 260 caracteres durante o pnpm install.
if "%RAIZ:~110,1%"=="" goto caminho_curto
echo   [AVISO] O caminho deste projeto e muito comprido:
echo           %RAIZ%
echo           Se o build falhar reclamando de caminho ou de arquivo nao
echo           encontrado, mova a pasta para algo curto como C:\anpdown.
echo.
:caminho_curto

REM O node_modules das bases somado ao cache do pnpm passa de 1 GB.
call :checar_espaco

REM ============================================================ 1. Node.js
echo   [1/8] Node.js %MINIMO_DO_NODE% ou superior...
call :garantir_node
if errorlevel 1 exit /b 1

REM Com o Node resolvido, a pasta dele vai para a frente do PATH desta janela.
REM E o que faz o pnpm e os scripts de build acharem o node certo mesmo quando
REM existe outro Node mais velho instalado no sistema.
set "PATH=%PASTA_DO_NODE%;%PATH%"

REM ============================================================ 2. pnpm
echo.
echo   [2/8] pnpm %MINIMO_DO_PNPM% ou superior...
call :garantir_pnpm
if errorlevel 1 exit /b 1

REM ============================================================ 3. Git
echo.
echo   [3/8] Git...
call :garantir_git

REM ============================================================ diagnostico
if not defined SO_DIAGNOSTICO goto seguir_instalacao
echo.
echo   ------------------------------------------------------------
echo     Diagnostico. Nada foi baixado, compilado nem injetado.
echo   ------------------------------------------------------------
echo     arquitetura : %ARCO_DO_NODE%
echo     admin       : %TEM_ADMIN%
echo     node        : v%VERSAO_DO_NODE% em %EXE_DO_NODE%
echo     pnpm        : %VERSAO_DO_PNPM% em %CMD_DO_PNPM%
if defined EXE_DO_GIT echo     git         : %VERSAO_DO_GIT% em %EXE_DO_GIT%
if not defined EXE_DO_GIT echo     git         : ausente, a base viria em zip
echo     projeto     : %RAIZ%
echo     bases       : %BASES%
echo     ferramentas : %FERRAMENTAS%
exit /b 0
:seguir_instalacao

REM ============================================================ 4. base
echo.
echo   [4/8] Base do Discord modificado...
call :escolher_base
if errorlevel 1 exit /b 1

REM ============================================================ 5. codigo da base
echo.
echo   [5/8] Trazendo o codigo do %BASE_NOME%...
call :obter_base
if errorlevel 1 exit /b 1

REM ============================================================ 6. plugin
echo.
echo   [6/8] Copiando o ANPDown para dentro do %BASE_NOME%...
call :copiar_plugin
if errorlevel 1 exit /b 1

REM ============================================================ 7. build
echo.
echo   [7/8] Instalando dependencias e compilando. A primeira vez demora...
call :compilar
if errorlevel 1 exit /b 1

REM ============================================================ 8. injecao
echo.
if not defined PULAR_INJECAO goto fazer_injecao
echo   [8/8] Injecao pulada a pedido, o /noinject foi usado.
echo         Para aplicar depois, rode "pnpm inject" dentro de:
echo         %BASE_DIR%
goto passos_finais

:fazer_injecao
echo   [8/8] Aplicando o patch no Discord...
call :injetar
if errorlevel 1 exit /b 1

:passos_finais
call :mostrar_passos_finais
exit /b 0


REM ============================================================================
REM  ETAPA 1: NODE
REM  Ordem de preferencia: Node do PATH, se atender a versao minima; portatil
REM  baixado numa execucao anterior; instalacoes conhecidas que estao fora do
REM  PATH desta janela; e por fim baixar o portatil.
REM ============================================================================
:garantir_node
set "EXE_DO_NODE="
set "PASTA_DO_NODE="

call :versao_do_node "node"
if errorlevel 1 goto node_fora_do_path
if %MAIOR_DO_NODE% LSS %MINIMO_DO_NODE% goto node_velho_no_path
for /f "delims=" %%p in ('where node 2^>nul') do if not defined EXE_DO_NODE set "EXE_DO_NODE=%%p"
if not defined EXE_DO_NODE goto node_fora_do_path
for %%i in ("%EXE_DO_NODE%") do set "PASTA_DO_NODE=%%~dpi"
set "PASTA_DO_NODE=%PASTA_DO_NODE:~0,-1%"
echo         Usando o Node do sistema: v%VERSAO_DO_NODE%
echo [node] sistema v%VERSAO_DO_NODE% em %EXE_DO_NODE%>> "%LOG%"
exit /b 0

:node_velho_no_path
echo         O Node do sistema e a v%VERSAO_DO_NODE%, antigo demais para o build.

:node_fora_do_path
REM Portatil de uma execucao anterior.
call :adotar_node_se_serve "%FERRAMENTAS%\node\node.exe" "portatil de _tools"
if not errorlevel 1 exit /b 0

REM Instalacoes que existem mas ficaram fora do PATH desta janela.
call :adotar_node_se_serve "%ProgramFiles%\nodejs\node.exe" "instalado no sistema"
if not errorlevel 1 exit /b 0
call :adotar_node_se_serve "%PROGRAMAS_86%\nodejs\node.exe" "instalado no sistema"
if not errorlevel 1 exit /b 0
call :adotar_node_se_serve "%LOCALAPPDATA%\Programs\nodejs\node.exe" "instalado para o usuario"
if not errorlevel 1 exit /b 0

REM Nao achou nada aproveitavel: baixa a versao LTS portatil.
call :baixar_node_portatil
if errorlevel 1 exit /b 1
call :adotar_node_se_serve "%FERRAMENTAS%\node\node.exe" "portatil recem baixado"
if not errorlevel 1 exit /b 0
echo   [ERRO] O Node portatil foi baixado mas nao respondeu ao comando de versao.
echo          Apague a pasta _tools e rode o start.bat de novo.
exit /b 1

REM Testa um node.exe e o adota se a versao servir. %1 = caminho, %2 = rotulo.
:adotar_node_se_serve
if not exist "%~1" exit /b 1
call :versao_do_node "%~1"
if errorlevel 1 exit /b 1
if %MAIOR_DO_NODE% LSS %MINIMO_DO_NODE% exit /b 1
set "EXE_DO_NODE=%~1"
for %%i in ("%~1") do set "PASTA_DO_NODE=%%~dpi"
set "PASTA_DO_NODE=%PASTA_DO_NODE:~0,-1%"
echo         Usando o Node %~2: v%VERSAO_DO_NODE%
echo [node] %~2 v%VERSAO_DO_NODE% em %~1>> "%LOG%"
exit /b 0

REM Le a saida de "node -v" e separa o numero maior. %1 = caminho ou "node".
REM A leitura passa por arquivo em vez de for /f para nao sofrer com aspas em
REM caminhos que tem espaco.
:versao_do_node
set "VERSAO_DO_NODE="
set "MAIOR_DO_NODE=0"
"%~1" -v > "%TMPD%\node.ver" 2>nul
if errorlevel 1 exit /b 1
set /p VERSAO_DO_NODE=<"%TMPD%\node.ver"
if not defined VERSAO_DO_NODE exit /b 1
set "VERSAO_DO_NODE=%VERSAO_DO_NODE:v=%"
for /f "tokens=1 delims=." %%a in ("%VERSAO_DO_NODE%") do set "MAIOR_DO_NODE=%%a"
exit /b 0

REM Baixa o Node LTS em zip e deixa pronto em _tools\node, sem instalar nada no
REM sistema e sem pedir elevacao.
:baixar_node_portatil
echo         Node ausente ou antigo. Baixando a versao portatil.
echo         Ela fica na pasta _tools deste projeto e nao mexe no sistema.

REM Descobre a LTS atual em vez de fixar uma versao que envelhece no script.
set "ALVO_DO_NODE="
if not defined PS_EXE goto node_usar_reserva
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}; ((Invoke-RestMethod 'https://nodejs.org/dist/index.json' -UseBasicParsing) | Where-Object { $_.lts })[0].version" > "%TMPD%\nodelts.txt" 2>>"%LOG%"
if errorlevel 1 goto node_usar_reserva
set /p ALVO_DO_NODE=<"%TMPD%\nodelts.txt"

:node_usar_reserva
if not defined ALVO_DO_NODE set "ALVO_DO_NODE=%RESERVA_DO_NODE%"
if not "%ALVO_DO_NODE:~0,1%"=="v" set "ALVO_DO_NODE=%RESERVA_DO_NODE%"

set "ZIP_DO_NODE=%TMPD%\node.zip"
set "URL_DO_NODE=https://nodejs.org/dist/%ALVO_DO_NODE%/node-%ALVO_DO_NODE%-win-%ARCO_DO_NODE%.zip"
echo         Versao %ALVO_DO_NODE% para %ARCO_DO_NODE%, cerca de 30 MB.
echo [node] baixando %URL_DO_NODE%>> "%LOG%"

call :baixar "%URL_DO_NODE%" "%ZIP_DO_NODE%"
if not errorlevel 1 goto node_zip_ok
echo   [ERRO] Falha ao baixar o Node.js.
echo          Confira a conexao. Se voce estiver atras de proxy ou firewall
echo          corporativo, instale o Node 22 ou superior de nodejs.org e rode
echo          o start.bat de novo, que ele vai reaproveitar essa instalacao.
exit /b 1

:node_zip_ok
if exist "%TMPD%\nodex" rd /s /q "%TMPD%\nodex" >nul 2>nul
call :extrair "%ZIP_DO_NODE%" "%TMPD%\nodex"
if not errorlevel 1 goto node_extraido
echo   [ERRO] Nao consegui descompactar o pacote do Node.js.
exit /b 1

:node_extraido
REM O zip oficial traz tudo dentro de uma pasta node-vX.Y.Z-win-arco.
if exist "%FERRAMENTAS%\node" rd /s /q "%FERRAMENTAS%\node" >nul 2>nul
for /d %%d in ("%TMPD%\nodex\node-v*") do move "%%d" "%FERRAMENTAS%\node" >nul 2>nul
rd /s /q "%TMPD%\nodex" >nul 2>nul
del /f /q "%ZIP_DO_NODE%" >nul 2>nul
if exist "%FERRAMENTAS%\node\node.exe" exit /b 0
echo   [ERRO] O pacote do Node.js veio num formato inesperado.
exit /b 1


REM ============================================================================
REM  ETAPA 2: PNPM
REM  Instalado pelo npm do proprio Node escolhido, o que dispensa admin: com
REM  Node portatil o comando cai em _tools\node, e com Node de sistema em
REM  AppData\npm, que sao pastas do usuario.
REM ============================================================================
:garantir_pnpm
set "CMD_DO_PNPM="

call :adotar_pnpm_se_serve "%PASTA_DO_NODE%\pnpm.cmd"
if not errorlevel 1 exit /b 0
call :adotar_pnpm_se_serve "%APPDATA%\npm\pnpm.cmd"
if not errorlevel 1 exit /b 0

REM Qualquer pnpm que esteja no PATH, inclusive shim do Corepack.
for /f "delims=" %%p in ('where pnpm.cmd 2^>nul') do (
    call :adotar_pnpm_se_serve "%%p"
    if not errorlevel 1 exit /b 0
)

echo         pnpm ausente ou antigo. Instalando com o npm...
if exist "%PASTA_DO_NODE%\npm.cmd" goto tem_npm
echo   [ERRO] Nao encontrei o npm ao lado do Node em:
echo          %PASTA_DO_NODE%
exit /b 1

:tem_npm
cmd /d /s /c ""%PASTA_DO_NODE%\npm.cmd" install -g pnpm --no-fund --no-audit --loglevel=error"
if not errorlevel 1 goto pnpm_instalado
echo   [ERRO] O npm nao conseguiu instalar o pnpm.
echo          Costuma ser conexao ou proxy da rede. Tente de novo e, se
echo          persistir, instale na mao com: npm install -g pnpm
exit /b 1

:pnpm_instalado
call :adotar_pnpm_se_serve "%PASTA_DO_NODE%\pnpm.cmd"
if not errorlevel 1 exit /b 0
call :adotar_pnpm_se_serve "%APPDATA%\npm\pnpm.cmd"
if not errorlevel 1 exit /b 0
echo   [ERRO] O pnpm foi instalado mas nao consegui localizar o comando.
echo          Feche esta janela, abra outra e rode o start.bat de novo.
exit /b 1

REM Testa um pnpm.cmd e o adota se a versao servir. %1 = caminho.
:adotar_pnpm_se_serve
if not exist "%~1" exit /b 1
set "VERSAO_DO_PNPM="
set "MAIOR_DO_PNPM=0"
cmd /d /s /c ""%~1" -v" > "%TMPD%\pnpm.ver" 2>nul
if errorlevel 1 exit /b 1
set /p VERSAO_DO_PNPM=<"%TMPD%\pnpm.ver"
if not defined VERSAO_DO_PNPM exit /b 1
for /f "tokens=1 delims=." %%a in ("%VERSAO_DO_PNPM%") do set "MAIOR_DO_PNPM=%%a"
if %MAIOR_DO_PNPM% LSS %MINIMO_DO_PNPM% exit /b 1
set "CMD_DO_PNPM=%~1"
echo         Usando pnpm %VERSAO_DO_PNPM%
echo [pnpm] %VERSAO_DO_PNPM% em %~1>> "%LOG%"
exit /b 0


REM ============================================================================
REM  ETAPA 3: GIT
REM  Opcional. Com Git a base e clonada e da para atualizar com git pull. Sem
REM  Git, a base vem em zip. Quando o Git usado e o portatil, a pasta dele
REM  entra no PATH: o build chama "git rev-parse" por conta propria e falharia
REM  se o comando existisse apenas como caminho absoluto aqui dentro.
REM ============================================================================
:garantir_git
set "EXE_DO_GIT="
set "VERSAO_DO_GIT=?"

for /f "delims=" %%p in ('where git.exe 2^>nul') do if not defined EXE_DO_GIT set "EXE_DO_GIT=%%p"
if defined EXE_DO_GIT goto git_pronto

call :adotar_git_se_existe "%FERRAMENTAS%\git\cmd\git.exe"
if defined EXE_DO_GIT goto git_pronto
call :adotar_git_se_existe "%ProgramFiles%\Git\cmd\git.exe"
if defined EXE_DO_GIT goto git_pronto
call :adotar_git_se_existe "%PROGRAMAS_86%\Git\cmd\git.exe"
if defined EXE_DO_GIT goto git_pronto
call :adotar_git_se_existe "%LOCALAPPDATA%\Programs\Git\cmd\git.exe"
if defined EXE_DO_GIT goto git_pronto

call :baixar_git_portatil
if defined EXE_DO_GIT goto git_pronto

REM Sem Git o instalador continua, so muda a forma de trazer a base.
set "MODO_ZIP=1"
echo         Git indisponivel. A base vai ser baixada em zip, o que instala
echo         igual, so nao permite atualizar depois com git pull.
echo [git] ausente, usando modo zip>> "%LOG%"
exit /b 0

:git_pronto
"%EXE_DO_GIT%" --version > "%TMPD%\git.ver" 2>nul
if errorlevel 1 goto git_sem_versao
set "LINHA_DO_GIT="
set /p LINHA_DO_GIT=<"%TMPD%\git.ver"
if defined LINHA_DO_GIT for /f "tokens=3" %%v in ("%LINHA_DO_GIT%") do set "VERSAO_DO_GIT=%%v"
:git_sem_versao
for %%i in ("%EXE_DO_GIT%") do set "PASTA_DO_GIT=%%~dpi"
set "PASTA_DO_GIT=%PASTA_DO_GIT:~0,-1%"
set "PATH=%PASTA_DO_GIT%;%PATH%"
echo         Usando Git %VERSAO_DO_GIT%
echo [git] %VERSAO_DO_GIT% em %EXE_DO_GIT%>> "%LOG%"
exit /b 0

:adotar_git_se_existe
if exist "%~1" set "EXE_DO_GIT=%~1"
exit /b 0

REM MinGit e o Git oficial em zip, sem instalador e sem admin. A versao vem da
REM API do GitHub para o script nao envelhecer com um numero fixo.
:baixar_git_portatil
if not defined PS_EXE exit /b 0
echo         Git ausente. Baixando o MinGit portatil, cerca de 37 MB...

set "URL_DO_GIT="
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}; $r = Invoke-RestMethod 'https://api.github.com/repos/git-for-windows/git/releases/latest' -Headers @{ 'User-Agent' = 'ANPDown-Installer' } -UseBasicParsing; ($r.assets | Where-Object { $_.name -like 'MinGit-*-%ARCO_DO_GIT%.zip' -and $_.name -notlike '*busybox*' })[0].browser_download_url" > "%TMPD%\giturl.txt" 2>>"%LOG%"
if errorlevel 1 exit /b 0
set /p URL_DO_GIT=<"%TMPD%\giturl.txt"
if not defined URL_DO_GIT exit /b 0
if not "%URL_DO_GIT:~0,8%"=="https://" exit /b 0

call :baixar "%URL_DO_GIT%" "%TMPD%\git.zip"
if errorlevel 1 exit /b 0

if exist "%FERRAMENTAS%\git" rd /s /q "%FERRAMENTAS%\git" >nul 2>nul
call :extrair "%TMPD%\git.zip" "%FERRAMENTAS%\git"
del /f /q "%TMPD%\git.zip" >nul 2>nul
if exist "%FERRAMENTAS%\git\cmd\git.exe" set "EXE_DO_GIT=%FERRAMENTAS%\git\cmd\git.exe"
exit /b 0


REM ============================================================================
REM  ETAPA 4: ESCOLHA DA BASE
REM  As duas servem e o plugin e o mesmo. A escolha fica guardada para que a
REM  proxima execucao seja apenas um Enter.
REM ============================================================================
:escolher_base
set "BASE_ANTERIOR="
if exist "%FERRAMENTAS%\base.txt" set /p BASE_ANTERIOR=<"%FERRAMENTAS%\base.txt"
if defined BASE_ESCOLHIDA goto base_definida

echo.
echo         1 - Vencord   github.com/Vendicated/Vencord
echo         2 - Equicord  github.com/Equicord/Equicord
echo.
if defined BASE_ANTERIOR echo         Da ultima vez voce usou %BASE_ANTERIOR%. Enter mantem essa.
set "ESCOLHA="
echo.
REM O `set /p` descarta os espacos do inicio do texto, por isso a pergunta e a
REM unica linha da tela sem a margem das demais.
set /p "ESCOLHA=Digite 1 ou 2 e pressione Enter: "

if "%ESCOLHA%"=="1" set "BASE_ESCOLHIDA=Vencord"
if "%ESCOLHA%"=="2" set "BASE_ESCOLHIDA=Equicord"
if defined BASE_ESCOLHIDA goto base_definida
if defined BASE_ANTERIOR set "BASE_ESCOLHIDA=%BASE_ANTERIOR%"
if defined BASE_ESCOLHIDA goto base_definida
echo   [ERRO] Opcao invalida. Rode o script de novo e digite 1 ou 2.
exit /b 1

:base_definida
set "BASE_NOME=%BASE_ESCOLHIDA%"
set "BASE_DONO=Equicord"
set "BASE_PREFIXO=EQUICORD"
if /i "%BASE_NOME%"=="Vencord" set "BASE_DONO=Vendicated"
if /i "%BASE_NOME%"=="Vencord" set "BASE_PREFIXO=VENCORD"
set "BASE_DIR=%BASES%\%BASE_NOME%"
echo %BASE_NOME%> "%FERRAMENTAS%\base.txt"
echo         Base escolhida: %BASE_NOME%
echo [base] %BASE_NOME%>> "%LOG%"
exit /b 0


REM ============================================================================
REM  ETAPA 5: CODIGO DA BASE
REM  Tres caminhos: clone novo, atualizacao do que ja existe, ou zip oficial.
REM ============================================================================
:obter_base
if not exist "%BASES%" mkdir "%BASES%" >nul 2>nul

REM Repositorio ja clonado: atualiza sem perder node_modules nem o plugin.
if not exist "%BASE_DIR%\.git" goto base_sem_git
if not defined EXE_DO_GIT goto base_sem_git
echo         Atualizando o clone que ja existe...
"%EXE_DO_GIT%" -C "%BASE_DIR%" pull --ff-only
if errorlevel 1 echo         O git pull nao passou. Seguindo com o codigo que ja esta no disco.
goto base_ok

:base_sem_git
REM Pasta que veio de um zip anterior: atualiza pelo zip de novo.
if not exist "%BASE_DIR%\package.json" goto base_primeira_vez
echo         Atualizando os arquivos da base pelo zip oficial...
call :baixar_base_zip
if errorlevel 1 echo         Nao consegui atualizar. Seguindo com o codigo atual.
goto base_ok

:base_primeira_vez
if not defined EXE_DO_GIT goto base_por_zip
if defined MODO_ZIP goto base_por_zip
echo         Clonando o %BASE_NOME%. Isso pode levar alguns minutos...
"%EXE_DO_GIT%" clone --depth 1 "https://github.com/%BASE_DONO%/%BASE_NOME%.git" "%BASE_DIR%"
if not errorlevel 1 goto base_ok
echo         O clone falhou. Tentando pelo zip oficial...

:base_por_zip
call :baixar_base_zip
if not errorlevel 1 goto base_ok
echo   [ERRO] Nao consegui baixar o %BASE_NOME%.
echo          Confira a conexao com a internet e tente de novo.
exit /b 1

:base_ok
if exist "%BASE_DIR%\package.json" goto base_conferida
echo   [ERRO] A pasta do %BASE_NOME% ficou incompleta.
echo          Apague a pasta _build e rode o start.bat de novo.
exit /b 1

:base_conferida
REM Sem repositorio git o build nao consegue ler o hash nem o remote do projeto.
REM As duas bases aceitam esses dois valores por variavel de ambiente, cada uma
REM com o seu prefixo, e e assim que a instalacao por zip compila.
if not exist "%BASE_DIR%\.git" goto base_definir_variaveis
if defined EXE_DO_GIT goto base_pronta
:base_definir_variaveis
set "%BASE_PREFIXO%_HASH=zipball"
set "%BASE_PREFIXO%_REMOTE=%BASE_DONO%/%BASE_NOME%"
echo [base] hash e remote definidos por variavel de ambiente>> "%LOG%"
:base_pronta
exit /b 0

REM Baixa o zip do branch principal e mescla sobre a pasta da base. Preserva
REM node_modules, dist e src\userplugins, que nao existem dentro do zip.
:baixar_base_zip
set "ZIP_BASE=%TMPD%\base.zip"
call :baixar "https://codeload.github.com/%BASE_DONO%/%BASE_NOME%/zip/refs/heads/main" "%ZIP_BASE%"
if errorlevel 1 exit /b 1

if exist "%TMPD%\basex" rd /s /q "%TMPD%\basex" >nul 2>nul
call :extrair "%ZIP_BASE%" "%TMPD%\basex"
if errorlevel 1 exit /b 1

if not exist "%BASE_DIR%" mkdir "%BASE_DIR%" >nul 2>nul
for /d %%d in ("%TMPD%\basex\*") do robocopy "%%d" "%BASE_DIR%" /E /NFL /NDL /NJH /NJS /NP >nul
rd /s /q "%TMPD%\basex" >nul 2>nul
del /f /q "%ZIP_BASE%" >nul 2>nul
if not exist "%BASE_DIR%\package.json" exit /b 1
exit /b 0


REM ============================================================================
REM  ETAPA 6: COPIA DO PLUGIN
REM  A pasta userplugins fica ao lado de plugins, nunca dentro dela: dentro, o
REM  build quebra com "Could not resolve ./plugins/userplugins".
REM ============================================================================
:copiar_plugin
set "DESTINO_PLUGIN=%BASE_DIR%\src\userplugins\anpDown"
if not exist "%BASE_DIR%\src\userplugins" mkdir "%BASE_DIR%\src\userplugins" >nul 2>nul

REM /MIR espelha a pasta: arquivos de versoes antigas do plugin que nao existem
REM mais somem do destino, em vez de ficarem para tras quebrando o build.
robocopy "%PLUGIN%" "%DESTINO_PLUGIN%" /MIR /NFL /NDL /NJH /NJS /NP >nul
if %errorlevel% LSS 8 goto copia_feita
echo   [ERRO] A copia do plugin falhou.
echo          Feche editores e janelas do explorador abertas nessa pasta e
echo          tente de novo.
exit /b 1

:copia_feita
if exist "%DESTINO_PLUGIN%\index.ts" goto copia_conferida
echo   [ERRO] O plugin nao chegou ao destino esperado:
echo          %DESTINO_PLUGIN%
exit /b 1

:copia_conferida
echo         Copiado para src\userplugins\anpDown
exit /b 0


REM ============================================================================
REM  ETAPA 7: DEPENDENCIAS E BUILD
REM ============================================================================
:compilar
pushd "%BASE_DIR%"

cmd /d /s /c ""%CMD_DO_PNPM%" install"
if not errorlevel 1 goto build_instalado
echo   [ERRO] O pnpm install falhou.
echo          Quase sempre e conexao instavel ou antivirus travando a pasta
echo          node_modules. Rode o start.bat de novo para retomar de onde parou.
popd
exit /b 1

:build_instalado
cmd /d /s /c ""%CMD_DO_PNPM%" build"
if not errorlevel 1 goto build_feito
echo   [ERRO] O pnpm build falhou.
echo          Se a mensagem acima fala de "userplugins", confira se a pasta
echo          anpDown esta em src\userplugins e nao em src\plugins.
popd
exit /b 1

:build_feito
popd
if exist "%BASE_DIR%\dist" goto build_conferido
echo   [ERRO] O build terminou sem gerar a pasta dist.
exit /b 1

:build_conferido
echo         Build pronto em _build\%BASE_NOME%\dist
exit /b 0


REM ============================================================================
REM  ETAPA 8: INJECAO NO DISCORD
REM  O injetor substitui arquivos dentro da instalacao do Discord, entao o app
REM  precisa estar fechado. Ele tambem engole o proprio codigo de erro, por
REM  isso a conferencia e feita olhando o disco depois de rodar.
REM ============================================================================
:injetar
REM Lista o que existe no disco, pergunta qual receber o patch, fecha so o
REM escolhido e so depois chama o injetor. Sem o destino na linha de comando o
REM Equilotl abre um menu de setas e fica parado esperando teclas; por isso cada
REM cliente e tratado numa chamada propria.
call :listar_clientes
if "%TOTAL_CLIENTES%"=="0" goto injetar_conferir
call :escolher_discord
if errorlevel 1 exit /b 1
call :fechar_discord
REM O injetor do Vencord/Equicord sempre patcheia a pasta app-* mais nova. Se
REM essa pasta nasceu de uma atualizacao interrompida, o resources fica sem
REM app.asar e o rename explode com "The system cannot find the file specified".
REM Sem esta conferencia o start.bat via o _app.asar de uma versao antiga,
REM achava que o patch tinha ido, e ainda por cima lia o asar do Equicord
REM residual como "outra instalacao".
call :esperar_asar
if errorlevel 1 exit /b 1
REM Trocar de Equicord para Vencord (ou o contrario) exige restaurar o
REM app.asar original em TODAS as pastas app-*, nao so na mais nova. O
REM instalador oficial so desfaz a ultima, e o Discord continua abrindo a
REM anterior com require para a pasta dist que ja nao existe.
call :desfazer_patches_antigos
if errorlevel 1 exit /b 1

pushd "%BASE_DIR%"
REM O runInstaller.mjs e exatamente o que o "pnpm inject" executa, e e ele quem
REM aponta o patch para a pasta dist deste build. Chamar por node e o que
REM permite acrescentar o destino, porque o atalho do pnpm nao repassa flags.
if not exist "scripts\runInstaller.mjs" goto injetar_pelo_pnpm
if not defined EXE_DO_NODE goto injetar_pelo_pnpm
set "INJETAR_FALHOU="
for %%a in (%CLIENTES_ALVO%) do call :injetar_um %%a
popd
if defined INJETAR_FALHOU goto injecao_falhou
goto injetar_conferir

:injetar_pelo_pnpm
REM Base com scripts fora do padrao. Resta o atalho, que pode abrir o menu.
cmd /d /s /c ""%CMD_DO_PNPM%" inject"
popd

:injetar_conferir
call :conferir_patch
if not defined PATCH_OK goto injecao_sem_patch
if not defined PATCH_DESTE_BUILD goto injecao_de_outro_build
echo         Patch confirmado em:%PATCH_ONDE%
echo [inject] ok em%PATCH_ONDE%>> "%LOG%"
exit /b 0

:injecao_de_outro_build
REM Existe patch, mas apontando para outra pasta de build. Acontece quando ha
REM uma instalacao antiga do Vencord ou do Equicord que a injecao nao trocou.
echo         Patch encontrado em:%PATCH_ONDE%
echo.
echo   [ERRO] Esse patch aponta para outra instalacao, nao para este build.
echo          E comum depois de ter Equicord ou Vencord antigo na mesma pasta.
echo          Feche o Discord por completo e rode o start.bat de novo. Se
echo          continuar, rode "pnpm uninject" dentro da pasta da base antiga
echo          e depois este start.bat outra vez.
echo [inject] patch de outro build em%PATCH_ONDE%>> "%LOG%"
exit /b 1

:injecao_sem_patch
REM Sem nenhuma instalacao do Discord de computador nao ha o que patchear, e
REM isso nao e erro do instalador: o Vesktop e o Equibop trazem o mod embutido.
if defined CLIENTES_ALVO goto injecao_falhou
echo.
echo   [AVISO] Nao encontrei nenhum Discord de computador nesta maquina, entao
echo           nao havia o que injetar. O build ficou pronto do mesmo jeito.
echo           Instale o Discord de discord.com/download e rode o start.bat de
echo           novo. Se voce usa Vesktop ou Equibop, eles ja vem com o mod e
echo           precisam apenas apontar para esta pasta de build.
echo [inject] nenhum Discord instalado>> "%LOG%"
exit /b 0

:injecao_falhou
echo.
echo   [ERRO] O injetor rodou mas o Discord escolhido nao ficou com este build.
echo          Causas mais comuns, em ordem:
echo            1. o Discord estava atualizando e a pasta app-* mais nova
echo               ainda nao tem app.asar (o erro de rename no log);
echo            2. o Discord ainda estava aberto, inclusive na bandeja;
echo            3. a instalacao do Discord exige permissao de administrador,
echo               entao clique com o botao direito no start.bat e escolha
echo               executar como administrador;
echo            4. antivirus bloqueando a troca de arquivos do Discord.
echo          Abra o Discord, espere a janela normal aparecer, feche pela
echo          bandeja e rode o start.bat de novo. Se o app nem abrir, apague
echo          so a pasta app-* mais nova (a que esta com resources vazio) em
echo          %%LOCALAPPDATA%%\DiscordCanary e abra o Discord de novo.
echo          Para tentar so a injecao, rode "pnpm inject" dentro de:
echo          %BASE_DIR%
echo [inject] falhou>> "%LOG%"
exit /b 1

REM Encerra so os clientes escolhidos, sem perguntar. Discord aberto e o motivo
REM numero um de uma injecao que roda sem erro nenhum e nao aplica nada.
REM
REM Pipe e parenteses dentro de "for (...) do (" fazem o cmd explodir na hora
REM de parsear o bloco, mesmo com o Discord ja fechado. Cada cliente vai para
REM uma rotina sem parenteses em volta.
:fechar_discord
set "DISCORD_ABERTO="
for %%a in (%CLIENTES_ALVO%) do call :marcar_se_aberto %%a
if not defined DISCORD_ABERTO exit /b 0

echo         Fechando o Discord escolhido para liberar os arquivos do patch...
for %%a in (%CLIENTES_ALVO%) do call :matar_apelido %%a
timeout /t 3 /nobreak >nul 2>nul
echo         Discord fechado.
echo [inject] Discord fechado automaticamente>> "%LOG%"
exit /b 0

:marcar_se_aberto
call :exe_do_apelido %1
if not defined EXE_APELIDO exit /b 0
tasklist /fi "imagename eq %EXE_APELIDO%" 2>nul | find /i "%EXE_APELIDO%" >nul && set "DISCORD_ABERTO=1"
exit /b 0

:matar_apelido
call :exe_do_apelido %1
if defined EXE_APELIDO taskkill /f /t /im %EXE_APELIDO% >nul 2>nul
exit /b 0

REM Descobre quais clientes de computador existem na maquina e numera para o
REM menu. O que caracteriza uma instalacao de verdade, e nao sobra de
REM desinstalacao, e uma pasta app-<versao> com resources dentro.
:listar_clientes
set "TOTAL_CLIENTES=0"
set "CLIENTES_ALVO="
call :ver_cliente Discord stable "Discord"
call :ver_cliente DiscordPTB ptb "Discord PTB"
call :ver_cliente DiscordCanary canary "Discord Canary"
call :ver_cliente DiscordDevelopment dev "Discord Development"
if not "%TOTAL_CLIENTES%"=="0" echo [inject] %TOTAL_CLIENTES% cliente(s) encontrado(s)>> "%LOG%"
exit /b 0

:ver_cliente
set "ACHOU="
for /d %%d in ("%LOCALAPPDATA%\%~1\app-*") do if exist "%%d\resources" set "ACHOU=1"
if not defined ACHOU exit /b 0
set /a TOTAL_CLIENTES+=1
set "CLIENTE_!TOTAL_CLIENTES!=%~2"
set "CLIENTE_!TOTAL_CLIENTES!_PASTA=%~1"
set "CLIENTE_!TOTAL_CLIENTES!_NOME=%~3"
exit /b 0

REM Mesmo formato da escolha de base: lista numerada, Enter repete a ultima
REM resposta valida, e "Todos" so aparece quando ha mais de um Discord.
:escolher_discord
set "DISCORD_ANTERIOR="
if exist "%FERRAMENTAS%\discord.txt" set /p DISCORD_ANTERIOR=<"%FERRAMENTAS%\discord.txt"
set "OPCAO_TODOS="
if %TOTAL_CLIENTES% GEQ 2 set /a OPCAO_TODOS=%TOTAL_CLIENTES%+1

echo.
echo         Discord encontrado nesta maquina:
echo.
set "I=1"
:mostrar_clientes
if %I% GTR %TOTAL_CLIENTES% goto fim_mostrar_clientes
echo         !I! - !CLIENTE_%I%_NOME!
set /a I+=1
goto mostrar_clientes
:fim_mostrar_clientes
if defined OPCAO_TODOS echo         %OPCAO_TODOS% - Todos

set "ANTERIOR_VALIDO="
set "ROTULO_ANTERIOR="
if /i "%DISCORD_ANTERIOR%"=="todos" if defined OPCAO_TODOS (
    set "ANTERIOR_VALIDO=1"
    set "ROTULO_ANTERIOR=Todos"
)
set "I=1"
:checar_anterior
if %I% GTR %TOTAL_CLIENTES% goto fim_checar_anterior
if /i "!CLIENTE_%I%!"=="%DISCORD_ANTERIOR%" (
    set "ANTERIOR_VALIDO=1"
    set "ROTULO_ANTERIOR=!CLIENTE_%I%_NOME!"
)
set /a I+=1
goto checar_anterior
:fim_checar_anterior
echo.
if defined ANTERIOR_VALIDO echo         Da ultima vez voce usou !ROTULO_ANTERIOR!. Enter mantem essa.
set "ESCOLHA_DISCORD="
echo.
set /p "ESCOLHA_DISCORD=Digite o numero e pressione Enter: "

if "%ESCOLHA_DISCORD%"=="" goto discord_usar_anterior
if defined OPCAO_TODOS if "%ESCOLHA_DISCORD%"=="%OPCAO_TODOS%" goto discord_todos
set "I=1"
:bater_numero
if %I% GTR %TOTAL_CLIENTES% goto discord_invalido
if "%ESCOLHA_DISCORD%"=="%I%" (
    set "CLIENTES_ALVO=!CLIENTE_%I%!"
    set "ESCOLHA_GRAVAR=!CLIENTE_%I%!"
    set "ROTULO_ESCOLHA=!CLIENTE_%I%_NOME!"
    goto discord_escolhido
)
set /a I+=1
goto bater_numero

:discord_usar_anterior
if not defined ANTERIOR_VALIDO goto discord_invalido
if /i "%DISCORD_ANTERIOR%"=="todos" goto discord_todos
set "CLIENTES_ALVO=%DISCORD_ANTERIOR%"
set "ESCOLHA_GRAVAR=%DISCORD_ANTERIOR%"
set "ROTULO_ESCOLHA=%ROTULO_ANTERIOR%"
goto discord_escolhido

:discord_todos
set "CLIENTES_ALVO="
set "I=1"
:juntar_todos
if %I% GTR %TOTAL_CLIENTES% goto juntos
set "CLIENTES_ALVO=!CLIENTES_ALVO! !CLIENTE_%I%!"
set /a I+=1
goto juntar_todos
:juntos
set "ESCOLHA_GRAVAR=todos"
set "ROTULO_ESCOLHA=Todos"
goto discord_escolhido

:discord_invalido
echo   [ERRO] Opcao invalida. Rode o script de novo e digite um dos numeros da lista.
exit /b 1

:discord_escolhido
echo %ESCOLHA_GRAVAR%> "%FERRAMENTAS%\discord.txt"
echo         Discord escolhido: !ROTULO_ESCOLHA!
echo [inject] escolhido %ESCOLHA_GRAVAR%>> "%LOG%"
exit /b 0

:exe_do_apelido
set "EXE_APELIDO="
if /i "%~1"=="stable" set "EXE_APELIDO=Discord.exe"
if /i "%~1"=="ptb" set "EXE_APELIDO=DiscordPTB.exe"
if /i "%~1"=="canary" set "EXE_APELIDO=DiscordCanary.exe"
if /i "%~1"=="dev" set "EXE_APELIDO=DiscordDevelopment.exe"
exit /b 0

:pasta_do_apelido
set "PASTA_APELIDO="
if /i "%~1"=="stable" set "PASTA_APELIDO=Discord"
if /i "%~1"=="ptb" set "PASTA_APELIDO=DiscordPTB"
if /i "%~1"=="canary" set "PASTA_APELIDO=DiscordCanary"
if /i "%~1"=="dev" set "PASTA_APELIDO=DiscordDevelopment"
exit /b 0

REM Roda o injetor para um cliente so. O Development e apontado pelo caminho
REM porque o injetor conhece apenas stable, ptb e canary como nome de branch.
:injetar_um
set "DESTINO=-branch %1"
if /i "%1"=="dev" set "DESTINO=-location "%LOCALAPPDATA%\DiscordDevelopment""
echo         Aplicando em %1...
set "LOG_INJ=%TMPD%\inject_%1.log"
REM O runInstaller.mjs engole o codigo de saida do exe. Sem gravar o log, um
REM "Failed!" vira silencio e a conferencia no disco pega patch velho.
call "%EXE_DO_NODE%" scripts\runInstaller.mjs -- --install %DESTINO% > "%LOG_INJ%" 2>&1
type "%LOG_INJ%"
type "%LOG_INJ%" >> "%LOG%"
REM Sem "!" nas strings: EnableDelayedExpansion come o ponto de exclamacao
REM e o findstr passa a tratar "went" e "wrong" como nome de arquivo.
findstr /i /c:"Failed" /c:"went wrong" "%LOG_INJ%" >nul && set "INJETAR_FALHOU=1"
exit /b 0

REM Descobre a pasta app-* mais nova do cliente, no mesmo criterio do injetor
REM oficial (ordem alfabetica do nome). "pronto" = tem app.asar ou _app.asar.
REM "incompleto" = a pasta mais nova existe mas o asar ainda nao chegou.
:ler_estado_app
call :pasta_do_apelido %1
set "ESTADO_APP=ausente"
set "VERSAO_APP="
set "DIR_DO_APP="
if not defined PASTA_APELIDO exit /b 0
for /d %%d in ("%LOCALAPPDATA%\!PASTA_APELIDO!\app-*") do (
    set "DIR_DO_APP=%%d"
    set "VERSAO_APP=%%~nxd"
    set "ESTADO_APP=incompleto"
    if exist "%%d\resources\app.asar" set "ESTADO_APP=pronto"
    if exist "%%d\resources\_app.asar" set "ESTADO_APP=pronto"
)
if not defined DIR_DO_APP set "ESTADO_APP=ausente"
exit /b 0

:esperar_asar
set "ASAR_FALHOU="
for %%a in (%CLIENTES_ALVO%) do call :esperar_asar_um %%a
if defined ASAR_FALHOU exit /b 1
exit /b 0

:esperar_asar_um
call :ler_estado_app %1
if /i not "!ESTADO_APP!"=="incompleto" exit /b 0
echo         A pasta !VERSAO_APP! ainda nao tem app.asar.
echo         Esperando a atualizacao do Discord terminar...
timeout /t 8 /nobreak >nul 2>nul
call :ler_estado_app %1
if /i "!ESTADO_APP!"=="incompleto" call :remover_app_incompleta %1
if /i not "!ESTADO_APP!"=="incompleto" exit /b 0
echo.
echo   [ERRO] O Discord escolhido esta no meio de uma atualizacao.
echo          Pasta incompleta: !DIR_DO_APP!
echo          O injetor sempre patcheia a app-* mais nova. Sem o
echo          app.asar nessa pasta ele tenta um rename e falha com
echo          "The system cannot find the file specified".
echo.
echo          O que fazer, nesta ordem:
echo            1. Abra o Discord e espere a janela normal aparecer.
echo               Isso termina de copiar o app.asar.
echo            2. Feche por completo, inclusive o icone na bandeja.
echo            3. Rode o start.bat de novo. O build ja esta pronto,
echo               ele so vai repetir o patch.
echo          Se o Discord nao abrir, apague so essa pasta incompleta
echo          !VERSAO_APP! - nao apague as app-* mais antigas - e abra
echo          o Discord de novo para ele voltar a versao anterior.
echo [inject] asar ausente em !DIR_DO_APP!>> "%LOG%"
set "ASAR_FALHOU=1"
exit /b 0

REM Atualizacao pela metade: a pasta mais nova tem resources vazio, mas a
REM anterior ainda tem o asar. O injetor oficial escolhe a mais nova pelo nome,
REM entao deixar a incompleta no disco garante o erro de rename. Remover so
REM essa pasta faz o patch cair na versao que o Discord ainda consegue abrir.
:remover_app_incompleta
call :pasta_do_apelido %1
set "TEM_PRONTA="
for /d %%d in ("%LOCALAPPDATA%\!PASTA_APELIDO!\app-*") do (
    if /i not "%%~nxd"=="!VERSAO_APP!" (
        if exist "%%d\resources\app.asar" set "TEM_PRONTA=1"
        if exist "%%d\resources\_app.asar" set "TEM_PRONTA=1"
    )
)
if not defined TEM_PRONTA exit /b 0
if not defined DIR_DO_APP exit /b 0
echo         Removendo a pasta incompleta !VERSAO_APP!, o Discord ainda
echo         consegue usar a versao anterior.
echo [inject] removendo incompleta !DIR_DO_APP!>> "%LOG%"
rmdir /s /q "!DIR_DO_APP!" >nul 2>nul
if exist "!DIR_DO_APP!" (
    echo         Nao consegui apagar !DIR_DO_APP!. Feche o Discord pela
    echo         bandeja e tente de novo.
    exit /b 0
)
call :ler_estado_app %1
if /i "!ESTADO_APP!"=="pronto" echo         Versao pronta para o patch: !VERSAO_APP!
exit /b 0

REM Devolve o Discord ao app.asar original em cada pasta app-* do cliente.
REM _app.asar e o Discord de fabrica; app.asar pequeno e o injetor (Equicord,
REM Vencord, BetterDiscord no mesmo formato). Sem isso, trocar de base deixa
REM um require para _build\Equicord\dist\desktop e o Discord nem abre.
:desfazer_patches_antigos
set "DESFAZER_FALHOU="
set "ACHOU_PATCH_ANTIGO="
for %%a in (%CLIENTES_ALVO%) do (
    call :pasta_do_apelido %%a
    for /d %%d in ("%LOCALAPPDATA%\!PASTA_APELIDO!\app-*") do (
        if exist "%%d\resources\_app.asar" (
            set "ACHOU_PATCH_ANTIGO=1"
            call :restaurar_uma_versao "%%d\resources"
        )
    )
)
if defined DESFAZER_FALHOU (
    echo.
    echo   [ERRO] Nao consegui tirar o patch antigo. Feche o Discord pela
    echo          bandeja, inclusive a janela de erro em vermelho, e rode
    echo          o start.bat de novo.
    echo [inject] desfazer patch antigo falhou>> "%LOG%"
    exit /b 1
)
if defined ACHOU_PATCH_ANTIGO (
    echo         Patch antigo removido. O Discord original foi restaurado.
    echo [inject] patch antigo desfeito>> "%LOG%"
) else (
    echo         Nenhum patch antigo encontrado, seguindo para a injecao.
)
exit /b 0

:restaurar_uma_versao
set "RES_RESTAURAR=%~1"
if not exist "!RES_RESTAURAR!\_app.asar" exit /b 0
set "DE_ONDE=mod desconhecido"
findstr /c:"Vencord" "!RES_RESTAURAR!\app.asar" >nul 2>nul && set "DE_ONDE=Vencord"
findstr /c:"Equicord" "!RES_RESTAURAR!\app.asar" >nul 2>nul && set "DE_ONDE=Equicord"
echo         Tirando !DE_ONDE! de !RES_RESTAURAR!
echo [inject] restaurando !RES_RESTAURAR! (!DE_ONDE!)>> "%LOG%"
if exist "!RES_RESTAURAR!\app.asar" del /f /q "!RES_RESTAURAR!\app.asar" >nul 2>nul
if exist "!RES_RESTAURAR!\app.asar.tmp" del /f /q "!RES_RESTAURAR!\app.asar.tmp" >nul 2>nul
if exist "!RES_RESTAURAR!\app" rmdir /s /q "!RES_RESTAURAR!\app" >nul 2>nul
if exist "!RES_RESTAURAR!\app.asar" (
    echo         Nao consegui apagar o injetor antigo em !RES_RESTAURAR!\app.asar
    set "DESFAZER_FALHOU=1"
    exit /b 1
)
move /y "!RES_RESTAURAR!\_app.asar" "!RES_RESTAURAR!\app.asar" >nul 2>nul
if exist "!RES_RESTAURAR!\_app.asar" (
    echo         Nao consegui devolver o app.asar original em !RES_RESTAURAR!
    set "DESFAZER_FALHOU=1"
    exit /b 1
)
if not exist "!RES_RESTAURAR!\app.asar" (
    echo         O app.asar original nao apareceu em !RES_RESTAURAR!
    set "DESFAZER_FALHOU=1"
    exit /b 1
)
exit /b 0

REM Conferencia da injecao, feita em duas camadas porque o injetor sempre sai
REM com codigo zero. A primeira olha a estrutura: o patch renomeia o app.asar
REM original para _app.asar e grava um app.asar minusculo no lugar, e versoes
REM antigas do injetor criavam uma pasta resources\app. Qualquer um dos dois
REM significa Discord modificado. A segunda camada le esse app.asar novo, que
REM contem so um require para a pasta dist, e confirma que o require aponta
REM para este build e nao para outra instalacao.
:conferir_patch
set "PATCH_OK="
set "PATCH_ONDE="
set "PATCH_DESTE_BUILD="
if not defined CLIENTES_ALVO exit /b 0
REM So a pasta app-* mais nova conta. Versao antiga com _app.asar de um Equicord
REM ou Vencord anterior nao e o patch que o Discord vai carregar.
for %%a in (%CLIENTES_ALVO%) do (
    call :ler_estado_app %%a
    set "ESTE_PATCHADO="
    if defined DIR_DO_APP (
        if exist "!DIR_DO_APP!\resources\_app.asar" set "ESTE_PATCHADO=1"
        if exist "!DIR_DO_APP!\resources\app\package.json" set "ESTE_PATCHADO=1"
    )
    if defined ESTE_PATCHADO (
        set "PATCH_OK=1"
        set "PATCH_ONDE=!PATCH_ONDE! !PASTA_APELIDO!"
        call :asar_aponta_para_este "!DIR_DO_APP!\resources\app.asar"
        if /i "!ASAR_DESTE!"=="sim" set "PATCH_DESTE_BUILD=1"
    )
)
exit /b 0

:asar_aponta_para_este
set "ASAR_DESTE=nao"
if not exist "%~1" exit /b 0
if not defined PS_EXE exit /b 0
REM Dentro do arquivo o caminho aparece com as barras duplicadas, porque e
REM codigo JavaScript, por isso a leitura desfaz a duplicacao antes de comparar.
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "$alvo = ('%BASE_DIR%\dist').ToLower(); $r = 'nao'; try { if ([IO.File]::ReadAllText('%~1').Replace('\\', '\').ToLower().Contains($alvo)) { $r = 'sim' } } catch { }; $r" > "%TMPD%\asar_aponta.txt" 2>nul
if exist "%TMPD%\asar_aponta.txt" set /p "ASAR_DESTE="<"%TMPD%\asar_aponta.txt"
del "%TMPD%\asar_aponta.txt" >nul 2>nul
if /i not "!ASAR_DESTE!"=="sim" set "ASAR_DESTE=nao"
exit /b 0


REM ============================================================================
REM  PASSOS FINAIS
REM  O reinicio completo e obrigatorio: a proxy do ANPDown e aplicada pelo
REM  processo principal do Electron antes de a janela do Discord existir.
REM ============================================================================
:mostrar_passos_finais
echo.
echo   ------------------------------------------------------------
echo     Falta so isto, nesta ordem
echo   ------------------------------------------------------------
echo     1. Abra o Discord.
echo     2. Va em Configuracoes, %BASE_NOME%, Plugins.
echo     3. Ative o plugin "ANPDown".
echo     4. Feche o Discord por completo, inclusive o icone na bandeja do
echo        sistema perto do relogio, e abra de novo. Esse reinicio e o
echo        que liga a proxy no boot do app.
echo     5. Entre num canal de voz e use Go Live ou camera.
echo.
echo     As opcoes padrao ja funcionam: proxies gratuitas, paises de ping
echo     baixo e coleta automatica a cada 40 minutos. Para usar proxies
echo     proprias ou Tor, abra a engrenagem do plugin.
echo.
echo     Rodar o start.bat de novo atualiza tudo e reaproveita o que ja
echo     esta baixado. Para remover o patch do Discord, rode
echo     "pnpm uninject" dentro de _build\%BASE_NOME%
exit /b 0


REM ============================================================================
REM  UTILITARIOS
REM ============================================================================

REM Download com repeticao. %1 = URL, %2 = arquivo de destino.
REM Tenta o curl, que existe no Windows 10 1803 e mais novos, e cai no
REM PowerShell quando ele nao esta disponivel ou falha.
:baixar
set "URL_BAIXAR=%~1"
set "DEST_BAIXAR=%~2"
if exist "%DEST_BAIXAR%" del /f /q "%DEST_BAIXAR%" >nul 2>nul
if not defined TEM_CURL goto baixar_por_powershell

curl.exe -L --fail --silent --show-error --retry 3 --retry-delay 2 --connect-timeout 25 -o "%DEST_BAIXAR%" "%URL_BAIXAR%"
if not errorlevel 1 goto baixar_conferir
echo         O curl nao conseguiu. Tentando pelo PowerShell...

:baixar_por_powershell
if not defined PS_EXE exit /b 1
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}; Invoke-WebRequest -Uri '%URL_BAIXAR%' -OutFile '%DEST_BAIXAR%' -UseBasicParsing" 2>>"%LOG%"
if errorlevel 1 exit /b 1

:baixar_conferir
if not exist "%DEST_BAIXAR%" exit /b 1
exit /b 0

REM Extracao de zip. %1 = zip, %2 = pasta de destino.
REM Usa o tar embutido no Windows e cai no PowerShell quando ele nao existe ou
REM nao produz nada.
REM
REM O sucesso e medido pelo que apareceu na pasta, nao pelo codigo de saida do
REM tar: ele nao sabe criar link simbolico no Windows e termina com erro por
REM causa deles mesmo tendo extraido todo o resto. O repositorio do Equicord,
REM por exemplo, tem tres documentos que sao links. Quem chama esta rotina
REM sempre confere depois o arquivo que realmente importa, node.exe ou
REM package.json, entao uma extracao incompleta de verdade nao passa batido.
:extrair
set "ZIP_EX=%~1"
set "DIR_EX=%~2"
if not exist "%DIR_EX%" mkdir "%DIR_EX%" >nul 2>nul
if not defined TEM_TAR goto extrair_por_powershell

tar.exe -xf "%ZIP_EX%" -C "%DIR_EX%" 2>>"%LOG%"
call :pasta_tem_conteudo "%DIR_EX%"
if not errorlevel 1 exit /b 0
echo         O tar nao conseguiu. Tentando pelo PowerShell, que e mais lento...

:extrair_por_powershell
if not defined PS_EXE exit /b 1
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; Expand-Archive -LiteralPath '%ZIP_EX%' -DestinationPath '%DIR_EX%' -Force" 2>>"%LOG%"
if errorlevel 1 exit /b 1
call :pasta_tem_conteudo "%DIR_EX%"
exit /b %errorlevel%

REM Responde 0 quando a pasta existe e tem pelo menos uma entrada dentro.
:pasta_tem_conteudo
for /f "delims=" %%x in ('dir /b "%~1" 2^>nul') do exit /b 0
exit /b 1

REM Aviso de espaco livre. O node_modules das bases somado ao cache do pnpm
REM passa de 1 GB, e um build que morre por disco cheio confunde muito.
:checar_espaco
if not defined PS_EXE exit /b 0
set "GB_LIVRE="
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; [int]((Get-PSDrive ('%RAIZ%'[0])).Free / 1GB)" > "%TMPD%\espaco.txt" 2>nul
if errorlevel 1 exit /b 0
set /p GB_LIVRE=<"%TMPD%\espaco.txt"
if not defined GB_LIVRE exit /b 0
if %GB_LIVRE% GEQ 3 exit /b 0
echo   [AVISO] Ha cerca de %GB_LIVRE% GB livres neste disco. O build precisa de
echo           aproximadamente 2 GB entre dependencias e cache do pnpm.
echo.
exit /b 0
