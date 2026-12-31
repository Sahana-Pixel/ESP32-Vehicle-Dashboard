package expo.modules.phonelink

import android.app.Notification
import android.app.PendingIntent
import android.app.RemoteInput
import android.app.SearchManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.Drawable
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.browse.MediaBrowser
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.provider.MediaStore
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.telephony.PhoneNumberUtils
import android.telephony.TelephonyManager
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject

/**
 * Runs in the background once the owner allows notification access. It tells the car display what
 * Google Maps, the music player, messages and calls are showing, and does what the car asks for.
 * It works with any music or messaging app, because Android describes them all the same way.
 */
class PhoneService : NotificationListenerService() {
  private lateinit var thread: HandlerThread
  private lateinit var handler: Handler
  private lateinit var link: CarLink
  private lateinit var voice: Voice
  private var config = Config()
  private var listening = false

  private var player: MediaController? = null
  private var lastIcon = ""
  private var mapsKey: String? = null
  private var callKey: String? = null
  private val shown = LinkedHashMap<String, String>()
  /** The car's question that the microphone is open for. */
  private var asking: JSONObject? = null
  private val unheard = Runnable { asking?.let { heard(it.optInt("id"), null, "Your phone didn't start listening. Unlock it and try again.") } }

  override fun onCreate() {
    super.onCreate()
    thread = HandlerThread("car-link").also { it.start() }
    handler = Handler(thread.looper)
    voice = Voice(this, handler)
    link = CarLink(this, handler, { linkState = it; follow() }, { sendAll() }, { act(it) })
    running = this
  }

  override fun onDestroy() {
    running = null
    linkState = "off"
    handler.post { letGo(); stopFollowing(); voice.close(); link.stop(); thread.quitSafely() }
    super.onDestroy()
  }

  override fun onListenerConnected() {
    handler.post {
      listening = true
      watchPlayers()
      configure()
    }
  }

  override fun onListenerDisconnected() {
    handler.post {
      listening = false
      letGo()
      stopFollowing()
      player?.unregisterCallback(playing)
      player = null
      link.stop()
    }
    linkState = "off"
  }

  private fun configure() {
    config = Config.load(this)
    link.start(config.address, config.code)
    sendAll()
  }

  private fun sendAll() {
    if (!listening) return
    stopFollowing()
    lastIcon = ""
    mapsKey = null
    callKey = null
    // Tells the car about anything that is no longer there or has been switched off.
    link.send("nav", JSONObject().put("nav", JSONObject.NULL))
    link.send("call", JSONObject().put("call", JSONObject.NULL))
    shown.keys.toList().forEach(::forget)
    val now = try { activeNotifications } catch (e: RuntimeException) { null }
    now?.forEach { read(it, old = true) }
    sendPlayers()
    sendMedia()
    follow()
  }

  // --- where the phone is ----------------------------------------------------
  private var following = false
  private val moved = object : LocationListener {
    override fun onLocationChanged(l: Location) {
      link.send("where", JSONObject().put("where", JSONObject().put("lat", l.latitude).put("lng", l.longitude)))
    }
    // Older Android versions crash without these.
    override fun onProviderEnabled(provider: String) {}
    override fun onProviderDisabled(provider: String) {}
    @Deprecated("Only Android 9 and older call this")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
  }

  /** The place is read only while Google Maps is guiding and the car display is there to show it. */
  private fun follow() {
    val wanted = listening && linkState == "online" && mapsKey != null && allowed(android.Manifest.permission.ACCESS_FINE_LOCATION)
    if (!wanted) return stopFollowing()
    if (following) return
    val places = getSystemService(Context.LOCATION_SERVICE) as LocationManager
    try {
      val from = listOf("fused", LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER).firstOrNull { it in places.allProviders } ?: return
      following = true
      places.getLastKnownLocation(from)?.let { if (System.currentTimeMillis() - it.time < 120_000) moved.onLocationChanged(it) }
      places.requestLocationUpdates(from, 5_000L, 25f, moved, thread.looper)
    } catch (e: RuntimeException) {
      // Permission was taken away, or this phone has no such source. The directions still work.
      stopFollowing()
    }
  }

