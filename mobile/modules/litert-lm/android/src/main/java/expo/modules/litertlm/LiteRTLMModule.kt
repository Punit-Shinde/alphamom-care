package expo.modules.litertlm

import android.os.Build
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Content
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.Message
import com.google.ai.edge.litertlm.MessageCallback
import com.google.ai.edge.litertlm.OpenApiTool
import com.google.ai.edge.litertlm.SamplerConfig
import com.google.ai.edge.litertlm.ThinkingConfig
import com.google.ai.edge.litertlm.tool
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.CancellationException
import java.util.concurrent.TimeUnit

/**
 * Bridges LiteRT-LM to JS. One engine per app (it holds the memory-mapped weights and takes
 * seconds to load); one conversation per chat. Tool calling is manual: the model's tool calls
 * are sent to JS as `onToolCalls`, JS runs its SQLite/analytics tools and answers with
 * `sendToolResponses`. The model never touches the database.
 */
class LiteRTLMModule : Module() {
  /** All engine work runs on one background thread, so init/close never race. */
  private val worker = Executors.newSingleThreadExecutor { r -> Thread(r, "litertlm-worker") }
  /** Hashing a 2.6 GB file takes many seconds: on its own thread so engine calls never wait behind it. */
  private val hasher = Executors.newSingleThreadExecutor { r -> Thread(r, "litertlm-hash") }

  @Volatile private var engine: Engine? = null
  @Volatile private var engineKey: String? = null
  private val sessions = ConcurrentHashMap<String, Session>()

  /**
   * One chat. sendMessageAsync returns at once and the model keeps generating on LiteRT-LM's own
   * thread, so `running` is set on send and counted down when the turn ends (done or error).
   * Closing waits for it: closing a conversation mid-generation can crash in native code.
   * `lock` and `closed` keep cancel (called straight from JS, off the worker) away from close.
   */
  private class Session(val conversation: Conversation) {
    val lock = Any()
    @Volatile var closed = false
    @Volatile var running: CountDownLatch? = null
  }

