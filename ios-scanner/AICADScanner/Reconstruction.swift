// Two reconstruction paths, both on the phone:
//  A) Apple Object Capture (PhotogrammetrySession) — best quality, textured USDZ; only on iPhones Apple supports
//     (the app checks PhotogrammetrySession.isSupported at run time and never assumes it).
//  B) Carver (silhouette carving + photo colours) — works on every iPhone with ARKit.
import Foundation
import RealityKit
import SceneKit
import UIKit
import simd

nonisolated enum AppleRecon {
    static var isSupported: Bool { PhotogrammetrySession.isSupported }

    static func run(folder: URL, progress: @escaping @Sendable (Double) -> Void) async throws -> URL {
        let out = folder.appendingPathComponent("model_apple.usdz")
        var cfg = PhotogrammetrySession.Configuration()
        cfg.sampleOrdering = .sequential
        cfg.featureSensitivity = .normal
        let session = try PhotogrammetrySession(input: folder.appendingPathComponent("images", isDirectory: true),
                                                configuration: cfg)
        try session.process(requests: [.modelFile(url: out, detail: .reduced)])
        for try await output in session.outputs {
            switch output {
            case .requestProgress(_, let fractionComplete):
                progress(fractionComplete)
            case .requestComplete(_, _):
                return out
            case .requestError(_, let error):
                throw error
            case .processingCancelled:
                throw CancellationError()
            default:
                break
            }
        }
        throw CarveError.empty
    }
}

