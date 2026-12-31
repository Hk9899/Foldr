package app.foldr.shop;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.View;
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
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/** Shows the Foldr screens that are packed inside the app. Anything else the screens ask for is answered with "not found". */
public class Main extends Activity {
  // The records belong to this address. Changing it would hide every record already in the phone.
  static final String HOME = "https://foldr.invalid/";
  static final int SAVE = 1, OPEN = 2, FOLDER = 3, LOCK = 4, KEEP = 7;
  static final long AWAY = 60000; // sending a WhatsApp message and coming back does not ask again
  WebView web;
  ValueCallback<Uri[]> chosen;
  String text;
  boolean open, asking; long left;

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
    // the phone's own bar at the bottom is white like ours; 0x10 is dark buttons on it, which exists since Android 8
    if (Build.VERSION.SDK_INT >= 26) { getWindow().setNavigationBarColor(0xFFFFFFFF); View v = getWindow().getDecorView(); v.setSystemUiVisibility(v.getSystemUiVisibility() | 0x10); }
    web.loadUrl(HOME);
  }

  KeyguardManager guard() { return (KeyguardManager) getSystemService(KEYGUARD_SERVICE); }
  boolean locked() { return kept().getBoolean("lock", false); }
  @Override protected void onStart() {
    super.onStart();
    if (asking || !locked() || open && SystemClock.elapsedRealtime() - left < AWAY) return;
    // no answer means the phone's own lock was removed: then there is nothing to ask, and the shop must still reach its records
    Intent i = guard().createConfirmDeviceCredentialIntent("Foldr", "Unlock to open Foldr");
    open = i == null; asking = !open; web.setVisibility(open ? View.VISIBLE : View.INVISIBLE);
    if (asking) startActivityForResult(i, LOCK);
  }
  @Override protected void onStop() { super.onStop(); if (!asking) left = SystemClock.elapsedRealtime(); }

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
    if (code == LOCK) {
      asking = false; open = result == RESULT_OK; left = SystemClock.elapsedRealtime();
      if (open) web.setVisibility(View.VISIBLE); else finish();
      return;
    }
    Uri u = result == RESULT_OK && data != null ? data.getData() : null;
    if (code == OPEN && chosen != null) { chosen.onReceiveValue(u == null ? null : new Uri[] { u }); chosen = null; }
    if (code == FOLDER) {
      String said = "cancel";
      if (u != null) try {
        getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        // a new mark for each choice, so files from before, or from another phone, are never replaced or removed
        kept().edit().putString("folder", u.toString()).putString("mark", Long.toString(System.currentTimeMillis() / 1000, 36)).apply();
        said = "ok";
      } catch (Exception e) { said = "bad"; }
      tell("phoneFolder", said);
    }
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

  SharedPreferences kept() { return getSharedPreferences("backup", MODE_PRIVATE); }
  void tell(final String who, final String said) { runOnUiThread(new Runnable() { public void run() { web.evaluateJavascript("window." + who + " && " + who + "('" + said + "')", null); } }); }

  // Writes the whole file under another name first, so a stop halfway never harms the last good one.
  synchronized void backUp(String day, String body) throws Exception {
    Uri tree = Uri.parse(kept().getString("folder", "")), dir = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    String end = "-" + kept().getString("mark", "") + ".txt", name = "foldr-auto-" + day + end, half = "foldr-saving" + end;
    Map<String, Uri> old = new HashMap<String, Uri>();
    Cursor c = getContentResolver().query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree)), new String[] { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null);
    if (c == null) throw new IOException("no folder");
    try { while (c.moveToNext()) { String n = c.getString(1); if (n != null && (n.equals(half) || n.startsWith("foldr-auto-") && n.endsWith(end))) old.put(n, DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0))); } } finally { c.close(); }
    if (old.containsKey(half)) DocumentsContract.deleteDocument(getContentResolver(), old.remove(half));
    Uri file = DocumentsContract.createDocument(getContentResolver(), dir, "text/plain", half);
    if (file == null) throw new IOException("no file");
    OutputStream o = getContentResolver().openOutputStream(file, "w");
    if (o == null) throw new IOException("no file");
    try { o.write(body.getBytes("UTF-8")); } finally { o.close(); }
    if (old.containsKey(name)) DocumentsContract.deleteDocument(getContentResolver(), old.remove(name));
    DocumentsContract.renameDocument(getContentResolver(), file, name);
    ArrayList<String> days = new ArrayList<String>(old.keySet()); Collections.sort(days);
    for (int i = 0; i < days.size() - (KEEP - 1); i++) DocumentsContract.deleteDocument(getContentResolver(), old.get(days.get(i)));
  }

  // the screens go one step back and answer "true"; on the first screen the app closes
  @Override public void onBackPressed() {
    web.evaluateJavascript("!!window.goBack && goBack()", new ValueCallback<String>() {
      @Override public void onReceiveValue(String closed) { if (!"true".equals(closed)) Main.super.onBackPressed(); }
    });
  }

  /** What the screens may ask the phone to do. */
  class Phone {
    // a small tick under the finger; the phone's own setting for touch vibration decides if it is felt
    @JavascriptInterface public void tap() { runOnUiThread(new Runnable() { public void run() { web.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY); } }); }
    @JavascriptInterface public boolean hasLock() { return locked(); }
    // false when the phone itself has no fingerprint, PIN or pattern
    @JavascriptInterface public boolean setLock(boolean on) {
      if (on && !guard().isDeviceSecure()) return false;
      open = true; return kept().edit().putBoolean("lock", on).commit();
    }
    // the person picks the place: this phone, or Google Drive
    @JavascriptInterface public void save(final String name, final String type, final String body) {
      runOnUiThread(new Runnable() { public void run() {
        text = body;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType(type); i.putExtra(Intent.EXTRA_TITLE, name);
        if (!go(i, SAVE)) web.evaluateJavascript("phoneSaved('bad')", null);
      } });
    }
    // The picture of a bill goes to the customer's chat. "jid" is not in WhatsApp's own guide: without a chat with that number yet, WhatsApp asks who to send to.
    // Without a number, or without WhatsApp, the phone's Share screen opens. WhatsApp Business goes first, because a shop that has both uses it for customers.
    @JavascriptInterface public void share(final String name, final String png, final String tel) {
      boolean ok = false; final File dir = Share.folder(Main.this), f = new File(dir, name);
      try {
        dir.mkdirs(); File[] old = dir.listFiles(); if (old != null) for (File o : old) o.delete();
        OutputStream o = new FileOutputStream(f); try { o.write(Base64.decode(png, Base64.DEFAULT)); } finally { o.close(); }
        ok = true;
      } catch (Exception e) { /* said below */ }
      final boolean made = ok;
      runOnUiThread(new Runnable() { public void run() {
        if (!made) { Toast.makeText(Main.this, "The photo did not work. Send the bill as text.", Toast.LENGTH_LONG).show(); return; }
        Uri u = Uri.parse("content://app.foldr.shop.bills/" + Uri.encode(name));
        Intent i = new Intent(Intent.ACTION_SEND); i.setType("image/png"); i.putExtra(Intent.EXTRA_STREAM, u); i.setClipData(ClipData.newRawUri("", u)); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (!tel.isEmpty()) for (String app : new String[] { "com.whatsapp.w4b", "com.whatsapp" })
          try { startActivity(new Intent(i).setPackage(app).putExtra("jid", tel + "@s.whatsapp.net")); return; } catch (ActivityNotFoundException e) { /* not on this phone */ }
        go(Intent.createChooser(i, "Send the bill"), 0);
      } });
    }
    @JavascriptInterface public boolean hasFolder() { return kept().contains("folder"); }
    // opens at Documents, because Android does not allow choosing Downloads
    @JavascriptInterface public void pickFolder() {
      runOnUiThread(new Runnable() { public void run() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        i.putExtra("android.provider.extra.INITIAL_URI", DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Documents"));
        if (!go(i, FOLDER)) tell("phoneFolder", "bad");
      } });
    }
    @JavascriptInterface public void autoSave(final String day, final String body) {
      new Thread(new Runnable() { public void run() {
        String said = "ok";
        try { backUp(day, body); } catch (Exception e) { said = "bad"; }
        tell("phoneAuto", said);
      } }).start();
    }
    @JavascriptInterface public void copy(final String s) {
      runOnUiThread(new Runnable() { public void run() { ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Foldr", s)); } });
    }
    @JavascriptInterface public void print(final String name) {
      runOnUiThread(new Runnable() { public void run() { ((PrintManager) getSystemService(PRINT_SERVICE)).print(name, web.createPrintDocumentAdapter(name), new PrintAttributes.Builder().build()); } });
    }
  }
}
