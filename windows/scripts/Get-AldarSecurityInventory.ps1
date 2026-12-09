#requires -Version 5.1
<#
.SYNOPSIS
  Read-only Windows security and enrollment inventory for Aldar development.
.DESCRIPTION
  Does not change Group Policy, enrollment, Defender, BitLocker, firewall,
  services, registry or device state. Does not collect credential secrets,
  BitLocker recovery keys, access tokens, user files or policy object contents.
  The result is printed locally as JSON. This is NOT a privileged control agent.
#>
[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Try-Read([scriptblock]$Operation) {
    try { return (& $Operation) }
    catch { return @{ unavailable = $true; reason = $_.Exception.GetType().Name } }
}

$os = Try-Read {
    Get-CimInstance Win32_OperatingSystem |
        Select-Object Caption, Version, BuildNumber, OSArchitecture
}
$computer = Try-Read {
    Get-CimInstance Win32_ComputerSystem |
        Select-Object Domain, PartOfDomain, DomainRole, Manufacturer, Model
}
$isAdmin = Try-Read {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($identity)
    $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}
$firewall = Try-Read {
    Get-NetFirewallProfile |
        Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction
}
$defender = Try-Read {
    Get-MpComputerStatus |
        Select-Object AMServiceEnabled, AntivirusEnabled, RealTimeProtectionEnabled,
          AntispywareEnabled, NISEnabled, DefenderSignaturesOutOfDate
}
$bitlocker = Try-Read {
    Get-BitLockerVolume |
        Select-Object MountPoint, VolumeStatus, ProtectionStatus, EncryptionPercentage
}

# Read public join-state flags only. Do NOT expose PRT contents or dsregcmd token fields.
$joinState = Try-Read {
    $text = (& dsregcmd.exe /status 2>$null) -join "`n"
    $result = [ordered]@{}
    foreach ($key in @('AzureAdJoined', 'DomainJoined', 'WorkplaceJoined')) {
        if ($text -match "(?m)^\s*$key\s*:\s*(YES|NO)\s*$") {
            $result[$key] = $Matches[1] -eq 'YES'
        } else {
            $result[$key] = $null
        }
    }
    [pscustomobject]$result
}

[pscustomobject]@{
    schemaVersion = 1
    readOnly = $true
    collectedUtc = [DateTime]::UtcNow.ToString('o')
    localAdministrator = $isAdmin
    operatingSystem = $os
    computer = $computer
    enrollmentJoinState = $joinState
    firewall = $firewall
    defender = $defender
    bitLocker = $bitlocker
    localGroupPolicy = @{
        status = 'not-queried'
        note = 'Effective GPO/MDM policies require a separate supported read-only adapter.'
    }
    policyWritesAvailable = $false
    note = 'Do not treat this report as authorization to edit managed Windows policies.'
} | ConvertTo-Json -Depth 6
