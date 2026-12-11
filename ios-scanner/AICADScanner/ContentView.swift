// Home screen: start a scan, see earlier scans, open a result.
import SwiftUI
import Combine
import SceneKit
import QuickLook

struct ContentView: View {
    @State private var scans: [URL] = ScanStore.list()
    @State private var capturing = false
    @State private var path: [URL] = []
    @AppStorage("preferApple") private var preferApple = true

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Section {
                    Button {
                        capturing = true
                    } label: {
                        Label("New scan", systemImage: "camera.viewfinder").font(.title3.bold())
                    }
                    Text("Put the object where you can walk all the way round it. Tap its base on the screen, then walk slowly around it with the phone about 30° above it. Photos are taken automatically.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                Section("Reconstruction") {
                    Toggle("Use Apple Object Capture when this iPhone supports it", isOn: $preferApple)
                    Text(AppleRecon.isSupported
                         ? "This iPhone supports Apple Object Capture (best quality, textured model)."
                         : "This iPhone does not support Apple Object Capture: the app uses its own on-phone method (outline carving + colours from the photos).")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                if !scans.isEmpty {
                    Section("Scans") {
                        ForEach(scans, id: \.self) { url in
                            NavigationLink(value: url) { Text(url.lastPathComponent) }
                        }
                        .onDelete { set in
                            for i in set { ScanStore.delete(scans[i]) }
                            scans = ScanStore.list()
                        }
                    }
                }
            }
            .navigationTitle("AI CAD Scanner")
            .navigationDestination(for: URL.self) { url in
                ResultView(folder: url, preferApple: preferApple)
            }
        }
        .fullScreenCover(isPresented: $capturing) {
            CaptureView { folder in
                capturing = false
                scans = ScanStore.list()
                if let folder { path = [folder] }
            }
        }
    }
}

@MainActor
final class ProcessModel: ObservableObject {
    @Published var status = "Starting…"
    @Published var fraction = 0.0
    @Published var method = ""
    @Published var mesh: ColoredMesh?
    @Published var scene: SCNScene?
    @Published var appleModel: URL?
    @Published var exports: [URL] = []
    @Published var error: String?
    @Published var busy = false
    private var started = false

    func run(folder: URL, preferApple: Bool) {
        guard !started else { return }
        started = true
        busy = true
        Task {
            defer { busy = false }
            // an earlier result is reused
            let appleOut = folder.appendingPathComponent("model_apple.usdz")
            if preferApple, FileManager.default.fileExists(atPath: appleOut.path) {
                showApple(appleOut)
                return
            }
            if preferApple && AppleRecon.isSupported {
                method = "Apple Object Capture (on this iPhone)"
                do {
                    let url = try await AppleRecon.run(folder: folder) { f in
                        Task { @MainActor in
                            self.fraction = f
                            self.status = "Apple reconstruction: \(Int(f * 100)) %"
                        }
                    }
                    showApple(url)
                    return
                } catch {
                    status = "Apple reconstruction failed (\(error.localizedDescription)). Using the on-phone carving method…"
                }
            }
            method = "Outline carving + photo colours (on this iPhone)"
            do {
                let m = try await Task.detached(priority: .userInitiated) {
                    try Carver.run(folder: folder) { s, f in
                        Task { @MainActor in
                            self.status = s
                            self.fraction = f
                        }
                    }
                }.value
                mesh = m
                scene = makeScene(m)
                let obj = folder.appendingPathComponent("model.obj"), stl = folder.appendingPathComponent("model.stl"), ply = folder.appendingPathComponent("model.ply")
                try? await Task.detached {
                    try Exporter.writeOBJ(m, to: obj)
                    try Exporter.writeSTL(m, to: stl)
                    try Exporter.writePLY(m, to: ply)
                }.value
                exports = [ply, obj, stl].filter { FileManager.default.fileExists(atPath: $0.path) }
                status = "Done"
            } catch {
                self.error = error.localizedDescription
            }
        }
    }

    private func showApple(_ url: URL) {
        appleModel = url
        scene = try? SCNScene(url: url)
        scene?.background.contents = UIColor(red: 0.07, green: 0.1, blue: 0.11, alpha: 1)
        exports = [url]
        method = "Apple Object Capture (on this iPhone)"
        status = "Done"
    }
}

struct ResultView: View {
    let folder: URL
    let preferApple: Bool
    @StateObject private var model = ProcessModel()
    @State private var quickLook: URL?

    var body: some View {
        VStack(spacing: 12) {
            if let scene = model.scene {
                SceneView(scene: scene, options: [.allowsCameraControl, .autoenablesDefaultLighting])
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                if let m = model.mesh {
                    let s = m.size
                    Text(String(format: "Size: %.0f × %.0f × %.0f mm (W × H × D)", s.x, s.y, s.z))
                        .font(.headline)
                }
                Text(model.method).font(.footnote).foregroundStyle(.secondary)
                HStack {
                    ForEach(model.exports, id: \.self) { url in
                        ShareLink(item: url) { Label(url.pathExtension.uppercased(), systemImage: "square.and.arrow.up") }
                            .buttonStyle(.bordered)
                    }
                    if let usdz = model.appleModel {
                        Button { quickLook = usdz } label: { Label("AR", systemImage: "arkit") }
                            .buttonStyle(.borderedProminent)
                    }
                }
            } else if let err = model.error {
                Spacer()
                Image(systemName: "exclamationmark.triangle").font(.largeTitle)
                Text(err).multilineTextAlignment(.center).padding()
                Spacer()
            } else {
                Spacer()
                ProgressView(value: model.fraction).padding(.horizontal, 40)
                Text(model.status).multilineTextAlignment(.center).padding()
                Text(model.method).font(.footnote).foregroundStyle(.secondary)
                Spacer()
            }
            ShareLink(item: folder.appendingPathComponent("images", isDirectory: true)) {
                Label("Share the photos of this scan", systemImage: "photo.on.rectangle")
            }
            .font(.footnote)
            .padding(.bottom, 8)
        }
        .padding(.horizontal)
        .navigationTitle(folder.lastPathComponent)
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { model.run(folder: folder, preferApple: preferApple) }
        .quickLookPreview($quickLook)
    }
}
