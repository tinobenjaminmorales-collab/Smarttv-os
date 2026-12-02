# Los métodos del puente se llaman desde JavaScript: no deben renombrarse ni borrarse.
-keepattributes JavascriptInterface
-keepclassmembers class os.smartlife.desktop.OsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
