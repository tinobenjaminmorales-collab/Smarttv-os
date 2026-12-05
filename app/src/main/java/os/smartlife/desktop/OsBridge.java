package os.smartlife.desktop;

import android.app.ActivityManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.media.AudioManager;
import android.media.ThumbnailUtils;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.security.MessageDigest;
import java.net.HttpURLConnection;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Puente entre la interfaz (os.js) y Android. Devuelve texto JSON sencillo.
 * Las tareas lentas (catálogo, descargas, búsqueda de archivos, miniaturas)
 * corren en segundo plano y avisan con eventos (MainActivity.sendEvent).
 * Solo el WebView de la interfaz recibe este puente: las webs del navegador no.
 */
public class OsBridge {

    private final MainActivity act;
    private final PackageManager pm;
    /** Un único hilo para miniaturas: no satura una TV con poca CPU. */
    private final ExecutorService thumbs = Executors.newSingleThreadExecutor();
    private final Map<String, Boolean> cancelled = new ConcurrentHashMap<String, Boolean>();

    OsBridge(MainActivity a) {
        act = a;
        pm = a.getPackageManager();
        Net.init(a);
        new Thread(new Runnable() {
            @Override
            public void run() { trimCaches(20L * 1024 * 1024); }
        }).start();
    }

    /* ======================== validación (Guard) ======================== */

    /** Carpetas a las que la interfaz puede acceder: almacenamientos detectados (interno, USB, SD). */
    private List<String> allowedRoots() {
        List<String> r = new ArrayList<String>();
        for (File f : scanRoots()) r.add(f.getAbsolutePath());
        File ext = Environment.getExternalStorageDirectory();
        if (ext != null) r.add(ext.getAbsolutePath());
        return r;
    }

    private boolean pathOk(String path, String where) {
        if (Guard.pathAllowed(path, allowedRoots())) return true;
        Diag.log("seguridad", where + ": ruta fuera de los almacenamientos permitidos (" + Diag.shorten(path) + ")", null, null);
        return false;
    }

    private boolean urlOk(String url, String where) {
        if (Guard.publicHttpUrl(url)) return true;
        Diag.log("seguridad", where + ": dirección rechazada (solo http/https públicos)", null, null);
        return false;
    }

    /* ======================== diagnóstico (Error Center) ======================== */

    @JavascriptInterface
    public String diagList() { return Diag.list(); }

    @JavascriptInterface
    public void diagClear() { Diag.clear(); }

    /** Errores de la interfaz (os.js). Se limita el tamaño para que no se pueda llenar el registro. */
    @JavascriptInterface
    public void diagLog(String cat, String msg) {
        String c = cat == null ? "interfaz" : cat.replaceAll("[^a-zA-Z0-9áéíóúñ ]", "");
        if (c.length() == 0 || c.length() > 20) c = "interfaz";
        Diag.add(c, msg == null ? "" : msg, null);
    }

    /* ======================== cachés ======================== */

    /** Recorta las cachés de iconos y miniaturas a un tamaño máximo, borrando lo más antiguo. */
    void trimCaches(long max) {
        List<File> all = new ArrayList<File>();
        for (String d : new String[] { "icons", "thumbs" }) {
            File[] l = new File(act.getCacheDir(), d).listFiles();
            if (l != null) Collections.addAll(all, l);
        }
        long total = 0;
        for (File f : all) total += f.length();
        if (total <= max) return;
        Collections.sort(all, new Comparator<File>() {
            @Override
            public int compare(File a, File b) { return Long.valueOf(a.lastModified()).compareTo(b.lastModified()); }
        });
        for (File f : all) {
            if (total <= max * 3 / 4) break;
            long len = f.length();
            if (f.delete()) total -= len;
        }
    }

    /** «Liberar memoria» (Ajustes → Rendimiento): suelta cachés y la página web oculta. Devuelve la RAM libre. */
    @JavascriptInterface
    public String freeMemory() {
        freeForApp();
        trimCaches(8L * 1024 * 1024);
        return getSysInfo();
    }

    /* ======================== aplicaciones ======================== */

    @JavascriptInterface
    public String getApps() {
        JSONArray out = new JSONArray();
        Set<String> seen = new HashSet<String>();
        java.util.Map<String, Long> installed = new java.util.HashMap<String, Long>();
        try { for (PackageInfo pi : pm.getInstalledPackages(0)) installed.put(pi.packageName, pi.firstInstallTime); } catch (Exception e) { Diag.log("apps", "No se pudo leer la fecha de instalación", null, e); }
        // Apps que declaran un lanzador de TV (Leanback): pensadas para el mando.
        Set<String> tv = new HashSet<String>();
        Intent lb = new Intent(Intent.ACTION_MAIN);
        lb.addCategory("android.intent.category.LEANBACK_LAUNCHER");
        for (ResolveInfo r : pm.queryIntentActivities(lb, 0)) if (r.activityInfo != null) tv.add(r.activityInfo.packageName);
        String[] cats = { Intent.CATEGORY_LAUNCHER, "android.intent.category.LEANBACK_LAUNCHER" };
        for (String c : cats) {
            Intent i = new Intent(Intent.ACTION_MAIN);
            i.addCategory(c);
            List<ResolveInfo> list = pm.queryIntentActivities(i, 0);
            for (ResolveInfo r : list) {
                ActivityInfo ai = r.activityInfo;
                if (ai == null || ai.packageName.equals(act.getPackageName())) continue;
                if (!seen.add(ai.packageName)) continue;
                try {
                    JSONObject o = new JSONObject();
                    o.put("pkg", ai.packageName);
                    o.put("cls", ai.name);
                    o.put("label", String.valueOf(r.loadLabel(pm)));
                    Long it = installed.get(ai.packageName);
                    if (it != null) o.put("inst", it);
                    o.put("tv", tv.contains(ai.packageName));
                    out.put(o);
                } catch (JSONException e) { Diag.log("apps", "getApps", null, e); }
            }
        }
        return out.toString();
    }

