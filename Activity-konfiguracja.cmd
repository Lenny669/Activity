<# :
@echo off
title Activity - konfiguracja
set "ACTIVITY_SELF=%~f0"
powershell -NoProfile -Command "& ([ScriptBlock]::Create([IO.File]::ReadAllText($env:ACTIVITY_SELF, [Text.Encoding]::UTF8)))"
echo.
pause
exit /b
#>
# Kreator Activity: otwiera na tym komputerze stronę z polami na klucze i zapisuje je
# jako sekrety repozytorium przez oficjalny program GitHub CLI. Klucze nie trafiają
# do plików ani nigdzie poza GitHub i (przy łączeniu konta) Stravę.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Repo = 'Lenny669/Activity'
$Site = 'https://lenny669.github.io/Activity/'
$GhVersion = '2.108.0'
$GhHash = @{
  amd64 = 'fbf16c540c4c167fd0b55da15e52cd62ee47a36bdb54e3092583699eff301ef7'
  arm64 = 'b5c83ab9c836e89ebbe779902495565903b9eddf98688c7bf4af8898693c087e'
}
$Utf8 = New-Object Text.UTF8Encoding $false
try { [Console]::OutputEncoding = $Utf8 } catch { }

function Get-Gh {
  $dir = Join-Path $env:LOCALAPPDATA 'ActivityKonfiguracja'
  $exe = Join-Path $dir 'bin\gh.exe'
  if (Test-Path $exe) { return $exe }
  Write-Host 'Pobieram GitHub CLI (oficjalny program GitHuba)...'
  $arch = 'amd64'
  if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { $arch = 'arm64' }
  New-Item -ItemType Directory -Force $dir | Out-Null
  $zip = Join-Path $dir 'gh.zip'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/cli/cli/releases/download/v$GhVersion/gh_${GhVersion}_windows_$arch.zip" -OutFile $zip
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $GhHash[$arch]) {
    Remove-Item $zip
    throw 'Pobrany plik GitHub CLI ma złą sumę kontrolną. Uruchom kreator ponownie.'
  }
  Expand-Archive $zip $dir -Force
  Remove-Item $zip
  return $exe
}

# Uruchamia gh. Tajną wartość podaje przez wejście, więc nie widać jej na liście procesów.
function Invoke-Gh([string]$Arguments, [string]$Secret) {
  $info = New-Object Diagnostics.ProcessStartInfo $script:Gh, $Arguments
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  $info.RedirectStandardInput = $true
  $info.RedirectStandardOutput = $true
  $info.RedirectStandardError = $true
  $info.StandardOutputEncoding = $Utf8
  $info.StandardErrorEncoding = $Utf8
  $p = [Diagnostics.Process]::Start($info)
  if ($Secret) {
    $bytes = $Utf8.GetBytes($Secret)
    $p.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
    $p.StandardInput.BaseStream.Flush()
  }
  $p.StandardInput.Close()
  $err = $p.StandardError.ReadToEndAsync()
  $out = $p.StandardOutput.ReadToEnd()
  $p.WaitForExit()
  return New-Object PSObject -Property @{ Ok = ($p.ExitCode -eq 0); Out = $out.Trim(); Err = $err.Result.Trim() }
}

function Test-Admin { return (Invoke-Gh "api repos/$Repo --jq .permissions.admin").Out -eq 'true' }

function Set-Secret([string]$Name, [string]$Value) {
  $r = Invoke-Gh "secret set $Name --repo $Repo" $Value
  if (-not $r.Ok) { throw "GitHub nie przyjął sekretu ${Name}: $($r.Err)" }
  Write-Host "  zapisano $Name"
}

function Enable-Pages {
  if ((Invoke-Gh "api repos/$Repo/pages").Ok) { $method = 'PUT' } else { $method = 'POST' }
  $r = Invoke-Gh "api -X $method repos/$Repo/pages -f build_type=workflow"
  if (-not $r.Ok) { throw "Nie udało się włączyć GitHub Pages: $($r.Err)" }
  Write-Host '  GitHub Pages włączone'
}

function Start-Update {
  $script:Since = [DateTime]::UtcNow.AddSeconds(-20).ToString('yyyy-MM-ddTHH:mm:ssZ')
  $r = Invoke-Gh "workflow run update.yml --repo $Repo --ref main"
  if (-not $r.Ok) { throw "Nie udało się uruchomić pobierania danych: $($r.Err)" }
  Write-Host '  uruchomiono pobieranie danych'
}

function New-Token {
  $b = New-Object byte[] 24
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($b)
  return -join ($b | ForEach-Object { $_.ToString('x2') })
}

