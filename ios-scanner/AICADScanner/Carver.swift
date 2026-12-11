// On-phone reconstruction that works on every iPhone (no LiDAR, no server):
// 1. Vision cuts the object out of every photo (foreground mask, 960 px, grown by 1 px so thin stems survive).
// 2. A coarse 5 mm pass finds the object; a fine pass (about 1.2 mm voxels) over just the object carves
//    away every voxel that falls outside the outline in several photos (visual hull, ARKit camera poses).
// 3. Photo-consistency carving: a surface voxel that some outline already doubts and that the photos which
//    really see it show in clearly different colours is empty space (the gap between two stems) and is carved.
// 4. The surface is extracted (surface nets), smoothed (Taubin, keeps the volume) and coloured twice:
//    robust vertex colours (PLY, STL viewers) and a photo texture atlas painted from the full-resolution photos
//    (each triangle from the photo that sees it best, neighbours agreeing, exposure matched between photos).
// Limits (honest): hollows that no photo looks into (inside of a vase) stay filled; parts thinner than about
// 2 mm can still break; shiny or transparent objects cut out and colour badly.
import Foundation
import Vision
import CoreImage
import CoreGraphics
import ImageIO
import simd

nonisolated struct TextureMap: Sendable {
    let size: Int                 // the atlas is size x size pixels, RGBX
    let rgba: [UInt8]
    let uvs: [SIMD2<Float>]       // one per triangle corner (same order as indices), origin top-left
}

nonisolated struct ColoredMesh: Sendable {
    var positions: [SIMD3<Float>]   // millimetres; origin = base point, y up
    var normals: [SIMD3<Float>]
    var colors: [SIMD3<Float>]      // 0…1
    var indices: [UInt32]
    var texture: TextureMap? = nil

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
        case .empty: return "Nothing was left after carving. Make sure you tapped the table next to the object and kept it in the middle while walking around."
        }
    }
}

