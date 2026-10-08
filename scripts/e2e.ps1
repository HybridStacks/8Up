# End-to-end HTTP verification against a running server.
# Exercises: public page, auth (bad + good), admin guard, upload, download,
# preview, thumbnails, admin pages, settings, users, and abuse cases.
# NOTE: keep this file ASCII-only; Windows PowerShell 5.1 reads .ps1 as ANSI.
$ErrorActionPreference = 'Stop'
$base = $args[0]
if (-not $base) { $base = 'http://127.0.0.1:3100' }

$script:pass = 0
$script:fail = 0
function Check($label, $ok, $detail = '') {
  $suffix = ''
  if ($detail) { $suffix = " -- $detail" }
  if ($ok) { $script:pass++; Write-Host ("  PASS  {0}{1}" -f $label, $suffix) }
  else { $script:fail++; Write-Host ("  FAIL  {0}{1}" -f $label, $suffix) }
}

# $session is a WebRequestSession. PowerShell ignores -Headers @{Cookie=...},
# so authenticated calls must go through a real session object.
function Http($method, $url, $body, $session, $outFile) {
  $params = @{ Uri = $url; Method = $method; UseBasicParsing = $true; TimeoutSec = 180 }
  if ($null -ne $body) {
    $params.Body = $body
    $params.ContentType = 'application/json'
  }
  if ($session) { $params.WebSession = $session }
  if ($outFile) {
    # Note: must actually perform the request before returning.
    $params.OutFile = $outFile
    try { Invoke-WebRequest @params | Out-Null } catch { Write-Host ("  WARN  download failed: {0}" -f $_.Exception.Message) }
    return $null
  }
  try { return Invoke-WebRequest @params } catch {
    $sc = $null
    $body = ''
    try { $sc = [int]$_.Exception.Response.StatusCode } catch {}
    # Read the error body so assertion messages can show the API's own error.
    try {
      $stream = $_.Exception.Response.GetResponseStream()
      $reader = New-Object System.IO.StreamReader($stream)
      $body = $reader.ReadToEnd()
      $reader.Close()
    } catch {}
    $ok = ($sc -ge 200 -and $sc -lt 300)
    return [pscustomobject]@{ StatusCode = $sc; Content = $body; Headers = @{}; Ok = $ok }
  }
}

$line = '=' * 58
Write-Host ''
Write-Host "Snapgrid end-to-end verification against $base"
Write-Host $line

# ---- 0. Build a realistic ID card payload ---------------------------------
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 1400, 1000
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$g.Clear([System.Drawing.Color]::FromArgb(238, 238, 238))
$g.FillRectangle([System.Drawing.Brushes]::White, 240, 200, 920, 580)
$g.DrawRectangle([System.Drawing.Pens]::Black, 240, 200, 920, 580)
$g.FillEllipse([System.Drawing.Brushes]::Indigo, 330, 300, 160, 160)
$font = New-Object System.Drawing.Font('Arial', 40, [System.Drawing.FontStyle]::Bold)
$g.DrawString('FRONT SIDE', $font, [System.Drawing.Brushes]::Black, 540, 300)
$small = New-Object System.Drawing.Font('Arial', 28)
$g.DrawString('ID 4471-8890', $small, [System.Drawing.Brushes]::DimGray, 540, 370)
$g.DrawString('SECTOR: EDUCATION', $small, [System.Drawing.Brushes]::DarkSlateBlue, 300, 540)
$g.DrawString('VALID 2026-2030', $small, [System.Drawing.Brushes]::DarkSlateBlue, 300, 600)
$g.Dispose()
$ms = New-Object System.IO.MemoryStream
$bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
$b64 = [Convert]::ToBase64String($ms.ToArray())
$bmp.Dispose()
$ms.Dispose()
Write-Host ("  ....  test image: {0} KB base64" -f [math]::Round($b64.Length / 1024))

# ---- 1. Public page -------------------------------------------------------
Write-Host ''
Write-Host '[1] Public converter'
$r = Http GET "$base/" $null $null $null
Check 'GET / returns 200' ($r.StatusCode -eq 200) "status $($r.StatusCode)"
Check 'renders the hero copy' ($r.Content -match 'copies arranged in a 2(&amp;times;|×)4 grid')
Check 'injects --primary from settings' ($r.Content -match '--primary:\s*#2563eb')
Check 'serves a compiled stylesheet' ($r.Content -match '/_next/static/css/')
Check 'lists crossing presets' (($r.Content -match 'FOR VERIFICATION ONLY') -and ($r.Content -match 'FOR BANKING PURPOSE ONLY'))
Check 'offers the Admin link' ($r.Content -match 'href="/login"')

