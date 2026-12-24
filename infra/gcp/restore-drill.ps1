#!/usr/bin/env pwsh
<#
Practises restoring a backup. Copies the platform's latest snapshot to a new disk,
opens its database on a temporary VM, checks the tables and rows, then deletes both.

No command runs against the platform VM or its disk. The restored disk is not
booted: only its Postgres data is opened, without a network, so the copy cannot
join the Cloudflare Tunnel or send email. See infra/README.md.

Creating the VM and disk costs a few cents. If this script is cut off, Google
deletes the VM and its attached disks after two hours.

  gcloud auth login
  pwsh infra/gcp/restore-drill.ps1
#>
[CmdletBinding()]
param(
  [string]$Project = "magnisale",
  [string]$Region = "europe-west1",
  [string]$Zone = "$Region-b",
  [string]$MachineType = "e2-small",
  [int]$MaxSnapshotAgeHours = 48,
  [int]$MinUsers = 1,
  [int]$MinCompanies = 0
)

$ErrorActionPreference = "Stop"

# gcloud.cmd where it exists, because gcloud.ps1 can mangle arguments on Windows.
$gcloudBin = (Get-Command gcloud.cmd -ErrorAction SilentlyContinue)?.Source ?? "gcloud"

$LiveVm = "magnisale-platform"  # Also the name of its disk.
$Subnet = "magnisale-$Region"
$VmScript = Join-Path $PSScriptRoot "restore-drill-vm.sh"
$MigrationsMeta = Join-Path $PSScriptRoot "../../packages/db/migrations/meta"

# Cleanup deletes these two names and nothing else. The random part keeps them unique to this run.
$DrillId = "$(Get-Date -Format 'yyyyMMdd-HHmmss')-$([guid]::NewGuid().ToString('N').Substring(0, 6))"
$DrillVm = "magnisale-drill-$DrillId"
$DrillDisk = "$DrillVm-data"
$Labels = "purpose=restore-drill"

function Assert-NotLive([object[]]$Arguments) {
  if ($Arguments -contains $LiveVm) { throw "Refusing to run a command against the live VM or disk." }
}

function Invoke-Gcloud {
  Assert-NotLive $args
  & $gcloudBin --project $Project --quiet @args
  if ($LASTEXITCODE -ne 0) { throw "gcloud $($args -join ' ') failed." }
}

function Test-Gcloud {
  Assert-NotLive $args
  & $gcloudBin --project $Project --quiet @args *> $null
  return $LASTEXITCODE -eq 0
}

function Get-GcloudJson {
  $json = Invoke-Gcloud @args --format json
  return ($json -join "`n") | ConvertFrom-Json
}

function Invoke-OnDrillVm([string]$Step) {
  Invoke-Gcloud compute ssh $DrillVm --zone $Zone --tunnel-through-iap --command "sudo bash restore-drill-vm.sh $Step"
}

function Write-Step([string]$Text) { Write-Host "`n==> $Text" -ForegroundColor Cyan }

function Test-Gone([string]$Kind, [string]$Name) {
  # Only a clear "not found" counts. Listing would also look empty after a permission or network error.
  $answer = & $gcloudBin --project $Project --quiet compute $Kind describe $Name --zone $Zone --format "value(name)" 2>&1
  return $LASTEXITCODE -ne 0 -and "$answer" -match "was not found"
}

function Remove-DrillResources {
  # The VM first, because a disk cannot be deleted while attached. Its boot disk shares its name.
  foreach ($resource in @("instances", $DrillVm), @("disks", $DrillVm), @("disks", $DrillDisk)) {
    $kind, $name = $resource
    foreach ($attempt in 1..5) {
      if (Test-Gone $kind $name) { break }
      if ($attempt -eq 5) { throw "Could not confirm that $name ($kind) was deleted." }
      if ($attempt -gt 1) { Start-Sleep -Seconds 15 }  # It may still be being created.
      Write-Host "Deleting $name ($kind)"
      Test-Gcloud compute $kind delete $name --zone $Zone | Out-Null
    }
  }
}

$started = Get-Date
$problems = [System.Collections.Generic.List[string]]::new()
$creating = $false

