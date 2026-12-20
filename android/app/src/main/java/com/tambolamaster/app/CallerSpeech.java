package com.tambolamaster.app;

import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.*;

@CapacitorPlugin(name="CallerSpeech")
public class CallerSpeech extends Plugin {
    private TextToSpeech engine;
    private PluginCall waiting, current;
    private final Map<String,Voice> available = new TreeMap<>();
    private boolean initialized;

    @PluginMethod public void quit(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            call.resolve();
            getActivity().finishAndRemoveTask();
        });
    }

    @Override public synchronized void load() {
        engine = new TextToSpeech(getContext(), this::ready);
    }

    private synchronized void ready(int status) {
        initialized = true;
        if (status == TextToSpeech.SUCCESS && engine != null) {
            engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                public void onStart(String id) {}
                public void onDone(String id) { finish(id,true); }
                public void onError(String id) { finish(id,false); }
            });
            Set<Voice> set = engine.getVoices();
            if (set != null) for (Voice v : set)
                if (!v.isNetworkConnectionRequired() && (v.getFeatures() == null || !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)))
                    available.put(v.getName(),v);
        }
        if (waiting != null) { voices(waiting); waiting = null; }
    }

    @PluginMethod public synchronized void voices(PluginCall call) {
        if (!initialized) { waiting = call; return; }
        JSArray list = new JSArray();
        for (Voice v : available.values()) {
            JSObject obj = new JSObject();
            obj.put("name",v.getName());
            obj.put("lang",v.getLocale().toLanguageTag());
            obj.put("localService",true);
            list.put(obj);
        }
        JSObject result = new JSObject();
        result.put("list",list);
        call.resolve(result);
    }

    private synchronized void finish(String id, boolean ok) {
        if (current == null || !current.getCallbackId().equals(id)) return;
        if (ok) current.resolve(); else current.reject("Speech interrupted");
        current = null;
    }

    @PluginMethod public synchronized void say(PluginCall call) {
        Voice v = available.get(call.getString("name"));
        if (v == null || engine.setVoice(v) != TextToSpeech.SUCCESS) {
            call.reject("Voice unavailable"); return;
        }
        if (current != null) finish(current.getCallbackId(),false);
        current = call;
        engine.setSpeechRate((float) call.getData().optDouble("rate",1));
        Bundle params = new Bundle();
        params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME,(float) call.getData().optDouble("volume",1));
        String id = call.getCallbackId();
        if (engine.speak(call.getString("text"),TextToSpeech.QUEUE_FLUSH,params,id) == TextToSpeech.ERROR)
            finish(id,false);
    }

    @PluginMethod public synchronized void stop(PluginCall call) {
        if (engine != null) engine.stop();
        if (current != null) finish(current.getCallbackId(),false);
        call.resolve();
    }

    @Override protected synchronized void handleOnDestroy() {
        if (engine != null) { engine.stop(); engine.shutdown(); engine = null; }
    }
}
