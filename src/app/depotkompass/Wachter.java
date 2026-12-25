package app.depotkompass;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.os.Handler;
import android.os.Looper;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Benachrichtigungen (ab 0.46, nur fuer Online-Nutzer, ab Werk aus).
 *
 * Android selbst startet diesen Dienst alle paar Stunden (JobScheduler, nur mit Netz) - kein Server,
 * keine Google-Dienste, kein Push von aussen. Er prueft nur die Werte aus wachter.bin:
 *  - Kursbewegung seit dem Vortag ueber der eingestellten Schwelle (Yahoo, oeffentlicher Kurs),
 *  - Earnings-Termin heute oder morgen (Termine aus der App, ohne Abruf),
 *  - neue Schlagzeilen seit der letzten Pruefung (Google News RSS, Suche nach dem Namen),
 *  - (0.64) Earnings-Ergebnis, sobald die Zahlen da sind (Yahoo earningsHistory: EPS Ist gegen Erwartung),
 *  - (0.64) Kursbewegung seit der letzten Pruefung.
 * 0.64: Jede Meldung landet zusaetzlich im Verlauf (verlauf.bin, gleicher Keystore-Schluessel, max. 300 Eintraege / 90 Tage).
 * wachter.bin enthaelt nur Namen, Ticker, Termine und Texte - verschluesselt mit einem eigenen
 * Android-Keystore-Schluessel (verlaesst das Geraet nie). Keine Betraege, Stueckzahlen oder Konten.
 */
public class Wachter extends JobService {
    static final int JOB_ID = 4711;
    static final int JOB_KURZ = 4712;   // 0.102: zweite ID fuer Einzel-Laeufe unter 15 Min.

