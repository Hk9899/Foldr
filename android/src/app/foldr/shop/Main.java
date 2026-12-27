package app.foldr.shop;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Shows the Foldr screens that are packed inside the app. Anything else the screens ask for is answered with "not found". */
public class Main extends Activity {
  // The records belong to this address. Changing it would hide every record already in the phone.
  static final String HOME = "https://foldr.invalid/";
  static final int SAVE = 1, OPEN = 2;
  WebView web;
  ValueCallback<Uri[]> chosen;
  String text;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    web.addJavascriptInterface(new Phone(), "Phone");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return file(r.getUrl()); }
      // links to WhatsApp leave the app; nothing else is ever shown inside it
      @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
        if (url.startsWith(HOME)) return false;
        if (url.startsWith("https://wa.me/")) go(new Intent(Intent.ACTION_VIEW, Uri.parse(url)), 0);
        return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
        if (chosen != null) chosen.onReceiveValue(null);
        chosen = done;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("*/*");
        if (!go(i, OPEN)) { chosen.onReceiveValue(null); chosen = null; }
        return true;
      }
    });
    setContentView(web);
    web.loadUrl(HOME);
  }

  boolean go(Intent i, int code) {
    try { if (code == 0) startActivity(i); else startActivityForResult(i, code); return true; }
    catch (ActivityNotFoundException e) { Toast.makeText(this, "This phone has no app for that.", Toast.LENGTH_LONG).show(); return false; }
  }

  WebResourceResponse file(Uri u) {
    String name = u.getPath() == null || u.getPath().length() < 2 ? "index.html" : u.getPath().substring(1), end = name.substring(name.lastIndexOf('.') + 1);
    String type = end.equals("html") ? "text/html" : end.equals("js") ? "text/javascript" : end.equals("css") ? "text/css" : end.equals("png") ? "image/png" : end.equals("woff2") ? "font/woff2" : "application/octet-stream";
    Map<String, String> none = new HashMap<String, String>();
    try { if ("foldr.invalid".equals(u.getHost())) return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, 200, "OK", none, getAssets().open("app/" + name)); }
    catch (IOException e) { /* not one of our files */ }
    return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", none, new ByteArrayInputStream(new byte[0]));
  }

  @Override protected void onActivityResult(int code, int result, Intent data) {
    Uri u = result == RESULT_OK && data != null ? data.getData() : null;
    if (code == OPEN && chosen != null) { chosen.onReceiveValue(u == null ? null : new Uri[] { u }); chosen = null; }
    if (code == SAVE) {
      String said = "cancel";
      if (u != null) try {
        if (text == null) throw new IOException("Android closed the app while choosing a place");
        OutputStream o = getContentResolver().openOutputStream(u, "w");
        if (o == null) throw new IOException("no file");
        try { o.write(text.getBytes("UTF-8")); } finally { o.close(); }
        said = "ok";
      } catch (Exception e) { said = "bad"; }
      text = null;
      web.evaluateJavascript("window.phoneSaved && phoneSaved('" + said + "')", null);
    }
  }

  // an open form closes first; the screens answer "true" when they did that
  @Override public void onBackPressed() {
    web.evaluateJavascript("!!window.goBack && goBack()", new ValueCallback<String>() {
      @Override public void onReceiveValue(String closed) { if ("true".equals(closed)) return; if (web.canGoBack()) web.goBack(); else Main.super.onBackPressed(); }
    });
  }

  /** What the screens may ask the phone to do. */
  class Phone {
    // the person picks the place: this phone, or Google Drive
    @JavascriptInterface public void save(final String name, final String type, final String body) {
      runOnUiThread(new Runnable() { public void run() {
        text = body;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType(type); i.putExtra(Intent.EXTRA_TITLE, name);
        if (!go(i, SAVE)) web.evaluateJavascript("phoneSaved('bad')", null);
      } });
    }
    @JavascriptInterface public void copy(final String s) {
      runOnUiThread(new Runnable() { public void run() { ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Foldr", s)); } });
    }
    @JavascriptInterface public void print(final String name) {
      runOnUiThread(new Runnable() { public void run() { ((PrintManager) getSystemService(PRINT_SERVICE)).print(name, web.createPrintDocumentAdapter(name), new PrintAttributes.Builder().build()); } });
    }
  }
}