$Page = @'
<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Activity: klucze</title>
<style>
*{box-sizing:border-box;margin:0}body{min-height:100vh;color:#f6fafc;font:400 16px/1.45 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;background:linear-gradient(#132c46,#31597a 45%,#8d8791 78%,#e0a27a) fixed;padding:5vh 20px}
svg{position:fixed;inset:auto 0 0;width:100%;height:38vh;z-index:-1}[hidden]{display:none!important}
main{max-width:560px;margin:auto;padding:34px;border-radius:34px;background:rgba(13,29,43,.62);backdrop-filter:blur(18px) saturate(1.4);border:1px solid rgba(255,255,255,.3);box-shadow:0 18px 50px -12px rgba(4,12,20,.6),inset 0 0 22px -8px rgba(255,255,255,.25)}
h1{font-size:30px;line-height:1.15;font-weight:600;letter-spacing:-.01em}h1+p{margin:8px 0 26px;color:#c3d2dd}
.f{margin-bottom:20px}.f>div{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:6px}label{font-weight:600}a{color:#ffd6b8}.f a,.f .b{font-size:14px;white-space:nowrap}
input{width:100%;height:48px;padding:0 16px;border-radius:15px;border:1px solid rgba(214,232,244,.4);background:rgba(6,16,25,.55);color:inherit;font:inherit}input::placeholder{color:#a9bac7}
.b{border:0;background:none;color:#ffd6b8;text-decoration:underline;cursor:pointer;font:inherit}.two{display:grid;grid-template-columns:1fr 1.6fr;gap:10px}small{display:block;margin-top:6px;color:#c3d2dd;font-size:14px}
.go{display:block;width:100%;min-height:52px;border:0;border-radius:99px;background:#f6fafc;color:#10202e;font-family:inherit;font-size:17px;font-weight:600;line-height:52px;text-align:center;text-decoration:none;cursor:pointer;margin-top:8px}.go:disabled{opacity:.6;cursor:default}
:focus-visible{outline:2px solid #ffd6b8;outline-offset:2px}#err:not(:empty){margin-top:16px;padding:12px 16px;border-radius:14px;background:rgba(120,30,20,.6);overflow-wrap:anywhere}
</style></head><body>
<svg viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true"><path fill="#37546b" d="M0 120 160 60 300 130 460 40 640 120 820 50 1000 110 1200 40V300H0z"/><path fill="#122532" d="M0 210 140 140 260 200 420 110 560 200 760 130 900 210 1060 150 1200 200V300H0z"/></svg>
<main>
<form id="form"><h1>Wklej klucze</h1><p>Wypełnij tylko te aplikacje, których używasz. Resztę zrobi kreator.</p>
<div class="f"><div><label for="p">Hasło do strony</label><button type="button" class="b" id="rnd">Wylosuj i skopiuj</button></div><input id="p" name="DASHBOARD_PASSWORD" autocomplete="off" spellcheck="false" minlength="14"><small>Minimum 14 znaków. Zapisz je, bo nie da się go odczytać z GitHuba.</small></div>
<div class="f"><div><label for="g">Garmin</label><a href="https://connect.garmin.com/app/settings/personalApiToken" target="_blank" rel="noreferrer">Weź klucz</a></div><input id="g" type="password" name="GARMIN_PERSONAL_API_KEY" autocomplete="off"></div>
<div class="f"><div><label for="h">Hevy</label><a href="https://hevy.com/settings?developer" target="_blank" rel="noreferrer">Weź klucz (Hevy Pro)</a></div><input id="h" type="password" name="HEVY_API_KEY" autocomplete="off"></div>
<div class="f"><div><label for="s">Strava</label><a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer">Weź Client ID i Client Secret</a></div><div class="two"><input id="s" name="STRAVA_CLIENT_ID" inputmode="numeric" placeholder="Client ID" autocomplete="off"><input type="password" name="STRAVA_CLIENT_SECRET" aria-label="Strava Client Secret" placeholder="Client Secret" autocomplete="off"></div><small>Strava poprosi potem o zgodę. Kliknij Authorize.</small></div>
<button class="go">Zapisz i uruchom stronę</button></form>
<section id="run" hidden><h1 id="t">Pobieram Twoje dane</h1><p id="d">To trwa zwykle 1–2 minuty. Nie zamykaj czarnego okna.</p><a class="go" id="l" hidden></a></section>
<p id="err" role="alert"></p></main>
<script>
const $=i=>document.getElementById(i),T='%TOKEN%',SET='%SET%'.split(' '),SITE='%SITE%',f=$('form'),step=new URLSearchParams(location.search).get('krok');
for(const i of f.querySelectorAll('input'))if(SET.includes(i.name)){i.placeholder='Już zapisane. Zostaw puste, jeśli bez zmian'}
$('rnd').onclick=async()=>{const a='abcdefghjkmnpqrstuvwxyz23456789',r=[];while(r.length<20){const b=crypto.getRandomValues(new Uint8Array(1))[0];if(b<248)r.push(a[b%31])}$('p').value=r.join('').match(/.{5}/g).join('-');try{await navigator.clipboard.writeText($('p').value);$('rnd').textContent='Skopiowano'}catch{$('p').select()}};
f.onsubmit=async e=>{e.preventDefault();$('err').textContent='';const v=Object.fromEntries([...new FormData(f)].map(([k,x])=>[k,x.trim()])),has=k=>v[k]||SET.includes(k);
const bad=!has('DASHBOARD_PASSWORD')?'Wpisz albo wylosuj hasło do strony.':v.DASHBOARD_PASSWORD&&v.DASHBOARD_PASSWORD.length<14?'Hasło musi mieć minimum 14 znaków.':!v.STRAVA_CLIENT_ID!==!v.STRAVA_CLIENT_SECRET?'Strava potrzebuje obu pól: Client ID i Client Secret.':!['GARMIN_PERSONAL_API_KEY','HEVY_API_KEY','STRAVA_CLIENT_ID'].some(has)?'Wklej klucz przynajmniej jednej aplikacji.':'';
if(bad){$('err').textContent=bad;return}const b=f.querySelector('.go');b.disabled=true;b.textContent='Zapisuję';
try{const r=await fetch('/zapisz',{method:'POST',headers:{'X-Token':T,'Content-Type':'application/json'},body:JSON.stringify(v)}),j=await r.json();if(j.error)throw Error(j.error);location.href=j.go}
catch(x){$('err').textContent=x.message==='Failed to fetch'?'Kreator jest zamknięty. Uruchom plik ponownie.':x.message;b.disabled=false;b.textContent='Zapisz i uruchom stronę'}};
function show(t,d,u,n){$('t').textContent=t;$('d').textContent=d;$('l').hidden=!u;if(u){$('l').href=u;$('l').textContent=n}}
if(step){f.hidden=true;$('run').hidden=false;if(step==='strava-nie')$('err').textContent='Strava nie została podłączona, bo zabrakło zgody. Pozostałe aplikacje działają. Uruchom kreator ponownie, żeby spróbować jeszcze raz.';
(async function poll(){try{const j=await(await fetch('/postep',{headers:{'X-Token':T}})).json();
if(j.state==='done')return show('Strona działa','Otwórz ją i wpisz hasło. Dodaj też do zakładek. Czarne okno możesz zamknąć.',SITE,'Otwórz moją stronę');
if(j.state==='failed')return show('Pobieranie się nie udało','Klucze są zapisane. Przekaż Claude, że pobieranie się nie udało, a znajdzie przyczynę.',j.url,'Zobacz szczegóły');
if(j.state==='none')return location.replace('/')}catch{}setTimeout(poll,5000)})()}
</script></body></html>
'@

function Send($Context, [int]$Status, [string]$Type, [string]$Body) {
  $bytes = $Utf8.GetBytes($Body)
  $res = $Context.Response
  $res.StatusCode = $Status
  $res.ContentType = "$Type; charset=utf-8"
  $res.Headers.Add('Cache-Control', 'no-store')
  $res.Headers.Add('X-Frame-Options', 'DENY')
  $res.Headers.Add('Referrer-Policy', 'no-referrer')
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
  $res.Close()
}
function Send-Json($Context, $Data, [int]$Status = 200) { Send $Context $Status 'application/json' (ConvertTo-Json $Data -Compress) }
function Get-Home {
  $names = @((Invoke-Gh "secret list --repo $Repo --json name --jq .[].name").Out -split '\s+' | Where-Object { $_ })
  return $Page.Replace('%TOKEN%', $Token).Replace('%SET%', ($names -join ' ')).Replace('%SITE%', $Site)
}

function Save-Keys($Context) {
  $reader = New-Object IO.StreamReader $Context.Request.InputStream, $Utf8
  $in = $reader.ReadToEnd() | ConvertFrom-Json
  Write-Host 'Zapisuję ustawienia:'
  Enable-Pages
  foreach ($n in 'DASHBOARD_PASSWORD', 'GARMIN_PERSONAL_API_KEY', 'HEVY_API_KEY', 'STRAVA_CLIENT_ID', 'STRAVA_CLIENT_SECRET') {
    $v = ([string]$in.$n).Trim()
    if ($v) { Set-Secret $n $v }
  }
  $id = ([string]$in.STRAVA_CLIENT_ID).Trim()
  if ($id) {
    $back = [Uri]::EscapeDataString("http://localhost:$Port/strava")
    return @{ go = "https://www.strava.com/oauth/authorize?client_id=$([Uri]::EscapeDataString($id))&response_type=code&redirect_uri=$back&approval_prompt=force&scope=activity:read_all&state=$State" }
  }
  Start-Update
  return @{ go = '/?krok=start' }
}

function Get-Progress {
  if (-not $script:Since) { return @{ state = 'none' } }
  $r = Invoke-Gh "run list --repo $Repo --workflow update.yml --event workflow_dispatch --limit 1 --created `">=$($script:Since)`" --json status,conclusion,url"
  if (-not $r.Ok -or -not $r.Out) { return @{ state = 'waiting' } }
  $run = @($r.Out | ConvertFrom-Json) | Select-Object -First 1
  if (-not $run) { return @{ state = 'waiting' } }
  if ($run.status -ne 'completed') { return @{ state = 'running'; url = $run.url } }
  if ($run.conclusion -eq 'success') { return @{ state = 'done' } }
  return @{ state = 'failed'; url = $run.url }
}

function Invoke-Route($c) {
  $path = $c.Request.HttpMethod + ' ' + $c.Request.Url.AbsolutePath
  $q = $c.Request.QueryString
  switch ($path) {
    'GET /' { Send $c 200 'text/html' (Get-Home); return }
    'GET /strava' {
      if ($q['state'] -ne $State) { Send $c 403 'text/plain' 'Nieprawidłowe żądanie.'; return }
      $next = '/?krok=strava-nie'
      if ($q['code'] -and "$($q['scope'])" -match 'activity:read_all') { Set-Secret 'STRAVA_CODE' $q['code']; $next = '/?krok=start' }
      Start-Update
      $c.Response.Redirect($next); $c.Response.Close(); return
    }
  }
  if ($c.Request.Headers['X-Token'] -ne $Token) { Send $c 403 'text/plain' 'Nieprawidłowe żądanie.'; return }
  switch ($path) {
    'POST /zapisz' { Send-Json $c (Save-Keys $c); return }
    'GET /postep' {
      $p = Get-Progress
      Send-Json $c $p
      if ($p.state -eq 'done') { $script:Finished = $true }
      return
    }
  }
  Send $c 404 'text/plain' 'Nie ma takiej strony.'
}

$LoggedIn = $false
$Listener = $null
try {
  $found = Get-Command gh -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { $script:Gh = $found.Source }
  if (-not $found -or -not (Test-Admin)) { $script:Gh = Get-Gh }
  if (-not (Test-Admin)) {
    Write-Host ''
    Write-Host 'Zaloguj się do GitHuba. Kod poniżej jest już skopiowany: naciśnij Enter i wklej go w przeglądarce.'
    & $script:Gh auth login --hostname github.com --git-protocol https --web --clipboard --skip-ssh-key
    $LoggedIn = $true
    if (-not (Test-Admin)) { throw "To konto nie może zmieniać ustawień $Repo. Zaloguj się na konto Lenny669." }
  }
  $Token = New-Token
  $State = New-Token
  foreach ($Port in 8765, 8766, 8767, 18765) {
    $Listener = New-Object Net.HttpListener
    $Listener.Prefixes.Add("http://localhost:$Port/")
    try { $Listener.Start(); break } catch { $Listener = $null }
  }
  if (-not $Listener) { throw 'Nie udało się otworzyć kreatora. Uruchom ponownie komputer i spróbuj jeszcze raz.' }
  Write-Host ''
  Write-Host "Kreator jest otwarty w przeglądarce: http://localhost:$Port/"
  Write-Host 'Nie zamykaj tego okna, dopóki nie skończysz.'
  Start-Process "http://localhost:$Port/"
  while (-not $script:Finished) {
    $wait = $Listener.GetContextAsync()
    while (-not $wait.Wait(400)) { }
    $c = $wait.Result
    try { Invoke-Route $c }
    catch {
      Write-Host "Błąd: $($_.Exception.Message)" -ForegroundColor Yellow
      try { Send-Json $c @{ error = $_.Exception.Message } 500 } catch { }
    }
  }
  Write-Host ''
  Write-Host "Gotowe. Twoja strona: $Site" -ForegroundColor Green
}
catch { Write-Host "Błąd: $($_.Exception.Message)" -ForegroundColor Yellow }
finally {
  if ($Listener) { $Listener.Close() }
  if ($LoggedIn) { Invoke-Gh 'auth logout --hostname github.com' | Out-Null }
}
