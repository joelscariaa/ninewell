package com.ninewell.village;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.os.Bundle;
import android.widget.RemoteViews;

/** The small window on the home screen. */
public class Window extends AppWidgetProvider {
  static int[] ids(Context c) { return c.getSystemService(AppWidgetManager.class).getAppWidgetIds(new ComponentName(c, Window.class)); }

  static void show(Context c) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.window);
    if (Live.picture != null) v.setImageViewBitmap(R.id.view, Live.picture);
    v.setTextViewText(R.id.words, Live.words);
    v.setOnClickPendingIntent(android.R.id.background, open(c, ""));
    v.setOnClickPendingIntent(R.id.back, Live.tap(c, "back"));
    v.setOnClickPendingIntent(R.id.next, Live.tap(c, "next"));
    v.setOnClickPendingIntent(R.id.watch, Live.tap(c, "watch"));
    v.setOnClickPendingIntent(R.id.talk, open(c, Live.chosen(c)));
    c.getSystemService(AppWidgetManager.class).updateAppWidget(new ComponentName(c, Window.class), v);
  }
  private static PendingIntent open(Context c, String who) {
    return PendingIntent.getActivity(c, who.isEmpty() ? 0 : 1, new Intent(c, Village.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("talk", who), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  @Override public void onReceive(Context c, Intent i) {
    super.onReceive(c, i);
    if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction()) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) { if (ids(c).length > 0) show(c); Live.start(c); }
  }
  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { if (!Live.running) show(c); Live.start(c); }
  @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { Live.start(c); }
  @Override public void onDisabled(Context c) { c.stopService(new Intent(c, Live.class)); }
}
