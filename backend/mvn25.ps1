# Use JDK 25 for this invocation only. Forward Maven options unchanged.
$ErrorActionPreference = 'Stop'
$previousHome = $env:JAVA_HOME
$homes = @($env:JAVA_HOME_25, $env:JAVA_HOME)
foreach ($root in @("$env:ProgramFiles\Java", "$env:USERPROFILE\.jdks")) {
    if (Test-Path -LiteralPath $root) {
        $homes += Get-ChildItem -LiteralPath $root -Directory |
            Sort-Object Name -Descending | Select-Object -ExpandProperty FullName
    }
}
$jdk = $homes | Where-Object {
    $_ -and (Test-Path -LiteralPath "$_\bin\javac.exe") -and
        (Select-String -LiteralPath "$_\release" -Pattern '^JAVA_VERSION="25[."]' -Quiet)
} | Select-Object -First 1
if (-not $jdk) { throw 'Set JAVA_HOME_25 to a JDK 25 installation directory.' }

Push-Location -LiteralPath $PSScriptRoot
try {
    $env:JAVA_HOME = $jdk
    if (Get-Command mvn.cmd -ErrorAction SilentlyContinue) {
        & mvn.cmd @args
    } else {
        & .\mvnw.cmd @args
    }
    $result = $LASTEXITCODE
} finally {
    $env:JAVA_HOME = $previousHome
    Pop-Location
}
exit $result
