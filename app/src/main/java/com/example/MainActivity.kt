package com.example

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.IOException

/**
 * Hardware-accelerated fullscreen offline WebView host for Hospital Nightmare (Three.js r188).
 * Serves bundled assets from assets/web/ over a virtual HTTPS origin so ES Modules load cleanly
 * offline with zero CORS issues and zero external CDN requirements.
 */
class MainActivity : ComponentActivity() {

  private var webView: WebView? = null

  companion object {
    private const val ASSET_HOST = "appassets.androidplatform.net"
    private const val ENTRY_URL = "https://$ASSET_HOST/assets/web/index.html"
  }

  @SuppressLint("SetJavaScriptEnabled")
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    WindowCompat.setDecorFitsSystemWindows(window, false)
    hideSystemBars()

    val wv = WebView(this).apply {
      setBackgroundColor(Color.parseColor("#06090C"))
      setLayerType(View.LAYER_TYPE_HARDWARE, null)
      isFocusable = true
      isFocusableInTouchMode = true

      settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        mediaPlaybackRequiresUserGesture = false
        allowFileAccess = false
        allowContentAccess = false
        cacheMode = WebSettings.LOAD_DEFAULT
        useWideViewPort = true
        loadWithOverviewMode = true
        setSupportZoom(false)
        builtInZoomControls = false
        displayZoomControls = false
      }

      webChromeClient = object : WebChromeClient() {
        override fun onConsoleMessage(msg: ConsoleMessage): Boolean {
          val text = "${msg.message()} (${msg.sourceId()}:${msg.lineNumber()})"
          when (msg.messageLevel()) {
            ConsoleMessage.MessageLevel.ERROR -> Log.e("HospitalWebView", text)
            ConsoleMessage.MessageLevel.WARNING -> Log.w("HospitalWebView", text)
            else -> Log.d("HospitalWebView", text)
          }
          return true
        }
      }

      webViewClient = object : WebViewClient() {
        override fun shouldInterceptRequest(
          view: WebView,
          request: WebResourceRequest
        ): WebResourceResponse? {
          val uri = request.url
          if (uri.scheme == "https" && uri.host == ASSET_HOST) {
            val path = uri.path ?: return null
            if (path == "/favicon.ico") {
              return WebResourceResponse("image/x-icon", "UTF-8", 204, "No Content", emptyMap(), null)
            }
            if (path.startsWith("/assets/")) {
              val assetPath = path.removePrefix("/assets/")
              return serveLocalAsset(assetPath)
            }
          }
          return null
        }
      }

      loadUrl(ENTRY_URL)
    }

    webView = wv
    setContentView(wv)

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView?.evaluateJavascript("window.__hospitalPause && window.__hospitalPause();", null)
      }
    })
  }

  private fun serveLocalAsset(assetPath: String): WebResourceResponse? {
    return try {
      val stream = assets.open(assetPath)
      val mime = when {
        assetPath.endsWith(".html", true) -> "text/html"
        assetPath.endsWith(".js", true) || assetPath.endsWith(".mjs", true) -> "application/javascript"
        assetPath.endsWith(".css", true) -> "text/css"
        assetPath.endsWith(".json", true) -> "application/json"
        assetPath.endsWith(".png", true) -> "image/png"
        assetPath.endsWith(".jpg", true) || assetPath.endsWith(".jpeg", true) -> "image/jpeg"
        assetPath.endsWith(".svg", true) -> "image/svg+xml"
        assetPath.endsWith(".glb", true) -> "model/gltf-binary"
        assetPath.endsWith(".gltf", true) -> "model/gltf+json"
        assetPath.endsWith(".wasm", true) -> "application/wasm"
        else -> "application/octet-stream"
      }
      val headers = mapOf(
        "Access-Control-Allow-Origin" to "*",
        "Cache-Control" to "public, max-age=31536000, immutable"
      )
      WebResourceResponse(mime, "UTF-8", 200, "OK", headers, stream)
    } catch (_: IOException) {
      WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", emptyMap(), null)
    }
  }

  private fun hideSystemBars() {
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      window.attributes.layoutInDisplayCutoutMode =
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideSystemBars()
  }

  override fun onPause() {
    webView?.evaluateJavascript("window.__hospitalPause && window.__hospitalPause();", null)
    webView?.onPause()
    super.onPause()
  }

  override fun onResume() {
    super.onResume()
    webView?.onResume()
    webView?.evaluateJavascript("window.__hospitalResume && window.__hospitalResume();", null)
    hideSystemBars()
  }

  override fun onDestroy() {
    webView?.destroy()
    webView = null
    super.onDestroy()
  }
}
