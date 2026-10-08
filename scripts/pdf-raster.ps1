param(
  [Parameter(Mandatory=$true)][string]$Pdf,
  [Parameter(Mandatory=$true)][string]$OutDir,
  [int]$DestWidth = 1100
)

Add-Type -AssemblyName System.Runtime.WindowsRuntime -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.Drawing

[Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null

$ns = [System.WindowsRuntimeSystemExtensions]
function Await-Operation([object]$Op, [Type]$ResultType) {
  $m = $ns.GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.IsGenericType -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  $task = $m.MakeGenericMethod($ResultType).Invoke($null, @($Op))
  $task.Wait(-1) | Out-Null
  return $task.Result
}
function Await-Action([object]$Op) {
  $m = $ns.GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
  $task = $m.Invoke($null, @($Op))
  $task.Wait(-1) | Out-Null
}

if (-not (Test-Path -LiteralPath $Pdf)) { Write-Error "PDF not found: $Pdf"; exit 1 }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$full = (Resolve-Path -LiteralPath $Pdf).Path

$fs = [System.IO.File]::OpenRead($full)
$ras = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($fs)
try {
  $doc = Await-Operation ([Windows.Data.Pdf.PdfDocument]::LoadFromStreamAsync($ras)) ([Windows.Data.Pdf.PdfDocument])
  $count = $doc.PageCount
  Write-Host "pages: $count"
  $base = [System.IO.Path]::GetFileNameWithoutExtension($full)
  for ($i = 0; $i -lt $count; $i++) {
    $page = $doc.GetPage($i)
    $outStream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    $opts = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $opts.DestinationWidth = [uint32]$DestWidth
    Await-Action ($page.RenderToStreamAsync($outStream, $opts))
    $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($outStream)
    $img = [System.Drawing.Image]::FromStream($stream)
    $outFile = Join-Path $OutDir "${base}_page$($i+1).png"
    $img.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
    Write-Host "saved $outFile ($($img.Width)x$($img.Height))"
    $img.Dispose(); $stream.Dispose(); $outStream.Dispose()
  }
}
finally {
  $fs.Dispose()
}