  private fun stopFollowing() {
    if (!following) return
    following = false
    try { (getSystemService(Context.LOCATION_SERVICE) as LocationManager).removeUpdates(moved) } catch (e: RuntimeException) { }
  }

  // --- notifications ---------------------------------------------------------
  override fun onNotificationPosted(sbn: StatusBarNotification) { handler.post { read(sbn, old = false) } }

  override fun onNotificationRemoved(sbn: StatusBarNotification) {
    handler.post {
      when (sbn.key) {
        mapsKey -> { mapsKey = null; follow(); link.send("nav", JSONObject().put("nav", JSONObject.NULL)) }
        callKey -> { callKey = null; link.send("call", JSONObject().put("call", JSONObject.NULL)) }
        else -> forget(sbn.key)
      }
    }
  }

  private fun forget(key: String) {
    val id = shown.remove(key) ?: return
    link.send("message-$id", JSONObject().put("gone", id))
  }

  private fun read(sbn: StatusBarNotification, old: Boolean) {
    val n = sbn.notification ?: return
    if (sbn.packageName == packageName) return
    val extras = n.extras ?: return
    when {
      sbn.packageName == MAPS -> if (config.maps && sbn.isOngoing) readMaps(sbn, extras)
      n.category == Notification.CATEGORY_CALL -> if (config.calls) readCall(sbn, extras)
      // Messages from before the drive stay on the phone.
      config.messages && !old -> readMessage(sbn, extras)
    }
  }

  private fun Bundle.words(key: String, limit: Int = 160) = clip(getCharSequence(key)?.toString(), limit)

  private fun readMaps(sbn: StatusBarNotification, extras: Bundle) {
    val title = extras.words(Notification.EXTRA_TITLE)
    val text = extras.words(Notification.EXTRA_TEXT)
    val guiding = sbn.notification.category == Notification.CATEGORY_NAVIGATION || sbn.notification.getLargeIcon() != null
    if (!guiding || (title.isEmpty() && text.isEmpty())) return
    mapsKey = sbn.key
    link.send("nav", fit(JSONObject()
      .put("title", title).put("text", text).put("sub", extras.words(Notification.EXTRA_SUB_TEXT, 80)), "nav"))
    // After the directions, because the display forgets the place when they end.
    follow()
    val icon = try { sbn.notification.getLargeIcon()?.loadDrawable(this)?.let(::arrow) ?: "" } catch (e: RuntimeException) { "" }
    if (icon != lastIcon) {
      lastIcon = icon
      link.send("icon", JSONObject().put("icon", icon))
    }
  }

  /** The turn arrow as 48 x 48 dots, one bit each. */
  private fun arrow(d: Drawable): String {
    val bitmap = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
    d.setBounds(0, 0, SIZE, SIZE)
    d.draw(Canvas(bitmap))
    val dots = IntArray(SIZE * SIZE)
    bitmap.getPixels(dots, 0, SIZE, 0, 0, SIZE, SIZE)
    bitmap.recycle()
    val light = { p: Int -> (Color.red(p) * 3 + Color.green(p) * 6 + Color.blue(p)) / 10 }
    // On a filled tile the arrow is what differs from the corner; otherwise it is whatever is painted.
    val back = dots[2 * SIZE + 2]
    val filled = dots.count { Color.alpha(it) > 200 } > dots.size * 3 / 4
    val bits = ByteArray(SIZE * SIZE / 8)
    dots.forEachIndexed { i, p ->
      val on = if (filled) kotlin.math.abs(light(p) - light(back)) > 70 else Color.alpha(p) > 140
      if (on) bits[i shr 3] = (bits[i shr 3].toInt() or (128 shr (i and 7))).toByte()
    }
    return Base64.encodeToString(bits, Base64.NO_WRAP)
  }

  private fun readCall(sbn: StatusBarNotification, extras: Bundle) {
    val actions = sbn.notification.actions ?: emptyArray()
    callKey = sbn.key
    link.send("call", JSONObject().put("call", JSONObject()
      .put("id", idOf(sbn.key)).put("from", extras.words(Notification.EXTRA_TITLE, 60))
      .put("actions", JSONArray(actions.take(3).map { clip(it.title?.toString(), 20) }))))
  }