# ---- 2. Auth --------------------------------------------------------------
Write-Host ''
Write-Host '[2] Authentication'
$r = Http POST "$base/api/login" (@{ username = 'admin'; password = 'wrong' } | ConvertTo-Json) $null $null
Check 'rejects a wrong password' ($r.StatusCode -eq 401) "status $($r.StatusCode)"

$admin = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$r = Http POST "$base/api/login" (@{ username = 'admin'; password = 'admin123' } | ConvertTo-Json) $admin $null
Check 'accepts seeded credentials' ($r.StatusCode -eq 200) "status $($r.StatusCode)"
$cookie = ($r.Headers['Set-Cookie'] -join ';')
Check 'issues a session cookie' ($cookie -match 'snapgrid_session') ($cookie -split ';')[0]
Check 'session cookie is HttpOnly' ($cookie -match 'HttpOnly')
$auth = $admin

$r = Http POST "$base/api/login" (@{ username = 'admin'; password = '' } | ConvertTo-Json) $null $null
Check 'rejects empty credentials' ($r.StatusCode -eq 400) "status $($r.StatusCode)"

# ---- 3. Admin guard -------------------------------------------------------
Write-Host ''
Write-Host '[3] Route protection'
foreach ($p in 'dashboard', 'jobs', 'users', 'settings', 'converter') {
  $r = Http GET "$base/$p" $null $null $null
  $ok = ($r.StatusCode -in @(302, 307, 303)) -or ($r.Content -match 'login')
  Check "/$p redirects anonymous users" $ok "status $($r.StatusCode)"
}
$r = Http GET "$base/api/image/aaaaaaaaaaaaaaaaaaaaaa/front" $null $null $null
Check 'source images require auth' ($r.StatusCode -eq 401) "status $($r.StatusCode)"
$r = Http GET "$base/api/users" $null $null $null
Check 'user list requires admin' ($r.StatusCode -eq 401) "status $($r.StatusCode)"

# ---- 4. Upload + generation ----------------------------------------------
Write-Host ''
Write-Host '[4] Document generation (anonymous, both formats)'
$payload = @{
  job_title = 'E2E Verification Job'
  front_image = "data:image/png;base64,$b64"
  back_image = $null
  generate = 'both'
  auto_crop = $true
  enhance = $true
  crossing_enabled = $true
  crossing_text = 'FOR VERIFICATION ONLY'
  crossing_size = 140
  crossing_opacity = 70
  crossing_bold = $true
} | ConvertTo-Json -Compress

$sw = [Diagnostics.Stopwatch]::StartNew()
$r = Http POST "$base/api/upload" $payload $null $null
$sw.Stop()
Check 'upload returns 200' ($r.StatusCode -eq 200) "status $($r.StatusCode) in $($sw.ElapsedMilliseconds)ms"
$out = $r.Content | ConvertFrom-Json
Check 'reports success' ($out.success -eq $true) $out.message
Check 'returns a docx url' ([bool]$out.docx_url)
Check 'returns a pdf url' ([bool]$out.pdf_url)
Check 'returns a preview url' ([bool]$out.pdf_preview_url)
$jobId = $out.job_id

if ($jobId) {
  $pdf = Join-Path $env:TEMP 'snapgrid-e2e.pdf'
  $docx = Join-Path $env:TEMP 'snapgrid-e2e.docx'
  Http GET "$base$($out.pdf_url)" $null $null $pdf | Out-Null
  Http GET "$base$($out.docx_url)" $null $null $docx | Out-Null

  $pdfBytes = [System.IO.File]::ReadAllBytes($pdf)
  $docxBytes = [System.IO.File]::ReadAllBytes($docx)
  $pdfHead = [System.Text.Encoding]::ASCII.GetString($pdfBytes, 0, 5)
  # Latin1 is .NET Core only; 28591 (ISO-8859-1) works on .NET Framework too.
  $latin1 = [System.Text.Encoding]::GetEncoding(28591)
  $pageCount = ([regex]::Matches($latin1.GetString($pdfBytes), '/Type\s*/Page[^s]')).Count

  Check 'pdf downloads with %PDF header' ($pdfHead -eq '%PDF-') ("{0} KB" -f [math]::Round($pdfBytes.Length / 1kb))
  Check 'docx downloads as a zip' ($docxBytes[0] -eq 0x50 -and $docxBytes[1] -eq 0x4B) ("{0} KB" -f [math]::Round($docxBytes.Length / 1kb))
  Check 'pdf has a page object' ($pageCount -ge 1) "$pageCount page object(s)"

  $r = Http GET "$base/api/preview/$jobId" $null $null $null
  Check 'pdf preview is served inline' (($r.StatusCode -eq 200) -and ($r.Headers['Content-Type'] -match 'application/pdf')) "type $($r.Headers['Content-Type'])"

  $thumb = Join-Path $env:TEMP 'snapgrid-e2e-thumb.jpg'
  Http GET "$base/api/thumb/$jobId/front" $null $auth $thumb | Out-Null
  $thumbOk = $false
  $thumbLen = 0
  if (Test-Path $thumb) {
    $thumbLen = (Get-Item $thumb).Length
    $thumbOk = $thumbLen -gt 500
  }
  Check 'thumbnail renders for the jobs table' $thumbOk ("{0} KB" -f [math]::Round($thumbLen / 1kb, 1))

  $r = Http GET "$base/api/image/$jobId/front" $null $auth $null
  Check 'clean source image is served to staff' ($r.StatusCode -eq 200)
}

