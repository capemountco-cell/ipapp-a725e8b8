import Foundation

/// One row from the trademark index, as it arrives on the wire. Every field is
/// optional because the register publishes records missing any of them.
struct MarkRecord: Codable, Hashable, Identifiable {
    var serialNumber: String?
    var wordMark: String?
    var goodsServices: String?
    var ownerName: String?
    var registrationNumber: String?
    var filingDate: String?
    var registrationDate: String?
    var statusCode: String?
    var statusDate: String?
    var markDrawingCode: String?
    var internationalCodes: [String]?
    var ownerCity: String?
    var ownerState: String?
    var ownerCountry: String?

    var id: String { serialNumber ?? "\(wordMark ?? "")|\(filingDate ?? "")|\(ownerName ?? "")" }

    var resolved: ResolvedStatus { StatusCodes.resolve(statusCode) }
    var bucket: StatusBucket { StatusBucket(resolved.status) }

    /// The mark's words, or nil for a design-only mark (registered as a picture).
    var text: String? {
        guard let w = wordMark?.trimmingCharacters(in: .whitespacesAndNewlines), !w.isEmpty else { return nil }
        return w
    }

    /// The register writes "0000000" where no registration number exists yet.
    var registration: String? {
        guard let r = registrationNumber, !r.isEmpty, r.contains(where: { $0 != "0" }) else { return nil }
        return r
    }

    var classes: [String] { internationalCodes ?? [] }

    var drawingURL: URL? {
        guard let s = serialNumber else { return nil }
        return URL(string: "https://tsdr.uspto.gov/img/\(s)/large")
    }
}

struct MarkSearchResponse: Codable {
    var query: String?
    var hits: [MarkRecord]?
    var totalHits: Int?
}

/// `20200410` → a readable date. Display only; the raw value stays on the record.
enum RegisterDate {
    static func parse(_ raw: String?) -> Date? {
        guard let raw, raw.count >= 8, raw != "00000000" else { return nil }
        let digits = raw.filter(\.isNumber)
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone(identifier: "UTC")
        if digits.count >= 8 {
            f.dateFormat = "yyyyMMdd"
            return f.date(from: String(digits.prefix(8)))
        }
        return nil
    }

    static func display(_ raw: String?) -> String? {
        guard let d = parse(raw) else { return nil }
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_GB")
        f.timeZone = TimeZone(identifier: "UTC")
        f.dateFormat = "d MMMM yyyy"
        return f.string(from: d)
    }
}