    /** 0.102: einzelner Lauf in ms (fuer 1/5 Min.). Spaetestens nach dem doppelten Abstand startet er auch ohne Netz-Bestaetigung. */
    static JobInfo einzeln(Context c, int id, long ms) {
        return new JobInfo.Builder(id, new ComponentName(c, Wachter.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setMinimumLatency(ms)
                .setOverrideDeadline(ms * 2)
                .build();
    }

    private static final java.util.concurrent.atomic.AtomicBoolean PRUEFT = new java.util.concurrent.atomic.AtomicBoolean(false);

    /** 0.102: beim Start eines Laufs den naechsten planen (andere ID als der gerade laufende Job, der dabei nicht abgebrochen wird).
     *  Zwei Ketten heilen sich selbst: geplant wird nur, wenn die andere ID noch frei ist. */
    private void naechsterKurz(int jetzt) {
        try {
            SharedPreferences e = getSharedPreferences("einstellungen", MODE_PRIVATE);
            int minuten = e.getInt("wachterMinuten", 60);
            if (minuten >= 15 || e.getBoolean("netzAus", false) || !datei(this).isFile()) return;
            JobScheduler js = (JobScheduler) getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (js == null) return;
            int naechste = jetzt == JOB_ID ? JOB_KURZ : JOB_ID;
            for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == naechste) return;   // schon geplant (z. B. von setzen())
            js.schedule(einzeln(this, naechste, minuten * 60000L));
        } catch (Exception ex) { Protokoll.fehler(this, "Wächter: nächste Prüfung planen", ex); }
    }
    static final String KANAL = "depotkompass-hinweise";
    /** 0.80: eigene Alarm-Toene res/raw/ton_1..26 (0.139: ab 9, 0.141: ab 16 dieselben wie im Chart Analyst) - je Ton ein eigener Kanal (unter Android haengt der Ton am Kanal). */
    static final int TOENE = 26;
    /** 0.139: „kein Ton“ ausdruecklich gewaehlt - Benachrichtigung und Vibration bleiben. */
    static final int TON_AUS = 99;

    /** 0.87 (Bugliste 12): Kurs fuer die Meldung - unter 1 € so viele Stellen, dass 4 gueltige Ziffern sichtbar sind (SHIB nicht 0,00 €). */
    /** 0.111: Dollar-Betrag wie kursText, mit $ */
    static String usdText(Locale ort, double usd) {
        double b = Math.abs(usd);
        int st = b >= 1 || b == 0 ? 2 : Math.min(10, Math.max(2, 3 - (int) Math.floor(Math.log10(b))));
        return String.format(ort, "%,." + st + "f $", usd);
    }

    static String kursText(Locale ort, double eur) {
        double b = Math.abs(eur);
        int st = b >= 1 || b == 0 ? 2 : Math.min(10, Math.max(2, 3 - (int) Math.floor(Math.log10(b))));
        return String.format(ort, "%,." + st + "f €", eur);
    }

    static Uri tonUri(Context c, int ton) {
        int res = ton >= 1 && ton <= TOENE ? c.getResources().getIdentifier("ton_" + ton, "raw", c.getPackageName()) : 0;
        return res == 0 ? null : Uri.parse("android.resource://" + c.getPackageName() + "/raw/ton_" + ton);   // 0.87: Name statt ID (Bugliste 15)
    }

    /** Kanal fuer einen Ton anlegen (einmal) und seine Kennung liefern; ohne Ton der normale Kanal. */
    static String kanalFuer(Context c, NotificationManager nm, String kanalName, String tonName, int ton) {
        Uri u = tonUri(c, ton);
        if (u == null) return KANAL;
        String id = KANAL + "-klang" + ton;                                 // 0.87: neue Kennung (Ton per Name)
        if (nm.getNotificationChannel(KANAL + "-ton" + ton) != null) nm.deleteNotificationChannel(KANAL + "-ton" + ton);
        if (nm.getNotificationChannel(id) == null) {
            NotificationChannel ch = new NotificationChannel(id, (kanalName == null || kanalName.isEmpty() ? "Depot-Kompass" : kanalName) + " · " + ton
                    + (tonName == null || tonName.isEmpty() ? "" : " " + tonName), NotificationManager.IMPORTANCE_DEFAULT);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            ch.setSound(u, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            nm.createNotificationChannel(ch);
        }
        return id;
    }

    // ------------------------------------------------------------ 0.101: Alarm-Einstellungen (Lautstaerke, Vibration, eigene Toene)
    /** Eigene Toene (MP3 usw.): Nummern 101..105, Datei files/toene/eigen_<nr> - bleibt nur auf dem Handy. */
    static final int EIGEN_VON = 101, EIGEN_BIS = 105;
    static final long EIGEN_MAX_BYTES = 8L * 1024 * 1024;   // 0.102: 8 MB (WAV, ca. 45 s in CD-Qualitaet)
    static File eigeneDatei(Context c, int nr) {
        if (nr < EIGEN_VON || nr > EIGEN_BIS) return null;
        File f = new File(new File(c.getFilesDir(), "toene"), "eigen_" + nr);
        return f.isFile() ? f : null;
    }
    static boolean tonGueltig(Context c, int nr) { return (nr >= 1 && nr <= TOENE) || eigeneDatei(c, nr) != null; }

    static String vibrationArt(String v) { return "aus".equals(v) || "leicht".equals(v) || "stark".equals(v) ? v : "normal"; }
    static long[] vibrationMuster(String v) {
        switch (vibrationArt(v)) {
            case "leicht": return new long[]{0, 120};
            case "stark": return new long[]{0, 600, 150, 600, 150, 800};
            case "aus": return null;
            default: return new long[]{0, 300, 150, 300};
        }
    }
    static int[] vibrationStaerke(String v) {
        switch (vibrationArt(v)) {
            case "leicht": return new int[]{0, 80};
            case "stark": return new int[]{0, 255, 0, 255, 0, 255};
            default: return new int[]{0, 170, 0, 170};
        }
    }

    /** Stiller Kanal fuer Alarme - den Ton spielt die App selbst (Lautstaerke, eigene Toene); die Vibration haengt am Kanal
     *  (je Staerke ein Kanal, weil Android Kanaele nach dem Anlegen nicht mehr aendern laesst). Alte Ton-Kanaele (0.80-0.100) weg. */
    static String alarmKanal(NotificationManager nm, String kanalName, String vib) {
        String v = vibrationArt(vib), id = KANAL + "-alarm-" + v;
        if (nm.getNotificationChannel(id) == null) {
            for (int i = 1; i <= TOENE; i++) {
                if (nm.getNotificationChannel(KANAL + "-klang" + i) != null) nm.deleteNotificationChannel(KANAL + "-klang" + i);
                if (nm.getNotificationChannel(KANAL + "-ton" + i) != null) nm.deleteNotificationChannel(KANAL + "-ton" + i);
            }
            String vt = "aus".equals(v) ? "ohne Vibration" : "leicht".equals(v) ? "Vibration leicht" : "stark".equals(v) ? "Vibration stark" : "Vibration normal";
            NotificationChannel ch = new NotificationChannel(id, (kanalName == null || kanalName.isEmpty() ? "Depot-Kompass" : kanalName) + " · Alarme · " + vt,
                    NotificationManager.IMPORTANCE_DEFAULT);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            ch.setSound(null, null);
            long[] m = vibrationMuster(v);
            ch.enableVibration(m != null);
            if (m != null) ch.setVibrationPattern(m);
            nm.createNotificationChannel(ch);
        }
        return id;
    }

    /** Alarm-Ton abspielen (hoechstens 10 s). laut 0..100 = Anteil der Benachrichtigungs-Lautstaerke des Handys.
     *  pruefen=true: Lautlos-Modus, Vibrieren und "Nicht stoeren" gelten (kein Ton). */
    private static MediaPlayer spieler;
    static void abspielen(Context c, int ton, int laut, boolean pruefen) { abspielen(c, ton, laut, pruefen, false, null); }

    /** 0.141: Ansage nach dem Ton („Bitcoin steigt“), Datei res/raw/st_<de|en>_<btc|…|kurs>_<hoch|runter|tp|sl>.mp3. Selbst erzeugt, kein Netz. */
    static Uri stimmeUri(Context c, String st) {
        if (st == null || !st.matches("st_(de|en)_[a-z]{2,8}_[a-z]{2,8}")) return null;
        return c.getResources().getIdentifier(st, "raw", c.getPackageName()) == 0 ? null : Uri.parse("android.resource://" + c.getPackageName() + "/raw/" + st);
    }
    /** true, solange nach dem laufenden Ton noch etwas kommt (Ansage oder Schleife) - so lange bleibt der Hintergrund-Lauf offen. */
    private static boolean folgtNoch;

    /** 0.102 (Wunsch 10.12.): Alarm-Ton in Schleife, bis der Alarm weggeklickt/geoeffnet wird - hoechstens 5 Minuten. */
    static final long SCHLEIFE_MAX_MS = 5 * 60000L;
    static synchronized boolean schleifeLaeuft() { return folgtNoch || (spieler != null && spieler.isLooping()); }
    /** Ton sofort aus (Knopf „Alarm aus“, Wegwischen, App geoeffnet). */
    static synchronized void stille() {
        folgtNoch = false;
        if (spieler != null) { try { spieler.release(); } catch (Exception ignored) { } spieler = null; }
    }

    static synchronized void abspielen(final Context c, final int ton, final int laut, final boolean pruefen, final boolean schleife, String ansage) {
        final Uri rede = stimmeUri(c, ansage);   // mit Ansage: Ton einmal, dann die Stimme, danach (falls gewuenscht) der Ton in Schleife
        folgtNoch = false;
        try {
            if (laut <= 0) return;
            if (pruefen) {
                AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
                if (am != null && am.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) return;
                NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
                int f = nm != null ? nm.getCurrentInterruptionFilter() : NotificationManager.INTERRUPTION_FILTER_ALL;
                if (f != NotificationManager.INTERRUPTION_FILTER_ALL && f != NotificationManager.INTERRUPTION_FILTER_UNKNOWN) return;
            }
            if (spieler != null) { try { spieler.release(); } catch (Exception ignored) { } spieler = null; }
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            File eigen = eigeneDatei(c, ton);
            if (eigen != null) mp.setDataSource(eigen.getAbsolutePath());
            else {
                Uri u = tonUri(c, ton);
                if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                if (u == null) { mp.release(); return; }
                mp.setDataSource(c, u);
            }
            float v = Math.max(0, Math.min(100, laut)) / 100f;
            mp.setVolume(v, v);
            mp.prepare();
            final MediaPlayer fest = mp;
            if (schleife && rede == null) mp.setLooping(true);
            else mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override public void onCompletion(MediaPlayer m) { if (rede == null) freigeben(m); else ansagen(c, rede, fest, ton, laut, pruefen, schleife); }
            });
            mp.start();
            spieler = mp;
            folgtNoch = rede != null;
            new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
                @Override public void run() { if (rede == null) freigeben(fest); else ansagen(c, rede, fest, ton, laut, pruefen, schleife); }
            }, schleife && rede == null ? SCHLEIFE_MAX_MS : 10000);
        } catch (Exception e) { Protokoll.fehler(c, "Alarm-Ton", e); }
    }
    /** 0.141: Der Ton (davor) ist fertig: jetzt die Stimme. Wurde inzwischen „Alarm aus“ gedrueckt oder kam ein neuer Alarm, passiert nichts. */
    private static synchronized void ansagen(final Context c, Uri rede, MediaPlayer davor, final int ton, final int laut, final boolean pruefen, final boolean schleife) {
        if (spieler != davor) return;
        freigeben(davor);
        MediaPlayer mp = new MediaPlayer();
        try {
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            mp.setDataSource(c, rede);
            float v = Math.max(0, Math.min(100, laut)) / 100f;
            mp.setVolume(v, v);
            mp.prepare();
            final MediaPlayer fest = mp;
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override public void onCompletion(MediaPlayer m) { nachAnsage(c, fest, ton, laut, pruefen, schleife); }
            });
            mp.start();
            spieler = mp;
            new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
                @Override public void run() { nachAnsage(c, fest, ton, laut, pruefen, schleife); }
            }, 6000);
        } catch (Exception e) {
            Protokoll.fehler(c, "Alarm-Ansage", e);
            spieler = mp; nachAnsage(c, mp, ton, laut, pruefen, schleife);
        }
    }
    private static synchronized void nachAnsage(Context c, MediaPlayer rede, int ton, int laut, boolean pruefen, boolean schleife) {
        if (spieler != rede) return;
        folgtNoch = false; freigeben(rede);
        if (schleife) abspielen(c, ton, laut, pruefen, true, null);
    }
    static synchronized void freigeben(MediaPlayer m) {
        try { m.release(); } catch (Exception ignored) { }
        if (spieler == m) spieler = null;
    }

    /** Vibration zum Ausprobieren (App im Vordergrund). */
    static void vibrationProbe(Context c, String vib) {
        long[] m = vibrationMuster(vib);
        if (m == null) return;
        try {
            android.os.Vibrator vb = (android.os.Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            if (vb == null || !vb.hasVibrator()) return;
            if (vb.hasAmplitudeControl()) vb.vibrate(android.os.VibrationEffect.createWaveform(m, vibrationStaerke(vib), -1));
            else vb.vibrate(android.os.VibrationEffect.createWaveform(m, -1));
        } catch (Exception e) { Protokoll.fehler(c, "Vibration", e); }
    }
    private static final String ALIAS = "depotkompass-wachter";
    private volatile Thread lauf;

    // ------------------------------------------------------------ Steuerung aus der App
    static File datei(Context c) { return new File(c.getFilesDir(), "wachter.bin"); }

    /** Liste speichern (verschluesselt) und Pruefung planen; leer = aus und Liste loeschen. */
    static boolean setzen(Context c, String json) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (json == null || json.trim().isEmpty()) {
            if (js != null) { js.cancel(JOB_ID); js.cancel(JOB_KURZ); }
            datei(c).delete();
            return true;
        }
        letzterFehler = "";
        try {
            JSONObject k = new JSONObject(json);
            try {
                schreiben(datei(c), json);
            } catch (Exception e1) {
                Protokoll.fehler(c, "Wächter: Schreiben (1. Versuch)", e1);
                // 0.58: Schluessel im Android-Keystore kaputt/ungueltig (z. B. nach Wiederherstellung) -> einmal neu anlegen
                KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
                ks.load(null);
                ks.deleteEntry(ALIAS);
                schreiben(datei(c), json);
            }
            // 0.102 (Wunsch 10.12.): Abstand in Minuten (1 .. 1440). Ab 15 Min. wiederholt Android den Job selbst;
            // darunter (1 oder 5 Min.) plant jeder Lauf den naechsten einzeln - abwechselnd JOB_ID/JOB_KURZ, damit der
            // laufende Job beim Einplanen nicht abgebrochen wird.
            int minuten = Math.max(1, Math.min(1440, k.optInt("minuten", Math.max(1, Math.min(24, k.optInt("stunden", 12))) * 60)));
            c.getSharedPreferences("einstellungen", Context.MODE_PRIVATE).edit().putInt("wachterMinuten", minuten).apply();
            if (js != null) {
                // 0.59: nur neu einplanen, wenn noch nicht (oder mit anderem Abstand) geplant - Android begrenzt,
                // wie oft eine App schedule() aufrufen darf; nach "Aktualisieren" wurde bei jedem Speichern neu geplant.
                long ms = minuten * 60000L;
                JobInfo da = null;
                for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == JOB_ID || j.getId() == JOB_KURZ) da = j;
                boolean kurz = minuten < 15;
                boolean passt = da != null && (kurz ? !da.isPeriodic() && da.getMinLatencyMillis() == ms : da.isPeriodic() && da.getIntervalMillis() == ms && da.getId() == JOB_ID);
                if (!passt) {
                    js.cancel(JOB_KURZ);
                    int r = js.schedule(kurz ? einzeln(c, JOB_ID, ms) : new JobInfo.Builder(JOB_ID, new ComponentName(c, Wachter.class))
                            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                            .setPeriodic(ms)
                            .build());
                    if (r != JobScheduler.RESULT_SUCCESS) {
                        letzterFehler = "JobScheduler hat die Hintergrund-Prüfung abgelehnt (RESULT_FAILURE)";
                        Protokoll.schreiben(c, "Wächter", letzterFehler + " · " + Protokoll.geraet());
                        return false;
                    }
                }
            }
            return true;
        } catch (Exception e) {
            letzterFehler = e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
            Protokoll.fehler(c, "Wächter: Einrichten fehlgeschlagen", e);
            return false;
        }
    }

    /** 0.58: Grund des letzten Fehlschlags (fuer die Meldung in der App). */
    static volatile String letzterFehler = "";

    static boolean geplant(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return false;
        for (JobInfo j : js.getAllPendingJobs()) if (j.getId() == JOB_ID || j.getId() == JOB_KURZ) return true;
        return false;
    }

    static boolean erlaubt(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && (Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled());
    }

    /** 0.63: neutraler Text fuer den Sperrbildschirm (Sprache aus der App, siehe pruefen()). */
    static volatile String sperrText = "Neuer Hinweis – zum Ansehen entsperren";

    /** Beispiel-Hinweis sofort zeigen (Knopf "Test-Benachrichtigung"). */
    static void zeigen(Context c, String kanalName, String titel, String text, int nr) { zeigen(c, kanalName, titel, text, nr, 0, null); }

    static void zeigen(Context c, String kanalName, String titel, String text, int nr, int ton, String tonName) { zeigen(c, kanalName, titel, text, nr, ton, tonName, null, null); }

    /** klang != null: Alarm - stiller Kanal mit Vibration, Ton spielt die App selbst. ziel: was die App beim Antippen oeffnet (0.101). */
    static void zeigen(Context c, String kanalName, String titel, String text, int nr, int ton, String tonName, JSONObject klang, String ziel) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(KANAL, kanalName == null || kanalName.isEmpty() ? "Depot-Kompass" : kanalName,
                    NotificationManager.IMPORTANCE_DEFAULT);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);   // 0.63: Inhalt nicht auf dem Sperrbildschirm
            nm.createNotificationChannel(ch);
        }
        Intent oeffnen = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (ziel != null && !ziel.isEmpty()) oeffnen.putExtra("dk_ziel", ziel);
        PendingIntent pi = PendingIntent.getActivity(c, ziel != null ? nr : 0, oeffnen, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        String kanalId = klang != null ? alarmKanal(nm, kanalName, klang.optString("vibration", "normal"))
                : Build.VERSION.SDK_INT >= 26 ? kanalFuer(c, nm, kanalName, tonName, ton) : KANAL;
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, kanalId) : new Notification.Builder(c);
        b.setSmallIcon(c.getApplicationInfo().icon).setContentTitle(titel).setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text)).setContentIntent(pi).setAutoCancel(true);
        // 0.63 (Sicherheit): auf dem Sperrbildschirm nur ein neutraler Hinweis - keine Werte, Kurse oder Namen
        if (Build.VERSION.SDK_INT >= 21) {
            Notification.Builder offen = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, kanalId) : new Notification.Builder(c);
            offen.setSmallIcon(c.getApplicationInfo().icon).setContentTitle("Depot-Kompass").setContentText(sperrText);
            b.setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(offen.build());
        }
        boolean schleife = klang != null && klang.optBoolean("wiederholen", false);
        if (schleife) {
            // 0.102: Wegwischen oder „Alarm aus“ stoppt die Schleife (AlarmAus), Antippen oeffnet die App (stoppt dort)
            Intent aus = new Intent(c, AlarmAus.class).putExtra("nr", nr);
            int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent piAus = PendingIntent.getBroadcast(c, nr, aus, fl);
            b.setDeleteIntent(piAus);
            b.addAction(c.getApplicationInfo().icon, klang.optString("ausText", "Alarm aus"), piAus);
        }
        nm.notify(nr, b.build());
        if (klang != null && ton != TON_AUS) {
            int t = tonGueltig(c, ton) ? ton : klang.optInt("standardTon", 0);
            abspielen(c, tonGueltig(c, t) ? t : 0, klang.optInt("lautstaerke", 80), true, schleife, klang.optString("ansage", ""));
        }
    }

    // ------------------------------------------------------------ 0.64: Verlauf + Pruefprotokoll
    static File verlaufDatei(Context c) { return new File(c.getFilesDir(), "verlauf.bin"); }
    private static final Object VERLAUF_SPERRE = new Object();

    /** Verlauf lesen: {"eintraege":[{"t":ms,"art":"alarm|kurs|lauf|earnings|ergebnis|news","titel","text"}], "laeufe":[{"t","werte","meldungen","fehler"}]} */
    static String verlaufLesen(Context c) {
        synchronized (VERLAUF_SPERRE) {
            try {
                File f = verlaufDatei(c);
                if (!f.isFile()) return "{\"eintraege\":[],\"laeufe\":[]}";
                return lesenDatei(f);
            } catch (Exception e) {
                return "{\"eintraege\":[],\"laeufe\":[]}";
            }
        }
    }

    static void verlaufLeeren(Context c) { synchronized (VERLAUF_SPERRE) { verlaufDatei(c).delete(); } }

    /** Eintrag oder Lauf anhaengen; aelter als 90 Tage bzw. mehr als 300/60 Eintraege fallen raus. */
    private static void verlaufMerken(Context c, JSONObject eintrag, JSONObject lauf) {
        synchronized (VERLAUF_SPERRE) {
            try {
                JSONObject v = new JSONObject(verlaufLesen(c));
                long grenze = System.currentTimeMillis() - 90L * 86400000L;
                JSONArray alt = v.optJSONArray("eintraege"), neu = new JSONArray();
                if (eintrag != null) neu.put(eintrag);
                for (int i = 0; alt != null && i < alt.length() && neu.length() < 300; i++) {
                    JSONObject e = alt.optJSONObject(i);
                    if (e != null && e.optLong("t") >= grenze) neu.put(e);
                }
                JSONArray altL = v.optJSONArray("laeufe"), neuL = new JSONArray();
                if (lauf != null) neuL.put(lauf);
                for (int i = 0; altL != null && i < altL.length() && neuL.length() < 60; i++) neuL.put(altL.opt(i));
                v.put("eintraege", neu).put("laeufe", neuL);
                schreiben(verlaufDatei(c), v.toString());
            } catch (Exception e) {
                Protokoll.fehler(c, "Wächter: Verlauf", e);
            }
        }
    }

    private int gemeldetLauf = 0;

    /** 0.107: Zwischenstufe eines Stufen-Alarms - Alarm-Ton einmal statt in Schleife. */
    private boolean stufeEinmal = false;
    /** 0.141: Ansage des gerade gemeldeten Alarms, leer = keine. */
    private String ansageLauf = "";
    private JSONObject mitAnsage(JSONObject k) {
        if (ansageLauf.isEmpty()) return k;
        try { return new JSONObject(k.toString()).put("ansage", ansageLauf); } catch (Exception e) { return k; }
    }
    private JSONObject einmalKlang() {
        try { return new JSONObject(klangLauf.toString()).put("wiederholen", false); } catch (Exception e) { return klangLauf; }
    }

    /** 0.107: Stufen des Stufen-Alarms als Abstand in % vom Ziel (absteigend, letzte = 0 = Ziel) - gleiche Regel wie stufenListe() in extras.js. */
    static double[] stufenListe(JSONObject a) {
        double z = a.optDouble("ziel", 0), s = a.optDouble("start", 0), g = a.optDouble("grob", 0), f = a.optDouble("fein", 0), fa = a.optDouble("feinAb", 0);
        if (!(z > 0 && s > 0 && s != z && g > 0 && f > 0)) return null;
        double r = Math.signum(s - z), dS = (s - z) / z * 100 * r;
        double dF = Math.min(Math.max(fa > 0 ? (fa - z) / z * 100 * r : 0, 0), dS);
        java.util.ArrayList<Double> l = new java.util.ArrayList<>();
        for (int i = 0; l.size() < 200; i++) { double d = Math.round((dS - i * g) * 1e6) / 1e6; if (d <= dF + g * 0.25) break; l.add(d); }
        for (int i = 0; l.size() < 400; i++) { double d = Math.round((dF - i * f) * 1e6) / 1e6; if (d <= f * 0.25) break; l.add(d); }
        l.add(0.0);
        double[] e = new double[l.size()];
        for (int i = 0; i < e.length; i++) e[i] = l.get(i);
        return e;
    }

    /** Benachrichtigung zeigen und im Verlauf merken. */
    private void melden(String art, String kanal, String titel, String text, int nr) { melden(art, kanal, titel, text, nr, 0, null, null); }
    private void melden(String art, String kanal, String titel, String text, int nr, int ton, String tonName) { melden(art, kanal, titel, text, nr, ton, tonName, null); }
    /** 0.101: Klang-Einstellungen dieses Laufs (Lautstaerke, Vibration, Standard-Ton) - gelten fuer Alarme. */
    private JSONObject klangLauf = new JSONObject();

    /** 0.80: Meldungen mit eigenem Ton nacheinander (ca. 2 s Abstand), damit jeder Ton hoerbar bleibt. */
    private long letzterTon = 0;
    private void melden(String art, String kanal, String titel, String text, int nr, int ton, String tonName, String ziel) {
        boolean alarm = "alarm".equals(art);
        if (ton > 0 || alarm) {
            long warten = letzterTon + 2000 - System.currentTimeMillis();
            if (warten > 0) { try { Thread.sleep(Math.min(warten, 5000)); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); } }
            letzterTon = System.currentTimeMillis() + (alarm && !ansageLauf.isEmpty() ? 2500 : 0);   // 0.141: die Ansage ausreden lassen
        }
        zeigen(this, kanal, titel, text, nr, ton, tonName, alarm ? mitAnsage(stufeEinmal ? einmalKlang() : klangLauf) : null, ziel);
        gemeldetLauf++;
        try { verlaufMerken(this, new JSONObject().put("t", System.currentTimeMillis()).put("art", art).put("titel", titel).put("text", text), null); }
        catch (Exception ignored) { }
    }

    // ------------------------------------------------------------ Hintergrund-Pruefung
    @Override
    public boolean onStartJob(final JobParameters p) {
        naechsterKurz(p.getJobId());   // 0.102: bei 1/5 Min. den naechsten Lauf gleich einplanen (andere ID, fester Takt)
        lauf = new Thread(new Runnable() {
            @Override
            public void run() {
                if (!PRUEFT.compareAndSet(false, true)) { jobFinished(p, false); return; }   // 0.102: vorige Pruefung laeuft noch
                try { pruefen(); } catch (Exception e) { Protokoll.fehler(Wachter.this, "Wächter: Hintergrund-Prüfung", e); }
                finally { PRUEFT.set(false); }
                // 0.102: Job offen halten, solange der Alarm-Ton in Schleife laeuft (sonst kann Android den Prozess beenden)
                long bis = System.currentTimeMillis() + SCHLEIFE_MAX_MS;
                while (schleifeLaeuft() && System.currentTimeMillis() < bis && !Thread.currentThread().isInterrupted()) {
                    try { Thread.sleep(500); } catch (InterruptedException ie) { break; }
                }
                jobFinished(p, false);
            }
        });
        lauf.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        stille();   // 0.102
        if (lauf != null) lauf.interrupt();
        return true;
    }

    private void pruefen() throws Exception {
        if (getSharedPreferences("einstellungen", MODE_PRIVATE).getBoolean("netzAus", false)) return;   // Internet in der App aus
        File f = datei(this);
        if (!f.isFile()) return;
        JSONObject k = new JSONObject(lesenDatei(f));
        JSONObject t = k.optJSONObject("texte");
        if (t == null) t = new JSONObject();
        SharedPreferences gemeldet = getSharedPreferences("wachter", MODE_PRIVATE);
        String heute = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date());
        String morgen = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date(System.currentTimeMillis() + 86400000L));
        double schwelle = k.optDouble("schwelle", 5);
        boolean kurse = k.optBoolean("kurse", true), earnings = k.optBoolean("earnings", true), news = k.optBoolean("news", false),
                markenAn = k.optBoolean("marken", true);
        int newsMax = Math.max(1, k.optInt("newsMax", 3)), newsGezeigt = 0, newsWeitere = 0;   // 0.85: kein Spam - Rest als eine Sammel-Meldung
        boolean adhocAn = k.optBoolean("adhoc", true) && System.currentTimeMillis() - gemeldet.getLong("newsGeprueft", 0) >= Math.max(15, k.optInt("newsMinuten", 60)) * 60000L - 60000L, adhocGeprueft = false, adhocFehler = false;   // 0.87 Z2
        int adhocGezeigt = 0, adhocWeitere = 0;   // 0.89 (F2): hoechstens newsMax Ad-hoc-Meldungen je Pruefung, Rest als Sammel-Meldung
        java.util.Set<String> adhocGesehen = new java.util.HashSet<>();   // 0.89 (F2): gleiche Meldung aus zwei Quellen nur einmal
        java.util.HashMap<String, Double> fx = new java.util.HashMap<>();   // 0.61: Euro-Umrechnung je Waehrung, einmal pro Lauf
        fx.put("EUR", 1.0);
        Locale ort = "en".equals(k.optString("sprache")) ? Locale.US : Locale.GERMANY;
        long letzteNews = gemeldet.getLong("newsStand", System.currentTimeMillis() - 12 * 3600000L);
        // 0.102: Schlagzeilen/Ad-hoc mit eigenem Takt (ca. 130 KB je Wert) - nicht bei jeder 1-Minuten-Pruefung
        long newsMs = Math.max(15, k.optInt("newsMinuten", 60)) * 60000L;
        boolean newsFaellig = System.currentTimeMillis() - gemeldet.getLong("newsGeprueft", 0) >= newsMs - 60000L;
        long letzteAdhoc = gemeldet.getLong("adhocStand", System.currentTimeMillis() - 24 * 3600000L);
        String kanal = t.optString("kanal", "Depot-Kompass");
        klangLauf = k.optJSONObject("klang") != null ? k.optJSONObject("klang") : new JSONObject();
        sperrText = t.optString("entsperren", sperrText);
        JSONArray werte = k.optJSONArray("werte");
        if (werte == null) return;
        int nr = 100, geprueft = 0, fehler = 0;
        gemeldetLauf = 0;
        boolean ergebnisse = k.optBoolean("ergebnisse", true);
        double schwelleLauf = k.optDouble("schwelleLauf", 0);   // 0.64: Bewegung seit der letzten Pruefung (0 = aus)
        long vorgestern = System.currentTimeMillis() - 4L * 86400000L;
        String grenzeErgebnis = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date(vorgestern));
        for (int i = 0; i < werte.length() && i < 60; i++) {
            if (Thread.currentThread().isInterrupted()) return;
            JSONObject w = werte.getJSONObject(i);
            String name = w.optString("name"), ticker = w.optString("ticker");
            int ton = w.optInt("ton", 0);
            JSONArray tonNamen = t.optJSONArray("toene");
            String tonName = tonNamen != null && ton >= 1 && ton <= tonNamen.length() ? tonNamen.optString(ton - 1) : "";
            geprueft++;
            // 1) Earnings heute/morgen - ohne Abruf, aus den Terminen der App
            if (earnings) {
                JSONArray e = w.optJSONArray("earnings");
                for (int j = 0; e != null && j < e.length(); j++) {
                    String d = e.optString(j);
                    String schl = "e:" + name + ":" + d;
                    if ((d.equals(heute) || d.equals(morgen)) && !gemeldet.getBoolean(schl, false)) {
                        melden("earnings", kanal, "📊 " + name, d.equals(heute) ? t.optString("earningsHeute", "Earnings heute") : t.optString("earningsMorgen", "Earnings morgen"), nr++);
                        gemeldet.edit().putBoolean(schl, true).apply();
                    }
                }
            }
            // 1b) 0.64: Earnings-Ergebnis - Termin heute oder in den letzten 4 Tagen, Zahlen schon da?
            if (ergebnisse && ticker.matches("[A-Za-z0-9.^=-]{1,20}")) {
                JSONArray e = w.optJSONArray("earnings");
                String termin = null;
                for (int j = 0; e != null && j < e.length(); j++) {
                    String d = e.optString(j);
                    if (d.compareTo(grenzeErgebnis) >= 0 && d.compareTo(heute) <= 0) termin = d;
                }
                if (termin != null) {
                    try {
                        JSONObject erg = ergebnis(ticker, termin);
                        if (erg != null) {
                            String schl = "er:" + ticker + ":" + erg.optString("quartal");
                            if (!gemeldet.getBoolean(schl, false)) {
                                double ist = erg.optDouble("ist"), soll = erg.optDouble("soll", Double.NaN);
                                String text = t.optString("zahlenDa", "Zahlen sind da") + ": EPS " + String.format(ort, "%.2f", ist);
                                if (!Double.isNaN(soll)) {
                                    double ab = soll != 0 ? (ist / Math.abs(soll) - Math.signum(soll)) * 100 : Double.NaN;
                                    text += " · " + t.optString("erwartet", "erwartet") + " " + String.format(ort, "%.2f", soll)
                                            + " · " + (ist >= soll ? t.optString("beat", "über Erwartung") : t.optString("miss", "unter Erwartung"))
                                            + (Double.isNaN(ab) || Double.isInfinite(ab) ? "" : " (" + String.format(ort, "%+.1f %%", ab) + ")");
                                }
                                text += " · " + t.optString("ansehen", "antippen zum Ansehen");
                                melden("ergebnis", kanal, "📊 " + name + " – " + t.optString("quartalDa", "Quartalszahlen sind da"), text, nr++, 0, null,
                                        "earnings|" + ticker + "|" + termin);   // 0.101 (Wunsch W1): Antippen oeffnet die Zahlen
                                gemeldet.edit().putBoolean(schl, true).apply();
                            }
                        }
                    } catch (Exception ex) { fehler++; }
                }
            }
            // 2) Kursbewegung seit dem Vortag und (0.61) Kurs-Marken - ein Abruf je Ticker (oeffentlicher Kurs, nur der Ticker geht raus)
            JSONArray marken = markenAn ? w.optJSONArray("marken") : null;
            boolean mitMarken = marken != null && marken.length() > 0;
            // 0.91: Werte ohne Yahoo-Ticker, aber mit ISIN (Kurs nur von der Broker-Boerse) werden auch geprueft
            boolean tickerOk = ticker.matches("[A-Za-z0-9.^=-]{1,20}");
            String isin = w.optString("isin");
            boolean isinOk = isin.matches("[A-Z]{2}[A-Z0-9]{9}[0-9]") && w.optString("oart").matches("STOCK|FUND");
            String kennung = tickerOk ? ticker : "ISIN:" + isin;
            if ((kurse || mitMarken) && (tickerOk || isinOk)) {
                try {
                    // 0.91 (Hotfix): zuerst der Kurs der Broker-Boerse (Onvista, Geldkurs in Euro, z. B. LS Exchange bis 23:00) - wie in der App.
                    // Yahoo (Xetra/Frankfurt/US) nur, wenn es dort keinen Euro-Kurs gibt.
                    double jetzt = Double.NaN, vorher = Double.NaN;
                    String waehrung = "EUR";
                    double[] bk = boersenKurs(w.optString("isin"), w.optString("oart"), k.optJSONArray("boerse"));
                    if (bk != null) { jetzt = bk[0]; vorher = bk[1]; }
                    else if (!tickerOk) throw new Exception("kein Boersenkurs");
                    else {
                        JSONObject meta = new JSONObject(holen("https://query1.finance.yahoo.com/v8/finance/chart/" + Uri.encode(ticker) + "?range=5d&interval=1d"))
                                .getJSONObject("chart").getJSONArray("result").getJSONObject(0).getJSONObject("meta");
                        jetzt = meta.optDouble("regularMarketPrice", Double.NaN); vorher = meta.optDouble("chartPreviousClose", Double.NaN);
                        if (meta.has("previousClose")) vorher = meta.optDouble("previousClose", vorher);
                        waehrung = meta.optString("currency", "EUR");
                    }
                    double pct = (jetzt / vorher - 1) * 100;
                    String pSchl = "p:" + kennung + (bk != null ? ":eur" : "");   // 0.91: Boersen-Euro und Yahoo-Waehrung nie mischen
                    String schl = "k:" + kennung + ":" + heute;
                    // 0.111 (Wochenend-Korrektur): am Wochenende/Feiertag liefert die Boerse dieselbe Bewegung wie am letzten Handelstag
                    // (gleicher Vortages-Schluss) - nur einmal je Handelstag melden, erkannt am Vortages-Schlusskurs
                    String tSchl = "kt:" + kennung + (bk != null ? ":eur" : ""), tagWert = String.format(Locale.ROOT, "%.8g", vorher);
                    boolean schonGemeldet = tagWert.equals(gemeldet.getString(tSchl, ""));
                    if (kurse && !Double.isNaN(pct) && !Double.isInfinite(pct) && Math.abs(pct) >= schwelle && !gemeldet.getBoolean(schl, false) && !schonGemeldet) {
                        String zahl = String.format(ort, "%+.1f %%", pct);
                        melden("kurs", kanal, (pct > 0 ? "📈 " : "📉 ") + name, zahl + " " + t.optString("seitGestern", "seit dem letzten Schlusskurs"), nr++);
                        gemeldet.edit().putBoolean(schl, true).putString(tSchl, tagWert).apply();
                    }
                    // 0.64: Bewegung seit der letzten Pruefung (Kurs je Ticker gemerkt, nur Marktkurs - keine Bestaende)
                    if (schwelleLauf > 0 && !Double.isNaN(jetzt) && jetzt > 0) {
                        float alt = gemeldet.getFloat(pSchl, -1f);
                        if (alt > 0) {
                            double seit = (jetzt / alt - 1) * 100;
                            if (Math.abs(seit) >= schwelleLauf)
                                melden("kurs", kanal, (seit > 0 ? "⏫ " : "⏬ ") + name, String.format(ort, "%+.1f %%", seit) + " " + t.optString("seitPruefung", "seit der letzten Prüfung"), nr++);
                        }
                        gemeldet.edit().putFloat(pSchl, (float) jetzt).apply();
                    }
                    if (mitMarken) {
                        double eur = inEuro(jetzt, waehrung, fx);
                        if (!Double.isNaN(eur) && eur > 0) {
                            // 0.62: benannte Alarme - Marke unter/ueber, Zone von-bis, Bewegung in % seit dem Setzen
                            for (int j = 0; j < marken.length(); j++) {
                                JSONObject mk = marken.optJSONObject(j);
                                if (mk == null) continue;
                                String art = mk.optString("art");
                                ansageLauf = mk.optString("ansage", "");
                                // 0.111: Alarm in US-Dollar - Euro-Kurs mit EUR/USD in $ umrechnen (Bewegung in % bleibt waehrungsfrei)
                                boolean usd = "USD".equals(mk.optString("waehrung")) && !art.equals("prozent");
                                double kv = eur;
                                if (usd) { double e1 = inEuro(1.0, "USD", fx); kv = e1 > 0 ? eur / e1 : Double.NaN; if (Double.isNaN(kv) || kv <= 0) continue; }
                                String jetztTxt = usd ? usdText(ort, kv) + " (≈ " + kursText(ort, eur) + ")" : kursText(ort, eur);
                                if (art.equals("stufen")) {   // 0.107 (Wunsch 12.12.): Stufen-Alarm - Annaeherung ans Ziel in Schritten
                                    double[] stl = stufenListe(mk);
                                    if (stl == null) continue;
                                    double zz = mk.optDouble("ziel", 0), rr = Math.signum(mk.optDouble("start", 0) - zz);
                                    double ab = (kv - zz) / zz * 100 * rr;
                                    int n = 0; for (double d : stl) if (ab <= d + 1e-9) n++;
                                    String sk = "st:" + mk.optString("id") + ":" + mk.optString("ziel") + ":" + mk.optString("start") + ":" + mk.optString("feinAb") + ":" + mk.optString("grob") + ":" + mk.optString("fein");
                                    int stAlt = gemeldet.getInt(sk, 0);
                                    if (n > stAlt) {
                                        boolean amZiel = n == stl.length;
                                        String alarmName = mk.optString("name", ""), aid = mk.optString("id");
                                        String zText = usd ? usdText(ort, zz) : kursText(ort, zz);
                                        String txt = amZiel ? "🎯 " + t.optString("zielErreicht", "Ziel erreicht") + " " + zText
                                                : t.optString("stufe", "Stufe") + " " + n + "/" + stl.length + " · " + String.format(ort, "%.2f %%", Math.max(ab, 0)) + " " + t.optString("bisZiel", "bis Ziel") + " " + zText;
                                        stufeEinmal = !amZiel;   // Zwischenstufe: Ton einmal, nur das Ziel in Schleife
                                        melden("alarm", kanal, "🔔 " + name + (alarmName.isEmpty() ? "" : " – " + alarmName),
                                                txt + " · " + t.optString("kursJetzt", "Kurs jetzt") + " " + jetztTxt, nr++,
                                                mkTon(mk, ton), mkTonName(mk, ton, tonName, tonNamen),
                                                aid.matches("[A-Za-z0-9_.-]{1,80}") ? "alarm|" + aid : null);
                                        stufeEinmal = false;
                                        gemeldet.edit().putInt(sk, n).apply();
                                    } else if (n == 0 && stAlt > 0 && ab > stl[0] + mk.optDouble("grob", 0)) {
                                        gemeldet.edit().putInt(sk, n).apply();   // erst ueber den Start hinaus zurueck: wieder scharf (kein Mehrfach-Melden beim Zittern)
                                    }
                                    continue;
                                }
                                boolean erreicht;
                                if (art.equals("unter")) erreicht = kv <= mk.optDouble("wert", -1);
                                else if (art.equals("ueber")) { double wert = mk.optDouble("wert", Double.NaN); erreicht = !Double.isNaN(wert) && wert > 0 && kv >= wert; }
                                else if (art.equals("zone")) {
                                    double von = mk.optDouble("von", Double.NaN), bis = mk.optDouble("bis", Double.NaN);
                                    erreicht = !Double.isNaN(von) && !Double.isNaN(bis) && kv >= Math.min(von, bis) && kv <= Math.max(von, bis);
                                } else if (art.equals("prozent")) {
                                    double basis = mk.optDouble("basis", Double.NaN), soll = mk.optDouble("prozent", Double.NaN);
                                    double ist = (eur / basis - 1) * 100;
                                    erreicht = basis > 0 && !Double.isNaN(soll) && soll != 0 && (soll < 0 ? ist <= soll + 1e-9 : ist >= soll - 1e-9);
                                } else continue;
                                String mschl = "m:" + mk.optString("id") + (usd ? ":usd" : "") + ":" + art + ":" + mk.optString("wert") + ":" + mk.optString("von") + ":" + mk.optString("bis") + ":" + mk.optString("prozent");
                                if (erreicht && !gemeldet.getBoolean(mschl, false)) {
                                    String alarmName = mk.optString("name", "");
                                    String aid = mk.optString("id");
                                    melden("alarm", kanal, "🔔 " + name + (alarmName.isEmpty() ? "" : " – " + alarmName),
                                            mk.optString("text", art) + " · " + t.optString("kursJetzt", "Kurs jetzt") + " " + jetztTxt, nr++,
                                            mkTon(mk, ton), mkTonName(mk, ton, tonName, tonNamen),
                                            aid.matches("[A-Za-z0-9_.-]{1,80}") ? "alarm|" + aid : null);   // 0.102: Antippen -> Chart des Werts
                                    gemeldet.edit().putBoolean(mschl, true).apply();
                                } else if (!erreicht && gemeldet.getBoolean(mschl, false)) {
                                    gemeldet.edit().remove(mschl).apply();   // wieder scharf, sobald der Kurs Marke/Zone verlassen hat
                                }
                            }
                        }
                    }
                } catch (Exception ex) { fehler++; }
            }
            // 3) Neue Schlagzeilen seit der letzten Pruefung (Google News, Suche nach dem Namen)
            if (news && newsFaellig && w.optBoolean("news", true) && !name.isEmpty()) {
                try {
                    String rss = holen("https://news.google.com/rss/search?hl=" + (ort == Locale.US ? "en-US&gl=US&ceid=US:en" : "de&gl=DE&ceid=DE:de")
                            + "&q=" + Uri.encode("\"" + w.optString("suche", name) + "\""));
                    Matcher m = Pattern.compile("<item>[\\s\\S]*?<title>([\\s\\S]*?)</title>[\\s\\S]*?<pubDate>([^<]+)</pubDate>").matcher(rss);
                    SimpleDateFormat rfc = new SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss zzz", Locale.US);
                    int neu = 0;
                    String erste = null;
                    while (m.find() && neu < 20) {
                        try {
                            if (rfc.parse(m.group(2).trim()).getTime() > letzteNews) {
                                if (erste == null) erste = m.group(1).replace("<![CDATA[", "").replace("]]>", "").replace("&amp;", "&").trim();
                                neu++;
                            }
                        } catch (Exception ignored) { }
                    }
                    if (neu > 0 && newsGezeigt >= newsMax) newsWeitere++;
                    else if (neu > 0 && ++newsGezeigt > 0) melden("news", kanal, "📰 " + name, (neu == 1 ? t.optString("eineSchlagzeile", "1 neue Schlagzeile")
                            : String.format(ort, t.optString("schlagzeilen", "%d neue Schlagzeilen"), neu)) + (erste != null ? ": " + erste : ""), nr++);
                } catch (Exception ignored) { }
            }
            // 4) 0.85: Ad-hoc-Meldungen (nur abonnierte Werte) - nur Ueberschriften, die nach Ad-hoc/Insiderinformation aussehen
            if (adhocAn && w.optBoolean("adhoc", false) && !name.isEmpty()) {
                try {
                    String begriff = "\"" + w.optString("suche", name) + "\"";
                    String rss = holen("https://news.google.com/rss/search?hl=de&gl=DE&ceid=DE:de&q=" + Uri.encode(begriff + " (ad-hoc OR \"ad hoc\" OR Insiderinformation)"));
                    // 0.90 (F6): App auf Englisch -> zusaetzlich englische Quellen; Doppelte faengt adhocGesehen (F2)
                    if ("en".equals(k.optString("sprache")))
                        try { rss += holen("https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q=" + Uri.encode(begriff + " (\"ad hoc\" OR \"inside information\")")); } catch (Exception ignored) { }
                    Matcher m = Pattern.compile("<item>[\\s\\S]*?<title>([\\s\\S]*?)</title>[\\s\\S]*?<pubDate>([^<]+)</pubDate>").matcher(rss);
                    SimpleDateFormat rfc = new SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss zzz", Locale.US);
                    Pattern adhocMuster = Pattern.compile("ad[- ]?hoc|insiderinformation|inside information", Pattern.CASE_INSENSITIVE);
                    int gefunden = 0;
                    boolean wertWeitere = false;
                    while (m.find() && gefunden < 2) {
                        try {
                            String titel = m.group(1).replace("<![CDATA[", "").replace("]]>", "").replace("&amp;", "&").trim();
                            String kern = adhocKern(titel);   // 0.89 (F2): ohne Quellen-Anhang " - Quelle", nur Buchstaben/Ziffern
                            String aschl = "a:" + Integer.toHexString(kern.hashCode()) + ":" + heute;   // 0.87 Z2: Titel nur einmal melden
                            if (rfc.parse(m.group(2).trim()).getTime() > letzteAdhoc && adhocMuster.matcher(titel).find() && !gemeldet.getBoolean(aschl, false) && adhocGesehen.add(kern)) {
                                if (adhocGezeigt < newsMax) { melden("adhoc", kanal, "⚡ " + t.optString("adhoc", "Ad-hoc-Meldung") + " · " + name, titel, nr++); adhocGezeigt++; }
                                else wertWeitere = true;
                                gemeldet.edit().putBoolean(aschl, true).apply();
                                gefunden++;
                            }
                        } catch (Exception ignored) { }
                    }
                    if (wertWeitere) adhocWeitere++;
                } catch (Exception ignored) { fehler++; adhocFehler = true; }
                adhocGeprueft = true;
            }
        }
        if (newsWeitere > 0) melden("news", kanal, "📰 Depot-Kompass", String.format(ort, t.optString("weitereNews", "Neue Schlagzeilen zu %d weiteren Werten – in der App unter News"), newsWeitere), nr++);
        if (adhocWeitere > 0) melden("adhoc", kanal, "⚡ Depot-Kompass", String.format(ort, t.optString("weitereAdhoc", "Ad-hoc-Meldungen zu %d weiteren Werten – in der App unter News"), adhocWeitere), nr++);
        if (adhocGeprueft && !adhocFehler) gemeldet.edit().putLong("adhocStand", System.currentTimeMillis()).apply();   // 0.87 Z2: nach Netzfehler nicht weitersetzen
        if (news && newsFaellig) gemeldet.edit().putLong("newsStand", System.currentTimeMillis()).apply();
        if (newsFaellig && (news || adhocAn)) gemeldet.edit().putLong("newsGeprueft", System.currentTimeMillis()).apply();   // 0.102
        try { verlaufMerken(this, null, new JSONObject().put("t", System.currentTimeMillis()).put("werte", geprueft).put("meldungen", gemeldetLauf).put("fehler", fehler)); }
        catch (Exception ignored) { }
        // alte Merker (aelter als ~2 Wochen) aufraeumen
        // 0.87 (Bugliste 9): nur Tages-Merker k:/e: aelter als 14 Tage entfernen - m:, p:, er:, adhocStand und newsStand bleiben
        if (gemeldet.getAll().size() > 600) {
            String grenze = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(new Date(System.currentTimeMillis() - 14 * 86400000L));
            SharedPreferences.Editor ed = gemeldet.edit();
            for (String s : gemeldet.getAll().keySet()) {
                if ((s.startsWith("k:") || s.startsWith("e:") || s.startsWith("a:")) && s.substring(s.lastIndexOf(':') + 1).compareTo(grenze) < 0) ed.remove(s);
            }
            ed.apply();
        }
    }

    // ------------------------------------------------------------ Hilfen
    private static String crumbWert;

    /** Yahoo verlangt fuer quoteSummary Cookie + crumb (wie MainActivity). */
    private static synchronized String crumb() throws Exception {
        if (crumbWert != null) return crumbWert;
        if (java.net.CookieHandler.getDefault() == null) java.net.CookieHandler.setDefault(new java.net.CookieManager());
        try { holen("https://fc.yahoo.com"); } catch (Exception ignored) { }
        String c = holen("https://query2.finance.yahoo.com/v1/test/getcrumb").trim();
        if (c.isEmpty() || c.length() > 40 || c.contains("<")) throw new Exception("kein crumb");
        crumbWert = c;
        return c;
    }

    /** 0.64: juengstes Quartal aus earningsHistory, wenn es zum Termin passt (Quartalsende 0-120 Tage vor dem Termin)
     *  und schon ein Ist-Wert da ist. {"quartal","ist","soll"} oder null. Nur der Ticker geht raus. */
    static JSONObject ergebnis(String ticker, String termin) throws Exception {
        String url = "https://query2.finance.yahoo.com/v10/finance/quoteSummary/" + Uri.encode(ticker) + "?modules=earningsHistory&crumb=" + Uri.encode(crumb());
        JSONArray h = new JSONObject(holen(url)).getJSONObject("quoteSummary").getJSONArray("result").getJSONObject(0)
                .getJSONObject("earningsHistory").optJSONArray("history");
        if (h == null) return null;
        long t = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).parse(termin).getTime() / 1000;
        JSONObject best = null;
        long bestQ = 0;
        for (int i = 0; i < h.length(); i++) {
            JSONObject q = h.optJSONObject(i);
            if (q == null) continue;
            long qe = q.optJSONObject("quarter") != null ? q.getJSONObject("quarter").optLong("raw") : 0;
            JSONObject ist = q.optJSONObject("epsActual");
            if (qe <= 0 || ist == null || !ist.has("raw")) continue;
            if (qe > t || t - qe > 120L * 86400) continue;
            if (qe > bestQ) { bestQ = qe; best = q; }
        }
        if (best == null) return null;
        JSONObject r = new JSONObject().put("quartal", bestQ).put("ist", best.getJSONObject("epsActual").getDouble("raw"));
        JSONObject soll = best.optJSONObject("epsEstimate");
        if (soll != null && soll.has("raw")) r.put("soll", soll.getDouble("raw"));
        return r;
    }

    /** 0.91: eigener Ton je Alarm (1..TOENE) vor dem Ton des Werts. */
    static int mkTon(JSONObject mk, int ton) { int x = mk.optInt("ton", 0); return (x >= 1 && x <= TOENE) || x == TON_AUS || (x >= EIGEN_VON && x <= EIGEN_BIS) ? x : ton; }
    static String mkTonName(JSONObject mk, int ton, String tonName, JSONArray namen) {
        int x = mkTon(mk, ton);
        if (x == ton) return tonName;
        return namen != null && x <= namen.length() ? namen.optString(x - 1) : "";
    }

    /** 0.91: Kurs an der Broker-Boerse wie in der App (app.js boersenQuote): Onvista-Snapshot, erste Boerse aus codes mit Euro-Kurs,
     *  Geldkurs (sonst letzter). Ergebnis {kurs, vortag (NaN wenn unbekannt)} oder null. Nur ISIN + feste Art gehen raus. */
    private static double[] boersenKurs(String isin, String art, JSONArray codes) {
        if (codes == null || codes.length() == 0 || isin == null || !isin.matches("[A-Z]{2}[A-Z0-9]{9}[0-9]") || art == null || !art.matches("STOCK|FUND")) return null;
        try {
            JSONArray l = new JSONObject(holen("https://api.onvista.de/api/v1/instruments/" + art + "/ISIN:" + isin + "/snapshot"))
                    .getJSONObject("quoteList").getJSONArray("list");
            for (int c = 0; c < codes.length(); c++) {
                String code = codes.optString(c);
                for (int j = 0; j < l.length(); j++) {
                    JSONObject q = l.optJSONObject(j);
                    if (q == null || !"EUR".equals(q.optString("isoCurrency")) || q.optJSONObject("market") == null
                            || !code.equals(q.optJSONObject("market").optString("codeMarket"))) continue;
                    double geld = q.optDouble("bid", Double.NaN), letzt = q.optDouble("last", Double.NaN);
                    double kurs = geld > 0 ? geld : letzt;
                    if (!(kurs > 0)) continue;
                    double vortag = q.optDouble("previousLast", Double.NaN);
                    return new double[] { kurs, vortag > 0 ? vortag : Double.NaN };
                }
            }
        } catch (Exception ignored) { }
        return null;
    }

    /** 0.61: Kurs in Euro wie in der App (Pence/Cent teilen, Wechselkurs EUR<W>=X von Yahoo). NaN, wenn nicht umrechenbar. */
    private static double inEuro(double preis, String w, java.util.HashMap<String, Double> fx) {
        if (Double.isNaN(preis)) return Double.NaN;
        if (w.equals("GBp") || w.equals("GBX")) { preis /= 100; w = "GBP"; }
        else if (w.equals("ZAc")) { preis /= 100; w = "ZAR"; }
        else if (w.equals("ILA")) { preis /= 100; w = "ILS"; }
        if (!w.matches("[A-Z]{3}")) return Double.NaN;
        if (!fx.containsKey(w)) {
            double f = Double.NaN;
            try {
                f = new JSONObject(holen("https://query1.finance.yahoo.com/v8/finance/chart/EUR" + w + "=X?range=1d&interval=1d"))
                        .getJSONObject("chart").getJSONArray("result").getJSONObject(0).getJSONObject("meta").optDouble("regularMarketPrice", Double.NaN);
            } catch (Exception ignored) { }
            fx.put(w, f);
        }
        double f = fx.get(w);
        return Double.isNaN(f) || f <= 0 ? Double.NaN : preis / f;
    }

    private static String holen(String adresse) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(adresse).openConnection();
        c.setRequestProperty("User-Agent", "Mozilla/5.0");
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        return lesen(c.getInputStream());
    }

    private static String lesen(InputStream in) throws Exception {
        ByteArrayOutputStream puffer = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n;
        while ((n = in.read(b)) > 0) puffer.write(b, 0, n);
        in.close();
        return puffer.toString("UTF-8");
    }

    private static SecretKey schluessel() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return g.generateKey();
    }

    private static void schreiben(File f, String text) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, schluessel());
        byte[] iv = c.getIV(), roh = c.doFinal(text.getBytes(StandardCharsets.UTF_8));
        FileOutputStream o = new FileOutputStream(f);
        o.write(Base64.encode(iv, Base64.NO_WRAP));
        o.write('\n');
        o.write(Base64.encode(roh, Base64.NO_WRAP));
        o.close();
    }

    private static String lesenDatei(File f) throws Exception {
        String[] teile = lesen(new FileInputStream(f)).split("\n");
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, schluessel(), new GCMParameterSpec(128, Base64.decode(teile[0], Base64.NO_WRAP)));
        return new String(c.doFinal(Base64.decode(teile[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }

    /** 0.89 (F2): Kern einer Ueberschrift - Google News haengt " - Quelle" an; so gilt dieselbe Meldung aus zwei Quellen als eine. */
    static String adhocKern(String titel) {
        String t = titel.replaceAll("\\s+[-–|]\\s+(?:(?!\\s[-–|]\\s).){1,60}$", "");
        return t.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", "");
    }
}