nonisolated enum Exporter {
    /// OBJ with per-vertex colours ("v x y z r g b", read by Blender and MeshLab), millimetres.
    static func writeOBJ(_ m: ColoredMesh, to url: URL) throws {
        var s = "# AI CAD STUDIO Scanner, units: mm, vertex colours r g b (0-1)\n"
        s.reserveCapacity(m.positions.count * 70 + m.indices.count * 12)
        for (p, c) in zip(m.positions, m.colors) {
            s += String(format: "v %.2f %.2f %.2f %.3f %.3f %.3f\n", p.x, p.y, p.z, c.x, c.y, c.z)
        }
        for nrm in m.normals {
            s += String(format: "vn %.4f %.4f %.4f\n", nrm.x, nrm.y, nrm.z)
        }
        var t = 0
        while t + 2 < m.indices.count {
            let a = m.indices[t] + 1, b = m.indices[t + 1] + 1, c = m.indices[t + 2] + 1
            s += "f \(a)//\(a) \(b)//\(b) \(c)//\(c)\n"
            t += 3
        }
        try s.write(to: url, atomically: true, encoding: .utf8)
    }

    /// Textured OBJ (model.obj + model.mtl + texture.png) packed in one ZIP, millimetres.
    /// Without a texture it falls back to the vertex-colour OBJ.
    static func writeTexturedOBJ(_ m: ColoredMesh, folder: URL) throws -> URL {
        guard let t = m.texture else {
            let url = folder.appendingPathComponent("model.obj")
            try writeOBJ(m, to: url)
            return url
        }
        let dir = folder.appendingPathComponent("model_obj", isDirectory: true)
        try? FileManager.default.removeItem(at: dir)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        if let img = atlasCGImage(t) { writePNG(img, to: dir.appendingPathComponent("texture.png")) }
        let mtl = "newmtl scan\nKa 1 1 1\nKd 1 1 1\nKs 0 0 0\nillum 1\nmap_Kd texture.png\n"
        try mtl.write(to: dir.appendingPathComponent("model.mtl"), atomically: true, encoding: .utf8)
        var s = "# AI CAD STUDIO Scanner, units: mm\nmtllib model.mtl\nusemtl scan\n"
        s.reserveCapacity(m.positions.count * 70 + t.uvs.count * 22 + m.indices.count * 20)
        for p in m.positions { s += String(format: "v %.2f %.2f %.2f\n", p.x, p.y, p.z) }
        for uv in t.uvs { s += String(format: "vt %.5f %.5f\n", uv.x, 1 - uv.y) }   // OBJ: v grows upwards
        for nrm in m.normals { s += String(format: "vn %.4f %.4f %.4f\n", nrm.x, nrm.y, nrm.z) }
        var c = 0
        while c + 2 < m.indices.count {
            let a = m.indices[c] + 1, b = m.indices[c + 1] + 1, d = m.indices[c + 2] + 1
            s += "f \(a)/\(c + 1)/\(a) \(b)/\(c + 2)/\(b) \(d)/\(c + 3)/\(d)\n"
            c += 3
        }
        try s.write(to: dir.appendingPathComponent("model.obj"), atomically: true, encoding: .utf8)
        let zip = folder.appendingPathComponent("model_obj.zip")
        try zipFolder(dir, to: zip)
        return zip
    }

    /// The texture atlas as an image.
    static func atlasCGImage(_ t: TextureMap) -> CGImage? {
        var px = t.rgba
        let size = t.size
        return px.withUnsafeMutableBytes { p -> CGImage? in
            guard let cs = CGColorSpace(name: CGColorSpace.sRGB),
                  let ctx = CGContext(data: p.baseAddress, width: size, height: size, bitsPerComponent: 8,
                                      bytesPerRow: size * 4, space: cs,
                                      bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
            return ctx.makeImage()
        }
    }

    static func writePNG(_ img: CGImage, to url: URL) {
        guard let dst = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil) else { return }
        CGImageDestinationAddImage(dst, img, nil)
        CGImageDestinationFinalize(dst)
    }

    /// Zips a folder with the system (NSFileCoordinator "for uploading" makes a ZIP).
    static func zipFolder(_ dir: URL, to dst: URL) throws {
        var coordError: NSError?
        var copyError: Error?
        NSFileCoordinator().coordinate(readingItemAt: dir, options: [.forUploading], error: &coordError) { zipURL in
            do {
                try? FileManager.default.removeItem(at: dst)
                try FileManager.default.copyItem(at: zipURL, to: dst)
            } catch {
                copyError = error
            }
        }
        if let coordError { throw coordError }
        if let copyError { throw copyError }
    }

    /// Binary PLY with per-vertex colours (Blender, MeshLab, CloudCompare), millimetres.
    static func writePLY(_ m: ColoredMesh, to url: URL) throws {
        let triCount = m.indices.count / 3
        let lines = ["ply", "format binary_little_endian 1.0", "comment AI CAD STUDIO Scanner, units: mm",
                     "element vertex \(m.positions.count)", "property float x", "property float y", "property float z",
                     "property uchar red", "property uchar green", "property uchar blue",
                     "element face \(triCount)", "property list uchar int vertex_indices", "end_header"]
        let header = lines.joined(separator: "\n") + "\n"
        var data = Data(header.utf8)
        data.reserveCapacity(data.count + m.positions.count * 15 + triCount * 13)
        func put<T>(_ v: T) { withUnsafeBytes(of: v) { data.append(contentsOf: $0) } }
        for (p, c) in zip(m.positions, m.colors) {
            put(p.x.bitPattern.littleEndian); put(p.y.bitPattern.littleEndian); put(p.z.bitPattern.littleEndian)
            data.append(UInt8(max(0, min(255, (c.x * 255).rounded()))))
            data.append(UInt8(max(0, min(255, (c.y * 255).rounded()))))
            data.append(UInt8(max(0, min(255, (c.z * 255).rounded()))))
        }
        for t in 0..<triCount {
            data.append(UInt8(3))
            put(Int32(m.indices[3 * t]).littleEndian)
            put(Int32(m.indices[3 * t + 1]).littleEndian)
            put(Int32(m.indices[3 * t + 2]).littleEndian)
        }
        try data.write(to: url)
    }

    /// Binary STL (no colour) for CAD and 3D printing, millimetres.
    static func writeSTL(_ m: ColoredMesh, to url: URL) throws {
        let triCount = m.indices.count / 3
        var data = Data(count: 84 + triCount * 50)
        data.withUnsafeMutableBytes { (raw: UnsafeMutableRawBufferPointer) in
            let header = Array("AI CAD STUDIO Scanner STL (mm)".utf8)
            for (i, b) in header.enumerated() { raw[i] = b }
            raw.storeBytes(of: UInt32(triCount).littleEndian, toByteOffset: 80, as: UInt32.self)
            var o = 84
            for t in 0..<triCount {
                let a = m.positions[Int(m.indices[3 * t])], b = m.positions[Int(m.indices[3 * t + 1])], c = m.positions[Int(m.indices[3 * t + 2])]
                var n = simd_cross(b - a, c - a)
                let l = simd_length(n)
                if l > 0 { n /= l }
                for v in [n, a, b, c] {
                    raw.storeBytes(of: v.x, toByteOffset: o, as: Float.self)
                    raw.storeBytes(of: v.y, toByteOffset: o + 4, as: Float.self)
                    raw.storeBytes(of: v.z, toByteOffset: o + 8, as: Float.self)
                    o += 12
                }
                raw.storeBytes(of: UInt16(0), toByteOffset: o, as: UInt16.self)
                o += 2
            }
        }
        try data.write(to: url)
    }
}

