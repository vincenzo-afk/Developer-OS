import { useEffect, useRef } from "react";
import type { Config } from "@/lib/config";
import { themes, type Theme } from "@/lib/themes";
import { wallpaperImage } from "@/lib/wallpapers";
import type { CustomWallpaper } from "@/lib/customWallpaper";

const GLYPHS = "アイウエオカキクケコサシスセソタチツテト0123456789<>/*+=";

function DigitalRain({
  color,
  base,
  animate,
}: {
  color: string;
  base: string;
  animate: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const cell = 18;
    let drops: number[] = [];
    let frame = 0;
    let last = 0;

    const step = () => {
      context.fillStyle = `${base}1f`;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = color;
      context.font = `${cell - 3}px monospace`;
      drops.forEach((y, column) => {
        const glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        context.fillText(glyph, column * cell, y * cell);
        drops[column] =
          y * cell > canvas.height && Math.random() > 0.97 ? 0 : y + 1;
      });
    };
    const reset = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      context.fillStyle = base;
      context.fillRect(0, 0, canvas.width, canvas.height);
      drops = Array.from(
        { length: Math.ceil(canvas.width / cell) },
        () => Math.random() * -60
      ).map(Math.floor);
      // Settle into a filled frame so a still image also looks complete.
      for (let index = 0; index < 90; index += 1) step();
    };
    const loop = (time: number) => {
      frame = requestAnimationFrame(loop);
      if (time - last < 60) return;
      last = time;
      step();
    };
    reset();
    window.addEventListener("resize", reset);
    if (animate) frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", reset);
    };
  }, [color, base, animate]);
  return <canvas ref={ref} />;
}

export function Wallpaper({
  config,
  accent,
  custom,
}: {
  config: Config;
  accent: string;
  custom: CustomWallpaper | null;
}) {
  const theme: Theme = themes[config.theme];
  return (
    <div className="wallpaper" aria-hidden="true">
      {custom ? (
        custom.kind === "video" ? (
          <video src={custom.src} autoPlay muted loop playsInline />
        ) : (
          <img src={custom.src} alt="" />
        )
      ) : config.wallpaper === "rain" ? (
        <DigitalRain
          color={accent}
          base={theme.desktop}
          animate={config.motion !== "off"}
        />
      ) : (
        <div
          style={{
            backgroundImage: wallpaperImage(config.wallpaper, {
              base: theme.desktop,
              accent,
              mode: theme.mode,
            }),
          }}
        />
      )}
      <i style={{ opacity: config.wallpaperDim / 100 }} />
    </div>
  );
}
