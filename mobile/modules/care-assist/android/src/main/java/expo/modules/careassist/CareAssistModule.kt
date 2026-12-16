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
import com.google.mlkit.vision.common.InputImage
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

        latinRecognizer.process(image)
          .addOnSuccessListener { latinVisionText ->
            val latinText = latinVisionText.text.trim()
            if (latinText.length >= 12) {
              promise.resolve(latinText)
            } else {
              devanagariRecognizer.process(image)
                .addOnSuccessListener { devText ->
                  val combined = if (devText.text.trim().length > latinText.length) devText.text.trim() else latinText
                  promise.resolve(combined)
                }
                .addOnFailureListener {
                  promise.resolve(latinText)
                }
            }
          }
          .addOnFailureListener { e ->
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
          sr.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {
              sendEvent("onSpeechEnd", mapOf("done" to true))
            }
            override fun onError(error: Int) {
              sendEvent("onSpeechError", mapOf("code" to error))
            }
            override fun onResults(results: Bundle?) {
              val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              val text = matches?.firstOrNull() ?: ""
              sendEvent("onSpeechResult", mapOf("text" to text, "isFinal" to true))
            }
            override fun onPartialResults(partialResults: Bundle?) {
              val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              val text = matches?.firstOrNull() ?: ""
              if (text.isNotEmpty()) {
                sendEvent("onSpeechResult", mapOf("text" to text, "isFinal" to false))
              }
            }
            override fun onEvent(eventType: Int, params: Bundle?) {}
          })
          val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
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
}
