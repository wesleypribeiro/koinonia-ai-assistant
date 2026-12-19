package dev.koinonia.lili_ai

import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var listeningView: WebView? = null

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    listeningView = webView
  }

  override fun onPause() {
    super.onPause()
    // O Wry pausa o WebView mesmo quando há uma sessão de voz em curso.
    // A Activity continua pausada e a tela permanece bloqueada.
    if (LiliListeningService.isRunning && !isFinishing) {
      listeningView?.onResume()
    }
  }

  override fun onDestroy() {
    listeningView = null
    if (LiliListeningService.isRunning) {
      stopService(android.content.Intent(this, LiliListeningService::class.java))
    }
    super.onDestroy()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }
}
