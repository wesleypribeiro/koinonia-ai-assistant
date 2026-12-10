import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Validação da PWA (change versoes-fedora-android, tarefa 2.1): o
 * manifesto é válido, os ícones existem com os tamanhos declarados e
 * o service worker tem os tratadores de instalação e busca. A
 * instalação real e a escuta com o app aberto só são verificáveis num
 * navegador real (tarefa 5.5 da change).
 */

const PUBLIC_DIR = join(__dirname, "..", "public");

function readPngSize(path: string): { width: number; height: number } {
  const buffer = readFileSync(path);
  // Assinatura PNG + dimensões no chunk IHDR (bytes 16–23).
  expect(buffer.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  );
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

describe("manifesto PWA", () => {
  it("é um JSON válido com os campos obrigatórios", () => {
    const manifest = JSON.parse(
      readFileSync(join(PUBLIC_DIR, "manifest.webmanifest"), "utf-8"),
    ) as {
      name: string;
      short_name: string;
      start_url: string;
      display: string;
      background_color: string;
      theme_color: string;
      icons: { src: string; sizes: string; type: string }[];
    };
    expect(manifest.name).toBe("Lili AI");
    expect(manifest.short_name).toBe("Lili AI");
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.background_color).toBe("#05080f");
    expect(manifest.theme_color).toBe("#05080f");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  });

  it("declara ícones 192 e 512 que existem com esses tamanhos", () => {
    const manifest = JSON.parse(
      readFileSync(join(PUBLIC_DIR, "manifest.webmanifest"), "utf-8"),
    ) as { icons: { src: string; sizes: string }[] };
    for (const sizes of ["192x192", "512x512"]) {
      const icon = manifest.icons.find((entry) => entry.sizes === sizes);
      expect(icon).toBeDefined();
      const path = join(PUBLIC_DIR, icon!.src.replace(/^\//, ""));
      expect(existsSync(path)).toBe(true);
      const [width] = sizes.split("x").map(Number);
      const png = readPngSize(path);
      expect(png.width).toBe(width);
      expect(png.height).toBe(width);
    }
  });
});

describe("service worker", () => {
  it("existe e trata instalação, ativação e busca", () => {
    const path = join(PUBLIC_DIR, "sw.js");
    expect(existsSync(path)).toBe(true);
    const source = readFileSync(path, "utf-8");
    expect(source).toContain('addEventListener("install"');
    expect(source).toContain('addEventListener("activate"');
    expect(source).toContain('addEventListener("fetch"');
    // A interface é cacheada; as chamadas ao backend, nunca.
    expect(source).toContain("caches");
    expect(source).toContain("open(CACHE_NAME");
    expect(source).toContain('request.method !== "GET"');
  });
});
