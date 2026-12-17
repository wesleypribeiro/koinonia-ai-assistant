import { afterEach, describe, expect, it, vi } from "vitest";

const { loadCalls, MockGLTFLoader } = vi.hoisted(() => {
  const loadCalls: {
    url: string;
    onLoad: (gltf: unknown) => void;
    onError: (error: Error) => void;
  }[] = [];
  const MockGLTFLoader = vi.fn(
    class {
      load(
        url: string,
        onLoad: (gltf: unknown) => void,
        _onProgress: unknown,
        onError: (error: Error) => void,
      ) {
        loadCalls.push({ url, onLoad, onError });
      }
    },
  );
  return { loadCalls, MockGLTFLoader };
});

vi.mock("three/addons/loaders/GLTFLoader.js", () => ({
  GLTFLoader: MockGLTFLoader,
}));

import {
  isWebKitEngine,
  loadAvatarModel,
  shouldHideImageBitmap,
} from "./avatar-loader";

const WEBKITGTK_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
const SAFARI_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15";
const CHROME_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ANDROID_WEBVIEW_UA =
  "Mozilla/5.0 (Linux; Android 14; SM-S928B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36";

function stubUserAgent(userAgent: string) {
  vi.stubGlobal("navigator", { userAgent });
}

describe("isWebKitEngine", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detecta o WebKitGTK do webview do Tauri no Fedora", () => {
    stubUserAgent(WEBKITGTK_UA);
    expect(isWebKitEngine()).toBe(true);
  });

  it("detecta o Safari", () => {
    stubUserAgent(SAFARI_UA);
    expect(isWebKitEngine()).toBe(true);
  });

  it("não detecta o Chrome, mesmo com Safari no UA", () => {
    stubUserAgent(CHROME_UA);
    expect(isWebKitEngine()).toBe(false);
  });

  it("não detecta o webview do Android (tem Chrome e Android no UA)", () => {
    stubUserAgent(ANDROID_WEBVIEW_UA);
    expect(isWebKitEngine()).toBe(false);
  });
});

describe("shouldHideImageBitmap", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("esconde no WebKitGTK e no Safari", () => {
    stubUserAgent(WEBKITGTK_UA);
    expect(shouldHideImageBitmap()).toBe(true);
    stubUserAgent(SAFARI_UA);
    expect(shouldHideImageBitmap()).toBe(true);
  });

  it("esconde no webview do Android (avatar cinza no S24)", () => {
    stubUserAgent(ANDROID_WEBVIEW_UA);
    expect(shouldHideImageBitmap()).toBe(true);
  });

  it("não esconde no Chrome de desktop", () => {
    stubUserAgent(CHROME_UA);
    expect(shouldHideImageBitmap()).toBe(false);
  });
});

describe("loadAvatarModel no WebKit", () => {
  const originalCreateImageBitmap = vi.fn();
  const fakeGltf = { scene: {} };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    loadCalls.length = 0;
  });

  it("esconde o createImageBitmap durante o carregamento e restaura depois", async () => {
    stubUserAgent(WEBKITGTK_UA);
    vi.stubGlobal("createImageBitmap", originalCreateImageBitmap);

    const promise = loadAvatarModel("/avatar/lili.glb");
    expect(loadCalls).toHaveLength(1);
    expect(loadCalls[0].url).toBe("/avatar/lili.glb");
    // Enquanto o GLTFLoader ainda não terminou, o caminho de ImageBitmap
    // tem que estar desligado para ele usar o TextureLoader comum.
    expect(window.createImageBitmap).toBeUndefined();

    loadCalls[0].onLoad(fakeGltf);
    await expect(promise).resolves.toBe(fakeGltf);
    expect(window.createImageBitmap).toBe(originalCreateImageBitmap);
  });

  it("restaura o createImageBitmap mesmo quando o carregamento falha", async () => {
    stubUserAgent(WEBKITGTK_UA);
    vi.stubGlobal("createImageBitmap", originalCreateImageBitmap);

    const promise = loadAvatarModel("/avatar/lili.glb");
    expect(window.createImageBitmap).toBeUndefined();

    const error = new Error("modelo ausente");
    loadCalls[0].onError(error);
    await expect(promise).rejects.toBe(error);
    expect(window.createImageBitmap).toBe(originalCreateImageBitmap);
  });

  it("não mexe no createImageBitmap no Chrome", async () => {
    stubUserAgent(CHROME_UA);
    vi.stubGlobal("createImageBitmap", originalCreateImageBitmap);

    const promise = loadAvatarModel("/avatar/lili.glb");
    expect(window.createImageBitmap).toBe(originalCreateImageBitmap);

    loadCalls[0].onLoad(fakeGltf);
    await expect(promise).resolves.toBe(fakeGltf);
    expect(window.createImageBitmap).toBe(originalCreateImageBitmap);
  });

  it("esconde o createImageBitmap no webview do Android e restaura depois", async () => {
    stubUserAgent(ANDROID_WEBVIEW_UA);
    vi.stubGlobal("createImageBitmap", originalCreateImageBitmap);

    const promise = loadAvatarModel("/avatar/lili.glb");
    expect(loadCalls).toHaveLength(1);
    expect(window.createImageBitmap).toBeUndefined();

    loadCalls[0].onLoad(fakeGltf);
    await expect(promise).resolves.toBe(fakeGltf);
    expect(window.createImageBitmap).toBe(originalCreateImageBitmap);
  });
});
