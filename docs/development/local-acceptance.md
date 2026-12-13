# Local End-to-End Acceptance (Windows)

Run this acceptance test before connecting n8n or deploying a worker to Modal. It exercises the real API, SQLite job store, worker, production planner, Remotion renderer, FFprobe QA, and artifact download.

## 1. Install prerequisites

From the repository root in PowerShell:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e ".[dev,tts]"
```

Install the renderer dependencies:

```powershell
Set-Location renderer
npm ci
Set-Location ..
```

Install FFmpeg and make sure both `ffmpeg` and `ffprobe` are available on PATH. Close and reopen PowerShell after changing PATH.

If PowerShell blocks virtual-environment activation, use this for the current terminal only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

## 2. Start the API

Open PowerShell terminal 1, navigate to the repository root, activate the virtual environment, then run:

```powershell
openmontage api --host 127.0.0.1 --port 8000
```

The API is intentionally bound to loopback for this local test. Keep this terminal running.

## 3. Start the worker

Open PowerShell terminal 2, navigate to the same repository root, activate the same virtual environment, then run:

```powershell
openmontage worker
```

The API and worker must use the same working directory and the same `OPENMONTAGE_DATA_DIR` value so they share one SQLite database and artifact directory.

Keep this terminal running. The worker polls the local queue and performs the actual render.

## 4. Submit and verify a real render

Open PowerShell terminal 3 at the repository root:

```powershell
.\.venv\Scripts\Activate.ps1
.\scripts\local-acceptance.ps1
```

The script will:
1. Check API health.
2. Submit a real portrait video job.
3. Poll until the worker marks it succeeded or failed.
4. Download the completed MP4 through the protected artifact endpoint.
5. Verify the file is non-empty and inspect its duration with FFprobe.

The default output is `openmontage-smoke-test.mp4` in the repository root. Open it and review scene sequencing, text layout, motion, pacing, and audio if enabled. A successful FFprobe report proves technical validity, not creative quality.

## 5. Test narration separately

After the no-narration render succeeds, run:

```powershell
.\scripts\local-acceptance.ps1 -WithNarration
```

This exercises the installed Kokoro provider and audio staging. The first Kokoro run may take longer while model assets are initialized or downloaded.

## Optional: API authentication

For local loopback testing, an API key is not required. If you set `OPENMONTAGE_API_KEY`, set the same value in all three terminals before starting the API, worker, and acceptance script:

```powershell
$env:OPENMONTAGE_API_KEY = "your-local-test-key"
```

Do not commit real API keys or put them in scripts.

## Acceptance criteria

- API health returns `ok`.
- The job transitions from `queued` to `running` to `succeeded`.
- The worker reports no render or QA errors.
- The artifact endpoint returns a non-empty MP4.
- FFprobe can read the file and reports a plausible duration.
- The video plays and its visuals match the script.
- With narration enabled, speech is audible, complete, and synchronized with the visual timeline.

If a job fails, inspect the worker terminal first. It contains the renderer or QA error. Do not proceed to n8n or Modal until both the normal render and narration render have been accepted locally.