    /**
     * Icono de la app y un color de fondo sacado del propio icono (para las tarjetas).
     * Se dibuja una sola vez y se guarda en la caché como PNG: los siguientes arranques
     * solo leen el archivo, sin pasar imágenes como texto entre Android y la interfaz.
     */
    @JavascriptInterface
    public String getAppIcon(String pkg, String cls) {
        try {
            File dir = new File(act.getCacheDir(), "icons");
            if (!dir.exists()) dir.mkdirs();
            String base = (pkg + "_" + cls).replaceAll("[^A-Za-z0-9._-]", "_");
            File png = new File(dir, base + ".png"), col = new File(dir, base + ".txt");
            if (png.exists() && col.exists() && png.lastModified() >= lastUpdate(pkg)) {
                JSONObject o = new JSONObject();
                o.put("i", Uri.fromFile(png).toString());
                o.put("c", readSmall(col));
                return o.toString();
            }
            Drawable d = pm.getActivityIcon(new ComponentName(pkg, cls));
            int size = 72;
            Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            d.setBounds(0, 0, size, size);
            d.draw(c);
            String color = tileColor(b);
            FileOutputStream fo = new FileOutputStream(png);
            b.compress(Bitmap.CompressFormat.PNG, 100, fo);
            fo.close();
            b.recycle();
            FileOutputStream fc = new FileOutputStream(col);
            fc.write(color.getBytes("UTF-8"));
            fc.close();
            JSONObject o = new JSONObject();
            o.put("i", Uri.fromFile(png).toString());
            o.put("c", color);
            return o.toString();
        } catch (Exception e) {
            Diag.log("apps", "No se pudo dibujar el icono de " + pkg, null, e);
            return "";
        }
    }

    private long lastUpdate(String pkg) {
        try { return pm.getPackageInfo(pkg, 0).lastUpdateTime; } catch (Exception e) { return 0; }
    }

    private static String readSmall(File f) {
        try {
            byte[] b = new byte[(int) Math.min(64, f.length())];
            FileInputStream in = new FileInputStream(f);
            int n = in.read(b);
            in.close();
            return n > 0 ? new String(b, 0, n, "UTF-8") : "#2a2f40";
        } catch (Exception e) {
            return "#2a2f40";
        }
    }

    private static String tileColor(Bitmap b) {
        long r = 0, g = 0, bl = 0, n = 0;
        for (int y = 0; y < b.getHeight(); y += 3) {
            for (int x = 0; x < b.getWidth(); x += 3) {
                int p = b.getPixel(x, y);
                if (Color.alpha(p) < 160) continue;
                r += Color.red(p); g += Color.green(p); bl += Color.blue(p); n++;
            }
        }
        if (n == 0) return "#2a2f40";
        float[] hsv = new float[3];
        Color.RGBToHSV((int) (r / n), (int) (g / n), (int) (bl / n), hsv);
        hsv[1] = Math.min(hsv[1], 0.75f);
        hsv[2] = Math.max(0.24f, Math.min(hsv[2] * 0.62f, 0.5f)); // oscuro: el icono y el texto blanco se leen bien
        return String.format(Locale.US, "#%06x", Color.HSVToColor(hsv) & 0xffffff);
    }

