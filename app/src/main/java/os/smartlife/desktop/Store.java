package os.smartlife.desktop;

import android.os.Build;
import android.util.JsonReader;
import android.util.JsonToken;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Catálogo de la Tienda.
 *
 * Fuentes por defecto: F-Droid, su archivo de versiones antiguas (muchas funcionan en
 * Android 4.4) e IzzyOnDroid. Todas son apps gratuitas.
 * Se descarga index-v1.jar, se lee el JSON en streaming (sin cargarlo entero en memoria)
 * y se guardan solo las apps que tienen una versión compatible con ESTA TV:
 * Android 4.4 (API 19) y la arquitectura de su procesador.
 *
 * También acepta un catálogo propio: una dirección que termine en .json con
 * {"apps":[{"pkg","name","summary","version","versionCode","size","apk","icon","category"}]}.
 *
 * El resultado (pocos cientos de KB) se guarda en store.json dentro de la app.
 */
final class Store {

    private static volatile boolean busy;

    /** Solo lo que tiene sentido en una TV: vídeo y música, internet, juegos y lectura. */
    private static final java.util.Set<String> ALLOWED = new java.util.HashSet<String>(java.util.Arrays.asList(
            "Multimedia", "Internet", "Games", "Reading"));
    /** Apps que siempre se incluyen si existe una versión compatible (reproductores y clientes de vídeo). */
    static final java.util.Set<String> FEATURED = new java.util.HashSet<String>(java.util.Arrays.asList(
            "org.schabi.newpipe", "org.videolan.vlc", "org.jellyfin.androidtv", "org.jellyfin.mobile",
            "is.xyz.mpv", "com.github.libretube", "org.polymorphicshade.newpipe", "de.danoeh.antennapod",
            "org.xbmc.kodi", "com.newpipe.legacy", "free.rm.skytube.oss", "free.rm.skytube.extra",
            // navegadores: Firefox (versiones de F-Droid) y otros ligeros
            "org.mozilla.fennec_fdroid", "us.spotco.fennec_dos", "org.mozilla.focus", "org.mozilla.klar",
            "acr.browser.lightning", "acr.browser.barebones", "de.baumann.browser", "com.duckduckgo.mobile.android", "org.bromite.bromite"));

    private Store() { }

    static File cache(MainActivity a) { return new File(a.getFilesDir(), "store.json"); }

    static String read(MainActivity a) {
        File f = cache(a);
        if (!f.exists()) return "";
        try {
            byte[] b = new byte[(int) f.length()];
            FileInputStream in = new FileInputStream(f);
            int off = 0, n;
            while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n;
            in.close();
            return new String(b, 0, off, "UTF-8");
        } catch (Exception e) {
            // Sin catálogo guardado todavía (primer arranque) es lo normal; otro error se registra.
            if (!(e instanceof java.io.FileNotFoundException)) Diag.log("tienda", "No se pudo leer el catálogo guardado", null, e);
            return "";
        }
    }

