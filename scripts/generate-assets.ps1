# Generates the Rajma Chawal launcher icon, adaptive foreground and splash.
# Requires Windows PowerShell with System.Drawing (present on Windows).
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $root 'assets'
New-Item -ItemType Directory -Force -Path $assets | Out-Null

function New-Canvas([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  return @($bmp, $g)
}

function New-RoundedPath([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function Draw-Logo($g, [single]$size, [single]$offsetX, [single]$offsetY, [bool]$withBackground) {
  $s = $size / 100.0
  function P([single]$v) { return $v * $script:s }
  function PX([single]$v) { return $script:offsetX + $v * $script:s }
  function PY([single]$v) { return $script:offsetY + $v * $script:s }

  $script:s = $s
  $script:offsetX = $offsetX
  $script:offsetY = $offsetY

  if ($withBackground) {
    $bg = New-RoundedPath (PX 0) (PY 0) (P 100) (P 100) (P 26)
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#947dff'))
    $g.FillPath($brush, $bg)
    $brush.Dispose()
    $bg.Dispose()
  }

  # Steam
  $steamPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(120, 255, 255, 255), (P 3.4))
  $steamPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $steamPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($steamPen, (PX 36), (PY 30), (PX 31), (PY 24), (PX 38), (PY 20), (PX 34), (PY 13))
  $steamPen.Color = [System.Drawing.Color]::FromArgb(86, 255, 255, 255)
  $g.DrawBezier($steamPen, (PX 52), (PY 27), (PX 48), (PY 21), (PX 55), (PY 17), (PX 51), (PY 10))
  $steamPen.Color = [System.Drawing.Color]::FromArgb(104, 255, 255, 255)
  $g.DrawBezier($steamPen, (PX 67), (PY 31), (PX 63), (PY 25), (PX 70), (PY 21), (PX 66), (PY 15))
  $steamPen.Dispose()

  # Bowl
  $bowl = New-Object System.Drawing.Drawing2D.GraphicsPath
  $bowl.StartFigure()
  $bowl.AddLine((PX 16), (PY 52), (PX 84), (PY 52))
  $bowl.AddBezier((PX 84), (PY 52), (PX 84), (PY 73), (PX 69), (PY 88), (PX 50), (PY 88))
  $bowl.AddBezier((PX 50), (PY 88), (PX 31), (PY 88), (PX 16), (PY 73), (PX 16), (PY 52))
  $bowl.CloseFigure()
  $cream = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#f6efe3'))
  $g.FillPath($cream, $bowl)
  $cream.Dispose()

  # Rice bed and grains
  $white = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#fff9ef'))
  $g.FillEllipse($white, (PX 21), (PY 43.5), (P 58), (P 15))
  $white.Dispose()

  $grainColors = @('#ffffff', '#fffdf7', '#ffffff', '#fdf8ee', '#ffffff')
  $grains = @(
    @(34, 49, 4.6, 2.0, -16),
    @(44, 53, 4.4, 1.9, 12),
    @(55, 48, 4.8, 2.0, -8),
    @(66, 52, 4.4, 1.9, 20),
    @(48, 45, 4.0, 1.7, 8)
  )
  for ($i = 0; $i -lt $grains.Count; $i++) {
    $gr = $grains[$i]
    $state = $g.Save()
    $g.TranslateTransform((PX $gr[0]), (PY $gr[1]))
    $g.RotateTransform([single]$gr[4])
    $gb = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($grainColors[$i]))
    $g.FillEllipse($gb, [single](-$gr[2] * $s), [single](-$gr[3] * $s), [single](2 * $gr[2] * $s), [single](2 * $gr[3] * $s))
    $gb.Dispose()
    $g.Restore($state)
  }

  # Beans
  $bean = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#9b3a4a'))
  $beans = @(
    @(36.5, 42.5, 8.0, 6.0, -24),
    @(57.5, 42.5, 7.5, 5.6, 18),
    @(45.5, 49.0, 7.0, 5.2, -8)
  )
  foreach ($b in $beans) {
    $state = $g.Save()
    $g.TranslateTransform((PX $b[0]), (PY $b[1]))
    $g.RotateTransform([single]$b[4])
    $g.FillEllipse($bean, [single](-$b[2] / 2 * $s), [single](-$b[3] / 2 * $s), [single]($b[2] * $s), [single]($b[3] * $s))
    $g.Restore($state)
  }
  $bean.Dispose()

  $highlight = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(115, 199, 106, 118))
  $g.FillEllipse($highlight, (PX 33), (PY 41), (P 5), (P 2.2))
  $g.FillEllipse($highlight, (PX 55), (PY 40.5), (P 4.5), (P 2.0))
  $highlight.Dispose()

  # Garnish
  $green = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#4be177'))
  $g.FillEllipse($green, (PX 62.1), (PY 45.1), (P 3.8), (P 3.8))
  $g.FillEllipse($green, (PX 35.4), (PY 43.4), (P 3.2), (P 3.2))
  $green.Dispose()

  $rimPen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#e2d6c2'), (P 3.5))
  $rimPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $rimPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawLine($rimPen, (PX 16), (PY 52), (PX 84), (PY 52))
  $rimPen.Dispose()
}

