import Foundation

/// What a CHANGE to a watched record is — an explicit list of facts, never a
/// hash of the record, so a reformatted field or a retrieval timestamp cannot
/// fire a notification. A port of the web app's `fingerprint.ts` rule.
struct Fingerprint: Codable, Equatable {
    var statusCode: String
    var statusLabel: String
    var bucket: StatusBucket
    var owner: String
    var registration: String
    var statusDate: String

    init(_ r: MarkRecord) {
        let resolved = r.resolved
        statusCode = r.statusCode ?? ""
        statusLabel = resolved.label
        bucket = StatusBucket(resolved.status)
        owner = Fingerprint.ownerKey(r.ownerName)
        registration = r.registration ?? ""
        statusDate = r.statusDate ?? ""
    }

    /// Casing and punctuation are not a change of owner.
    static func ownerKey(_ name: String?) -> String {
        TermMatcher.fold(name ?? "").joined(separator: " ")
    }

    /// Sentences naming each fact that moved. They state what the register
    /// published and never interpret it ("your mark is protected" is a legal
    /// conclusion Bird does not hold).
    func changes(to next: Fingerprint) -> [String] {
        var out: [String] = []
        if statusCode != next.statusCode {
            out.append("Status moved from \(statusLabel) to \(next.statusLabel).")
        }
        if owner != next.owner {
            out.append("The recorded owner changed.")
        }
        if registration != next.registration, !next.registration.isEmpty {
            out.append("Registration \(next.registration) was recorded.")
        }
        if out.isEmpty, statusDate != next.statusDate, !next.statusDate.isEmpty {
            out.append("The register recorded a new status date.")
        }
        return out
    }
}
