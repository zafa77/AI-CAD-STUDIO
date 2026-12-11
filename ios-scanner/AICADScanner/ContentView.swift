// Home screen: start a scan, see earlier scans, open a result.
import SwiftUI
import Combine
import SceneKit
import QuickLook
import ImageIO
import UIKit

enum Theme {
    static let lime = Color(red: 0.72, green: 0.95, blue: 0.36)
    static let mint = Color(red: 0.42, green: 0.86, blue: 0.62)
    static let bg = Color(red: 0.05, green: 0.07, blue: 0.08)
}

struct ContentView: View {
    @State private var scans: [URL] = ScanStore.list()
    @State private var capturing = false
    @State private var path: [URL] = []
    @AppStorage("preferApple") private var preferApple = true

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    header
                    scanButton
                    if scans.isEmpty { emptyHint } else { scanList }
                    footer
                }
                .padding(20)
            }
            .background(Theme.bg.ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: URL.self) { url in
                ResultView(folder: url, preferApple: preferApple)
            }
        }
        .tint(Theme.lime)
        .fullScreenCover(isPresented: $capturing) {
            CaptureView { folder in
                capturing = false
                scans = ScanStore.list()
                if let folder { path = [folder] }
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("AI CAD Scanner")
                .font(.system(size: 34, weight: .bold, design: .rounded))
            Text("Turn a real object into a coloured 3D model, right on your iPhone.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .padding(.top, 16)
    }

    private var scanButton: some View {
        Button { capturing = true } label: {
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    Image(systemName: "viewfinder")
                        .font(.system(size: 30, weight: .semibold))
                    Spacer()
                    Image(systemName: "arrow.right.circle.fill")
                        .font(.system(size: 32))
                }
                Text("Scan an object")
                    .font(.title2.bold())
                VStack(alignment: .leading, spacing: 8) {
                    StepRow(n: 1, text: "Tap the table next to the object")
                    StepRow(n: 2, text: "Walk slowly all the way around it")
                    StepRow(n: 3, text: "Get the 3D model with colours")
                }
            }
            .foregroundStyle(Color.black)
            .padding(22)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(LinearGradient(colors: [Theme.lime, Theme.mint], startPoint: .topLeading, endPoint: .bottomTrailing),
                        in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    private var emptyHint: some View {
        HStack(spacing: 14) {
            Image(systemName: "cube.transparent")
                .font(.system(size: 30))
                .foregroundStyle(Theme.lime)
            VStack(alignment: .leading, spacing: 4) {
                Text("No scans yet").font(.headline)
                Text("Your 3D models will appear here.").font(.subheadline).foregroundStyle(.secondary)
            }
            Spacer()
        }
        .padding(18)
        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private var scanList: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Your scans").font(.title3.bold())
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 16) {
                ForEach(scans, id: \.self) { url in
                    NavigationLink(value: url) { ScanCard(folder: url) }
                        .buttonStyle(.plain)
                        .contextMenu {
                            Button(role: .destructive) {
                                ScanStore.delete(url)
                                scans = ScanStore.list()
                            } label: {
                                Label("Delete scan", systemImage: "trash")
                            }
                        }
                }
            }
            Text("Touch and hold a scan to delete it.")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
    }

    private var footer: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("Best with matte objects, good light and space to walk around.", systemImage: "lightbulb")
            Label("Everything runs on this iPhone, no internet needed.", systemImage: "lock.iphone")
        }
        .font(.caption)
        .foregroundStyle(.secondary)
        .padding(.top, 4)
    }
}

struct StepRow: View {
    let n: Int
    let text: String
    var body: some View {
        HStack(spacing: 10) {
            Text("\(n)")
                .font(.caption.bold())
                .frame(width: 22, height: 22)
                .background(Color.black.opacity(0.15), in: Circle())
            Text(text).font(.subheadline.weight(.medium))
        }
    }
}

struct ScanInfo {
    var title: String
    var photos: Int
}

