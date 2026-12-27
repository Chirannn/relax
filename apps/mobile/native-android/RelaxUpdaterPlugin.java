package com.relax.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "RelaxUpdater")
public class RelaxUpdaterPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getInstalledVersion(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo info = pm.getPackageInfo(getContext().getPackageName(), 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject res = new JSObject();
            res.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            res.put("versionCode", versionCode);
            res.put("packageName", getContext().getPackageName());
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Unable to read installed version: " + e.getMessage());
        }
    }

    @PluginMethod
    public void downloadAndInstallUpdate(PluginCall call) {
        String downloadUrl = call.getString("url");
        String expectedSha256 = call.getString("sha256", "");
        if (downloadUrl == null || !downloadUrl.startsWith("https://")) {
            call.reject("Valid HTTPS download URL is required.");
            return;
        }

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(downloadUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.connect();

                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    call.reject("Download failed with HTTP " + status);
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                File updatesDir = new File(getContext().getCacheDir(), "updates");
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs();
                }
                File apkFile = new File(updatesDir, "relax-update.apk");

                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                byte[] buffer = new byte[16384];
                long downloaded = 0L;
                int lastReportedPct = -1;

                try (
                    InputStream in = conn.getInputStream();
                    FileOutputStream out = new FileOutputStream(apkFile)
                ) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        downloaded += read;
                        if (totalBytes > 0) {
                            int pct = (int) ((downloaded * 100L) / totalBytes);
                            if (pct >= lastReportedPct + 5 || pct == 100) {
                                lastReportedPct = pct;
                                JSObject progress = new JSObject();
                                progress.put("progress", pct);
                                progress.put("downloadedBytes", downloaded);
                                progress.put("totalBytes", totalBytes);
                                notifyListeners("updateDownloadProgress", progress);
                            }
                        }
                    }
                }

                if (expectedSha256 != null && !expectedSha256.isEmpty()) {
                    byte[] hashBytes = digest.digest();
                    StringBuilder hex = new StringBuilder();
                    for (byte b : hashBytes) {
                        hex.append(String.format(Locale.US, "%02x", b));
                    }
                    if (!hex.toString().equalsIgnoreCase(expectedSha256.trim())) {
                        apkFile.delete();
                        call.reject("APK integrity check failed (SHA-256 mismatch).");
                        return;
                    }
                }

                Uri contentUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);

                JSObject res = new JSObject();
                res.put("started", true);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Update download failed: " + e.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
