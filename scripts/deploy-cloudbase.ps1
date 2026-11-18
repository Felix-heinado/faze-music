param(
    [Parameter(Mandatory=$true)][string]$EnvironmentId,
    [string]$Region = 'ap-shanghai'
)
$ErrorActionPreference = 'Stop'
if ($Region -ne 'ap-shanghai') { throw '当前 CloudBase CLI 云托管仅支持上海地域，请使用上海环境。' }
$projectDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Push-Location $projectDirectory
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw '前端构建失败' }
    tcb cloudrun deploy -e $EnvironmentId -r $Region -s faze-music --source $projectDirectory --port 8080 --min-num 0 --max-num 1 --open-access-types PUBLIC --wait
    if ($LASTEXITCODE -ne 0) { throw 'CloudBase 部署未完成，请查看上面的错误信息' }
} finally { Pop-Location }
