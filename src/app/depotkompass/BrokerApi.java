package app.depotkompass;

import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * 0.91: Broker-Verbindungen, NUR LESEN (Bestand + Guthaben) - fuer den Abgleich "Broker gegen App".
 * Adressen sind fest eingebaut, es gibt keine Order-, Auszahlungs- oder Schreib-Aufrufe.
 * Der Schluessel kommt aus dem Tresor (MainActivity.schluessel) und erreicht nie die Oberflaeche;
 * signiert wird hier (Kraken HMAC-SHA512, Binance HMAC-SHA256, Bitunix 2x SHA-256).
 * Antwort: {"broker":"…","teile":{"name":{"status":HTTP,"roh":"Antworttext"}}}
 */
final class BrokerApi {
    private BrokerApi() {}

    static final String[] BROKER = {"trading212", "kraken", "binance", "bitpanda", "alpaca", "bitunix"};

    /** Name im Schluessel-Tresor (nur a-z, wie schluesselSetzen verlangt). */
    static String dienst(String broker) {
        switch (broker) {
            case "trading212": return "brokertrading";
            case "kraken": return "brokerkraken";
            case "binance": return "brokerbinance";
            case "bitpanda": return "brokerbitpanda";
            case "alpaca": return "brokeralpaca";
            case "bitunix": return "brokerbitunix";
            default: return null;
        }
    }

