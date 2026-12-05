package os.smartlife.desktop;

import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Locale;

/**
 * Validación de todo lo que llega al puente nativo desde la interfaz (defensa en profundidad).
 * No depende de Android: se prueba con GuardTest fuera del dispositivo.
 *
 *  - Rutas: solo dentro de los almacenamientos permitidos (interno, USB, SD), resolviendo
 *    «..» y enlaces simbólicos con la ruta canónica.
 *  - URLs de red: solo http/https hacia internet (nunca localhost ni direcciones privadas).
 *  - Teclas simuladas: lista cerrada.
 */
final class Guard {

    /** Teclas que la interfaz puede simular: 170 = TV, 178 = Fuente/Input. */
    static final int[] ALLOWED_KEYS = { 170, 178 };

    private Guard() { }

    static boolean keyAllowed(int code) {
        for (int k : ALLOWED_KEYS) if (k == code) return true;
        return false;
    }

    /** ¿La ruta está dentro de alguna de las raíces permitidas? */
    static boolean pathAllowed(String path, List<String> roots) {
        if (path == null || path.length() == 0 || path.indexOf('\0') >= 0 || roots == null) return false;
        String c;
        try {
            c = new File(path).getCanonicalPath();
        } catch (IOException e) {
            return false;
        }
        for (String r : roots) {
            if (r == null || r.length() == 0) continue;
            String rc;
            try {
                rc = new File(r).getCanonicalPath();
            } catch (IOException e) {
                continue;
            }
            if (rc.equals("/")) continue; // nunca se permite la raíz del sistema
            if (c.equals(rc) || c.startsWith(rc.endsWith("/") ? rc : rc + "/")) return true;
        }
        return false;
    }

    /** ¿Es una URL http/https hacia internet (no hacia la propia TV ni la red local)? */
    static boolean publicHttpUrl(String url) {
        if (url == null || url.length() > 4096) return false;
        URI u;
        try {
            u = new URI(url.trim());
        } catch (Exception e) {
            return false;
        }
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.US);
        if (!scheme.equals("http") && !scheme.equals("https")) return false;
        String host = u.getHost();
        if (host == null || host.length() == 0) return false;
        host = host.toLowerCase(Locale.US);
        if (host.startsWith("[") && host.endsWith("]")) host = host.substring(1, host.length() - 1);
        if (host.equals("localhost") || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
        if (host.indexOf(':') >= 0) return !privateIpv6(host);
        int[] ip = ipv4(host);
        if (ip != null) return !privateIpv4(ip);
        if (host.matches("^[0-9.]+$")) return false; // números raros que no son una IPv4 válida
        return true;
    }

    private static int[] ipv4(String h) {
        String[] p = h.split("\\.", -1);
        if (p.length != 4) return null;
        int[] o = new int[4];
        for (int i = 0; i < 4; i++) {
            if (p[i].length() == 0 || p[i].length() > 3 || !p[i].matches("[0-9]+")) return null;
            o[i] = Integer.parseInt(p[i]);
            if (o[i] > 255) return null;
        }
        return o;
    }

    private static boolean privateIpv4(int[] o) {
        return o[0] == 0 || o[0] == 10 || o[0] == 127
                || (o[0] == 100 && o[1] >= 64 && o[1] <= 127)   // red de operador (CGNAT)
                || (o[0] == 169 && o[1] == 254)                 // enlace local
                || (o[0] == 172 && o[1] >= 16 && o[1] <= 31)
                || (o[0] == 192 && o[1] == 168)
                || o[0] >= 224;                                 // multidifusión y reservadas
    }

    private static boolean privateIpv6(String h) {
        if (h.equals("::1") || h.equals("::")) return true;
        if (h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return true;
        if (h.startsWith("::ffff:")) {
            int[] ip = ipv4(h.substring(7));
            return ip == null || privateIpv4(ip);
        }
        return false;
    }

    /** Nombre de archivo seguro para guardar en Descargas. */
    static String safeName(String name) {
        if (name == null) return "archivo";
        String n = name.replaceAll("[^A-Za-z0-9._-]", "_");
        while (n.startsWith(".")) n = n.substring(1);
        if (n.length() == 0) n = "archivo";
        return n.length() > 120 ? n.substring(n.length() - 120) : n;
    }
}