try {
  Write-Step "Finding the latest snapshot of $LiveVm"
  $snapshot = Get-GcloudJson compute snapshots list |
    Where-Object { $_.status -eq "READY" -and "$($_.sourceDisk)".EndsWith("/projects/$Project/zones/$Zone/disks/$LiveVm") } |
    Sort-Object { [datetimeoffset]$_.creationTimestamp } -Descending |
    Select-Object -First 1
  if (-not $snapshot) { throw "No finished snapshot of '$LiveVm' in $Zone was found." }
  $age = [datetimeoffset]::Now - [datetimeoffset]$snapshot.creationTimestamp
  Write-Host ("{0}, taken {1:N1} hours ago" -f $snapshot.name, $age.TotalHours)
  if ($age.TotalHours -gt $MaxSnapshotAgeHours) {
    $problems.Add("The latest snapshot is older than $MaxSnapshotAgeHours hours. Check the daily schedule.")
  }

  Write-Step "Creating the temporary VM $DrillVm"
  $creating = $true
  # No service account, so it cannot read the platform's secrets.
  Invoke-Gcloud compute instances create $DrillVm --zone $Zone --machine-type $MachineType `
    --image-family debian-13 --image-project debian-cloud --boot-disk-type pd-balanced `
    --subnet $Subnet --no-service-account --no-scopes --labels $Labels `
    --shielded-secure-boot --shielded-vtpm --shielded-integrity-monitoring `
    --max-run-duration 2h --instance-termination-action DELETE --metadata enable-oslogin=TRUE

  Write-Step "Installing Docker and Postgres on it"
  foreach ($attempt in 1..20) {
    if (Test-Gcloud compute ssh $DrillVm --zone $Zone --tunnel-through-iap --command "true") { break }
    if ($attempt -eq 20) { throw "Could not connect to the drill VM over SSH." }
    Start-Sleep -Seconds 10
  }
  Invoke-Gcloud compute scp $VmScript "${DrillVm}:restore-drill-vm.sh" --zone $Zone --tunnel-through-iap
  Invoke-OnDrillVm prepare

  Write-Step "Taking it off the internet"
  $access = (Get-GcloudJson compute instances describe $DrillVm --zone $Zone).networkInterfaces[0].accessConfigs[0].name
  Invoke-Gcloud compute instances delete-access-config $DrillVm --zone $Zone --access-config-name $access
  Invoke-OnDrillVm offline

  Write-Step "Restoring $($snapshot.name) to $DrillDisk"
  Invoke-Gcloud compute disks create $DrillDisk --zone $Zone --source-snapshot $snapshot.name `
    --type pd-balanced --labels $Labels
  Invoke-Gcloud compute instances attach-disk $DrillVm --zone $Zone --disk $DrillDisk --device-name restored
  # Lets the two-hour limit remove this disk along with the VM.
  Invoke-Gcloud compute instances set-disk-auto-delete $DrillVm --zone $Zone --disk $DrillDisk --auto-delete

  Write-Step "Starting the restored database"
  $report = @(Invoke-OnDrillVm check | ForEach-Object { "$_".TrimEnd("`r") })
  if ($report -notcontains "complete") { throw "The database report is incomplete." }

  $migration = [long]0
  $rows = @{}
  foreach ($line in $report) {
    if ($line -match "^migration (\d+)$") { $migration = [long]$Matches[1] }
    elseif ($line -match "^table (\S+) (\d+)$") { $rows[$Matches[1]] = [long]$Matches[2] }
  }

  Write-Step "Checking tables and rows"
  # Compare with the schema the snapshot was on, which may be behind this checkout.
  $journal = Get-Content (Join-Path $MigrationsMeta "_journal.json") -Raw | ConvertFrom-Json
  $entry = $journal.entries | Where-Object { $_.when -eq $migration }
  if (-not $entry) { throw "Migration $migration is not in this checkout. Pull main and run the drill again." }
  $schema = Get-Content (Join-Path $MigrationsMeta ("{0:0000}_snapshot.json" -f $entry.idx)) -Raw | ConvertFrom-Json
  Write-Host "Schema: $($entry.tag)"

  foreach ($table in $schema.tables.PSObject.Properties.Value.name | Sort-Object) {
    if ($rows.ContainsKey($table)) { Write-Host ("  {0,-20} {1,8} rows" -f $table, $rows[$table]) }
    else { $problems.Add("Table '$table' is missing.") }
  }
  foreach ($minimum in @("users", $MinUsers), @("companies", $MinCompanies)) {
    $table, $least = $minimum
    if ($rows.ContainsKey($table) -and $rows[$table] -lt $least) {
      $problems.Add("Table '$table' has $($rows[$table]) rows. Expected at least $least.")
    }
  }
}
catch {
  $problems.Add($_.Exception.Message)
}
finally {
  if ($creating) {
    Write-Step "Removing the temporary VM and disk"
    try { Remove-DrillResources }
    catch {
      $problems.Add("Cleanup did not finish: $($_.Exception.Message)")
      Write-Warning @"
Cleanup did not finish. Check for what is left and delete it by name:
  gcloud compute instances list --project $Project --filter "name~$DrillVm"
  gcloud compute disks list --project $Project --filter "name~$DrillVm"
"@
    }
  }
}

if ($problems.Count) {
  Write-Host "`nRestore drill failed:" -ForegroundColor Red
  $problems | ForEach-Object { Write-Host "  - $_" }
  exit 1
}
Write-Host ("`nRestore drill passed in {0:N0} minutes. {1} was restored and read, and the temporary VM and disk are gone." -f `
  ((Get-Date) - $started).TotalMinutes, $snapshot.name) -ForegroundColor Green
