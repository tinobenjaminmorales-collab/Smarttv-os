package os.smartlife.desktop;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.util.Locale;

/**
 * Puente local de vídeo: el reproductor de la interfaz pide http://127.0.0.1:PUERTO/s?u=URL
 * y aquí se descarga esa URL con la conexión segura de SmartLife (TLS 1.2 y certificados
 * modernos, ver Net.java) y se le va pasando al reproductor mientras se ve.
 * Respeta los saltos (cabecera Range), así que se puede adelantar y retroceder.
 * Solo escucha en la propia TV (127.0.0.1); nadie de la red puede usarlo.
 */
final class StreamProxy {

    private static ServerSocket server;

    private StreamProxy() { }

    static synchronized String url(String target) {
        try {
            if (server == null) start();
            return "http://127.0.0.1:" + server.getLocalPort() + "/s?u=" + URLEncoder.encode(target, "UTF-8");
        } catch (Exception e) {
            return target;
        }
    }

    private static void start() throws IOException {
        server = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                while (true) {
                    try {
                        final Socket s = server.accept();
                        new Thread(new Runnable() {
                            @Override
                            public void run() { serve(s); }
                        }).start();
                    } catch (IOException e) {
                        return;
                    }
                }
            }
        });
        t.setDaemon(true);
        t.start();
    }

    private static String readLine(InputStream in) throws IOException {
        StringBuilder sb = new StringBuilder();
        int c;
        while ((c = in.read()) >= 0 && c != '\n') if (c != '\r') sb.append((char) c);
        return c < 0 && sb.length() == 0 ? null : sb.toString();
    }

    private static void serve(Socket s) {
        HttpURLConnection c = null;
        try {
            s.setSoTimeout(60000);
            InputStream in = s.getInputStream();
            String first = readLine(in);
            if (first == null) return;
            String range = null, line;
            while ((line = readLine(in)) != null && line.length() > 0) {
                if (line.toLowerCase(Locale.US).startsWith("range:")) range = line.substring(6).trim();
            }
            String[] parts = first.split(" ");
            int q = parts.length > 1 ? parts[1].indexOf("?u=") : -1;
            OutputStream out = s.getOutputStream();
            if (q < 0) {
                out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes("UTF-8"));
                return;
            }
            String target = URLDecoder.decode(parts[1].substring(q + 3), "UTF-8");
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
        } catch (Exception ignored) {
            // el reproductor cerró la conexión (por ejemplo, al adelantar): es normal
        } finally {
            if (c != null) c.disconnect();
            try { s.close(); } catch (IOException ignored) { }
        }
    }
}
