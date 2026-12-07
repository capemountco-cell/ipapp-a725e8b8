import SwiftUI

struct SearchView: View {
    @Environment(AppModel.self) private var app
    @Environment(Store.self) private var store
    @State private var text = ""
    @FocusState private var focused: Bool
    @State private var navigate: Route?

    private var reading: SearchInput { SearchInput.read(text) }

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                Text("Bird").font(.display(30)).padding(.top, 8)

                VStack(spacing: 14) {
                    IconCircle(systemName: "magnifyingglass", size: 40)
                    Caps(text: "Intellectual property", color: Theme.ink.opacity(0.82))
                    Text("Search the\nregister")
                        .font(.display(46))
                        .multilineTextAlignment(.center)
                        .lineSpacing(-4)
                    Text("Every number traces back to the record behind it.")
                        .font(.body(15))
                        .foregroundStyle(Theme.muted)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 290)
                }
                .padding(.top, 56)

                searchBar.padding(.top, 30)

                if let hint = readingLine {
                    Text(hint).font(.body(13)).foregroundStyle(Theme.muted)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 26).padding(.top, 10)
                }

                if !store.recents.isEmpty { recents.padding(.top, 30) }
                PillClearance()
            }
            .padding(.horizontal, 20)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(MistBackground())
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(item: $navigate) { route in
            switch route {
            case .landscape(let term): LandscapeView(term: term)
            case .record(let serial): RecordView(serial: serial)
            }
        }
    }

    private var readingLine: String? {
        switch reading {
        case .serial(let s): return "Read as a USPTO serial number — opens record \(s)."
        case .term(_, let r): return r
        case .empty: return nil
        }
    }

    private var searchBar: some View {
        HStack(spacing: 6) {
            TextField("", text: $text, prompt: Text("Search a name or serial").foregroundStyle(Theme.ink.opacity(0.5)))
                .font(.body(16))
                .foregroundStyle(Theme.ink)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .submitLabel(.search)
                .focused($focused)
                .onSubmit(submit)
                .padding(.leading, 22)
                .accessibilityLabel("Search a name or serial number")
            Button(action: submit) {
                Image(systemName: "arrow.right")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Theme.ground)
                    .frame(width: 44, height: 44)
                    .background(Circle().fill(Theme.ink))
            }
            .accessibilityLabel("Search")
            .disabled(reading == .empty)
            .opacity(reading == .empty ? 0.5 : 1)
        }
        .padding(.trailing, 6)
        .frame(height: 56)
        .background(Capsule().fill(Theme.card))
        .overlay(Capsule().stroke(Theme.cardBorder))
    }

    private var recents: some View {
        VStack(alignment: .leading, spacing: 12) {
            Caps(text: "Recent research")
            ForEach(store.recents) { recent in
                Button { open(recent.query) } label: { RecentCard(recent: recent) }
                    .buttonStyle(.plain)
                    .contextMenu {
                        Button("Remove from history", role: .destructive) { store.removeRecent(recent.id) }
                    }
            }
        }
    }

    private func submit() {
        open(text)
        focused = false
    }

    private func open(_ query: String) {
        switch SearchInput.read(query) {
        case .empty: return
        case .serial(let s):
            store.pushRecent(query)
            Task { await app.cloud.recordSearch(kind: "serial", term: s) }
            navigate = .record(s)
        case .term(let term, let r):
            store.pushRecent(query)
            Task { await app.cloud.recordSearch(kind: r == nil ? "entity" : "url", term: term) }
            navigate = .landscape(term)
        }
    }
}

struct RecentCard: View {
    let recent: RecentSearch
    var body: some View {
        let isSerial: Bool = { if case .serial = SearchInput.read(recent.query) { return true }; return false }()
        GlassCard(tint: Color(red: 0.43, green: 0.59, blue: 0.75)) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 12) {
                    IconCircle(systemName: isSerial ? "doc.text" : "textformat")
                    VStack(alignment: .leading, spacing: 3) {
                        Text(recent.query).font(.body(16, .medium)).lineLimit(1)
                        if let live = recent.live {
                            Caps(text: "\(live) live", color: live > 0 ? Theme.registeredInk : Theme.muted, size: 10)
                        } else {
                            Caps(text: isSerial ? "Record" : "Search", size: 10)
                        }
                    }
                    Spacer()
                    Image(systemName: "chevron.right").foregroundStyle(Theme.muted).accessibilityHidden(true)
                }
                if let marks = recent.marks {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("\(marks)").font(.body(52, .light)).monospacedDigit()
                        Text("US \(marks == 1 ? "mark reads" : "marks read") this name")
                            .font(.body(14)).foregroundStyle(Theme.muted)
                    }
                    Text("When searched \(recent.at.formatted(.relative(presentation: .named)))")
                        .font(.body(12)).foregroundStyle(Theme.faint)
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}
