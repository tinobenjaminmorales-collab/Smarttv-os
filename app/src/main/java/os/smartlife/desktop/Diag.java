package os.smartlife.desktop;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.util.LinkedList;

/**
 * Registro central de diagnóstico de SmartLife OS (lo muestra el «Error Center»).
 *
 *  - Guarda como máximo 200 entradas y ninguna con más de 7 días.
 *  - Cada entrada: identificador, categoría, mensaje, posible solución y fecha.
 *  - Solo guarda el tipo de error y su mensaje: nunca contenido de archivos ni datos personales.
 *    Las rutas se acortan al nombre del archivo.
 *  - Persiste en el almacenamiento privado de la app (filesDir/diag.json).
 */
final class Diag {

    private static final String TAG = "SmartLifeOS";
    private static final int MAX = 200;
    private static final long TTL = 7L * 24 * 60 * 60 * 1000;
    private static final LinkedList<JSONObject> items = new LinkedList<JSONObject>();
    private static File file;
    private static int seq;

    private Diag() { }

    static synchronized void init(Context c) {
        file = new File(c.getFilesDir(), "diag.json");
        items.clear();
        if (!file.exists()) return;
        try {
            byte[] b = new byte[(int) Math.min(file.length(), 512 * 1024)];
            FileInputStream in = new FileInputStream(file);
            int off = 0, n;
            while (off < b.length && (n = in.read(b, off, b.length - off)) > 0) off += n;
            in.close();
            JSONArray a = new JSONArray(new String(b, 0, off, "UTF-8"));
            for (int i = 0; i < a.length(); i++) items.add(a.getJSONObject(i));
            prune();
        } catch (Exception e) {
            // Registro dañado: se descarta y se empieza de cero (y se deja constancia en logcat).
            Log.w(TAG, "Registro de diagnóstico ilegible, se reinicia", e);
            items.clear();
            file.delete();
        }
    }

    /** Registra un problema. hint = posible solución para la persona (puede ser null). */
    static void log(String category, String message, String hint, Throwable t) {
        String msg = message == null ? "" : message;
        if (t != null) {
            String tm = t.getMessage();
            msg += " (" + t.getClass().getSimpleName() + (tm != null ? ": " + shorten(tm) : "") + ")";
        }
        Log.w(TAG, "[" + category + "] " + msg, t);
        add(category, msg, hint);
    }

    static synchronized void add(String category, String message, String hint) {
        try {
            JSONObject o = new JSONObject();
            long now = System.currentTimeMillis();
            o.put("id", "E" + Long.toString(now, 36).toUpperCase() + (++seq % 100));
            o.put("cat", category == null ? "sistema" : category);
            o.put("msg", shorten(message == null ? "" : message));
            if (hint != null) o.put("hint", hint);
            o.put("ts", now);
            items.addFirst(o);
            prune();
            save();
        } catch (Exception e) {
            Log.w(TAG, "No se pudo registrar un diagnóstico", e);
        }
    }

    static synchronized String list() {
        prune();
        JSONArray a = new JSONArray();
        for (JSONObject o : items) a.put(o);
        return a.toString();
    }

    static synchronized void clear() {
        items.clear();
        save();
    }

    static synchronized int count() { return items.size(); }

    private static void prune() {
        long limit = System.currentTimeMillis() - TTL;
        while (items.size() > MAX) items.removeLast();
        while (!items.isEmpty() && items.getLast().optLong("ts") < limit) items.removeLast();
    }

    private static void save() {
        if (file == null) return;
        try {
            JSONArray a = new JSONArray();
            for (JSONObject o : items) a.put(o);
            File tmp = new File(file.getPath() + ".tmp");
            FileOutputStream fo = new FileOutputStream(tmp);
            fo.write(a.toString().getBytes("UTF-8"));
            fo.close();
            if (!tmp.renameTo(file)) Log.w(TAG, "No se pudo guardar el registro de diagnóstico");
        } catch (Exception e) {
            Log.w(TAG, "No se pudo guardar el registro de diagnóstico", e);
        }
    }

    /** Acorta textos largos y reduce rutas completas al nombre del archivo (privacidad). */
    static String shorten(String s) {
        if (s == null) return "";
        String r = s.replaceAll("(/[^\\s/:]+)+/([^\\s/:]+)", "…/$2");
        return r.length() > 300 ? r.substring(0, 300) + "…" : r;
    }
}
