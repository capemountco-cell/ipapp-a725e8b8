import SwiftUI

@MainActor
@Observable
final class LandscapeModel {
    enum State { case loading, loaded(Landscape), failed }
    var state: State = .loading

    func load(_ term: String, index: MarkIndex) async {
        if case .loaded = state {} else { state = .loading }
        do { state = .loaded(try await index.landscape(for: term)) }
        // A walk that did not complete is NOT an empty register.
        catch { if case .loaded = state {} else { state = .failed } }
    }
}

struct LandscapeView: View {
    let term: String
    @Environment(AppModel.self) private var app
    @Environment(Store.self) private var store
    @State private var model = LandscapeModel()
    @State private var showAllNotLive = false
    @State private var showAllSimilar = false

    private static let preview = 5

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                VStack(spacing: 12) {
                    ProgressView()
                    Text("Counting US marks reading “\(term)”…").font(.subheadline).foregroundStyle(Theme.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Theme.ground)
            case .failed:
                ContentUnavailableView {
                    Label("Couldn’t reach the register", systemImage: "wifi.exclamationmark")
                } description: {
                    Text("Nothing was counted, so this says nothing about “\(term)”.")
                } actions: {
                    Button("Try again") { Task { await reload() } }.buttonStyle(.bordered)
                }
                .background(Theme.ground)
            case .loaded(let l):
                list(l)
            }
        }
        .navigationTitle("“\(term)”")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                ShareLink(item: URL(string: "https://ipapp.lovable.app/?q=\(term.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? term)")!) {
                    Image(systemName: "square.and.arrow.up")
                }
                .accessibilityLabel("Share this search")
            }
        }
        .task(id: term) { await reload() }
    }

    private func reload() async {
        await model.load(term, index: app.index)
        if case .loaded(let l) = model.state { store.attach(l) }
    }

    @ViewBuilder private func list(_ l: Landscape) -> some View {
        List {
            Section {
                summary(l).padding(.vertical, 6)
            }
            .listRowBackground(Theme.cell)

            Section("Live · \(l.live)") {
                if l.liveMarks.isEmpty {
                    Text("No mark reading this name is live.").foregroundStyle(Theme.secondary)
                }
                ForEach(l.liveMarks) { MarkRow(record: $0) }
            }
            .listRowBackground(Theme.cell)

            if !l.notLiveMarks.isEmpty {
                let rows = showAllNotLive ? l.notLiveMarks : Array(l.notLiveMarks.prefix(Self.preview))
                Section("Not live · \(l.notLiveMarks.count)") {
                    ForEach(rows) { MarkRow(record: $0) }
                    if l.notLiveMarks.count > Self.preview {
                        Button(showAllNotLive ? "Show fewer" : "Show all \(l.notLiveMarks.count)") { showAllNotLive.toggle() }
                            .frame(minHeight: 44)
                    }
                }
                .listRowBackground(Theme.cell)
            }

            if !l.nearMisses.isEmpty {
                let rows = showAllSimilar ? l.nearMisses : Array(l.nearMisses.prefix(3))
                Section {
                    ForEach(rows) { MarkRow(record: $0, compact: true) }
                    if l.nearMisses.count > 3 {
                        Button(showAllSimilar ? "Show fewer" : "Show \(l.nearMisses.count - 3) more") { showAllSimilar.toggle() }
                            .frame(minHeight: 44)
                    }
                } header: {
                    Text("Similar names, not counted · \(l.excluded)")
                } footer: {
                    Text("The index’s search is fuzzy. These came back for “\(term)” but don’t read it, so they aren’t in the count.")
                }
                .listRowBackground(Theme.cell)
            }
        }
        .birdList()
        .refreshable { await reload() }
    }

    private func summary(_ l: Landscape) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("US marks reading this name").font(.subheadline).foregroundStyle(Theme.secondary)
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("\(l.marks.count)").font(.system(size: 44, weight: .semibold)).monospacedDigit()
                Text(liveLine(l)).font(.body).foregroundStyle(Theme.ink)
            }
            .accessibilityElement(children: .combine)
            if !l.marks.isEmpty { StatusSplit(landscape: l).padding(.top, 4) }
            Text(note(l)).font(.footnote).foregroundStyle(Theme.secondary).fixedSize(horizontal: false, vertical: true)
        }
    }

    private func liveLine(_ l: Landscape) -> String {
        if l.marks.isEmpty { return "No US mark has this name." }
        if l.live == 0 { return "None are live." }
        if l.live == l.marks.count { return l.live == 1 ? "It is live." : "All are live." }
        return "\(l.live) \(l.live == 1 ? "is" : "are") live."
    }

    private func note(_ l: Landscape) -> String {
        var s = "No live mark is not the same as a free name: unregistered and common-law rights don’t appear on the register."
        if l.truncated { s = "Bird stopped at its page limit, so the count may be incomplete. " + s }
        return s
    }
}

/// One mark: its words, its status, then owner, class and serial. It opens
/// the record by serial; a row with no serial opens nothing.
struct MarkRow: View {
    let record: MarkRecord
    var compact = false

    var body: some View {
        if let serial = record.serialNumber {
            NavigationLink(value: Route.record(serial)) { content }
        } else {
            content
        }
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(record.text ?? "Design mark (no words)")
                .font(compact ? .body : .body.weight(.semibold))
                .foregroundStyle(Theme.ink)
                .lineLimit(2)
            StatusPill(record: record)
            if !compact, !subline.isEmpty {
                Text(subline).font(.subheadline).foregroundStyle(Theme.secondary).lineLimit(2)
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }

    private var subline: String {
        var parts: [String] = []
        if let o = record.ownerName, !o.isEmpty { parts.append(o) }
        if !record.classes.isEmpty { parts.append((record.classes.count == 1 ? "Class " : "Classes ") + record.classes.joined(separator: ", ")) }
        if let s = record.serialNumber { parts.append(s) }
        return parts.joined(separator: " · ")
    }
}
