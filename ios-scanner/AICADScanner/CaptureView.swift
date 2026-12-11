// Guided capture with ARKit world tracking (works without LiDAR).
// 1. The user taps the base of the object: ARKit finds the table there (raycast) = centre of the scan.
// 2. While the user walks slowly around, a photo is taken automatically whenever the phone looks at the object
//    from a direction at least 5° away from every earlier photo, tracking is good and the phone moves slowly.
//    Every photo is saved with ARKit's exact camera pose, so nothing has to be guessed later.
// 3. Two rounds make a dome: one low (at the height of the object) and one high (looking down at it). Each photo
//    leaves a small green dot in AR where it was taken, so the user sees the dome fill up.
import SwiftUI
import Combine
import ARKit
import SceneKit
import CoreImage

@MainActor
final class CaptureController: NSObject, ObservableObject, ARSessionDelegate {
    @Published var message = "Move the phone a little, then tap the table right next to the object"
    @Published var count = 0
    @Published var coverage = [Bool](repeating: false, count: 36)       // low round
    @Published var coverageHigh = [Bool](repeating: false, count: 36)   // high round
    @Published var centerSet = false

    let sceneView = ARSCNView(frame: .zero)
    let maxShots = 130
    static let highFrom: Float = 40          // degrees above the table: from here on a photo counts for the high round
    static let roundDone = 30                // of 36 sectors

    private var folder: URL?
    private var record: ScanRecord?
    private var directions: [SIMD3<Float>] = []
    private var lastShotTime: TimeInterval = 0
    private var lastTransform: simd_float4x4?
    private var lastFrameTime: TimeInterval = 0
    private var saving = false
    private let ciContext = CIContext()
    private let saveQueue = DispatchQueue(label: "scan.save")

    func start() {
        let cfg = ARWorldTrackingConfiguration()
        cfg.planeDetection = [.horizontal]
        sceneView.session.delegate = self
        sceneView.automaticallyUpdatesLighting = true
        sceneView.debugOptions = [.showFeaturePoints]
        sceneView.session.run(cfg, options: [.resetTracking, .removeExistingAnchors])
    }

    func stop() {
        sceneView.session.pause()
    }

    func setCenter(at point: CGPoint) {
        guard !centerSet else { return }
        // the tap may land on the object itself: look for the table there, then a little lower on the screen
        var found: SIMD3<Float>? = nil
        var y = point.y
        while found == nil && y < point.y + 320 && y < sceneView.bounds.height {
            for target in [ARRaycastQuery.Target.existingPlaneGeometry, .estimatedPlane] {
                if let q = sceneView.raycastQuery(from: CGPoint(x: point.x, y: y), allowing: target, alignment: .horizontal),
                   let hit = sceneView.session.raycast(q).first {
                    found = hit.worldTransform.position
                    break
                }
            }
            y += 20
        }
        guard let p = found else {
            message = "No table found there yet: move the phone a little, then tap the table right next to the object"
            return
        }
        do { folder = try ScanStore.newScanFolder() } catch {
            message = "Cannot create the scan folder: \(error.localizedDescription)"
            return
        }
        record = ScanRecord(created: Date(), center: [p.x, p.y, p.z], planeY: p.y, frames: [])
        let marker = SCNNode(geometry: SCNCylinder(radius: 0.006, height: 0.002))
        marker.geometry?.firstMaterial?.diffuse.contents = UIColor.systemGreen
        marker.simdPosition = p
        sceneView.scene.rootNode.addChildNode(marker)
        sceneView.debugOptions = []
        centerSet = true
        message = "Walk slowly around the object, keep it in the middle"
    }

    /// Saves scan.json and returns the folder, or nil when there are too few photos.
    func finish() -> URL? {
        stop()
        guard let folder, let record, record.frames.count >= 10 else { return nil }
        do { try ScanStore.save(record, to: folder) } catch { return nil }
        return folder
    }

    func cancel() {
        stop()
        if let folder { ScanStore.delete(folder) }
    }

    var lowDone: Bool { coverage.filter { $0 }.count >= Self.roundDone }
    var highDone: Bool { coverageHigh.filter { $0 }.count >= Self.roundDone }

    /// What the user should do next for the two rounds.
    func roundMessage() -> String {
        switch (lowDone, highDone) {
        case (true, true): return "Both rounds done: tap Build the 3D model"
        case (true, false): return "Now one more round higher, looking down at the object"
        case (false, true): return "Now one more round lower, at the height of the object"
        default: return "Walk slowly around the object"
        }
    }

