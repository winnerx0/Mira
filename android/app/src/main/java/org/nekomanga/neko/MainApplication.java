package org.nekomanga.neko;

import android.app.Application;
import com.facebook.react.PackageList;
import com.facebook.react.ReactApplication;
import com.facebook.react.ReactHost;
import com.facebook.react.ReactNativeApplicationEntryPoint;
import com.facebook.react.defaults.DefaultReactHost;
import java.util.Collections;

public class MainApplication extends Application implements ReactApplication {
  private ReactHost reactHost;

  @Override
  public ReactHost getReactHost() {
    if (reactHost == null) {
      reactHost =
          DefaultReactHost.getDefaultReactHost(
              getApplicationContext(),
              new PackageList(this).getPackages(),
              "index",
              "index.android.bundle",
              null,
              null,
              BuildConfig.DEBUG,
              Collections.emptyList(),
              exception -> {
                throw new RuntimeException(exception);
              },
              null);
    }
    return reactHost;
  }

  @Override
  public void onCreate() {
    super.onCreate();
    ReactNativeApplicationEntryPoint.loadReactNative(this);
  }
}
