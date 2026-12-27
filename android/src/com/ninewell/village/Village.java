package com.ninewell.village;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;

/** The whole village, full screen. */
public class Village extends Activity {
  static final String SITE = "https://ninewell.joelscaria05.workers.dev/";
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
    web.loadUrl(SITE);
  }

  @Override protected void onResume() {
    super.onResume();
    web.onResume();
    if (failed) { failed = false; web.loadUrl(SITE); }
    Live.start(this);
    AppWidgetManager m = getSystemService(AppWidgetManager.class);
    SharedPreferences p = getSharedPreferences("app", 0);
    if (Window.ids(this).length == 0 && m.isRequestPinAppWidgetSupported() && !p.getBoolean("offered", false)) { // offer the window once
      p.edit().putBoolean("offered", true).apply();
      m.requestPinAppWidget(new ComponentName(this, Window.class), null, null);
    }
  }
  @Override protected void onPause() { web.onPause(); super.onPause(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
