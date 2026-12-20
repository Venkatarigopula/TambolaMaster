package com.tambolamaster.app;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(CallerSpeech.class);
        super.onCreate(state);
    }
}
