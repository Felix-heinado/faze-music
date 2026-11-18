param([Parameter(Mandatory=$true)][string]$EnvironmentId)
$ErrorActionPreference = 'Stop'
$projectDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$functionDirectory = Join-Path $projectDirectory '.cloudbase-function'
New-Item -ItemType Directory -Force -Path $functionDirectory | Out-Null
Copy-Item -LiteralPath (Join-Path $projectDirectory 'server') -Destination $functionDirectory -Recurse -Force
Copy-Item -LiteralPath (Join-Path $projectDirectory 'dist') -Destination $functionDirectory -Recurse -Force
Copy-Item -LiteralPath (Join-Path $projectDirectory 'LICENSE') -Destination $functionDirectory -Force
Copy-Item -LiteralPath (Join-Path $projectDirectory 'THIRD_PARTY_NOTICES.md') -Destination $functionDirectory -Force
$package = @{
  name = 'faze-music-cloud-function'; version = (Get-Content -LiteralPath (Join-Path $projectDirectory 'package.json') -Raw | ConvertFrom-Json).version; private = $true
  dependencies = @{ '@neteasecloudmusicapienhanced/api' = '4.41.1'; express = '5.3.0'; 'express-fileupload' = '1.5.2' }
}
$package | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $functionDirectory 'package.json') -Encoding utf8
$bootstrap = "#!/bin/bash`nexport PORT=9000`nexec /var/lang/node24/bin/node server/index.cjs`n"
[IO.File]::WriteAllText((Join-Path $functionDirectory 'scf_bootstrap'), $bootstrap, [Text.UTF8Encoding]::new($false))
$config = @{
  envId = $EnvironmentId; region = 'ap-shanghai'
  functions = @(@{
    name = 'faze-music-web'; dir = '.cloudbase-function'; type = 'HTTP'; runtime = 'Nodejs24.11'
    handler = 'index.main'; timeout = 60; memorySize = 256
    installDependency = $false; public = $true; gatewayPath = '/'; ignore = @('.git')
  })
}
$config | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $projectDirectory 'cloudbaserc.json') -Encoding utf8
Push-Location $functionDirectory
try {
  npm install --omit=dev --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw '云函数依赖安装失败' }
} finally { Pop-Location }
Write-Output "Cloud function prepared: $functionDirectory"
