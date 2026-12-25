package io.github.softcoder183.etucep

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import org.json.JSONObject

/** Giriş penceresinin sonucunu köprüye taşır. */
object LoginBroker {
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
    private val main = Handler(Looper.getMainLooper())
    private lateinit var cfg: JSONObject
    private var filled = false
    private var pressed = false                     // giriş düğmesine en çok bir kez otomatik basılır (yanlış şifreyle hesap kilitlenmesin)
    private var streak = 0
    private var finished = false
    private val until = System.currentTimeMillis() + 10 * 60_000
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
                "var on=location.protocol==='https:'&&location.href.indexOf(${JSONObject.quote(cfg.getString("base"))})===0&&document.readyState==='complete';" +
                "var off=!!r&&!u&&!new RegExp(r,'i').test(location.pathname+location.search);" +
                "return JSON.stringify({done:on&&(!p||off)})})()"
            web.evaluateJavascript(js) { raw ->
                val v = runCatching { JSONObject(JSONObject("{\"v\":$raw}").getString("v")) }.getOrNull()
                streak = if (onSite && v?.optBoolean("done") == true) streak + 1 else 0
                if (streak >= 2) end(Result.success(LoginBroker.cookies(cfg.getString("base")) to null)) else main.postDelayed(this, 1000) }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        cfg = JSONObject(intent.getStringExtra("ayar")!!)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(Color.WHITE) }
        val bar = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL; setPadding(32, 8, 8, 8) }
        bar.addView(TextView(this).apply { text = cfg.getString("name") + if (stay) "" else " girişi"; textSize = 16f; setTextColor(Color.BLACK) }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        bar.addView(Button(this, null, android.R.attr.borderlessButtonStyle).apply { text = "Kapat"; setOnClickListener { close() } })
        web = WebView(this)
        root.addView(bar)
        root.addView(web, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(i.left, i.top, i.right, i.bottom)
            WindowInsetsCompat.CONSUMED
        }
        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = true
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        CookieManager.getInstance().setAcceptCookie(true)
        // Uygulamanın oturumu pencereye taşınır (stay: anket gibi sayfalar giriş istemeden açılır)
        cfg.optJSONArray("cookies")?.let { list ->
            val base = cfg.getString("base")
            for (i in 0 until list.length()) list.optJSONObject(i)?.let { CookieManager.getInstance().setCookie(base, it.getString("name") + "=" + it.getString("value") + "; Path=/; Secure") }
        }
        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) { fill() }
        }
        web.loadUrl(cfg.getString("url"))
        main.postDelayed(poll, 1500)
    }

    /**
     * Giriş sayfası her yüklendiğinde boş alanlar kayıtlı bilgilerle doldurulur (kullanıcının yazdığı alana, başka bir hesabın
     * adı yazılı forma dokunulmaz; e-posta alanı telefonca doldurulmuşsa şifre yine yazılır).
     * Düğmeye en çok bir kez basılır; düğme reCAPTCHA'lıysa önce reCAPTCHA'nın hazır olması beklenir (en çok ~10 sn), olmazsa basılmaz.
     * Doğrulama sorusu çıkarsa kullanıcı yanıtlar (atlatılmaz, çözülmez). Şifre yalnızca sitenin kendi sayfasına gider.
     */
    private fun fill() {
        if (finished || cfg.isNull("fill") || cfg.isNull("userField")) return
        if (web.url?.startsWith(cfg.getString("base")) != true) return
        val f = cfg.getJSONObject("fill")
        val args = JSONObject().put("u", cfg.getString("userField")).put("p", cfg.getString("passwordField")).put("s", cfg.opt("submit")).put("c", cfg.opt("captchaField"))
            .put("user", f.getString("user")).put("password", f.getString("password")).put("press", !pressed)
        web.evaluateJavascript("""(function(a){
            var q=function(s){return s?document.querySelector(s):null}, u=q(a.u), p=q(a.p);
            if(!u||!p) return 0;
            var set=function(el,v){var d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');d.set.call(el,v);
              el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
            if(u.value&&u.value.trim().toLowerCase()!==a.user.toLowerCase()) return 1;
            if(!u.value) set(u,a.user); if(!p.value) set(p,a.password);
            var b=q(a.s);
            if(!a.press||!b||(a.c&&q(a.c))) return 1;
            var n=0, t=setInterval(function(){
              n++;
              var ok=!b.classList.contains('g-recaptcha')||(window.grecaptcha&&window.___grecaptcha_cfg&&Object.keys(window.___grecaptcha_cfg.clients||{}).length>0);
              if(ok){clearInterval(t);b.click();} else if(n>=34){clearInterval(t);}
            },300);
            return 2;})($args)""") { if (it == "1" || it == "2") filled = true; if (it == "2") pressed = true }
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
