import Foundation
import Observation

/// A search the reader ran, labelled with what was typed. The count is a
/// snapshot of what the register held when it was searched and is shown with
/// its date — re-opening the row re-runs the search.
struct RecentSearch: Codable, Identifiable, Equatable {
    var query: String
    var marks: Int?
    var live: Int?
    var at: Date
    var id: String { query.lowercased() }
}

/// A kept record: a kind and a number. It stores NO status — a status is the
/// fact that moves, and a cached "Registered" beside a mark cancelled since is
/// a confident wrong answer. The status is on the record, retrieved.
struct SavedRecord: Codable, Identifiable, Equatable {
    var serial: String
    var mark: String
    var owner: String?
    var savedAt: Date
    var id: String { serial }
}

/// A watched record and the baseline it is compared against.
struct Watch: Codable, Identifiable, Equatable {
    var serial: String
    var mark: String
    var baseline: Fingerprint?
    var lastChecked: Date?
    var lastChange: String?
    var lastChangeAt: Date?
    var id: String { serial }
}

/// Everything Bird keeps on the device, as one JSON file in Application
/// Support. Nothing here is account data and nothing leaves the phone.
@MainActor
@Observable
final class Store {
    private(set) var recents: [RecentSearch] = []
    private(set) var saved: [SavedRecord] = []
    private(set) var watches: [Watch] = []

    static let recentLimit = 12
    private let fileURL: URL

    private struct Snapshot: Codable {
        var recents: [RecentSearch] = []
        var saved: [SavedRecord] = []
        var watches: [Watch] = []
    }

    init(directory: URL? = nil) {
        let dir = directory ?? (try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true))
            ?? FileManager.default.temporaryDirectory
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        fileURL = dir.appendingPathComponent("bird-store.json")
        load()
    }

    private func load() {
        guard let data = try? Data(contentsOf: fileURL),
              let snap = try? Self.decoder.decode(Snapshot.self, from: data) else { return }
        recents = snap.recents; saved = snap.saved; watches = snap.watches
    }

    private func persist() {
        let snap = Snapshot(recents: recents, saved: saved, watches: watches)
        if let data = try? Self.encoder.encode(snap) { try? data.write(to: fileURL, options: .atomic) }
    }

    private static let encoder: JSONEncoder = { let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; return e }()
    private static let decoder: JSONDecoder = { let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d }()

    // MARK: Recent searches

    /// One row per query, newest first. A repeat moves the row to the top and
    /// keeps the count it learned unless a new one arrives.
    func pushRecent(_ query: String, landscape: Landscape? = nil, now: Date = Date()) {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        let prior = recents.first { $0.id == q.lowercased() }
        recents.removeAll { $0.id == q.lowercased() }
        recents.insert(RecentSearch(query: q,
                                    marks: landscape?.marks.count ?? prior?.marks,
                                    live: landscape?.live ?? prior?.live,
                                    at: now), at: 0)
        if recents.count > Self.recentLimit { recents = Array(recents.prefix(Self.recentLimit)) }
        persist()
    }

    /// A landscape that finished attaches its counts to the history row it was
    /// searched from — matched on what the typed query READS AS, so
    /// `buc-ees.com` collects the counts of the search for "buc ees".
    func attach(_ landscape: Landscape) {
        var changed = false
        for i in recents.indices {
            if case .term(let term, _) = SearchInput.read(recents[i].query),
               term.caseInsensitiveCompare(landscape.term) == .orderedSame {
                recents[i].marks = landscape.marks.count
                recents[i].live = landscape.live
                changed = true
            }
        }
        if changed { persist() }
    }

    func removeRecent(_ id: String) { recents.removeAll { $0.id == id }; persist() }

    // MARK: Saved records

    func isSaved(_ serial: String) -> Bool { saved.contains { $0.serial == serial } }

    func toggleSaved(_ record: MarkRecord, now: Date = Date()) {
        guard let serial = record.serialNumber else { return }
        if isSaved(serial) {
            saved.removeAll { $0.serial == serial }
        } else {
            saved.insert(SavedRecord(serial: serial, mark: record.text ?? "Design mark", owner: record.ownerName, savedAt: now), at: 0)
        }
        persist()
    }

    func removeSaved(_ serial: String) { saved.removeAll { $0.serial == serial }; persist() }

    // MARK: Watches

    func isWatched(_ serial: String) -> Bool { watches.contains { $0.serial == serial } }

    /// The baseline is the record ON SCREEN, so a change that happens after the
    /// tap is reported rather than swallowed as the first reading.
    func watch(_ record: MarkRecord, now: Date = Date()) {
        guard let serial = record.serialNumber, !isWatched(serial) else { return }
        watches.insert(Watch(serial: serial, mark: record.text ?? "Design mark",
                             baseline: Fingerprint(record), lastChecked: now), at: 0)
        persist()
    }

    func unwatch(_ serial: String) { watches.removeAll { $0.serial == serial }; persist() }

    func updateWatch(_ watch: Watch) {
        guard let i = watches.firstIndex(where: { $0.serial == watch.serial }) else { return }
        watches[i] = watch
        persist()
    }
}
