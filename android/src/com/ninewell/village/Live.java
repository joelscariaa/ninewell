package com.ninewell.village;

import android.app.*;
import android.appwidget.AppWidgetManager;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.graphics.*;
import android.hardware.display.*;
import android.media.*;
import android.os.*;
import android.util.Log;
import android.webkit.*;
import java.io.*;
import java.net.*;
import java.nio.ByteBuffer;
import org.json.*;

/**
 * Keeps the home screen window up to date and sleeps in between. While the phone's screen is on it asks for a few hundred bytes of news once a minute.
 * Only when something happened, or on a tap, does it open the real page on a small unseen screen, take its picture, and close it again.
 */
public class Live extends Service {
  static final int DPI = 160, FRAME = 400; // the page is twice as wide as the window, to see more of the village, and while watched a new picture comes every 0.4 s
  static final long ASK = 60000, REST = 180000, WATCH = 30000; // news once a minute, a new picture at most every three, and a tap on Watch shows the village moving for half a minute
  static final String HIDE = "(()=>{if(window.__small)return;window.__small=1;const s=document.createElement('style');s.textContent='body>*:not(#map){display:none!important}';document.head.append(s);"
    + "const r=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>setTimeout(()=>r(f)," + (FRAME - 60) + ");"
    + "const who='%s';if(who){const t=setInterval(()=>{const b=document.querySelector(`#people [data-id=\"${who}\"]`);if(b){clearInterval(t);if(b.getAttribute('aria-pressed')!=='true')b.click()}},200)}})()"; // only the world, drawn no more often than it is shown, with the camera on the chosen villager or else on whoever talks
  static final String AWAKE = "!!window.__small&&/^Day/.test(document.getElementById('time')?.textContent||'')";
  static boolean running;
  static Bitmap picture; static String words = ""; // what the window shows now

  private final Handler ui = new Handler(Looper.getMainLooper());
  private VirtualDisplay screen; private ImageReader reader; private Presentation stage; private WebView web;
  private Bitmap wide; private boolean ready; private long shown, asked, looked, until; private int w, h;
  private String seen = ""; private JSONArray folk = new JSONArray();
  private final Runnable ask = this::ask, stop = this::close;
  private final BroadcastReceiver light = new BroadcastReceiver() {
    @Override public void onReceive(Context c, Intent i) { if (Intent.ACTION_SCREEN_OFF.equals(i.getAction())) { ui.removeCallbacks(ask); close(); } else if (Window.ids(c).length == 0) stopSelf(); else ask(); }
  };

