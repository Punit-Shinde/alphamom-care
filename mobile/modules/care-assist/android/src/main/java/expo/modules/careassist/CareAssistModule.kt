package expo.modules.careassist

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Local native bridge for 100% on-device OCR (ML Kit Latin + Devanagari)
 * and Android Speech-to-Text (SpeechRecognizer).
 */
class CareAssistModule : Module() {
  private val mainHandler = Handler(Looper.getMainLooper())
  private var speechRecognizer: SpeechRecognizer? = null

  override fun definition() = ModuleDefinition {
    Name("CareAssist")

    Events("onSpeechResult", "onSpeechError", "onSpeechEnd")

    Function("isVoiceAvailable") {
      val ctx = appContext.reactContext ?: return@Function false
      SpeechRecognizer.isRecognitionAvailable(ctx)
    }

    /**
     * Hands a file to one app (e.g. Google Drive's "Save to Drive" screen) instead of the share sheet.
     * Resolves false when that app isn't installed. Uses expo-sharing's FileProvider.
     */
    /** Whether an app is installed (it must also be listed under <queries> in the manifest). */
    Function("isAppInstalled") { packageName: String ->
      val ctx = appContext.reactContext ?: return@Function false
      try {
        ctx.packageManager.getPackageInfo(packageName, 0)
        true
      } catch (e: PackageManager.NameNotFoundException) {
        false
      }
    }

    AsyncFunction("sendFileToApp") { fileUri: String, mimeType: String, packageName: String, title: String ->
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      val path = Uri.parse(fileUri).path ?: return@AsyncFunction false
      val contentUri = FileProvider.getUriForFile(
        ctx,
        ctx.applicationInfo.packageName + ".SharingFileProvider",
        java.io.File(path)
      )
      val intent = Intent(Intent.ACTION_SEND).apply {
        type = mimeType
        setPackage(packageName)
        putExtra(Intent.EXTRA_STREAM, contentUri)
        putExtra(Intent.EXTRA_TITLE, title)
        putExtra(Intent.EXTRA_SUBJECT, title)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      if (intent.resolveActivity(ctx.packageManager) == null) return@AsyncFunction false
      ctx.grantUriPermission(packageName, contentUri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
      val activity = appContext.currentActivity
      if (activity != null) {
        activity.startActivity(intent)
      } else {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(intent)
      }
      true
    }

    AsyncFunction("recognizeTextFromImage") { uriString: String, promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null) {
        promise.reject("ERR_CONTEXT", "React context unavailable", null)
        return@AsyncFunction
      }
      try {
        val uri = Uri.parse(uriString)
        val image = InputImage.fromFilePath(ctx, uri)
        val latinRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        val devanagariRecognizer = TextRecognition.getClient(DevanagariTextRecognizerOptions.Builder().build())
        // Each scan creates two native recognizers: close both however the scan ends, or every scan leaks them
        fun closeAll() {
          try { latinRecognizer.close() } catch (_: Throwable) {}
          try { devanagariRecognizer.close() } catch (_: Throwable) {}
        }

        latinRecognizer.process(image)
          .addOnSuccessListener { latinVisionText ->
            val latinText = rowsText(latinVisionText)
            if (latinText.length >= 12) {
              closeAll()
              promise.resolve(latinText)
            } else {
              devanagariRecognizer.process(image)
                .addOnSuccessListener { devText ->
                  val dev = rowsText(devText)
                  val combined = if (dev.length > latinText.length) dev else latinText
                  closeAll()
                  promise.resolve(combined)
                }
                .addOnFailureListener {
                  closeAll()
                  promise.resolve(latinText)
                }
            }
          }
          .addOnFailureListener { e ->
            closeAll()
            promise.reject("ERR_OCR", e.message ?: "Failed to read text from image", e)
          }
      } catch (t: Throwable) {
        promise.reject("ERR_OCR", t.message ?: "Failed to load image", t)
      }
    }

    AsyncFunction("startListening") { locale: String, promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null) {
        promise.reject("ERR_CONTEXT", "React context unavailable", null)
        return@AsyncFunction
      }
      if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
        promise.reject("ERR_MIC_PERMISSION", "Microphone permission is required", null)
        return@AsyncFunction
      }
      mainHandler.post {
        try {
          speechRecognizer?.destroy()
          val sr = SpeechRecognizer.createSpeechRecognizer(ctx)
          speechRecognizer = sr
          // One session: the last words heard so far, and whether it already ended
          var lastPartial = ""
          var ended = false
          fun endWith(text: String) {
            if (ended) return
            ended = true
            sendEvent("onSpeechResult", mapOf("text" to text, "isFinal" to true))
            sendEvent("onSpeechEnd", mapOf("done" to true))
          }
          sr.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            // The user stopped talking, but the final words come later in onResults: not the end yet
            override fun onEndOfSpeech() {}
            override fun onError(error: Int) {
              if (ended || speechRecognizer !== sr) return // late error from a finished or replaced session
              // Many recognizers report "no match" or a client error after they already heard words
              if (lastPartial.isNotEmpty() &&
                (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || error == SpeechRecognizer.ERROR_CLIENT)) {
                endWith(lastPartial)
                return
              }
              ended = true
              sendEvent("onSpeechError", mapOf("code" to error))
            }
            override fun onResults(results: Bundle?) {
              if (speechRecognizer !== sr) return
              val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              val text = matches?.firstOrNull()?.takeIf { it.isNotBlank() } ?: lastPartial
              if (text.isEmpty()) {
                if (!ended) { ended = true; sendEvent("onSpeechError", mapOf("code" to SpeechRecognizer.ERROR_NO_MATCH)) }
                return
              }
              endWith(text)
            }
            override fun onPartialResults(partialResults: Bundle?) {
              if (ended || speechRecognizer !== sr) return
              val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              val text = matches?.firstOrNull() ?: ""
              if (text.isNotEmpty()) {
                lastPartial = text
                sendEvent("onSpeechResult", mapOf("text" to text, "isFinal" to false))
              }
            }
            override fun onEvent(eventType: Int, params: Bundle?) {}
          })
          val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, locale)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, ctx.packageName)
            // Give people time to think between words before the recognizer gives up
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2000L)
          }
          sr.startListening(intent)
          promise.resolve(true)
        } catch (t: Throwable) {
          promise.reject("ERR_SPEECH", t.message ?: "Could not start speech recognizer", t)
        }
      }
    }

    AsyncFunction("stopListening") { promise: Promise ->
      mainHandler.post {
        try {
          speechRecognizer?.stopListening()
          promise.resolve(true)
        } catch (t: Throwable) {
          promise.resolve(false)
        }
      }
    }

    OnDestroy {
      mainHandler.post {
        speechRecognizer?.destroy()
        speechRecognizer = null
      }
    }
  }

  /**
   * The reader returns text block by block, so a prescription table comes back one column at a
   * time ("Inj X", then "25/50/100 mg", then "S/C"). Rebuild printed rows instead: lines whose
   * vertical centres sit within half a line height of each other are one row, read left to right.
   */
  private fun rowsText(visionText: Text): String {
    val all = visionText.textBlocks.flatMap { it.lines }
    val placed = all.filter { it.boundingBox != null }
    if (placed.isEmpty()) return visionText.text.trim()
    val rows = mutableListOf<MutableList<Text.Line>>()
    for (line in placed.sortedBy { it.boundingBox!!.exactCenterY() }) {
      val box = line.boundingBox!!
      val row = rows.lastOrNull()
      if (row != null) {
        val rowCy = row.map { it.boundingBox!!.exactCenterY() }.average()
        val rowH = row.map { it.boundingBox!!.height() }.average()
        if (Math.abs(box.exactCenterY() - rowCy) <= 0.5 * minOf(rowH, box.height().toDouble())) {
          row.add(line)
          continue
        }
      }
      rows.add(mutableListOf(line))
    }
    val text = rows.joinToString("\n") { r -> r.sortedBy { it.boundingBox!!.left }.joinToString(" ") { it.text } }
    val unplaced = all.filter { it.boundingBox == null }.joinToString("\n") { it.text }
    return (if (unplaced.isEmpty()) text else "$text\n$unplaced").trim()
  }
}
