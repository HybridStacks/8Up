# Keep the JS bridge entry points used from the WebView.
-keepclassmembers class com.hybridstack.eightup.MainActivity$ExportBridge {
    @android.webkit.JavascriptInterface <methods>;
}
