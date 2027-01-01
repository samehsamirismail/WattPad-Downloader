package io.github.samehsamirismail.samirbookstore;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.text.InputType;
import android.view.View;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.MimeTypeMap;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Shows the website in a full-screen view and adds what a web view lacks: file choosing, downloads and the back button. */
public class MainActivity extends Activity {
    private static final String CHANGE = "change-address";
    private static final int PICK_FILE = 1;
    private static final Pattern ENCODED_NAME = Pattern.compile("filename\\*=UTF-8''([^;]+)", Pattern.CASE_INSENSITIVE);

    private SharedPreferences settings;
    private FrameLayout root;
    private WebView web;
    private View notice;
    private String site;
    private ValueCallback<Uri[]> fileAnswer;
    private boolean changing;

    private boolean failed;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        settings = getSharedPreferences("settings", MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.paper));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) { // Android 10 keeps the page clear of the bars and the keyboard by itself
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets used = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(used.left, used.top, used.right, used.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        addWebView();

        site = BuildConfig.SITE_URL.isEmpty() ? settings.getString("site", null) : BuildConfig.SITE_URL;
        if (BuildConfig.SITE_URL.isEmpty()) {
            // The way back to the address screen when a wrong address opens without an error.
            ShortcutInfo change = new ShortcutInfo.Builder(this, "change")
                    .setShortLabel(getString(R.string.change))
                    .setIntent(new Intent(CHANGE, null, this, MainActivity.class))
                    .build();
            new Thread(() -> getSystemService(ShortcutManager.class).setDynamicShortcuts(List.of(change))).start();
        }
        if (site == null || CHANGE.equals(getIntent().getAction())) showSetup();
        else if (state == null || web.restoreState(state) == null) web.loadUrl(site);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (CHANGE.equals(intent.getAction())) showSetup();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush(); // keeps the person signed in if the system stops the app
    }

    @Override
    protected void onDestroy() {
        root.removeView(web);
        web.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation") // the manifest keeps this callback on, and it works from Android 10
    public void onBackPressed() {
        if (changing && web.getUrl() != null) {
            changing = false;
            if (failed) showOffline();
            else hideNotice();
        } else if (notice == null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    // The website is this app's whole interface and needs scripts. Other sites open in the browser.
    @SuppressLint("SetJavaScriptEnabled")
    private void addWebView() {
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!request.isForMainFrame() || site.equals(SiteAddress.origin(url.toString()))) return false;
                if (List.of("http", "https", "mailto").contains(String.valueOf(url.getScheme()))) open(new Intent(Intent.ACTION_VIEW, url));
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap icon) {
                failed = false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame()) return;
                failed = true;
                showOffline();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!failed && !changing) hideNotice();
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                recreate(); // without this the system stops the whole app
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> answer, FileChooserParams params) {
                if (fileAnswer != null) fileAnswer.onReceiveValue(null);
                fileAnswer = answer;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes(params.getAcceptTypes()));
                try {
                    startActivityForResult(pick, PICK_FILE);
                    return true;
                } catch (ActivityNotFoundException e) {
                    fileAnswer = null;
                    toast(R.string.no_app);
                    return false;
                }
            }
        });
        web.setDownloadListener((url, agent, disposition, type, size) -> download(url, agent, disposition, type));
        root.addView(web);
    }

    /** The site lists endings such as .docx, but Android's file picker only understands MIME types. */
    private static String[] mimeTypes(String[] accepted) {
        Set<String> types = new LinkedHashSet<>();
        for (String list : accepted) {
            for (String one : list.split(",")) {
                String item = one.trim();
                String type = item.startsWith(".") ? MimeTypeMap.getSingleton().getMimeTypeFromExtension(item.substring(1)) : item;
                if (type != null && !type.isEmpty()) types.add(type);
            }
        }
        return types.isEmpty() ? new String[] { "*/*" } : types.toArray(new String[0]);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_FILE || fileAnswer == null) return;
        fileAnswer.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        fileAnswer = null;
    }

    private void download(String url, String agent, String disposition, String type) {
        if (!site.equals(SiteAddress.origin(url))) return;
        // The encoded name comes first, because only it can hold an Arabic title.
        Matcher encoded = ENCODED_NAME.matcher(disposition);
        String name = encoded.find() ? Uri.decode(encoded.group(1)) : URLUtil.guessFileName(url, disposition, type);
        try {
            getSystemService(DownloadManager.class).enqueue(new DownloadManager.Request(Uri.parse(url))
                    .addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url))
                    .addRequestHeader("User-Agent", agent)
                    .setMimeType(type)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_")));
            toast(R.string.downloading);
        } catch (RuntimeException e) { // thrown when Downloads is missing or the download service is turned off
            toast(R.string.download_failed);
        }
    }

    private void open(Intent intent) {
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            toast(R.string.no_app);
        }
    }

    private void toast(int text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    private void showSetup() {
        if (!BuildConfig.SITE_URL.isEmpty()) return;
        changing = true;
        LinearLayout box = showNotice(R.string.setup_title, getString(R.string.setup_text));
        EditText address = new EditText(this);
        address.setHint(R.string.address);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setImeOptions(EditorInfo.IME_ACTION_GO);
        address.setSingleLine(true);
        address.setText(site);
        box.addView(address);
        Runnable connect = () -> {
            String typed = SiteAddress.parse(address.getText().toString());
            if (typed == null) {
                address.setError(getString(R.string.bad_address));
                return;
            }
            site = typed;
            settings.edit().putString("site", site).apply();
            changing = false;
            getSystemService(InputMethodManager.class).hideSoftInputFromWindow(address.getWindowToken(), 0);
            web.loadUrl(site);
        };
        address.setOnEditorActionListener((view, action, event) -> { connect.run(); return true; });
        addButton(box, R.string.open, connect);
    }

    private void showOffline() {
        if (changing) return;
        LinearLayout box = showNotice(R.string.offline_title, getString(R.string.offline_text, site));
        addButton(box, R.string.retry, web::reload);
        if (BuildConfig.SITE_URL.isEmpty()) addButton(box, R.string.change, this::showSetup);
    }

    private LinearLayout showNotice(int title, String text) {
        hideNotice();
        int gap = (int) (24 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(gap, gap * 2, gap, gap);
        for (int i = 0; i < 2; i++) {
            TextView line = new TextView(this);
            line.setText(i == 0 ? getString(title) : text);
            line.setTextSize(i == 0 ? 24 : 16);
            line.setTextColor(getColor(R.color.ink));
            line.setPadding(0, 0, 0, gap / 2);
            line.setAccessibilityHeading(i == 0);
            box.addView(line);
        }
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(getColor(R.color.paper));
        scroll.setFocusable(false); // or a keyboard turns the whole page gray
        scroll.addView(box);
        root.addView(scroll);
        notice = scroll;
        web.setVisibility(View.INVISIBLE); // also keeps screen readers away from the page behind
        return box;
    }

    private void addButton(LinearLayout box, int label, Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setOnClickListener((view) -> action.run());
        box.addView(button);
    }

    private void hideNotice() {
        if (notice != null) root.removeView(notice);
        notice = null;
        web.setVisibility(View.VISIBLE);
    }
}