  static PendingIntent tap(Context c, String what) { return PendingIntent.getForegroundService(c, what.hashCode(), new Intent(c, Live.class).setAction(what), PendingIntent.FLAG_IMMUTABLE); }
  static String chosen(Context c) { return c.getSharedPreferences("app", 0).getString("who", ""); }
  static void start(Context c) { start(c, false); }
  static void start(Context c, boolean placing) {
    if (!placing && Window.ids(c).length == 0) return;
    try { c.startForegroundService(new Intent(c, Live.class).putExtra("placing", placing)); }
    catch (RuntimeException e) { Log.w("Ninewell", "Android won't start the live picture now", e); } // Android refuses this to an app that is not on screen. A tap on the window starts it
  }

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public void onCreate() {
    running = true;
    NotificationManager m = getSystemService(NotificationManager.class);
    m.createNotificationChannel(new NotificationChannel("live", "Live village window", NotificationManager.IMPORTANCE_MIN));
    m.createNotificationChannel(new NotificationChannel("letters", "Letters to the Creator", NotificationManager.IMPORTANCE_DEFAULT)); // the phone's own settings can silence each kind
    m.createNotificationChannel(new NotificationChannel("events", "Births, weddings and discoveries", NotificationManager.IMPORTANCE_DEFAULT));
    front();
    IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF); f.addAction(Intent.ACTION_SCREEN_ON);
    registerReceiver(light, f);
  }

  private void front() {
    Notification n = new Notification.Builder(this, "live").setSmallIcon(R.drawable.mark).setContentTitle("The village window is on your home screen")
      .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, Village.class), PendingIntent.FLAG_IMMUTABLE)).build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(1, n);
  }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    front(); // Android wants this after every start, not only the first
    if (Window.ids(this).length == 0 && (i == null || !i.getBooleanExtra("placing", false))) { stopSelf(); return START_NOT_STICKY; }
    String what = i == null || i.getAction() == null ? "" : i.getAction();
    if (what.equals("watch")) look(WATCH);
    else if (what.equals("next") || what.equals("back")) choose(what.equals("next") ? 1 : -1);
    else if (picture == null) look(0);
    ask();
    return START_STICKY;
  }
  @Override public void onConfigurationChanged(android.content.res.Configuration c) { if (screen != null) open(); }
  private boolean lit() { return getSystemService(PowerManager.class).isInteractive(); }

  /** Steps through the villagers, with "whoever is talking" between the last and the first. */
  private void choose(int by) {
    int n = folk.length(), at = 0; String who = chosen(this);
    for (int i = 0; i < n; i++) if (id(i).equals(who)) at = i + 1;
    at = (at + by + n + 1) % (n + 1);
    getSharedPreferences("app", 0).edit().putString("who", at == 0 ? "" : id(at - 1)).apply();
    asked = 0; words = at == 0 ? "Watching whoever is talking" : "Walking over to " + folk.optJSONObject(at - 1).optString("name") + "\u2026";
    Window.show(this); close(); look(0);
  }
  private String id(int i) { return folk.optJSONObject(i).optString("name").toLowerCase(java.util.Locale.ROOT); }

  /** The cheap part: a few hundred bytes of news. Rests while the screen is off, the village is open full screen, or the phone is saving power. */
  private void ask() {
    ui.removeCallbacks(ask);
    if (!running || !lit()) return;
    ui.postDelayed(ask, ASK);
    long now = SystemClock.elapsedRealtime();
    boolean saving = getSystemService(PowerManager.class).isPowerSaveMode();
    if (Village.open || now - asked < (saving ? 10 * ASK : ASK - 5000) && asked != 0) return;
    asked = now;
    new Thread(() -> {
      try {
        HttpURLConnection c = (HttpURLConnection) new URL(Village.SITE + "now").openConnection();
        c.setConnectTimeout(8000); c.setReadTimeout(8000);
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        try (InputStream in = c.getInputStream()) { byte[] part = new byte[4096]; for (int n; (n = in.read(part)) > 0; ) b.write(part, 0, n); } finally { c.disconnect(); }
        JSONObject o = new JSONObject(b.toString("UTF-8"));
        ui.post(() -> { if (running) told(o, saving); });
      } catch (IOException | JSONException e) { Log.w("Ninewell", "no news", e); } // the last picture and words stay
    }).start();
  }
  private void told(JSONObject o, boolean saving) {
    alert(o.optJSONArray("alerts"));
    folk = o.optJSONArray("doing") == null ? folk : o.optJSONArray("doing");
    JSONObject talk = o.optJSONObject("talk"), news = o.optJSONObject("news"), me = null; String who = chosen(this);
    for (int i = 0; i < folk.length(); i++) if (id(i).equals(who)) me = folk.optJSONObject(i);
    if (me == null && !who.isEmpty()) getSharedPreferences("app", 0).edit().remove("who").apply(); // they are no longer living
    long talked = talk == null ? 0 : talk.optLong("at"), told = news == null ? 0 : news.optLong("at");
    JSONArray lines = talk == null ? null : talk.optJSONArray("lines");
    if (me != null) words = me.optString("name") + ": " + me.optString("doing", me.optString("act"));
    else if (talked >= told && lines != null && lines.length() > 0) { JSONObject l = lines.optJSONObject(lines.length() - 1); words = l.optString("who") + ": \u201c" + l.optString("say") + "\u201d"; }
    else if (news != null) words = news.optString("text");
    Window.show(this);
    String key = talked + "|" + told + "|" + o.optString("sky") + o.optBoolean("night") + (me == null ? "" : me.optString("act"));
    if (key.equals(seen) || saving || SystemClock.elapsedRealtime() - looked < REST) return; // nothing new to see, or seen a moment ago
    seen = key; look(0);
  }

  /** Tells of what happened since the last look. The first time it only notes where it is, so nobody is told old news. */
  private void alert(JSONArray all) {
    if (all == null) return;
    SharedPreferences p = getSharedPreferences("app", 0); NotificationManager m = getSystemService(NotificationManager.class);
    boolean first = !p.contains("told"); long last = p.getLong("told", 0), newest = last; int letters = p.getInt("letters", 0), before = letters; String from = "";
    for (int i = 0; i < all.length(); i++) {
      JSONObject a = all.optJSONObject(i); long at = a.optLong("at");
      if (at <= last) continue;
      newest = Math.max(newest, at);
      if (first) continue;
      if (a.optString("kind").equals("letter")) { letters++; from = a.optString("text"); }
      else m.notify("event", (int) (at / 1000), notice("events", "News from Ninewell", a.optString("text"), "history", at));
    }
    p.edit().putLong("told", newest).putInt("letters", letters).apply();
    if (letters > before) m.notify("letters", 2, notice("letters", letters == 1 ? "A letter waits under the oak" : letters + " letters wait under the oak", from, "letters", newest)); // one notice that counts up
  }
  private Notification notice(String channel, String title, String text, String page, long at) {
    Intent to = new Intent(this, Village.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("page", page);
    return new Notification.Builder(this, channel).setSmallIcon(R.drawable.mark).setContentTitle(title).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setWhen(at).setShowWhen(true).setAutoCancel(true)
      .setContentIntent(PendingIntent.getActivity(this, page.hashCode(), to, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)).build();
  }

  /** The costly part: opens the page for one picture, or for a while when somebody wants to watch. */
  private void look(long time) {
    if (!lit()) return;
    until = Math.max(until, SystemClock.uptimeMillis() + time); looked = SystemClock.elapsedRealtime();
    ui.removeCallbacks(stop); ui.postDelayed(stop, time + 25000); // whatever goes wrong, it closes
    open();
  }

  /** Opens the page at the window's own size. Does nothing if it is open at that size already. */
  private void open() {
    int[] ids = Window.ids(this);
    Bundle o = ids.length == 0 ? new Bundle() : getSystemService(AppWidgetManager.class).getAppWidgetOptions(ids[0]);
    boolean tall = getResources().getConfiguration().orientation != android.content.res.Configuration.ORIENTATION_LANDSCAPE;
    int dw = o.getInt(tall ? AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0), dh = o.getInt(tall ? AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
    if (dw <= 0 || dh <= 0) { dw = 320; dh = 180; }
    float fit = Math.min(1f, Math.min(379f / dw, 379f / dh)); // under 760 wide the page has no side panel, and each picture stays under 3 MB
    int nw = Math.max(200, Math.round(dw * fit * 2)), nh = Math.max(160, Math.round(dh * fit * 2));
    if (screen != null && nw == w && nh == h) return;
    close(); w = nw; h = nh;
    reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 3);
    reader.setOnImageAvailableListener(this::frame, ui);
    screen = getSystemService(DisplayManager.class).createVirtualDisplay("ninewell", w, h, DPI, reader.getSurface(), 0);
    stage = new Presentation(this, screen.getDisplay());
    web = new WebView(stage.getContext());
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.setBackgroundColor(0xFF2A4164);
    web.setWebViewClient(new WebViewClient() {
      @Override public void onPageFinished(WebView v, String url) { if (v == web) { v.evaluateJavascript(HIDE.replace("%s", chosen(Live.this).replaceAll("[^\\p{L} -]", "")), null); awake(v); } }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame() && v == web) ui.post(Live.this::close); } // no connection: the last picture stays
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { close(); } return true; }
    });
    stage.setContentView(web);
    stage.show();
    web.loadUrl(Village.SITE);
  }

  private void awake(WebView v) {
    if (v != web || ready) return;
    v.evaluateJavascript(AWAKE, yes -> { if (v != web) return; if ("true".equals(yes)) ui.postDelayed(() -> { if (v == web) ready = true; }, 2500); else ui.postDelayed(() -> awake(v), 500); });
  }

  private void frame(ImageReader r) {
    try (Image i = r.acquireLatestImage()) {
      long now = SystemClock.uptimeMillis();
      if (i == null || !ready || r != reader || now - shown < FRAME - 80) return;
      shown = now;
      Image.Plane p = i.getPlanes()[0]; ByteBuffer b = p.getBuffer(); int row = p.getRowStride() / p.getPixelStride();
      if (wide == null || wide.getWidth() != row || wide.getHeight() != h) wide = Bitmap.createBitmap(row, h, Bitmap.Config.ARGB_8888);
      wide.copyPixelsFromBuffer(b);
      picture = Bitmap.createBitmap(wide, 0, 0, w, h);
      Window.show(this);
      if (now >= until) ui.post(this::close);
    } catch (RuntimeException e) { Log.w("Ninewell", "a picture was dropped", e); }
  }

  private void close() {
    ready = false; until = 0; ui.removeCallbacks(stop);
    if (web != null) { WebView old = web; web = null; stage.dismiss(); old.destroy(); stage = null; }
    if (screen != null) { screen.release(); screen = null; }
    if (reader != null) { reader.close(); reader = null; }
  }

  @Override public void onDestroy() { running = false; ui.removeCallbacksAndMessages(null); unregisterReceiver(light); close(); }
}