  override fun definition() = ModuleDefinition {
    Name("LiteRTLM")

    Events("onToken", "onToolCalls", "onComplete", "onError")

    /** LiteRT-LM ships 64-bit native libraries only. */
    Function("isDeviceSupported") { Build.SUPPORTED_64_BIT_ABIS.isNotEmpty() }

    Function("isEngineReady") { engine?.isInitialized() == true }

    AsyncFunction("sha256File") { path: String, promise: Promise ->
      hasher.execute {
        try {
          val digest = MessageDigest.getInstance("SHA-256")
          FileInputStream(File(path)).use { input ->
            val buffer = ByteArray(1 shl 20)
            while (true) {
              val read = input.read(buffer)
              if (read < 0) break
              digest.update(buffer, 0, read)
            }
          }
          promise.resolve(digest.digest().joinToString("") { "%02x".format(it) })
        } catch (t: Throwable) {
          promise.reject("ERR_SHA256", t.message ?: "Could not hash file", t)
        }
      }
    }

    AsyncFunction("initializeEngine") { options: Map<String, Any?>, promise: Promise ->
      worker.execute {
        try {
          val modelPath = options["modelPath"] as? String ?: throw IllegalArgumentException("modelPath is required")
          val preferGpu = options["preferGpu"] as? Boolean ?: true
          val maxNumTokens = (options["maxNumTokens"] as? Number)?.toInt() ?: 2048
          val key = "$modelPath|$maxNumTokens"
          val current = engine
          // Same model already loaded; unless the app now asks for CPU and this one runs on the GPU
          if (current != null && current.isInitialized() && engineKey == key && (preferGpu || currentBackend != "gpu")) {
            promise.resolve(mapOf("backend" to (currentBackend ?: "cpu")))
            return@execute
          }
          closeEverything()
          require(File(modelPath).exists()) { "Model file not found" }
          val cacheDir = appContext.reactContext?.cacheDir?.path

          // GPU first; OpenCL/Vulkan driver problems on some chipsets surface here, so retry on CPU.
          val (created, backendName) =
            if (preferGpu) {
              try {
                createEngine(modelPath, Backend.GPU(), maxNumTokens, cacheDir) to "gpu"
              } catch (t: Throwable) {
                createEngine(modelPath, Backend.CPU(), maxNumTokens, cacheDir) to "cpu"
              }
            } else {
              createEngine(modelPath, Backend.CPU(), maxNumTokens, cacheDir) to "cpu"
            }
          engine = created
          engineKey = key
          currentBackend = backendName
          promise.resolve(mapOf("backend" to backendName))
        } catch (t: Throwable) {
          promise.reject("ERR_ENGINE_INIT", t.message ?: "Engine failed to start", t)
        }
      }
    }

    AsyncFunction("createSession") { options: Map<String, Any?>, promise: Promise ->
      worker.execute {
        try {
          val current = engine ?: throw IllegalStateException("Engine is not initialized")
          val systemPrompt = options["systemPrompt"] as? String ?: ""
          val toolsJson = options["toolsJson"] as? String ?: "[]"
          val sampler =
            SamplerConfig(
              topK = (options["topK"] as? Number)?.toInt() ?: 40,
              topP = (options["topP"] as? Number)?.toDouble() ?: 0.95,
              temperature = (options["temperature"] as? Number)?.toDouble() ?: 0.2,
            )
          val tools = parseTools(toolsJson).map { tool(it) }
          val conversation =
            current.createConversation(
              ConversationConfig(
                systemInstruction = Contents.of(systemPrompt),
                tools = tools,
                samplerConfig = sampler,
                automaticToolCalling = false,
                thinkingConfig = ThinkingConfig(enableThinking = false),
              )
            )
          val id = UUID.randomUUID().toString()
          sessions[id] = Session(conversation)
          promise.resolve(id)
        } catch (t: Throwable) {
          promise.reject("ERR_SESSION", t.message ?: "Could not start chat", t)
        }
      }
    }

    AsyncFunction("sendMessage") { sessionId: String, text: String, promise: Promise ->
      // Looked up on the worker: a destroy or release queued before this has already run there
      worker.execute {
        try {
          send(sessionId, Message.user(text))
          promise.resolve(null)
        } catch (t: Throwable) {
          promise.reject(if (t is UnknownSession) "ERR_SESSION" else "ERR_SEND", t.message ?: "Send failed", t)
        }
      }
    }

    AsyncFunction("sendToolResponses") { sessionId: String, responsesJson: String, promise: Promise ->
      worker.execute {
        try {
          val arr = JSONArray(responsesJson)
          val responses =
            (0 until arr.length()).map { i ->
              val o = arr.getJSONObject(i)
              Content.ToolResponse(o.getString("name"), parseJsonValue(o.optString("responseJson", "null")))
            }
          send(sessionId, Message.tool(Contents.of(responses)))
          promise.resolve(null)
        } catch (t: Throwable) {
          promise.reject(if (t is UnknownSession) "ERR_SESSION" else "ERR_SEND", t.message ?: "Send failed", t)
        }
      }
    }

    // Not on the worker: it must interrupt a generation right away. The session lock makes sure
    // it never runs on a conversation that is being closed.
    AsyncFunction("cancelGeneration") { sessionId: String ->
      val s = sessions[sessionId]
      if (s != null) {
        synchronized(s.lock) {
          if (!s.closed && s.running != null) {
            try {
              s.conversation.cancelProcess()
            } catch (_: Throwable) {
              // Already finished.
            }
          }
        }
      }
    }

    AsyncFunction("destroySession") { sessionId: String, promise: Promise ->
      worker.execute {
        sessions.remove(sessionId)?.let { closeSession(it) }
        promise.resolve(null)
      }
    }

    AsyncFunction("releaseEngine") { promise: Promise ->
      worker.execute {
        closeEverything()
        promise.resolve(null)
      }
    }

    OnDestroy {
      worker.execute { closeEverything() }
      worker.shutdown()
      hasher.shutdownNow()
    }
  }

  @Volatile private var currentBackend: String? = null

  private fun createEngine(path: String, backend: Backend, maxNumTokens: Int, cacheDir: String?): Engine {
    val e = Engine(EngineConfig(modelPath = path, backend = backend, maxNumTokens = maxNumTokens, cacheDir = cacheDir))
    try {
      e.initialize()
    } catch (t: Throwable) {
      runCatching { e.close() }
      throw t
    }
    return e
  }

  private class UnknownSession : IllegalStateException("Unknown session")

