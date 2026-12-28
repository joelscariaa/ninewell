package com.ninewell.village;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.*;

/** The whole village, full screen. */
public class Village extends Activity {
  static final String SITE = "https://ninewell.joelscaria05.workers.dev/";
  static boolean open; // while the village is on screen the small window has nothing to do
  private WebView web;
  private boolean failed;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true); // remembers your name
    web.setBackgroundColor(0xFF2B1B2B);
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !Uri.parse(SITE).getHost().equals(r.getUrl().getHost()); } // this app shows the village and nothing else
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (!r.isForMainFrame()) return;
        failed = true;
        v.loadData("<body style='background:#2b1b2b;color:#f9e6c0;font:18px sans-serif;display:grid;place-items:center;height:90vh;text-align:center'>No connection to the village.<br>Check the internet, then open Ninewell again.", "text/html", "utf-8");
      }
    });
    setContentView(web);
    web.loadUrl(address(getIntent()));
  }
  /** The window's Talk key names a villager to walk up to, and an alert names a page to open. */
  private static String address(Intent i) { String who = i.getStringExtra("talk"), page = i.getStringExtra("page"); if (page != null && page.matches("letters|history")) return SITE + "?v=" + System.currentTimeMillis() + "#" + page; return who != null && who.matches("[a-z]{2,20}") ? SITE + "?v=" + System.currentTimeMillis() + "#talk=" + who : SITE; } // a new address each time, or only the part after # changes and the page does not load
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); String to = address(i); if (!to.equals(SITE)) web.loadUrl(to); }

  @Override protected void onResume() {
    super.onResume();
    web.onResume(); open = true;
    if (failed) { failed = false; web.loadUrl(SITE); }
    Live.start(this);
    AppWidgetManager m = getSystemService(AppWidgetManager.class);
    SharedPreferences p = getSharedPreferences("app", 0);
    getSystemService(NotificationManager.class).cancelAll(); // whoever is here has seen them
    if (Build.VERSION.SDK_INT >= 33 && Window.ids(this).length > 0 && !p.getBoolean("asked", false) && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) { // asked once, when there is a window to send alerts from
      p.edit().putBoolean("asked", true).apply();
      requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
    }
    if (Window.ids(this).length == 0 && m.isRequestPinAppWidgetSupported() && !p.getBoolean("offered", false)) { // offer the window once
      p.edit().putBoolean("offered", true).apply();
      m.requestPinAppWidget(new ComponentName(this, Window.class), null, null);
    }
  }
  @Override protected void onPause() { web.onPause(); open = false; getSharedPreferences("app", 0).edit().putLong("told", System.currentTimeMillis()).putInt("letters", 0).apply(); super.onPause(); } // what happened while it was open needs no alert
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
