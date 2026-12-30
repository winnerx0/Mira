package org.nekomanga.neko;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.uimanager.ViewManager;
import java.io.File;
import java.util.Collections;
import java.util.List;

public final class MiraUpdatePackage implements ReactPackage {
  @Override
  public List<NativeModule> createNativeModules(ReactApplicationContext context) {
    return Collections.singletonList(new Installer(context));
  }

  @Override
  public List<ViewManager> createViewManagers(ReactApplicationContext context) {
    return Collections.emptyList();
  }

  public static final class Installer extends ReactContextBaseJavaModule {
    private final ReactApplicationContext context;

    Installer(ReactApplicationContext context) {
      super(context);
      this.context = context;
    }

    @Override
    public String getName() {
      return "MiraUpdateInstaller";
    }

    @ReactMethod
    public void open(String version, Promise promise) {
      try {
        if (!version.matches("[0-9]+\\.[0-9]+\\.[0-9]+")) {
          throw new IllegalArgumentException("Invalid update version.");
        }
        File apk = new File(context.getCacheDir(), "mira-update-" + version + ".apk");
        String packageName = context.getPackageName();
        PackageInfo metadata = context.getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
        if (metadata == null || !packageName.equals(metadata.packageName)
            || !version.equals(metadata.versionName)) {
          throw new IllegalArgumentException("The downloaded APK is not the requested Mira version.");
        }

        if (!context.getPackageManager().canRequestPackageInstalls()) {
          Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
              Uri.parse("package:" + packageName));
          settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
          context.startActivity(settings);
          promise.resolve("permission");
          return;
        }

        Uri uri = FileProvider.getUriForFile(context, packageName + ".provider", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        context.startActivity(intent);
        promise.resolve("installer");
      } catch (Exception error) {
        promise.reject("UPDATE_INSTALL", error);
      }
    }
  }
}
