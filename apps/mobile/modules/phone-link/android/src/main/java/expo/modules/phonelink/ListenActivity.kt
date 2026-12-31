package expo.modules.phonelink

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Turns one spoken question into words for NAVIX, using this phone's microphone.
 * Android only lets an app that can be seen use the microphone, so a small card shows while it listens.
 * It opens only when someone taps Talk on the car display, and closes after one sentence.
 */
@Suppress("DEPRECATION")
class ListenActivity : Activity() {
  private val main = Handler(Looper.getMainLooper())
  private val left = Runnable { finishWith(null, "") }
  private var recognizer: SpeechRecognizer? = null
  private val audio by lazy { getSystemService(Context.AUDIO_SERVICE) as AudioManager }
  private val quiet = AudioManager.OnAudioFocusChangeListener { }
  private var request = 0
  private var finished = false
  private lateinit var words: TextView

  override fun onCreate(saved: Bundle?) {
    super.onCreate(saved)
    if (Build.VERSION.SDK_INT >= 27) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    setContentView(card())
    current = this
    begin(intent)
  }

  /** Talk was tapped again while the card was still open. */
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    if (finished) PhoneService.heard(intent.getIntExtra(REQUEST, 0), null, NOTHING) else begin(intent)
  }

  override fun onStart() {
    super.onStart()
    main.removeCallbacks(left)
  }

  /** Someone went to another app: stop using the microphone. Waking a locked phone stops it for a moment too. */
  override fun onStop() {
    super.onStop()
    main.postDelayed(left, 800)
  }

  override fun onDestroy() {
    finishWith(null, "")
    main.removeCallbacksAndMessages(null)
    if (current === this) current = null
    super.onDestroy()
  }

  private fun begin(intent: Intent) {
    request = intent.getIntExtra(REQUEST, 0)
    if (!SpeechRecognizer.isRecognitionAvailable(this)) return finishWith(null, "This phone has no speech service. Install or turn on the Google app.")
    recognizer?.destroy()
    audio.requestAudioFocus(quiet, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
    recognizer = SpeechRecognizer.createSpeechRecognizer(this).also {
      it.setRecognitionListener(listener)
      it.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN")
        .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1))
    }
  }

  private val listener = object : RecognitionListener {
    private fun best(b: Bundle?) = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()

    override fun onResults(results: Bundle?) {
      val said = best(results)
      if (said.isEmpty()) finishWith(null, NOTHING) else finishWith(said, "")
    }

    override fun onPartialResults(partial: Bundle?) {
      val said = best(partial)
      if (said.isNotEmpty()) words.text = said
    }

    override fun onError(error: Int) = finishWith(null, when (error) {
      SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> NOTHING
      SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> "Your phone needs internet to understand speech."
      SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Your phone didn't allow the microphone. Allow it for Car Display and for Google."
      SpeechRecognizer.ERROR_AUDIO -> "Another app is using your phone's microphone."
      else -> "Your phone couldn't listen just now. Try again."
    })

    override fun onReadyForSpeech(params: Bundle?) = Unit
    override fun onBeginningOfSpeech() = Unit
    override fun onRmsChanged(rms: Float) = Unit
    override fun onBufferReceived(buffer: ByteArray?) = Unit
    override fun onEndOfSpeech() = Unit
    override fun onEvent(type: Int, params: Bundle?) = Unit
  }

  /** Sends one answer, the first one only. No words and no reason means it was stopped on purpose. */
  private fun finishWith(said: String?, why: String) {
    if (finished) return
    finished = true
    recognizer?.destroy()
    recognizer = null
    audio.abandonAudioFocus(quiet)
    PhoneService.heard(request, said, why)
    if (!isFinishing) finish()
  }

  private fun card(): LinearLayout {
    val dp = resources.displayMetrics.density
    fun px(v: Int) = (v * dp).toInt()
    words = TextView(this).apply { text = "Say what you need"; textSize = 18f; setTextColor(Color.parseColor("#c9ccc7")) }
    val box = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(px(24), px(22), px(24), px(16))
      background = GradientDrawable().apply { setColor(Color.parseColor("#25282b")); cornerRadius = 24 * dp }
      addView(TextView(context).apply { text = "NAVIX is listening"; textSize = 24f; setTextColor(Color.WHITE); paint.isFakeBoldText = true })
      addView(words, LinearLayout.LayoutParams(-1, -2).apply { topMargin = px(8) })
      addView(Button(context).apply {
        text = "Stop"
        isAllCaps = false
        textSize = 17f
        setTextColor(Color.WHITE)
        background = GradientDrawable().apply { setColor(Color.parseColor("#0a6148")); cornerRadius = 16 * dp }
        setOnClickListener { finishWith(null, "") }
      }, LinearLayout.LayoutParams(-1, px(56)).apply { topMargin = px(18) })
    }
    return LinearLayout(this).apply {
      gravity = Gravity.BOTTOM
      setPadding(px(12), px(12), px(12), px(36))
      addView(box, LinearLayout.LayoutParams(-1, -2))
    }
  }

  companion object {
    private const val REQUEST = "request"
    private const val NOTHING = "I didn't hear anything. Tap Talk and try again."
    @Volatile private var current: ListenActivity? = null

    fun intent(context: Context, request: Int): Intent = Intent(context, ListenActivity::class.java).putExtra(REQUEST, request)

    fun stop() { current?.let { it.runOnUiThread { it.finishWith(null, "") } } }
  }
}
