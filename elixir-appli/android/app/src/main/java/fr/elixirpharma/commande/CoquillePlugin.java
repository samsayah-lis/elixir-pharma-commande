package fr.elixirpharma.commande;

import android.Manifest;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Ce que ce binaire sait faire, lu par le site avant d'ouvrir les notifications (src/natif/notifications-natif.js).
 * fcm : vrai seulement si Firebase est embarqué (google-services.json présent à la construction, d'où la ressource
 * google_app_id). Sans lui, PushNotifications.register() arrêterait l'appli : le site ne l'appelle jamais.
 * camera : demande l'autorisation de l'appareil photo AVANT d'ouvrir le lecteur de code-barres (src/natif/scanner.js),
 * dont la fenêtre de refus est en anglais et ne se traduit pas ; le site affiche alors son propre message.
 */
@CapacitorPlugin(name = "Coquille", permissions = { @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }) })
public class CoquillePlugin extends Plugin {

    @PluginMethod
    public void etat(PluginCall call) {
        JSObject etat = new JSObject();
        int id = getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName());
        etat.put("fcm", id != 0);
        call.resolve(etat);
    }

    @PluginMethod
    public void camera(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) repondreCamera(call);
        else requestPermissionForAlias("camera", call, "retourCamera");
    }

    @PermissionCallback
    private void retourCamera(PluginCall call) {
        repondreCamera(call);
    }

    private void repondreCamera(PluginCall call) {
        JSObject r = new JSObject();
        r.put("camera", getPermissionState("camera").toString());   // granted | denied | prompt | prompt-with-rationale
        call.resolve(r);
    }
}
