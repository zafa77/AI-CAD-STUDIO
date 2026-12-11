// Scans are saved in the app's Documents/Scans folder (visible in the Files app):
//   <date>/images/img_0000.jpg …   full-resolution camera frames
//   <date>/scan.json               ARKit camera pose + intrinsics of every frame, object base point
import Foundation
import simd

nonisolated struct FrameRecord: Codable, Sendable {
    var file: String
    var transform: [Float]   // camera-to-world, 16 values, column-major (ARKit)
    var intrinsics: [Float]  // 3x3, 9 values, column-major (ARKit)
    var width: Int
    var height: Int
}

nonisolated struct ScanRecord: Codable, Sendable {
    var created: Date
    var center: [Float]      // point tapped at the base of the object, world metres
    var planeY: Float        // height of the supporting surface (world y is up)
    var frames: [FrameRecord]
}

nonisolated enum ScanStore {
    static var root: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Scans", isDirectory: true)
    }

    static func newScanFolder() throws -> URL {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd_HH-mm-ss"
        let url = root.appendingPathComponent(f.string(from: Date()), isDirectory: true)
        try FileManager.default.createDirectory(at: url.appendingPathComponent("images", isDirectory: true),
                                                withIntermediateDirectories: true)
        return url
    }

    static func list() -> [URL] {
        let urls = (try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
        return urls
            .filter { FileManager.default.fileExists(atPath: $0.appendingPathComponent("scan.json").path) }
            .sorted { $0.lastPathComponent > $1.lastPathComponent }
    }

    static func load(_ folder: URL) throws -> ScanRecord {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return try d.decode(ScanRecord.self, from: Data(contentsOf: folder.appendingPathComponent("scan.json")))
    }

    static func save(_ rec: ScanRecord, to folder: URL) throws {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        try e.encode(rec).write(to: folder.appendingPathComponent("scan.json"))
    }

    static func delete(_ folder: URL) {
        try? FileManager.default.removeItem(at: folder)
    }
}

nonisolated extension simd_float4x4 {
    var array: [Float] {
        [columns.0.x, columns.0.y, columns.0.z, columns.0.w,
         columns.1.x, columns.1.y, columns.1.z, columns.1.w,
         columns.2.x, columns.2.y, columns.2.z, columns.2.w,
         columns.3.x, columns.3.y, columns.3.z, columns.3.w]
    }
    init(array a: [Float]) {
        self.init(SIMD4<Float>(a[0], a[1], a[2], a[3]),
                  SIMD4<Float>(a[4], a[5], a[6], a[7]),
                  SIMD4<Float>(a[8], a[9], a[10], a[11]),
                  SIMD4<Float>(a[12], a[13], a[14], a[15]))
    }
    var position: SIMD3<Float> { SIMD3<Float>(columns.3.x, columns.3.y, columns.3.z) }
}

nonisolated extension simd_float3x3 {
    var array: [Float] {
        [columns.0.x, columns.0.y, columns.0.z,
         columns.1.x, columns.1.y, columns.1.z,
         columns.2.x, columns.2.y, columns.2.z]
    }
    init(array a: [Float]) {
        self.init(SIMD3<Float>(a[0], a[1], a[2]),
                  SIMD3<Float>(a[3], a[4], a[5]),
                  SIMD3<Float>(a[6], a[7], a[8]))
    }
}
