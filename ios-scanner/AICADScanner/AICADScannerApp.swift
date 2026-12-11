// AI CAD STUDIO Scanner — iPhone app entry point.
// Everything runs on the phone: ARKit camera tracking, automatic capture, reconstruction, viewer, export.
import SwiftUI

@main
struct AICADScannerApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.dark)
        }
    }
}
