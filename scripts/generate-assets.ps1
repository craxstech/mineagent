# Generates the Rajma Chawal launcher icon, adaptive foreground and splash.
# Graphite & Ember palette: cream field, graphite bowl, rajma beans, ember rim.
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
  $script:s = $size / 100.0
  $script:offsetX = $offsetX
  $script:offsetY = $offsetY
  function P([single]$v) { return $v * $script:s }
  function PX([single]$v) { return $script:offsetX + $v * $script:s }
  function PY([single]$v) { return $script:offsetY + $v * $script:s }

  if ($withBackground) {
    $bg = New-RoundedPath (PX 0) (PY 0) (P 100) (P 100) (P 26)
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#F6F1E7'))
    $g.FillPath($brush, $bg)
    $brush.Dispose()
    $borderPen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#E5DCCB'), (P 1.5))
    $g.DrawPath($borderPen, $bg)
    $borderPen.Dispose()
    $bg.Dispose()
  }

  # Steam
  $steamPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(120, 184, 174, 157), (P 2.6))
  $steamPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $steamPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($steamPen, (PX 36), (PY 33), (PX 31), (PY 27), (PX 38), (PY 23), (PX 34), (PY 16))
  $steamPen.Color = [System.Drawing.Color]::FromArgb(92, 184, 174, 157)
  $g.DrawBezier($steamPen, (PX 51), (PY 30), (PX 47), (PY 24), (PX 54), (PY 20), (PX 50), (PY 13))
  $steamPen.Color = [System.Drawing.Color]::FromArgb(112, 184, 174, 157)
  $g.DrawBezier($steamPen, (PX 66), (PY 34), (PX 62), (PY 28), (PX 69), (PY 24), (PX 65), (PY 18))
  $steamPen.Dispose()

  # Bowl body
  $bowl = New-Object System.Drawing.Drawing2D.GraphicsPath
  $bowl.StartFigure()
  $bowl.AddLine((PX 15.5), (PY 55.5), (PX 84.5), (PY 55.5))
  $bowl.AddBezier((PX 84.5), (PY 55.5), (PX 83.4), (PY 76.2), (PX 70.6), (PY 88.2), (PX 50), (PY 88.2))
  $bowl.AddBezier((PX 50), (PY 88.2), (PX 29.4), (PY 88.2), (PX 16.6), (PY 76.2), (PX 15.5), (PY 55.5))
  $bowl.CloseFigure()
  $bowlBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.PointF((PX 50), (PY 55))),
    (New-Object System.Drawing.PointF((PX 50), (PY 88))),
    [System.Drawing.ColorTranslator]::FromHtml('#33352F'),
    [System.Drawing.ColorTranslator]::FromHtml('#171915')
  )
  $g.FillPath($bowlBrush, $bowl)
  $bowlBrush.Dispose()
  $bowl.Dispose()

  # Bowl highlight
  $bowlPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(120, 74, 76, 69), (P 2.2))
  $bowlPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $bowlPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawBezier($bowlPen, (PX 22), (PY 63), (PX 25.6), (PY 76), (PX 35.4), (PY 82.8), (PX 48), (PY 84))
  $bowlPen.Dispose()

  # Rice mound
  $rice = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#F1E8D7'))
  $g.FillEllipse($rice, (PX 20), (PY 42), (P 60), (P 21))
  $rice.Dispose()
  $riceInner = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#FFFDF6'))
  $g.FillEllipse($riceInner, (PX 23), (PY 43.3), (P 54), (P 16.4))
  $riceInner.Dispose()

  # Rice grains
  $grainColors = @('#FFFFFF', '#FFFDF7', '#FFFFFF', '#FDF8EE', '#FFFFFF')
  $grains = @(
    @(34, 50, 4.6, 1.9, -18),
    @(43, 54, 4.4, 1.8, 12),
    @(55, 49, 4.8, 1.9, -8),
    @(66, 53, 4.3, 1.8, 20),
    @(49, 56, 4.0, 1.6, 6)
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

  # Rajma beans: kidney-ish rounded forms with a soft highlight.
  $beanBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#9B3A44'))
  $beanHighlight = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(120, 217, 138, 130))
  $beans = @(
    @(36, 44, 9.0, 6.6, -22),
    @(61, 43, 8.6, 6.3, 18),
    @(49, 49, 8.0, 5.8, -6)
  )
  foreach ($b in $beans) {
    $state = $g.Save()
    $g.TranslateTransform((PX $b[0]), (PY $b[1]))
    $g.RotateTransform([single]$b[4])
    $g.FillEllipse($beanBrush, [single](-$b[2] / 2 * $s), [single](-$b[3] / 2 * $s), [single]($b[2] * $s), [single]($b[3] * $s))
    $g.FillEllipse($beanHighlight, [single](-$b[2] / 2 * 0.5 * $s), [single](-$b[3] / 2 * 0.62 * $s), [single]($b[2] * 0.55 * $s), [single]($b[3] * 0.28 * $s))
    $g.Restore($state)
  }
  $beanBrush.Dispose()
  $beanHighlight.Dispose()

  # Coriander
  $green = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#6FAF7E'))
  $g.FillEllipse($green, (PX 61.2), (PY 45.0), (P 4.2), (P 2.8))
  $g.FillEllipse($green, (PX 64.8), (PY 46.6), (P 3.6), (P 2.4))
  $g.FillEllipse($green, (PX 31.6), (PY 45.0), (P 3.4), (P 2.3))
  $green.Dispose()

  # Ember front lip, drawn after the rice so it sits over the lower edge.
  $rimRect = New-Object System.Drawing.RectangleF((PX 15.3), (PY 46.8), (P 69.4), (P 17.2))
  $rimPen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml('#D88B55'), (P 3.4))
  $rimPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $rimPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawArc($rimPen, $rimRect, 0, 180)
  $rimPen.Dispose()

  # Rim shine
  $shinePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(115, 240, 177, 131), (P 1.2))
  $shinePen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $shinePen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $g.DrawArc($shinePen, $rimRect, 4, 172)
  $shinePen.Dispose()
}