func scanInfo(_ folder: URL) -> ScanInfo {
    let dir = folder.appendingPathComponent("images")
    let names = (try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []
    let photos = names.filter { $0.hasPrefix("img_") }.count
    var title = folder.lastPathComponent
    if let rec = try? ScanStore.load(folder) {
        title = rec.created.formatted(.dateTime.day().month(.abbreviated).hour().minute())
    }
    return ScanInfo(title: title, photos: photos)
}

func scanThumbnail(_ folder: URL) -> UIImage? {
    let dir = folder.appendingPathComponent("images")
    let names = ((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []).filter { $0.hasPrefix("img_") }.sorted()
    guard let first = names.first,
          let src = CGImageSourceCreateWithURL(dir.appendingPathComponent(first) as CFURL, nil) else { return nil }
    let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                 kCGImageSourceThumbnailMaxPixelSize: 360,
                                 kCGImageSourceCreateThumbnailWithTransform: true]
    guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
    // camera frames are stored sideways (landscape): turn them upright for the card
    return UIImage(cgImage: cg, scale: 1, orientation: cg.width > cg.height ? .right : .up)
}

struct ScanCard: View {
    let folder: URL
    @State private var thumb: UIImage?
    @State private var info = ScanInfo(title: "", photos: 0)

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ZStack {
                Rectangle().fill(Color.white.opacity(0.06))
                if let thumb {
                    Image(uiImage: thumb).resizable().scaledToFill()
                } else {
                    Image(systemName: "cube").font(.title).foregroundStyle(.secondary)
                }
            }
            .frame(height: 160)
            .frame(maxWidth: .infinity)
            .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            Text(info.title).font(.subheadline.bold()).lineLimit(1)
            Text("\(info.photos) photos").font(.caption).foregroundStyle(.secondary)
        }
        .contentShape(Rectangle())
        .task {
            thumb = scanThumbnail(folder)
            info = scanInfo(folder)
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
    @Published var pointOfView: SCNNode?
    @Published var appleModel: URL?
    @Published var exports: [URL] = []
    @Published var error: String?
    @Published var busy = false
    @Published var spinning = true
    @Published var arURL: URL?
    @Published var preparingAR = false
    @Published var arFailed = false
    private var spinNode: SCNNode?
    private var modelNode: SCNNode?
    private var folder: URL?
    private var started = false

    func run(folder: URL, preferApple: Bool) {
        guard !started else { return }
        started = true
        self.folder = folder
        busy = true
        Task {
            defer { busy = false }
            // an earlier Apple result is reused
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
                    status = "Apple reconstruction failed (\(error.localizedDescription)). Using the on-phone method…"
                }
            }
            method = "Outline + colour carving, photo texture (on this iPhone)"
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
                let built = makeScene(m)
                scene = built.scene
                pointOfView = built.camera
                spinNode = built.spin
                modelNode = built.model
                status = "Saving the files…"
                let ply = folder.appendingPathComponent("model.ply"), stl = folder.appendingPathComponent("model.stl")
                let obj = try? await Task.detached { () throws -> URL in
                    try Exporter.writePLY(m, to: ply)
                    try Exporter.writeSTL(m, to: stl)
                    return try Exporter.writeTexturedOBJ(m, folder: folder)
                }.value
                var list = [ply]
                if let obj { list.append(obj) }
                list.append(stl)
                exports = list.filter { FileManager.default.fileExists(atPath: $0.path) }
                status = "Done"
            } catch {
                self.error = error.localizedDescription
            }
        }
    }

    func toggleSpin() {
        guard let node = spinNode else { return }
        if spinning {
            node.removeAction(forKey: "spin")
        } else {
            node.runAction(.repeatForever(.rotateBy(x: 0, y: .pi * 2, z: 0, duration: 16)), forKey: "spin")
        }
        spinning.toggle()
    }

    /// Opens the model in AR Quick Look (writes the USDZ the first time).
    func openAR() {
        if let a = appleModel { arURL = a; return }
        guard let node = modelNode, let folder else { return }
        let url = folder.appendingPathComponent("model_ar.usdz")
        if FileManager.default.fileExists(atPath: url.path) { arURL = url; return }
        preparingAR = true
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 100_000_000)      // let the button show "Preparing…"
            let ok = exportUSDZ(node, to: url)
            preparingAR = false
            if ok { arURL = url } else { arFailed = true }
        }
    }

    private func showApple(_ url: URL) {
        appleModel = url
        scene = try? SCNScene(url: url)
        scene?.background.contents = backgroundGradient()
        exports = [url]
        method = "Apple Object Capture (on this iPhone)"
        status = "Done"
    }
}

/// Button text for an exported file.
func exportName(_ url: URL) -> String {
    if url.lastPathComponent.hasPrefix("model_obj") { return "OBJ" }
    return url.pathExtension.uppercased()
}

