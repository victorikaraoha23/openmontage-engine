param(
    [string]$ApiBaseUrl = "http://127.0.0.1:8000",
    [int]$TimeoutSeconds = 1800,
    [int]$PollIntervalSeconds = 3,
    [string]$OutputPath = ".\openmontage-smoke-test.mp4",
    [switch]$WithNarration
)

$ErrorActionPreference = "Stop"
$ApiBaseUrl = $ApiBaseUrl.TrimEnd("/")
$Headers = @{}

if ($env:OPENMONTAGE_API_KEY) {
    $Headers["Authorization"] = "Bearer $env:OPENMONTAGE_API_KEY"
}

$Payload = @{
    title = "OpenMontage local acceptance test"
    script = "This is an end-to-end OpenMontage production test. The engine should plan scenes, render an MP4, validate the media, and return the finished artifact."
    profile = "portrait"
}

if ($WithNarration) {
    $Payload["narration"] = @{
        provider = "kokoro"
        lang_code = "a"
        voice = "af_heart"
        speed = 1.0
        volume = 1.0
        fade_in_frames = 3
        fade_out_frames = 6
    }
}

Write-Host "Checking API health..."
$Health = Invoke-RestMethod -Method Get -Uri "$ApiBaseUrl/health" -Headers $Headers
if ($Health.status -ne "ok") {
    throw "API health check did not return status=ok."
}

Write-Host "Submitting production job..."
$Job = Invoke-RestMethod -Method Post -Uri "$ApiBaseUrl/v1/jobs" -Headers $Headers -ContentType "application/json" -Body ($Payload | ConvertTo-Json -Depth 10)
$JobId = $Job.id
if (-not $JobId) {
    throw "API did not return a job ID."
}
Write-Host "Created job: $JobId"

$Deadline = (Get-Date).AddSeconds($TimeoutSeconds)
do {
    Start-Sleep -Seconds $PollIntervalSeconds
    $Job = Invoke-RestMethod -Method Get -Uri "$ApiBaseUrl/v1/jobs/$JobId" -Headers $Headers
    Write-Host "Job status: $($Job.status)"

    if ($Job.status -eq "failed") {
        throw "Production failed: $($Job.error)"
    }
    if ($Job.status -eq "cancelled") {
        throw "Production job was cancelled."
    }
    if ((Get-Date) -ge $Deadline) {
        throw "Timed out waiting for job $JobId after $TimeoutSeconds seconds."
    }
} while ($Job.status -ne "succeeded")

$ResolvedOutputPath = [System.IO.Path]::GetFullPath($OutputPath)
$OutputDirectory = Split-Path -Parent $ResolvedOutputPath
if ($OutputDirectory -and -not (Test-Path $OutputDirectory)) {
    New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
}

Write-Host "Downloading completed MP4..."
Invoke-WebRequest -Method Get -Uri "$ApiBaseUrl/v1/jobs/$JobId/artifact" -Headers $Headers -OutFile $ResolvedOutputPath -UseBasicParsing

if (-not (Test-Path $ResolvedOutputPath)) {
    throw "Artifact download did not create the expected file."
}
$Artifact = Get-Item $ResolvedOutputPath
if ($Artifact.Length -le 0) {
    throw "Downloaded artifact is empty."
}

$Ffprobe = Get-Command ffprobe -ErrorAction SilentlyContinue
if (-not $Ffprobe) {
    throw "ffprobe is not on PATH. Install FFmpeg and reopen PowerShell before accepting the render."
}
$Duration = & ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 $ResolvedOutputPath
if ($LASTEXITCODE -ne 0 -or -not $Duration) {
    throw "ffprobe could not inspect the downloaded MP4."
}

Write-Host ""
Write-Host "OpenMontage acceptance test passed." -ForegroundColor Green
Write-Host "Job ID:       $JobId"
Write-Host "Artifact:     $ResolvedOutputPath"
Write-Host "File size:    $($Artifact.Length) bytes"
Write-Host "Duration:     $Duration seconds"
if ($WithNarration) {
    Write-Host "Narration:    enabled (Kokoro)"
} else {
    Write-Host "Narration:    not requested"
}
