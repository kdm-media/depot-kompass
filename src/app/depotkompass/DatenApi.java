package app.depotkompass;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * 0.122: eigene Datendienste (Finnhub, Twelve Data, Financial Modeling Prep, Alpha Vantage), NUR LESEN.
 * Adressen sind fest eingebaut, von aussen kommen nur Dienst, Art und Boersenkuerzel - keine Bestaende, keine Betraege.
 * Der Schluessel kommt aus dem Tresor (MainActivity.schluessel) und erreicht nie die Oberflaeche.
 * Antwort: {"dienst":"…","teile":{"name":{"status":HTTP,"roh":"Antworttext"}}}
 */
final class DatenApi {
    private DatenApi() {}

    static String abrufen(String dienst, String art, String sym, String key) throws Exception {
        if (key == null || key.trim().isEmpty()) throw new Exception("kein Schluessel");
        if (sym == null || !sym.matches("[A-Z0-9]{1,10}([.-][A-Z]{1,2})?")) throw new Exception("ungueltiges Kuerzel");
        String k = URLEncoder.encode(key.trim(), "UTF-8");
        JSONObject teile = new JSONObject();
        String da = dienst + ":" + art;
        if ("finnhub:termine".equals(da)) {
            teile.put("termine", get("https://finnhub.io/api/v1/calendar/earnings?from=" + tag(-30) + "&to=" + tag(120) + "&symbol=" + sym + "&token=" + k, key));
        } else if ("finnhub:news".equals(da)) {
            teile.put("news", get("https://finnhub.io/api/v1/company-news?symbol=" + sym + "&from=" + tag(-7) + "&to=" + tag(0) + "&token=" + k, key));
        } else if ("finnhub:kennzahlen".equals(da)) {
            teile.put("kennzahlen", get("https://finnhub.io/api/v1/stock/metric?symbol=" + sym + "&metric=all&token=" + k, key));
        } else if ("twelvedata:kurs".equals(da)) {
            teile.put("kurs", get("https://api.twelvedata.com/quote?symbol=" + sym + "&apikey=" + k, key));
        } else if ("fmp:bilanz".equals(da)) {
            String b = "https://financialmodelingprep.com/stable/";
            teile.put("guv", get(b + "income-statement?symbol=" + sym + "&limit=4&apikey=" + k, key));
            teile.put("bilanz", get(b + "balance-sheet-statement?symbol=" + sym + "&limit=1&apikey=" + k, key));
        } else if ("alphavantage:kennzahlen".equals(da)) {
            teile.put("kennzahlen", get("https://www.alphavantage.co/query?function=OVERVIEW&symbol=" + sym + "&apikey=" + k, key));
        } else throw new Exception("unbekannter Dienst");
        return new JSONObject().put("dienst", dienst).put("teile", teile).toString();
    }

    private static String tag(int plus) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(System.currentTimeMillis() + plus * 86400000L));
    }

    private static JSONObject get(String adresse, String key) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(adresse).openConnection();
        c.setInstanceFollowRedirects(false);        // der Schluessel steht in der Adresse - nie an eine andere Adresse weitergeben
        c.setRequestMethod("GET");
        c.setConnectTimeout(15000);
        c.setReadTimeout(25000);
        c.setRequestProperty("Accept", "application/json");
        c.setRequestProperty("User-Agent", "Depot-Kompass");
        int code = c.getResponseCode();
        InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
        String text = "";
        if (in != null) {
            ByteArrayOutputStream p = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) > 0 && p.size() < 2_000_000) p.write(b, 0, n);
            in.close();
            text = new String(p.toByteArray(), StandardCharsets.UTF_8);
        }
        // manche Dienste wiederholen den Schluessel in der Fehlermeldung
        return new JSONObject().put("status", code).put("roh", text.replace(key.trim(), "***"));
    }
}
