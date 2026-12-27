package com.ninewell.village;

import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.widget.RemoteViews;

/** The small window on the home screen. */
public class Window extends AppWidgetProvider {
  static int[] ids(Context c) { return c.getSystemService(AppWidgetManager.class).getAppWidgetIds(new ComponentName(c, Window.class)); }

  static void show(Context c, Bitmap picture) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.window);
    if (picture != null) v.setImageViewBitmap(R.id.view, picture);
    v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 0, new Intent(c, Village.class), PendingIntent.FLAG_IMMUTABLE));
    c.getSystemService(AppWidgetManager.class).updateAppWidget(new ComponentName(c, Window.class), v);
  }

  @Override public void onReceive(Context c, Intent i) {
    super.onReceive(c, i);
    if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction()) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) { if (ids(c).length > 0) show(c, null); Live.start(c); }
  }
  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { if (!Live.running) show(c, null); Live.start(c); }
  @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { Live.start(c); }
  @Override public void onDisabled(Context c) { c.stopService(new Intent(c, Live.class)); }
}
