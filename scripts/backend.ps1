[CmdletBinding()]
param(
    [ValidateSet('run','build')][string]$Action = 'run',
    [ValidateRange(1024,65535)][int]$DbPort = 3306,
    [ValidateRange(1024,65535)][int]$ApiPort = 8080,
    [string]$JavaHome,
    [string]$Maven
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (!$JavaHome) {
    $candidates = @($env:JAVA_HOME) + @(
        Get-ChildItem -LiteralPath (Join-Path $root '.local/toolchains') -Directory -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -like '*jdk*' } | Select-Object -ExpandProperty FullName
    ) + @('C:/Program Files/Java/jdk-21','C:/Program Files/Java/jdk-22')
    foreach ($candidate in $candidates) {
        if (!$candidate) { continue }
        $checkJava = Join-Path $candidate 'bin/java.exe'
        if (Test-Path -LiteralPath $checkJava) {
            $version = & $checkJava -version 2>&1 | ForEach-Object { "$_" } | Select-Object -First 1
            if ($version -match 'version "(2[1-9]|[3-9][0-9])\.') { $JavaHome = $candidate; break }
        }
    }
}
if (!$JavaHome) { throw '请设置 JAVA_HOME 或传入 -JavaHome，指向 Java 21 或兼容的更高版本 JDK。' }
if (!$Maven) {
    $mavenCandidates = @(
        Get-ChildItem -LiteralPath (Join-Path $root '.local/toolchains') -Directory -Filter 'apache-maven-*' -ErrorAction SilentlyContinue |
            ForEach-Object { Join-Path $_.FullName 'bin/mvn.cmd' }
    )
    $inPath = Get-Command mvn.cmd -ErrorAction SilentlyContinue
    if ($inPath) { $mavenCandidates += $inPath.Source }
    if ($env:USERPROFILE) {
        $wrapperCache = Join-Path $env:USERPROFILE '.m2/wrapper/dists'
        $mavenCandidates += @(Get-ChildItem -LiteralPath $wrapperCache -Recurse -Filter mvn.cmd -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty FullName)
    }
    $Maven = $mavenCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}
$env:JAVA_HOME = $JavaHome
$env:CHARITY_JDBC_URL = "jdbc:mysql://127.0.0.1:$DbPort/charity?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&sslMode=DISABLED&allowPublicKeyRetrieval=true"
$env:PORT = "$ApiPort"
$pom = Join-Path $root 'services/backend/pom.xml'
$jar = Join-Path $root 'services/backend/target/charity-backend-0.1.0-SNAPSHOT-boot.jar'
if ($Action -eq 'build' -or !(Test-Path -LiteralPath $jar)) {
    if (!$Maven) { throw '请安装 Maven 3.9+，或用 -Maven 指明 mvn.cmd 的位置。' }
    $cache = Join-Path $root '.local/maven-repo'
    & $Maven -B -ntp "-Dmaven.repo.local=$cache" -f $pom package
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
if ($Action -eq 'run') {
    & (Join-Path $JavaHome 'bin/java.exe') -jar $jar --spring.profiles.active=local
    exit $LASTEXITCODE
}
