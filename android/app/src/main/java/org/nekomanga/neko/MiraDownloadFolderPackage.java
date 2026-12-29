package org.nekomanga.neko;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BaseActivityEventListener;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.uimanager.ViewManager;
import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.List;

public final class MiraDownloadFolderPackage implements ReactPackage {
  @Override
  public List<NativeModule> createNativeModules(ReactApplicationContext context) {
    return Collections.singletonList(new FolderModule(context));
  }

  @Override
  public List<ViewManager> createViewManagers(ReactApplicationContext context) {
    return Collections.emptyList();
  }

  public static final class FolderModule extends ReactContextBaseJavaModule {
    private static final int PICK_FOLDER = 4129;
    private final ReactApplicationContext context;
    private Promise pendingPicker;

    FolderModule(ReactApplicationContext context) {
      super(context);
      this.context = context;
      context.addActivityEventListener(new BaseActivityEventListener() {
        @Override
        public void onActivityResult(Activity activity, int request, int result, Intent data) {
          if (request != PICK_FOLDER || pendingPicker == null) return;
          Promise promise = pendingPicker;
          pendingPicker = null;
          Uri tree = data == null ? null : data.getData();
          if (result != Activity.RESULT_OK || tree == null) {
            promise.resolve(null);
            return;
          }
          try {
            Uri folder = treeDocument(tree);
            String name = DocumentsContract.getTreeDocumentId(tree);
            try (Cursor cursor = resolver().query(folder,
                new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
              if (cursor != null && cursor.moveToFirst()) name = cursor.getString(0);
            }
            resolver().takePersistableUriPermission(tree,
                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            var value = Arguments.createMap();
            value.putString("uri", tree.toString());
            value.putString("name", name);
            promise.resolve(value);
          } catch (Exception error) {
            promise.reject("FOLDER_PERMISSION", error);
          }
        }
      });
    }

    @Override
    public String getName() {
      return "MiraDownloadFolder";
    }

    private ContentResolver resolver() {
      return context.getContentResolver();
    }

    private Uri treeDocument(Uri tree) {
      return DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }

    @ReactMethod
    public void choose(Promise promise) {
      context.runOnUiQueueThread(() -> {
        Activity activity = context.getCurrentActivity();
        if (activity == null || pendingPicker != null) {
          promise.reject("FOLDER_PICKER", "The folder picker is unavailable.");
          return;
        }
        pendingPicker = promise;
        try {
          Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
          intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
              | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
          activity.startActivityForResult(intent, PICK_FOLDER);
        } catch (Exception error) {
          pendingPicker = null;
          promise.reject("FOLDER_PICKER", error);
        }
      });
    }

    @ReactMethod
    public void mkdir(String tree, String name, Promise promise) {
      try {
        Uri folder = DocumentsContract.createDocument(resolver(), treeDocument(Uri.parse(tree)),
            DocumentsContract.Document.MIME_TYPE_DIR, name);
        if (folder == null) throw new IllegalStateException("Could not create a download folder.");
        promise.resolve(folder.toString());
      } catch (Exception error) {
        promise.reject("FOLDER_CREATE", error);
      }
    }

    @ReactMethod
    public void copyPage(String folder, String name, String temporaryFile, String mime, Promise promise) {
      Uri page = null;
      try {
        File file = new File(temporaryFile).getCanonicalFile();
        File cache = context.getCacheDir().getCanonicalFile();
        if (!file.getParentFile().equals(cache) || !file.getName().startsWith("mira-download-")) {
          throw new IllegalArgumentException("Invalid temporary page.");
        }
        page = DocumentsContract.createDocument(resolver(), Uri.parse(folder), mime, name);
        if (page == null) throw new IllegalStateException("Could not create a page.");
        try (FileInputStream input = new FileInputStream(file);
            OutputStream output = resolver().openOutputStream(page)) {
          if (output == null) throw new IllegalStateException("Could not open the page.");
          byte[] buffer = new byte[32768];
          for (int read = input.read(buffer); read != -1; read = input.read(buffer)) {
            output.write(buffer, 0, read);
          }
        }
        promise.resolve(page.toString());
      } catch (Exception error) {
        if (page != null) {
          try {
            DocumentsContract.deleteDocument(resolver(), page);
          } catch (Exception ignored) {
            // The chapter folder is removed when the download fails.
          }
        }
        promise.reject("FOLDER_WRITE", error);
      }
    }

    @ReactMethod
    public void exists(String uri, Promise promise) {
      try (Cursor cursor = resolver().query(Uri.parse(uri),
          new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID}, null, null, null)) {
        promise.resolve(cursor != null && cursor.moveToFirst());
      } catch (Exception error) {
        promise.reject("FOLDER_ACCESS", error);
      }
    }

    @ReactMethod
    public void remove(String uri, Promise promise) {
      try {
        if (!DocumentsContract.deleteDocument(resolver(), Uri.parse(uri))) {
          throw new IllegalStateException("Could not remove the chapter folder.");
        }
        promise.resolve(null);
      } catch (Exception error) {
        promise.reject("FOLDER_DELETE", error);
      }
    }
  }
}
