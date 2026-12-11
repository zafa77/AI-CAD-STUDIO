// On-phone reconstruction that works on every iPhone (no LiDAR, no server):
// 1. Vision cuts the object out of every photo (foreground mask).
// 2. ARKit's exact camera poses project a voxel block around the tapped base point into every photo;
//    a voxel that falls outside the object's outline in several photos is carved away (visual hull).
// 3. Photo-consistency carving: a surface voxel that the photos which really see it show in clearly
//    different colours is empty space (for example the gap between two stems, where one photo sees the
//    wall and another the cloth) and is carved too, layer by layer (at most about 3 cm deep).
// 4. The surface of what is left is extracted (surface nets), smoothed (Taubin, keeps the volume), and every
//    vertex takes a robust colour (median of the best photos that really see it, highlights dropped).
// Limits (honest): hollows that no photo looks into (inside of a vase) stay filled; very thin parts can
// still disappear; shiny or transparent objects cut out and colour badly.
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

    struct DepthMap {
        let w: Int, h: Int, s: Float
        var d: [Float]
    }

    static func run(folder: URL, resolution N: Int = 176,
                    progress: @escaping @Sendable (String, Double) -> Void) throws -> ColoredMesh {
        let rec = try ScanStore.load(folder)
        let W = 640
        var views: [CamView] = []
        let n = rec.frames.count
        for (i, fr) in rec.frames.enumerated() {
            progress("Cutting out the object: photo \(i + 1) / \(n)", 0.35 * Double(i) / Double(max(1, n)))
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
            progress("Carving the outline: \(vi + 1) / \(views.count)", 0.35 + 0.25 * Double(vi) / Double(views.count))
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
        // keep a voxel seen by >= 4 photos and outside the outline in at most 1 of 12 of them
        let floorCut = Int((0.004 / step).rounded(.up))     // drop the table / paper layer
        var occ = [Float](repeating: 0, count: count)
        for k in 0..<N { for j in floorCut..<NY { for i in 0..<N {
            let idx = (k * NY + j) * N + i
            let s = Int(seen[idx])
            if s >= 4 && Int(outside[idx]) <= max(1, s / 12) { occ[idx] = 1 }
        } } }
        seen = []; outside = []
        keepLargestComponent(&occ, N, NY)

        photoConsistency(&occ, views: views, N: N, NY: NY, lo: lo, step: step, progress: progress)
        keepLargestComponent(&occ, N, NY)

        progress("Building the surface…", 0.8)
        let f = smooth(occ, N, NY)
        occ = []
        let nets = surfaceNets(f, N, NY)
        var pos = nets.0
        let idx = nets.1
        guard !pos.isEmpty, !idx.isEmpty else { throw CarveError.empty }

        // grid -> world, reference normals from the field gradient (they point outwards)
        func F(_ i: Int, _ j: Int, _ k: Int) -> Float {
            f[(min(max(k, 0), N - 1) * NY + min(max(j, 0), NY - 1)) * N + min(max(i, 0), N - 1)]
        }
        var gradN = [SIMD3<Float>](repeating: SIMD3<Float>(0, 1, 0), count: pos.count)
        for (vi, g) in pos.enumerated() {
            let i = Int(g.x.rounded()), j = Int(g.y.rounded()), k = Int(g.z.rounded())
            let grad = SIMD3<Float>(F(i + 1, j, k) - F(i - 1, j, k), F(i, j + 1, k) - F(i, j - 1, k), F(i, j, k + 1) - F(i, j, k - 1))
            let l = simd_length(grad)
            if l > 1e-6 { gradN[vi] = -grad / l }
            pos[vi] = lo + g * step
        }

        // smooth the voxel steps away without shrinking the object
        progress("Smoothing the surface…", 0.84)
        let nb = neighbours(pos.count, idx)
        taubin(&pos, nb, iterations: 6)
        let normals = vertexNormals(pos, idx, reference: gradN)

        let colors = colour(pos: pos, normals: normals, views: views, nb: nb, step: step, progress: progress)
        let mm = pos.map { ($0 - base) * 1000 }
        return ColoredMesh(positions: mm, normals: normals, colors: colors, indices: idx)
    }

    // MARK: photo consistency

    /// Peels off surface voxels whose colour disagrees between the photos that really see them.
    static func photoConsistency(_ occ: inout [Float], views all: [CamView], N: Int, NY: Int,
                                 lo: SIMD3<Float>, step: Float,
                                 progress: @escaping @Sendable (String, Double) -> Void) {
        // at most 48 photos, spread over the whole scan
        var views: [CamView] = []
        let keep = min(48, all.count)
        for t in 0..<keep { views.append(all[t * all.count / keep]) }
        let backup = occ
        var total0 = 0
        for v in occ where v > 0.5 { total0 += 1 }
        var removed = 0
        let rounds = 12
        var surf: [Int] = []
        var pts: [SIMD3<Float>] = []
        var nrm: [SIMD3<Float>] = []
        var cols: [SIMD3<Float>] = []
        for round in 0..<rounds {
            progress("Refining with the photo colours: \(round + 1) / \(rounds)", 0.6 + 0.2 * Double(round) / Double(rounds))
            surf.removeAll(keepingCapacity: true)
            pts.removeAll(keepingCapacity: true)
            nrm.removeAll(keepingCapacity: true)
            for k in 0..<N { for j in 0..<NY { for i in 0..<N {
                let id = (k * NY + j) * N + i
                if occ[id] < 0.5 { continue }
                var nv = SIMD3<Float>(0, 0, 0)
                var open = false
                if i == 0 || occ[id - 1] < 0.5 { nv.x -= 1; open = true }
                if i == N - 1 || occ[id + 1] < 0.5 { nv.x += 1; open = true }
                if j > 0 && occ[id - N] < 0.5 { nv.y -= 1; open = true }      // the table below is not "open"
                if j == NY - 1 || occ[id + N] < 0.5 { nv.y += 1; open = true }
                if k == 0 || occ[id - N * NY] < 0.5 { nv.z -= 1; open = true }
                if k == N - 1 || occ[id + N * NY] < 0.5 { nv.z += 1; open = true }
                if !open { continue }
                surf.append(id)
                pts.append(lo + SIMD3<Float>(Float(i), Float(j), Float(k)) * step)
                let l = simd_length(nv)
                nrm.append(l > 0 ? nv / l : SIMD3<Float>(0, 0, 0))
            } } }
            if surf.isEmpty { break }
            let maps = views.map { depthMap(pts, $0, scale: 0.5, radius: step * 0.8) }
            var carve: [Int] = []
            for (si, id) in surf.enumerated() {
                let p = pts[si], nv = nrm[si]
                cols.removeAll(keepingCapacity: true)
                for (vi, v) in views.enumerated() {
                    let toC = v.C - p
                    let dist = simd_length(toC)
                    if nv != SIMD3<Float>(0, 0, 0) && simd_dot(nv, toC / dist) < 0.2 { continue }
                    guard let pr = project(v, p, 0.5) else { continue }
                    let m = maps[vi]
                    let ui = Int(pr.x), ri = Int(pr.y)
                    if ui < 0 || ri < 0 || ui >= m.w || ri >= m.h { continue }
                    if pr.z > m.d[ri * m.w + ui] + 1.5 * step { continue }          // something is in front of it
                    cols.append(sample(v, pr.x * 2, pr.y * 2))
                }
                if cols.count < 4 { continue }
                let med = median(cols)
                let thr = 0.12 + 0.2 * max(med.x, max(med.y, med.z))
                var bad = 0
                for c in cols {
                    let d = simd_abs(c - med)
                    if max(d.x, max(d.y, d.z)) > thr { bad += 1 }
                }
                if Float(bad) >= 0.45 * Float(cols.count) { carve.append(id) }
            }
            if carve.count < max(20, surf.count / 400) { break }
            for id in carve { occ[id] = 0 }
            removed += carve.count
            if Float(removed) > 0.35 * Float(total0) {      // something went wrong (poses, light): keep the outline result
                occ = backup
                return
            }
        }
    }

    // MARK: colours

    static func colour(pos: [SIMD3<Float>], normals: [SIMD3<Float>], views: [CamView], nb: [[Int32]], step: Float,
                       progress: @escaping @Sendable (String, Double) -> Void) -> [SIMD3<Float>] {
        var colors = [SIMD3<Float>](repeating: SIMD3<Float>(0.6, 0.6, 0.6), count: pos.count)
        var done = [Bool](repeating: false, count: pos.count)
        progress("Colouring: preparing…", 0.86)
        let maps = views.map { depthMap(pos, $0, scale: 0.5, radius: step * 0.9) }
        var cands: [(Float, SIMD3<Float>)] = []
        var cs: [SIMD3<Float>] = []
        for vi in 0..<pos.count {
            if vi % 5000 == 0 { progress("Colouring: \(vi * 100 / max(1, pos.count)) %", 0.86 + 0.14 * Double(vi) / Double(max(1, pos.count))) }
            let p = pos[vi], nv = normals[vi]
            cands.removeAll(keepingCapacity: true)
            for (k, v) in views.enumerated() {
                let toC = v.C - p
                let d = simd_length(toC)
                let c = simd_dot(nv, toC / d)
                if c < 0.25 { continue }
                guard let pr = project(v, p, 0.5) else { continue }
                let m = maps[k]
                let ui = Int(pr.x), ri = Int(pr.y)
                if ui < 0 || ri < 0 || ui >= m.w || ri >= m.h { continue }
                if pr.z > m.d[ri * m.w + ui] + 1.5 * step { continue }
                // stay off the edge of the photo
                let fu = pr.x * 2, fr = pr.y * 2
                if fu < 2 || fr < 2 || fu > Float(v.w - 3) || fr > Float(v.h - 3) { continue }
                cands.append((c * c / max(0.05, d * d), sample(v, fu, fr)))
            }
            if cands.isEmpty { continue }
            cands.sort { $0.0 > $1.0 }
            if cands.count > 8 { cands.removeLast(cands.count - 8) }
            cs.removeAll(keepingCapacity: true)
            for c in cands { cs.append(c.1) }
            let med = median(cs)
            var acc = SIMD3<Float>(0, 0, 0), wsum: Float = 0
            for (w, c) in cands {
                let d = simd_abs(c - med)
                if max(d.x, max(d.y, d.z)) > 0.15 { continue }     // highlight or a wrong photo
                acc += w * c
                wsum += w
            }
            colors[vi] = wsum > 0 ? acc / wsum : med
            done[vi] = true
        }
        // vertices no photo saw: take the colour of their neighbours
        for _ in 0..<30 {
            var changed = false
            var next = done
            for vi in 0..<pos.count where !done[vi] {
                var acc = SIMD3<Float>(0, 0, 0), n = 0
                for j in nb[vi] where done[Int(j)] { acc += colors[Int(j)]; n += 1 }
                if n > 0 { colors[vi] = acc / Float(n); next[vi] = true; changed = true }
            }
            done = next
            if !changed { break }
        }
        return colors
    }

    // MARK: helpers

    /// Pixel position (scaled by s) and depth of a world point in a photo, nil when behind the camera.
    @inline(__always)
    static func project(_ v: CamView, _ p: SIMD3<Float>, _ s: Float) -> SIMD3<Float>? {
        let q = v.P * SIMD4<Float>(p, 1)
        if q.z > -0.03 { return nil }
        let z = -q.z
        return SIMD3<Float>((v.fx * q.x / z + v.cx) * s, (v.cy - v.fy * q.y / z) * s, z)
    }

    /// The nearest depth of the given points in a photo (each point covers a small disc).
    static func depthMap(_ pts: [SIMD3<Float>], _ v: CamView, scale s: Float, radius: Float) -> DepthMap {
        let w = max(1, Int(Float(v.w) * s)), h = max(1, Int(Float(v.h) * s))
        var d = [Float](repeating: Float.greatestFiniteMagnitude, count: w * h)
        let fx = v.fx * s
        for p in pts {
            guard let pr = project(v, p, s) else { continue }
            let rad = max(0, min(4, Int((fx * radius / pr.z).rounded(.up))))
            let ui = Int(pr.x), ri = Int(pr.y)
            if ui < -rad || ri < -rad || ui >= w + rad || ri >= h + rad { continue }
            var y = max(0, ri - rad)
            let y1 = min(h - 1, ri + rad), x0 = max(0, ui - rad), x1 = min(w - 1, ui + rad)
            while y <= y1 {
                var x = x0
                while x <= x1 {
                    let o = y * w + x
                    if pr.z < d[o] { d[o] = pr.z }
                    x += 1
                }
                y += 1
            }
        }
        return DepthMap(w: w, h: h, s: s, d: d)
    }

    /// Bilinear colour (0…1) at a full-resolution pixel position.
    @inline(__always)
    static func sample(_ v: CamView, _ x: Float, _ y: Float) -> SIMD3<Float> {
        let xc = min(max(x, 0), Float(v.w - 1)), yc = min(max(y, 0), Float(v.h - 1))
        let x0 = Int(xc), y0 = Int(yc)
        let x1 = min(x0 + 1, v.w - 1), y1 = min(y0 + 1, v.h - 1)
        let ax = xc - Float(x0), ay = yc - Float(y0)
        func px(_ xx: Int, _ yy: Int) -> SIMD3<Float> {
            let o = (yy * v.w + xx) * 4
            return SIMD3<Float>(Float(v.rgb[o]), Float(v.rgb[o + 1]), Float(v.rgb[o + 2]))
        }
        let top = px(x0, y0) * (1 - ax) + px(x1, y0) * ax
        let bot = px(x0, y1) * (1 - ax) + px(x1, y1) * ax
        return (top * (1 - ay) + bot * ay) / 255
    }

    /// Per-channel median.
    static func median(_ c: [SIMD3<Float>]) -> SIMD3<Float> {
        if c.isEmpty { return SIMD3<Float>(0, 0, 0) }
        let r = c.map { $0.x }.sorted(), g = c.map { $0.y }.sorted(), b = c.map { $0.z }.sorted()
        let m = c.count / 2
        return SIMD3<Float>(r[m], g[m], b[m])
    }

    /// Vertex neighbours from the triangles.
    static func neighbours(_ count: Int, _ idx: [UInt32]) -> [[Int32]] {
        var nb = [[Int32]](repeating: [], count: count)
        var t = 0
        while t + 2 < idx.count {
            let a = Int(idx[t]), b = Int(idx[t + 1]), c = Int(idx[t + 2])
            nb[a].append(Int32(b)); nb[a].append(Int32(c))
            nb[b].append(Int32(a)); nb[b].append(Int32(c))
            nb[c].append(Int32(a)); nb[c].append(Int32(b))
            t += 3
        }
        for i in 0..<count where !nb[i].isEmpty { nb[i] = Array(Set(nb[i])) }
        return nb
    }

    /// Taubin smoothing (lambda / mu): removes the voxel steps but keeps the volume.
    static func taubin(_ p: inout [SIMD3<Float>], _ nb: [[Int32]], iterations: Int) {
        var tmp = p
        for it in 0..<(iterations * 2) {
            let f: Float = it % 2 == 0 ? 0.5 : -0.53
            for i in 0..<p.count {
                let n = nb[i]
                if n.isEmpty { tmp[i] = p[i]; continue }
                var avg = SIMD3<Float>(0, 0, 0)
                for j in n { avg += p[Int(j)] }
                avg /= Float(n.count)
                tmp[i] = p[i] + f * (avg - p[i])
            }
            swap(&p, &tmp)
        }
    }

    /// Area-weighted normals of the smoothed surface, turned to agree with the outward reference normals.
    static func vertexNormals(_ p: [SIMD3<Float>], _ idx: [UInt32], reference: [SIMD3<Float>]) -> [SIMD3<Float>] {
        var n = [SIMD3<Float>](repeating: SIMD3<Float>(0, 0, 0), count: p.count)
        var t = 0
        while t + 2 < idx.count {
            let a = Int(idx[t]), b = Int(idx[t + 1]), c = Int(idx[t + 2])
            let fn = simd_cross(p[b] - p[a], p[c] - p[a])
            n[a] += fn; n[b] += fn; n[c] += fn
            t += 3
        }
        for i in 0..<n.count {
            let l = simd_length(n[i])
            if l < 1e-12 { n[i] = reference[i]; continue }
            var v = n[i] / l
            if simd_dot(v, reference[i]) < 0 { v = -v }
            n[i] = v
        }
        return n
    }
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
