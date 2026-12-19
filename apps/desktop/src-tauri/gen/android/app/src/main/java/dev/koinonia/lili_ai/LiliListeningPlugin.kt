package dev.koinonia.lili_ai

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import app.tauri.annotation.Command
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

/**
 * Plugin Tauri `lili-listening` (tarefa 4.2).
 *
 * O lado Rust (`src-tauri/src/mobile.rs`) chama estes comandos via
 * `run_mobile_plugin`; o app web também pode chamá-los direto
 * (`plugin:lili-listening|<comando>`). Nenhum áudio passa por aqui: o serviço só mantém o processo em primeiro plano para a
 * webview continuar captando o microfone — a detecção da palavra
 * "Lili" continua no app web (openWakeWord/WASM).
 */
class LiliListeningPlugin(private val activity: Activity) : Plugin(activity) {

  /** Liga o serviço em primeiro plano (notificação "Ouvindo por 'Lili...'"). */
  @Command
  fun start(invoke: Invoke) {
    if (android.os.Build.VERSION.SDK_INT >= 33 &&
        activity.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) !=
          android.content.pm.PackageManager.PERMISSION_GRANTED) {
      activity.runOnUiThread {
        activity.requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 4102)
      }
    }
    val intent = Intent(activity, LiliListeningService::class.java)
    ContextCompat.startForegroundService(activity, intent)
    invoke.resolve(JSObject().apply { put("running", true) })
  }

  /** Para o serviço em primeiro plano (a notificação some). */
  @Command
  fun stop(invoke: Invoke) {
    activity.stopService(Intent(activity, LiliListeningService::class.java))
    invoke.resolve(JSObject().apply { put("running", false) })
  }

  /** Informa se o serviço em primeiro plano está rodando. */
  @Command
  fun isRunning(invoke: Invoke) {
    invoke.resolve(JSObject().apply { put("running", LiliListeningService.isRunning) })
  }

  /**
   * Informa se o app está isento da otimização de bateria. Sem a
   * isenção, o sistema pode matar o serviço em segundo plano.
   */
  @Command
  fun isIgnoringBatteryOptimizations(invoke: Invoke) {
    val powerManager = activity.getSystemService(Context.POWER_SERVICE) as PowerManager
    invoke.resolveObject(powerManager.isIgnoringBatteryOptimizations(activity.packageName))
  }

  /**
   * Abre a tela do sistema para pedir a isenção de otimização de
   * bateria — o usuário confirma lá; o app não concede sozinho.
   */
  @Command
  fun openBatteryOptimizationSettings(invoke: Invoke) {
    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
      data = Uri.parse("package:${activity.packageName}")
    }
    activity.startActivity(intent)
    invoke.resolve()
  }
}