struct ResultView: View {
    let folder: URL
    let preferApple: Bool
    @StateObject private var model = ProcessModel()

    var body: some View {
        ZStack(alignment: .bottom) {
            Theme.bg.ignoresSafeArea()
            if let scene = model.scene {
                SceneView(scene: scene, pointOfView: model.pointOfView,
                          options: [.allowsCameraControl, .autoenablesDefaultLighting])
                    .ignoresSafeArea()
                resultPanel
            } else if let err = model.error {
                errorView(err)
            } else {
                processingView
            }
        }
        .navigationTitle(scanInfo(folder).title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                ShareLink(item: folder.appendingPathComponent("images", isDirectory: true)) {
                    Image(systemName: "photo.on.rectangle")
                }
            }
        }
        .onAppear { model.run(folder: folder, preferApple: preferApple) }
        .quickLookPreview($model.arURL)
        .alert("AR is not available for this model", isPresented: $model.arFailed) {
            Button("OK", role: .cancel) {}
        }
    }

    private var resultPanel: some View {
        VStack(spacing: 14) {
            if let m = model.mesh {
                let s = m.size
                HStack(spacing: 10) {
                    SizeChip(label: "WIDTH", value: s.x)
                    SizeChip(label: "HEIGHT", value: s.y)
                    SizeChip(label: "DEPTH", value: s.z)
                }
            }
            HStack(spacing: 10) {
                Button { model.openAR() } label: {
                    Label(model.preparingAR ? "Preparing…" : "View in AR", systemImage: "arkit")
                        .font(.subheadline.bold())
                        .foregroundStyle(Color.black)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(Theme.lime, in: Capsule())
                }
                .disabled(model.preparingAR)
                Button { model.toggleSpin() } label: {
                    Image(systemName: model.spinning ? "pause.fill" : "arrow.triangle.2.circlepath")
                        .font(.subheadline.bold())
                        .foregroundStyle(Color.white)
                        .frame(width: 50, height: 44)
                        .background(Color.white.opacity(0.12), in: Capsule())
                }
            }
            if model.exports.isEmpty {
                Text(model.status).font(.caption).foregroundStyle(.secondary)
            } else {
                HStack(spacing: 10) {
                    ForEach(model.exports, id: \.self) { url in
                        ShareLink(item: url) {
                            Label(exportName(url), systemImage: "square.and.arrow.up")
                                .font(.subheadline.bold())
                                .foregroundStyle(Color.white)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 11)
                                .background(Color.white.opacity(0.12), in: Capsule())
                        }
                    }
                }
            }
            Text("Drag to turn, pinch to zoom")
                .font(.caption2)
                .foregroundStyle(.secondary)
        }
        .padding(16)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        .padding(.horizontal, 12)
        .padding(.bottom, 8)
    }

    private var processingView: some View {
        VStack(spacing: 22) {
            Spacer()
            ZStack {
                Circle().stroke(Color.white.opacity(0.1), lineWidth: 12)
                Circle()
                    .trim(from: 0, to: max(0.02, model.fraction))
                    .stroke(Theme.lime, style: StrokeStyle(lineWidth: 12, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .animation(.easeOut(duration: 0.3), value: model.fraction)
                Text("\(Int(model.fraction * 100))%")
                    .font(.system(size: 34, weight: .bold, design: .rounded))
            }
            .frame(width: 160, height: 160)
            Text("Building your 3D model").font(.title3.bold())
            Text(model.status)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 30)
            Spacer()
            Text("Keep the app open: everything is computed on this iPhone.")
                .font(.caption)
                .foregroundStyle(.secondary)
                .padding(.bottom, 24)
        }
        .frame(maxWidth: .infinity)
    }

    private func errorView(_ err: String) -> some View {
        VStack(spacing: 16) {
            Spacer()
            Image(systemName: "exclamationmark.triangle.fill")
                .font(.system(size: 44))
                .foregroundStyle(Color.orange)
            Text("This scan could not be built").font(.title3.bold())
            Text(err)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 30)
            Spacer()
        }
        .frame(maxWidth: .infinity)
    }
}

struct SizeChip: View {
    let label: String
    let value: Float
    var body: some View {
        VStack(spacing: 3) {
            Text(label).font(.caption2.bold()).foregroundStyle(Theme.lime)
            Text(String(format: "%.0f mm", value)).font(.headline.monospacedDigit())
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 9)
        .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}