/// What the viewer needs: the scene, the node that spins, the model itself and the camera.
struct BuiltScene {
    let scene: SCNScene
    let spin: SCNNode
    let model: SCNNode
    let camera: SCNNode
}

/// The viewer scene: photo-textured model (vertex colours when there is no texture), soft contact shadow,
/// gradient background, a camera framing the object and a slow turntable spin.
@MainActor
func makeScene(_ m: ColoredMesh) -> BuiltScene {
    let mat = SCNMaterial()
    // the colours come from the photos, which already contain the light: show them as they are
    mat.lightingModel = .constant
    mat.isDoubleSided = true
    let geo: SCNGeometry
    if let t = m.texture, let img = Exporter.atlasCGImage(t) {
        let n = m.indices.count
        var vs = [SCNVector3](); vs.reserveCapacity(n)
        var ns = [SCNVector3](); ns.reserveCapacity(n)
        var ts = [CGPoint](); ts.reserveCapacity(n)
        for c in 0..<n {
            let i = Int(m.indices[c])
            let p = m.positions[i], q = m.normals[i]
            vs.append(SCNVector3(p.x, p.y, p.z))
            ns.append(SCNVector3(q.x, q.y, q.z))
            ts.append(CGPoint(x: CGFloat(t.uvs[c].x), y: CGFloat(t.uvs[c].y)))
        }
        let element = SCNGeometryElement(indices: Array(0..<UInt32(n)), primitiveType: .triangles)
        geo = SCNGeometry(sources: [SCNGeometrySource(vertices: vs), SCNGeometrySource(normals: ns),
                                    SCNGeometrySource(textureCoordinates: ts)], elements: [element])
        mat.diffuse.contents = UIImage(cgImage: img)
        mat.diffuse.mipFilter = .linear                   // cells are power-of-two and in 3D order: mipmaps are safe
        mat.diffuse.maxAnisotropy = 8
        mat.diffuse.minificationFilter = .linear
        mat.diffuse.magnificationFilter = .linear
        mat.diffuse.wrapS = .clamp
        mat.diffuse.wrapT = .clamp
    } else {
        let verts = SCNGeometrySource(vertices: m.positions.map { SCNVector3($0.x, $0.y, $0.z) })
        let norms = SCNGeometrySource(normals: m.normals.map { SCNVector3($0.x, $0.y, $0.z) })
        var rgba = [Float](); rgba.reserveCapacity(m.colors.count * 4)
        for c in m.colors { rgba.append(c.x); rgba.append(c.y); rgba.append(c.z); rgba.append(1) }
        let colorData = rgba.withUnsafeBufferPointer { Data(buffer: $0) }
        let cols = SCNGeometrySource(data: colorData, semantic: .color, vectorCount: m.colors.count,
                                     usesFloatComponents: true, componentsPerVector: 4, bytesPerComponent: 4,
                                     dataOffset: 0, dataStride: 16)
        let element = SCNGeometryElement(indices: m.indices, primitiveType: .triangles)
        geo = SCNGeometry(sources: [verts, norms, cols], elements: [element])
        mat.diffuse.contents = UIColor.white
    }
    geo.materials = [mat]

    // centre the object on the turntable axis, standing on y = 0
    var lo = m.positions.first ?? .zero, hi = lo
    for p in m.positions { lo = simd_min(lo, p); hi = simd_max(hi, p) }
    let size = hi - lo
    let model = SCNNode(geometry: geo)
    model.position = SCNVector3(-(lo.x + hi.x) / 2, -lo.y, -(lo.z + hi.z) / 2)
    let spin = SCNNode()
    spin.addChildNode(model)

    let scene = SCNScene()
    scene.rootNode.addChildNode(spin)
    scene.background.contents = backgroundGradient()

    // soft contact shadow under the object
    let reach = CGFloat(max(size.x, size.z) * 1.8 + 20)
    let plane = SCNPlane(width: reach, height: reach)
    let shadowMat = SCNMaterial()
    shadowMat.lightingModel = .constant
    shadowMat.diffuse.contents = contactShadow()
    shadowMat.writesToDepthBuffer = false
    shadowMat.isDoubleSided = true
    plane.materials = [shadowMat]
    let shadow = SCNNode(geometry: plane)
    shadow.eulerAngles = SCNVector3(-Float.pi / 2, 0, 0)
    shadow.position = SCNVector3(0, -0.3, 0)
    shadow.renderingOrder = -1
    scene.rootNode.addChildNode(shadow)

    // camera: a little above, the whole object in view
    let maxD = max(size.x, max(size.y, size.z), 10)
    let cam = SCNCamera()
    cam.fieldOfView = 38
    cam.zNear = 1
    cam.zFar = Double(maxD * 40)
    let camNode = SCNNode()
    camNode.camera = cam
    let dist = maxD * 2.3
    camNode.position = SCNVector3(0, size.y * 0.5 + dist * 0.38, dist)
    camNode.look(at: SCNVector3(0, size.y * 0.45, 0))
    scene.rootNode.addChildNode(camNode)

    spin.runAction(.repeatForever(.rotateBy(x: 0, y: .pi * 2, z: 0, duration: 16)), forKey: "spin")
    return BuiltScene(scene: scene, spin: spin, model: model, camera: camNode)
}

