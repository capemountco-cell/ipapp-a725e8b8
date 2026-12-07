import Foundation

/// The trademark index Bird reads (14M USPTO records, refreshed daily) on its
/// keyless open tier — so no credential ever sits on the device.
///
/// Three behaviours of the index are absorbed here, each measured by the web
/// app: the tier clamps the page size (learned from page 1, never assumed), an
/// empty `200` under load is indistinguishable from the end of a result set
/// (so an empty page is asked for twice), and the fuzzy tail runs on for ever
/// (so the walk stops at the first page that reads the term nowhere).
struct MarkIndex: Sendable {
    var http: HTTPClient
    var base = URL(string: "https://api.markbase.co")!
    static let maxPages = 12

    enum IndexError: Error { case unreachable }

    func searchPage(_ term: String, page: Int) async throws -> [MarkRecord] {
        var c = URLComponents(url: base.appendingPathComponent("search"), resolvingAgainstBaseURL: false)!
        c.queryItems = [.init(name: "q", value: term), .init(name: "limit", value: "100"), .init(name: "page", value: String(page))]
        for attempt in 0..<2 {
            let (data, status) = try await http.send(URLRequest(url: c.url!))
            if status == 404 { return [] } // "No matching records found" is an answer, not an error.
            guard (200..<300).contains(status) else { throw IndexError.unreachable }
            let hits = try JSONDecoder.snake.decode(MarkSearchResponse.self, from: data).hits ?? []
            if !hits.isEmpty || attempt == 1 { return hits }
        }
        return []
    }

    /// Walks the index for `term`, page by page, until a page reads the term
    /// nowhere, a short page ends the set, or the page budget is spent.
    func landscape(for term: String) async throws -> Landscape {
        var all: [MarkRecord] = []
        var pageSize = 0
        var truncated = false
        for page in 1...Self.maxPages {
            let hits = try await searchPage(term, page: page)
            if page == 1 { pageSize = hits.count }
            all.append(contentsOf: hits)
            let matchedHere = hits.contains { r in r.text.flatMap { TermMatcher.match($0, term: term) } != nil }
            if hits.isEmpty || hits.count < pageSize || !matchedHere { break }
            if page == Self.maxPages { truncated = true }
        }
        return Landscape(term: term, records: all, truncated: truncated)
    }

    enum Lookup: Equatable {
        case found(MarkRecord)
        case absent
        case unavailable
    }

    /// One record by serial. A 404 is the index ANSWERING; anything else is the
    /// request not completing, and the two are never printed as one.
    func lookup(_ serial: String) async -> Lookup {
        let url = base.appendingPathComponent("trademark").appendingPathComponent(serial)
        do {
            let (data, status) = try await http.send(URLRequest(url: url))
            if status == 404 { return .absent }
            guard (200..<300).contains(status) else { return .unavailable }
            return .found(try JSONDecoder.snake.decode(MarkRecord.self, from: data))
        } catch {
            return .unavailable
        }
    }
}
