package expo.modules.phonelink

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Handler
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

/** Reads NAVIX's answers aloud. The sound goes wherever the phone's music goes: its own speaker or the car's. */
@Suppress("DEPRECATION")
class Voice(private val context: Context, private val handler: Handler) {
  private val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val sound = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
  private val focus = AudioManager.OnAudioFocusChangeListener { }
  private var engine: TextToSpeech? = null
  private var ready = false
  private var next: String? = null
  private var count = 0

  fun say(text: String) {
    next = text
    if (ready) return speak()
    if (engine != null) return
    engine = TextToSpeech(context) { status ->
      handler.post {
        if (status == TextToSpeech.SUCCESS) { ready = true; prepare(); speak() } else close()
      }
    }
  }

  fun hush() {
    next = null
    engine?.stop()
    audio.abandonAudioFocus(focus)
  }

  fun close() {
    hush()
    engine?.shutdown()
    engine = null
    ready = false
  }

  private fun prepare() {
    engine?.setAudioAttributes(sound)
    engine?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
      override fun onStart(id: String?) = Unit
      override fun onDone(id: String?) = over(id)
      @Deprecated("Android still requires it")
      override fun onError(id: String?) = over(id)
      // Only the newest sentence may give the sound back to the music.
      private fun over(id: String?) { handler.post { if (id == count.toString()) audio.abandonAudioFocus(focus) } }
    })
  }

  private fun speak() {
    val text = next ?: return
    next = null
    val hindi = text.any { it in '\u0900'..'\u097F' }
    engine?.setLanguage(if (hindi) Locale("hi", "IN") else Locale("en", "IN"))
    audio.requestAudioFocus(focus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
    count++
    engine?.speak(text, TextToSpeech.QUEUE_FLUSH, null, count.toString())
  }
}
