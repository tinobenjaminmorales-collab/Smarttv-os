package os.smartlife.desktop;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.Socket;
import java.net.URL;
import java.security.KeyStore;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.List;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;

/**
 * Conexiones HTTPS que funcionan en Android 4.4:
 *  - activa TLS 1.1 y 1.2 (KitKat los trae, pero desactivados);
 *  - además de los certificados del sistema, confía en los que pongas en assets/certs/
 *    (por ejemplo la raíz ISRG Root X1 de Let's Encrypt, que Android 4.4 no conoce);
 *  - sigue redirecciones, también de http a https.
 * La validación de certificados NUNCA se desactiva.
 */
final class Net {

    private static SSLSocketFactory factory;

    private Net() { }

    static synchronized void init(Context c) {
        if (factory != null) return;
        try {
            TrustManagerFactory tmf = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            tmf.init((KeyStore) null);
            X509TrustManager system = firstX509(tmf.getTrustManagers());
            X509TrustManager extra = extraTrust(c);
            SSLContext ctx = SSLContext.getInstance("TLS");
            ctx.init(null, new TrustManager[] { new Combined(system, extra) }, null);
            factory = new Tls12(ctx.getSocketFactory());
        } catch (Exception e) {
            Diag.log("red", "No se pudieron cargar los certificados modernos; se usan los del sistema", "Algunas webs seguras pueden fallar.", e);
            factory = new Tls12(HttpsURLConnection.getDefaultSSLSocketFactory());
        }
    }

    static HttpURLConnection open(String url) throws IOException { return open(url, null); }

