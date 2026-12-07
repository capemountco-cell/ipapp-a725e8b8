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
        state = .loading
        switch await index.lookup(serial) {
        case .found(let r): state = .found(r, copyDate: nil)
        case .absent: state = .absent
        case .unavailable:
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
        ScrollView {
            VStack(spacing: 0) {
                switch model.state {
                case .loading:
                    ProgressView().tint(Theme.ink).padding(.top, 160)
                case .absent:
                    message("The register holds no record under serial \(serial)",
                            "The trademark index answered and found nothing. A registration number is a different series — a registered mark still carries the serial it was filed under.")
                case .unavailable:
                    message("This record could not be retrieved just now",
                            "The trademark index did not answer, so this says nothing about whether serial \(serial) exists. Pull down to try again.")
                case .found(let r, let copyDate):
                    content(r, copyDate: copyDate)
                }
                PillClearance()
            }
            .padding(.horizontal, 16)
        }
        .background(MistBackground(tint: Color(red: 0.17, green: 0.21, blue: 0.31)))
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(.hidden, for: .navigationBar)
        .toolbar { toolbar }
        .task(id: serial) { await model.load(serial, index: app.index, cloud: app.cloud) }
        .refreshable { await model.load(serial, index: app.index, cloud: app.cloud) }
    }

    @ToolbarContentBuilder private var toolbar: some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            if case .found(let r, _) = model.state {
                Button { store.toggleSaved(r) } label: {
                    Image(systemName: store.isSaved(serial) ? "bookmark.fill" : "bookmark")
                }
                .accessibilityLabel(store.isSaved(serial) ? "Remove from saved" : "Save this record")

                Button {
                    if store.isWatched(serial) { store.unwatch(serial) }
                    else {
                        store.watch(r)
                        Task { await app.requestNotifications() }
                    }
                } label: {
                    Image(systemName: store.isWatched(serial) ? "bell.fill" : "bell")
                }
                .accessibilityLabel(store.isWatched(serial) ? "Stop watching" : "Watch this record")
            }
            ShareLink(item: URL(string: "https://ipapp.lovable.app/mark/\(serial)")!) {
                Image(systemName: "square.and.arrow.up")
            }
            .accessibilityLabel("Share this record")
        }
    }

    private func message(_ title: String, _ body: String) -> some View {
        GlassCard {
            VStack(alignment: .leading, spacing: 10) {
                Text(title).font(.body(17, .medium))
                Text(body).font(.body(14)).foregroundStyle(Theme.muted)
            }
        }
        .padding(.top, 40)
    }

    @ViewBuilder private func content(_ r: MarkRecord, copyDate: Date?) -> some View {
        VStack(spacing: 12) {
            Caps(text: "US trademark · Serial \(serial)", color: Theme.ink.opacity(0.75))
            Text(r.text ?? "Design mark")
                .font(.display(r.text.map { $0.count <= 6 ? 96 : $0.count <= 14 ? 56 : 40 } ?? 40))
                .multilineTextAlignment(.center)
                .minimumScaleFactor(0.5)
                .lineLimit(3)
            StatusPill(record: r)
            if let owner = r.ownerName {
                (Text("Recorded owner ").foregroundStyle(Theme.muted) + Text(owner).foregroundStyle(Theme.ink))
                    .font(.body(14))
                    .multilineTextAlignment(.center)
            }
            if let copyDate {
                Text("As retrieved \(copyDate.formatted(date: .long, time: .omitted)) — the index could not be reached, so this is Bird's stored copy.")
                    .font(.body(12)).foregroundStyle(Theme.faint)
                    .multilineTextAlignment(.center)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 20)

        if let url = r.drawingURL, r.markDrawingCode != "4" {
            AsyncImage(url: url) { phase in
                if case .success(let image) = phase {
                    GlassCard {
                        image.resizable().scaledToFit()
                            .frame(maxWidth: .infinity, maxHeight: 220)
                            .background(Color.white.opacity(0.92), in: RoundedRectangle(cornerRadius: 12))
                            .accessibilityLabel("The drawing filed for this mark")
                    }
                }
            }
            .padding(.top, 24)
        }

        GlassCard(tint: Color(red: 0.47, green: 0.55, blue: 0.78)) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 12) {
                    IconCircle(systemName: "clock")
                    VStack(alignment: .leading, spacing: 3) {
                        Text("Why this status").font(.body(16, .medium))
                        if let code = r.statusCode, !code.isEmpty {
                            Caps(text: "USPTO status code \(code)", color: Color(red: 0.62, green: 0.71, blue: 0.9), size: 10)
                        }
                    }
                }
                Text(r.resolved.label).font(.display(26))
                Text(explanation(r)).font(.body(14)).foregroundStyle(Theme.muted)
                if let changed = RegisterDate.display(r.statusDate) {
                    Divider().overlay(Theme.hairline)
                    HStack {
                        Text("Status recorded").font(.body(14))
                        Spacer()
                        Text(changed).font(.body(13)).foregroundStyle(Theme.muted)
                    }
                }
            }
        }
        .padding(.top, 24)

        GlassCard {
            VStack(alignment: .leading, spacing: 14) {
                Text("Recorded detail").font(.body(16, .medium))
                detail("Filed", RegisterDate.display(r.filingDate))
                detail("Registration", r.registration.map { n in
                    [n, RegisterDate.display(r.registrationDate)].compactMap { $0 }.joined(separator: " · ")
                })
                detail(r.classes.count == 1 ? "Nice class" : "Nice classes", r.classes.isEmpty ? nil : r.classes.joined(separator: ", "))
                detail("Owner location", [r.ownerCity, r.ownerState, r.ownerCountry].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ", ").nilIfEmpty)
                if let goods = r.goodsServices, !goods.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        Caps(text: "Goods and services", size: 10)
                        Text(goods).font(.body(15)).lineSpacing(4)
                            .lineLimit(goodsExpanded ? nil : 6)
                        if goods.count > 280 {
                            Button(goodsExpanded ? "Show less" : "Show all") { goodsExpanded.toggle() }
                                .font(.body(14, .medium)).frame(minHeight: 44)
                        }
                    }
                }
            }
        }
        .padding(.top, 16)

        Button {
            if store.isWatched(serial) { store.unwatch(serial) } else {
                store.watch(r)
                Task { await app.requestNotifications() }
            }
        } label: {
            HStack {
                Image(systemName: store.isWatched(serial) ? "bell.fill" : "bell")
                Text(store.isWatched(serial) ? "Watching — you'll be told when this record changes" : "Watch this record for changes")
                    .font(.body(15, .medium))
            }
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Capsule().fill(store.isWatched(serial) ? Theme.card : Color.white.opacity(0.14)))
            .overlay(Capsule().stroke(Theme.cardBorder))
        }
        .buttonStyle(.plain)
        .padding(.top, 20)

        NavigationLink(value: Route.landscape(r.text ?? "")) {
            Text("Every US mark reading \(r.text ?? "this")").font(.body(14)).underline()
                .foregroundStyle(Theme.muted).frame(minHeight: 44)
        }
        .disabled(r.text == nil)
        .padding(.top, 8)
    }

    @ViewBuilder private func detail(_ label: String, _ value: String?) -> some View {
        if let value, !value.isEmpty {
            HStack(alignment: .firstTextBaseline) {
                Text(label).font(.body(14)).foregroundStyle(Theme.muted)
                Spacer(minLength: 16)
                Text(value).font(.body(15)).multilineTextAlignment(.trailing)
            }
            .accessibilityElement(children: .combine)
        }
    }

    /// A general account of what a status in this bucket means on the
    /// register. It describes procedure and never advises.
    private func explanation(_ r: MarkRecord) -> String {
        switch r.resolved.status {
        case .registered: return "The register records this mark as registered. A registration stays live while its maintenance filings are accepted."
        case .pending: return "The application is still in prosecution: it has not been registered and has not ended."
        case .allowed: return "A notice of allowance has issued. The application registers once a statement of use is accepted."
        case .abandoned: return "The application ended without registering. The status code above says how it ended."
        case .cancelled: return "The registration was cancelled and is no longer live on the register."
        case .expired: return "The registration expired and is no longer live on the register."
        case .unknown: return "Bird could not resolve this status code, so it is shown as undetermined rather than guessed."
        }
    }
}

extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
}
