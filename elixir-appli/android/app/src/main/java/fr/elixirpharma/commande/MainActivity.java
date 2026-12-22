package fr.elixirpharma.commande;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CoquillePlugin.class);   // avant super.onCreate : le pont se construit avec la liste des plugins
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