nonisolated enum Carver {
    nonisolated struct CamView {
        let P: simd_float4x4                      // world -> camera
        let fx: Float, fy: Float, cx: Float, cy: Float   // full-resolution pixels
        let fullW: Int, fullH: Int
        let mw: Int, mh: Int, ms: Float           // mask size; mask pixel = full pixel * ms
        let mask: [UInt8]
        let labels: [UInt8]                       // Vision instance of every pixel (0 = none), lw x lh
        let lw: Int, lh: Int
        let rw: Int, rh: Int, rs: Float           // small colour image; pixel = full pixel * rs
        let rgb: [UInt8]                          // RGBX
        let C: SIMD3<Float>                       // camera centre
        let file: URL
    }

    nonisolated struct DepthMap {
        let w: Int, h: Int, s: Float              // pixel = full pixel * s
        var d: [Float]
    }

    nonisolated struct Grid {
        let nx: Int, ny: Int, nz: Int
        let lo: SIMD3<Float>
        let step: Float
        var count: Int { nx * ny * nz }
        @inline(__always) func id(_ i: Int, _ j: Int, _ k: Int) -> Int { (k * ny + j) * nx + i }
        @inline(__always) func pos(_ i: Int, _ j: Int, _ k: Int) -> SIMD3<Float> {
            lo + SIMD3<Float>(Float(i), Float(j), Float(k)) * step
        }
    }

    static func run(folder: URL, voxel: Float = 0.0012,
                    progress: @escaping @Sendable (String, Double) -> Void) throws -> ColoredMesh {
        let rec = try ScanStore.load(folder)
        let MW = 960, RW = 480
        let all = rec.frames
        let frames = all.count > 120 ? (0..<120).map { all[$0 * all.count / 120] } : all
        var views: [CamView] = []
        for (i, fr) in frames.enumerated() {
            progress("Cutting out the object: photo \(i + 1) / \(frames.count)", 0.25 * Double(i) / Double(max(1, frames.count)))
            let url = folder.appendingPathComponent("images").appendingPathComponent(fr.file)
            guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
                  let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else { continue }
            let ms = Float(MW) / Float(fr.width)
            let mw = MW, mh = max(1, Int((Float(fr.height) * ms).rounded()))
            guard let cut = try? foregroundMask(cg, w: mw, h: mh) else { continue }
            var mask = cut.mask
            // a photo where the cut-out failed (nothing, or almost everything) would carve wrongly: skip it
            let frac = Float(mask.reduce(0) { $0 + Int($1) }) / Float(mw * mh)
            if frac < 0.003 || frac > 0.8 { continue }
            mask = dilate(mask, mw, mh)
            let rs = Float(RW) / Float(fr.width)
            let rw = RW, rh = max(1, Int((Float(fr.height) * rs).rounded()))
            let K = simd_float3x3(array: fr.intrinsics)
            let T = simd_float4x4(array: fr.transform)
            views.append(CamView(P: T.inverse,
                                 fx: K.columns.0.x, fy: K.columns.1.y, cx: K.columns.2.x, cy: K.columns.2.y,
                                 fullW: fr.width, fullH: fr.height,
                                 mw: mw, mh: mh, ms: ms, mask: mask,
                                 labels: cut.labels, lw: cut.lw, lh: cut.lh,
                                 rw: rw, rh: rh, rs: rs, rgb: rasterRGB(cg, w: rw, h: rh),
                                 C: T.position, file: url))
        }
        guard views.count >= 8 else { throw CarveError.tooFewViews(views.count) }

        // coarse pass (5 mm) over a 40 x 45 cm block standing on the table: where is the object?
        let base = SIMD3<Float>(rec.center[0], rec.planeY, rec.center[2])
        let coarse = Grid(nx: 81, ny: 91, nz: 81, lo: SIMD3<Float>(base.x - 0.2, base.y, base.z - 0.2), step: 0.005)
        var cSeen = [UInt16](repeating: 0, count: coarse.count)
        var cOut = [UInt16](repeating: 0, count: coarse.count)
        hull(coarse, views, seen: &cSeen, outside: &cOut, progress: progress, label: "Finding the object", p0: 0.25, p1: 0.3)
        var cOcc = solid(coarse, cSeen, cOut)
        keepComponents(&cOcc, coarse)
        var i0 = Int.max, j0 = Int.max, k0 = Int.max, i1 = -1, j1 = -1, k1 = -1
        for k in 0..<coarse.nz { for j in 0..<coarse.ny { for i in 0..<coarse.nx where cOcc[coarse.id(i, j, k)] != 0 {
            i0 = min(i0, i); j0 = min(j0, j); k0 = min(k0, k)
            i1 = max(i1, i); j1 = max(j1, j); k1 = max(k1, k)
        } } }
        guard i1 >= 0 else { throw CarveError.empty }
        cSeen = []; cOut = []; cOcc = []

        // now that we know where the object is: in every photo keep only the cut-out parts that belong to it
        // (Vision also cuts out toys, bags or the paper sheet nearby, which would make the shape fatter)
        progress("Separating the object from other things…", 0.3)
        let objLo = coarse.pos(i0, j0, k0) - SIMD3<Float>(repeating: 0.01)
        let objHi = coarse.pos(i1, j1, k1) + SIMD3<Float>(repeating: 0.01)
        for vi in views.indices { views[vi] = isolate(views[vi], lo: objLo, hi: objHi) }
        for v in views {
            saveMaskPNG(v.mask, w: v.mw, h: v.mh, to: folder.appendingPathComponent("images")
                .appendingPathComponent("mask_" + v.file.lastPathComponent.replacingOccurrences(of: ".jpg", with: ".png")))
        }

        // fine pass over the object only (about 1.2 mm voxels, at most 14 million of them)
        let margin: Float = 0.012
        let bLo = coarse.pos(i0, j0, k0) - SIMD3<Float>(repeating: margin)
        let bHi = coarse.pos(i1, j1, k1) + SIMD3<Float>(repeating: margin)
        let lo = SIMD3<Float>(bLo.x, base.y, bLo.z)
        let ext = bHi - lo
        var step = voxel
        let est = (ext.x / step + 1) * (ext.y / step + 1) * (ext.z / step + 1)
        let budget: Float = 14_000_000
        if est > budget { step *= cbrt(est / budget) }
        let g = Grid(nx: Int(ext.x / step) + 2, ny: Int(ext.y / step) + 2, nz: Int(ext.z / step) + 2, lo: lo, step: step)
        var seen = [UInt16](repeating: 0, count: g.count)
        var outside = [UInt16](repeating: 0, count: g.count)
        hull(g, views, seen: &seen, outside: &outside, progress: progress, label: "Carving the shape", p0: 0.3, p1: 0.5)
        var occ = solid(g, seen, outside)
        seen = []
        trimSkirt(&occ, g)
        keepComponents(&occ, g)
        photoConsistency(&occ, outside: outside, g: g, views: views, progress: progress)
        outside = []
        keepComponents(&occ, g)

        progress("Building the surface…", 0.66)
        let f = smooth(occ, g)
        occ = []
        let nets = surfaceNets(f, g)
        var pos = nets.0
        let idx = nets.1
        guard !pos.isEmpty, !idx.isEmpty else { throw CarveError.empty }

        // grid -> world, reference normals from the field gradient (they point outwards)
        func F(_ i: Int, _ j: Int, _ k: Int) -> Float {
            f[g.id(min(max(i, 0), g.nx - 1), min(max(j, 0), g.ny - 1), min(max(k, 0), g.nz - 1))]
        }
        var gradN = [SIMD3<Float>](repeating: SIMD3<Float>(0, 1, 0), count: pos.count)
        for (vi, gp) in pos.enumerated() {
            let i = Int(gp.x.rounded()), j = Int(gp.y.rounded()), k = Int(gp.z.rounded())
            let grad = SIMD3<Float>(F(i + 1, j, k) - F(i - 1, j, k), F(i, j + 1, k) - F(i, j - 1, k), F(i, j, k + 1) - F(i, j, k - 1))
            let l = simd_length(grad)
            if l > 1e-6 { gradN[vi] = -grad / l }
            pos[vi] = lo + gp * step
        }

        progress("Smoothing the surface…", 0.7)
        let nb = neighbours(pos.count, idx)
        taubin(&pos, nb, iterations: 5)
        let normals = vertexNormals(pos, idx, reference: gradN)

        let coloured = colour(pos: pos, normals: normals, views: views, nb: nb, step: step, progress: progress)
        let tex = texture(pos: pos, normals: normals, colors: coloured.colors, idx: idx, views: views,
                          maps: coloured.maps, step: step, progress: progress)
        let mm = pos.map { ($0 - base) * 1000 }
        return ColoredMesh(positions: mm, normals: normals, colors: coloured.colors, indices: idx, texture: tex)
    }

    // MARK: carving

    /// Counts, for every voxel, how many photos see it and in how many it falls outside the cut-out.
    static func hull(_ g: Grid, _ views: [CamView], seen: inout [UInt16], outside: inout [UInt16],
                     progress: @escaping @Sendable (String, Double) -> Void, label: String, p0: Double, p1: Double) {
        for (vi, v) in views.enumerated() {
            progress("\(label): \(vi + 1) / \(views.count)", p0 + (p1 - p0) * Double(vi) / Double(views.count))
            let fx = v.fx * v.ms, fy = v.fy * v.ms, cx = v.cx * v.ms, cy = v.cy * v.ms
            let dx = v.P.columns.0 * g.step          // camera-space change for one voxel along x
            for k in 0..<g.nz {
                for j in 0..<g.ny {
                    var q = v.P * SIMD4<Float>(g.pos(0, j, k), 1)
                    let row = g.id(0, j, k)
                    for i in 0..<g.nx {
                        defer { q += dx }
                        if q.z > -0.03 { continue }                 // behind or too close to the camera
                        let iz = -1 / q.z
                        let u = fx * q.x * iz + cx
                        let r = cy - fy * q.y * iz
                        if u < 0 || r < 0 { continue }
                        let ui = Int(u), ri = Int(r)
                        if ui >= v.mw || ri >= v.mh { continue }
                        seen[row + i] &+= 1
                        if v.mask[ri * v.mw + ui] == 0 { outside[row + i] &+= 1 }
                    }
                }
            }
        }
    }

    /// Keep a voxel seen by >= 4 photos and outside the cut-out in at most 1 of 12 of them; drop the table layer.
    static func solid(_ g: Grid, _ seen: [UInt16], _ outside: [UInt16]) -> [UInt8] {
        let floorCut = min(g.ny, Int((0.004 / g.step).rounded(.up)))
        var occ = [UInt8](repeating: 0, count: g.count)
        for k in 0..<g.nz { for j in floorCut..<g.ny { for i in 0..<g.nx {
            let id = g.id(i, j, k)
            let s = Int(seen[id])
            if s >= 4 && Int(outside[id]) <= max(1, s / 12) { occ[id] = 1 }
        } } }
        return occ
    }

    /// Drops floating debris but keeps every real part (a flower whose stem broke is kept too).
    static func keepComponents(_ occ: inout [UInt8], _ g: Grid) {
        var label = [Int32](repeating: -1, count: occ.count)
        var sizes: [Int] = []
        var queue: [Int] = []
        let sy = g.nx, sz = g.nx * g.ny
        for start in 0..<occ.count where occ[start] != 0 && label[start] < 0 {
            let cur = Int32(sizes.count)
            queue.removeAll(keepingCapacity: true)
            queue.append(start)
            label[start] = cur
            var head = 0
            while head < queue.count {
                let id = queue[head]; head += 1
                let i = id % g.nx, j = (id / g.nx) % g.ny, k = id / sz
                for d in 0..<6 {
                    var m = -1
                    switch d {
                    case 0: if i > 0 { m = id - 1 }
                    case 1: if i < g.nx - 1 { m = id + 1 }
                    case 2: if j > 0 { m = id - sy }
                    case 3: if j < g.ny - 1 { m = id + sy }
                    case 4: if k > 0 { m = id - sz }
                    default: if k < g.nz - 1 { m = id + sz }
                    }
                    if m >= 0 && occ[m] != 0 && label[m] < 0 {
                        label[m] = cur
                        queue.append(m)
                    }
                }
            }
            sizes.append(queue.count)
        }
        let largest = sizes.max() ?? 0
        let keepMin = max(30, largest / 50)
        for id in 0..<occ.count where occ[id] != 0 {
            if sizes[Int(label[id])] < keepMin { occ[id] = 0 }
        }
    }

    static func dilate(_ m: [UInt8], _ w: Int, _ h: Int) -> [UInt8] {
        var out = m
        for y in 0..<h {
            for x in 0..<w where m[y * w + x] == 0 {
                let o = y * w + x
                if (x > 0 && m[o - 1] != 0) || (x < w - 1 && m[o + 1] != 0) ||
                   (y > 0 && m[o - w] != 0) || (y < h - 1 && m[o + w] != 0) { out[o] = 1 }
            }
        }
        return out
    }

    /// Removes the thin "skirt" around the foot of the object: the shadow on the table is often cut out together
    /// with the object, which leaves a flat lip on one side. The bottom 10 mm may not reach further out than the
    /// object 12 mm above the table (plus 2.5 mm). Skipped for flat objects lower than 25 mm.
    static func trimSkirt(_ occ: inout [UInt8], _ g: Grid) {
        let refJ = Int((0.012 / g.step).rounded())
        let topJ = Int((0.025 / g.step).rounded())
        if refJ < 2 || topJ >= g.ny { return }
        var high = false
        for k in 0..<g.nz { for i in 0..<g.nx where occ[g.id(i, topJ, k)] != 0 { high = true; break }; if high { break } }
        if !high { return }
        let r = max(1, Int((0.0025 / g.step).rounded()))
        var foot = [UInt8](repeating: 0, count: g.nx * g.nz)
        for k in 0..<g.nz {
            for i in 0..<g.nx where occ[g.id(i, refJ, k)] != 0 {
                for kk in max(0, k - r)...min(g.nz - 1, k + r) {
                    for ii in max(0, i - r)...min(g.nx - 1, i + r) { foot[kk * g.nx + ii] = 1 }
                }
            }
        }
        for j in 0..<refJ {
            for k in 0..<g.nz {
                for i in 0..<g.nx where foot[k * g.nx + i] == 0 { occ[g.id(i, j, k)] = 0 }
            }
        }
    }

    /// Keeps, in one photo, only the Vision instances that lie mostly inside the object's box (seen in that photo).
    /// When that would remove much of what is inside the box (Vision merged the object with something), the photo
    /// keeps its whole cut-out.
    static func isolate(_ v: CamView, lo: SIMD3<Float>, hi: SIMD3<Float>) -> CamView {
        if v.labels.isEmpty || v.lw < 1 || v.lh < 1 { return v }
        var bx0 = Float.greatestFiniteMagnitude, by0 = Float.greatestFiniteMagnitude
        var bx1 = -Float.greatestFiniteMagnitude, by1 = -Float.greatestFiniteMagnitude
        for c in 0..<8 {
            let p = SIMD3<Float>(c & 1 == 0 ? lo.x : hi.x, c & 2 == 0 ? lo.y : hi.y, c & 4 == 0 ? lo.z : hi.z)
            guard let pr = project(v, p) else { return v }
            bx0 = min(bx0, pr.x * v.ms); bx1 = max(bx1, pr.x * v.ms)
            by0 = min(by0, pr.y * v.ms); by1 = max(by1, pr.y * v.ms)
        }
        var total = [Int](repeating: 0, count: 256), inside = [Int](repeating: 0, count: 256)
        var insideAll = 0
        for y in 0..<v.mh {
            let ly = min(v.lh - 1, y * v.lh / v.mh)
            let inY = Float(y) >= by0 && Float(y) <= by1
            for x in 0..<v.mw where v.mask[y * v.mw + x] != 0 {
                let l = Int(v.labels[ly * v.lw + min(v.lw - 1, x * v.lw / v.mw)])
                let inBox = inY && Float(x) >= bx0 && Float(x) <= bx1
                total[l] += 1
                if inBox { inside[l] += 1; insideAll += 1 }
            }
        }
        var keep = [Bool](repeating: true, count: 256)
        var dropped = 0, droppedInside = 0
        for l in 1..<256 where total[l] > 0 && Float(inside[l]) < 0.5 * Float(total[l]) {
            keep[l] = false
            dropped += 1
            droppedInside += inside[l]
        }
        if dropped == 0 || Float(droppedInside) > 0.4 * Float(insideAll) { return v }
        var mask = v.mask
        for y in 0..<v.mh {
            let ly = min(v.lh - 1, y * v.lh / v.mh)
            for x in 0..<v.mw where mask[y * v.mw + x] != 0 {
                let l = Int(v.labels[ly * v.lw + min(v.lw - 1, x * v.lw / v.mw)])
                if !keep[l] { mask[y * v.mw + x] = 0 }
            }
        }
        return CamView(P: v.P, fx: v.fx, fy: v.fy, cx: v.cx, cy: v.cy, fullW: v.fullW, fullH: v.fullH,
                       mw: v.mw, mh: v.mh, ms: v.ms, mask: mask, labels: v.labels, lw: v.lw, lh: v.lh,
                       rw: v.rw, rh: v.rh, rs: v.rs, rgb: v.rgb, C: v.C, file: v.file)
    }

    // MARK: photo consistency

    /// Peels off surface voxels that an outline already doubts and whose colour disagrees between the photos
    /// that really see them. Voxels inside every outline (thin stems) are never touched.
    static func photoConsistency(_ occ: inout [UInt8], outside: [UInt16], g: Grid, views all: [CamView],
                                 progress: @escaping @Sendable (String, Double) -> Void) {
        var views: [CamView] = []
        let keep = min(48, all.count)
        for t in 0..<keep { views.append(all[t * all.count / keep]) }
        let backup = occ
        var total0 = 0
        for v in occ where v != 0 { total0 += 1 }
        var removed = 0
        let rounds = 14
        var pts: [SIMD3<Float>] = []
        var cand: [(Int, Int)] = []                   // (voxel id, index into pts)
        var nrm: [SIMD3<Float>] = []
        var cols: [SIMD3<Float>] = []
        let sy = g.nx, sz = g.nx * g.ny
        for round in 0..<rounds {
            progress("Opening the gaps with the photo colours: \(round + 1) / \(rounds)", 0.5 + 0.15 * Double(round) / Double(rounds))
            pts.removeAll(keepingCapacity: true)
            cand.removeAll(keepingCapacity: true)
            nrm.removeAll(keepingCapacity: true)
            for k in 0..<g.nz { for j in 0..<g.ny { for i in 0..<g.nx {
                let id = g.id(i, j, k)
                if occ[id] == 0 { continue }
                var nv = SIMD3<Float>(0, 0, 0)
                var open = false
                if i == 0 || occ[id - 1] == 0 { nv.x -= 1; open = true }
                if i == g.nx - 1 || occ[id + 1] == 0 { nv.x += 1; open = true }
                if j > 0 && occ[id - sy] == 0 { nv.y -= 1; open = true }        // the table below is not "open"
                if j == g.ny - 1 || occ[id + sy] == 0 { nv.y += 1; open = true }
                if k == 0 || occ[id - sz] == 0 { nv.z -= 1; open = true }
                if k == g.nz - 1 || occ[id + sz] == 0 { nv.z += 1; open = true }
                if !open { continue }
                if outside[id] > 0 {
                    cand.append((id, pts.count))
                    let l = simd_length(nv)
                    nrm.append(l > 0 ? nv / l : SIMD3<Float>(0, 0, 0))
                }
                pts.append(g.pos(i, j, k))
            } } }
            if cand.isEmpty { break }
            let maps = views.map { depthMap(pts, $0, scale: $0.rs, radius: g.step * 0.8) }
            var carve: [Int] = []
            for (ci, c) in cand.enumerated() {
                let p = pts[c.1], nv = nrm[ci]
                cols.removeAll(keepingCapacity: true)
                for (vi, v) in views.enumerated() {
                    let toC = v.C - p
                    let dist = simd_length(toC)
                    if nv != SIMD3<Float>(0, 0, 0) && simd_dot(nv, toC / dist) < 0.2 { continue }
                    guard let pr = project(v, p) else { continue }
                    let m = maps[vi]
                    let ui = Int(pr.x * m.s), ri = Int(pr.y * m.s)
                    if ui < 0 || ri < 0 || ui >= m.w || ri >= m.h { continue }
                    if pr.z > m.d[ri * m.w + ui] + 1.5 * g.step { continue }       // something is in front of it
                    cols.append(sampleSmall(v, pr.x * v.rs, pr.y * v.rs))
                }
                if cols.count < 4 { continue }
                let med = median(cols)
                let thr = 0.12 + 0.2 * max(med.x, max(med.y, med.z))
                var bad = 0
                for col in cols {
                    let d = simd_abs(col - med)
                    if max(d.x, max(d.y, d.z)) > thr { bad += 1 }
                }
                if Float(bad) >= 0.45 * Float(cols.count) { carve.append(c.0) }
            }
            if carve.count < max(10, cand.count / 500) { break }
            for id in carve { occ[id] = 0 }
            removed += carve.count
            if Float(removed) > 0.35 * Float(total0) {      // something went wrong (poses, light): keep the outline result
                occ = backup
                return
            }
        }
    }

    // MARK: colours

    nonisolated struct ColourResult {
        let colors: [SIMD3<Float>]
        let maps: [DepthMap]
    }

    /// Robust vertex colours: median of the best photos that really see the vertex, highlights dropped.
    static func colour(pos: [SIMD3<Float>], normals: [SIMD3<Float>], views: [CamView], nb: [[Int32]], step: Float,
                       progress: @escaping @Sendable (String, Double) -> Void) -> ColourResult {
        var colors = [SIMD3<Float>](repeating: SIMD3<Float>(0.6, 0.6, 0.6), count: pos.count)
        var done = [Bool](repeating: false, count: pos.count)
        progress("Colouring: preparing…", 0.72)
        let maps = views.map { depthMap(pos, $0, scale: $0.rs, radius: step * 0.9) }
        var cands: [(Float, SIMD3<Float>)] = []
        var cs: [SIMD3<Float>] = []
        for vi in 0..<pos.count {
            if vi % 5000 == 0 { progress("Colouring: \(vi * 100 / max(1, pos.count)) %", 0.72 + 0.06 * Double(vi) / Double(max(1, pos.count))) }
            let p = pos[vi], nv = normals[vi]
            cands.removeAll(keepingCapacity: true)
            for (k, v) in views.enumerated() {
                let toC = v.C - p
                let d = simd_length(toC)
                let c = simd_dot(nv, toC / d)
                if c < 0.25 { continue }
                guard let pr = project(v, p) else { continue }
                let m = maps[k]
                let ui = Int(pr.x * m.s), ri = Int(pr.y * m.s)
                if ui < 0 || ri < 0 || ui >= m.w || ri >= m.h { continue }
                if pr.z > m.d[ri * m.w + ui] + 1.5 * step { continue }
                if pr.x < 8 || pr.y < 8 || pr.x > Float(v.fullW - 9) || pr.y > Float(v.fullH - 9) { continue }
                cands.append((c * c / max(0.01, d * d), sampleSmall(v, pr.x * v.rs, pr.y * v.rs)))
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
        for _ in 0..<40 {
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
        return ColourResult(colors: colors, maps: maps)
    }

    // MARK: photo texture

    /// Paints a texture atlas from the full-resolution photos: every triangle takes the photo that sees it best
    /// (straight on, close, away from the edge), neighbouring triangles prefer the same photo (fewer seams), and
    /// every photo is colour-corrected per vertex to the robust colours, so photo patches do not show.
    static func texture(pos: [SIMD3<Float>], normals: [SIMD3<Float>], colors: [SIMD3<Float>], idx: [UInt32],
                        views: [CamView], maps: [DepthMap], step: Float,
                        progress: @escaping @Sendable (String, Double) -> Void) -> TextureMap {
        let triCount = idx.count / 3
        let nv = views.count
        // 1. which photo sees which vertex
        progress("Texture: checking which photo sees what…", 0.78)
        var visible = [UInt8](repeating: 0, count: nv * pos.count)
        for (k, v) in views.enumerated() {
            let m = maps[k]
            for (i, p) in pos.enumerated() {
                guard let pr = project(v, p) else { continue }
                if pr.x < 4 || pr.y < 4 || pr.x > Float(v.fullW - 5) || pr.y > Float(v.fullH - 5) { continue }
                let ui = Int(pr.x * m.s), ri = Int(pr.y * m.s)
                if ui < 0 || ri < 0 || ui >= m.w || ri >= m.h { continue }
                if pr.z > m.d[ri * m.w + ui] + 2 * step { continue }
                visible[k * pos.count + i] = 1
            }
        }
        // 2. the best 4 photos for every triangle
        progress("Texture: choosing the best photo for every triangle…", 0.82)
        let KC = 4
        var candView = [Int32](repeating: -1, count: triCount * KC)
        var candScore = [Float](repeating: 0, count: triCount * KC)
        for t in 0..<triCount {
            let ia = Int(idx[3 * t]), ib = Int(idx[3 * t + 1]), ic = Int(idx[3 * t + 2])
            let a = pos[ia], b = pos[ib], c = pos[ic]
            let nref = normals[ia] + normals[ib] + normals[ic]
            var n = simd_cross(b - a, c - a)
            let ln = simd_length(n)
            if ln < 1e-12 {
                let lr = simd_length(nref)
                n = lr > 0 ? nref / lr : SIMD3<Float>(0, 1, 0)
            } else {
                n /= ln
                if simd_dot(n, nref) < 0 { n = -n }
            }
            let ctr = (a + b + c) / 3
            for k in 0..<nv {
                let base = k * pos.count
                if visible[base + ia] == 0 || visible[base + ib] == 0 || visible[base + ic] == 0 { continue }
                let v = views[k]
                let toC = v.C - ctr
                let d = simd_length(toC)
                let facing = simd_dot(n, toC / d)
                if facing < 0.3 { continue }
                guard let pr = project(v, ctr) else { continue }
                let edge = min(min(pr.x, Float(v.fullW) - pr.x), min(pr.y, Float(v.fullH) - pr.y))
                let border = min(1, max(0, edge / (0.15 * Float(v.fullH))))
                let score = facing * facing * (v.fx / d) * (0.5 + 0.5 * border)
                var slot = 0, minS = Float.greatestFiniteMagnitude
                for s in 0..<KC {
                    let o = t * KC + s
                    let sc: Float = candView[o] < 0 ? -1 : candScore[o]
                    if sc < minS { minS = sc; slot = s }
                }
                if score > minS {
                    candView[t * KC + slot] = Int32(k)
                    candScore[t * KC + slot] = score
                }
            }
        }
        // 3. labels: best photo, then neighbours agree (3 rounds)
        var label = [Int32](repeating: -1, count: triCount)
        var bestScore = [Float](repeating: 0, count: triCount)
        for t in 0..<triCount {
            var best: Int32 = -1, bs: Float = 0
            for s in 0..<KC where candView[t * KC + s] >= 0 && candScore[t * KC + s] > bs {
                bs = candScore[t * KC + s]; best = candView[t * KC + s]
            }
            label[t] = best
            bestScore[t] = bs
        }
        var vtCount = [Int32](repeating: 0, count: pos.count + 1)
        for c in 0..<(triCount * 3) { vtCount[Int(idx[c]) + 1] += 1 }
        for i in 0..<pos.count { vtCount[i + 1] += vtCount[i] }
        var vtFill = vtCount
        var vtTris = [Int32](repeating: 0, count: triCount * 3)
        for c in 0..<(triCount * 3) {
            let vtx = Int(idx[c])
            vtTris[Int(vtFill[vtx])] = Int32(c / 3)
            vtFill[vtx] += 1
        }
        for _ in 0..<3 {
            var next = label
            for t in 0..<triCount where label[t] >= 0 {
                var agree = [Float](repeating: 0, count: KC)
                var total: Float = 0
                for corner in 0..<3 {
                    let vtx = Int(idx[3 * t + corner])
                    var q = Int(vtCount[vtx])
                    while q < Int(vtCount[vtx + 1]) {
                        let o = Int(vtTris[q])
                        q += 1
                        if o == t { continue }
                        total += 1
                        for s in 0..<KC where candView[t * KC + s] >= 0 && candView[t * KC + s] == label[o] { agree[s] += 1 }
                    }
                }
                var best = label[t], bv: Float = -1
                for s in 0..<KC where candView[t * KC + s] >= 0 {
                    let v = candScore[t * KC + s] / max(1e-6, bestScore[t]) + 0.6 * agree[s] / max(1, total)
                    if v > bv { bv = v; best = candView[t * KC + s] }
                }
                next[t] = best
            }
            label = next
        }
        // 4. exposure of every photo matched to the shared vertex colours
        var ratios = [[SIMD3<Float>]](repeating: [], count: nv)
        for t in stride(from: 0, to: triCount, by: 2) where label[t] >= 0 {
            let k = Int(label[t]), v = views[k]
            let ia = Int(idx[3 * t])
            guard let pr = project(v, pos[ia]) else { continue }
            let s = sampleSmall(v, pr.x * v.rs, pr.y * v.rs)
            if max(s.x, max(s.y, s.z)) < 0.05 { continue }
            ratios[k].append(colors[ia] / simd_max(s, SIMD3<Float>(repeating: 0.02)))
        }
        var gain = [SIMD3<Float>](repeating: SIMD3<Float>(1, 1, 1), count: nv)
        for k in 0..<nv where ratios[k].count >= 20 {
            gain[k] = simd_clamp(median(ratios[k]), SIMD3<Float>(repeating: 0.75), SIMD3<Float>(repeating: 1.33))
        }
        // 5. atlas layout. The two triangles of one surface-nets quad share one square cell and their common edge
        //    is the cell's diagonal, so a quad is painted without a seam inside it. Cells are power-of-two sized
        //    and placed in 3D (Morton) order: neighbouring cells hold neighbouring surface, so the mipmaps (which
        //    remove the sparkle when the model is small on screen) only mix colours that belong together.
        func sharedCount(_ a: Int, _ b: Int) -> Int {
            var n = 0
            for i in 0..<3 { for j in 0..<3 where idx[3 * a + i] == idx[3 * b + j] { n += 1 } }
            return n
        }
        var units: [(Int32, Int32)] = []                         // (triangle, second triangle of the quad or -1)
        units.reserveCapacity(triCount / 2 + 1)
        var ut = 0
        while ut < triCount {
            if ut + 1 < triCount && sharedCount(ut, ut + 1) == 2 {
                units.append((Int32(ut), Int32(ut + 1)))
                ut += 2
            } else {
                units.append((Int32(ut), -1))
                ut += 1
            }
        }
        var lo3 = pos[0], hi3 = pos[0]
        for p in pos { lo3 = simd_min(lo3, p); hi3 = simd_max(hi3, p) }
        let span = simd_max(hi3 - lo3, SIMD3<Float>(repeating: 1e-6))
        func spread(_ v: UInt64) -> UInt64 {
            var r: UInt64 = 0
            for b in 0..<10 { r |= ((v >> UInt64(b)) & 1) << UInt64(3 * b) }
            return r
        }
        var keyed: [(UInt64, Int32)] = []
        keyed.reserveCapacity(units.count)
        for (u, un) in units.enumerated() {
            let a = Int(un.0)
            let ctr = (pos[Int(idx[3 * a])] + pos[Int(idx[3 * a + 1])] + pos[Int(idx[3 * a + 2])]) / 3
            let q = simd_clamp((ctr - lo3) / span, SIMD3<Float>(repeating: 0), SIMD3<Float>(repeating: 1)) * 1023
            let code = spread(UInt64(q.x)) | (spread(UInt64(q.y)) << 1) | (spread(UInt64(q.z)) << 2)
            keyed.append((code, Int32(u)))
        }
        keyed.sort { $0.0 < $1.0 }
        var side = 1
        while side * side < units.count { side *= 2 }
        var T = min(32, 4096 / side)
        if T < 8 { T = max(2, min(32, 8192 / side)) }
        let A = T * side
        func compact(_ x: Int) -> Int {
            var v = x & 0x5555_5555
            v = (v | (v >> 1)) & 0x3333_3333
            v = (v | (v >> 2)) & 0x0F0F_0F0F
            v = (v | (v >> 4)) & 0x00FF_00FF
            v = (v | (v >> 8)) & 0x0000_FFFF
            return v
        }
        let Tf = Float(T), pad: Float = 1
        let pA = SIMD2<Float>(pad, pad), pB = SIMD2<Float>(Tf - pad, pad)
        let pC = SIMD2<Float>(Tf - pad, Tf - pad), pD = SIMD2<Float>(pad, Tf - pad)
        var cellX = [Int32](repeating: 0, count: triCount)
        var cellY = [Int32](repeating: 0, count: triCount)
        var region = [UInt8](repeating: 0, count: triCount)     // 0 whole cell, 1 where x >= y, 2 where x < y
        var loc = [SIMD2<Float>](repeating: SIMD2<Float>(0, 0), count: triCount * 3)
        for (slot, ku) in keyed.enumerated() {
            let un = units[Int(ku.1)]
            let ox = Int32(compact(slot) * T), oy = Int32(compact(slot >> 1) * T)
            let a = Int(un.0)
            cellX[a] = ox; cellY[a] = oy
            if un.1 < 0 {
                loc[3 * a] = pA; loc[3 * a + 1] = pB; loc[3 * a + 2] = pD
                region[a] = 0
                continue
            }
            let b = Int(un.1)
            cellX[b] = ox; cellY[b] = oy
            var shared: [UInt32] = []
            for i in 0..<3 {
                let va = idx[3 * a + i]
                for j in 0..<3 where idx[3 * b + j] == va { shared.append(va) }
            }
            let s1 = shared[0], s2 = shared[1]
            for c in 0..<3 {
                let va = idx[3 * a + c], vb = idx[3 * b + c]
                loc[3 * a + c] = va == s1 ? pA : (va == s2 ? pC : pB)
                loc[3 * b + c] = vb == s1 ? pA : (vb == s2 ? pC : pD)
            }
            region[a] = 1
            region[b] = 2
        }
        var uvs = [SIMD2<Float>](repeating: SIMD2<Float>(0, 0), count: triCount * 3)
        for t in 0..<triCount {
            let o = SIMD2<Float>(Float(cellX[t]), Float(cellY[t]))
            for c in 0..<3 { uvs[3 * t + c] = (o + loc[3 * t + c]) / Float(A) }
        }
        var tex = [UInt8](repeating: 0, count: A * A * 4)
        // 6. paint, one photo at a time (full resolution, released after use). Every triangle corner carries a
        //    colour correction that brings this photo to the robust colour of that vertex (median of many photos),
        //    so neighbouring triangles painted from different photos meet without visible patches.
        var byView = [[Int32]](repeating: [], count: nv + 1)     // last list: triangles no photo sees well
        for t in 0..<triCount { byView[label[t] >= 0 ? Int(label[t]) : nv].append(Int32(t)) }
        let one = SIMD3<Float>(1, 1, 1)
        func paint(_ t: Int, _ corr: (SIMD3<Float>, SIMD3<Float>, SIMD3<Float>),
                   _ sample: ((SIMD3<Float>) -> SIMD3<Float>?)?) {
            let ia = Int(idx[3 * t]), ib = Int(idx[3 * t + 1]), ic = Int(idx[3 * t + 2])
            let a = pos[ia], b = pos[ib], c = pos[ic]
            let ca = colors[ia], cb = colors[ib], cc = colors[ic]
            let L0 = loc[3 * t], L1 = loc[3 * t + 1], L2 = loc[3 * t + 2]
            let v0 = L1 - L0, v1 = L2 - L0
            let den = v0.x * v1.y - v1.x * v0.y
            if abs(den) < 1e-9 { return }
            let ox = Int(cellX[t]), oy = Int(cellY[t])
            let reg = region[t]
            for y in 0..<T {
                for x in 0..<T {
                    let px = Float(x) + 0.5, py = Float(y) + 0.5
                    if reg == 1 && px < py { continue }
                    if reg == 2 && px >= py { continue }
                    let v2 = SIMD2<Float>(px, py) - L0
                    var wb = (v2.x * v1.y - v1.x * v2.y) / den
                    var wc = (v0.x * v2.y - v2.x * v0.y) / den
                    wb = max(0, wb); wc = max(0, wc)
                    let sw = wb + wc
                    if sw > 1 { wb /= sw; wc /= sw }
                    let wa = 1 - wb - wc
                    let p3 = wa * a + wb * b + wc * c
                    var col = wa * ca + wb * cb + wc * cc
                    if let sample, let s = sample(p3) {
                        col = s * (wa * corr.0 + wb * corr.1 + wc * corr.2)
                    }
                    col = simd_clamp(col, SIMD3<Float>(repeating: 0), SIMD3<Float>(repeating: 1))
                    let o = ((oy + y) * A + (ox + x)) * 4
                    tex[o] = UInt8((col.x * 255).rounded())
                    tex[o + 1] = UInt8((col.y * 255).rounded())
                    tex[o + 2] = UInt8((col.z * 255).rounded())
                    tex[o + 3] = 255
                }
            }
        }
        for t in byView[nv] { paint(Int(t), (one, one, one), nil) }
        var donePhotos = 0
        let usedPhotos = max(1, (0..<nv).filter { !byView[$0].isEmpty }.count)
        for k in 0..<nv where !byView[k].isEmpty {
            donePhotos += 1
            progress("Texture: painting from photo \(donePhotos) / \(usedPhotos)", 0.86 + 0.14 * Double(donePhotos) / Double(usedPhotos))
            let v = views[k]
            guard let src = CGImageSourceCreateWithURL(v.file as CFURL, nil),
                  let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
                for t in byView[k] { paint(Int(t), (one, one, one), nil) }
                continue
            }
            let full = rasterRGB(cg, w: v.fullW, h: v.fullH)
            let gk = gain[k]
            // correction of this photo at a vertex: robust colour / this photo's colour there (both at the same
            // small resolution), limited, and only the exposure gain where the photo is too dark to tell
            func corrAt(_ vi: Int) -> SIMD3<Float> {
                guard let pr = project(v, pos[vi]) else { return gk }
                let s = sampleSmall(v, pr.x * v.rs, pr.y * v.rs)
                let r = simd_clamp(colors[vi] / simd_max(s, SIMD3<Float>(repeating: 0.02)),
                                   SIMD3<Float>(repeating: 0.7), SIMD3<Float>(repeating: 1.45))
                let w = min(1, max(0, (max(s.x, max(s.y, s.z)) - 0.04) / 0.12))
                return gk + (r - gk) * w
            }
            for t in byView[k] {
                let ti = Int(t)
                let corr = (corrAt(Int(idx[3 * ti])), corrAt(Int(idx[3 * ti + 1])), corrAt(Int(idx[3 * ti + 2])))
                paint(ti, corr) { p3 in
                    guard let pr = project(v, p3) else { return nil }
                    return bilinear(full, v.fullW, v.fullH, pr.x - 0.5, pr.y - 0.5)
                }
            }
        }
        return TextureMap(size: A, rgba: tex, uvs: uvs)
    }

    // MARK: helpers

    /// Full-resolution pixel position and depth of a world point in a photo, nil when behind the camera.
    @inline(__always)
    static func project(_ v: CamView, _ p: SIMD3<Float>) -> SIMD3<Float>? {
        let q = v.P * SIMD4<Float>(p, 1)
        if q.z > -0.03 { return nil }
        let z = -q.z
        return SIMD3<Float>(v.fx * q.x / z + v.cx, v.cy - v.fy * q.y / z, z)
    }

    /// The nearest depth of the given points in a photo (each point covers a small disc).
    static func depthMap(_ pts: [SIMD3<Float>], _ v: CamView, scale s: Float, radius: Float) -> DepthMap {
        let w = max(1, Int(Float(v.fullW) * s)), h = max(1, Int(Float(v.fullH) * s))
        var d = [Float](repeating: Float.greatestFiniteMagnitude, count: w * h)
        let fx = v.fx * s
        for p in pts {
            guard let pr = project(v, p) else { continue }
            let rad = max(0, min(4, Int((fx * radius / pr.z).rounded(.up))))
            let ui = Int(pr.x * s), ri = Int(pr.y * s)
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

    /// Colour (0…1) from the small colour image at a small-image pixel position.
    @inline(__always)
    static func sampleSmall(_ v: CamView, _ x: Float, _ y: Float) -> SIMD3<Float> {
        bilinear(v.rgb, v.rw, v.rh, x - 0.5, y - 0.5)
    }

    /// Bilinear colour (0…1) from an RGBX buffer; x, y in pixel-centre coordinates.
    @inline(__always)
    static func bilinear(_ buf: [UInt8], _ w: Int, _ h: Int, _ x: Float, _ y: Float) -> SIMD3<Float> {
        let xc = min(max(x, 0), Float(w - 1)), yc = min(max(y, 0), Float(h - 1))
        let x0 = Int(xc), y0 = Int(yc)
        let x1 = min(x0 + 1, w - 1), y1 = min(y0 + 1, h - 1)
        let ax = xc - Float(x0), ay = yc - Float(y0)
        let o00 = (y0 * w + x0) * 4, o10 = (y0 * w + x1) * 4, o01 = (y1 * w + x0) * 4, o11 = (y1 * w + x1) * 4
        let c00 = SIMD3<Float>(Float(buf[o00]), Float(buf[o00 + 1]), Float(buf[o00 + 2]))
        let c10 = SIMD3<Float>(Float(buf[o10]), Float(buf[o10 + 1]), Float(buf[o10 + 2]))
        let c01 = SIMD3<Float>(Float(buf[o01]), Float(buf[o01 + 1]), Float(buf[o01 + 2]))
        let c11 = SIMD3<Float>(Float(buf[o11]), Float(buf[o11 + 1]), Float(buf[o11 + 2]))
        let top = c00 * (1 - ax) + c10 * ax
        let bot = c01 * (1 - ax) + c11 * ax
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

    /// Light 1-2-1 blur on each axis: smooths the voxel steps but keeps narrow gaps open.
    static func smooth(_ occ: [UInt8], _ g: Grid) -> [Float] {
        var src = occ.map { Float($0) }
        var dst = src
        let strides = [1, g.nx, g.nx * g.ny]
        let dims = [g.nx, g.ny, g.nz]
        for axis in 0..<3 {
            let st = strides[axis], dim = dims[axis]
            for id in 0..<src.count {
                let c = axis == 0 ? id % g.nx : axis == 1 ? (id / g.nx) % g.ny : id / (g.nx * g.ny)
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
    static func surfaceNets(_ f: [Float], _ g: Grid) -> ([SIMD3<Float>], [UInt32]) {
        let nx = g.nx, ny = g.ny, nz = g.nz
        @inline(__always) func at(_ i: Int, _ j: Int, _ k: Int) -> Float { f[(k * ny + j) * nx + i] }
        let CX = nx - 1, CY = ny - 1, CZ = nz - 1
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
        if CZ > 1 && CY > 1 {
            for k in 1..<CZ { for j in 1..<CY { for i in 0..<CX {        // x edges
                let a = at(i, j, k) > 0.5, b = at(i + 1, j, k) > 0.5
                if a != b { quad(cid(i, j - 1, k - 1), cid(i, j, k - 1), cid(i, j, k), cid(i, j - 1, k), a) }
            } } }
        }
        if CZ > 1 && CX > 1 {
            for k in 1..<CZ { for j in 0..<CY { for i in 1..<CX {        // y edges
                let a = at(i, j, k) > 0.5, b = at(i, j + 1, k) > 0.5
                if a != b { quad(cid(i - 1, j, k - 1), cid(i - 1, j, k), cid(i, j, k), cid(i, j, k - 1), a) }
            } } }
        }
        if CY > 1 && CX > 1 {
            for k in 0..<CZ { for j in 1..<CY { for i in 1..<CX {        // z edges
                let a = at(i, j, k) > 0.5, b = at(i, j, k + 1) > 0.5
                if a != b { quad(cid(i - 1, j - 1, k), cid(i, j - 1, k), cid(i, j, k), cid(i - 1, j, k), a) }
            } } }
        }
        return (verts, tris)
    }


    // MARK: images

    nonisolated struct Cut {
        let mask: [UInt8]
        let labels: [UInt8]
        let lw: Int, lh: Int
    }

    /// The object cut-out (w x h, 1 = foreground) plus Vision's instance label of every pixel (its own resolution).
    static func foregroundMask(_ cg: CGImage, w: Int, h: Int) throws -> Cut {
        let req = VNGenerateForegroundInstanceMaskRequest()
        let handler = VNImageRequestHandler(cgImage: cg, orientation: .up, options: [:])
        try handler.perform([req])
        guard let obs = req.results?.first, !obs.allInstances.isEmpty else {
            return Cut(mask: [UInt8](repeating: 0, count: w * h), labels: [], lw: 0, lh: 0)
        }
        // instance labels
        let lb = obs.instanceMask
        CVPixelBufferLockBaseAddress(lb, .readOnly)
        let lw = CVPixelBufferGetWidth(lb), lh = CVPixelBufferGetHeight(lb), lbpr = CVPixelBufferGetBytesPerRow(lb)
        var labels = [UInt8](repeating: 0, count: lw * lh)
        if let la = CVPixelBufferGetBaseAddress(lb) {
            for y in 0..<lh {
                let row = la.advanced(by: y * lbpr).assumingMemoryBound(to: UInt8.self)
                for x in 0..<lw { labels[y * lw + x] = row[x] }
            }
        }
        CVPixelBufferUnlockBaseAddress(lb, .readOnly)
        var out = [UInt8](repeating: 0, count: w * h)
        let pb = try obs.generateScaledMaskForImage(forInstances: obs.allInstances, from: handler)
        CVPixelBufferLockBaseAddress(pb, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(pb, .readOnly) }
        guard let baseAddr = CVPixelBufferGetBaseAddress(pb) else { return Cut(mask: out, labels: labels, lw: lw, lh: lh) }
        let mw = CVPixelBufferGetWidth(pb), mh = CVPixelBufferGetHeight(pb), bpr = CVPixelBufferGetBytesPerRow(pb)
        for y in 0..<h {
            let my = min(mh - 1, y * mh / h)
            let row = baseAddr.advanced(by: my * bpr).assumingMemoryBound(to: Float32.self)
            for x in 0..<w {
                let mx = min(mw - 1, x * mw / w)
                out[y * w + x] = row[mx] > 0.5 ? 1 : 0
            }
        }
        return Cut(mask: out, labels: labels, lw: lw, lh: lh)
    }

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
}