# ---- 5. Validation / abuse ------------------------------------------------
Write-Host ''
Write-Host '[5] Validation and abuse cases'
$r = Http POST "$base/api/upload" (@{ generate = 'both' } | ConvertTo-Json) $null $null
Check 'rejects an empty upload' ($r.Ok -eq $false) ($r.Content | ConvertFrom-Json).message

$r = Http POST "$base/api/upload" (@{ front_image = 'data:image/png;base64,bm90YW5pbWFnZQ=='; generate = 'pdf' } | ConvertTo-Json) $null $null
Check 'rejects a non-image payload' ($r.Ok -eq $false) ($r.Content | ConvertFrom-Json).message

$r = Http POST "$base/api/upload" (@{ front_image = "data:image/png;base64,$b64"; generate = 'pdf'; crossing_enabled = $true; crossing_text = '' } | ConvertTo-Json) $null $null
Check 'rejects crossing with no text' ($r.Ok -eq $false) ($r.Content | ConvertFrom-Json).message

$r = Http GET "$base/api/upload" $null $null $null
Check 'GET /api/upload is rejected' ($r.StatusCode -eq 405) "status $($r.StatusCode)"

$r = Http GET "$base/api/download/..%2F..%2Fpackage.json/docx" $null $null $null
Check 'path traversal in download is blocked' ($r.StatusCode -in @(400, 404)) "status $($r.StatusCode)"

# ---- 6. Admin pages ------------------------------------------------------
Write-Host ''
Write-Host '[6] Admin workspace (authenticated)'
foreach ($p in 'dashboard', 'jobs', 'converter', 'settings', 'users') {
  $r = Http GET "$base/$p" $null $auth $null
  Check "/$p renders for staff" (($r.StatusCode -eq 200) -and ($r.Content -match 'content-wrapper')) "status $($r.StatusCode)"
}
if ($jobId) {
  $r = Http GET "$base/jobs/$jobId" $null $auth $null
  Check 'job detail page opens' (($r.StatusCode -eq 200) -and ($r.Content -match 'E2E Verification Job')) "status $($r.StatusCode)"
  $r = Http GET "$base/jobs/doesnotexist00000000" $null $auth $null
  Check 'unknown job 404s' ($r.StatusCode -eq 404) "status $($r.StatusCode)"
}

# ---- 7. Settings + users APIs --------------------------------------------
Write-Host ''
Write-Host '[7] Settings and user management'
$r = Http POST "$base/api/settings" (@{ site_title = 'Snapgrid' } | ConvertTo-Json) $auth $null
Check 'admin can save settings' (($r.Content | ConvertFrom-Json).success -eq $true)

# Logo round trip. This used to 400 forever: the form posted the stored logo
# URL back as if it were a freshly picked base64 file.
$r = Http POST "$base/api/settings" (@{ site_title = 'Snapgrid'; logo_data_url = "data:image/png;base64,$b64" } | ConvertTo-Json) $auth $null
Check 'admin can install a logo' (($r.Content | ConvertFrom-Json).success -eq $true) ($r.Content | ConvertFrom-Json).message

$logo = Join-Path $env:TEMP 'snapgrid-logo.png'
Http GET "$base/api/brand/logo" $null $null $logo | Out-Null
$logoOk = (Test-Path $logo) -and ((Get-Item $logo).Length -gt 500)
Check 'stored logo is served' $logoOk ("{0} KB" -f [math]::Round((Get-Item $logo).Length / 1kb, 1))
$r = Http GET "$base/api/brand/logo" $null $null $null
Check 'logo Content-Type matches the bytes' ($r.Headers['Content-Type'] -eq 'image/png') "type $($r.Headers['Content-Type'])"

