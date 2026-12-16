package com.hprasath.spendwise;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SpendHushSupport")
public final class SupportPlugin extends Plugin {
    @PluginMethod public void compose(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                String version = getContext().getPackageManager()
                    .getPackageInfo(getContext().getPackageName(), 0).versionName;
                String body = "Please describe what happened here.\r\n\r\nSpendHush " + version
                    + " (Android " + Build.VERSION.RELEASE + ")";
                Uri draft = Uri.parse("mailto:spendhush.support@gmail.com?subject="
                    + Uri.encode("SpendHush support") + "&body=" + Uri.encode(body));
                getActivity().startActivity(new Intent(Intent.ACTION_SENDTO, draft));
                call.resolve();
            } catch (Exception unavailable) {
                call.reject("Could not open an email app.");
            }
        });
    }
}