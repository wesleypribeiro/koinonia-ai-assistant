/** A página web comum não tem ponte nativa. Serializar evita religar após parar. */
type Bridge = {
  invoke(command: string, args: { listening: boolean }): Promise<unknown>;
};
let pending: Promise<unknown> = Promise.resolve();
export function syncListening(listening: boolean): Promise<unknown> {
  const bridge = (window as Window & { __TAURI_INTERNALS__?: Bridge })
    .__TAURI_INTERNALS__;
  if (!bridge?.invoke) return Promise.resolve();
  pending = pending
    .catch(() => undefined)
    .then(() => bridge.invoke("set_listening", { listening }));
  return pending;
}