  private fun readMessage(sbn: StatusBarNotification, extras: Bundle) {
    val n = sbn.notification
    if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0 || sbn.isOngoing) return
    val reply = replyAction(n)
    if (n.category != Notification.CATEGORY_MESSAGE && reply == null) return
    val from = extras.words(Notification.EXTRA_TITLE, 60)
    val text = extras.words(Notification.EXTRA_TEXT, 200)
    if (from.isEmpty() || text.isEmpty()) return
    val id = idOf(sbn.key)
    shown.remove(sbn.key)
    shown[sbn.key] = id
    if (shown.size > 20) shown.remove(shown.keys.first())
    link.send("message-$id", fit(JSONObject().put("id", id).put("app", appName(sbn.packageName)).put("from", from)
      .put("text", text).put("reply", reply != null), "message"))
  }

  private fun replyAction(n: Notification) = n.actions?.firstOrNull { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true }

  // --- music -----------------------------------------------------------------
  private val playing = object : MediaController.Callback() {
    override fun onPlaybackStateChanged(state: PlaybackState?) { choosePlayer(); sendMedia() }
    override fun onMetadataChanged(metadata: MediaMetadata?) = sendMedia()
    override fun onAudioInfoChanged(info: MediaController.PlaybackInfo) = sendMedia()
    override fun onSessionDestroyed() { choosePlayer(); sendMedia() }
  }

  private val me by lazy { ComponentName(this, PhoneService::class.java) }
  private val sessions by lazy { getSystemService(Context.MEDIA_SESSION_SERVICE) as MediaSessionManager }
  private val audio by lazy { getSystemService(Context.AUDIO_SERVICE) as AudioManager }

  private fun watchPlayers() {
    try {
      sessions.removeOnActiveSessionsChangedListener(changed)
      sessions.addOnActiveSessionsChangedListener(changed, me, handler)
    } catch (e: SecurityException) {
      return
    }
    choosePlayer()
  }

  private val changed = MediaSessionManager.OnActiveSessionsChangedListener { choosePlayer(); sendMedia() }

  private fun choosePlayer() {
    val all = try { sessions.getActiveSessions(me) } catch (e: SecurityException) { emptyList() }
    val best = all.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING }
      ?: all.firstOrNull { it.sessionToken == player?.sessionToken } ?: all.firstOrNull()
    if (best?.sessionToken == player?.sessionToken) return
    player?.unregisterCallback(playing)
    player = best
    best?.registerCallback(playing, handler)
  }

  private fun sendMedia() {
    val p = player
    val m = p?.metadata
    val title = clip(m?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: m?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE), 90)
    if (!config.music || p == null || title.isEmpty()) return link.send("media", JSONObject().put("media", JSONObject.NULL))
    val state = p.playbackState
    val on = state?.state == PlaybackState.STATE_PLAYING
    var at = state?.position ?: 0L
    if (on && state != null) at += ((SystemClock.elapsedRealtime() - state.lastPositionUpdateTime) * state.playbackSpeed).toLong()
    if (on && p.packageName != memory.getString(LAST, "")) {
      memory.edit().putString(LAST, p.packageName).apply()
      sendPlayers()
    }
    val artist = m?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: m?.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)
    link.send("media", fit(JSONObject().put("app", appName(p.packageName)).put("title", title).put("artist", clip(artist, 70))
      .put("playing", on).put("pos", at / 1000).put("dur", (m?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L) / 1000)
      .put("vol", volume()), "media"))
  }

  // --- music apps that are closed ------------------------------------------------
  private val memory by lazy { getSharedPreferences("car-music", Context.MODE_PRIVATE) }
  /** Holds a closed music app awake until its music runs. */
  private var waking: MediaBrowser? = null
  private var woken: MediaController? = null
  private var wakeTurn = 0

  /** Installed music apps, open or not: the last one used first, then those that call themselves audio apps. */
  private fun players(): List<String> {
    val last = memory.getString(LAST, "")
    val browse = packageManager.queryIntentServices(Intent(BROWSE), 0).map { it.serviceInfo.packageName }
    val search = packageManager.queryIntentActivities(Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH), 0).map { it.activityInfo.packageName }
    return (browse + search).distinct()
      .filter { it != packageName && it !in NOT_MUSIC && packageManager.getLaunchIntentForPackage(it) != null }
      .sortedBy { if (it == last) 0 else if (isAudio(it)) 1 else 2 }
  }

  private fun isAudio(app: String) = Build.VERSION.SDK_INT >= 26 && try {
    packageManager.getApplicationInfo(app, 0).category == ApplicationInfo.CATEGORY_AUDIO
  } catch (e: PackageManager.NameNotFoundException) {
    false
  }

  private fun sendPlayers() {
    val names = if (config.music) players().map(::appName).filter { it.isNotEmpty() }.distinct().take(6).toMutableList() else mutableListOf()
    while (JSONArray(names).toString().toByteArray(Charsets.UTF_8).size > 400) names.removeAt(names.size - 1)
    link.send("players", JSONObject().put("players", JSONObject().put("names", JSONArray(names))))
  }

  private fun sessionOf(app: String): MediaController? {
    val all = try { sessions.getActiveSessions(me) } catch (e: SecurityException) { emptyList<MediaController>() }
    return all.firstOrNull { it.packageName == app } ?: woken?.takeIf { it.packageName == app }
  }

  private fun letGo() {
    wakeTurn++
    waking?.disconnect()
    waking = null
    woken = null
  }

  /** Starts a closed app's player without showing the app, the way Android Auto does. Some apps refuse. */
  private fun wake(app: String) {
    val service = packageManager.queryIntentServices(Intent(BROWSE).setPackage(app), 0).firstOrNull()?.serviceInfo ?: return
    waking = MediaBrowser(this, ComponentName(service.packageName, service.name), object : MediaBrowser.ConnectionCallback() {
      override fun onConnected() {
        val browser = waking ?: return
        if (!browser.isConnected) return
        woken = MediaController(this@PhoneService, browser.sessionToken).also { it.transportControls.play() }
      }
    }, null)
    waking?.connect()
  }

  /** Plays the named music app, or the last one used, and answers once it is really playing. */
  private fun start(named: String, answer: (String?) -> Unit) {
    val known = players()
    val app = if (named.isEmpty()) player?.packageName ?: known.firstOrNull() ?: return answer("There's no music app on this phone.")
      else known.firstOrNull { plain(appName(it)) == plain(named) } ?: findApp(named) ?: return answer("$named isn't on this phone.")
    letGo()
    val turn = wakeTurn
    val open = sessionOf(app)
    if (open != null) open.transportControls.play() else wake(app)
    var checks = 0
    var opened = false
    val check = object : Runnable {
      override fun run() {
        if (turn != wakeTurn) return answer("Stopped.")
        checks++
        val session = sessionOf(app)
        val state = session?.playbackState?.state
        val loading = state == PlaybackState.STATE_BUFFERING || state == PlaybackState.STATE_CONNECTING
        if (state == PlaybackState.STATE_PLAYING) {
          // Let go only after the app has had time to keep itself running.
          handler.postDelayed({ if (turn == wakeTurn) letGo() }, 10_000)
          return answer(null)
        }
        if (checks > 18) {
          letGo()
          return answer(appName(app) + " didn't start. Unlock your phone and choose a song.")
        }
        if (!loading) {
          // An empty search means "play anything", for apps with nothing to resume.
          if (checks == 4) session?.transportControls?.playFromSearch("", Bundle())
          if (checks >= 7 && !opened) {
            opened = true
            val problem = launch(packageManager.getLaunchIntentForPackage(app), "It can't be opened.")
            if (problem != null) { letGo(); return answer(problem) }
          } else if (opened && checks % 3 == 0) {
            session?.transportControls?.play()
          }
        }
        handler.postDelayed(this, 600)
      }
    }
    handler.postDelayed(check, 600)
  }

  private fun volume(): Int {
    val top = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
    return if (top > 0) audio.getStreamVolume(AudioManager.STREAM_MUSIC) * 100 / top else 0
  }

  // --- what the car asks for ---------------------------------------------------
  private fun act(a: JSONObject) {
    try {
      when (a.optString("do")) {
        "search" -> search(a) { report(a, it) }
        "play" -> start(a.optString("app")) { report(a, it) }
        "listen" -> listen(a)
        else -> report(a, carryOut(a))
      }
    } catch (e: Exception) {
      report(a, "Your phone refused that.")
    }
  }

  private fun report(a: JSONObject, why: String?) {
    link.send("done-${a.optInt("id")}", JSONObject().put("done", JSONObject()
      .put("id", a.optInt("id")).put("ok", why == null).put("why", why ?: "")))
  }

  /** Opens the microphone card. The words come back through [heard]. */
  private fun listen(a: JSONObject) {
    voice.hush()
    if (!allowed(android.Manifest.permission.RECORD_AUDIO)) return report(a, "In the phone app, open Settings, Phone apps and allow the microphone.")
    asking?.let { report(it, "") }
    asking = a
    val problem = launch(ListenActivity.intent(this, a.optInt("id")), "This phone can't listen.")
    if (problem != null) { asking = null; return report(a, problem) }
    handler.removeCallbacks(unheard)
    handler.postDelayed(unheard, 25_000)
  }

  private fun heard(id: Int, said: String?, why: String) {
    if (asking?.optInt("id") != id) return
    asking = null
    handler.removeCallbacks(unheard)
    link.send("done-$id", fit(JSONObject().put("id", id).put("ok", said != null).put("why", why).put("text", clip(said, 300)), "done"))
  }

  /** Null when it worked, otherwise the reason in plain words. */
  private fun carryOut(a: JSONObject): String? {
    val controls = player?.transportControls
    when (a.optString("do")) {
      "pause" -> { letGo(); (controls ?: return NO_PLAYER).pause() }
      "next" -> (controls ?: return NO_PLAYER).skipToNext()
      "previous" -> (controls ?: return NO_PLAYER).skipToPrevious()
      "volume" -> {
        val top = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        audio.setStreamVolume(AudioManager.STREAM_MUSIC, a.optInt("level").coerceIn(0, 100) * top / 100, 0)
        sendMedia()
      }
      "hush" -> { voice.hush(); ListenActivity.stop() }
      "say" -> voice.say(a.optString("text").ifEmpty { return "There was nothing to say." })
      "reply" -> return reply(a.optString("to"), a.optString("text"))
      "call" -> {
        val call = activeNotifications.firstOrNull { it.key == callKey && idOf(it.key) == a.optString("to") }
        val action = call?.notification?.actions?.getOrNull(a.optInt("choice", -1)) ?: return "That call has ended."
        fire(action.actionIntent)
      }
      "navigate" -> {
        val place = a.optString("place").ifEmpty { return "No place was given." }
        return launch(Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=" + Uri.encode(place))).setPackage(MAPS), "Google Maps isn't on this phone.")
      }
      "open" -> {
        val app = findApp(a.optString("app")) ?: return "It isn't on this phone."
        return launch(packageManager.getLaunchIntentForPackage(app), "It can't be opened.")
      }
      "chat" -> {
        val (number, why) = findPerson(a.optString("name"))
        if (number == null) return why
        val app = listOf("com.whatsapp", "com.whatsapp.w4b").firstOrNull { packageManager.getLaunchIntentForPackage(it) != null }
          ?: return "WhatsApp isn't on this phone."
        val country = (getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager).run { simCountryIso.ifEmpty { networkCountryIso } }.uppercase()
        val full = PhoneNumberUtils.formatNumberToE164(number, country) ?: return "Their number needs its country code."
        val address = Uri.parse("https://wa.me/" + full.removePrefix("+")).buildUpon()
        if (a.optString("text").isNotEmpty()) address.appendQueryParameter("text", a.optString("text"))
        return launch(Intent(Intent.ACTION_VIEW, address.build()).setPackage(app), "WhatsApp can't be opened.")
      }
      "dial" -> {
        val (number, why) = findPerson(a.optString("name"))
        if (number == null) return why
        if (!allowed(android.Manifest.permission.CALL_PHONE)) return ASK_PEOPLE
        return launch(Intent(Intent.ACTION_CALL, Uri.fromParts("tel", number, null)), "This phone can't make calls.")
      }
      else -> return "Your phone app is too old for that."
    }
    return null
  }

  private fun findApp(name: String): String? {
    val wanted = plain(name).ifEmpty { return null }
    val apps = packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
      .map { plain(it.loadLabel(packageManager).toString()) to it.activityInfo.packageName }
    return (apps.firstOrNull { it.first == wanted } ?: apps.firstOrNull { it.first.contains(wanted) }
      ?: apps.firstOrNull { it.first.length > 3 && wanted.contains(it.first) })?.second
  }

  private fun allowed(permission: String) = checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

  /** The phone number for a name, or null and the reason. It never guesses between two people. */
  private fun findPerson(name: String): Pair<String?, String> {
    if (!allowed(android.Manifest.permission.READ_CONTACTS)) return null to ASK_PEOPLE
    val wanted = plain(name)
    if (wanted.isEmpty()) return null to "No name was given."
    val people = LinkedHashMap<String, String>()
    contentResolver.query(Phone.CONTENT_URI, arrayOf(Phone.DISPLAY_NAME, Phone.NUMBER), null, null, Phone.IS_SUPER_PRIMARY + " DESC")?.use {
      while (it.moveToNext()) {
        val who = it.getString(0) ?: continue
        val number = it.getString(1) ?: continue
        if (who !in people) people[who] = number
      }
    }
    val found = people.keys.filter { plain(it) == wanted }
      .ifEmpty { people.keys.filter { who -> who.split(" ").any { plain(it) == wanted } } }
      .ifEmpty { people.keys.filter { plain(it).contains(wanted) } }
    return when (found.size) {
      0 -> null to "That name isn't in your contacts."
      1 -> people[found[0]] to ""
      else -> null to "Which one: " + clip(found.take(3).joinToString(", "), 80) + "?"
    }
  }

  /** Asks a music app for a song, artist, album or playlist, and answers once it is really playing. */
  private fun search(a: JSONObject, answer: (String?) -> Unit) {
    val query = a.optString("query")
    val named = a.optString("app")
    val app = if (named.isEmpty()) player?.packageName else findApp(named) ?: return answer("$named isn't on this phone.")
    val open = try { sessions.getActiveSessions(me) } catch (e: SecurityException) { emptyList() }
    val session = open.firstOrNull { it.packageName == app }
    val before = session?.metadata?.getString(MediaMetadata.METADATA_KEY_TITLE)
    val wasPlaying = session?.playbackState?.state == PlaybackState.STATE_PLAYING
    val extras = Bundle()
    val focus = when (a.optString("kind")) {
      "playlist" -> { extras.putString("android.intent.extra.playlist", query); "vnd.android.cursor.item/playlist" }
      "artist" -> { extras.putString(MediaStore.EXTRA_MEDIA_ARTIST, query); MediaStore.Audio.Artists.ENTRY_CONTENT_TYPE }
      "album" -> { extras.putString(MediaStore.EXTRA_MEDIA_ALBUM, query); MediaStore.Audio.Albums.ENTRY_CONTENT_TYPE }
      "song" -> { extras.putString(MediaStore.EXTRA_MEDIA_TITLE, query); "vnd.android.cursor.item/audio" }
      else -> "vnd.android.cursor.item/*"
    }
    extras.putString(MediaStore.EXTRA_MEDIA_FOCUS, focus)
    val can = session?.playbackState?.actions ?: 0L
    if (session != null && can and PlaybackState.ACTION_PLAY_FROM_SEARCH != 0L) {
      session.transportControls.playFromSearch(query, extras)
    } else {
      val ask = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).putExtras(extras).putExtra(SearchManager.QUERY, query)
      if (app != null) ask.setPackage(app)
      launch(ask, "That app can't be asked for a certain song.")?.let { return answer(it) }
    }
    var checks = 0
    val check = object : Runnable {
      override fun run() {
        val all = try { sessions.getActiveSessions(me) } catch (e: SecurityException) { emptyList() }
        val now = all.firstOrNull { (app == null || it.packageName == app) && it.playbackState?.state == PlaybackState.STATE_PLAYING }
        val title = now?.metadata?.getString(MediaMetadata.METADATA_KEY_TITLE)
        when {
          title != null && (!wasPlaying || title != before) -> answer(null)
          ++checks < 14 -> handler.postDelayed(this, 600)
          else -> answer("The app didn't start it. Choose it on your phone.")
        }
      }
    }
    handler.postDelayed(check, 600)
  }

  private fun reply(id: String, text: String): String? {
    val key = shown.entries.firstOrNull { it.value == id }?.key
    val n = activeNotifications.firstOrNull { it.key == key }?.notification
    val action = n?.let(::replyAction)
    if (action == null || text.isEmpty()) return "That message is gone from your phone."
    val inputs = action.remoteInputs
    val words = Bundle().apply { inputs.forEach { if (it.allowFreeFormInput) putCharSequence(it.resultKey, text) } }
    val fill = Intent().addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
    RemoteInput.addResultsToIntent(inputs, fill, words)
    action.actionIntent.send(this, 0, fill)
    return null
  }

  private fun fire(intent: PendingIntent) = if (Build.VERSION.SDK_INT >= 34) {
    val options = android.app.ActivityOptions.makeBasic()
      .setPendingIntentBackgroundActivityStartMode(android.app.ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED)
    intent.send(this, 0, null, null, null, null, options.toBundle())
  } else {
    intent.send()
  }

  private fun launch(intent: Intent?, missing: String): String? {
    if (intent == null) return missing
    // Without this permission Android silently ignores the request.
    if (!Settings.canDrawOverlays(this)) return "In the phone app, open Settings, Phone apps and allow opening apps."
    return try {
      startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      null
    } catch (e: ActivityNotFoundException) {
      missing
    }
  }

  // --- small helpers -----------------------------------------------------------
  private fun appName(name: String) = try {
    clip(packageManager.getApplicationLabel(packageManager.getApplicationInfo(name, 0)).toString(), 40)
  } catch (e: Exception) {
    ""
  }

  private fun clip(text: String?, limit: Int) = (text ?: "").replace(Regex("\\s+"), " ").trim().take(limit)
  private fun plain(text: String) = text.lowercase().filter { it.isLetterOrDigit() }
  private fun idOf(key: String) = Integer.toHexString(key.hashCode())

  /** One Bluetooth value holds 512 bytes, and some scripts need three bytes a letter. */
  private fun fit(value: JSONObject, name: String): JSONObject {
    for (key in listOf("text", "artist", "title")) {
      while (value.toString().toByteArray(Charsets.UTF_8).size > 440 && value.optString(key).length > 8) {
        value.put(key, value.getString(key).dropLast(8))
      }
    }
    return JSONObject().put(name, value)
  }

  companion object {
    private const val MAPS = "com.google.android.apps.maps"
    private const val BROWSE = "android.media.browse.MediaBrowserService"
    private const val LAST = "last"
    /** These offer a player service but are not where someone keeps their music. */
    private val NOT_MUSIC = setOf(MAPS, "com.google.android.googlequicksearchbox", "com.google.android.projection.gearhead")
    private const val NO_PLAYER = "No music app is open on your phone."
    private const val ASK_PEOPLE = "In the phone app, open Settings, Phone apps and allow contacts and calls."
    private const val SIZE = 48

    @Volatile var linkState = "off"
      private set
    @Volatile private var running: PhoneService? = null

    fun heard(id: Int, said: String?, why: String) {
      running?.let { s -> s.handler.post { s.heard(id, said, why) } }
    }

    fun reload() {
      running?.let { s -> s.handler.post { if (s.listening) s.configure() } }
    }
  }
}
