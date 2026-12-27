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
import java.nio.ByteBuffer;

/** Keeps the real village page open on a small unseen screen, and hands its picture to the home screen while the phone's screen is on. */
public class Live extends Service {
  static final int DPI = 160, FRAME = 400; // the page is twice as wide as the window, to see more of the village, and a new picture comes every 0.4 s
  static final String HIDE = "(()=>{if(window.__small)return;window.__small=1;const s=document.createElement('style');s.textContent='body>*:not(#map){display:none!important}';document.head.append(s);"
    + "const r=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>setTimeout(()=>r(f)," + (FRAME - 60) + ");"
    + "let on=null;setInterval(()=>{if(on){document.querySelector(`#people [data-id=\"${on}\"][aria-pressed=true]`)?.click();on=null}else{const all=[...document.querySelectorAll('#people button')],b=all[Math.floor(Math.random()*all.length)];if(b){on=b.dataset.id;b.click()}}},20000)})()"; // only the world, drawn no more often than it is shown. The camera spends 20 s with one villager, then 20 s with whoever talks
  static final String AWAKE = "!!window.__small&&/^Day/.test(document.getElementById('time')?.textContent||'')";
  static boolean running;

  private final Handler ui = new Handler(Looper.getMainLooper());
  private VirtualDisplay screen; private ImageReader reader; private Presentation stage; private WebView web;
  private Bitmap wide; private boolean ready; private long shown; private int w, h;
  private final BroadcastReceiver light = new BroadcastReceiver() {
    @Override public void onReceive(Context c, Intent i) { if (Intent.ACTION_SCREEN_OFF.equals(i.getAction())) close(); else if (Window.ids(c).length == 0) stopSelf(); else open(); }
  };

  static void start(Context c) { start(c, false); }
  static void start(Context c, boolean placing) {
    if (!placing && Window.ids(c).length == 0) return;
    try { c.startForegroundService(new Intent(c, Live.class).putExtra("placing", placing)); }
    catch (RuntimeException e) { Log.w("Ninewell", "Android won't start the live picture now", e); } // Android refuses this to an app that is not on screen. A tap on the window starts it
  }

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public void onCreate() {
    running = true;
    getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("live", "Live village window", NotificationManager.IMPORTANCE_MIN));
    Notification n = new Notification.Builder(this, "live").setSmallIcon(R.mipmap.icon).setContentTitle("The village is live on your home screen")
      .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, Village.class), PendingIntent.FLAG_IMMUTABLE)).build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(1, n);
    IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF); f.addAction(Intent.ACTION_SCREEN_ON);
    registerReceiver(light, f);
  }

  @Override public int onStartCommand(Intent i, int flags, int id) {
    if (Window.ids(this).length == 0 && (i == null || !i.getBooleanExtra("placing", false))) { stopSelf(); return START_NOT_STICKY; }
    if (getSystemService(PowerManager.class).isInteractive()) open();
    return START_STICKY;
  }
  @Override public void onConfigurationChanged(android.content.res.Configuration c) { if (screen != null) open(); }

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
      @Override public void onPageFinished(WebView v, String url) { if (v == web) { v.evaluateJavascript(HIDE, null); awake(v); } }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) again(v); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { close(); ui.postDelayed(Live.this::wake, 5000); } return true; }
    });
    stage.setContentView(web);
    stage.show();
    web.loadUrl(Village.SITE);
  }
  private void wake() { if (running && getSystemService(PowerManager.class).isInteractive()) open(); }

  private void again(WebView v) { ready = false; ui.postDelayed(() -> { if (v == web) v.loadUrl(Village.SITE); }, 20000); } // no connection: the last picture stays
  private void awake(WebView v) {
    if (v != web || ready) return;
    v.evaluateJavascript(AWAKE, yes -> { if (v != web) return; if ("true".equals(yes)) ui.postDelayed(() -> { if (v == web) ready = true; }, 800); else ui.postDelayed(() -> awake(v), 500); });
  }

  private void frame(ImageReader r) {
    try (Image i = r.acquireLatestImage()) {
      long now = SystemClock.uptimeMillis();
      if (i == null || !ready || r != reader || now - shown < FRAME - 80) return;
      shown = now;
      Image.Plane p = i.getPlanes()[0]; ByteBuffer b = p.getBuffer(); int row = p.getRowStride() / p.getPixelStride();
      if (wide == null || wide.getWidth() != row || wide.getHeight() != h) wide = Bitmap.createBitmap(row, h, Bitmap.Config.ARGB_8888);
      wide.copyPixelsFromBuffer(b);
      Window.show(this, row == w ? wide : Bitmap.createBitmap(wide, 0, 0, w, h));
    } catch (RuntimeException e) { Log.w("Ninewell", "a picture was dropped", e); }
  }

  private void close() {
    ready = false;
    if (web != null) { WebView old = web; web = null; stage.dismiss(); old.destroy(); stage = null; }
    if (screen != null) { screen.release(); screen = null; }
    if (reader != null) { reader.close(); reader = null; }
  }

  @Override public void onDestroy() { running = false; ui.removeCallbacksAndMessages(null); unregisterReceiver(light); close(); }
}
