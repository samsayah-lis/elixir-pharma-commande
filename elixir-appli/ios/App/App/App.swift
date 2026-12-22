import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    // Écran de lancement tenu ici, plein écran : celui du plugin se place dans la vue web, donc décalé par la zone sûre.
    @State private var lancement = true

    var body: some Scene {
        WindowGroup {
            ZStack {
                // Bandes de l'horloge et de la barre de gestes : pétrole, la couleur de l'en-tête du site.
                Color(red: 15 / 255, green: 45 / 255, blue: 61 / 255)
                    .ignoresSafeArea()
                // La page tient dans la zone sûre : rien ne défile sous l'horloge ni sous la barre de gestes,
                // sans rien changer au site (pas de viewport-fit=cover). Le clavier ne redimensionne pas la vue.
                CapacitorView()
                    .ignoresSafeArea(.keyboard)
                if lancement {
                    // Même composition que LaunchScreen.storyboard (fond pétrole, croix de 160 points au centre de
                    // l'écran) : aucun saut entre l'écran de lancement du système et celui-ci.
                    ZStack {
                        Color(red: 15 / 255, green: 45 / 255, blue: 61 / 255)
                        Image("Croix")
                            .resizable()
                            .frame(width: 160, height: 160)
                    }
                    .ignoresSafeArea()
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
                    .transition(.opacity)
                }
            }
            .task {
                try? await Task.sleep(nanoseconds: 1_600_000_000)
                withAnimation(.easeOut(duration: 0.25)) { lancement = false }
            }
            .onOpenURL { url in
                SceneDelegateProxy.shared.handle(openURL: url)
            }
            .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                SceneDelegateProxy.shared.handle(userActivity: activity)
            }
        }
    }
}