$r = Http POST "$base/api/settings" (@{ site_title = 'Snapgrid' } | ConvertTo-Json) $auth $null
Check 'saving again with no logo change still succeeds' (($r.Content | ConvertFrom-Json).success -eq $true) ($r.Content | ConvertFrom-Json).message

$r = Http POST "$base/api/settings" (@{ logo_data_url = '' } | ConvertTo-Json) $auth $null
Check 'admin can clear the logo' (($r.Content | ConvertFrom-Json).success -eq $true)
$r = Http GET "$base/api/brand/logo" $null $null $null
Check 'cleared logo returns 404' ($r.StatusCode -eq 404) "status $($r.StatusCode)"

$r = Http GET "$base/" $null $null $null
Check 'branding change reaches the public page' ($r.Content -match 'Snapgrid')

$r = Http POST "$base/api/settings" (@{ brand_color = 'not-a-colour' } | ConvertTo-Json) $auth $null
Check 'rejects an invalid brand colour' ($r.Ok -eq $false) ($r.Content | ConvertFrom-Json).message

$stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$r = Http POST "$base/api/users" (@{ username = "e2e$stamp"; password = 'testpass123'; role = 'staff' } | ConvertTo-Json) $auth $null
Check 'admin can create a user' (($r.Content | ConvertFrom-Json).success -eq $true) ($r.Content | ConvertFrom-Json).message

$r = Http POST "$base/api/users" (@{ username = 'ab'; password = 'testpass123' } | ConvertTo-Json) $auth $null
Check 'rejects a too-short username' ($r.Ok -eq $false) ($r.Content | ConvertFrom-Json).message

$r = Http POST "$base/api/users" (@{ username = 'goodname'; password = 'short' } | ConvertTo-Json) $auth $null
Check 'rejects a too-short password' ($r.Ok -eq $false) ($r.Content | ConvertFrom-Json).message

$r = Http POST "$base/api/users" (@{ username = "e2e$stamp"; password = 'testpass123' } | ConvertTo-Json) $auth $null
Check 'rejects a duplicate username' ($r.StatusCode -eq 409) "status $($r.StatusCode)"

$staffAuth = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$r = Http POST "$base/api/login" (@{ username = "e2e$stamp"; password = 'testpass123' } | ConvertTo-Json) $staffAuth $null
Check 'new staff user can sign in' ($r.StatusCode -eq 200) "status $($r.StatusCode)"

# A staff member opening an admin-only page must land on the 403 screen --
# previously this threw inside a Server Component and produced a 500.
foreach ($p in 'users', 'settings') {
  $r = Http GET "$base/$p" $null $staffAuth $null
  $denied = ($r.Content -match 'Access denied') -and ($r.Content -notmatch 'Manage who can sign in')
  Check "/$p shows staff a 403 screen, not a 500" $denied "status $($r.StatusCode)"
}
$r = Http GET "$base/api/users" $null $staffAuth $null
Check 'staff cannot call the users API' ($r.StatusCode -eq 403) "status $($r.StatusCode)"
$r = Http DELETE "$base/api/users?id=1" $null $auth $null
Check 'admin cannot delete their own account' ($r.Ok -eq $false) ($r.Content | ConvertFrom-Json).message

# ---- 8. Cleanup + logout --------------------------------------------------
Write-Host ''
Write-Host '[8] Cleanup'
if ($jobId) {
  $r = Http DELETE "$base/api/jobs/$jobId" $null $auth $null
  Check 'admin can delete a job' (($r.Content | ConvertFrom-Json).success -eq $true)
  $r = Http GET "$base/api/download/$jobId/pdf" $null $null $null
  Check 'deleted job artifacts are gone' ($r.StatusCode -eq 404) "status $($r.StatusCode)"
}
$r = Http GET "$base/api/users" $null $auth $null
$u = ($r.Content | ConvertFrom-Json).users | Where-Object { $_.username -eq "e2e$stamp" }
if ($u) {
  $r = Http DELETE "$base/api/users?id=$($u.id)" $null $auth $null
  Check 'admin can delete the test user' (($r.Content | ConvertFrom-Json).success -eq $true)
}

$r = Http POST "$base/api/logout" '{}' $auth $null
Check 'logout succeeds' (($r.Content | ConvertFrom-Json).success -eq $true)
$r = Http GET "$base/dashboard" $null $auth $null
Check 'session is dead after logout' ($r.Content -notmatch 'System overview') "status $($r.StatusCode)"

Write-Host ''
Write-Host $line
Write-Host "$script:pass passed, $script:fail failed."
if ($script:fail -gt 0) { exit 1 } else { exit 0 }
