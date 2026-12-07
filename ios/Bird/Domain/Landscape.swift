import Foundation

/// Every US mark reading a term, with its status — a port of the web app's
/// `buildLandscape` and `verdictLines`. Status buckets sum to the mark count
/// exactly; what the index returned that does not read the term is counted as
/// excluded and kept as near-misses, never folded into the count.
struct Landscape: Equatable {
    let term: String
    let marks: [MarkRecord]
    let nearMisses: [MarkRecord]
    let excluded: Int
    let truncated: Bool

    static let nearMissLimit = 12

    init(term: String, records: [MarkRecord], truncated: Bool = false) {
        self.term = term
        var seen = Set<String>()
        var matched: [(MarkRecord, TermMatch)] = []
        var misses: [MarkRecord] = []
        for r in records {
            // One right per serial: the index can repeat a row across pages.
            if let s = r.serialNumber {
                if seen.contains(s) { continue }
                seen.insert(s)
            }
            if let t = r.text, let m = TermMatcher.match(t, term: term) {
                matched.append((r, m))
            } else {
                misses.append(r)
            }
        }
        // Live first, then by how closely the mark answers; retrieved order otherwise.
        self.marks = matched.enumerated().sorted { a, b in
            let la = a.element.0.bucket.isLive, lb = b.element.0.bucket.isLive
            if la != lb { return la }
            if a.element.1 != b.element.1 { return a.element.1 < b.element.1 }
            return a.offset < b.offset
        }.map(\.element.0)
        self.excluded = misses.count
        self.nearMisses = Array(misses.sorted { $0.bucket.isLive && !$1.bucket.isLive }.prefix(Self.nearMissLimit))
        self.truncated = truncated
    }

    func count(_ bucket: StatusBucket) -> Int { marks.filter { $0.bucket == bucket }.count }
    var live: Int { marks.filter { $0.bucket.isLive }.count }
    var liveMarks: [MarkRecord] { marks.filter { $0.bucket.isLive } }
    var notLiveMarks: [MarkRecord] { marks.filter { !$0.bucket.isLive } }

    /// The headline, in two sentences that read as one. It never says
    /// available, free, safe, clear or taken.
    var verdict: (count: String, live: String) {
        if marks.isEmpty {
            return ("No US mark has this name.",
                    excluded > 0
                        ? "The index returned \(excluded) near-\(excluded == 1 ? "miss" : "misses"), uncounted."
                        : "Nothing was returned for it.")
        }
        let n = marks.count
        let count = "\(n) US \(n == 1 ? "mark has" : "marks have") this name."
        let liveLine: String
        if live == 0 { liveLine = "None of them are live." }
        else if live == n { liveLine = n == 1 ? "It is live." : "All of them are live." }
        else { liveLine = "\(live) \(live == 1 ? "is" : "are") live." }
        return (count, liveLine)
    }

    /// The caveat that keeps "no live mark" distinct from "the name is free".
    var caveat: String {
        var s = "\(marks.count) US \(marks.count == 1 ? "mark reads" : "marks read") “\(term)”, \(live) of them live (registered or still in prosecution)."
        if excluded > 0 {
            s += " The index also returned \(excluded) \(excluded == 1 ? "mark" : "marks") whose text does not contain “\(term)” — its search is fuzzy — and Bird does not count them."
        }
        if truncated { s += " The walk stopped at its page limit, so the count may be incomplete." }
        s += " No live mark is not the same as a free name: unregistered and common-law rights do not appear here."
        return s
    }
}
