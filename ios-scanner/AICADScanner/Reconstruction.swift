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

/// SceneKit geometry with vertex colours for the viewer.
@MainActor
func makeScene(_ m: ColoredMesh) -> SCNScene {
    let verts = SCNGeometrySource(vertices: m.positions.map { SCNVector3($0.x, $0.y, $0.z) })
    let norms = SCNGeometrySource(normals: m.normals.map { SCNVector3($0.x, $0.y, $0.z) })
    // colours packed as plain RGBA floats (4 floats = 16 bytes per vertex)
    var rgba = [Float](); rgba.reserveCapacity(m.colors.count * 4)
    for c in m.colors { rgba.append(c.x); rgba.append(c.y); rgba.append(c.z); rgba.append(1) }
    let colorData = rgba.withUnsafeBufferPointer { Data(buffer: $0) }
    let cols = SCNGeometrySource(data: colorData, semantic: .color, vectorCount: m.colors.count,
                                 usesFloatComponents: true, componentsPerVector: 4, bytesPerComponent: 4,
                                 dataOffset: 0, dataStride: 16)
    let element = SCNGeometryElement(indices: m.indices, primitiveType: .triangles)
    let geo = SCNGeometry(sources: [verts, norms, cols], elements: [element])
    let mat = SCNMaterial()
    // the colours come from the photos, which already contain the light: show them as they are
    mat.lightingModel = .constant
    mat.diffuse.contents = UIColor.white
    mat.isDoubleSided = true
    geo.materials = [mat]
    let scene = SCNScene()
    scene.rootNode.addChildNode(SCNNode(geometry: geo))
    scene.background.contents = UIColor(red: 0.07, green: 0.1, blue: 0.11, alpha: 1)
    return scene
}