    @JavascriptInterface
    public String launchApp(String pkg, String cls) {
        try {
            Intent i;
            if (cls != null && cls.length() > 0) {
                i = new Intent(Intent.ACTION_MAIN);
                i.setComponent(new ComponentName(pkg, cls));
            } else {
                i = pm.getLaunchIntentForPackage(pkg);
                if (i == null) return "error";
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            act.startActivity(i);
            return "ok";
        } catch (Exception e) {
            Diag.log("apps", "No se pudo abrir " + pkg, "Puede que la app se haya desinstalado o esté desactivada.", e);
            return "error";
        }
    }

    @JavascriptInterface
    public void uninstallApp(String pkg) {
        try {
            act.startActivity(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + pkg)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) { Diag.log("apps", "No se pudo abrir el desinstalador", null, e); }
    }

    @JavascriptInterface
    public void appDetails(String pkg) {
        try {
            act.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) { Diag.log("apps", "No se pudo abrir la información de la app", null, e); }
    }

    /** Versiones instaladas, para saber en la Tienda qué está instalado o tiene actualización. */
    @JavascriptInterface
    public String installedVersions() {
        JSONObject o = new JSONObject();
        try {
            for (PackageInfo p : pm.getInstalledPackages(0)) o.put(p.packageName, p.versionCode);
        } catch (Exception e) { Diag.log("apps", "installedVersions", null, e); }
        return o.toString();
    }

    /* ======================== tienda y descargas ======================== */

    @JavascriptInterface
    public String storeData() { return Store.read(act); }

    @JavascriptInterface
    public void storeRefresh(String repo) { Store.refresh(act, repo); }

    @JavascriptInterface
    public void download(final String id, final String url, final String name) {
        cancelled.remove(id);
        if (!urlOk(url, "download")) {
            act.sendEvent("dl", "{\"id\":" + JSONObject.quote(id) + ",\"state\":\"error\",\"msg\":\"Dirección de descarga no permitida.\"}");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "SmartLife");
                File out = new File(dir, Guard.safeName(name));
                HttpURLConnection c = null;
                try {
                    if (!dir.exists() && !dir.mkdirs()) throw new Exception("No se pudo crear la carpeta de descargas.");
                    c = Net.open(url);
                    long total = c.getContentLength();
                    InputStream in = c.getInputStream();
                    FileOutputStream fo = new FileOutputStream(out);
                    byte[] buf = new byte[16384];
                    long read = 0, lastSent = 0;
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelled.containsKey(id)) throw new Exception("Descarga cancelada.");
                        fo.write(buf, 0, n);
                        read += n;
                        long now = SystemClock.uptimeMillis();
                        if (now - lastSent > 400) {
                            lastSent = now;
                            int pct = total > 0 ? (int) (read * 100 / total) : 0;
                            act.sendEvent("dl", "{\"id\":" + JSONObject.quote(id) + ",\"state\":\"progress\",\"pct\":" + pct + "}");
                        }
                    }
                    fo.close();
                    in.close();
                    JSONObject o = new JSONObject();
                    o.put("id", id);
                    o.put("state", "done");
                    o.put("pct", 100);
                    o.put("path", out.getAbsolutePath());
                    act.sendEvent("dl", o.toString());
                    if (out.getName().toLowerCase(Locale.US).endsWith(".apk")) installApk(out.getAbsolutePath());
                } catch (Exception e) {
                    if (out.exists() && !out.delete()) Diag.log("descargas", "No se pudo borrar una descarga incompleta", null, null);
                    if (!cancelled.containsKey(id)) Diag.log("descargas", "Descarga fallida: " + Net.explain(e), "Comprueba la conexión y el espacio libre.", e);
                    JSONObject o = new JSONObject();
                    try {
                        o.put("id", id);
                        o.put("state", "error");
                        o.put("msg", cancelled.containsKey(id) ? "Descarga cancelada." : Net.explain(e));
                    } catch (JSONException je) { Diag.log("descargas", "download", null, je); }
                    act.sendEvent("dl", o.toString());
                } finally {
                    if (c != null) c.disconnect();
                    cancelled.remove(id);
                }
            }
        }).start();
    }

    @JavascriptInterface
    public void cancelDownload(String id) { cancelled.put(id, Boolean.TRUE); }

    @JavascriptInterface
    public void installApk(String path) {
        // Siempre abre el instalador de Android: la persona confirma la instalación.
        if (path == null || !path.toLowerCase(Locale.US).endsWith(".apk") || !pathOk(path, "installApk")) return;
        try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(Uri.fromFile(new File(path)), "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
        } catch (Exception e) {
            Diag.log("instalación", "No se pudo abrir el instalador de Android", "Activa «Orígenes desconocidos» en Ajustes → Seguridad.", e);
        }
    }

    /** Busca instaladores .apk en Descargas, la memoria y los USB (en segundo plano). */
    @JavascriptInterface
    public void findApks() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                List<File> found = new ArrayList<File>();
                int[] budget = { 3000 };
                for (File root : scanRoots()) walk(root, 0, 3, budget, found, APK);
                JSONArray arr = new JSONArray();
                for (File f : found) {
                    try {
                        JSONObject o = new JSONObject();
                        o.put("path", f.getAbsolutePath());
                        o.put("size", f.length());
                        PackageInfo info = pm.getPackageArchiveInfo(f.getAbsolutePath(), 0);
                        if (info != null) {
                            info.applicationInfo.sourceDir = f.getAbsolutePath();
                            info.applicationInfo.publicSourceDir = f.getAbsolutePath();
                            o.put("label", String.valueOf(info.applicationInfo.loadLabel(pm)));
                            o.put("pkg", info.packageName);
                            o.put("ver", info.versionName);
                        }
                        arr.put(o);
                    } catch (Exception e) { Diag.log("archivos", "No se pudo leer un instalador", null, e); }
                }
                act.sendEvent("apks", arr.toString());
            }
        }).start();
    }

    /* ======================== multimedia ======================== */

    private static final Set<String> APK = set("apk");
    private static final Set<String> VIDEO = set("mp4", "mkv", "avi", "mov", "webm", "3gp", "m4v", "ts", "flv", "wmv", "mpg", "mpeg");
    private static final Set<String> IMAGE = set("jpg", "jpeg", "png", "gif", "bmp", "webp");
    private static final Set<String> AUDIO = set("mp3", "wav", "ogg", "m4a", "aac", "flac", "wma", "opus");
    private static final Set<String> MEDIA = new HashSet<String>();
    static { MEDIA.addAll(VIDEO); MEDIA.addAll(IMAGE); MEDIA.addAll(AUDIO); }

    private static Set<String> set(String... s) { Set<String> r = new HashSet<String>(); Collections.addAll(r, s); return r; }

    private static String extOf(String n) {
        int i = n.lastIndexOf('.');
        return i < 0 ? "" : n.substring(i + 1).toLowerCase(Locale.US);
    }

    private List<File> scanRoots() {
        List<File> roots = new ArrayList<File>();
        try {
            JSONArray s = new JSONArray(getStorages());
            for (int i = 0; i < s.length(); i++) roots.add(new File(s.getJSONObject(i).getString("path")));
        } catch (Exception e) { Diag.log("archivos", "No se pudieron leer los almacenamientos", null, e); }
        return roots;
    }

    /** Recorre carpetas con un límite de profundidad y de archivos para no bloquear la TV. */
    private void walk(File dir, int depth, int maxDepth, int[] budget, List<File> out, Set<String> exts) {
        File[] l = dir.listFiles();
        if (l == null) return;
        for (File f : l) {
            if (--budget[0] < 0) return;
            String n = f.getName();
            if (n.startsWith(".") || n.equals("Android") || n.equals("LOST.DIR")) continue;
            if (f.isDirectory()) { if (depth < maxDepth) walk(f, depth + 1, maxDepth, budget, out, exts); }
            else if (exts.contains(extOf(n)) && f.length() > 20 * 1024) out.add(f);
        }
    }

    /** Las 150 fotos, vídeos y canciones más recientes de la memoria y los USB. */
    @JavascriptInterface
    public void findMedia() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                List<File> found = new ArrayList<File>();
                int[] budget = { 6000 };
                for (File root : scanRoots()) walk(root, 0, 4, budget, found, MEDIA);
                Collections.sort(found, new Comparator<File>() {
                    @Override
                    public int compare(File a, File b) { return Long.valueOf(b.lastModified()).compareTo(a.lastModified()); }
                });
                JSONArray arr = new JSONArray();
                for (int i = 0; i < found.size() && i < 150; i++) {
                    File f = found.get(i);
                    String e = extOf(f.getName());
                    try {
                        JSONObject o = new JSONObject();
                        o.put("p", f.getAbsolutePath());
                        o.put("k", VIDEO.contains(e) ? "video" : IMAGE.contains(e) ? "image" : "audio");
                        o.put("n", f.getName());
                        o.put("s", f.length());
                        o.put("m", f.lastModified());
                        arr.put(o);
                    } catch (JSONException je) { Diag.log("multimedia", "findMedia", null, je); }
                }
                act.sendEvent("media", arr.toString());
            }
        }).start();
    }

    /** Miniatura pequeña (máx. 320 px) de una foto o un vídeo, en JPEG. */
    @JavascriptInterface
    public void thumb(final String path, final String kind) {
        if (!pathOk(path, "thumb")) { act.sendEvent("thumb", "{\"p\":" + JSONObject.quote(path == null ? "" : path) + "}"); return; }
        thumbs.execute(new Runnable() {
            @Override
            public void run() {
                Bitmap b = null;
                try {
                    File cached = new File(new File(act.getCacheDir(), "thumbs"), Integer.toHexString(path.hashCode()) + "_" + new File(path).lastModified() + ".jpg");
                    if (cached.exists()) {
                        act.sendEvent("thumb", "{\"p\":" + JSONObject.quote(path) + ",\"d\":" + JSONObject.quote(Uri.fromFile(cached).toString()) + "}");
                        return;
                    }
                    if ("video".equals(kind)) {
                        b = ThumbnailUtils.createVideoThumbnail(path, MediaStore.Images.Thumbnails.MINI_KIND);
                    } else if ("image".equals(kind)) {
                        BitmapFactory.Options o = new BitmapFactory.Options();
                        o.inJustDecodeBounds = true;
                        BitmapFactory.decodeFile(path, o);
                        int s = 1;
                        while (o.outWidth / (s * 2) >= 320) s *= 2;
                        o = new BitmapFactory.Options();
                        o.inSampleSize = s;
                        o.inPreferredConfig = Bitmap.Config.RGB_565;
                        b = BitmapFactory.decodeFile(path, o);
                    }
                    JSONObject r = new JSONObject();
                    r.put("p", path);
                    File tdir = new File(act.getCacheDir(), "thumbs");
                    if (!tdir.exists()) tdir.mkdirs();
                    File tf = new File(tdir, Integer.toHexString(path.hashCode()) + "_" + new File(path).lastModified() + ".jpg");
                    if (tf.exists()) { r.put("d", Uri.fromFile(tf).toString()); act.sendEvent("thumb", r.toString()); return; }
                    if (b != null) {
                        if (b.getWidth() > 320) {
                            Bitmap sc = Bitmap.createScaledBitmap(b, 320, Math.max(1, b.getHeight() * 320 / b.getWidth()), true);
                            if (sc != b) { b.recycle(); b = sc; }
                        }
                        FileOutputStream fo = new FileOutputStream(tf);
                        b.compress(Bitmap.CompressFormat.JPEG, 72, fo);
                        fo.close();
                        r.put("d", Uri.fromFile(tf).toString());
                    }
                    act.sendEvent("thumb", r.toString());
                } catch (Throwable t) {
                    // Un archivo dañado no debe parar las demás miniaturas: se registra y se sigue.
                    Diag.log("multimedia", "No se pudo crear la miniatura de " + new File(path).getName(), null, t);
                    act.sendEvent("thumb", "{\"p\":" + JSONObject.quote(path) + "}");
                } finally {
                    if (b != null) b.recycle();
                }
            }
        });
    }

    /* ======================== archivos ======================== */

    @JavascriptInterface
    public String listDir(String path) {
        JSONObject res = new JSONObject();
        try {
            if (!pathOk(path, "listDir")) {
                res.put("ok", false);
                res.put("error", "Esta carpeta no está permitida.");
                return res.toString();
            }
            File f = new File(path);
            File[] list = f.listFiles();
            if (list == null) {
                res.put("ok", false);
                res.put("error", f.exists() ? "No hay permiso para abrir esta carpeta." : "Esta carpeta ya no existe. ¿Se desconectó el USB?");
                return res.toString();
            }
            JSONArray arr = new JSONArray();
            for (File x : list) {
                String n = x.getName();
                if (n.startsWith(".")) continue;
                boolean dir = x.isDirectory();
                JSONObject o = new JSONObject();
                o.put("n", n);
                o.put("d", dir);
                o.put("s", dir ? 0 : x.length());
                o.put("m", x.lastModified());
                arr.put(o);
            }
            res.put("ok", true);
            res.put("items", arr);
        } catch (Exception e) {
            Diag.log("archivos", "No se pudo leer una carpeta", null, e);
            try {
                res.put("ok", false);
                res.put("error", "No se pudo leer la carpeta.");
            } catch (JSONException je) { Diag.log("archivos", "listDir", null, je); }
        }
        return res.toString();
    }

    private static final String SKIP = "|emulated|self|sdcard|sdcard0|legacy|asec|obb|secure|shell|user|runtime|"
            + "media_rw|knox-emulated|container|cd-rom|fuse|data|vendor|system|";

    @JavascriptInterface
    public String getStorages() {
        JSONArray arr = new JSONArray();
        Set<String> seen = new HashSet<String>();
        addStorage(arr, seen, Environment.getExternalStorageDirectory(), "Almacenamiento interno", "internal");
        for (String r : new String[] { "/storage", "/mnt" }) {
            File[] kids = new File(r).listFiles();
            if (kids == null) continue;
            for (File k : kids) scan(arr, seen, k, 0);
        }
        return arr.toString();
    }

    /** Busca discos USB y tarjetas SD: cada fabricante de TV los monta en un sitio distinto. */
    private void scan(JSONArray arr, Set<String> seen, File k, int depth) {
        if (depth > 2 || !k.isDirectory()) return;
        File[] kids = k.listFiles();
        if (kids == null) return;
        String n = k.getName().toLowerCase(Locale.US);
        if (depth == 0 && SKIP.contains("|" + n + "|")) return;
        if (!isMountPoint(k)) {
            if (depth < 2) for (File c : kids) if (c.isDirectory()) scan(arr, seen, c, depth + 1);
            return;
        }
        boolean sd = n.contains("sdcard1") || n.contains("extsd") || n.contains("external_sd") || n.contains("microsd");
        addStorage(arr, seen, k, sd ? "Tarjeta SD" : "USB · " + k.getName(), sd ? "sd" : "usb");
    }

    /** Un punto de montaje tiene un sistema de archivos distinto al de su carpeta padre. */
    private boolean isMountPoint(File k) {
        try {
            StatFs a = new StatFs(k.getPath());
            StatFs b = new StatFs(k.getParent());
            long ta = a.getBlockCountLong() * a.getBlockSizeLong();
            long tb = b.getBlockCountLong() * b.getBlockSizeLong();
            return ta > 0 && (ta != tb || a.getFreeBlocksLong() != b.getFreeBlocksLong());
        } catch (Exception e) {
            return false;
        }
    }

    private void addStorage(JSONArray arr, Set<String> seen, File f, String name, String type) {
        try {
            if (f == null || !f.isDirectory()) return;
            if (!seen.add(f.getCanonicalPath())) return;
            StatFs s = new StatFs(f.getPath());
            JSONObject o = new JSONObject();
            o.put("name", name);
            o.put("path", f.getAbsolutePath());
            o.put("type", type);
            o.put("total", s.getBlockCountLong() * s.getBlockSizeLong());
            o.put("free", s.getAvailableBlocksLong() * s.getBlockSizeLong());
            arr.put(o);
        } catch (Exception e) { Diag.log("archivos", "No se pudo leer el almacenamiento " + name, null, e); }
    }

    @JavascriptInterface
    public String openFile(String path) {
        if (!pathOk(path, "openFile")) return "denied";
        try {
            String ext = extOf(path);
            String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
            if (mime == null && "apk".equals(ext)) mime = "application/vnd.android.package-archive";
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(Uri.fromFile(new File(path)), mime == null ? "*/*" : mime);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
            return "ok";
        } catch (ActivityNotFoundException e) {
            return "noapp";
        } catch (Exception e) {
            Diag.log("archivos", "No se pudo abrir " + new File(path).getName(), null, e);
            return "error";
        }
    }

    /** Borra un archivo o una carpeta vacía. Devuelve "ok", "notempty" o "error". */
    @JavascriptInterface
    public String deleteFile(String path) {
        if (!pathOk(path, "deleteFile")) return "denied";
        try {
            File f = new File(path);
            // Nunca se borra la raíz de un almacenamiento.
            for (String r : allowedRoots()) if (new File(r).getCanonicalPath().equals(f.getCanonicalPath())) return "denied";
            if (f.isDirectory()) {
                String[] l = f.list();
                if (l != null && l.length > 0) return "notempty";
            }
            if (f.delete()) return "ok";
            Diag.log("archivos", "No se pudo borrar " + f.getName(), "Puede estar protegido contra escritura.", null);
            return "error";
        } catch (Exception e) {
            Diag.log("archivos", "No se pudo borrar un archivo", null, e);
            return "error";
        }
    }

    /* ======================== apps incluidas en SmartLife ======================== */

    /** ¿Viene este instalador dentro de SmartLife (assets/bundled)? */
    @JavascriptInterface
    public String hasBundled(String name) {
        try {
            String[] l = act.getAssets().list("bundled");
            if (l != null) for (String n : l) if (n.equals(name)) return "yes";
        } catch (Exception e) { Diag.log("instalación", "No se pudo leer la lista de apps incluidas", null, e); }
        return "no";
    }

    /** Huellas SHA-256 esperadas, generadas al compilar (assets/bundled/manifest.json). */
    private JSONObject bundledManifest() {
        try {
            InputStream in = act.getAssets().open("bundled/manifest.json");
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            return new JSONObject(bo.toString("UTF-8"));
        } catch (Exception e) {
            Diag.log("instalación", "Falta el manifiesto de integridad de las apps incluidas", null, e);
            return new JSONObject();
        }
    }

    private File bundledDir() {
        return new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "SmartLife");
    }

    /**
     * Datos para la ventana de confirmación: tamaño, espacio libre, app y versión incluidas,
     * versión instalada y si hay huella de integridad. No instala nada.
     */
    @JavascriptInterface
    public String bundledInfo(String name) {
        JSONObject o = new JSONObject();
        try {
            o.put("ok", false);
            if (!"yes".equals(hasBundled(name)) || "manifest.json".equals(name)) { o.put("msg", "No está incluida."); return o.toString(); }
            JSONObject m = bundledManifest().optJSONObject(name);
            o.put("verified", m != null && m.optString("sha256").length() == 64);
            long size = m != null ? m.optLong("size", -1) : -1;
            if (size < 0) {
                android.content.res.AssetFileDescriptor fd = null;
                try { fd = act.getAssets().openFd("bundled/" + name); size = fd.getLength(); }
                catch (Exception e) { size = -1; } // comprimido dentro del APK: el tamaño no se conoce sin leerlo
                finally { if (fd != null) fd.close(); }
            }
            o.put("size", size);
            File d = bundledDir();
            File probe = d.exists() ? d : Environment.getExternalStorageDirectory();
            StatFs st = new StatFs(probe.getPath());
            o.put("free", st.getAvailableBlocksLong() * st.getBlockSizeLong());
            StatFs data = new StatFs(Environment.getDataDirectory().getPath());
            o.put("freeData", data.getAvailableBlocksLong() * data.getBlockSizeLong());
            if (m != null) {
                o.put("pkg", m.optString("pkg"));
                o.put("ver", m.optString("ver"));
                o.put("code", m.optInt("code"));
                try {
                    PackageInfo pi = pm.getPackageInfo(m.optString("pkg"), 0);
                    o.put("installed", pi.versionName == null ? "" : pi.versionName);
                    o.put("installedCode", pi.versionCode);
                } catch (PackageManager.NameNotFoundException e) {
                    // No instalada: es el caso normal, no es un error.
                }
            }
            o.put("busy", installing.containsKey(name));
            o.put("ok", true);
        } catch (Exception e) {
            Diag.log("instalación", "No se pudo preparar la información de " + name, null, e);
        }
        return o.toString();
    }

    private final Map<String, Boolean> installing = new ConcurrentHashMap<String, Boolean>();
    private final Map<String, String> pendingCopies = new ConcurrentHashMap<String, String>();

    @JavascriptInterface
    public void cancelInstall(String name) { if (installing.containsKey(name)) installing.put(name, Boolean.FALSE); }

    private void instEvent(String name, String state, int pct, String msg) {
        JSONObject o = new JSONObject();
        try {
            o.put("name", name);
            o.put("state", state);
            o.put("pct", pct);
            if (msg != null) o.put("msg", msg);
        } catch (JSONException e) { Diag.log("instalación", "instEvent", null, e); }
        act.sendEvent("inst", o.toString());
    }

    /**
     * Instalación manual de una app incluida, SIEMPRE iniciada por la persona:
     * comprueba espacio, copia con progreso (cancelable), verifica la huella SHA-256,
     * valida que el archivo sea la app esperada y abre el instalador de Android,
     * donde la persona confirma. Nunca instala en silencio.
     */
    @JavascriptInterface
    public void installBundled(final String name) {
        if (name == null || "manifest.json".equals(name) || !"yes".equals(hasBundled(name))) { instEvent(String.valueOf(name), "error", 0, "Esta app no viene incluida."); return; }
        if (installing.containsKey(name)) { instEvent(name, "error", 0, "Ya se está preparando esta instalación."); return; }
        installing.put(name, Boolean.TRUE);
        new Thread(new Runnable() {
            @Override
            public void run() {
                File out = null;
                try {
                    JSONObject m = bundledManifest().optJSONObject(name);
                    String want = m == null ? "" : m.optString("sha256");
                    if (want.length() != 64) throw new IllegalStateException("No hay huella de integridad para comprobar el archivo.");
                    long size = m.optLong("size", 0);
                    File dir = bundledDir();
                    if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("No se pudo crear la carpeta Descargas/SmartLife.");
                    StatFs st = new StatFs(dir.getPath());
                    long free = st.getAvailableBlocksLong() * st.getBlockSizeLong();
                    if (size > 0 && free < size + 5L * 1024 * 1024) throw new IllegalStateException("No hay espacio suficiente: se necesitan " + (size / 1048576 + 5) + " MB.");
                    StatFs data = new StatFs(Environment.getDataDirectory().getPath());
                    if (size > 0 && data.getAvailableBlocksLong() * data.getBlockSizeLong() < size * 2) throw new IllegalStateException("Poco espacio en la memoria del sistema para instalar (se necesitan unos " + (size * 2 / 1048576) + " MB).");
                    out = new File(dir, Guard.safeName(name));
                    MessageDigest md = MessageDigest.getInstance("SHA-256");
                    InputStream in = act.getAssets().open("bundled/" + name);
                    FileOutputStream fo = new FileOutputStream(out);
                    byte[] buf = new byte[65536];
                    long done = 0, last = 0;
                    int n;
                    try {
                        while ((n = in.read(buf)) > 0) {
                            if (Boolean.FALSE.equals(installing.get(name))) throw new InterruptedException("cancel");
                            fo.write(buf, 0, n);
                            md.update(buf, 0, n);
                            done += n;
                            long now = SystemClock.uptimeMillis();
                            if (now - last > 300) { last = now; instEvent(name, "copy", size > 0 ? (int) (done * 100 / size) : 0, null); }
                        }
                    } finally {
                        fo.close();
                        in.close();
                    }
                    instEvent(name, "verify", 100, null);
                    StringBuilder hex = new StringBuilder();
                    for (byte b : md.digest()) hex.append(String.format(Locale.US, "%02x", b & 0xff));
                    if (!hex.toString().equalsIgnoreCase(want)) throw new IllegalStateException("El archivo no supera la comprobación de integridad (SHA-256).");
                    PackageInfo info = pm.getPackageArchiveInfo(out.getAbsolutePath(), 0);
                    if (info == null) throw new IllegalStateException("El archivo no es un instalador válido.");
                    String wantPkg = m.optString("pkg");
                    if (wantPkg.length() > 0 && !wantPkg.equals(info.packageName)) throw new IllegalStateException("El instalador no corresponde a la app esperada.");
                    try {
                        PackageInfo cur = pm.getPackageInfo(info.packageName, 0);
                        if (cur.versionCode >= info.versionCode) {
                            if (!out.delete()) Diag.log("instalación", "No se pudo borrar la copia temporal", null, null);
                            instEvent(name, "already", 100, "Ya está instalada (versión " + cur.versionName + ").");
                            return;
                        }
                    } catch (PackageManager.NameNotFoundException e) {
                        // No instalada todavía: se sigue.
                    }
                    pendingCopies.put(info.packageName, out.getAbsolutePath());
                    instEvent(name, "confirm", 100, null);
                    installApk(out.getAbsolutePath());
                } catch (InterruptedException e) {
                    if (out != null && out.exists() && !out.delete()) Diag.log("instalación", "No se pudo borrar la copia cancelada", null, null);
                    instEvent(name, "cancelled", 0, "Instalación cancelada.");
                } catch (Exception e) {
                    if (out != null && out.exists() && !out.delete()) Diag.log("instalación", "No se pudo borrar una copia dañada", null, null);
                    String msg = e instanceof IllegalStateException ? e.getMessage() : "No se pudo preparar la instalación.";
                    Diag.log("instalación", name + ": " + msg, "Comprueba el espacio libre e inténtalo otra vez.", e instanceof IllegalStateException ? null : e);
                    instEvent(name, "error", 0, msg);
                } finally {
                    installing.remove(name);
                }
            }
        }).start();
    }

    /** Lo llama MainActivity cuando Android instala un paquete: se borra la copia temporal del instalador. */
    void onPackageAdded(String pkg) {
        String p = pkg == null ? null : pendingCopies.remove(pkg);
        if (p != null && !new File(p).delete()) Diag.log("instalación", "No se pudo borrar el instalador copiado", null, null);
    }

    /* ======================== red, sonido y sistema ======================== */

    @JavascriptInterface
    public String getNet() {
        JSONObject o = new JSONObject();
        try {
            ConnectivityManager cm = (ConnectivityManager) act.getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkInfo ni = cm.getActiveNetworkInfo();
            if (ni == null || !ni.isConnected()) {
                o.put("type", "none");
            } else if (ni.getType() == ConnectivityManager.TYPE_WIFI) {
                o.put("type", "wifi");
                WifiManager wm = (WifiManager) act.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                WifiInfo wi = wm.getConnectionInfo();
                if (wi != null) {
                    String ssid = wi.getSSID();
                    o.put("ssid", ssid == null ? "" : ssid.replace("\"", ""));
                    o.put("level", WifiManager.calculateSignalLevel(wi.getRssi(), 5));
                }
            } else if (ni.getType() == ConnectivityManager.TYPE_ETHERNET) {
                o.put("type", "ethernet");
            } else {
                o.put("type", "other");
            }
        } catch (Exception e) { Diag.log("red", "No se pudo leer el estado de la red", null, e); }
        return o.toString();
    }

    @JavascriptInterface
    public String getVolume() {
        AudioManager am = (AudioManager) act.getSystemService(Context.AUDIO_SERVICE);
        JSONObject o = new JSONObject();
        try {
            o.put("cur", am.getStreamVolume(AudioManager.STREAM_MUSIC));
            o.put("max", am.getStreamMaxVolume(AudioManager.STREAM_MUSIC));
        } catch (JSONException e) { Diag.log("sonido", "getVolume", null, e); }
        return o.toString();
    }

    @JavascriptInterface
    public void setVolume(int v) {
        AudioManager am = (AudioManager) act.getSystemService(Context.AUDIO_SERVICE);
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(0, Math.min(max, v)), AudioManager.FLAG_SHOW_UI);
    }

    @JavascriptInterface
    public void openSettings(String which) {
        String a = Settings.ACTION_SETTINGS;
        if ("wifi".equals(which)) a = Settings.ACTION_WIFI_SETTINGS;
        else if ("net".equals(which)) a = Settings.ACTION_WIRELESS_SETTINGS;
        else if ("sound".equals(which)) a = Settings.ACTION_SOUND_SETTINGS;
        else if ("date".equals(which)) a = Settings.ACTION_DATE_SETTINGS;
        else if ("apps".equals(which)) a = Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS;
        else if ("security".equals(which)) a = Settings.ACTION_SECURITY_SETTINGS;
        else if ("display".equals(which)) a = Settings.ACTION_DISPLAY_SETTINGS;
        else if ("storage".equals(which)) a = Settings.ACTION_INTERNAL_STORAGE_SETTINGS;
        try {
            act.startActivity(new Intent(a).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            try {
                act.startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception e2) { Diag.log("sistema", "No se pudieron abrir los Ajustes de Android", null, e2); }
        }
    }

    @JavascriptInterface
    public String getSysInfo() {
        JSONObject o = new JSONObject();
        try {
            ActivityManager am = (ActivityManager) act.getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            o.put("maker", Build.MANUFACTURER);
            o.put("model", Build.MODEL);
            o.put("android", Build.VERSION.RELEASE);
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("abi", Build.CPU_ABI);
            o.put("cores", Runtime.getRuntime().availableProcessors());
            o.put("ramTotal", mi.totalMem);
            o.put("ramAvail", mi.availMem);
            o.put("heap", am.getMemoryClass());
            o.put("uptime", SystemClock.elapsedRealtime());
            o.put("lowMem", mi.lowMemory);
            o.put("threshold", mi.threshold);
            // Pantalla real (sin barras) — API 17+.
            DisplayMetrics dm = new DisplayMetrics();
            act.getWindowManager().getDefaultDisplay().getRealMetrics(dm);
            o.put("w", dm.widthPixels);
            o.put("h", dm.heightPixels);
            o.put("dpi", dm.densityDpi);
            o.put("density", (double) dm.density);
            StatFs data = new StatFs(Environment.getDataDirectory().getPath());
            o.put("dataTotal", data.getBlockCountLong() * data.getBlockSizeLong());
            o.put("dataFree", data.getAvailableBlocksLong() * data.getBlockSizeLong());
            File ext = Environment.getExternalStorageDirectory();
            if (ext != null && ext.isDirectory()) {
                StatFs es = new StatFs(ext.getPath());
                o.put("extTotal", es.getBlockCountLong() * es.getBlockSizeLong());
                o.put("extFree", es.getAvailableBlocksLong() * es.getBlockSizeLong());
            }
            o.put("appHeapUsed", Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory());
            o.put("appHeapMax", Runtime.getRuntime().maxMemory());
            o.put("diag", Diag.count());
            try {
                PackageInfo me = pm.getPackageInfo(act.getPackageName(), 0);
                o.put("appVer", me.versionName);
                o.put("appCode", me.versionCode);
            } catch (PackageManager.NameNotFoundException e) {
                Diag.log("sistema", "No se pudo leer la versión de SmartLife", null, e);
            }
            long cache = 0;
            for (String d : new String[] { "icons", "thumbs" }) {
                File[] l = new File(act.getCacheDir(), d).listFiles();
                if (l != null) for (File f : l) cache += f.length();
            }
            o.put("cache", cache);
        } catch (Exception e) { Diag.log("sistema", "getSysInfo", null, e); }
        return o.toString();
    }

    /** Apagar o reiniciar solo es posible con root. El resultado llega como evento "power". */
    @JavascriptInterface
    public void power(final String action) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                String result = "noroot";
                try {
                    String cmd = "off".equals(action) ? "reboot -p" : "reboot";
                    Process p = Runtime.getRuntime().exec(new String[] { "su", "-c", cmd });
                    result = p.waitFor() == 0 ? "ok" : "noroot";
                } catch (Exception e) {
                    result = "noroot";
                }
                act.sendEvent("power", result);
            }
        }).start();
    }

    @JavascriptInterface
    public void showKeyboard() { act.showKeyboard(); }

    /* ======================== entradas de TV (HDMI, cable, AV) ========================
       Android 4.4 no tiene una forma estándar de cambiar de entrada: cada fabricante
       lo hace con su propia app de TV. Aquí se busca esa app y se abre; la persona
       puede elegir en Ajustes qué pantalla de esa app abre cada botón. */

    private static final String[][] KNOWN_TV = {
        { "com.mstar.tv.tvplayer.ui", "com.mstar.tv.tvplayer.ui.RootActivity" },
        { "com.mediatek.wwtv.tvcenter", "com.mediatek.wwtv.tvcenter.nav.TurnkeyUiMainActivity" },
        { "com.droidlogic.tvsource", null },
        { "com.amlogic.tvsource", null },
        { "com.realtek.tv", null },
        { "com.realtek.tvplayer", null },
        { "com.hisilicon.tvui", null },
        { "com.cvte.tv.app", null },
        { "com.tcl.tv", null }
    };
    private static final String[] TV_WORDS = { "tvplayer", "tvcenter", "tvsource", "inputsource", "livetv", "tvui", "wwtv", "mstar.tv", "droidlogic", "atv", "dtv", "hdmi", "source", "input" };
    private static final String[] TV_LABELS = { "tv", "fuente", "source", "input", "entrada", "hdmi", "canales", "cable" };

    private int tvScore(String pkg, String label) {
        String p = pkg.toLowerCase(Locale.US), l = label == null ? "" : label.toLowerCase(Locale.US);
        int sc = 0;
        for (String[] k : KNOWN_TV) if (p.equals(k[0])) sc += 10;
        for (String w : TV_WORDS) if (p.contains(w)) sc += 3;
        for (String w : TV_LABELS) if (l.equals(w) || l.startsWith(w + " ") || l.endsWith(" " + w) || l.contains(w)) sc += 2;
        return sc;
    }

    /** Pantallas de apps que parecen la app de TV del fabricante, de más a menos probable. */
    @JavascriptInterface
    public String tvApps(String mode) {
        final boolean all = "all".equals(mode);
        List<JSONObject> out = new ArrayList<JSONObject>();
        try {
            for (PackageInfo pi : pm.getInstalledPackages(PackageManager.GET_ACTIVITIES)) {
                if (pi.activities == null || pi.packageName.equals(act.getPackageName())) continue;
                String appLabel = String.valueOf(pi.applicationInfo.loadLabel(pm));
                int base = tvScore(pi.packageName, appLabel);
                if (!all && base < 3) continue;
                for (ActivityInfo ai : pi.activities) {
                    if (!ai.exported || !ai.enabled) continue;
                    String al = String.valueOf(ai.loadLabel(pm));
                    String shortCls = ai.name.substring(ai.name.lastIndexOf('.') + 1);
                    int sc = base + tvScore("", al) + (shortCls.toLowerCase(Locale.US).contains("root") || shortCls.toLowerCase(Locale.US).contains("main") ? 2 : 0);
                    JSONObject o = new JSONObject();
                    o.put("pkg", pi.packageName);
                    o.put("cls", ai.name);
                    o.put("app", appLabel);
                    o.put("label", al.equals(appLabel) ? shortCls : al);
                    o.put("score", sc);
                    out.add(o);
                }
            }
        } catch (Exception e) { Diag.log("tv", "No se pudieron listar las apps de TV", null, e); }
        Collections.sort(out, new Comparator<JSONObject>() {
            @Override
            public int compare(JSONObject a, JSONObject b) { return b.optInt("score") - a.optInt("score"); }
        });
        JSONArray arr = new JSONArray();
        for (int i = 0; i < out.size() && i < (all ? 150 : 40); i++) arr.put(out.get(i));
        return arr.toString();
    }

    /** Abre la app de TV del fabricante (la conocida o la más probable). Devuelve "ok:Nombre" o "none". */
    @JavascriptInterface
    public String openTv(String kind) {
        for (String[] k : KNOWN_TV) {
            Intent i;
            if (k[1] != null) {
                i = new Intent(Intent.ACTION_MAIN);
                i.setComponent(new ComponentName(k[0], k[1]));
            } else {
                i = pm.getLaunchIntentForPackage(k[0]);
            }
            if (i == null || i.resolveActivity(pm) == null) continue;
            try {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                act.startActivity(i);
                return "ok:" + pm.getApplicationLabel(pm.getApplicationInfo(k[0], 0));
            } catch (Exception e) { Diag.log("tv", "No se pudo abrir " + k[0], null, e); }
        }
        try {
            JSONArray c = new JSONArray(tvApps(""));
            for (int n = 0; n < c.length(); n++) {
                JSONObject o = c.getJSONObject(n);
                if (o.optInt("score") < 5) break;
                Intent i = pm.getLaunchIntentForPackage(o.getString("pkg"));
                if (i == null) continue;
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                act.startActivity(i);
                return "ok:" + o.getString("app");
            }
        } catch (Exception e) { Diag.log("tv", "No se encontró la app de TV", "Elige la pantalla en Ajustes → Entradas.", e); }
        return "none";
    }

    /**
     * Simula una tecla del mando dentro de SmartLife (por ejemplo «Fuente/Input» = 178, «TV» = 170).
     * Muchas TV con Android 4.4 reaccionan a esas teclas a nivel de sistema y muestran su menú de
     * entradas. Solo se envía a la propia ventana de SmartLife.
     */
    @JavascriptInterface
    public void injectKey(final int code) {
        if (!Guard.keyAllowed(code)) {
            Diag.log("seguridad", "injectKey: tecla " + code + " no permitida", null, null);
            act.sendEvent("key", "error");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    new android.app.Instrumentation().sendKeyDownUpSync(code);
                    act.sendEvent("key", "ok");
                } catch (Throwable t) {
                    Diag.log("tv", "La TV no aceptó la tecla simulada " + code, "Usa el botón Fuente/Input del mando.", t);
                    act.sendEvent("key", "error");
                }
            }
        }).start();
    }

    /** Descarga un texto (por ejemplo, el catálogo de películas) en segundo plano; llega como evento "fetch". */
    @JavascriptInterface
    public void fetchText(final String id, final String url) {
        if (!urlOk(url, "fetchText")) {
            act.sendEvent("fetch", "{\"id\":" + JSONObject.quote(id) + ",\"ok\":false,\"msg\":\"Dirección no permitida.\"}");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                JSONObject o = new JSONObject();
                try {
                    o.put("id", id);
                    try {
                        o.put("text", Net.getText(url));
                        o.put("ok", true);
                    } catch (Exception e) {
                        o.put("ok", false);
                        o.put("msg", Net.explain(e));
                        Diag.log("red", "Descarga de datos fallida: " + Net.explain(e), null, null);
                    }
                } catch (JSONException e) { Diag.log("red", "fetchText", null, e); }
                act.sendEvent("fetch", o.toString());
            }
        }).start();
    }

    /** Dirección local para reproducir o mostrar algo de internet con la conexión segura de SmartLife. */
    @JavascriptInterface
    public String proxyUrl(String url) { return urlOk(url, "proxyUrl") ? StreamProxy.url(url) : ""; }

    /** Antes de abrir Firefox: SmartLife suelta su navegador interno y memoria para que Firefox vaya más rápido. */
    @JavascriptInterface
    public void freeForApp() {
        act.browserClose();
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (act.web != null) {
                    act.web.clearCache(false);
                    try { act.web.freeMemory(); } catch (Throwable t) { Diag.log("sistema", "freeMemory no disponible", null, t); }
                }
                System.gc();
            }
        });
    }

    /** Abre una web en otro navegador instalado (por ejemplo Firefox). Devuelve "ok" o "error". */
    @JavascriptInterface
    public String openUrlWith(String pkg, String url) {
        try {
            Intent i;
            if (url == null || url.length() == 0) {
                i = pm.getLaunchIntentForPackage(pkg);
                if (i == null) return "error";
            } else {
                i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.setPackage(pkg);
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
            return "ok";
        } catch (Exception e) {
            Diag.log("navegador", "No se pudo abrir el enlace en " + pkg, null, e);
            return "error";
        }
    }

    /** Abre una pantalla concreta de una app (la que la persona asignó a un botón). */
    @JavascriptInterface
    public String launchActivity(String pkg, String cls) {
        try {
            // Solo pantallas que la app ofrece a otras apps (exportadas y activas).
            ActivityInfo ai = pm.getActivityInfo(new ComponentName(pkg, cls), 0);
            if (!ai.exported || !ai.enabled) {
                Diag.log("seguridad", "launchActivity: pantalla no pública " + cls, null, null);
                return "error";
            }
            Intent i = new Intent(Intent.ACTION_MAIN);
            i.setComponent(new ComponentName(pkg, cls));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
            return "ok";
        } catch (Exception e) {
            Diag.log("tv", "No se pudo abrir la pantalla asignada", "Vuelve a elegirla en Ajustes → Entradas.", e);
            return "error";
        }
    }

    /* ======================== navegador ======================== */

    @JavascriptInterface
    public void browserGo(String url) {
        if (url == null) return;
        String l = url.trim().toLowerCase(Locale.US);
        // El navegador solo abre webs: nunca archivos locales ni javascript:.
        if (!l.startsWith("http://") && !l.startsWith("https://") && !l.startsWith("about:blank")) {
            Diag.log("seguridad", "browserGo: esquema no permitido", null, null);
            return;
        }
        act.browserGo(url);
    }

    @JavascriptInterface
    public void browserShow(int x, int y, int w, int h) { act.browserShow(x, y, w, h); }

    @JavascriptInterface
    public void browserHide() { act.browserHide(); }

    @JavascriptInterface
    public void browserCmd(String cmd) { act.browserCmd(cmd); }

    @JavascriptInterface
    public void browserFocus() { act.browserFocus(); }

    @JavascriptInterface
    public void browserClose() { act.browserClose(); }

    @JavascriptInterface
    public void browserConfig(String json) { act.browserConfig(json); }
}