    private func say(_ s: String) {
        if message != s { message = s }
    }

    nonisolated func session(_ session: ARSession, didUpdate frame: ARFrame) {
        // ARKit calls the delegate on the main queue (no delegateQueue set)
        MainActor.assumeIsolated { self.handle(frame) }
    }

    private func handle(_ frame: ARFrame) {
        let t = frame.timestamp
        let T = frame.camera.transform
        defer { lastTransform = T; lastFrameTime = t }
        guard centerSet, var rec = record, let folder, !saving else { return }
        if count >= maxShots { say("Enough photos: tap Done"); return }
        guard case .normal = frame.camera.trackingState else {
            say("Tracking lost: move slower and point at the object")
            return
        }
        // the phone must move slowly (sharp photos, good tracking)
        if let L = lastTransform, t > lastFrameTime {
            let dt = Float(t - lastFrameTime)
            let speed = simd_length(T.position - L.position) / dt
            let za = SIMD3<Float>(T.columns.2.x, T.columns.2.y, T.columns.2.z)
            let zb = SIMD3<Float>(L.columns.2.x, L.columns.2.y, L.columns.2.z)
            let turn = acos(min(1, max(-1, simd_dot(za, zb)))) / dt
            if speed > 0.45 || turn > 0.9 { say("Slower: keep walking slowly"); return }
        }
        guard t - lastShotTime > 0.3 else { return }
        let c = SIMD3<Float>(rec.center[0], rec.center[1], rec.center[2])
        let cam = T.position
        // ARKit cameras look along -Z
        let forward = -simd_normalize(SIMD3<Float>(T.columns.2.x, T.columns.2.y, T.columns.2.z))
        let toObject = simd_normalize(c - cam)
        if simd_dot(forward, toObject) < cos(Float.pi / 5) { say("Keep the object in the middle of the screen"); return }
        let dir = simd_normalize(cam - c)
        var nearest = Float.pi
        for d in directions { nearest = min(nearest, acos(min(1, max(-1, simd_dot(d, dir))))) }
        guard nearest > 6 * Float.pi / 180 else {
            say(count == 0 ? "Walk slowly around the object" : roundMessage())
            return
        }
        // take the photo
        lastShotTime = t
        directions.append(dir)
        saving = true
        let pb = frame.capturedImage
        let name = String(format: "img_%04d.jpg", rec.frames.count)
        rec.frames.append(FrameRecord(file: name, transform: T.array, intrinsics: frame.camera.intrinsics.array,
                                      width: CVPixelBufferGetWidth(pb), height: CVPixelBufferGetHeight(pb)))
        record = rec
        let az = atan2(dir.z, dir.x)
        let bin = Int((az + Float.pi) / (2 * Float.pi) * 36) % 36
        let high = asin(min(1, max(-1, dir.y))) * 180 / Float.pi >= Self.highFrom
        let dot = SCNNode(geometry: SCNSphere(radius: 0.004))
        dot.geometry?.firstMaterial?.diffuse.contents = UIColor(red: 0.72, green: 0.95, blue: 0.36, alpha: 1)
        dot.geometry?.firstMaterial?.lightingModel = .constant
        dot.simdPosition = c + dir * 0.16
        sceneView.scene.rootNode.addChildNode(dot)
        let image = CIImage(cvPixelBuffer: pb)
        let url = folder.appendingPathComponent("images").appendingPathComponent(name)
        let ctx = ciContext
        saveQueue.async {
            let cs = CGColorSpace(name: CGColorSpace.sRGB)!
            try? ctx.writeJPEGRepresentation(of: image, to: url, colorSpace: cs,
                                             options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.9])
            Task { @MainActor in
                self.saving = false
                self.count += 1
                if high { self.coverageHigh[bin] = true } else { self.coverage[bin] = true }
                self.say(self.roundMessage())
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
        }
    }
}

struct ARViewContainer: UIViewRepresentable {
    let controller: CaptureController