    static String abrufen(String broker, String gespeichert) throws Exception {
        if (gespeichert == null) throw new Exception("kein Schluessel");
        int nl = gespeichert.indexOf('\n');
        String key = (nl < 0 ? gespeichert : gespeichert.substring(0, nl)).trim();
        String secret = nl < 0 ? "" : gespeichert.substring(nl + 1).trim();
        if (key.isEmpty()) throw new Exception("kein Schluessel");
        JSONObject teile = new JSONObject();
        switch (broker) {
            case "trading212": {
                String auth = secret.isEmpty() ? key
                        : "Basic " + Base64.encodeToString((key + ":" + secret).getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
                String b = "https://live.trading212.com/api/v0/equity/";
                teile.put("bestand", get(b + "portfolio", "Authorization", auth));
                teile.put("cash", get(b + "account/cash", "Authorization", auth));
                teile.put("konto", get(b + "account/info", "Authorization", auth));
                break;
            }
            case "kraken": {
                if (secret.isEmpty()) throw new Exception("Private Key fehlt");
                String pfad = "/0/private/Balance";
                String nonce = String.valueOf(System.currentTimeMillis() * 1000L);
                String koerper = "nonce=" + nonce;
                byte[] h = MessageDigest.getInstance("SHA-256").digest((nonce + koerper).getBytes(StandardCharsets.UTF_8));
                Mac mac = Mac.getInstance("HmacSHA512");
                mac.init(new SecretKeySpec(Base64.decode(secret, Base64.NO_WRAP), "HmacSHA512"));
                mac.update(pfad.getBytes(StandardCharsets.UTF_8));
                mac.update(h);
                String sign = Base64.encodeToString(mac.doFinal(), Base64.NO_WRAP);
                teile.put("bestand", post("https://api.kraken.com" + pfad, koerper, "API-Key", key, "API-Sign", sign));
                break;
            }
            case "binance": {
                if (secret.isEmpty()) throw new Exception("Secret Key fehlt");
                String q = "omitZeroBalances=true&recvWindow=10000&timestamp=" + System.currentTimeMillis();
                Mac mac = Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
                byte[] s = mac.doFinal(q.getBytes(StandardCharsets.UTF_8));
                StringBuilder hex = new StringBuilder();
                for (byte x : s) hex.append(String.format("%02x", x));
                teile.put("bestand", get("https://api.binance.com/api/v3/account?" + q + "&signature=" + hex, "X-MBX-APIKEY", key));
                break;
            }
            case "bitpanda": {
                teile.put("bestand", get("https://api.bitpanda.com/v1/asset-wallets", "X-Api-Key", key));
                teile.put("cash", get("https://api.bitpanda.com/v1/fiatwallets", "X-Api-Key", key));
                break;
            }
            case "alpaca": {
                if (secret.isEmpty()) throw new Exception("Secret Key fehlt");
                String b = key.startsWith("PK") ? "https://paper-api.alpaca.markets/v2/" : "https://api.alpaca.markets/v2/";
                teile.put("bestand", get(b + "positions", "APCA-API-KEY-ID", key, "APCA-API-SECRET-KEY", secret));
                teile.put("konto", get(b + "account", "APCA-API-KEY-ID", key, "APCA-API-SECRET-KEY", secret));
                break;
            }
            case "bitunix": {   // 0.131: Konto und offene Positionen (Futures), 0.136 auch geschlossene - nur lesen
                if (secret.isEmpty()) throw new Exception("Secret Key fehlt");
                String b = "https://fapi.bitunix.com/api/v1/futures/";
                teile.put("konto", bitunix(b + "account?marginCoin=USDT", "marginCoinUSDT", key, secret));
                teile.put("positionen", bitunix(b + "position/get_pending_positions", "", key, secret));
                for (int s = 0; s < 10; s++) {   // 0.136: geschlossene Positionen, 100 je Seite, hoechstens 1.000
                    JSONObject h = bitunix(b + "position/get_history_positions?limit=100&skip=" + s * 100, "limit100skip" + s * 100, key, secret);
                    teile.put("historie" + s, h);
                    if (bitunixAnzahl(h) < 100) break;
                }
                break;
            }
            default: throw new Exception("unbekannter Broker");
        }
        return new JSONObject().put("broker", broker).put("teile", teile).toString();
    }

    /** Zahl der Positionen auf einer Seite; bei Fehlern 0, dann ist Schluss. */
    static int bitunixAnzahl(JSONObject h) {
        try { return new JSONObject(h.optString("roh")).getJSONObject("data").getJSONArray("positionList").length(); } catch (Exception e) { return 0; }
    }

    /** Bitunix: sign = SHA256(SHA256(nonce + Zeit + Schluessel + Parameter ohne "=" und "&") + Secret), klein als Hex. */
    private static JSONObject bitunix(String adresse, String parameter, String key, String secret) throws Exception {
        byte[] z = new byte[16];
        new java.security.SecureRandom().nextBytes(z);
        String nonce = hex(z), zeit = String.valueOf(System.currentTimeMillis());
        return get(adresse, "api-key", key, "nonce", nonce, "timestamp", zeit, "sign", bitunixSign(nonce, zeit, key, parameter, secret), "Content-Type", "application/json");
    }

    static String bitunixSign(String nonce, String zeit, String key, String parameter, String secret) throws Exception {
        return sha256(sha256(nonce + zeit + key + parameter) + secret);
    }

    private static String sha256(String t) throws Exception {
        return hex(MessageDigest.getInstance("SHA-256").digest(t.getBytes(StandardCharsets.UTF_8)));
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format(java.util.Locale.ROOT, "%02x", x));
        return s.toString();
    }

    private static JSONObject get(String adresse, String... kopf) throws Exception {
        return senden(adresse, null, kopf);
    }

    private static JSONObject post(String adresse, String koerper, String... kopf) throws Exception {
        return senden(adresse, koerper, kopf);
    }

    private static JSONObject senden(String adresse, String koerper, String[] kopf) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(adresse).openConnection();
        c.setRequestMethod(koerper == null ? "GET" : "POST");
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("Accept", "application/json");
        c.setRequestProperty("User-Agent", "Depot-Kompass");
        for (int i = 0; i + 1 < kopf.length; i += 2) c.setRequestProperty(kopf[i], kopf[i + 1]);
        if (koerper != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            OutputStream o = c.getOutputStream();
            o.write(koerper.getBytes(StandardCharsets.UTF_8));
            o.close();
        }
        int code = c.getResponseCode();
        InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
        String text = "";
        if (in != null) {
            ByteArrayOutputStream p = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) > 0 && p.size() < 2_000_000) p.write(b, 0, n);
            in.close();
            text = p.toString("UTF-8");
        }
        return new JSONObject().put("status", code).put("roh", text);
    }
}