    /**
     * Descarga uno o varios catálogos (separados por comas o saltos de línea) y los combina:
     * de cada app se queda la versión más nueva que funciona en esta TV.
     */
    static void refresh(final MainActivity act, final String repoList) {
        if (busy) return;
        busy = true;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    List<String> repos = new ArrayList<String>();
                    for (String r : repoList.split("[,\\n]")) {
                        r = r.trim();
                        while (r.endsWith("/")) r = r.substring(0, r.length() - 1);
                        if (r.length() > 0) repos.add(r);
                    }
                    if (repos.isEmpty()) throw new IOException("No hay ningún catálogo configurado.");
                    Map<String, JSONObject> merged = new HashMap<String, JSONObject>();
                    Exception firstError = null;
                    int ok = 0;
                    for (int i = 0; i < repos.size(); i++) {
                        String repo = repos.get(i);
                        try {
                            JSONArray apps = repo.toLowerCase(Locale.US).endsWith(".json") ? simple(repo)
                                    : fdroid(act, repo, i * 100 / repos.size(), 100 / repos.size());
                            for (int k = 0; k < apps.length(); k++) {
                                JSONObject a = apps.getJSONObject(k);
                                JSONObject cur = merged.get(a.getString("p"));
                                if (cur == null || a.optInt("vc") > cur.optInt("vc")) {
                                    if (cur != null && a.optString("i").length() == 0) a.put("i", cur.optString("i"));
                                    merged.put(a.getString("p"), a);
                                }
                            }
                            ok++;
                        } catch (Exception e) {
                            Diag.log("tienda", "Fuente no disponible: " + Net.explain(e), null, null);
                            if (firstError == null) firstError = e;
                        }
                    }
                    if (ok == 0) throw firstError;
                    JSONArray all = new JSONArray();
                    for (JSONObject a : merged.values()) all.put(a);
                    JSONObject out = new JSONObject();
                    out.put("repo", repoList);
                    out.put("time", System.currentTimeMillis());
                    out.put("apps", all);
                    out.put("sources", ok);
                    FileOutputStream fo = new FileOutputStream(cache(act));
                    fo.write(out.toString().getBytes("UTF-8"));
                    fo.close();
                    act.sendEvent("store", "{\"state\":\"ready\",\"count\":" + all.length() + "}");
                } catch (Exception e) {
                    Diag.log("tienda", "No se pudo actualizar el catálogo: " + Net.explain(e), "Comprueba la conexión y vuelve a intentarlo.", e);
                    JSONObject o = new JSONObject();
                    try {
                        o.put("state", "error");
                        o.put("msg", Net.explain(e));
                    } catch (Exception je) { Diag.log("tienda", "refresh", null, je); }
                    act.sendEvent("store", o.toString());
                } finally {
                    busy = false;
                }
            }
        }).start();
    }

    /* ---------------- catálogo propio (.json sencillo) ---------------- */

    private static JSONArray simple(String url) throws Exception {
        JSONObject src = new JSONObject(Net.getText(url));
        JSONArray in = src.getJSONArray("apps"), out = new JSONArray();
        for (int i = 0; i < in.length(); i++) {
            JSONObject a = in.getJSONObject(i);
            if (a.optInt("minSdk", 1) > Build.VERSION.SDK_INT) continue;
            JSONObject o = new JSONObject();
            o.put("p", a.getString("pkg"));
            o.put("n", a.optString("name", a.getString("pkg")));
            o.put("s", a.optString("summary", ""));
            o.put("v", a.optString("version", ""));
            o.put("vc", a.optInt("versionCode", 0));
            o.put("z", a.optLong("size", 0));
            o.put("a", a.getString("apk"));
            o.put("i", a.optString("icon", ""));
            o.put("c", new JSONArray().put(a.optString("category", "Otras")));
            out.put(o);
        }
        return out;
    }

    /* ---------------- F-Droid (index-v1) ---------------- */

    private static final class Meta {
        String name, summary, icon;
        List<String> cats = new ArrayList<String>();
    }

    private static final class Pkg {
        String apk, ver;
        int code;
        long size;
    }

    private static JSONArray fdroid(final MainActivity act, String repo, int base, int span) throws Exception {
        HttpURLConnection c = Net.open(repo + "/index-v1.jar");
        final long total = c.getContentLength();
        Map<String, Meta> meta = new HashMap<String, Meta>();
        Map<String, Pkg> best = new HashMap<String, Pkg>();
        InputStream raw = new Progress(c.getInputStream(), total, act, base, span);
        try {
            ZipInputStream zin = new ZipInputStream(raw);
            ZipEntry e;
            while ((e = zin.getNextEntry()) != null) {
                if (!"index-v1.json".equals(e.getName())) continue;
                JsonReader r = new JsonReader(new InputStreamReader(zin, "UTF-8"));
                r.beginObject();
                while (r.hasNext()) {
                    String k = r.nextName();
                    if ("apps".equals(k)) readApps(r, meta);
                    else if ("packages".equals(k)) readPackages(r, best);
                    else r.skipValue();
                }
                break;
            }
        } finally {
            raw.close();
            c.disconnect();
        }
        JSONArray out = new JSONArray();
        for (Map.Entry<String, Pkg> en : best.entrySet()) {
            Meta m = meta.get(en.getKey());
            if (m == null || m.name == null) continue;
            boolean useful = FEATURED.contains(en.getKey());
            for (String cat : m.cats) if (ALLOWED.contains(cat)) useful = true;
            if (!useful) continue;
            Pkg p = en.getValue();
            JSONObject o = new JSONObject();
            o.put("p", en.getKey());
            o.put("n", m.name);
            o.put("s", m.summary == null ? "" : m.summary);
            o.put("v", p.ver == null ? "" : p.ver);
            o.put("vc", p.code);
            o.put("z", p.size);
            o.put("a", repo + "/" + p.apk);
            o.put("i", m.icon == null ? "" : repo + "/icons-120/" + m.icon);
            if (FEATURED.contains(en.getKey())) o.put("f", 1);
            JSONArray cats = new JSONArray();
            for (String s : m.cats) cats.put(s);
            o.put("c", cats);
            out.put(o);
        }
        return out;
    }

    private static void readApps(JsonReader r, Map<String, Meta> meta) throws IOException {
        r.beginArray();
        while (r.hasNext()) {
            Meta m = new Meta();
            String pkg = null, locName = null, locSum = null, esName = null, esSum = null;
            r.beginObject();
            while (r.hasNext()) {
                String k = r.nextName();
                if (r.peek() == JsonToken.NULL) { r.skipValue(); continue; }
                if ("packageName".equals(k)) pkg = r.nextString();
                else if ("name".equals(k)) m.name = r.nextString();
                else if ("summary".equals(k)) m.summary = r.nextString();
                else if ("icon".equals(k)) m.icon = r.nextString();
                else if ("categories".equals(k)) {
                    r.beginArray();
                    while (r.hasNext()) m.cats.add(r.nextString());
                    r.endArray();
                } else if ("localized".equals(k)) {
                    r.beginObject();
                    while (r.hasNext()) {
                        String lang = r.nextName();
                        boolean es = lang.startsWith("es"), en = lang.equals("en-US") || lang.equals("en");
                        if (!es && !en) { r.skipValue(); continue; }
                        r.beginObject();
                        while (r.hasNext()) {
                            String f = r.nextName();
                            if (r.peek() != JsonToken.STRING) { r.skipValue(); continue; }
                            String v = r.nextString();
                            if ("name".equals(f)) { if (es) esName = v; else locName = v; }
                            else if ("summary".equals(f)) { if (es) esSum = v; else locSum = v; }
                        }
                        r.endObject();
                    }
                    r.endObject();
                } else r.skipValue();
            }
            r.endObject();
            if (esName != null) m.name = esName; else if (m.name == null) m.name = locName;
            if (esSum != null) m.summary = esSum; else if (m.summary == null) m.summary = locSum;
            if (pkg != null) meta.put(pkg, m);
        }
        r.endArray();
    }

    private static void readPackages(JsonReader r, Map<String, Pkg> best) throws IOException {
        String abi1 = Build.CPU_ABI, abi2 = Build.CPU_ABI2;
        r.beginObject();
        while (r.hasNext()) {
            String pkg = r.nextName();
            r.beginArray();
            while (r.hasNext()) {
                Pkg p = new Pkg();
                int min = 1, max = 0;
                boolean abiOk = true;
                r.beginObject();
                while (r.hasNext()) {
                    String k = r.nextName();
                    if (r.peek() == JsonToken.NULL) { r.skipValue(); continue; }
                    if ("apkName".equals(k)) p.apk = r.nextString();
                    else if ("versionName".equals(k)) p.ver = r.nextString();
                    else if ("versionCode".equals(k)) p.code = r.nextInt();
                    else if ("size".equals(k)) p.size = r.nextLong();
                    else if ("minSdkVersion".equals(k)) min = Integer.parseInt(r.nextString().trim());
                    else if ("maxSdkVersion".equals(k)) max = Integer.parseInt(r.nextString().trim());
                    else if ("nativecode".equals(k)) {
                        abiOk = false;
                        r.beginArray();
                        while (r.hasNext()) {
                            String a = r.nextString();
                            if (a.equals(abi1) || a.equals(abi2) || ("armeabi".equals(a) && abi1 != null && abi1.startsWith("armeabi"))) abiOk = true;
                        }
                        r.endArray();
                    } else r.skipValue();
                }
                r.endObject();
                boolean fits = min <= Build.VERSION.SDK_INT && (max == 0 || max >= Build.VERSION.SDK_INT) && abiOk && p.apk != null;
                Pkg cur = best.get(pkg);
                if (fits && (cur == null || p.code > cur.code)) best.put(pkg, p);
            }
            r.endArray();
        }
        r.endObject();
    }

    /** Informa del progreso de la descarga del catálogo cada 5 %. */
    private static final class Progress extends FilterInputStream {
        private final long total;
        private final MainActivity act;
        private final int base, span;
        private long read;
        private int last = -1;

        Progress(InputStream in, long total, MainActivity act, int base, int span) {
            super(in);
            this.total = total;
            this.act = act;
            this.base = base;
            this.span = span;
        }

        private void count(int n) {
            if (n <= 0 || total <= 0) return;
            read += n;
            int pct = (int) Math.min(99, base + read * span / total);
            if (pct / 5 != last) {
                last = pct / 5;
                act.sendEvent("store", "{\"state\":\"loading\",\"pct\":" + (last * 5) + "}");
            }
        }

        @Override
        public int read() throws IOException { int b = super.read(); if (b >= 0) count(1); return b; }

        @Override
        public int read(byte[] b, int off, int len) throws IOException { int n = super.read(b, off, len); count(n); return n; }
    }
}
