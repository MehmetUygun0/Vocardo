param(
  [string]$BrandDirectory = (Join-Path $PSScriptRoot '..\assets\branding')
)

$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$source = @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Runtime.InteropServices;

public static class VocardoBrandAssetGenerator
{
    private static Bitmap LoadArgb(string path)
    {
        using (var source = new Bitmap(path))
        {
            var copy = new Bitmap(source.Width, source.Height, PixelFormat.Format32bppArgb);
            using (var graphics = Graphics.FromImage(copy))
            {
                Configure(graphics);
                graphics.DrawImage(source, 0, 0, source.Width, source.Height);
            }

            return copy;
        }
    }

    private static void Configure(Graphics graphics)
    {
        graphics.CompositingMode = CompositingMode.SourceOver;
        graphics.CompositingQuality = CompositingQuality.HighQuality;
        graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
        graphics.PixelOffsetMode = PixelOffsetMode.HighQuality;
        graphics.SmoothingMode = SmoothingMode.HighQuality;
        graphics.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
    }

    private static void DrawContained(Graphics graphics, Bitmap source, Rectangle bounds)
    {
        var scale = Math.Min((double)bounds.Width / source.Width, (double)bounds.Height / source.Height);
        var width = Math.Max(1, (int)Math.Round(source.Width * scale));
        var height = Math.Max(1, (int)Math.Round(source.Height * scale));
        var x = bounds.X + (bounds.Width - width) / 2;
        var y = bounds.Y + (bounds.Height - height) / 2;
        graphics.DrawImage(source, new Rectangle(x, y, width, height));
    }

    public static void SaveTransparentLogo(string sourcePath, string outputPath, int size, int markSize)
    {
        using (var source = LoadArgb(sourcePath))
        using (var output = new Bitmap(size, size, PixelFormat.Format32bppArgb))
        using (var graphics = Graphics.FromImage(output))
        {
            Configure(graphics);
            graphics.Clear(Color.Transparent);
            var offset = (size - markSize) / 2;
            DrawContained(graphics, source, new Rectangle(offset, offset, markSize, markSize));
            output.Save(outputPath, ImageFormat.Png);
        }
    }

    public static void SaveAppIcon(string sourcePath, string outputPath, int size, int markSize)
    {
        using (var source = LoadArgb(sourcePath))
        using (var output = new Bitmap(size, size, PixelFormat.Format24bppRgb))
        using (var graphics = Graphics.FromImage(output))
        {
            Configure(graphics);
            using (var background = new LinearGradientBrush(
                new Rectangle(0, 0, size, size),
                Color.FromArgb(255, 250, 253, 255),
                Color.FromArgb(255, 226, 242, 255),
                45f))
            {
                graphics.FillRectangle(background, 0, 0, size, size);
            }

            var offset = (size - markSize) / 2;
            DrawContained(graphics, source, new Rectangle(offset, offset, markSize, markSize));
            output.Save(outputPath, ImageFormat.Png);
        }
    }

    public static void SaveMonochrome(string sourcePath, string outputPath, int size, int markSize, Color tint)
    {
        using (var source = LoadArgb(sourcePath))
        using (var output = new Bitmap(size, size, PixelFormat.Format32bppArgb))
        {
            using (var graphics = Graphics.FromImage(output))
            {
                Configure(graphics);
                graphics.Clear(Color.Transparent);
                var offset = (size - markSize) / 2;
                DrawContained(graphics, source, new Rectangle(offset, offset, markSize, markSize));
            }

            var bounds = new Rectangle(0, 0, size, size);
            var data = output.LockBits(bounds, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            try
            {
                var byteCount = Math.Abs(data.Stride) * data.Height;
                var pixels = new byte[byteCount];
                Marshal.Copy(data.Scan0, pixels, 0, byteCount);

                for (var index = 0; index < pixels.Length; index += 4)
                {
                    if (pixels[index + 3] == 0) continue;
                    pixels[index] = tint.B;
                    pixels[index + 1] = tint.G;
                    pixels[index + 2] = tint.R;
                }

                Marshal.Copy(pixels, 0, data.Scan0, byteCount);
            }
            finally
            {
                output.UnlockBits(data);
            }

            output.Save(outputPath, ImageFormat.Png);
        }
    }

    public static void SaveSplash(string sourcePath, string outputPath, Color captionColor)
    {
        const int width = 512;
        const int height = 640;

        using (var source = LoadArgb(sourcePath))
        using (var output = new Bitmap(width, height, PixelFormat.Format32bppArgb))
        using (var graphics = Graphics.FromImage(output))
        {
            Configure(graphics);
            graphics.Clear(Color.Transparent);
            DrawContained(graphics, source, new Rectangle(36, 32, 440, 440));

            using (var font = new Font("Segoe UI", 28f, FontStyle.Regular, GraphicsUnit.Pixel))
            using (var brush = new SolidBrush(captionColor))
            using (var format = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center })
            {
                graphics.DrawString("by mehmet uygun", font, brush, new RectangleF(0, 496, width, 52), format);
            }

            output.Save(outputPath, ImageFormat.Png);
        }
    }
}
'@

$drawingAssemblies = @(
  [System.Drawing.Bitmap].Assembly.Location
  [System.Drawing.Rectangle].Assembly.Location
  (Join-Path $PSHOME 'System.Private.Windows.GdiPlus.dll')
  (Join-Path $PSHOME 'System.Private.Windows.Core.dll')
)
Add-Type -TypeDefinition $source -ReferencedAssemblies $drawingAssemblies

$brandPath = [System.IO.Path]::GetFullPath($BrandDirectory)
$masterPath = Join-Path $brandPath 'vocardo-logo-master.png'

if (-not (Test-Path -LiteralPath $masterPath)) {
  throw "Ana logo bulunamadı: $masterPath"
}

[System.IO.Directory]::CreateDirectory($brandPath) | Out-Null

[VocardoBrandAssetGenerator]::SaveTransparentLogo($masterPath, (Join-Path $brandPath 'vocardo-logo-transparent-1024.png'), 1024, 900)
[VocardoBrandAssetGenerator]::SaveAppIcon($masterPath, (Join-Path $brandPath 'app-icon-1024.png'), 1024, 760)
[VocardoBrandAssetGenerator]::SaveAppIcon($masterPath, (Join-Path $brandPath 'play-store-icon-512.png'), 512, 380)
[VocardoBrandAssetGenerator]::SaveTransparentLogo($masterPath, (Join-Path $brandPath 'android-adaptive-foreground-1024.png'), 1024, 640)
[VocardoBrandAssetGenerator]::SaveMonochrome($masterPath, (Join-Path $brandPath 'android-adaptive-monochrome-1024.png'), 1024, 640, [System.Drawing.Color]::White)
[VocardoBrandAssetGenerator]::SaveAppIcon($masterPath, (Join-Path $brandPath 'android-adaptive-preview-1024.png'), 1024, 640)
[VocardoBrandAssetGenerator]::SaveAppIcon($masterPath, (Join-Path $brandPath 'favicon-48.png'), 48, 36)
[VocardoBrandAssetGenerator]::SaveSplash($masterPath, (Join-Path $brandPath 'splash-light-512x640.png'), [System.Drawing.Color]::FromArgb(255, 70, 97, 122))
[VocardoBrandAssetGenerator]::SaveSplash($masterPath, (Join-Path $brandPath 'splash-dark-512x640.png'), [System.Drawing.Color]::FromArgb(255, 215, 229, 243))

Get-ChildItem -LiteralPath $brandPath -File | Sort-Object Name | Select-Object Name, Length
