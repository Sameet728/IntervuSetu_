param(
  [Parameter(Mandatory = $true)][string]$InputPath,
  [Parameter(Mandatory = $true)][string]$OutDir,
  [int]$MaxPages = 4
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

Add-Type -AssemblyName System.Runtime.WindowsRuntime

$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFile, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFolder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Foundation, ContentType = WindowsRuntime]

$asTaskOperation = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq "AsTask" -and
    $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq "IAsyncOperation``1"
  })[0]
$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq "AsTask" -and
    $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq "IAsyncAction"
  })[0]

function Await($WinRtTask, $ResultType) {
  $asTaskGeneric = $asTaskOperation.MakeGenericMethod($ResultType)
  $netTask = $asTaskGeneric.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

function AwaitAction($WinRtAction) {
  $netTask = $asTaskAction.Invoke($null, @($WinRtAction))
  $netTask.Wait(-1) | Out-Null
}

function New-OcrEngine {
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if ($null -eq $engine) {
    $language = New-Object Windows.Globalization.Language "en-US"
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language)
  }
  if ($null -eq $engine) {
    throw "No Windows OCR language pack is available."
  }
  return $engine
}

function Get-OcrText([string]$Path, $Engine) {
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)) ([Windows.Storage.StorageFile])
  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  try {
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Await ($Engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    return $result.Text
  } finally {
    $stream.Dispose()
  }
}

function Get-PdfPagePath([string]$PdfPath, [string]$WorkDir, [int]$PageIndex, $PdfDocument) {
  $page = $PdfDocument.GetPage($PageIndex)
  $folder = Await ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($WorkDir)) ([Windows.Storage.StorageFolder])
  $name = "ocr-page-$PageIndex.png"
  $outFile = Await ($folder.CreateFileAsync($name, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
  $stream = Await ($outFile.OpenAsync([Windows.Storage.FileAccessMode]::ReadWrite)) ([Windows.Storage.Streams.IRandomAccessStream])
  try {
    $options = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $options.DestinationWidth = 1600
    AwaitAction ($page.RenderToStreamAsync($stream, $options))
  } finally {
    $stream.Dispose()
    # PdfPage resolves as a projection that can lack Close() on some builds.
    try { $page.Close() } catch { }
  }
  return $outFile.Path
}

try {
  if (-not (Test-Path -LiteralPath $InputPath)) { throw "Input file not found." }
  if (-not (Test-Path -LiteralPath $OutDir)) { New-Item -ItemType Directory -Path $OutDir | Out-Null }

  $engine = New-OcrEngine
  $extension = [System.IO.Path]::GetExtension($InputPath).ToLowerInvariant()

  if ($extension -eq ".pdf") {
    $pdfFile = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync((Resolve-Path -LiteralPath $InputPath).Path)) ([Windows.Storage.StorageFile])
    $pdf = Await ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($pdfFile)) ([Windows.Data.Pdf.PdfDocument])
    $total = [Math]::Min($pdf.PageCount, $MaxPages)
    Write-Output "PAGES:$($pdf.PageCount)"
    for ($i = 0; $i -lt $total; $i++) {
      $pagePath = Get-PdfPagePath -PdfPath $InputPath -WorkDir $OutDir -PageIndex $i -PdfDocument $pdf
      $text = Get-OcrText -Path $pagePath -Engine $engine
      Write-Output "---PAGE $($i + 1)---"
      Write-Output $text
    }
  } else {
    Write-Output "PAGES:1"
    Write-Output "---PAGE 1---"
    Write-Output (Get-OcrText -Path (Resolve-Path -LiteralPath $InputPath).Path -Engine $engine)
  }
} catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
