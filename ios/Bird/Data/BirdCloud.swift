import Foundation

/// Bird's own Supabase project (`fillsign`), reached with its PUBLISHABLE key —
/// public by design, the same pair the web app pins in source. Everything this
/// key can do is what any visitor's browser can do: read Bird's stored copy of
/// a record, and record that a search happened (kind and term, no identifier).
/// The service-role key never reaches the phone.
struct BirdCloud: Sendable {
    var http: HTTPClient
    var url = URL(string: "https://qxicmbqqyedtggaowvrr.supabase.co")!
    var publishableKey = "sb_publishable_2DraoIRP7pOVEWa6syJeFQ_iA6qyw5M"

    struct StoredCopy: Equatable {
        let record: MarkRecord
        let retrievedAt: Date
    }

    private func request(_ path: String, query: [URLQueryItem] = []) -> URLRequest {
        var c = URLComponents(url: url.appendingPathComponent(path), resolvingAgainstBaseURL: false)!
        if !query.isEmpty { c.queryItems = query }
        var r = URLRequest(url: c.url!)
        r.setValue(publishableKey, forHTTPHeaderField: "apikey")
        r.setValue("Bearer \(publishableKey)", forHTTPHeaderField: "Authorization")
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        return r
    }

    /// The web app's stored copy of a found record (`prop_mark_records`), used
    /// only when the index cannot be reached — and always shown with its date.
    func storedCopy(serial: String) async -> StoredCopy? {
        guard serial.allSatisfy(\.isNumber), (7...8).contains(serial.count) else { return nil }
        let req = request("rest/v1/prop_mark_records", query: [
            .init(name: "select", value: "record,retrieved_at"),
            .init(name: "serial", value: "eq.\(serial)"),
        ])
        guard case let (data, status)? = try? await http.send(req), (200..<300).contains(status),
              let rows = try? JSONDecoder().decode([Row].self, from: data), let row = rows.first
        else { return nil }
        return StoredCopy(record: row.record.markRecord(serial: serial), retrievedAt: Self.iso(row.retrievedAt) ?? Date())
    }

    /// One row per search, no identifier — the same anonymous count the web
    /// app keeps. Never fails a search: errors are swallowed.
    func recordSearch(kind: String, term: String?) async {
        var req = request("rest/v1/rpc/prop_record_event")
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let body: [String: Any] = ["p_kind": kind, "p_term": term.map { $0 as Any } ?? NSNull()]
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        _ = try? await http.send(req)
    }

    static func iso(_ s: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: s) { return d }
        f.formatOptions = [.withInternetDateTime]
        if let d = f.date(from: s) { return d }
        // Postgres's own "2026-12-03 02:25:34.705+00"
        let p = DateFormatter()
        p.locale = Locale(identifier: "en_US_POSIX")
        for fmt in ["yyyy-MM-dd HH:mm:ss.SSSXXXXX", "yyyy-MM-dd HH:mm:ssXXXXX", "yyyy-MM-dd'T'HH:mm:ss.SSSXXXXX"] {
            p.dateFormat = fmt
            if let d = p.date(from: s) { return d }
        }
        return nil
    }

    private struct Row: Decodable {
        let record: SourceRecord
        let retrievedAt: String
        enum CodingKeys: String, CodingKey { case record, retrievedAt = "retrieved_at" }
    }

    /// The subset of the web app's `SourceRecord` a stored copy carries.
    struct SourceRecord: Decodable {
        var title: String?
        var nativeOwnerName: String?
        var nativeStatusCode: String?
        var registrationNumber: String?
        var filingDate: String?
        var registrationDate: String?
        var statusChangedOn: String?
        var niceClasses: [String]?
        var goodsAndServices: String?

        func markRecord(serial: String) -> MarkRecord {
            func compact(_ s: String?) -> String? { s.map { $0.replacingOccurrences(of: "-", with: "") } }
            return MarkRecord(
                serialNumber: serial, wordMark: title, goodsServices: goodsAndServices,
                ownerName: nativeOwnerName, registrationNumber: registrationNumber,
                filingDate: compact(filingDate), registrationDate: compact(registrationDate),
                statusCode: nativeStatusCode, statusDate: compact(statusChangedOn),
                markDrawingCode: nil, internationalCodes: niceClasses)
        }
    }
}
