import SwiftUI

/// Plain, readable tokens. Neutral greys for the chrome; the four status hues
/// are the only colour, and each one carries a register fact.
enum Theme {
    static let ground = Color(red: 0.067, green: 0.078, blue: 0.094)      // #111418
    static let cell = Color(red: 0.110, green: 0.125, blue: 0.149)        // #1c2026
    static let field = Color(red: 0.137, green: 0.153, blue: 0.180)       // #23272e
    static let ink = Color(red: 0.949, green: 0.953, blue: 0.961)         // #f2f3f5
    static let secondary = Color(red: 0.639, green: 0.663, blue: 0.698)   // #a3a9b2
    static let accent = Color(red: 0.561, green: 0.722, blue: 1.0)        // #8fb8ff

    static let registered = Color(red: 0.435, green: 0.831, blue: 0.612)  // #6fd49c
    static let pending = Color(red: 0.953, green: 0.769, blue: 0.353)     // #f3c45a
    static let dead = Color(red: 0.788, green: 0.800, blue: 0.820)        // #c9ccd1
    static let undetermined = Color(red: 0.490, green: 0.510, blue: 0.541) // #7d828a

    static func swatch(_ b: StatusBucket) -> Color {
        switch b {
        case .active: return registered
        case .pending: return pending
        case .inactive: return dead
        case .undetermined: return undetermined
        }
    }
}

/// A status as a coloured dot and the register's words. The words carry the
/// meaning; the dot is a second channel, never the only one.
struct StatusPill: View {
    let record: MarkRecord
    var font: Font = .subheadline

    var body: some View {
        HStack(spacing: 6) {
            Circle().fill(Theme.swatch(record.bucket)).frame(width: 8, height: 8)
            Text(Self.readable(record.resolved.label))
                .font(font)
                .foregroundStyle(Theme.secondary)
        }
        .accessibilityElement(children: .combine)
    }

    /// "Abandoned — Failure to Respond" reads better as "Abandoned · Failure to Respond".
    static func readable(_ label: String) -> String {
        label.replacingOccurrences(of: " — ", with: " · ")
    }

    /// What the register's own wording ADDS to the pill: nothing when it is the
    /// same word, the remainder after a leading repeat, else the whole string.
    static func statusAdds(_ native: String, pill: String) -> String? {
        let n = native.trimmingCharacters(in: .whitespaces)
        if n.caseInsensitiveCompare(pill) == .orderedSame { return nil }
        for sep in [" — ", " - ", ": "] {
            let parts = n.components(separatedBy: sep)
            if parts.count > 1, let lead = parts.first, lead.caseInsensitiveCompare(pill) == .orderedSame {
                return parts.dropFirst().joined(separator: sep)
            }
        }
        return n
    }
}

/// The status split as one bar with a legend of counts beneath it.
struct StatusSplit: View {
    let landscape: Landscape

    var body: some View {
        let total = max(landscape.marks.count, 1)
        VStack(alignment: .leading, spacing: 14) {
            GeometryReader { geo in
                HStack(spacing: 2) {
                    ForEach(StatusBucket.allCases, id: \.self) { b in
                        let n = landscape.count(b)
                        if n > 0 {
                            Rectangle().fill(Theme.swatch(b))
                                .frame(width: max(4, (geo.size.width - 6) * CGFloat(n) / CGFloat(total)))
                        }
                    }
                    Spacer(minLength: 0)
                }
            }
            .frame(height: 10)
            .background(Color.white.opacity(0.08))
            .clipShape(Capsule())
            .accessibilityHidden(true)

            LazyVGrid(columns: [GridItem(.flexible(), spacing: 16), GridItem(.flexible())], alignment: .leading, spacing: 10) {
                ForEach(StatusBucket.allCases, id: \.self) { b in
                    HStack(spacing: 8) {
                        Circle().fill(Theme.swatch(b)).frame(width: 10, height: 10)
                        Text(b.label).foregroundStyle(Theme.ink)
                        Spacer(minLength: 4)
                        Text("\(landscape.count(b))").fontWeight(.semibold).monospacedDigit()
                    }
                    .font(.subheadline)
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}

extension View {
    /// The grouped list look used on every screen.
    func birdList() -> some View {
        self.listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(Theme.ground)
    }
}

extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
}
