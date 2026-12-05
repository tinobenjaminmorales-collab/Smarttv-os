package os.smartlife.desktop;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketException;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.concurrent.Semaphore;

/**
 * Puente local de vídeo: el reproductor de la interfaz pide http://127.0.0.1:PUERTO/s?k=CLAVE&u=URL
 * y aquí se descarga esa URL con la conexión segura de SmartLife (TLS 1.2 y certificados
 * modernos, ver Net.java) y se le va pasando al reproductor mientras se ve.
 * Respeta los saltos (cabecera Range), así que se puede adelantar y retroceder.
 *
 * Seguridad (11.0):
 *  - Solo escucha en la propia TV (127.0.0.1).
 *  - Cada sesión tiene una clave aleatoria: otras apps de la TV no pueden usarlo (403 sin clave).
 *  - Solo reenvía direcciones http/https públicas (Guard.publicHttpUrl).
 *  - Como máximo 4 conexiones a la vez; las demás reciben 503.
 */
final class StreamProxy {

    private static ServerSocket server;
    private static String token;
    private static final Semaphore SLOTS = new Semaphore(4);

    private StreamProxy() { }

    static synchronized String url(String target) {
        try {
            if (server == null) start();
            return "http://127.0.0.1:" + server.getLocalPort() + "/s?k=" + token + "&u=" + URLEncoder.encode(target, "UTF-8");
        } catch (Exception e) {
            Diag.log("vídeo", "No se pudo iniciar el puente de vídeo", null, e);
            return target;
        }
    }

    private static void start() throws IOException {
        byte[] r = new byte[16];
        new SecureRandom().nextBytes(r);
        StringBuilder sb = new StringBuilder();
        for (byte b : r) sb.append(String.format(Locale.US, "%02x", b & 0xff));
        token = sb.toString();
        server = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                while (true) {
                    final Socket s;
                    try {
                        s = server.accept();
                    } catch (IOException e) {
                        Diag.log("vídeo", "El puente de vídeo se detuvo", null, e);
                        return;
                    }
                    if (!SLOTS.tryAcquire()) {
                        reject(s, "503 Service Unavailable");
                        continue;
                    }
                    new Thread(new Runnable() {
                        @Override
                        public void run() {
                            try { serve(s); } finally { SLOTS.release(); }
                        }
                    }).start();
                }
            }
        });
        t.setDaemon(true);
        t.start();
    }

    private static void reject(Socket s, String status) {
        try {
            OutputStream out = s.getOutputStream();
            out.write(("HTTP/1.1 " + status + "\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
            out.flush();
        } catch (IOException e) {
            // El cliente ya se fue: no hay nada que responder.
        } finally {
            closeQuietly(s);
        }
    }

    private static void closeQuietly(Socket s) {
        try {
            s.close();
        } catch (IOException e) {
            // Cerrar un socket ya cerrado no tiene consecuencias.
        }
    }

    private static String readLine(InputStream in) throws IOException {
        StringBuilder sb = new StringBuilder();
        int c;
        while ((c = in.read()) >= 0 && c != '\n') {
            if (c != '\r') sb.append((char) c);
            if (sb.length() > 8192) throw new IOException("línea demasiado larga");
        }
        return c < 0 && sb.length() == 0 ? null : sb.toString();
    }

    /** Valor de un parámetro de la consulta (?k=..&u=..). */
    static String param(String query, String name) throws IOException {
        for (String p : query.split("&")) {
            int e = p.indexOf('=');
            if (e > 0 && p.substring(0, e).equals(name)) return URLDecoder.decode(p.substring(e + 1), "UTF-8");
        }
        return null;
    }

    private static void serve(Socket s) {
        HttpURLConnection c = null;
        try {
            s.setSoTimeout(60000);
            InputStream in = s.getInputStream();
            String first = readLine(in);
            if (first == null) return;
            String range = null, line;
            int headers = 0;
            while ((line = readLine(in)) != null && line.length() > 0) {
                if (++headers > 100) throw new IOException("demasiadas cabeceras");
                if (line.toLowerCase(Locale.US).startsWith("range:")) range = line.substring(6).trim();
            }
            String[] parts = first.split(" ");
            OutputStream out = s.getOutputStream();
            int q = parts.length > 1 ? parts[1].indexOf('?') : -1;
            if (q < 0 || !parts[1].startsWith("/s?")) {
                out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes("UTF-8"));
                return;
            }
            String query = parts[1].substring(q + 1);
            String k = param(query, "k");
            String target = param(query, "u");
            if (k == null || !k.equals(token)) {
                out.write("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes("UTF-8"));
                return;
            }
            if (target == null || !Guard.publicHttpUrl(target)) {
                out.write("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes("UTF-8"));
                return;
            }
            boolean head = "HEAD".equals(parts[0]);
            c = Net.open(target, range);
            int code = c.getResponseCode();
            StringBuilder h = new StringBuilder();
            h.append("HTTP/1.1 ").append(code == 206 ? "206 Partial Content" : "200 OK").append("\r\n");
            String type = c.getContentType();
            h.append("Content-Type: ").append(type != null ? type : "video/mp4").append("\r\n");
            String len = c.getHeaderField("Content-Length");
            if (len != null) h.append("Content-Length: ").append(len).append("\r\n");
            String cr = c.getHeaderField("Content-Range");
            if (cr != null) h.append("Content-Range: ").append(cr).append("\r\n");
            h.append("Accept-Ranges: bytes\r\nConnection: close\r\n\r\n");
            out.write(h.toString().getBytes("UTF-8"));
            if (!head) {
                InputStream src = c.getInputStream();
                byte[] buf = new byte[32768];
                int n;
                while ((n = src.read(buf)) > 0) out.write(buf, 0, n);
                src.close();
            }
            out.flush();
        } catch (SocketException e) {
            // El reproductor cerró la conexión (por ejemplo, al adelantar): es normal y no se registra.
        } catch (Exception e) {
            Diag.log("vídeo", "Error al reenviar un vídeo", "Comprueba la conexión a internet.", e);
        } finally {
            if (c != null) c.disconnect();
            closeQuietly(s);
        }
    }
}