    static HttpURLConnection open(String url, String range) throws IOException {
        for (int hop = 0; hop < 6; hop++) {
            URL u = new URL(url);
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            if (c instanceof HttpsURLConnection && factory != null) ((HttpsURLConnection) c).setSSLSocketFactory(factory);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent", "SmartLifeOS/2.0 (Android 4.4; TV)");
            if (range != null) c.setRequestProperty("Range", range);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new IOException("El servidor redirigió sin destino.");
                url = new URL(u, loc).toString();
                continue;
            }
            if (code >= 400) {
                c.disconnect();
                throw new IOException("El servidor respondió con el código " + code + ".");
            }
            return c;
        }
        throw new IOException("Demasiadas redirecciones.");
    }

    static String getText(String url) throws IOException {
        HttpURLConnection c = open(url);
        try {
            InputStream in = c.getInputStream();
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            in.close();
            return bo.toString("UTF-8");
        } finally {
            c.disconnect();
        }
    }

    /**
     * Para el navegador: el WebView de Android 4.4 solo conoce los certificados del sistema
     * y rechaza webs con certificados modernos (p. ej. Let's Encrypt). Aquí se vuelve a
     * conectar al mismo servidor con la verificación completa de SmartLife (sistema + raíces
     * modernas de assets/certs, comprobando también el nombre del servidor) y se compara el
     * certificado obtenido con el que vio el WebView. Solo si es el mismo se considera válido.
     */
    static boolean sameTrustedCert(String host, int port, byte[] leafFromWebView) {
        if (leafFromWebView == null || factory == null) return false;
        HttpsURLConnection c = null;
        try {
            c = (HttpsURLConnection) new URL("https", host, port, "/").openConnection();
            c.setSSLSocketFactory(factory);
            c.setConnectTimeout(10000);
            c.setReadTimeout(10000);
            c.setRequestMethod("HEAD");
            c.setInstanceFollowRedirects(false);
            c.connect();
            java.security.cert.Certificate[] chain = c.getServerCertificates();
            return chain.length > 0 && java.util.Arrays.equals(chain[0].getEncoded(), leafFromWebView);
        } catch (Exception e) {
            Diag.log("navegador", "No se pudo verificar el certificado de " + host, null, e);
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Mensaje entendible para la persona a partir de un error de red. */
    static String explain(Exception e) {
        String m = String.valueOf(e.getMessage());
        if (e instanceof javax.net.ssl.SSLException || m.contains("Trust anchor") || m.contains("CertPath"))
            return "La TV no reconoce el certificado de seguridad del servidor. Mira «Webs y descargas que fallan» en el README.";
        if (e instanceof java.net.UnknownHostException) return "Sin conexión a internet o el servidor no existe.";
        if (e instanceof java.net.SocketTimeoutException) return "El servidor tardó demasiado en responder.";
        return m;
    }

    /* ---------- certificados extra de assets/certs ---------- */

    private static X509TrustManager extraTrust(Context c) {
        try {
            String[] files = c.getAssets().list("certs");
            if (files == null || files.length == 0) return null;
            KeyStore ks = KeyStore.getInstance(KeyStore.getDefaultType());
            ks.load(null, null);
            CertificateFactory cf = CertificateFactory.getInstance("X.509");
            int n = 0;
            for (String f : files) {
                if (!(f.endsWith(".pem") || f.endsWith(".crt") || f.endsWith(".der") || f.endsWith(".cer"))) continue;
                InputStream in = c.getAssets().open("certs/" + f);
                try {
                    ks.setCertificateEntry("extra" + (n++), cf.generateCertificate(in));
                } finally {
                    in.close();
                }
            }
            if (n == 0) return null;
            TrustManagerFactory tmf = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            tmf.init(ks);
            return firstX509(tmf.getTrustManagers());
        } catch (Exception e) {
            Diag.log("red", "No se pudieron leer los certificados incluidos", null, e);
            return null;
        }
    }

    private static X509TrustManager firstX509(TrustManager[] tms) {
        for (TrustManager t : tms) if (t instanceof X509TrustManager) return (X509TrustManager) t;
        return null;
    }

    private static final class Combined implements X509TrustManager {
        private final X509TrustManager a, b;

        Combined(X509TrustManager a, X509TrustManager b) { this.a = a; this.b = b; }

        @Override
        public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException {
            a.checkClientTrusted(chain, type);
        }

        @Override
        public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {
            try {
                a.checkServerTrusted(chain, type);
            } catch (CertificateException e) {
                if (b == null) throw e;
                b.checkServerTrusted(chain, type);
            }
        }

        @Override
        public X509Certificate[] getAcceptedIssuers() {
            List<X509Certificate> l = new ArrayList<X509Certificate>();
            for (X509Certificate x : a.getAcceptedIssuers()) l.add(x);
            if (b != null) for (X509Certificate x : b.getAcceptedIssuers()) l.add(x);
            return l.toArray(new X509Certificate[l.size()]);
        }
    }

    /* ---------- TLS 1.1 / 1.2 en KitKat ---------- */

    private static final class Tls12 extends SSLSocketFactory {
        private final SSLSocketFactory d;

        Tls12(SSLSocketFactory d) { this.d = d; }

        private Socket on(Socket s) {
            if (s instanceof SSLSocket) {
                SSLSocket ss = (SSLSocket) s;
                ss.setEnabledProtocols(ss.getSupportedProtocols());
            }
            return s;
        }

        @Override public String[] getDefaultCipherSuites() { return d.getDefaultCipherSuites(); }
        @Override public String[] getSupportedCipherSuites() { return d.getSupportedCipherSuites(); }
        @Override public Socket createSocket(Socket s, String host, int port, boolean auto) throws IOException { return on(d.createSocket(s, host, port, auto)); }
        @Override public Socket createSocket(String host, int port) throws IOException { return on(d.createSocket(host, port)); }
        @Override public Socket createSocket(String host, int port, InetAddress la, int lp) throws IOException { return on(d.createSocket(host, port, la, lp)); }
        @Override public Socket createSocket(InetAddress host, int port) throws IOException { return on(d.createSocket(host, port)); }
        @Override public Socket createSocket(InetAddress a, int port, InetAddress la, int lp) throws IOException { return on(d.createSocket(a, port, la, lp)); }
    }
}
