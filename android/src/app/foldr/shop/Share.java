package app.foldr.shop;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Lets the app that the owner picked, such as WhatsApp, read the picture of one bill. It gives nothing else, and only for reading. */
public class Share extends ContentProvider {
  static File folder(android.content.Context c) { return new File(c.getCacheDir(), "bills"); }
  // only the last part of the address is used, so no other file of the app can be asked for
  File file(Uri u) { return new File(folder(getContext()), new File("/" + u.getLastPathSegment()).getName()); }
  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri u) { return "image/png"; }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
    if (!"r".equals(mode)) throw new FileNotFoundException("only for reading");
    return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.MODE_READ_ONLY);
  }
  @Override public Cursor query(Uri u, String[] want, String where, String[] args, String order) {
    if (want == null) want = new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
    Object[] row = new Object[want.length]; File f = file(u);
    for (int i = 0; i < want.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(want[i]) ? f.getName() : OpenableColumns.SIZE.equals(want[i]) ? (Object) f.length() : null;
    MatrixCursor c = new MatrixCursor(want, 1); c.addRow(row); return c;
  }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int update(Uri u, ContentValues v, String where, String[] args) { return 0; }
  @Override public int delete(Uri u, String where, String[] args) { return 0; }
}
