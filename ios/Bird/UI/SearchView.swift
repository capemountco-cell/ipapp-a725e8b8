import SwiftUI

struct SearchView: View {
    @Binding var path: NavigationPath
    @Environment(AppModel.self) private var app
    @Environment(Store.self) private var store
    @State private var text = ""

    private var reading: SearchInput { SearchInput.read(text) }

    var body: some View {
        List {
            if reading != .empty {
                Section {
                    Button { open(text) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: isSerial(text) ? "doc.text.magnifyingglass" : "magnifyingglass")
                                .foregroundStyle(Theme.secondary)
                                .frame(width: 24)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(primaryLine).foregroundStyle(Theme.ink)
                                if let hint = readingLine {
                                    Text(hint).font(.footnote).foregroundStyle(Theme.secondary)
                                }
                            }
                        }
                        .frame(minHeight: 44)
                    }
                }
                .listRowBackground(Theme.cell)
            }

            if store.recents.isEmpty {
                Section {
                    Text("Type a brand name, a web address or a USPTO serial number. Bird counts every US mark reading the name and shows which are still live.")
                        .font(.subheadline)
                        .foregroundStyle(Theme.secondary)
                        .listRowBackground(Color.clear)
                }
            } else {
                Section {
                    ForEach(store.recents) { recent in
                        Button { open(recent.query) } label: { RecentRow(recent: recent) }
                            .swipeActions {
                                Button("Remove", role: .destructive) { store.removeRecent(recent.id) }
                            }
                    }
                } header: {
                    Text("Recent")
                } footer: {
                    Text("Swipe a row left to remove it.")
                }
                .listRowBackground(Theme.cell)
            }
        }
        .birdList()
        .navigationTitle("Search")
        .searchable(text: $text, placement: .navigationBarDrawer(displayMode: .always), prompt: "Brand name or serial number")
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
        .onSubmit(of: .search) { open(text) }
    }

    private func isSerial(_ s: String) -> Bool {
        if case .serial = SearchInput.read(s) { return true }
        return false
    }

    private var primaryLine: String {
        switch reading {
        case .serial(let s): return "Open record \(s)"
        case .term(let t, _): return "Search marks reading “\(t)”"
        case .empty: return ""
        }
    }

    private var readingLine: String? {
        switch reading {
        case .serial: return "Read as a USPTO serial number"
        case .term(_, let r): return r
        case .empty: return nil
        }
    }

    private func open(_ query: String) {
        switch SearchInput.read(query) {
        case .empty: return
        case .serial(let s):
            store.pushRecent(query)
            Task { await app.cloud.recordSearch(kind: "serial", term: s) }
            path.append(Route.record(s))
        case .term(let term, let r):
            store.pushRecent(query)
            Task { await app.cloud.recordSearch(kind: r == nil ? "entity" : "url", term: term) }
            path.append(Route.landscape(term))
        }
        text = ""
    }
}

struct RecentRow: View {
    let recent: RecentSearch

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(recent.query).foregroundStyle(Theme.ink).lineLimit(1)
                Text(detail).font(.subheadline).foregroundStyle(Theme.secondary)
            }
            Spacer(minLength: 8)
            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Theme.secondary.opacity(0.6))
                .accessibilityHidden(true)
        }
        .frame(minHeight: 44)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private var detail: String {
        if case .serial = SearchInput.read(recent.query) { return "Record · \(recent.at.formatted(.relative(presentation: .named)))" }
        guard let marks = recent.marks else { return recent.at.formatted(.relative(presentation: .named)) }
        let live = recent.live ?? 0
        let liveText = live == 0 ? "none live" : "\(live) live"
        return "\(marks) \(marks == 1 ? "mark" : "marks") · \(liveText)"
    }
}
