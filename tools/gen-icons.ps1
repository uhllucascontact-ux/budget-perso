# tools/gen-icons.ps1 — génère les icônes de l'application BudgetPerso.
# PowerShell + System.Drawing : aucune dépendance externe. Script rejouable.
#
# Usage : powershell -ExecutionPolicy Bypass -File tools/gen-icons.ps1
#
# Sorties (public/icons/) :
#   icon-192.png          — icône arrondie 192 px (manifest, purpose "any")
#   icon-512.png          — icône arrondie 512 px (manifest, purpose "any")
#   icon-maskable-512.png — fond plein, motif dans la zone sûre (purpose "maskable")
#   apple-touch-icon.png  — 180 px, fond opaque plein (iOS)
#
# Design : dégradé vertical indigo profond → bleu vif, portefeuille blanc
# stylisé (corps + rabat + fente) et flèche de courbe ascendante verte.
# Formes plates, ~15 % de marge autour du motif, sans texte.

Add-Type -AssemblyName System.Drawing

$racine = Split-Path -Parent $PSScriptRoot
$dossierSortie = Join-Path $racine 'public\icons'
New-Item -ItemType Directory -Force -Path $dossierSortie | Out-Null

# Palette (§ brief) — #4F46E5 haut, #3730A3 bas, #22C55E accent, blanc motif.
$couleurHaut = [System.Drawing.Color]::FromArgb(255, 79, 70, 229)
$couleurBas = [System.Drawing.Color]::FromArgb(255, 55, 48, 163)
$couleurVert = [System.Drawing.Color]::FromArgb(255, 34, 197, 94)
$couleurBlanc = [System.Drawing.Color]::FromArgb(255, 255, 255, 255)
$couleurFente = [System.Drawing.Color]::FromArgb(255, 199, 210, 254) # #C7D2FE

function New-RectangleArrondi {
  param([float]$x, [float]$y, [float]$l, [float]$h, [float]$r)
  $chemin = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = [Math]::Max(0.1, $r) * 2
  $chemin.AddArc($x, $y, $d, $d, 180, 90)
  $chemin.AddArc($x + $l - $d, $y, $d, $d, 270, 90)
  $chemin.AddArc($x + $l - $d, $y + $h - $d, $d, $d, 0, 90)
  $chemin.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $chemin.CloseFigure()
  return $chemin
}

function New-Icône {
  param(
    [int]$Taille,
    [string]$Chemin,
    [double]$RayonCoin = 0.20,   # fraction du côté (0 = plein)
    [double]$EchelleMotif = 1.0  # 1.0 = marges normales ; 0.85 = zone sûre maskable
  )

  $bmp = New-Object System.Drawing.Bitmap($Taille, $Taille)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  # --- Fond : dégradé vertical haut → bas --------------------------------
  $fond = New-Object System.Drawing.RectangleF(0, 0, $Taille, $Taille)
  $degrade = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $fond, $couleurHaut, $couleurBas,
    [System.Drawing.Drawing2D.LinearGradientMode]::Vertical)
  if ($RayonCoin -gt 0) {
    $cheminFond = New-RectangleArrondi 0 0 $Taille $Taille ($RayonCoin * $Taille)
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.FillPath($degrade, $cheminFond)
  } else {
    $g.FillRectangle($degrade, $fond)
  }

  # --- Motif : repère factorisé, centré ---------------------------------
  $S = $Taille * $EchelleMotif
  $o = ($Taille - $S) / 2

  # Flèche verte : courbe ascendante qui sort du portefeuille (haut-droit).
  $points = [System.Drawing.PointF[]]@(
    (New-Object System.Drawing.PointF(($o + 0.44 * $S), ($o + 0.42 * $S))),
    (New-Object System.Drawing.PointF(($o + 0.58 * $S), ($o + 0.30 * $S))),
    (New-Object System.Drawing.PointF(($o + 0.72 * $S), ($o + 0.21 * $S)))
  )
  $pen = New-Object System.Drawing.Pen($couleurVert, (0.055 * $S))
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $g.DrawCurve($pen, $points)

  # Tête de flèche (triangle) à l'extrémité, orientée selon la tangente finale.
  $p = $points[2]
  $dx = 1.0; $dy = -0.65; $norm = [Math]::Sqrt($dx * $dx + $dy * $dy)
  $ux = $dx / $norm; $uy = $dy / $norm
  $long = 0.115 * $S; $larg = 0.065 * $S
  $baseX = $p.X - $ux * $long; $baseY = $p.Y - $uy * $long
  $px = -$uy * $larg; $py = $ux * $larg
  $tete = [System.Drawing.PointF[]]@(
    $p,
    (New-Object System.Drawing.PointF(($baseX + $px), ($baseY + $py))),
    (New-Object System.Drawing.PointF(($baseX - $px), ($baseY - $py)))
  )
  $g.FillPolygon((New-Object System.Drawing.SolidBrush($couleurVert)), $tete)

  # Portefeuille : rabat (arrière-plan) puis corps, blancs plats.
  $brosseBlanche = New-Object System.Drawing.SolidBrush($couleurBlanc)
  $rabat = New-RectangleArrondi ($o + 0.20 * $S) ($o + 0.335 * $S) (0.34 * $S) (0.16 * $S) (0.03 * $S)
  $g.FillPath($brosseBlanche, $rabat)
  $corps = New-RectangleArrondi ($o + 0.17 * $S) ($o + 0.42 * $S) (0.52 * $S) (0.31 * $S) (0.045 * $S)
  $g.FillPath($brosseBlanche, $corps)

  # Fente horizontale arrondie (poche) sur le corps du portefeuille.
  $brosseFente = New-Object System.Drawing.SolidBrush($couleurFente)
  $fente = New-RectangleArrondi ($o + 0.42 * $S) ($o + 0.55 * $S) (0.21 * $S) (0.075 * $S) (0.037 * $S)
  $g.FillPath($brosseFente, $fente)

  $g.Dispose()
  $bmp.Save($Chemin, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Host "généré : $Chemin ($Taille px)"
}

New-Icône -Taille 192 -Chemin (Join-Path $dossierSortie 'icon-192.png')
New-Icône -Taille 512 -Chemin (Join-Path $dossierSortie 'icon-512.png')
New-Icône -Taille 512 -Chemin (Join-Path $dossierSortie 'icon-maskable-512.png') -RayonCoin 0 -EchelleMotif 0.85
New-Icône -Taille 180 -Chemin (Join-Path $dossierSortie 'apple-touch-icon.png') -RayonCoin 0

Write-Host 'Icônes générées dans public/icons/.'
