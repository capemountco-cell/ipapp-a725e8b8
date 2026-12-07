import Foundation

/// How a mark's text reads a searched term. A port of `matchTerm` in the web
/// app's `mark-landscape.ts`: a term is a PHRASE, and a mark counts when a run
/// of its whole words spells that phrase, punctuation and spacing ignored.
/// PIXATEL counts for "pixate"; PIRATE does not — confusability is a legal
/// judgement Bird does not hold, so it never becomes a number.
enum TermMatch: Int, Comparable {
    case exact = 0, contains = 1, prefix = 2

    static func < (a: TermMatch, b: TermMatch) -> Bool { a.rawValue < b.rawValue }
}

enum TermMatcher {
    static let minimum = 3

    static func fold(_ value: String) -> [String] {
        let lower = value.lowercased()
        var words: [String] = []
        var current = ""
        for scalar in lower.unicodeScalars {
            let c = Character(scalar)
            if ("a"..."z").contains(c) || ("0"..."9").contains(c) {
                current.append(c)
            } else if !current.isEmpty {
                words.append(current)
                current = ""
            }
        }
        if !current.isEmpty { words.append(current) }
        return words
    }

    static func match(_ text: String, term: String) -> TermMatch? {
        let termWords = fold(term)
        let words = fold(text)
        guard !termWords.isEmpty, !words.isEmpty else { return nil }

        // Compared without the spaces, so "BUC-EE'S" and `buc-ees.com` both
        // spell `bucees`; runs are still built out of whole words.
        let needle = termWords.joined()
        let lastWord = termWords.last ?? ""
        let shortest = max(minimum, needle.count - lastWord.count + minimum)

        var best: TermMatch?
        func keep(_ m: TermMatch) { if best == nil || m < best! { best = m } }

        for i in words.indices {
            var run = ""
            var end = i
            while end < words.count && run.count < needle.count {
                run += words[end]
                end += 1
            }
            if run == needle {
                keep(i == 0 && end == words.count ? .exact : .contains)
            } else if run.count > needle.count {
                if needle.count >= minimum && run.hasPrefix(needle) { keep(.prefix) }
            } else if run.count >= shortest && needle.hasPrefix(run) {
                // Ran out of words: the term's final word is cut short.
                keep(.prefix)
            }
            if best == .exact { break }
        }
        return best
    }
}
