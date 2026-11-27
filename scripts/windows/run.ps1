param([switch]$Stop,[int]$Port=18088,[int]$DbPort=44785)
$ErrorActionPreference='Stop'
$bundle=$PSScriptRoot
$root=Join-Path $env:LOCALAPPDATA 'LinkCharity/data'
New-Item -ItemType Directory -Path $root -Force | Out-Null
$work=$root.Replace('\','/')
$data="$work/mysql"
$config="$work/settings.xml"
$state="$work/processes.json"
$init="$work/initialize.sql"
$mysql=Join-Path $bundle 'mysql/bin'
$java=Join-Path $bundle 'java/bin/java.exe'
$jar=Join-Path $bundle 'app.jar'
function Plain($secret) { [Net.NetworkCredential]::new('',$secret).Password }
function New-Secret {
    ConvertTo-SecureString ([Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))) -AsPlainText -Force
}
function Invoke-MySql($binary,$password,[string[]]$options) {
    $before=$env:MYSQL_PWD
    try {
        $env:MYSQL_PWD=Plain $password
        & "$mysql/$binary.exe" --no-defaults --protocol=TCP -h 127.0.0.1 -P $DbPort @options
    } finally { $env:MYSQL_PWD=$before }
}
function Get-RecordedProcess($record) {
    if (!$record) { return }
    $p=Get-Process -Id $record.id -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -eq $record.name -and $p.StartTime.ToUniversalTime().Ticks -eq $record.started) { $p }
}
function Describe($p) {
    @{id=$p.Id;name=$p.ProcessName;started=$p.StartTime.ToUniversalTime().Ticks}
}
function Test-Health($origin) {
    try { (Invoke-RestMethod "$origin/api/v1/health" -NoProxy -TimeoutSec 2).status -eq 'UP' }
    catch { $false }
}

if (Test-Path -LiteralPath $state) {
    $old=Get-Content -LiteralPath $state -Raw | ConvertFrom-Json
    $db=Get-RecordedProcess $old.db
    $app=Get-RecordedProcess $old.app
    if ($db -or $app) { $Port=$old.port; $DbPort=$old.dbPort }
}
$url="http://127.0.0.1:$Port"
if ($Stop) {
    if ($app) { Stop-Process -Id $app.Id }
    if ($db) { Invoke-MySql mysqladmin (Import-Clixml -LiteralPath $config).root @('-u','root','shutdown') }
    return
}
if ($app -and $db -and (Test-Health $url)) { Start-Process "$url/"; return }
if ($app) { Stop-Process -Id $app.Id }
foreach($number in @($Port)+@(if(!$db){$DbPort})) {
    $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$number)
    try { $listener.Start() } finally { $listener.Stop() }
}
New-Item -ItemType Directory -Path $work -Force | Out-Null
if (!(Test-Path -LiteralPath "$data/mysql")) {
    $secrets=@{root=(New-Secret);app=(New-Secret);signing=(New-Secret)}
    $secrets | Export-Clixml -LiteralPath $config
    @(
        "ALTER USER 'root'@'localhost' IDENTIFIED BY '$(Plain $secrets.root)';"
        'CREATE DATABASE IF NOT EXISTS charity CHARACTER SET utf8mb4;'
        "CREATE USER IF NOT EXISTS 'charity'@'127.0.0.1' IDENTIFIED BY '$(Plain $secrets.app)';"
        "GRANT ALL ON charity.* TO 'charity'@'127.0.0.1';"
    ) | Set-Content -LiteralPath $init -Encoding ascii
    & "$mysql/mysqld.exe" --no-defaults --initialize-insecure "--datadir=$data" "--log-error=$work/mysql-setup.log"
    if ($LASTEXITCODE -ne 0) { throw 'MySQL initialization failed.' }
} else { $secrets=Import-Clixml -LiteralPath $config }

$startedDb=$false
$app=$null
try {
    if (!$db) {
        $dbOptions=@('--no-defaults',"--datadir=$data","--port=$DbPort",'--bind-address=127.0.0.1',
            '--mysqlx=OFF','--character-set-server=utf8mb4',"--log-error=$work/mysql.log")
        if (Test-Path -LiteralPath $init) { $dbOptions+="--init-file=$init" }
        $db=Start-Process -FilePath "$mysql/mysqld.exe" -ArgumentList $dbOptions -WorkingDirectory $work -WindowStyle Hidden -PassThru
        $startedDb=$true
    }
    $ready=$false
    for($attempt=0;$attempt -lt 35;$attempt++) {
        if ($db.HasExited) { break }
        Invoke-MySql mysql $secrets.app @('-u','charity','-D','charity','-N','-e','SELECT 1') 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready=$true; break }
        Start-Sleep -Milliseconds 400
    }
    if (!$ready) { throw 'MySQL did not become ready. See mysql.log.' }
    if (Test-Path -LiteralPath $init) { Remove-Item -LiteralPath $init }
    $settings=@{
        FilePath=$java
        ArgumentList=@('-jar',$jar,'--spring.profiles.active=local')
        WorkingDirectory=$work
        WindowStyle='Hidden'
        PassThru=$true
        RedirectStandardOutput="$work/app.out.log"
        RedirectStandardError="$work/app.err.log"
        Environment=@{
            PORT="$Port"
            CHARITY_BIND_ADDRESS='127.0.0.1'
            CHARITY_PREVIEW_CONTAINER='false'
            CHARITY_JDBC_URL="jdbc:mysql://127.0.0.1:$DbPort/charity?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true&sslMode=DISABLED&allowPublicKeyRetrieval=true"
            CHARITY_DB_USER='charity'
            CHARITY_DB_PASSWORD=(Plain $secrets.app)
            CHARITY_MOCK_SIGNING_KEY=(Plain $secrets.signing)
        }
    }
    $app=Start-Process @settings
    $ready=$false
    for($attempt=0;$attempt -lt 150;$attempt++) {
        if ($app.HasExited) { break }
        if (Test-Health $url) { $ready=$true; break }
        Start-Sleep -Milliseconds 400
    }
    if (!$ready) { throw 'Application did not become ready. See app.out.log and app.err.log.' }
    @{port=$Port;dbPort=$DbPort;db=(Describe $db);app=(Describe $app)} |
        ConvertTo-Json | Set-Content -LiteralPath $state -Encoding utf8
    "Demo ready at $url"
} catch {
    if ($app -and !$app.HasExited) { Stop-Process -Id $app.Id }
    if ($startedDb -and !$db.HasExited) {
        Invoke-MySql mysqladmin $secrets.root @('-u','root','shutdown') 2>$null
        if ($LASTEXITCODE -ne 0 -and !$db.HasExited) { Stop-Process -Id $db.Id }
    }
    throw
}

Start-Process "$url/"
Start-Process "$url/org/"
Start-Process "$url/admin/"