# Legacy launcher icon: full purple tile.
$canvas = New-Canvas 1024
$bmp = $canvas[0]; $g = $canvas[1]
$g.Clear([System.Drawing.ColorTranslator]::FromHtml('#101418'))
Draw-Logo $g 1024 0 0 $true
$bmp.Save((Join-Path $assets 'icon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()

# Adaptive foreground: transparent, logo centered in the safe zone.
$canvas = New-Canvas 1024
$bmp = $canvas[0]; $g = $canvas[1]
$g.Clear([System.Drawing.Color]::Transparent)
Draw-Logo $g 680 172 172 $true
$bmp.Save((Join-Path $assets 'adaptive-icon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()

# Splash: 1284x2778 dark canvas with centered mark and wordmark.
$w = 1284; $h = 2778
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.Clear([System.Drawing.ColorTranslator]::FromHtml('#101418'))

# subtle radial glow
$glow = New-Object System.Drawing.Drawing2D.GraphicsPath
$glow.AddEllipse(($w / 2 - 470), 560, 940, 940)
$glowBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($glow)
$glowBrush.CenterColor = [System.Drawing.Color]::FromArgb(38, 148, 125, 255)
$glowBrush.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 16, 20, 24))
$g.FillPath($glowBrush, $glow)
$glowBrush.Dispose(); $glow.Dispose()

$logoSize = 360
Draw-Logo $g $logoSize (($w - $logoSize) / 2) 900 $true

$titleFont = New-Object System.Drawing.Font('Segoe UI', 86, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$titleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#e1e2e9'))
$format = New-Object System.Drawing.StringFormat
$format.Alignment = [System.Drawing.StringAlignment]::Center
$g.DrawString('Rajma Chawal', $titleFont, $titleBrush, (New-Object System.Drawing.RectangleF(0, 1320, $w, 110)), $format)

$subFont = New-Object System.Drawing.Font('Consolas', 30, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$subBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#938ea1'))
$g.DrawString('NEXUS  /  ANDROID AI CODING AGENT', $subFont, $subBrush, (New-Object System.Drawing.RectangleF(0, 1450, $w, 50)), $format)

$linePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(60, 202, 190, 255), 3)
$g.DrawLine($linePen, ($w / 2 - 60), 1570, ($w / 2 + 60), 1570)
$linePen.Dispose()

$bmp.Save((Join-Path $assets 'splash.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$format.Dispose(); $titleFont.Dispose(); $titleBrush.Dispose(); $subFont.Dispose(); $subBrush.Dispose()
$g.Dispose(); $bmp.Dispose()

Write-Output 'Generated icon.png, adaptive-icon.png and splash.png'
