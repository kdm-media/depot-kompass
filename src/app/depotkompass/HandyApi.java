package app.depotkompass;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * 0.134: Verbindung zur eigenen Desktop-App im Heimnetz.
 *
 * Der Inhalt ist immer mit AES-256-GCM verschluesselt (Schluessel aus dem Handy-Schluessel der Desktop-App,
 * er selbst wird nie uebertragen). Deshalb reicht hier eine einfache Netzverbindung, und die strenge Regel
 * in res/xml/netz.xml (alles andere nur https) bleibt unveraendert. Nur Adressen im eigenen Netz.
 */
final class HandyApi {
    static final int GRENZE = 40000000;

    private HandyApi() { }

    /** http(s)://name[:port] ohne Pfad, sonst null. */
    static String adresseSauber(String roh) {
        if (roh == null) return null;
        String a = roh.trim();
        while (a.endsWith("/")) a = a.substring(0, a.length() - 1);
        if (!a.matches("(?i)https?://.*")) a = "http://" + a;
        try {
            URI u = new URI(a);
            String h = u.getHost();
            if (h == null || u.getUserInfo() != null || u.getQuery() != null || u.getFragment() != null) return null;
            if (u.getPath() != null && !u.getPath().isEmpty()) return null;
            int p = u.getPort();
            if (p == 0 || p > 65535) return null;
            return u.getScheme().toLowerCase(java.util.Locale.ROOT) + "://" + h + (p > 0 ? ":" + p : "");
        } catch (Exception e) {
            return null;
        }
    }

    static boolean schluesselGueltig(String k) { return k != null && k.matches("[a-f0-9]{32}"); }

    static boolean eigenesNetz(InetAddress a) {
        if (a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress()) return true;
        byte[] b = a.getAddress();
        return b.length == 16 && (b[0] & 0xfe) == 0xfc;               // fd00::/8 (ULA)
    }

    private static byte[] aes(String k) throws Exception {
        return MessageDigest.getInstance("SHA-256").digest(("dk-handy-1|" + k).getBytes(StandardCharsets.UTF_8));
    }

    private static byte[] gcm(int modus, String k, byte[] iv, byte[] daten, int ab, byte[] dazu) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(modus, new SecretKeySpec(aes(k), "AES"), new GCMParameterSpec(128, iv));
        c.updateAAD(dazu);
        return c.doFinal(daten, ab, daten.length - ab);
    }

    /** Eine Anfrage; Antwort als JSON-Text. Fehlertexte sind fuer die Oberflaeche gedacht (ohne Adresse). */
    static String abrufen(String adresse, String schluessel, String anfrage) throws Exception {
        String a = adresseSauber(adresse);
        if (a == null) throw new Exception("Adresse nicht lesbar");
        if (!schluesselGueltig(schluessel)) throw new Exception("Handy-Schl\u00fcssel fehlt oder ist unvollst\u00e4ndig");
        JSONObject j = new JSONObject(anfrage);
        j.put("zeit", System.currentTimeMillis());
        byte[] iv = new byte[12];
        new SecureRandom().nextBytes(iv);
        byte[] ct = gcm(Cipher.ENCRYPT_MODE, schluessel, iv, j.toString().getBytes(StandardCharsets.UTF_8), 0, "dk-anfrage".getBytes(StandardCharsets.UTF_8));
        byte[] weg = Arrays.copyOf(iv, 12 + ct.length);
        System.arraycopy(ct, 0, weg, 12, ct.length);
        if (weg.length > GRENZE) throw new Exception("Daten zu gro\u00df");
        byte[] her;
        try {
            her = a.startsWith("https:") ? senden443(a, weg) : senden(a, weg);
        } catch (IOException e) {
            throw new Exception("keine Antwort. Ist das Handy im selben WLAN und l\u00e4uft die Desktop-App?");
        }
        if (her.length < 28) throw new Exception("Antwort der Desktop-App nicht lesbar");
        byte[] bind = Arrays.copyOf("dk-antwort".getBytes(StandardCharsets.UTF_8), 22);
        System.arraycopy(iv, 0, bind, 10, 12);
        try {
            return new String(gcm(Cipher.DECRYPT_MODE, schluessel, Arrays.copyOf(her, 12), her, 12, bind), StandardCharsets.UTF_8);
        } catch (java.security.GeneralSecurityException e) {
            throw new Exception("Antwort der Desktop-App passt nicht zum Schl\u00fcssel");
        }
    }

    private static InetAddress ziel(String host) throws Exception {
        InetAddress ip = InetAddress.getByName(host.replaceAll("[\\[\\]]", ""));
        if (!eigenesNetz(ip)) throw new Exception("Nur Adressen im eigenen Netz erlaubt");
        return ip;
    }

    private static byte[] senden(String a, byte[] weg) throws Exception {
        URI u = new URI(a);
        InetAddress ip = ziel(u.getHost());
        int port = u.getPort() > 0 ? u.getPort() : 80;
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(ip, port), 6000);
            s.setSoTimeout(20000);
            OutputStream o = s.getOutputStream();
            o.write(("POST /api/extern/handy HTTP/1.0\r\nHost: " + u.getHost() + ":" + port
                    + "\r\nContent-Type: application/octet-stream\r\nContent-Length: " + weg.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            o.write(weg);
            o.flush();
            byte[] alles = lesen(s.getInputStream());
            int k = -1;
            for (int i = 0; i + 3 < alles.length && i < 16384; i++)
                if (alles[i] == 13 && alles[i + 1] == 10 && alles[i + 2] == 13 && alles[i + 3] == 10) { k = i + 4; break; }
            String kopf = k < 0 ? "" : new String(alles, 0, k, StandardCharsets.ISO_8859_1);
            if (!kopf.matches("(?s)HTTP/1\\.[01] \\d{3}.*")) throw new Exception("Unter dieser Adresse antwortet keine Desktop-App");
            pruefen(Integer.parseInt(kopf.substring(9, 12)));
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?im)^content-length:\\s*(\\d{1,9})\\s*$").matcher(kopf);
            if (m.find() && Integer.parseInt(m.group(1)) != alles.length - k) throw new IOException("unvollstaendig");
            return Arrays.copyOfRange(alles, k, alles.length);
        }
    }

    private static byte[] senden443(String a, byte[] weg) throws Exception {
        ziel(new URI(a).getHost());
        HttpURLConnection c = (HttpURLConnection) new URL(a + "/api/extern/handy").openConnection();
        try {
            c.setConnectTimeout(6000);
            c.setReadTimeout(20000);
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/octet-stream");
            c.setFixedLengthStreamingMode(weg.length);
            try (OutputStream o = c.getOutputStream()) { o.write(weg); }
            pruefen(c.getResponseCode());
            try (InputStream in = c.getInputStream()) { return lesen(in); }
        } finally {
            c.disconnect();
        }
    }

    private static void pruefen(int code) throws Exception {
        if (code == 200) return;
        if (code == 401) throw new Exception("Handy-Schl\u00fcssel falsch oder neu erzeugt. Bitte am Desktop neu kopieren");
        if (code == 404 || code == 403) throw new Exception("Diese Desktop-App kennt die Handy-Verbindung noch nicht (ab 0.135)");
        throw new Exception("Desktop-App meldet Fehler " + code);
    }

    private static byte[] lesen(InputStream in) throws IOException {
        ByteArrayOutputStream p = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        int n;
        while ((n = in.read(b)) > 0) {
            p.write(b, 0, n);
            if (p.size() > GRENZE + 20000) throw new IOException("zu gross");
        }
        return p.toByteArray();
    }
}