@MainActor
func backgroundGradient() -> UIImage {
    UIGraphicsImageRenderer(size: CGSize(width: 8, height: 512)).image { ctx in
        let colors = [UIColor(red: 0.16, green: 0.20, blue: 0.22, alpha: 1).cgColor,
                      UIColor(red: 0.03, green: 0.04, blue: 0.05, alpha: 1).cgColor] as CFArray
        if let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0, 1]) {
            ctx.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: 512), options: [])
        }
    }
}

@MainActor
func contactShadow() -> UIImage {
    UIGraphicsImageRenderer(size: CGSize(width: 256, height: 256)).image { ctx in
        let colors = [UIColor(white: 0, alpha: 0.6).cgColor, UIColor(white: 0, alpha: 0).cgColor] as CFArray
        if let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0, 1]) {
            let c = CGPoint(x: 128, y: 128)
            ctx.cgContext.drawRadialGradient(g, startCenter: c, startRadius: 0, endCenter: c, endRadius: 128, options: [])
        }
    }
}

/// USDZ of the model alone, in metres, for AR Quick Look (place it on the table in AR).
@MainActor
func exportUSDZ(_ model: SCNNode, to url: URL) -> Bool {
    let scene = SCNScene()
    let holder = SCNNode()
    holder.scale = SCNVector3(0.001, 0.001, 0.001)        // the model is in millimetres
    holder.addChildNode(model.clone())
    scene.rootNode.addChildNode(holder)
    try? FileManager.default.removeItem(at: url)
    return scene.write(to: url, options: nil, delegate: nil, progressHandler: nil)
}
