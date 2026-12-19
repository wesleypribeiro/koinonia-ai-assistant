class WakeWordCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel && channel.length > 0) {
      // Copia o quadro antes de postar: o buffer do worklet é reutilizado.
      this.port.postMessage(channel.slice(0));
    }
    return true;
  }
}
registerProcessor("wake-word-capture", WakeWordCaptureProcessor);
