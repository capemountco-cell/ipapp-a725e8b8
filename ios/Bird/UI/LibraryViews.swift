import SwiftUI

struct SavedView: View {
    @Environment(Store.self) private var store

    var body: some View {
        Group {
            if store.saved.isEmpty {
                ContentUnavailableView {
                    Label("Nothing saved yet", systemImage: "bookmark")
                } description: {
                    Text("Tap the bookmark on any record to keep it here.")
                }
                .background(Theme.ground)
            } else {
                List {
                    Section {
                        ForEach(store.saved) { item in
                            NavigationLink(value: Route.record(item.serial)) {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(item.mark).font(.body.weight(.semibold)).foregroundStyle(Theme.ink).lineLimit(2)
                                    Text([item.owner, "Serial \(item.serial)"].compactMap { $0 }.joined(separator: " · "))
                                        .font(.subheadline).foregroundStyle(Theme.secondary).lineLimit(2)
                                }
                                .padding(.vertical, 4)
                            }
                            .swipeActions {
                                Button("Remove", role: .destructive) { store.removeSaved(item.serial) }
                            }
                        }
                    } footer: {
                        Text("Each opens the live record. Bird keeps the number, never a status that could go out of date.")
                    }
                    .listRowBackground(Theme.cell)
                }
                .birdList()
            }
        }
        .navigationTitle("Saved")
    }
}

struct WatchingView: View {
    @Environment(AppModel.self) private var app
    @Environment(Store.self) private var store
    @State private var checking = false
    @State private var lastResult: WatchMonitor.Result?

    var body: some View {
        Group {
            if store.watches.isEmpty {
                ContentUnavailableView {
                    Label("Nothing watched yet", systemImage: "bell")
                } description: {
                    Text("Turn on “Watch for changes” on any record. Bird notes what the register says today and tells you when that changes.")
                }
                .background(Theme.ground)
            } else {
                list
            }
        }
        .navigationTitle("Watching")
        .task { await app.refreshNotificationState() }
    }

    private var list: some View {
        List {
            if app.notificationsAllowed == false {
                Section {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Notifications are off").font(.body.weight(.semibold)).foregroundStyle(Theme.pending)
                        Text("Changes still show here.").font(.subheadline).foregroundStyle(Theme.secondary)
                    }
                    Button("Turn on in Settings") {
                        if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                    }
                    .frame(minHeight: 44)
                }
                .listRowBackground(Theme.cell)
            }

            Section {
                ForEach(store.watches) { w in
                    NavigationLink(value: Route.record(w.serial)) { WatchRow(watch: w) }
                        .swipeActions {
                            Button("Stop watching", role: .destructive) { store.unwatch(w.serial) }
                        }
                }
            } footer: {
                Text("Bird re-checks these in the background, a few times a day. Swipe left to stop watching one.")
            }
            .listRowBackground(Theme.cell)

            Section {
                Button {
                    Task {
                        checking = true
                        lastResult = await app.checkWatches()
                        checking = false
                    }
                } label: {
                    HStack {
                        Text(checking ? "Checking…" : "Check now")
                        Spacer()
                        if checking { ProgressView() }
                    }
                    .frame(minHeight: 44)
                }
                .disabled(checking)
            } footer: {
                if let r = lastResult { Text(summary(r)) }
            }
            .listRowBackground(Theme.cell)
        }
        .birdList()
    }

    private func summary(_ r: WatchMonitor.Result) -> String {
        var s = "Checked \(r.checked) \(r.checked == 1 ? "record" : "records")"
        s += r.changed == 0 ? " — nothing changed." : " — \(r.changed) changed."
        if r.unreachable > 0 { s += " \(r.unreachable) couldn’t be reached and kept their last reading." }
        return s
    }
}

struct WatchRow: View {
    let watch: Watch

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(watch.mark).font(.body.weight(.semibold)).foregroundStyle(Theme.ink).lineLimit(2)
            if let change = watch.lastChange, let at = watch.lastChangeAt {
                Text("\(change) · \(at.formatted(.relative(presentation: .named)))")
                    .font(.subheadline).foregroundStyle(Theme.pending)
            } else if let b = watch.baseline {
                HStack(spacing: 6) {
                    Circle().fill(Theme.swatch(b.bucket)).frame(width: 8, height: 8)
                    Text("\(StatusPill.readable(b.statusLabel)) · no change").font(.subheadline).foregroundStyle(Theme.secondary)
                }
            }
            Text(["Serial \(watch.serial)", watch.lastChecked.map { "checked \($0.formatted(.relative(presentation: .named)))" }]
                .compactMap { $0 }.joined(separator: " · "))
                .font(.footnote).foregroundStyle(Theme.secondary)
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}
