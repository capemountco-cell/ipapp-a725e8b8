import SwiftUI

/// The canvas tokens ("Bird — Oura-style redesign"), resolved to sRGB.
enum Theme {
    static let ground = Color(red: 0.059, green: 0.075, blue: 0.094)      // #0f1318
    static let ink = Color(red: 0.925, green: 0.922, blue: 0.902)         // #ecebe6
    static let muted = ink.opacity(0.66)
    static let faint = ink.opacity(0.5)
    static let card = Color.white.opacity(0.055)
    static let cardBorder = Color.white.opacity(0.09)
    static let hairline = Color.white.opacity(0.09)

    // Status hues are the only colour, and each carries a register fact.
    static let registered = Color(red: 0.388, green: 0.824, blue: 0.592)  // #63d297
    static let registeredInk = Color(red: 0.498, green: 0.863, blue: 0.667)
    static let pending = Color(red: 0.953, green: 0.769, blue: 0.353)     // #f3c45a
    static let pendingInk = Color(red: 0.961, green: 0.812, blue: 0.459)
    static let dead = ink.opacity(0.85)
    static let undetermined = Color(red: 0.549, green: 0.549, blue: 0.529) // #8c8c87

    static func swatch(_ b: StatusBucket) -> Color {
        switch b {
        case .active: return registered
        case .pending: return pending
        case .inactive: return dead
        case .undetermined: return undetermined
        }
    }

    static func label(_ b: StatusBucket) -> Color {
        switch b {
        case .active: return registeredInk
        case .pending: return pendingInk
        case .inactive: return ink.opacity(0.8)
        case .undetermined: return ink.opacity(0.7)
        }
    }

    static let radius: CGFloat = 24
}

extension Font {
    /// Instrument Serif for marks and titles only.
    static func display(_ size: CGFloat) -> Font { .custom("InstrumentSerif-Regular", size: size, relativeTo: .largeTitle) }
    /// Hanken Grotesk for everything else (a variable font; weight applies).
    static func body(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .custom("Hanken Grotesk", size: size, relativeTo: .body).weight(weight)
    }
}

/// The mist: two radial glows over the slate, never a photograph.
struct MistBackground: View {
    var tint: Color = Color(red: 0.23, green: 0.29, blue: 0.37)
    var body: some View {
        ZStack {
            Theme.ground
            RadialGradient(colors: [tint.opacity(0.85), .clear], center: UnitPoint(x: 0.2, y: 0.0), startRadius: 0, endRadius: 520)
            RadialGradient(colors: [Color(red: 0.16, green: 0.2, blue: 0.25).opacity(0.7), .clear], center: UnitPoint(x: 1.0, y: 0.4), startRadius: 0, endRadius: 420)
        }
        .ignoresSafeArea()
    }
}

struct GlassCard<Content: View>: View {
    var tint: Color? = nil
    var padding: CGFloat = 20
    @ViewBuilder var content: Content

    var body: some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                ZStack {
                    RoundedRectangle(cornerRadius: Theme.radius, style: .continuous).fill(Theme.card)
                    if let tint {
                        RoundedRectangle(cornerRadius: Theme.radius, style: .continuous)
                            .fill(RadialGradient(colors: [tint.opacity(0.18), .clear], center: .topTrailing, startRadius: 0, endRadius: 260))
                    }
                }
            }
            .overlay(RoundedRectangle(cornerRadius: Theme.radius, style: .continuous).stroke(Theme.cardBorder, lineWidth: 1))
    }
}

/// Small letter-spaced capitals: an eyebrow, or a status word in its hue.
struct Caps: View {
    let text: String
    var color: Color = Theme.muted
    var size: CGFloat = 11
    var body: some View {
        Text(text.uppercased())
            .font(.body(size, .semibold))
            .tracking(size * 0.14)
            .foregroundStyle(color)
    }
}

struct IconCircle: View {
    let systemName: String
    var size: CGFloat = 36
    var body: some View {
        Image(systemName: systemName)
            .font(.system(size: size * 0.42, weight: .regular))
            .foregroundStyle(Theme.ink)
            .frame(width: size, height: size)
            .background(Circle().fill(Color.white.opacity(0.1)))
            .accessibilityHidden(true)
    }
}

struct StatusPill: View {
    let record: MarkRecord
    var body: some View {
        let b = record.bucket
        let label = record.resolved.label
        let word = record.resolved.status.word
        let adds = Self.statusAdds(label, pill: word)
        HStack(spacing: 8) {
            Circle().fill(Theme.swatch(b)).frame(width: 8, height: 8)
            Text(word).font(.body(13, .semibold))
            if let adds { Text(adds).font(.body(13)).foregroundStyle(Theme.muted).lineLimit(1) }
        }
        .padding(.horizontal, 14)
        .frame(minHeight: 32)
        .background(Capsule().fill(Theme.card))
        .overlay(Capsule().stroke(Theme.cardBorder))
        .accessibilityElement(children: .combine)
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

/// The share of the count that is live, drawn as an arc. A proportion of the
/// marks counted, never a score.
struct ArcGauge: View {
    let value: Int
    let total: Int
    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let fraction = total > 0 ? Double(value) / Double(total) : 0
            ZStack {
                ArcShape(fraction: 1).stroke(Theme.ink.opacity(0.18), style: StrokeStyle(lineWidth: 3, lineCap: .round))
                ArcShape(fraction: fraction).stroke(Theme.ink, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                Text("0").font(.body(11)).foregroundStyle(Theme.faint).position(x: 8, y: geo.size.height + 6)
                Text("\(total)").font(.body(11)).foregroundStyle(Theme.faint).position(x: w - 8, y: geo.size.height + 6)
            }
        }
        .accessibilityElement()
        .accessibilityLabel("\(value) of \(total) live")
    }
}

struct ArcShape: Shape {
    var fraction: Double
    func path(in rect: CGRect) -> Path {
        var p = Path()
        let r = min(rect.width / 2, rect.height) - 4
        let c = CGPoint(x: rect.midX, y: rect.maxY)
        p.addArc(center: c, radius: r, startAngle: .degrees(180), endAngle: .degrees(180 + 180 * max(0, min(1, fraction))), clockwise: false)
        return p
    }
}

/// The status split: a proportion bar plus a legend carrying the numbers. The
/// buckets sum to the count exactly.
struct StatusSplit: View {
    let landscape: Landscape
    var body: some View {
        let buckets = StatusBucket.allCases
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text("Status").font(.body(16, .medium))
                Spacer()
                Text("\(landscape.marks.count) marks").font(.body(13)).foregroundStyle(Theme.muted)
            }
            GeometryReader { geo in
                HStack(spacing: 3) {
                    ForEach(buckets, id: \.self) { b in
                        let n = landscape.count(b)
                        if n > 0 {
                            Capsule().fill(Theme.swatch(b))
                                .frame(width: max(6, (geo.size.width - 9) * CGFloat(n) / CGFloat(max(1, landscape.marks.count))))
                        }
                    }
                }
            }
            .frame(height: 6)
            .accessibilityHidden(true)
            HStack(alignment: .top) {
                ForEach(buckets, id: \.self) { b in
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(landscape.count(b))").font(.body(22, .light)).foregroundStyle(Theme.ink).monospacedDigit()
                        Text(b.label).font(.body(12)).foregroundStyle(Theme.muted).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}
