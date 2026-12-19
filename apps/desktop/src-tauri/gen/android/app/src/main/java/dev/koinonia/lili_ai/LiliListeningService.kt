package dev.koinonia.lili_ai

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

/**
 * Serviço em primeiro plano do tipo microfone (tarefa 4.2).
 *
 * Mantém o processo do app em primeiro plano para a escuta continuar
 * com o app em segundo plano e a tela bloqueada. O serviço NÃO
 * captura áudio: a captura continua na webview (o `getUserMedia` do
 * app web); o que o serviço segura é o processo vivo — com um
 * `PARTIAL_WAKE_LOCK`, para a CPU não dormir com a tela bloqueada.
 *
 * Limitações honestas (a validar no aparelho, tarefa 5.4): o sistema
 * pode matar o serviço sob pressão de memória (o `START_STICKY`
 * pede para ele ser recriado, mas alguns fabricantes restringem
 * ainda mais o segundo plano); e a bateria é afetada — o consumo
 * real só se mede no aparelho, sem inventar valores. O serviço para
 * ao desligar a escuta.
 */
class LiliListeningService : Service() {

  companion object {
    const val CHANNEL_ID = "lili-listening"
    const val NOTIFICATION_ID = 1

    /** Verdadeiro enquanto o serviço está rodando (lido pelo plugin). */
    @Volatile
    var isRunning = false
  }

  private var wakeLock: PowerManager.WakeLock? = null

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
    val powerManager = getSystemService(POWER_SERVICE) as PowerManager
    wakeLock = powerManager.newWakeLock(
      PowerManager.PARTIAL_WAKE_LOCK,
      "LiliAI:listening",
    ).apply { setReferenceCounted(false) }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE,
      )
    } else {
      @Suppress("DEPRECATION")
      startForeground(NOTIFICATION_ID, notification)
    }
    wakeLock?.acquire()
    isRunning = true
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    isRunning = false
    wakeLock?.let { if (it.isHeld) it.release() }
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Escuta da Lili",
        NotificationManager.IMPORTANCE_LOW,
      ).apply {
        description = "Indica que a assistente está ouvindo por 'Lili...'"
      }
      getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }
  }

  private fun buildNotification(): Notification {
    val openIntent = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(
        this,
        0,
        it,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle("Lili AI")
      .setContentText("Ouvindo por 'Lili...'")
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentIntent(openIntent)
      .setOngoing(true)
      .build()
  }
}
