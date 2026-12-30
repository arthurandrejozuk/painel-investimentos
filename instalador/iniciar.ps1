# Prepara e abre o painel. Tudo fica dentro da pasta do projeto: não pede
# administrador e não altera nada no resto do computador.
param([string]$OrigemNode = 'https://nodejs.org/dist/latest-v24.x')

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # A barra de progresso deixa o download muito lento.
$pasta = Split-Path -Parent $PSScriptRoot
$nodeLocal = Join-Path $pasta '.node'
Set-Location -LiteralPath $pasta

function Test-Node {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return $false }
  if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { return $false }
  $versao = (& node --version) -replace '^v', ''
  return [version]($versao -replace '-.*$', '') -ge [version]'22.18.0'
}

# Direto pelo .NET: o Get-FileHash falha quando este script é aberto pelo PowerShell 7.
function Get-Soma($arquivo) {
  $sha = [Security.Cryptography.SHA256]::Create()
  $fluxo = [IO.File]::OpenRead($arquivo)
  try { return -join ($sha.ComputeHash($fluxo) | ForEach-Object { $_.ToString('x2') }) }
  finally { $fluxo.Dispose(); $sha.Dispose() }
}

function Install-NodeLocal {
  Write-Host 'Baixando o Node.js, que faz o painel funcionar (só na primeira vez)...'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $tipo = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
  $temporaria = Join-Path $pasta '.node-baixando'
  if (Test-Path -LiteralPath $temporaria) { Remove-Item -LiteralPath $temporaria -Recurse -Force }
  New-Item -ItemType Directory -Path $temporaria | Out-Null
  try {
    $lista = Join-Path $temporaria 'somas.txt'
    Invoke-WebRequest -UseBasicParsing "$OrigemNode/SHASUMS256.txt" -OutFile $lista
    $achado = Select-String -LiteralPath $lista -Pattern "^([0-9a-f]{64})\s+(node-v[\d.]+-win-$tipo\.zip)$" | Select-Object -First 1
    if (-not $achado) { throw 'O site do Node.js não listou uma versão para este Windows.' }
    $soma = $achado.Matches[0].Groups[1].Value
    $nome = $achado.Matches[0].Groups[2].Value
    $zip = Join-Path $temporaria $nome
    Invoke-WebRequest -UseBasicParsing "$OrigemNode/$nome" -OutFile $zip
    # Confere se o arquivo é exatamente o que o site do Node.js publicou.
    if ((Get-Soma $zip) -ne $soma) {
      throw 'O download do Node.js veio corrompido. Tente de novo.'
    }
    Write-Host 'Extraindo...'
    & "$env:SystemRoot\System32\tar.exe" -xf $zip -C $temporaria
    if ($LASTEXITCODE -ne 0) { throw 'Não foi possível extrair o Node.js.' }
    Move-Item -LiteralPath (Join-Path $temporaria ($nome -replace '\.zip$', '')) -Destination $nodeLocal
  } finally {
    Remove-Item -LiteralPath $temporaria -Recurse -Force -ErrorAction SilentlyContinue
  }
}

try {
  if (Test-Path -LiteralPath (Join-Path $nodeLocal 'node.exe')) { $env:Path = "$nodeLocal;$env:Path" }
  if (-not (Test-Node)) {
    if (Test-Path -LiteralPath $nodeLocal) { Remove-Item -LiteralPath $nodeLocal -Recurse -Force }
    Install-NodeLocal
    $env:Path = "$nodeLocal;$env:Path"
    if (-not (Test-Node)) { throw 'O Node.js baixado não funcionou neste computador.' }
  }

  # Reinstala só quando a lista de componentes muda, como depois de uma atualização.
  $feito = Join-Path $pasta 'node_modules\.package-lock.json'
  $trava = Join-Path $pasta 'package-lock.json'
  if (-not (Test-Path -LiteralPath $feito) -or
      (Get-Item -LiteralPath $trava).LastWriteTime -gt (Get-Item -LiteralPath $feito).LastWriteTime) {
    Write-Host 'Preparando o painel (só na primeira vez)...'
    & npm.cmd ci --no-audit --no-fund --loglevel=error
    if ($LASTEXITCODE -ne 0) { throw 'Não foi possível baixar os componentes. Confira a internet e tente de novo.' }
    (Get-Item -LiteralPath $feito).LastWriteTime = Get-Date
  }

  & npm.cmd start --silent
  if ($LASTEXITCODE -ne 0) { throw 'O painel parou com um erro. Veja a mensagem acima.' }
} catch {
  Write-Host ''
  Write-Host "Não deu certo: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
