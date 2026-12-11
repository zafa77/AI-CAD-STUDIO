// On-phone reconstruction that works on every iPhone (no LiDAR, no server):
// 1. Vision cuts the object out of every photo (foreground mask).
// 2. ARKit's exact camera poses project a voxel block around the tapped base point into every photo;
//    a voxel that falls outside the object's outline in several photos is carved away (visual hull).
// 3. The surface of what is left is extracted (surface nets) and every vertex takes its colour from the
//    photos that see it best and are not blocked by the object itself.
// Limits (honest): hollows that no outline shows (inside of a cup) stay filled; thin parts the cut-out
// misses (stems) can disappear; shiny or transparent objects cut out badly.
import Foundation
import Vision
import CoreImage
import CoreGraphics
import ImageIO
import simd

nonisolated struct ColoredMesh: Sendable {
    var positions: [SIMD3<Float>]   // millimetres; origin = base point, y up
    var normals: [SIMD3<Float>]
    var colors: [SIMD3<Float>]      // 0…1
    var indices: [UInt32]

    var size: SIMD3<Float> {
        guard let f = positions.first else { return .zero }
        var lo = f, hi = f
        for p in positions { lo = simd_min(lo, p); hi = simd_max(hi, p) }
        return hi - lo
    }
}

nonisolated enum CarveError: LocalizedError {
    case tooFewViews(Int)
    case empty
    var errorDescription: String? {
        switch self {
        case .tooFewViews(let n): return "Only \(n) photos had a clear cut-out of the object. Scan again with the object standing out from the background."
        case .empty: return "Nothing was left after carving. Make sure you tapped the base of the object and kept it in the middle while walking around."
        }
    }
}

