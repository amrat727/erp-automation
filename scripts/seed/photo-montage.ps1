# 8 Dec 2026: contact sheets of the photo candidates (one row per slot, numbered 1-6) so they can be chosen by eye.
# Usage: powershell -File scripts/seed/photo-montage.ps1 <out.png> <slot> [<slot> ...]
param([string]$Out, [Parameter(ValueFromRemainingArguments = $true)][string[]]$Slots)
Add-Type -AssemblyName System.Drawing
$dir = 'data/real-company/photos/candidates'
$w = 230; $h = 150; $lab = 60
$bmp = New-Object System.Drawing.Bitmap ($lab + 6 * ($w + 4)), ($Slots.Count * ($h + 4))
$g = [System.Drawing.Graphics]::FromImage($bmp); $g.Clear([System.Drawing.Color]::White)
$font = New-Object System.Drawing.Font 'Arial', 11, ([System.Drawing.FontStyle]::Bold)
$y = 0
foreach ($s in $Slots) {
  $g.DrawString($s, $font, [System.Drawing.Brushes]::Black, 2, $y + 60)
  for ($n = 1; $n -le 6; $n++) {
    $f = Join-Path $dir "$($s)_$n.jpg"
    $x = $lab + ($n - 1) * ($w + 4)
    if (Test-Path $f) {
      $img = [System.Drawing.Image]::FromFile((Resolve-Path $f))
      $g.DrawImage($img, $x, $y, $w, $h); $img.Dispose()
      $g.FillRectangle([System.Drawing.Brushes]::Yellow, $x, $y, 22, 20)
      $g.DrawString("$n", $font, [System.Drawing.Brushes]::Black, $x + 4, $y + 1)
    }
  }
  $y += $h + 4
}
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
