package expo.modules.careassist

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.ParcelFileDescriptor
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
  /** Files shared into the app ("Share > AlphaMom Care") waiting for the JS side to take them. */
  private var pendingShared: List<String> = emptyList()

  override fun definition() = ModuleDefinition {
    Name("CareAssist")

    Events("onSpeechResult", "onSpeechError", "onSpeechEnd", "onShareIntent")

    // PDF pages and shared files are copied into the cache for one scan; drop any left behind
    OnCreate {
      val cache = appContext.reactContext?.cacheDir
      if (cache != null) Thread { deleteStaleCacheFiles(cache) }.start()
    }

    /**
     * Reads the photo and returns every word with its box, grouped into printed rows, plus the
     * size the boxes are measured against. The scan screen draws the words over the photo from it.
     */
    AsyncFunction("recognizeTextLayout") { uriString: String, promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null) {
        promise.reject("ERR_CONTEXT", "React context unavailable", null)
        return@AsyncFunction
      }
      try {
        val image = InputImage.fromFilePath(ctx, Uri.parse(uriString))
        // Rotation from the photo's EXIF is applied by the reader: boxes are in the upright frame
        val upright = image.rotationDegrees == 90 || image.rotationDegrees == 270
        val w = if (upright) image.height else image.width
        val h = if (upright) image.width else image.height
        val latin = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        val dev = TextRecognition.getClient(DevanagariTextRecognizerOptions.Builder().build())
        fun closeAll() {
          try { latin.close() } catch (_: Throwable) {}
          try { dev.close() } catch (_: Throwable) {}
        }
        latin.process(image)
          .addOnSuccessListener { lt ->
            val latinRows = layoutRows(lt)
            val latinLen = latinRows.sumOf { (it["text"] as String).length }
            if (latinLen >= 12) {
              closeAll()
              promise.resolve(mapOf("width" to w, "height" to h, "rows" to latinRows))
            } else {
              dev.process(image)
                .addOnSuccessListener { dt ->
                  val devRows = layoutRows(dt)
                  val devLen = devRows.sumOf { (it["text"] as String).length }
                  closeAll()
                  promise.resolve(mapOf("width" to w, "height" to h, "rows" to if (devLen > latinLen) devRows else latinRows))
                }
                .addOnFailureListener {
                  closeAll()
                  promise.resolve(mapOf("width" to w, "height" to h, "rows" to latinRows))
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

    /** Turns the pages of a PDF into PNG files (white background) the reader can read, up to maxPages. */
    AsyncFunction("renderPdfPages") { uriString: String, maxPages: Int, promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null) {
        promise.reject("ERR_CONTEXT", "React context unavailable", null)
        return@AsyncFunction
      }
      var pfd: ParcelFileDescriptor? = null
      var renderer: PdfRenderer? = null
      try {
        val uri = Uri.parse(uriString)
        pfd = if (uri.scheme == "file") ParcelFileDescriptor.open(java.io.File(uri.path!!), ParcelFileDescriptor.MODE_READ_ONLY)
          else ctx.contentResolver.openFileDescriptor(uri, "r")
        if (pfd == null) {
          promise.reject("ERR_PDF", "Could not open the PDF", null)
          return@AsyncFunction
        }
        renderer = PdfRenderer(pfd)
        val out = mutableListOf<String>()
        val stamp = System.currentTimeMillis()
        for (i in 0 until minOf(renderer.pageCount, maxOf(1, maxPages))) {
          val page = renderer.openPage(i)
          // About 1600 px on the long side: sharp enough for small print, small enough for memory
          val scale = 1600f / maxOf(page.width, page.height).toFloat()
          val bw = maxOf(1, (page.width * scale).toInt())
          val bh = maxOf(1, (page.height * scale).toInt())
          val bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
          bmp.eraseColor(Color.WHITE)
          page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          page.close()
          val file = java.io.File(ctx.cacheDir, "pdf-$stamp-$i.png")
          file.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
          bmp.recycle()
          out.add(Uri.fromFile(file).toString())
        }
        promise.resolve(out)
      } catch (t: Throwable) {
        promise.reject("ERR_PDF", t.message ?: "Could not read the PDF", t)
      } finally {
        try { renderer?.close() } catch (_: Throwable) {}
        try { pfd?.close() } catch (_: Throwable) {}
      }
    }

    /**
     * Saves a scanned photo to keep with a record: parts she hid are painted black into the pixels
     * (not just covered on screen), then it is shrunk to maxSide and saved as JPEG in files/photos.
     * Boxes are in the photo's own pixels. Returns the saved file's name ("photos/x.jpg").
     */
    AsyncFunction("savePhotoRedacted") { uriString: String, boxes: List<List<Double>>, maxSide: Int, quality: Int, promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null) {
        promise.reject("ERR_CONTEXT", "React context unavailable", null)
        return@AsyncFunction
      }
      try {
        val uri = Uri.parse(uriString)
        val src = ctx.contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it) }
        if (src == null) {
          promise.reject("ERR_PHOTO", "Could not open the photo", null)
          return@AsyncFunction
        }
        val bmp = src.copy(Bitmap.Config.ARGB_8888, true)
        if (bmp !== src) src.recycle()
        if (boxes.isNotEmpty()) {
          val canvas = android.graphics.Canvas(bmp)
          val paint = android.graphics.Paint().apply { color = Color.BLACK; style = android.graphics.Paint.Style.FILL }
          for (b in boxes) {
            if (b.size < 4) continue
            // A little margin so no edge of a letter shows
            canvas.drawRect((b[0] - 4).toFloat(), (b[1] - 4).toFloat(), (b[2] + 4).toFloat(), (b[3] + 4).toFloat(), paint)
          }
        }
        val scale = minOf(1f, maxSide.toFloat() / maxOf(bmp.width, bmp.height).toFloat())
        val out = if (scale < 1f) Bitmap.createScaledBitmap(bmp, maxOf(1, (bmp.width * scale).toInt()), maxOf(1, (bmp.height * scale).toInt()), true) else bmp
        val dir = java.io.File(ctx.filesDir, "photos")
        dir.mkdirs()
        val name = "scan-${System.currentTimeMillis()}.jpg"
        java.io.File(dir, name).outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, quality.coerceIn(30, 95), it) }
        if (out !== bmp) out.recycle()
        bmp.recycle()
        promise.resolve("photos/$name")
      } catch (t: Throwable) {
        promise.reject("ERR_PHOTO", t.message ?: "Could not save the photo", t)
      }
    }

    /** Photos or PDFs shared into the app; each is copied into the app's cache once and handed over. */
    Function("takeSharedFiles") {
      val activity = appContext.currentActivity
      if (pendingShared.isEmpty() && activity != null) {
        pendingShared = copySharedFiles(activity.intent)
        if (pendingShared.isNotEmpty()) activity.intent = Intent(Intent.ACTION_MAIN)
      }
      val out = pendingShared
      pendingShared = emptyList()
      out
    }

    OnNewIntent { intent ->
      val files = copySharedFiles(intent)
      if (files.isNotEmpty()) {
        pendingShared = files
        sendEvent("onShareIntent", mapOf("count" to files.size))
      }
    }

    /** Whether this phone can recognise speech without the internet (Android 12+ on-device recogniser). */
    Function("isOfflineVoiceAvailable") {
      val ctx = appContext.reactContext ?: return@Function false
      if (Build.VERSION.SDK_INT >= 31) SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx) else false
    }

    /** Asks Android to download the offline speech pack for a language (Android 13+). */
    AsyncFunction("downloadOfflineVoice") { locale: String, promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null || Build.VERSION.SDK_INT < 33 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)) {
        promise.resolve(false)
        return@AsyncFunction
      }
      mainHandler.post {
        // Checked again here: Android's build checks cannot see the check above from inside this block
        if (Build.VERSION.SDK_INT < 33) {
          promise.resolve(false)
          return@post
        }
        try {
          val sr = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx)
          val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
          }
          sr.triggerModelDownload(intent)
          mainHandler.postDelayed({ try { sr.destroy() } catch (_: Throwable) {} }, 2000)
          promise.resolve(true)
        } catch (t: Throwable) {
          promise.resolve(false)
        }
      }
    }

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
      listen(locale, false, "", promise)
    }

    /** Same as startListening; preferOffline asks the recogniser to work without the internet. */
    AsyncFunction("startListeningWith") { locale: String, preferOffline: Boolean, promise: Promise ->
      listen(locale, preferOffline, "", promise)
    }

    /**
     * Same as startListeningWith; every speech event carries sessionId, so a field's listeners
     * can ignore words heard for another field.
     */
    AsyncFunction("startListeningFor") { locale: String, preferOffline: Boolean, sessionId: String, promise: Promise ->
      listen(locale, preferOffline, sessionId, promise)
    }

    /** Ends the current session at once: no more words or errors come from it. */
    AsyncFunction("cancelListening") { promise: Promise ->
      mainHandler.post {
        val sr = speechRecognizer
        speechRecognizer = null
        try { sr?.cancel() } catch (_: Throwable) {}
        try { sr?.destroy() } catch (_: Throwable) {}
        promise.resolve(true)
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

  /** Deletes PDF page images and shared-file copies more than a day old from the cache. */
  private fun deleteStaleCacheFiles(cache: java.io.File) {
    try {
      val cutoff = System.currentTimeMillis() - 24L * 60 * 60 * 1000
      cache.listFiles()?.forEach { f ->
        val ours = (f.name.startsWith("pdf-") && f.name.endsWith(".png")) || f.name.startsWith("shared-")
        if (ours && f.isFile && f.lastModified() < cutoff) f.delete()
      }
    } catch (_: Throwable) {
      // Best effort: Android clears the cache itself when space runs low
    }
  }

  private fun listen(locale: String, preferOffline: Boolean, sessionId: String, promise: Promise) {
      val ctx = appContext.reactContext
      if (ctx == null) {
        promise.reject("ERR_CONTEXT", "React context unavailable", null)
        return
      }
      if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
        promise.reject("ERR_MIC_PERMISSION", "Microphone permission is required", null)
        return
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
            sendEvent("onSpeechResult", mapOf("text" to text, "isFinal" to true, "sessionId" to sessionId))
            sendEvent("onSpeechEnd", mapOf("done" to true, "sessionId" to sessionId))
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
              sendEvent("onSpeechError", mapOf("code" to error, "sessionId" to sessionId))
            }
            override fun onResults(results: Bundle?) {
              if (speechRecognizer !== sr) return
              val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              val text = matches?.firstOrNull()?.takeIf { it.isNotBlank() } ?: lastPartial
              if (text.isEmpty()) {
                if (!ended) { ended = true; sendEvent("onSpeechError", mapOf("code" to SpeechRecognizer.ERROR_NO_MATCH, "sessionId" to sessionId)) }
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
                sendEvent("onSpeechResult", mapOf("text" to text, "isFinal" to false, "sessionId" to sessionId))
              }
            }
            override fun onEvent(eventType: Int, params: Bundle?) {}
          })
          val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, locale)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            if (preferOffline) putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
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

  /** Rows of words with boxes: [{ text, box: [l, t, r, b], words: [{ text, box }] }], top to bottom. */
  private fun layoutRows(visionText: Text): List<Map<String, Any>> {
    val lines = visionText.textBlocks.flatMap { it.lines }.filter { it.boundingBox != null }
    val rows = mutableListOf<MutableList<Text.Line>>()
    for (line in lines.sortedBy { it.boundingBox!!.exactCenterY() }) {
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
    return rows.map { r ->
      val sorted = r.sortedBy { it.boundingBox!!.left }
      val words = sorted.flatMap { line ->
        val els = line.elements.filter { it.boundingBox != null }
        if (els.isEmpty()) listOf(mapOf("text" to line.text, "box" to boxOf(line.boundingBox!!)))
        else els.map { e -> mapOf("text" to e.text, "box" to boxOf(e.boundingBox!!)) }
      }
      val l = sorted.minOf { it.boundingBox!!.left }
      val t = sorted.minOf { it.boundingBox!!.top }
      val rr = sorted.maxOf { it.boundingBox!!.right }
      val b = sorted.maxOf { it.boundingBox!!.bottom }
      mapOf("text" to sorted.joinToString(" ") { it.text }, "box" to listOf(l, t, rr, b), "words" to words)
    }
  }

  @Suppress("DEPRECATION")
  private fun legacyStream(intent: Intent): Uri? = intent.getParcelableExtra(Intent.EXTRA_STREAM)

  @Suppress("DEPRECATION")
  private fun legacyStreams(intent: Intent): ArrayList<Uri>? = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)

  private fun boxOf(r: android.graphics.Rect): List<Int> = listOf(r.left, r.top, r.right, r.bottom)

  /** Copies the photos or PDFs of a share intent into the cache, so they outlive the sender's permission. */
  private fun copySharedFiles(intent: Intent?): List<String> {
    if (intent == null) return emptyList()
    val ctx = appContext.reactContext ?: return emptyList()
    val uris: List<Uri> = when (intent.action) {
      Intent.ACTION_SEND -> listOfNotNull(
        if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else legacyStream(intent)
      )
      Intent.ACTION_SEND_MULTIPLE -> (
        if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else legacyStreams(intent)
      )?.toList() ?: emptyList()
      else -> emptyList()
    }
    val stamp = System.currentTimeMillis()
    return uris.take(10).mapIndexedNotNull { i, uri ->
      try {
        val type = ctx.contentResolver.getType(uri) ?: intent.type ?: ""
        val ext = if (type.contains("pdf")) "pdf" else if (type.contains("png")) "png" else "jpg"
        val file = java.io.File(ctx.cacheDir, "shared-$stamp-$i.$ext")
        ctx.contentResolver.openInputStream(uri)?.use { input -> file.outputStream().use { input.copyTo(it) } } ?: return@mapIndexedNotNull null
        Uri.fromFile(file).toString()
      } catch (_: Throwable) {
        null
      }
    }
  }
}
