package com.ninewell.village;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;

/** Opens for a blink when the window is placed: only an app on screen may start the live picture. */
public class Place extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    int id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
    setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
  }
  @Override protected void onResume() { super.onResume(); Live.start(this, true); finish(); }
}
