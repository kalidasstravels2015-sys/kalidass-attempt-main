# Deploy Kalidass Travels Dual Google Antigravity SDK Agent Service to Google Cloud Run
# Usage:
#   .\antigravity-agent\deploy-cloud-run.ps1 -ProjectId "your-gcp-project-id" -Region "asia-south1"

param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectId,
  [string]$Region = "asia-south1",
  [string]$ServiceName = "kalidass-antigravity-agent"
)

$ErrorActionPreference = "Stop"

# Read secrets from workspace .env
$envMap = @{}
if (Test-Path ".env") {
  Get-Content ".env" | ForEach-Object {
    if ($_ -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$') {
      $envMap[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
  }
}

$geminiKey = if ($envMap["GEMINI_API_KEY"]) { $envMap["GEMINI_API_KEY"] } else { $envMap["PUBLIC_GEMINI_API_KEY"] }
$routesKey = $envMap["GOOGLE_ROUTES_API_KEY"]
$supaUrl = $envMap["SUPABASE_URL"]
$supaKey = $envMap["SUPABASE_SERVICE_ROLE_KEY"]

if (-not $geminiKey) { throw "Missing GEMINI_API_KEY or PUBLIC_GEMINI_API_KEY in .env" }
if (-not $routesKey) { throw "Missing GOOGLE_ROUTES_API_KEY in .env" }

$image = "gcr.io/$ProjectId/$ServiceName"

Write-Host "Building container image from repo root..." -ForegroundColor Cyan
gcloud builds submit `
  --project $ProjectId `
  --tag $image `
  --file antigravity-agent/Dockerfile .

Write-Host "Deploying $ServiceName to Cloud Run ($Region)..." -ForegroundColor Cyan
$envVars = @(
  "GEMINI_API_KEY=$geminiKey",
  "GOOGLE_ROUTES_API_KEY=$routesKey",
  "ADMIN_PIN=2015",
  "ALLOWED_ORIGINS=https://kalidasstravels.in,https://www.kalidasstravels.in,http://localhost:4321"
)
if ($supaUrl -and $supaKey) {
  $envVars += "SUPABASE_URL=$supaUrl"
  $envVars += "SUPABASE_SERVICE_ROLE_KEY=$supaKey"
}

gcloud run deploy $ServiceName `
  --project $ProjectId `
  --region $Region `
  --image $image `
  --platform managed `
  --allow-unauthenticated `
  --memory 1Gi `
  --cpu 1 `
  --min-instances 0 `
  --max-instances 3 `
  --timeout 120 `
  --set-env-vars ($envVars -join ",")

$url = gcloud run services describe $ServiceName --project $ProjectId --region $Region --format "value(status.url)"
Write-Host ""
Write-Host "Deployed! Set this secret/env var in Cloudflare Pages:" -ForegroundColor Green
Write-Host "  ANTIGRAVITY_AGENT_URL=$url" -ForegroundColor Yellow
