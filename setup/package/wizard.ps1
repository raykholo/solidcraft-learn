# Goes through the Windows installer page by page and takes a picture of each, in the light or the dark look.
# Started from our own Dutchman Export installer (Apache-2.0). For build machines only: it really installs.
param([Parameter(Mandatory)][string]$Installer, [Parameter(Mandatory)][string]$Output, [Parameter(Mandatory)][ValidateSet('light', 'dark')][string]$Look)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Output | Out-Null
$Output = (Resolve-Path $Output).Path
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing, System.Windows.Forms
Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
public static class Mouse {
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern void mouse_event(uint flags, uint x, uint y, uint data, System.UIntPtr extra);
    public static void Click(int x, int y) {
        SetCursorPos(x, y); mouse_event(2, 0, 0, 0, System.UIntPtr.Zero); mouse_event(4, 0, 0, 0, System.UIntPtr.Zero);
    }
}
'@
$theme = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
if (!(Test-Path $theme)) { New-Item $theme -Force | Out-Null }
foreach ($name in 'AppsUseLightTheme', 'SystemUsesLightTheme') { Set-ItemProperty $theme $name ([int]($Look -eq 'light')) -Type DWord }

function Find([string]$Name, [int]$Seconds = 20) {
    $condition = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::NameProperty, $Name)
    $end = [DateTime]::UtcNow.AddSeconds($Seconds)
    while ([DateTime]::UtcNow -lt $end) {
        $found = $script:window.FindFirst([Windows.Automation.TreeScope]::Descendants, $condition)
        if ($found -and $found.Current.IsEnabled -and !$found.Current.IsOffscreen) { return $found }
        Start-Sleep -Milliseconds 200
    }
    Picture 'stuck'
    throw "The installer has no '$Name' here."
}
function Click([string]$Name, [int]$Seconds = 20) {
    $r = (Find $Name $Seconds).Current.BoundingRectangle
    [Mouse]::Click([int]($r.X + [Math]::Min(20, $r.Width / 2)), [int]($r.Y + $r.Height / 2))
    Start-Sleep -Milliseconds 700
}
function Picture([string]$Name) {
    $r = $script:window.Current.BoundingRectangle
    $bitmap = New-Object Drawing.Bitmap([int]$r.Width, [int]$r.Height)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $graphics.CopyFromScreen([int]$r.X, [int]$r.Y, 0, 0, $bitmap.Size)
    $bitmap.Save((Join-Path $Output "windows-wizard-$Look-$Name.png"), [Drawing.Imaging.ImageFormat]::Png)
    $graphics.Dispose(); $bitmap.Dispose()
}

$setup = Start-Process -FilePath $Installer -ArgumentList '/SP-', '/LANG=en' -PassThru
$condition = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ClassNameProperty, 'TWizardForm')
$end = [DateTime]::UtcNow.AddSeconds(60); $script:window = $null
while (!$script:window -and [DateTime]::UtcNow -lt $end) {
    $script:window = [Windows.Automation.AutomationElement]::RootElement.FindFirst([Windows.Automation.TreeScope]::Children, $condition)
    if (!$script:window) { Start-Sleep -Milliseconds 300 }
}
if (!$script:window) { throw 'The installer did not open a window.' }
Start-Sleep 1
Picture '1-welcome'; Click 'Next'
Picture '2-license'; Click 'I accept the agreement'; Click 'Next'
Picture '3-desktop-icon'; Click 'Next'
Picture '4-ready'; Click 'Install'
Find 'Finish' 90 | Out-Null
Picture '5-finished'; Click 'Finish'
if (!$setup.WaitForExit(30000)) { throw 'The installer did not end.' }
# "Open SolidCraft Learn now" was ticked: it has to be open.
$end = [DateTime]::UtcNow.AddSeconds(30); $app = $null
while (!$app -and [DateTime]::UtcNow -lt $end) { $app = Get-Process solidcraft-learn -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 300 }
if (!$app) { throw 'SolidCraft Learn did not open at the end.' }
Start-Sleep 5
$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$bitmap = New-Object Drawing.Bitmap $b.Width, $b.Height
[Drawing.Graphics]::FromImage($bitmap).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size)
$bitmap.Save((Join-Path $Output "windows-opened-by-installer-$Look.png"), [Drawing.Imaging.ImageFormat]::Png)
$app | Stop-Process
Set-ItemProperty $theme AppsUseLightTheme 1 -Type DWord
Set-ItemProperty $theme SystemUsesLightTheme 1 -Type DWord
"ok      the installer, page by page, $Look"
