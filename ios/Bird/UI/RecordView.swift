import SwiftUI

@MainActor
@Observable
final class RecordModel {
    enum State: Equatable {
        case loading
        case found(MarkRecord, copyDate: Date?)
        case absent
        case unavailable
    }
    var state: State = .loading

    /// The index first; Bird's stored copy only when the index cannot be
    /// reached, and then always dated. An ABSENT answer is the index answering
    /// and is never replaced by a copy.
    func load(_ serial: String, index: MarkIndex, cloud: BirdCloud) async {
        if case .found = state {} else { state = .loading }
        switch await index.lookup(serial) {
        case .found(let r): state = .found(r, copyDate: nil)
        case .absent: state = .absent
        case .unavailable:
            if case .found(_, .none) = state { return } // keep a live reading on a failed refresh
            if let copy = await cloud.storedCopy(serial: serial) {
                state = .found(copy.record, copyDate: copy.retrievedAt)
            } else {
                state = .unavailable
            }
        }
    }
}

struct RecordView: View {
    let serial: String
    @Environment(AppModel.self) private var app
    @Environment(Store.self) private var store
    @State private var model = RecordModel()
    @State private var goodsExpanded = false

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity).background(Theme.ground)
            case .absent:
                ContentUnavailableView {
                    Label("No record under \(serial)", systemImage: "doc.questionmark")
                } description: {
                    Text("The register answered and holds no application with this serial. A registration number is a different series — a registered mark still carries the serial it was filed under.")
                }
                .background(Theme.ground)
            case .unavailable:
                ContentUnavailableView {
                    Label("Couldn’t reach the register", systemImage: "wifi.exclamationmark")
                } description: {
                    Text("This says nothing about whether serial \(serial) exists.")
                } actions: {
                    Button("Try again") { Task { await reload() } }.buttonStyle(.bordered)
                }
                .background(Theme.ground)
            case .found(let r, let copyDate):
                list(r, copyDate: copyDate)
            }
        }
        .navigationTitle(serial)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { toolbar }
        .task(id: serial) { await reload() }
    }

    private func reload() async {
        await model.load(serial, index: app.index, cloud: app.cloud)
    }

    @ToolbarContentBuilder private var toolbar: some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            if case .found(let r, _) = model.state {
                Button { store.toggleSaved(r) } label: {
                    Image(systemName: store.isSaved(serial) ? "bookmark.fill" : "bookmark")
                }
                .accessibilityLabel(store.isSaved(serial) ? "Remove from saved" : "Save this record")
            }
            ShareLink(item: URL(string: "https://ipapp.lovable.app/mark/\(serial)")!) {
                Image(systemName: "square.and.arrow.up")
            }
            .accessibilityLabel("Share this record")
        }
    }

    @ViewBuilder private func list(_ r: MarkRecord, copyDate: Date?) -> some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 8) {
                    Text("US trademark · Serial \(serial)").font(.subheadline).foregroundStyle(Theme.secondary)
                    Text(r.text ?? "Design mark (no words)")
                        .font(.title.weight(.bold))
                        .foregroundStyle(Theme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 8) {
                        Circle().fill(Theme.swatch(r.bucket)).frame(width: 10, height: 10)
                        Text(StatusPill.readable(r.resolved.label)).fontWeight(.semibold).foregroundStyle(Theme.swatch(r.bucket))
                    }
                    if let owner = r.ownerName {
                        Text("Owner: \(owner)").foregroundStyle(Theme.ink)
                    }
                    if let copyDate {
                        Text("Shown as retrieved \(copyDate.formatted(date: .abbreviated, time: .omitted)). The register couldn’t be reached just now; pull down to try again.")
                            .font(.footnote).foregroundStyle(Theme.pending)
                    }
                }
                .padding(.vertical, 4)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets(top: 0, leading: 4, bottom: 0, trailing: 4))
            }

            if let url = r.drawingURL, r.markDrawingCode != "4" {
                Section {
                    AsyncImage(url: url) { phase in
                        switch phase {
                        case .success(let image):
                            image.resizable().scaledToFit().frame(maxWidth: .infinity, maxHeight: 200)
                                .accessibilityLabel("The drawing filed for this mark")
                        case .failure:
                            Text("The drawing couldn’t be loaded.").font(.footnote).foregroundStyle(.gray)
                        default:
                            ProgressView().frame(maxWidth: .infinity, minHeight: 120)
                        }
                    }
                    .padding(.vertical, 8)
                }
                .listRowBackground(Color.white)
            }

            Section {
                Toggle(isOn: watchBinding(r)) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Watch for changes").foregroundStyle(Theme.ink)
                        Text("Get a notification when the register updates this record").font(.footnote).foregroundStyle(Theme.secondary)
                    }
                }
                .tint(Theme.registered)
                .frame(minHeight: 44)
            }
            .listRowBackground(Theme.cell)

            Section {
                detail("Status", r.resolved.status.word)
                detail("Since", RegisterDate.display(r.statusDate))
                detail("USPTO code", r.statusCode?.nilIfEmpty)
            } header: {
                Text("Status")
            } footer: {
                Text(explanation(r))
            }
            .listRowBackground(Theme.cell)

            Section("Details") {
                detail("Filed", RegisterDate.display(r.filingDate))
                detail("Registration", r.registration.map { n in
                    [n, RegisterDate.display(r.registrationDate)].compactMap { $0 }.joined(separator: " · ")
                })
                detail(r.classes.count == 1 ? "Nice class" : "Nice classes", r.classes.isEmpty ? nil : r.classes.joined(separator: ", "))
                detail("Owner location", [r.ownerCity, r.ownerState, r.ownerCountry].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ").nilIfEmpty)
            }
            .listRowBackground(Theme.cell)

            if let goods = r.goodsServices, !goods.isEmpty {
                Section("Goods and services") {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(goods).lineSpacing(3).lineLimit(goodsExpanded ? nil : 6)
                        if goods.count > 280 {
                            Button(goodsExpanded ? "Show less" : "Show all") { goodsExpanded.toggle() }
                                .buttonStyle(.borderless)
                                .frame(minHeight: 44)
                        }
                    }
                    .padding(.vertical, 4)
                }
                .listRowBackground(Theme.cell)
            }

            if let text = r.text {
                Section {
                    NavigationLink(value: Route.landscape(text)) {
                        Text("Other marks reading \(text)").foregroundStyle(Theme.ink)
                    }
                }
                .listRowBackground(Theme.cell)
            }
        }
        .birdList()
        .refreshable { await reload() }
    }

    private func watchBinding(_ r: MarkRecord) -> Binding<Bool> {
        Binding(
            get: { store.isWatched(serial) },
            set: { on in
                if on {
                    store.watch(r)
                    Task { await app.requestNotifications() }
                } else {
                    store.unwatch(serial)
                }
            })
    }

    @ViewBuilder private func detail(_ label: String, _ value: String?) -> some View {
        if let value, !value.isEmpty {
            LabeledContent(label) {
                Text(value).foregroundStyle(Theme.ink).multilineTextAlignment(.trailing)
            }
            .foregroundStyle(Theme.secondary)
        }
    }

    /// A general account of what a status in this bucket means on the
    /// register. It describes procedure and never advises.
    private func explanation(_ r: MarkRecord) -> String {
        switch r.resolved.status {
        case .registered: return "A registration stays live while its maintenance filings are accepted."
        case .pending: return "The application is still being examined: it hasn’t registered and hasn’t ended."
        case .allowed: return "A notice of allowance has issued. The application registers once a statement of use is accepted."
        case .abandoned: return "The application ended without registering."
        case .cancelled: return "The registration was cancelled and is no longer live."
        case .expired: return "The registration expired and is no longer live."
        case .unknown: return "Bird couldn’t resolve this status code, so it’s shown as undetermined rather than guessed."
        }
    }
}