# Launcher icon: cream tile, full bleed.
$canvas = New-Canvas 1024
$bmp = $canvas[0]; $g = $canvas[1]
$g.Clear([System.Drawing.ColorTranslator]::FromHtml('#F5F4F0'))
Draw-Logo $g 1024 0 0 $true
$bmp.Save((Join-Path $assets 'icon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()

# Adaptive foreground: transparent canvas, logo inside the 66% safe zone.
$canvas = New-Canvas 1024
$bmp = $canvas[0]; $g = $canvas[1]
$g.Clear([System.Drawing.Color]::Transparent)
Draw-Logo $g 660 182 182 $true
$bmp.Save((Join-Path $assets 'adaptive-icon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()

# Splash: cream canvas with centered mark and wordmark.
$w = 1284; $h = 2778
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.Clear([System.Drawing.ColorTranslator]::FromHtml('#F5F4F0'))

# Warm ember glow behind the mark.
$glow = New-Object System.Drawing.Drawing2D.GraphicsPath
$glow.AddEllipse(($w / 2 - 470), 560, 940, 940)
$glowBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($glow)
$glowBrush.CenterColor = [System.Drawing.Color]::FromArgb(34, 216, 139, 85)
$glowBrush.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 245, 244, 240))
$g.FillPath($glowBrush, $glow)
$glowBrush.Dispose(); $glow.Dispose()

$logoSize = 360
Draw-Logo $g $logoSize (($w - $logoSize) / 2) 900 $true

$titleFont = New-Object System.Drawing.Font('Segoe UI', 86, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$titleBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#222522'))
$format = New-Object System.Drawing.StringFormat
$format.Alignment = [System.Drawing.StringAlignment]::Center
$g.DrawString('Rajma Chawal', $titleFont, $titleBrush, (New-Object System.Drawing.RectangleF(0, 1320, $w, 110)), $format)

$subFont = New-Object System.Drawing.Font('Consolas', 30, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$subBrush = New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml('#6A6D67'))
$g.DrawString('ANDROID AI CODING ASSISTANT', $subFont, $subBrush, (New-Object System.Drawing.RectangleF(0, 1450, $w, 50)), $format)

$linePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(140, 216, 139, 85), 3)
$g.DrawLine($linePen, ($w / 2 - 60), 1570, ($w / 2 + 60), 1570)
$linePen.Dispose()

$bmp.Save((Join-Path $assets 'splash.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$format.Dispose(); $titleFont.Dispose(); $titleBrush.Dispose(); $subFont.Dispose(); $subBrush.Dispose()
$g.Dispose(); $bmp.Dispose()

Write-Output 'Generated icon.png, adaptive-icon.png and splash.png'
