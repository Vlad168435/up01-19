package ru.edu.dogovor19;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.AtomicFile;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String PAGE = "https://" + HOST + "/index.html";
    private static final int CAMERA_REQUEST = 19;
    private WebView web;
    private PermissionRequest pendingCamera;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(18, 27, 49));
        getWindow().setNavigationBarColor(Color.rgb(18, 27, 49));
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new RecordFile(), "DogovorFile");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !PAGE.equals(request.getUrl().toString());
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    if ("GET".equals(request.getMethod()) && PAGE.equals(request.getUrl().toString())) {
                        return new WebResourceResponse("text/html", "UTF-8", getAssets().open("index.html"));
                    }
                } catch (IOException error) {
                    Log.e("Dogovor", "Cannot read packaged page", error);
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                Uri origin = request.getOrigin();
                if (!"https".equals(origin.getScheme()) || !HOST.equals(origin.getHost()) ||
                    !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    grantVideo(request);
                } else if (pendingCamera == null) {
                    pendingCamera = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_REQUEST);
                } else {
                    request.deny();
                }
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingCamera == request) pendingCamera = null;
            }
        });
        setContentView(web);
        web.loadUrl(PAGE);
    }

    private void grantVideo(PermissionRequest request) {
        request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != CAMERA_REQUEST || pendingCamera == null) return;
        PermissionRequest request = pendingCamera;
        pendingCamera = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) grantVideo(request);
        else request.deny();
    }

    @Override protected void onDestroy() {
        if (pendingCamera != null) pendingCamera.deny();
        pendingCamera = null;
        web.removeJavascriptInterface("DogovorFile");
        web.destroy();
        super.onDestroy();
    }

    public final class RecordFile {
        private final AtomicFile file = new AtomicFile(new File(getFilesDir(), "records.json"));

        @JavascriptInterface public synchronized String read() {
            try {
                return new String(file.readFully(), StandardCharsets.UTF_8);
            } catch (FileNotFoundException missing) {
                return file.getBaseFile().exists() ? "" : null;
            } catch (IOException error) {
                Log.e("Dogovor", "Cannot read records", error);
                return "";
            }
        }

        @JavascriptInterface public synchronized boolean write(String contents) {
            FileOutputStream output = null;
            try {
                output = file.startWrite();
                output.write(contents.getBytes(StandardCharsets.UTF_8));
                file.finishWrite(output);
                return true;
            } catch (IOException error) {
                file.failWrite(output);
                Log.e("Dogovor", "Cannot write records", error);
                return false;
            }
        }
    }
}