  /** Sends one turn. Worker thread only. */
  private fun send(sessionId: String, message: Message) {
    val s = sessions[sessionId] ?: throw UnknownSession()
    synchronized(s.lock) {
      if (s.closed) throw UnknownSession()
      val turn = CountDownLatch(1)
      s.running = turn
      try {
        s.conversation.sendMessageAsync(message, StreamCallback(sessionId, s, turn))
      } catch (t: Throwable) {
        s.running = null
        turn.countDown()
        throw t
      }
    }
  }

  /**
   * Closes one conversation. Worker thread only. A generation still running is cancelled and
   * waited for (up to 3 s) first, since closing it mid-generation can crash in native code.
   */
  private fun closeSession(s: Session) {
    val running =
      synchronized(s.lock) {
        if (s.closed) return
        s.closed = true
        s.running
      }
    if (running != null && running.count > 0) {
      runCatching { s.conversation.cancelProcess() }
      runCatching { running.await(3, TimeUnit.SECONDS) }
    }
    runCatching { s.conversation.close() }
  }

  /** Conversations must be closed before the engine, or Engine.close() throws. */
  private fun closeEverything() {
    sessions.keys.toList().forEach { id -> sessions.remove(id)?.let { closeSession(it) } }
    engine?.let { runCatching { it.close() } }
    engine = null
    engineKey = null
    currentBackend = null
  }

  /** Streams one model turn to JS. A turn ends either with tool calls or with the answer. */
  private inner class StreamCallback(
    private val sessionId: String,
    private val session: Session,
    private val turn: CountDownLatch,
  ) : MessageCallback {
    private val toolCalls = mutableListOf<Map<String, Any?>>()
    // LiteRT-LM 0.20 reports no finish reason; JS treats null as a normal stop.
    private val finishReason: String? = null

    override fun onMessage(message: Message) {
      if (message.toolCalls.isNotEmpty()) {
        message.toolCalls.forEach { call ->
          toolCalls.add(mapOf("name" to call.name, "argumentsJson" to JSONObject(call.arguments).toString()))
        }
        return
      }
      val text = message.toString()
      if (text.isNotEmpty()) sendEvent("onToken", mapOf("sessionId" to sessionId, "text" to text))
    }

    override fun onDone() {
      try {
        if (toolCalls.isNotEmpty()) {
          sendEvent("onToolCalls", mapOf("sessionId" to sessionId, "calls" to toolCalls.toList()))
        } else {
          sendEvent("onComplete", mapOf("sessionId" to sessionId, "finishReason" to finishReason))
        }
      } finally {
        endTurn()
      }
    }

    override fun onError(throwable: Throwable) {
      try {
        sendEvent(
          "onError",
          mapOf(
            "sessionId" to sessionId,
            "message" to (throwable.message ?: "Generation failed"),
            "cancelled" to (throwable is CancellationException),
          )
        )
      } finally {
        endTurn()
      }
    }

    /** The generation is over: the conversation may be closed now. */
    // No lock here: cancelProcess() runs under the session lock and may wait for this callback.
    private fun endTurn() {
      if (session.running === turn) session.running = null
      turn.countDown()
    }
  }

  /** Tools come from JS as a JSON array of {name, description, parameters}. */
  private fun parseTools(json: String): List<OpenApiTool> {
    val arr = JSONArray(json)
    return (0 until arr.length()).map { i ->
      val description = arr.getJSONObject(i).toString()
      object : OpenApiTool {
        override fun getToolDescriptionJsonString(): String = description

        // Never called: automaticToolCalling is off and JS answers tool calls itself.
        override fun execute(paramsJsonString: String): String = "{\"error\":\"handled in app\"}"
      }
    }
  }

  /** Turns a JSON string into Map/List/primitives so the tool response is real JSON to the model. */
  private fun parseJsonValue(json: String): Any? {
    val trimmed = json.trim()
    return when {
      trimmed.startsWith("{") -> toKotlin(JSONObject(trimmed))
      trimmed.startsWith("[") -> toKotlin(JSONArray(trimmed))
      trimmed == "null" || trimmed.isEmpty() -> null
      else -> trimmed
    }
  }

  private fun toKotlin(value: Any?): Any? =
    when (value) {
      is JSONObject -> value.keys().asSequence().associateWith { toKotlin(value.get(it)) }
      is JSONArray -> (0 until value.length()).map { toKotlin(value.get(it)) }
      JSONObject.NULL -> null
      else -> value
    }
}
