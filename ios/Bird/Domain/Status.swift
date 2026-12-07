import Foundation

/// Normalized status of a right, as Bird's web app defines it (`normalize.ts`).
enum AssetStatus: String, Codable, CaseIterable {
    case registered, pending, allowed, abandoned, cancelled, expired, unknown

    /// The word a status pill prints.
    var word: String {
        switch self {
        case .unknown: return "Undetermined"
        default: return rawValue.prefix(1).uppercased() + rawValue.dropFirst()
        }
    }
}

/// The four buckets every count, bar and filter uses. `undetermined` is a real
/// bucket and never folded into `inactive`: a status Bird could not resolve
/// says nothing about whether the right is alive.
enum StatusBucket: String, Codable, CaseIterable {
    case active, pending, inactive, undetermined

    init(_ status: AssetStatus) {
        switch status {
        case .registered: self = .active
        case .pending, .allowed: self = .pending
        case .abandoned, .cancelled, .expired: self = .inactive
        case .unknown: self = .undetermined
        }
    }

    var isLive: Bool { self == .active || self == .pending }

    var label: String {
        switch self {
        case .active: return "Registered"
        case .pending: return "Pending"
        case .inactive: return "Dead"
        case .undetermined: return "Undetermined"
        }
    }
}

struct ResolvedStatus: Equatable {
    let label: String
    let status: AssetStatus
    /// True when the label came from the code's documented range rather than
    /// from an exact entry.
    let derived: Bool
}

/// USPTO's numeric trademark status codes. Status resolves from the CODE,
/// never from its wording: "Fourth Extension — Granted" is a pending
/// application whose label contains the word "granted". A port of
/// `tm-status-codes.ts`; the two must agree.
enum StatusCodes {
    static let exact: [String: (String, AssetStatus)] = [
        "601": ("Abandoned — Express", .abandoned),
        "602": ("Abandoned — Failure to Respond", .abandoned),
        "604": ("Abandoned — After inter partes decision", .abandoned),
        "606": ("Abandoned — No Statement of Use filed", .abandoned),
        "622": ("Misassigned Serial Number", .unknown),
        "630": ("New Application — Record initialized, not assigned to examiner", .pending),
        "640": ("Non-final action counted — Not mailed", .pending),
        "641": ("Non-final action — Mailed", .pending),
        "654": ("Report completed suspension check — Case still suspended", .pending),
        "661": ("Response after non-final action — Entered", .pending),
        "680": ("Approved for publication", .pending),
        "681": ("Publication/Registration review complete", .pending),
        "686": ("Published for Opposition", .pending),
        "688": ("Notice of Allowance — Issued", .allowed),
        "689": ("Notice of Allowance — Withdrawn", .pending),
        "690": ("Notice of Allowance — Cancelled", .pending),
        "692": ("Withdrawn from publication", .pending),
        "693": ("Withdrawn from registration — Jurisdiction restored", .pending),
        "694": ("Withdrawn from registration", .pending),
        "700": ("Registered", .registered),
        "701": ("Section 8 — Accepted", .registered),
        "702": ("Section 8 and 15 — Accepted and acknowledged", .registered),
        "710": ("Cancelled — Section 8", .cancelled),
        "711": ("Cancelled — Section 7(d)", .cancelled),
        "733": ("Fourth Extension — Granted", .pending),
        "783": ("Statement of Use — Cancellation decided, entry of judgement deferred", .pending),
        "800": ("Renewed Post Reg.", .registered),
        "900": ("Expired", .expired),
    ]

    static let ranges: [(ClosedRange<Int>, String, AssetStatus)] = [
        (600...609, "abandonment", .abandoned),
        (610...619, "abandonment", .abandoned),
        (630...639, "examination", .pending),
        (640...649, "office action", .pending),
        (650...659, "suspension", .pending),
        (660...669, "response to office action", .pending),
        (680...687, "publication", .pending),
        (688...699, "allowance and withdrawal", .pending),
        (700...709, "registration maintenance", .registered),
        (710...716, "cancellation", .cancelled),
        (718...743, "intent-to-use extension", .pending),
        (744...799, "statement of use", .pending),
    ]

    static func resolve(_ code: String?) -> ResolvedStatus {
        let key = (code ?? "").trimmingCharacters(in: .whitespaces)
        guard !key.isEmpty else {
            return ResolvedStatus(label: "No status reported", status: .unknown, derived: false)
        }
        if let (label, status) = exact[key] {
            return ResolvedStatus(label: label, status: status, derived: false)
        }
        if let n = Int(key), let r = ranges.first(where: { $0.0.contains(n) }) {
            return ResolvedStatus(label: "USPTO status \(key) — \(r.1)", status: r.2, derived: true)
        }
        return ResolvedStatus(label: "USPTO status \(key) — not mapped by Bird", status: .unknown, derived: false)
    }
}
