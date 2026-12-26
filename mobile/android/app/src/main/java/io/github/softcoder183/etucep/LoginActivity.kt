package io.github.softcoder183.etucep

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.MutableContextWrapper
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream

/** Giriş penceresinin sonucunu köprüye taşır; giriş sayfasını pencere açılmadan hazırlar. */
object LoginBroker {
    private class Ready(val web: WebView, val holder: MutableContextWrapper, val base: String) { val at = System.currentTimeMillis(); var failed = false }
    private const val KEEP = 10 * 60_000L          // hazır sayfa bu kadar bekler, sonra bırakılır
    private var ready: Ready? = null
    private val main = Handler(Looper.getMainLooper())

    @SuppressLint("SetJavaScriptEnabled")
    fun newWeb(context: Context) = WebView(context).apply {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        CookieManager.getInstance().setAcceptCookie(true)
    }

    /** Gereksiz dosya için boş yanıt, yoksa null (session.mjs skip). */
    fun skipped(skip: Regex?, request: WebResourceRequest): WebResourceResponse? {
        val url = request.url.toString()
        if (skip?.containsMatchIn(url) != true) return null
        return WebResourceResponse(if (url.contains("css")) "text/css" else "text/javascript", "utf-8", ByteArrayInputStream(ByteArray(0)))
    }

    /** Ana iş parçacığında çağrılır. Süresi geçmemiş hazır sayfa varsa bir şey yapmaz. */
    fun prepare(context: Context, cfg: JSONObject) {
        ready?.let { if (!it.failed && it.base == cfg.getString("base") && System.currentTimeMillis() - it.at < KEEP) return }
        drop()
        val holder = MutableContextWrapper(context.applicationContext)
        val web = newWeb(holder)
        val r = Ready(web, holder, cfg.getString("base"))
        val skip = if (cfg.isNull("atla")) null else Regex(cfg.getString("atla"))
        val m = context.resources.displayMetrics
        web.layout(0, 0, m.widthPixels, m.heightPixels)
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = skipped(skip, request)
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) { if (request.isForMainFrame) r.failed = true }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, res: WebResourceResponse) { if (request.isForMainFrame) r.failed = true }
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { if (ready === r) drop(); return true }
        }
        ready = r
        web.loadUrl(cfg.getString("url"))
        main.postDelayed({ if (ready === r) drop() }, KEEP)
    }

    /** Hazır sayfayı pencereye verir; yoksa ya da yüklenememişse null. */
    fun take(activity: Activity, base: String): WebView? {
        val r = ready ?: return null
        if (r.failed || r.base != base) { drop(); return null }
        ready = null
        r.holder.baseContext = activity
        return r.web
    }

    fun drop() { val r = ready; ready = null; r?.web?.destroy() }

    var pending: ((Result<Pair<JSONArray, JSONObject?>>) -> Unit)? = null

    fun cookies(base: String): JSONArray {
        val out = JSONArray()
        CookieManager.getInstance().getCookie(base)?.split(";")?.forEach {
            val name = it.substringBefore("=").trim()
            if (name.isNotEmpty()) out.put(JSONObject().put("name", name).put("value", it.substringAfter("=", "").trim()))
        }
        return out
    }
}

/**
 * stay: true ise pencere giriş için değil bir sayfayı (ör. Ortam'daki anket) uygulamanın oturumuyla göstermek için açılır;
 * girişten sonra kapanmaz, kullanıcı "Kapat"a basınca biter. Oturum düşmüşse giriş formu yine kayıtlı bilgilerle doldurulur.
 *
 * Sitenin kendi giriş sayfası uygulama içinde açılır. Kayıtlı bilgi varsa form doldurulur ve düğmeye basılır; doğrulama sorusu
 * çıkarsa ya da kod istenirse kullanıcı kendisi yanıtlar (atlatılmaz, çözülmez). Sayfada şifre alanı kalmayınca çerezler alınır.
 */
class LoginActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var cover: View
    private lateinit var note: TextView
    private val main = Handler(Looper.getMainLooper())
    private lateinit var cfg: JSONObject
    private var filled = false
    private var state = "yok"                      // doldurma betiğinin son durumu (server/doldur.mjs)
    private var pressed = false                     // giriş düğmesine en çok bir kez otomatik basılır (yanlış şifreyle hesap kilitlenmesin)
    private var streak = 0
    private var finished = false
    private val until = System.currentTimeMillis() + 10 * 60_000
    private val skip by lazy { if (cfg.isNull("atla")) null else Regex(cfg.getString("atla")) }
    private val stay by lazy { cfg.optBoolean("stay") }

    private val poll = object : Runnable {
        override fun run() {
            if (finished || stay) return
            if (System.currentTimeMillis() > until) return end(Result.failure(Exception("Giriş için süre doldu")))
            val onSite = web.url?.startsWith(cfg.getString("base")) == true
            val pass = JSONObject.quote(cfg.getString("passwordField"))
            val user = if (cfg.isNull("userField")) "null" else JSONObject.quote(cfg.getString("userField"))
            // Giriş bitti: şifre alanı kalmadı ya da giriş formu yok ve adres giriş sayfasının adresi değil (Ortam'ın giriş sonrası
            // sayfasında başka bir şifre alanı olabiliyordu). Sayfanın kendisi yüklenmiş olmalı: bağlantı yavaşken boş sayfada da
            // şifre alanı olmadığı için pencere giriş yapılmadan kapanıyordu; bağlantı hatası sayfası da giriş sayılmaz.
            val redir = if (cfg.isNull("loginRedirect")) "null" else JSONObject.quote(cfg.getString("loginRedirect"))
            // Alan değerleri uygulamaya döndürülmez; yalnızca sayfa içinde "kullanıcı yazıyor mu" diye bakılır.
            val js = "(function(){var p=document.querySelector($pass),u=$user&&document.querySelector($user),r=$redir;" +
                "var on=location.protocol==='https:'&&location.href.indexOf(${JSONObject.quote(cfg.getString("base"))})===0&&document.readyState!=='loading'&&!!document.body;" +
                "var off=!!r&&!u&&!new RegExp(r,'i').test(location.pathname+location.search);" +
                "return JSON.stringify({done:on&&(!p||off)})})()"
            web.evaluateJavascript(js) { raw ->
                val v = runCatching { JSONObject(JSONObject("{\"v\":$raw}").getString("v")) }.getOrNull()
                streak = if (onSite && v?.optBoolean("done") == true) streak + 1 else 0
                if (streak >= 3) end(Result.success(LoginBroker.cookies(cfg.getString("base")) to null)) else main.postDelayed(this, 250) }
        }
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        cfg = JSONObject(intent.getStringExtra("ayar")!!)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.WHITE) }
        val bar = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(32, 8, 8, 8) }
        bar.addView(TextView(this).apply { text = cfg.getString("name") + if (stay) "" else " girişi"; textSize = 16f; setTextColor(Color.BLACK) }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        bar.addView(Button(this, null, android.R.attr.borderlessButtonStyle).apply { text = "Kapat"; setOnClickListener { close() } })
        val prepared = if (stay) null else LoginBroker.take(this, cfg.getString("base"))
        web = prepared ?: LoginBroker.newWeb(this)
        note = TextView(this).apply { textSize = 14f; setTextColor(Color.rgb(27, 68, 156)); setBackgroundColor(Color.rgb(232, 238, 250)); setPadding(32, 20, 32, 20); visibility = View.GONE
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE }
        // Sayfa gelip alanlar dolana kadar boş form görünmesin
        cover = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setBackgroundColor(Color.WHITE); isClickable = true; setPadding(64, 0, 64, 0)
            addView(ProgressBar(context))
            addView(TextView(context).apply { text = "${cfg.getString("name")} sayfası açılıyor, bilgilerin yazılacak…"; textSize = 15f; gravity = Gravity.CENTER; setTextColor(Color.DKGRAY); setPadding(0, 32, 0, 0) })
            visibility = if (cfg.isNull("fill") || stay) View.GONE else View.VISIBLE
        }
        val page = FrameLayout(this).apply { addView(web, FrameLayout.LayoutParams(-1, -1)); addView(cover, FrameLayout.LayoutParams(-1, -1)) }
        root.addView(bar)
        root.addView(note)
        root.addView(page, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(i.left, i.top, i.right, i.bottom)
            WindowInsetsCompat.CONSUMED
        }
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = true
        // Uygulamanın oturumu pencereye taşınır (stay: anket gibi sayfalar giriş istemeden açılır)
        cfg.optJSONArray("cookies")?.let { list ->
            val base = cfg.getString("base")
            for (i in 0 until list.length()) list.optJSONObject(i)?.let { CookieManager.getInstance().setCookie(base, it.getString("name") + "=" + it.getString("value") + "; Path=/; Secure") }
        }
        web.webViewClient = object : WebViewClient() {
            // Giriş için gerekmeyen büyük betikler inmez (session.mjs skip); sayfa ve reCAPTCHA çok daha çabuk hazır olur
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = LoginBroker.skipped(skip, request)
            override fun onPageStarted(view: WebView, url: String, icon: Bitmap?) { fill() }
            override fun onPageCommitVisible(view: WebView, url: String) { fill() }
            // Sayfa indi ama giriş formu yok (oturum açıkmış ya da bağlantı hatası): örtü kalkar, sayfa olduğu gibi görünür
            override fun onPageFinished(view: WebView, url: String) { fill(); main.postDelayed({ if (!filled) ready("") }, 400) }
        }
        // Sayfa önceden hazırlandıysa form daha pencere çizilmeden dolar
        if (prepared == null) web.loadUrl(cfg.getString("url"))
        else if (web.progress == 100) main.postDelayed({ if (!filled) ready("") }, 1500)
        filler.run()
        main.postDelayed({ if (!filled) ready("") }, 25_000)
        main.postDelayed(poll, 500)
    }

    /**
     * Giriş sayfasını izler (saniyede ~8 kez, sayfanın yüklenmesi beklenmeden; betik server/doldur.mjs'ten gelir) ve boş alanları kayıtlı bilgilerle doldurur: alanlar
     * sayfada belirir belirmez dolar. Eskiden sayfanın bütünü (resimler, reCAPTCHA, sayaçlar) inince dolduruluyordu; yavaş bağlantıda
     * 20 saniye boş form görünüyor, boş formla "Giriş Yap"a basılınca okul "Hatalı E-posta adresi" diyordu. Kullanıcının yazdığı
     * alana ve başka bir hesabın adı yazılı forma dokunulmaz; kullanıcı doldurulan alanı silerse yeniden yazılmaz.
     * Düğmeye en çok bir kez basılır; düğme reCAPTCHA'lıysa önce reCAPTCHA'nın hazır olması beklenir, olmazsa basılmaz.
     * Doğrulama sorusu çıkarsa kullanıcı yanıtlar (atlatılmaz, çözülmez). Şifre yalnızca sitenin kendi sayfasına gider.
     */
    private val filler = object : Runnable {
        override fun run() {
            if (finished) return
            if (System.currentTimeMillis() > until && !stay) return
            fill()
            main.postDelayed(this, if (state == "dolu" || state == "kod") 600 else 120)
        }
    }

    private fun fill() {
        if (finished || cfg.isNull("fill") || cfg.isNull("userField") || cfg.isNull("betik")) return
        if (web.url?.startsWith(cfg.getString("base")) != true) return
        val f = cfg.getJSONObject("fill")
        val args = JSONObject().put("base", cfg.getString("base")).put("u", cfg.getString("userField")).put("p", cfg.getString("passwordField")).put("s", cfg.opt("submit")).put("c", cfg.opt("captchaField"))
            .put("user", f.getString("user")).put("password", f.getString("password")).put("press", !pressed)
        web.evaluateJavascript("(" + cfg.getString("betik") + ")($args)") { raw ->
            if (finished) return@evaluateJavascript
            state = raw?.trim('"') ?: "yok"
            when (state) {
                "yok" -> if (filled && note.visibility == View.VISIBLE) ready("")      // giriş sayfasından çıkıldı
                "bekliyor" -> { filled = true; ready("Bilgilerin yazıldı, giriş yapılıyor…") }
                "basildi" -> { filled = true; pressed = true; ready("Bilgilerin yazıldı, giriş yapılıyor…") }
                "dolu" -> { filled = true; ready(if (pressed) "Giriş sürüyor. Sayfa bir uyarı gösterirse bilgilerini denetleyip Giriş Yap'a bas." else "Bilgilerin yazıldı. Giriş Yap'a bas.") }
                "kod" -> { filled = true; ready("Bilgilerin yazıldı. Kodu yazıp giriş yap.") }
                "baska" -> ready("")
            }
        }
    }

    /** Alanlar dolu: örtü kalkar, üst satırda ne olduğu yazar. */
    private fun ready(text: String) {
        cover.visibility = View.GONE
        note.text = text
        note.visibility = if (text.isEmpty()) View.GONE else View.VISIBLE
    }

    private fun end(r: Result<Pair<JSONArray, JSONObject?>>) {
        if (finished) return
        finished = true
        CookieManager.getInstance().flush()
        LoginBroker.pending?.invoke(r)
        LoginBroker.pending = null
        finish()
    }

    /**
     * Kapat: sonuç o anki çerezlerdir. Giriş penceresinde çerezleri çekirdek siteye sorar (session.mjs login): kullanıcı girdiyse
     * oturum alınır, girmediyse giriş başarısız sayılır. Sayfa penceresinde (stay) yalnızca yeniden girildiyse çerez döner.
     */
    private fun close() {
        val cookies = if (stay && !filled) JSONArray() else LoginBroker.cookies(cfg.getString("base"))
        end(if (stay || cookies.length() > 0) Result.success(cookies to null) else Result.failure(Exception("Giriş penceresi kapatıldı")))
    }

    @Deprecated("Android 12 ve öncesi") override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else close()
    }
    override fun onDestroy() { close(); web.destroy(); super.onDestroy() }
}
