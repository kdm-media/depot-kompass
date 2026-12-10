package app.depotkompass;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 0.102: „Alarm aus“ bzw. Wegwischen der Alarm-Meldung - Schleifen-Ton sofort stoppen.
 *  Nur von der eigenen Benachrichtigung erreichbar (exported=false). */
public class AlarmAus extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Wachter.stille();
        int nr = i.getIntExtra("nr", -1);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && nr >= 0) nm.cancel(nr);
    }
}