    func makeUIView(context: Context) -> ARSCNView {
        let v = controller.sceneView
        v.addGestureRecognizer(UITapGestureRecognizer(target: context.coordinator, action: #selector(Coordinator.tap(_:))))
        return v
    }

    func updateUIView(_ uiView: ARSCNView, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(controller) }

    final class Coordinator: NSObject {
        let controller: CaptureController
        init(_ c: CaptureController) { controller = c }
        @MainActor @objc func tap(_ g: UITapGestureRecognizer) {
            controller.setCenter(at: g.location(in: g.view))
        }
    }
}

/// Outer ring: the low round. Inner ring: the high round.
struct CoverageRing: View {
    let coverage: [Bool]
    var high: [Bool] = []
    var body: some View {
        Canvas { ctx, size in
            let c = CGPoint(x: size.width / 2, y: size.height / 2)
            let outer = min(size.width, size.height) / 2 - 5
            for (ring, r, width) in [(coverage, outer, CGFloat(8)), (high, outer - 13, CGFloat(6))] {
                let n = ring.count
                if n == 0 { continue }
                for i in 0..<n {
                    let a0 = Angle.degrees(Double(i) * 360 / Double(n) - 90)
                    let a1 = Angle.degrees(Double(i + 1) * 360 / Double(n) - 92)
                    var p = Path()
                    p.addArc(center: c, radius: r, startAngle: a0, endAngle: a1, clockwise: false)
                    ctx.stroke(p, with: .color(ring[i] ? Color(red: 0.72, green: 0.95, blue: 0.36) : .white.opacity(0.22)), lineWidth: width)
                }
            }
        }
    }
}

struct StepPill: View {
    let active: Bool
    let done: Bool
    let text: String
    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: done ? "checkmark.circle.fill" : "circle.fill")
                .font(.caption)
                .foregroundStyle(done || active ? Theme.lime : Color.white.opacity(0.3))
            Text(text)
                .font(.caption.weight(.semibold))
                .foregroundStyle(done || active ? Color.white : Color.white.opacity(0.5))
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(Color.white.opacity(active ? 0.16 : 0.06), in: Capsule())
    }
}

struct CaptureView: View {
    @StateObject private var ctl = CaptureController()
    var onDone: (URL?) -> Void

    var body: some View {
        ZStack {
            ARViewContainer(controller: ctl).ignoresSafeArea()
            VStack {
                HStack {
                    Button { ctl.cancel(); onDone(nil) } label: {
                        Image(systemName: "xmark")
                            .font(.headline)
                            .foregroundStyle(Color.white)
                            .frame(width: 44, height: 44)
                            .background(.ultraThinMaterial, in: Circle())
                    }
                    Spacer()
                    Label("\(ctl.count)", systemImage: "camera.fill")
                        .font(.headline.monospacedDigit())
                        .foregroundStyle(Color.white)
                        .padding(.horizontal, 14)
                        .frame(height: 44)
                        .background(.ultraThinMaterial, in: Capsule())
                }
                .padding(.horizontal, 16)
                Spacer()
                VStack(spacing: 14) {
                    HStack(spacing: 6) {
                        StepPill(active: !ctl.centerSet, done: ctl.centerSet, text: "1  Tap table")
                        StepPill(active: ctl.centerSet && !ctl.lowDone, done: ctl.lowDone, text: "2  Low round")
                        StepPill(active: ctl.centerSet && !ctl.highDone, done: ctl.highDone, text: "3  High round")
                    }
                    if ctl.centerSet {
                        ZStack {
                            CoverageRing(coverage: ctl.coverage, high: ctl.coverageHigh)
                            VStack(spacing: 0) {
                                Text("\(ctl.count)")
                                    .font(.system(size: 30, weight: .bold, design: .rounded))
                                Text("photos")
                                    .font(.caption2)
                                    .foregroundStyle(Color.white.opacity(0.7))
                            }
                        }
                        .frame(width: 132, height: 132)
                    }
                    Text(ctl.message)
                        .font(.headline)
                        .multilineTextAlignment(.center)
                    Button { onDone(ctl.finish()) } label: {
                        Text(ctl.count < 10 ? "Take at least 10 photos" : "Build the 3D model")
                            .font(.headline)
                            .foregroundStyle(ctl.count < 10 ? Color.white.opacity(0.6) : Color.black)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 15)
                            .background(ctl.count < 10 ? Color.white.opacity(0.12) : Theme.lime, in: Capsule())
                    }
                    .disabled(ctl.count < 10)
                }
                .foregroundStyle(Color.white)
                .padding(18)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
                .padding(.horizontal, 12)
                .padding(.bottom, 10)
            }
        }
        .onAppear { ctl.start() }
        .onDisappear { ctl.stop() }
    }
}
