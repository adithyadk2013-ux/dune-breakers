package com.dunebreakers.game;
import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;

/** Shows the bundled game full screen. The network is only used for racing friends. */
public class Main extends Activity implements ValueCallback<String> {
  private WebView web;
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this);
    web.setBackgroundColor(0xFF35121C);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setTextZoom(100);
    setContentView(web);
    web.loadUrl("file:///android_asset/index.html");
  }
  @Override public void onWindowFocusChanged(boolean has) {
    super.onWindowFocusChanged(has);
    if (has) web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }
  @Override protected void onPause() { super.onPause(); web.evaluateJavascript("window.duneBreakers&&/race|count/.test(duneBreakers.state)&&dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}))", null); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
  /** Back pauses or resumes a race, returns from the results, and leaves from the menu. */
  @Override public void onBackPressed() {
    web.evaluateJavascript("(function(){var g=window.duneBreakers;if(!g||g.state=='menu')return 1;if(g.state=='done')document.getElementById('back').click();else dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));return 0})()", this);
  }
  @Override public void onReceiveValue(String v) { if (!"0".equals(v)) finish(); }
}
