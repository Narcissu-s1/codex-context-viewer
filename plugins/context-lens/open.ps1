$ErrorActionPreference = 'Stop'
$address = 'http://127.0.0.1:8769'

function Test-LensServer {
    try {
        $reply = Invoke-WebRequest -Uri "$address/health" -UseBasicParsing -TimeoutSec 1
        return $reply.Content -eq 'context-lens' -or [Text.Encoding]::UTF8.GetString($reply.Content) -eq 'context-lens'
    } catch {
        return $false
    }
}

if (-not (Test-LensServer)) {
    $node = (Get-Command node.exe).Source
    $server = Start-Process -FilePath $node -WorkingDirectory $PSScriptRoot -ArgumentList 'web.mjs' -WindowStyle Hidden -PassThru
    for ($attempt = 0; $attempt -lt 12; $attempt++) {
        Start-Sleep -Milliseconds 250
        if (Test-LensServer) { break }
        if ($server.HasExited) { break }
    }
    if (-not (Test-LensServer)) { throw 'Codex Context viewer failed to start. Run node web.mjs in the plugin folder for details.' }
}
Start-Process -FilePath $address

