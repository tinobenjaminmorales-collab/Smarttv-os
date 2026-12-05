package os.smartlife.desktop;

import java.io.File;
import java.util.Arrays;
import java.util.List;

/**
 * Pruebas de Guard sin Android ni librerías externas.
 * Ejecutar:  javac -d out app/src/main/java/os/smartlife/desktop/Guard.java app/src/test/java/os/smartlife/desktop/GuardTest.java
 *            java -cp out os.smartlife.desktop.GuardTest
 */
public final class GuardTest {

    private static int ok = 0, fail = 0;

    private static void check(String name, boolean got, boolean want) {
        if (got == want) { ok++; } else { fail++; System.out.println("FALLA: " + name + " → " + got + " (esperado " + want + ")"); }
    }

    public static void main(String[] args) throws Exception {
        // ---- rutas ----
        File base = new File(System.getProperty("java.io.tmpdir"), "guardtest_" + System.nanoTime());
        File usb = new File(base, "usb");
        File inside = new File(usb, "Peliculas/a.mp4");
        inside.getParentFile().mkdirs();
        inside.createNewFile();
        File outside = new File(base, "privado/secreto.txt");
        outside.getParentFile().mkdirs();
        outside.createNewFile();
        List<String> roots = Arrays.asList(usb.getPath());
        check("ruta dentro", Guard.pathAllowed(inside.getPath(), roots), true);
        check("la raíz misma", Guard.pathAllowed(usb.getPath(), roots), true);
        check("ruta fuera", Guard.pathAllowed(outside.getPath(), roots), false);
        check("escape con ..", Guard.pathAllowed(usb.getPath() + "/../privado/secreto.txt", roots), false);
        check("prefijo engañoso (usb2)", Guard.pathAllowed(base.getPath() + "/usb2/x", roots), false);
        check("ruta nula", Guard.pathAllowed(null, roots), false);
        check("carácter nulo", Guard.pathAllowed(usb.getPath() + "/a\0b", roots), false);
        check("raíz del sistema nunca", Guard.pathAllowed("/etc/hosts", Arrays.asList("/")), false);
        File link = new File(usb, "atajo");
        try {
            java.nio.file.Files.createSymbolicLink(link.toPath(), outside.getParentFile().toPath());
            check("enlace simbólico hacia fuera", Guard.pathAllowed(new File(link, "secreto.txt").getPath(), roots), false);
        } catch (Exception e) {
            System.out.println("(sin enlaces simbólicos en este sistema: prueba omitida)");
        }

        // ---- URLs ----
        check("https público", Guard.publicHttpUrl("https://archive.org/x"), true);
        check("http público", Guard.publicHttpUrl("http://example.com"), true);
        check("ftp", Guard.publicHttpUrl("ftp://example.com/a"), false);
        check("file", Guard.publicHttpUrl("file:///sdcard/a"), false);
        check("javascript", Guard.publicHttpUrl("javascript:alert(1)"), false);
        check("localhost", Guard.publicHttpUrl("http://localhost:8080/"), false);
        check("127.0.0.1", Guard.publicHttpUrl("http://127.0.0.1:5000/s"), false);
        check("192.168", Guard.publicHttpUrl("http://192.168.1.1/"), false);
        check("10.x", Guard.publicHttpUrl("http://10.0.0.5/"), false);
        check("172.20", Guard.publicHttpUrl("http://172.20.0.1/"), false);
        check("172.32 es público", Guard.publicHttpUrl("http://172.32.0.1/"), true);
        check("169.254", Guard.publicHttpUrl("http://169.254.169.254/latest"), false);
        check("IPv6 local", Guard.publicHttpUrl("http://[::1]/"), false);
        check("IPv6 mapeada privada", Guard.publicHttpUrl("http://[::ffff:192.168.0.1]/"), false);
        check("número decimal raro", Guard.publicHttpUrl("http://2130706433/"), false);
        check(".local", Guard.publicHttpUrl("http://tele.local/"), false);
        check("URL vacía", Guard.publicHttpUrl(""), false);
        check("sin host", Guard.publicHttpUrl("https:///x"), false);

        // ---- teclas y nombres ----
        check("tecla Fuente", Guard.keyAllowed(178), true);
        check("tecla TV", Guard.keyAllowed(170), true);
        check("tecla Power no", Guard.keyAllowed(26), false);
        check("nombre sin rutas", Guard.safeName("../../etc/passwd").contains("/"), false);
        check("nombre sin punto inicial", Guard.safeName(".oculto").startsWith("."), false);

        System.out.println("GuardTest: " + ok + " correctas, " + fail + " fallidas");
        if (fail > 0) System.exit(1);
    }
}
