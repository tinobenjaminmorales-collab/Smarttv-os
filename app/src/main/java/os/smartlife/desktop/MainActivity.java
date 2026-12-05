package os.smartlife.desktop;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslCertificate;
import android.net.http.SslError;
import android.net.ConnectivityManager;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebResourceResponse;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.HashSet;
import java.util.Set;

/**
 * SmartLife OS · TV.
 *
 * Una sola actividad que hace de launcher (pantalla de inicio) de la TV.
 * Toda la interfaz (inicio, apps, tienda, multimedia, ajustes…) vive en un
 * único WebView ligero que carga assets/os/index.html.
 *
 * El navegador usa un segundo WebView, sin acceso al puente de Android,
 * colocado encima del área de la página. Se crea solo cuando se usa.
 */
public class MainActivity extends Activity {

    WebView web;
    WebView browser;
    FrameLayout root;
    private OsBridge bridge;
    private String pageNavJs;
    private boolean okLongSent;
    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            String a = i.getAction();
            if (a == null) return;
            if (a.startsWith("android.intent.action.MEDIA_")) {
                JSONObject o = new JSONObject();
                try {
                    o.put("state", Intent.ACTION_MEDIA_MOUNTED.equals(a) ? "mounted" : "removed");
                    o.put("path", i.getData() != null ? i.getData().getPath() : "");
                } catch (JSONException e) { Diag.log("archivos", "Evento de USB", null, e); }
                sendEvent("usb", o.toString());
            } else if (ConnectivityManager.CONNECTIVITY_ACTION.equals(a)) {
                sendEvent("net", "");
            } else if (a.startsWith("android.intent.action.PACKAGE_")) {
                if (Intent.ACTION_PACKAGE_ADDED.equals(a) && bridge != null && i.getData() != null) bridge.onPackageAdded(i.getData().getSchemeSpecificPart());
                sendEvent("apps", "");
            }
        }
    };

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Diag.init(this);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(11, 11, 12));

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        // 11.0: la interfaz no lee archivos con XHR; solo los muestra con <img>/<video>.
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setUseWideViewPort(false);
        s.setLoadWithOverviewMode(false);
        s.setTextZoom(100);
        s.setDefaultTextEncodingName("utf-8");
        web.setBackgroundColor(Color.rgb(11, 11, 12));
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        s.setRenderPriority(WebSettings.RenderPriority.HIGH);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                // El escritorio nunca navega fuera de sus propios archivos.
                return !url.startsWith("file:///android_asset/");
            }
        });
        bridge = new OsBridge(this);
        web.addJavascriptInterface(bridge, "Android");
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);

        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        web.loadUrl("file:///android_asset/os/index.html");
        web.requestFocus();

        IntentFilter media = new IntentFilter();
        media.addAction(Intent.ACTION_MEDIA_MOUNTED);
        media.addAction(Intent.ACTION_MEDIA_UNMOUNTED);
        media.addAction(Intent.ACTION_MEDIA_REMOVED);
        media.addAction(Intent.ACTION_MEDIA_BAD_REMOVAL);
        media.addDataScheme("file");
        registerReceiver(receiver, media);
        registerReceiver(receiver, new IntentFilter(ConnectivityManager.CONNECTIVITY_ACTION));
        IntentFilter pk = new IntentFilter();
        pk.addAction(Intent.ACTION_PACKAGE_ADDED);
        pk.addAction(Intent.ACTION_PACKAGE_REMOVED);
        pk.addDataScheme("package");
        registerReceiver(receiver, pk);
    }

    /* ---------------- teclas del mando ---------------- */

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        boolean up = e.getAction() == KeyEvent.ACTION_UP;
        boolean down = e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0;
        boolean inBrowser = browser != null && browser.getVisibility() == View.VISIBLE && browser.hasFocus();

        if (inBrowser && tvMode && (k == KeyEvent.KEYCODE_BACK || k == KeyEvent.KEYCODE_DPAD_CENTER)) {
            int to = k == KeyEvent.KEYCODE_BACK ? KeyEvent.KEYCODE_ESCAPE : KeyEvent.KEYCODE_ENTER;
            if (e.getRepeatCount() == 0) browser.dispatchKeyEvent(new KeyEvent(e.getAction(), to));
            return true;
        }
        if (k == KeyEvent.KEYCODE_BACK) {
            if (up) {
                if (inBrowser) {
                    if (browser.canGoBack()) browser.goBack();
                    else { web.requestFocus(); sendEvent("brfocus", "out"); }
                } else {
                    js("OS.back()");
                }
            }
            return true;
        }
        if (k == KeyEvent.KEYCODE_MENU) {
            if (up) {
                if (inBrowser) { web.requestFocus(); sendEvent("brfocus", "menu"); } // Menú: volver a la barra de direcciones
                else js("OS.menuKey()");
            }
            return true;
        }
        if (k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER || k == KeyEvent.KEYCODE_NUMPAD_ENTER) {
            if (inBrowser) {
                if (down) browserOk();
                return true;
            }
            if (k == KeyEvent.KEYCODE_DPAD_CENTER) {
                // OK corto = seleccionar (al soltar). OK mantenido = menú de opciones.
                if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) okLongSent = false;
                else if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() >= 6 && !okLongSent) {
                    okLongSent = true;
                    js("OS.longOk()");
                } else if (up) {
                    if (!okLongSent) js("OS.ok()");
                    okLongSent = false;
                }
                return true;
            }
            return super.dispatchKeyEvent(e); // ENTER de un teclado: lo gestiona os.js
        }
        if (k == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || k == KeyEvent.KEYCODE_MEDIA_PLAY || k == KeyEvent.KEYCODE_MEDIA_PAUSE) {
            if (up) js("OS.mediaKey('toggle')");
            return true;
        }
        if (k == KeyEvent.KEYCODE_MEDIA_NEXT || k == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD) {
            if (up) js("OS.mediaKey('next')");
            return true;
        }
        if (k == KeyEvent.KEYCODE_MEDIA_PREVIOUS || k == KeyEvent.KEYCODE_MEDIA_REWIND) {
            if (up) js("OS.mediaKey('prev')");
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    private void browserOk() {
        browser.evaluateJavascript("window.__slok?window.__slok():'none'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (v != null && v.contains("input")) {
                    InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (imm != null) imm.showSoftInput(browser, InputMethodManager.SHOW_IMPLICIT);
                }
            }
        });
    }

    /* ---------------- comunicación con os.js ---------------- */

    void js(final String code) {
        if (web == null) return;
        web.post(new Runnable() {
            @Override
            public void run() {
                if (web != null) web.evaluateJavascript("try{" + code + "}catch(e){}", null);
            }
        });
    }

    void sendEvent(String name, String data) {
        js("OS.onEvent(" + JSONObject.quote(name) + "," + JSONObject.quote(data == null ? "" : data) + ")");
    }

    /* ---------------- navegador en ventana ---------------- */

    private String pageNav() {
        if (pageNavJs != null) return pageNavJs;
        try {
            InputStream in = getAssets().open("os/pagenav.js");
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            pageNavJs = bo.toString("UTF-8");
        } catch (Exception e) {
            Diag.log("navegador", "No se pudo cargar la navegación con el mando para webs", null, e);
            pageNavJs = "";
        }
        return pageNavJs;
    }

    /* Preferencias del navegador (las cambia os.js desde Ajustes → Navegador). */
    private volatile boolean brAdblock = true, brMobile = true, brNoImages = false, brCalm = true, brNoJs = false;
    /** Webs pensadas para TV (YouTube para TV): se manejan con sus propias teclas, a pantalla completa. */
    private volatile boolean tvMode = false;
    /** Webs de series y películas: piden navegador de escritorio para mostrar su reproductor. */
    private volatile boolean deskSite = false;
    private volatile int brTextZoom = 100;
    private Set<String> adHosts;
    private final Set<String> sslOk = new HashSet<String>();
    private static final String UA_MOBILE = "Mozilla/5.0 (Linux; Android 4.4.4; TV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/33.0.0.0 Mobile Safari/537.36";
    /** Identificador de navegador de televisor: YouTube responde con su versión para TV. */
    private static final String UA_TV = "Mozilla/5.0 (SMART-TV; Linux; Tizen 2.3) AppleWebKit/538.1 (KHTML, like Gecko) Version/2.3 TV Safari/538.1";
    private static final String CALM_JS = "(function(){if(window.__slcalm)return;window.__slcalm=1;var s=document.createElement('style');"
        + "s.textContent='*,*:before,*:after{-webkit-transition:none!important;transition:none!important;-webkit-animation-duration:0s!important;animation-duration:0s!important}';"
        + "(document.head||document.documentElement).appendChild(s);})()";
    private static final String UA_DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/33.0.0.0 Safari/537.36";

    private Set<String> adHosts() {
        if (adHosts != null) return adHosts;
        Set<String> s = new HashSet<String>();
        try {
            java.io.BufferedReader r = new java.io.BufferedReader(new java.io.InputStreamReader(getAssets().open("os/adblock.txt"), "UTF-8"));
            String line;
            while ((line = r.readLine()) != null) {
                line = line.trim();
                if (line.length() > 0 && !line.startsWith("#")) s.add(line.toLowerCase(java.util.Locale.US));
            }
            r.close();
        } catch (Exception e) { Diag.log("navegador", "No se pudo cargar la lista de bloqueo de anuncios", null, e); }
        adHosts = s;
        return s;
    }

    /** ¿El servidor es (o cuelga de) un dominio de publicidad o rastreo conocido? */
    private boolean isAd(String url) {
        try {
            String host = Uri.parse(url).getHost();
            if (host == null) return false;
            host = host.toLowerCase(java.util.Locale.US);
            Set<String> ads = adHosts();
            while (true) {
                if (ads.contains(host)) return true;
                int dot = host.indexOf('.');
                if (dot < 0 || host.indexOf('.', dot + 1) < 0) return false;
                host = host.substring(dot + 1);
            }
        } catch (Exception e) {
            return false;
        }
    }

    void browserConfig(final String json) {
        try {
            JSONObject o = new JSONObject(json);
            brAdblock = o.optBoolean("adblock", true);
            brMobile = o.optBoolean("mobile", true);
            brNoImages = o.optBoolean("noimg", false);
            brTextZoom = o.optInt("text", 100);
            brCalm = o.optBoolean("calm", true);
            brNoJs = o.optBoolean("nojs", false);
        } catch (JSONException e) { Diag.log("navegador", "Ajustes del navegador inválidos", null, e); }
        runOnUiThread(new Runnable() {
            @Override
            public void run() { if (browser != null) applyBrowserSettings(); }
        });
    }

    static boolean isTvSite(String url) {
        if (url == null) return false;
        Uri u = Uri.parse(url);
        String h = u.getHost() == null ? "" : u.getHost().toLowerCase(java.util.Locale.US);
        return (h.equals("youtube.com") || h.endsWith(".youtube.com")) && u.getPath() != null && u.getPath().startsWith("/tv");
    }

    /** Cualquier enlace de YouTube se abre en YouTube para TV (más ligera y hecha para el mando). */
    static String toTvSite(String url) {
        try {
            Uri u = Uri.parse(url);
            String h = u.getHost() == null ? "" : u.getHost().toLowerCase(java.util.Locale.US);
            boolean yt = h.equals("youtube.com") || h.equals("www.youtube.com") || h.equals("m.youtube.com");
            boolean short_ = h.equals("youtu.be");
            if (!yt && !short_) return url;
            String path = u.getPath() == null ? "" : u.getPath();
            if (yt && path.startsWith("/tv")) return url;
            if (yt && !(path.equals("") || path.equals("/") || path.startsWith("/watch") || path.startsWith("/results"))) return url;
            String id = short_ ? path.replace("/", "") : u.getQueryParameter("v");
            return "https://www.youtube.com/tv" + (id != null && id.length() > 5 ? "#/watch?v=" + id : "");
        } catch (Exception e) {
            return url;
        }
    }

    static boolean isDeskSite(String url) {
        if (url == null) return false;
        String h = Uri.parse(url).getHost();
        if (h == null) return false;
        h = h.toLowerCase(java.util.Locale.US);
        for (String d : new String[] { "netflix.com", "disneyplus.com", "crunchyroll.com", "primevideo.com", "max.com", "paramountplus.com" })
            if (h.equals(d) || h.endsWith("." + d)) return true;
        return false;
    }

    /** Elige el modo según la web: YouTube para TV, escritorio para plataformas de series, o el normal. */
    private boolean modeFor(String url) {
        boolean tv = isTvSite(url), desk = isDeskSite(url);
        if (tv == tvMode && desk == deskSite) return false;
        tvMode = tv;
        deskSite = desk;
        if (browser != null) applyBrowserSettings();
        return true;
    }

    private void applyBrowserSettings() {
        WebSettings s = browser.getSettings();
        s.setUserAgentString(tvMode ? UA_TV : (deskSite || !brMobile) ? UA_DESKTOP : UA_MOBILE);
        s.setLoadsImagesAutomatically(!brNoImages);
        s.setTextZoom(brTextZoom);
        s.setJavaScriptEnabled(tvMode || !brNoJs);
    }

    @SuppressWarnings("deprecation")
    private void ensureBrowser() {
        if (browser != null) return;
        browser = new WebView(this);
        WebSettings s = browser.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setRenderPriority(WebSettings.RenderPriority.HIGH);
        s.setSaveFormData(false);
        applyBrowserSettings();
        browser.setBackgroundColor(Color.WHITE);
        browser.setVisibility(View.GONE);
        browser.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onReceivedTitle(WebView v, String title) { reportBrowser(false); }
        });
        browser.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    String to = toTvSite(url);
                    if (modeFor(to) || !to.equals(url)) {
                        v.loadUrl(to);
                        return true;
                    }
                    return false;
                }
                return true; // enlaces raros (intent:, market:, file:) no se abren aquí
            }

            /* Bloqueo de anuncios y rastreadores: menos descargas, páginas mucho más ágiles. */
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, String url) {
                if (brAdblock && isAd(url)) return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                return null;
            }

            /* Certificados que Android 4.4 no conoce: se verifican de nuevo con las raíces modernas. */
            @Override
            public void onReceivedSslError(final WebView v, final SslErrorHandler handler, final SslError error) {
                if (error.getPrimaryError() != SslError.SSL_UNTRUSTED) { handler.cancel(); reportSsl(error.getUrl()); return; }
                Bundle b = SslCertificate.saveState(error.getCertificate());
                final byte[] leaf = b == null ? null : b.getByteArray("x509-certificate");
                final Uri u = Uri.parse(error.getUrl());
                final String host = u.getHost();
                final int port = u.getPort() > 0 ? u.getPort() : 443;
                final String key = host + ":" + sha256(leaf);
                synchronized (sslOk) { if (sslOk.contains(key)) { handler.proceed(); return; } }
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        final boolean ok = host != null && Net.sameTrustedCert(host, port, leaf);
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                if (ok) { synchronized (sslOk) { sslOk.add(key); } handler.proceed(); }
                                else { handler.cancel(); reportSsl(error.getUrl()); }
                            }
                        });
                    }
                }).start();
            }

            @Override
            public void onPageStarted(WebView v, String url, Bitmap icon) { reportBrowser(true); }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (!tvMode) {
                    String nav = pageNav();
                    if (nav.length() > 0) v.evaluateJavascript(nav, null);
                    if (brCalm && !deskSite) v.evaluateJavascript(CALM_JS, null);
                }
                reportBrowser(false);
            }
        });
        root.addView(browser, new FrameLayout.LayoutParams(10, 10));
    }

    /** Huella SHA-256 del certificado (clave de la caché de verificaciones). */
    static String sha256(byte[] b) {
        if (b == null) return "none";
        try {
            byte[] d = java.security.MessageDigest.getInstance("SHA-256").digest(b);
            StringBuilder sb = new StringBuilder();
            for (byte x : d) sb.append(String.format(java.util.Locale.US, "%02x", x & 0xff));
            return sb.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            Diag.log("navegador", "SHA-256 no disponible", null, e);
            return "len" + b.length + ":" + java.util.Arrays.hashCode(b);
        }
    }

    private void reportSsl(String url) {
        JSONObject o = new JSONObject();
        try { o.put("url", url); } catch (JSONException e) { Diag.log("navegador", "reportSsl", null, e); }
        Diag.add("navegador", "Conexión segura rechazada: " + (Uri.parse(url).getHost() == null ? "?" : Uri.parse(url).getHost()), "El certificado del sitio no es de confianza.");
        sendEvent("brssl", o.toString());
    }

    private void reportBrowser(boolean loading) {
        if (browser == null) return;
        JSONObject o = new JSONObject();
        try {
            o.put("url", browser.getUrl());
            o.put("title", browser.getTitle());
            o.put("loading", loading);
            o.put("tv", tvMode);
        } catch (JSONException e) { Diag.log("navegador", "reportBrowser", null, e); }
        sendEvent("br", o.toString());
    }

    private int lastX = -1, lastY = -1, lastW = -1, lastH = -1;

    void browserShow(final int x, final int y, final int w, final int h) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (browser == null || browser.getUrl() == null) return;
                if (browser.getVisibility() == View.VISIBLE && x == lastX && y == lastY && w == lastW && h == lastH) return;
                lastX = x; lastY = y; lastW = w; lastH = h;
                float d = getResources().getDisplayMetrics().density;
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(Math.max(1, Math.round(w * d)), Math.max(1, Math.round(h * d)));
                lp.leftMargin = Math.round(x * d);
                lp.topMargin = Math.round(y * d);
                browser.setLayoutParams(lp);
                if (browser.getVisibility() != View.VISIBLE) {
                    browser.setVisibility(View.VISIBLE);
                    browser.onResume();
                }
            }
        });
    }

    void browserHide() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (browser == null || browser.getVisibility() != View.VISIBLE) return;
                boolean had = browser.hasFocus();
                browser.setVisibility(View.GONE);
                browser.onPause();
                if (had) web.requestFocus();
            }
        });
    }

    void browserGo(final String url) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                ensureBrowser();
                String to = toTvSite(url);
                modeFor(to);
                browser.loadUrl(to);
            }
        });
    }

    void browserCmd(final String cmd) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (browser == null) return;
                if ("back".equals(cmd) && browser.canGoBack()) browser.goBack();
                else if ("fwd".equals(cmd) && browser.canGoForward()) browser.goForward();
                else if ("reload".equals(cmd)) browser.reload();
                else if ("zoomin".equals(cmd)) browser.zoomIn();
                else if ("zoomout".equals(cmd)) browser.zoomOut();
            }
        });
    }

    void browserFocus() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (browser != null && browser.getVisibility() == View.VISIBLE) browser.requestFocus();
            }
        });
    }

    void browserClose() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (browser == null) return;
                root.removeView(browser);
                browser.stopLoading();
                browser.destroy();
                browser = null;
                web.requestFocus();
            }
        });
    }

    void showKeyboard() {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                web.requestFocus();
                InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null) imm.showSoftInput(web, InputMethodManager.SHOW_IMPLICIT);
            }
        });
    }

    /* ---------------- ciclo de vida ---------------- */

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Botón Inicio del mando estando ya en SmartLife: mostrar el escritorio.
        if (Intent.ACTION_MAIN.equals(intent.getAction())) js("OS.home()");
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) { web.resumeTimers(); web.onResume(); }
        js("OS.onResume()");
    }

    @Override
    protected void onPause() {
        if (web != null) { web.onPause(); web.pauseTimers(); }
        if (browser != null) browser.onPause();
        super.onPause();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_RUNNING_LOW && level < TRIM_MEMORY_UI_HIDDEN) js("OS.lowMemory()");
        if (level >= TRIM_MEMORY_BACKGROUND && browser != null && browser.getVisibility() != View.VISIBLE) {
            // En segundo plano y con poca memoria: soltamos la página web oculta.
            browser.freeMemory();
        }
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(receiver);
        } catch (IllegalArgumentException e) {
            // El receptor no estaba registrado (onCreate no terminó): no hay nada que liberar.
        }
        if (browser != null) { browser.destroy(); browser = null; }
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
