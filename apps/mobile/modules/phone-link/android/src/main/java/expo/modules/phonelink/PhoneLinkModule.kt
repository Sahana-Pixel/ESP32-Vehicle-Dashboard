package expo.modules.phonelink

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** What the app's screens need: permissions, settings, and how the background link is doing. */
class PhoneLinkModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PhoneLink")

    Function("status") {
      mapOf(
        "allowed" to isAllowed(context),
        "canOpenApps" to Settings.canDrawOverlays(context),
        "canReachPeople" to PEOPLE.all { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED },
        "canListen" to (context.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED),
        "canLocate" to PLACE.all { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED },
        "link" to PhoneService.linkState
      )
    }

    Function("openAccessSettings") {
      open(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }

    Function("openAppsSettings") {
      open(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}")))
    }

    Function("configure") { address: String, code: String, maps: Boolean, music: Boolean, messages: Boolean, calls: Boolean ->
      Config.save(context, Config(address, code, maps, music, messages, calls))
      PhoneService.reload()
    }
  }

  private fun open(intent: Intent) = context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

  private fun isAllowed(context: Context): Boolean {
    val me = ComponentName(context, PhoneService::class.java)
    return Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
      ?.split(":")?.any { ComponentName.unflattenFromString(it) == me } == true
  }
}

/** Google Maps is on the screen while driving, so this app is in the background and needs the second one too. */
private val PLACE = listOfNotNull(
  android.Manifest.permission.ACCESS_FINE_LOCATION,
  android.Manifest.permission.ACCESS_BACKGROUND_LOCATION.takeIf { Build.VERSION.SDK_INT >= 29 }
)
private val PEOPLE = listOf(android.Manifest.permission.READ_CONTACTS, android.Manifest.permission.CALL_PHONE)

data class Config(
  val address: String = "",
  val code: String = "",
  val maps: Boolean = true,
  val music: Boolean = true,
  val messages: Boolean = true,
  val calls: Boolean = true
) {
  companion object {
    private const val FILE = "phone-link"

    fun load(context: Context): Config = context.getSharedPreferences(FILE, Context.MODE_PRIVATE).run {
      Config(
        getString("address", "") ?: "", getString("code", "") ?: "",
        getBoolean("maps", true), getBoolean("music", true), getBoolean("messages", true), getBoolean("calls", true)
      )
    }

    fun save(context: Context, c: Config) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
      .putString("address", c.address).putString("code", c.code)
      .putBoolean("maps", c.maps).putBoolean("music", c.music)
      .putBoolean("messages", c.messages).putBoolean("calls", c.calls)
      .apply()
  }
}
