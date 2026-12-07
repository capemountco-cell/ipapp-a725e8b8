import Foundation

/// What a typed input IS, decided by rules rather than a model — the subset of
/// the web app's `search-intent.ts` the phone needs. The reading is shown under
/// the box before anything runs.
enum SearchInput: Equatable {
    case empty
    case serial(String)
    case term(String, reading: String?)

    static func read(_ raw: String) -> SearchInput {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return .empty }

        let digits = text.filter { !$0.isWhitespace && $0 != "," }
        if digits.allSatisfy(\.isNumber), (7...8).contains(digits.count) {
            return .serial(digits)
        }

        if let domain = registrableName(text) {
            return .term(domain, reading: "Searching marks for “\(domain)”, the name the address carries.")
        }
        return .term(text, reading: nil)
    }

    /// `buc-ees.com` → `buc ees`. A domain cannot hold a space and a company
    /// name usually does, so hyphens become spaces.
    static func registrableName(_ text: String) -> String? {
        let lower = text.lowercased()
        let looksLikeURL = lower.hasPrefix("http://") || lower.hasPrefix("https://") || lower.hasPrefix("www.")
            || (!lower.contains(" ") && lower.range(of: #"^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(/.*)?$"#, options: .regularExpression) != nil)
        guard looksLikeURL else { return nil }
        let withScheme = lower.contains("://") ? lower : "https://\(lower)"
        guard let host = URL(string: withScheme)?.host else { return nil }
        var parts = host.split(separator: ".").map(String.init)
        if parts.first == "www" { parts.removeFirst() }
        guard parts.count >= 2 else { return nil }
        let twoLevel: Set<String> = ["co", "com", "org", "net", "ac", "gov"]
        let label = parts.count >= 3 && twoLevel.contains(parts[parts.count - 2])
            ? parts[parts.count - 3] : parts[parts.count - 2]
        let name = label.replacingOccurrences(of: "-", with: " ")
        return name.isEmpty ? nil : name
    }
}