nonisolated enum Carver {
    struct CamView {
        let P: simd_float4x4      // world -> camera
        let fx: Float, fy: Float, cx: Float, cy: Float
        let w: Int, h: Int
        let mask: [UInt8]
        let rgb: [UInt8]          // RGBX, w*h*4
        let C: SIMD3<Float>       // camera centre
    }

    static func run(folder: URL, resolution N: Int = 176,
                    progress: @escaping @Sendable (String, Double) -> Void) throws -> ColoredMesh {
        let rec = try ScanStore.load(folder)
        let W = 640
        var views: [CamView] = []
        let n = rec.frames.count
        for (i, fr) in rec.frames.enumerated() {
            progress("Cutting out the object: photo \(i + 1) / \(n)", 0.45 * Double(i) / Double(max(1, n)))
            let url = folder.appendingPathComponent("images").appendingPathComponent(fr.file)
            guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
                  let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else { continue }
            let s = Float(W) / Float(fr.width)
            let w = W, h = max(1, Int((Float(fr.height) * s).rounded()))
            guard let mask = try? foregroundMask(cg, w: w, h: h) else { continue }
            saveMaskPNG(mask, w: w, h: h, to: folder.appendingPathComponent("images").appendingPathComponent("mask_" + fr.file.replacingOccurrences(of: ".jpg", with: ".png")))
            // a photo where the cut-out failed (nothing, or almost everything) would carve wrongly: skip it
            let frac = Float(mask.reduce(0) { $0 + Int($1) }) / Float(w * h)
            if frac < 0.003 || frac > 0.8 { continue }
            let K = simd_float3x3(array: fr.intrinsics)
            let T = simd_float4x4(array: fr.transform)
            views.append(CamView(P: T.inverse,
                              fx: K.columns.0.x * s, fy: K.columns.1.y * s,
                              cx: K.columns.2.x * s, cy: K.columns.2.y * s,
                              w: w, h: h, mask: mask, rgb: rasterRGB(cg, w: w, h: h), C: T.position))
        }
        guard views.count >= 8 else { throw CarveError.tooFewViews(views.count) }

        // voxel block: 40 cm wide, 45 cm tall, standing on the table around the tapped point
        let base = SIMD3<Float>(rec.center[0], rec.planeY, rec.center[2])
        let half: Float = 0.20, height: Float = 0.45
        let step = 2 * half / Float(N - 1)
        let NY = Int(height / step) + 1
        let lo = SIMD3<Float>(base.x - half, base.y, base.z - half)
        let count = N * NY * N
        var seen = [UInt16](repeating: 0, count: count)
        var outside = [UInt16](repeating: 0, count: count)
        for (vi, v) in views.enumerated() {
            progress("Carving the shape: \(vi + 1) / \(views.count)", 0.45 + 0.3 * Double(vi) / Double(views.count))
            let dx = v.P.columns.0 * step          // camera-space change for one voxel along x
            for k in 0..<N {
                for j in 0..<NY {
                    var q = v.P * SIMD4<Float>(lo.x, lo.y + Float(j) * step, lo.z + Float(k) * step, 1)
                    let row = (k * NY + j) * N
                    for i in 0..<N {
                        defer { q += dx }
                        if q.z > -0.03 { continue }                 // behind or too close to the camera
                        let iz = -1 / q.z
                        let u = v.fx * q.x * iz + v.cx
                        let r = v.cy - v.fy * q.y * iz
                        if u < 0 || r < 0 { continue }
                        let ui = Int(u), ri = Int(r)
                        if ui >= v.w || ri >= v.h { continue }
                        seen[row + i] &+= 1
                        if v.mask[ri * v.w + ui] == 0 { outside[row + i] &+= 1 }
                    }
                }
            }
        }
        // keep a voxel seen by >= 4 photos and outside the outline in at most 1 of 14 of them (strict, so gaps between stems open)
        let floorCut = Int((0.004 / step).rounded(.up))     // drop the table / paper layer
        var occ = [Float](repeating: 0, count: count)
        for k in 0..<N { for j in floorCut..<NY { for i in 0..<N {
            let idx = (k * NY + j) * N + i
            let s = Int(seen[idx])
            if s >= 4 && Int(outside[idx]) <= max(1, s / 14) { occ[idx] = 1 }
        } } }
        keepLargestComponent(&occ, N, NY)
        progress("Building the surface…", 0.8)
        let f = smooth(occ, N, NY)
        let nets = surfaceNets(f, N, NY)
        var pos = nets.0
        let idx = nets.1
        guard !pos.isEmpty, !idx.isEmpty else { throw CarveError.empty }

        // grid -> world, normals from the field gradient
        func F(_ i: Int, _ j: Int, _ k: Int) -> Float {
            f[(min(max(k, 0), N - 1) * NY + min(max(j, 0), NY - 1)) * N + min(max(i, 0), N - 1)]
        }
        var normals = [SIMD3<Float>](repeating: SIMD3<Float>(0, 1, 0), count: pos.count)
        for (vi, g) in pos.enumerated() {
            let i = Int(g.x.rounded()), j = Int(g.y.rounded()), k = Int(g.z.rounded())
            let grad = SIMD3<Float>(F(i + 1, j, k) - F(i - 1, j, k), F(i, j + 1, k) - F(i, j - 1, k), F(i, j, k + 1) - F(i, j, k - 1))
            let l = simd_length(grad)
            if l > 1e-6 { normals[vi] = -grad / l }
            pos[vi] = lo + g * step
        }

        // colours: best 3 photos facing the vertex, not blocked by the object
        func occupied(_ p: SIMD3<Float>) -> Bool {
            let g = (p - lo) / step
            let i = Int(g.x.rounded()), j = Int(g.y.rounded()), k = Int(g.z.rounded())
            if i < 0 || j < 0 || k < 0 || i >= N || j >= NY || k >= N { return false }
            return f[(k * NY + j) * N + i] > 0.5
        }
        var colors = [SIMD3<Float>](repeating: SIMD3<Float>(0.6, 0.6, 0.6), count: pos.count)
        var cands: [(Float, Int, Int)] = []
        for vi in 0..<pos.count {
            if vi % 4000 == 0 { progress("Colouring: \(vi * 100 / pos.count) %", 0.8 + 0.2 * Double(vi) / Double(pos.count)) }
            let p = pos[vi], nrm = normals[vi]
            cands.removeAll(keepingCapacity: true)
            for (k, v) in views.enumerated() {
                let toC = v.C - p
                let d = simd_length(toC)
                let wgt = simd_dot(nrm, toC / d)
                if wgt < 0.25 { continue }
                let q = v.P * SIMD4<Float>(p, 1)
                if q.z > -0.03 { continue }
                let iz = -1 / q.z
                let u = Int(v.fx * q.x * iz + v.cx), r = Int(v.cy - v.fy * q.y * iz)
                if u < 0 || r < 0 || u >= v.w || r >= v.h { continue }
                if v.mask[r * v.w + u] == 0 { continue }
                cands.append((wgt, k, r * v.w + u))
            }
            cands.sort { $0.0 > $1.0 }
            var acc = SIMD3<Float>(0, 0, 0), wsum: Float = 0, used = 0
            for (wgt, k, px) in cands {
                if used >= 3 { break }
                let v = views[k]
                let dir = simd_normalize(v.C - p)
                var s = 2.5 * step, blocked = false
                while s < 0.5 {
                    if occupied(p + dir * s) { blocked = true; break }
                    s += step
                }
                if blocked { continue }
                let o = px * 4
                acc += wgt * SIMD3<Float>(Float(v.rgb[o]), Float(v.rgb[o + 1]), Float(v.rgb[o + 2])) / 255
                wsum += wgt
                used += 1
            }
            if wsum > 0 { colors[vi] = acc / wsum }
        }
        let mm = pos.map { ($0 - base) * 1000 }
        return ColoredMesh(positions: mm, normals: normals, colors: colors, indices: idx)
    }

    // MARK: helpers

    static func foregroundMask(_ cg: CGImage, w: Int, h: Int) throws -> [UInt8] {
        let req = VNGenerateForegroundInstanceMaskRequest()
        let handler = VNImageRequestHandler(cgImage: cg, orientation: .up, options: [:])
        try handler.perform([req])
        var out = [UInt8](repeating: 0, count: w * h)
        guard let obs = req.results?.first, !obs.allInstances.isEmpty else { return out }
        let pb = try obs.generateScaledMaskForImage(forInstances: obs.allInstances, from: handler)
        CVPixelBufferLockBaseAddress(pb, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(pb, .readOnly) }
        guard let baseAddr = CVPixelBufferGetBaseAddress(pb) else { return out }
        let mw = CVPixelBufferGetWidth(pb), mh = CVPixelBufferGetHeight(pb), bpr = CVPixelBufferGetBytesPerRow(pb)
        for y in 0..<h {
            let my = min(mh - 1, y * mh / h)
            let row = baseAddr.advanced(by: my * bpr).assumingMemoryBound(to: Float32.self)
            for x in 0..<w {
                let mx = min(mw - 1, x * mw / w)
                out[y * w + x] = row[mx] > 0.5 ? 1 : 0
            }
        }
        return out
    }

    /// The cut-out of each photo, saved next to it, so it can be shared and checked.
    static func saveMaskPNG(_ m: [UInt8], w: Int, h: Int, to url: URL) {
        var px = m.map { $0 > 0 ? UInt8(255) : UInt8(0) }
        let gray = CGColorSpaceCreateDeviceGray()
        px.withUnsafeMutableBytes { p in
            guard let ctx = CGContext(data: p.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
                                      space: gray, bitmapInfo: CGImageAlphaInfo.none.rawValue),
                  let img = ctx.makeImage(),
                  let dst = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil) else { return }
            CGImageDestinationAddImage(dst, img, nil)
            CGImageDestinationFinalize(dst)
        }
    }

    static func rasterRGB(_ cg: CGImage, w: Int, h: Int) -> [UInt8] {
        var buf = [UInt8](repeating: 0, count: w * h * 4)
        let cs = CGColorSpace(name: CGColorSpace.sRGB)!
        buf.withUnsafeMutableBytes { p in
            if let ctx = CGContext(data: p.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                   space: cs, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) {
                ctx.interpolationQuality = .medium
                ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
            }
        }
        return buf
    }

    /// Removes floating carving debris: keeps the largest 6-connected group of solid voxels.
    static func keepLargestComponent(_ occ: inout [Float], _ N: Int, _ NY: Int) {
        var label = [Int32](repeating: -1, count: occ.count)
        var best: Int32 = -1, bestSize = 0, cur: Int32 = 0
        var queue = [Int]()
        for start in 0..<occ.count where occ[start] > 0.5 && label[start] < 0 {
            queue.removeAll(keepingCapacity: true)
            queue.append(start)
            label[start] = cur
            var head = 0
            while head < queue.count {
                let id = queue[head]; head += 1
                let i = id % N, j = (id / N) % NY, k = id / (N * NY)
                let nb = [(i > 0 ? id - 1 : -1), (i < N - 1 ? id + 1 : -1),
                          (j > 0 ? id - N : -1), (j < NY - 1 ? id + N : -1),
                          (k > 0 ? id - N * NY : -1), (k < N - 1 ? id + N * NY : -1)]
                for m in nb where m >= 0 && occ[m] > 0.5 && label[m] < 0 {
                    label[m] = cur
                    queue.append(m)
                }
            }
            if queue.count > bestSize { bestSize = queue.count; best = cur }
            cur += 1
        }
        for id in 0..<occ.count where occ[id] > 0.5 && label[id] != best { occ[id] = 0 }
    }

    /// Light 1-2-1 blur on each axis: smooths the voxel steps but keeps narrow gaps open.
    static func smooth(_ a: [Float], _ N: Int, _ NY: Int) -> [Float] {
        var src = a, dst = a
        let strides = [1, N, N * NY]
        let dims = [N, NY, N]
        for axis in 0..<3 {
            let st = strides[axis], dim = dims[axis]
            for id in 0..<src.count {
                let c = axis == 0 ? id % N : axis == 1 ? (id / N) % NY : id / (N * NY)
                var s = 2 * src[id], n: Float = 2
                if c > 0 { s += src[id - st]; n += 1 }
                if c < dim - 1 { s += src[id + st]; n += 1 }
                dst[id] = s / n
            }
            swap(&src, &dst)
        }
        return src
    }

    /// Naive surface nets on the iso-level 0.5. Returns vertices in grid coordinates and triangle indices.
    static func surfaceNets(_ f: [Float], _ N: Int, _ NY: Int) -> ([SIMD3<Float>], [UInt32]) {
        @inline(__always) func at(_ i: Int, _ j: Int, _ k: Int) -> Float { f[(k * NY + j) * N + i] }
        let CX = N - 1, CY = NY - 1, CZ = N - 1
        var cell = [Int32](repeating: -1, count: CX * CY * CZ)
        @inline(__always) func cid(_ i: Int, _ j: Int, _ k: Int) -> Int { (k * CY + j) * CX + i }
        let corner: [SIMD3<Float>] = (0..<8).map { SIMD3<Float>(Float($0 & 1), Float(($0 >> 1) & 1), Float(($0 >> 2) & 1)) }
        let edges: [(Int, Int)] = [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)]
        var verts: [SIMD3<Float>] = []
        var vals = [Float](repeating: 0, count: 8)
        for k in 0..<CZ { for j in 0..<CY { for i in 0..<CX {
            var inside = 0
            for c in 0..<8 {
                let v = at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))
                vals[c] = v
                if v > 0.5 { inside += 1 }
            }
            if inside == 0 || inside == 8 { continue }
            var sum = SIMD3<Float>(0, 0, 0), cnt: Float = 0
            for (a, b) in edges where (vals[a] > 0.5) != (vals[b] > 0.5) {
                let t = (0.5 - vals[a]) / (vals[b] - vals[a])
                sum += corner[a] + t * (corner[b] - corner[a])
                cnt += 1
            }
            cell[cid(i, j, k)] = Int32(verts.count)
            verts.append(SIMD3<Float>(Float(i), Float(j), Float(k)) + sum / cnt)
        } } }
        var tris: [UInt32] = []
        func quad(_ a: Int, _ b: Int, _ c: Int, _ d: Int, _ flip: Bool) {
            let q = [cell[a], cell[b], cell[c], cell[d]]
            if q.contains(where: { $0 < 0 }) { return }
            let v = q.map { UInt32($0) }
            if flip { tris += [v[0], v[2], v[1], v[0], v[3], v[2]] }
            else { tris += [v[0], v[1], v[2], v[0], v[2], v[3]] }
        }
        for k in 1..<CZ { for j in 1..<CY { for i in 0..<CX {        // x edges
            let a = at(i, j, k) > 0.5, b = at(i + 1, j, k) > 0.5
            if a != b { quad(cid(i, j - 1, k - 1), cid(i, j, k - 1), cid(i, j, k), cid(i, j - 1, k), a) }
        } } }
        for k in 1..<CZ { for j in 0..<CY { for i in 1..<CX {        // y edges
            let a = at(i, j, k) > 0.5, b = at(i, j + 1, k) > 0.5
            if a != b { quad(cid(i - 1, j, k - 1), cid(i - 1, j, k), cid(i, j, k), cid(i, j, k - 1), a) }
        } } }
        for k in 0..<CZ { for j in 1..<CY { for i in 1..<CX {        // z edges
            let a = at(i, j, k) > 0.5, b = at(i, j, k + 1) > 0.5
            if a != b { quad(cid(i - 1, j - 1, k), cid(i, j - 1, k), cid(i, j, k), cid(i - 1, j, k), a) }
        } } }
        return (verts, tris)
    }
}
