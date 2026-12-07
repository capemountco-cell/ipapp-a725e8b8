import SwiftUI

struct SavedView: View {
    @Environment(Store.self) private var store

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                libraryHeader("Saved", "Records you kept. Each opens the live record — Bird stores the number, never a status that could go stale.")
                if store.saved.isEmpty {
                    emptyCard("Nothing saved yet", "Tap the bookmark on any record to keep it here.", icon: "bookmark")
                }
                ForEach(store.saved) { item in
                    NavigationLink(value: Route.record(item.serial)) {
                        GlassCard {
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 6) {
                                    Text(item.mark).font(.display(24)).lineLimit(2)
                                    Text([item.owner, "serial \(item.serial)"].compactMap { $0 }.joined(separator: " · "))
                                        .font(.body(13)).foregroundStyle(Theme.muted)
                                }
                                Spacer()
                                Image(systemName: "chevron.right").foregroundStyle(Theme.muted).accessibilityHidden(true)
                            }
                        }
                    }
                    .buttonStyle(.plain)
                    .contextMenu {
                        Button("Remove", role: .destructive) { store.removeSaved(item.serial) }
                    }
                }
                PillClearance()
            }
            .padding(.horizontal, 16)
        }
        .background(MistBackground())
        .toolbar(.hidden, for: .navigationBar)
    }
}

struct WatchingView: View {
    @Environment(AppModel.self) private var app
    @Environment(Store.self) private var store
    @State private var checking = false
    @State private var lastResult: WatchMonitor.Result?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                libraryHeader("Watching", "Bird re-checks these records in the background and tells you when the register records a change.")

                if app.notificationsAllowed == false {
                    GlassCard(tint: Theme.pending) {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Notifications are off for Bird").font(.body(15, .medium))
                            Text("Changes still appear here. Turn notifications on in Settings to be told without opening the app.")
                                .font(.body(13)).foregroundStyle(Theme.muted)
                            Button("Open Settings") {
                                if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
                            }
                            .font(.body(14, .semibold)).frame(minHeight: 44)
                        }
                    }
                }

                if store.watches.isEmpty {
                    emptyCard("Nothing watched yet", "Tap the bell on any record. Bird notes what the register says today and tells you when that changes.", icon: "bell")
                } else {
                    Button {
                        Task {
                            checking = true
                            lastResult = await app.checkWatches()
                            checking = false
                        }
                    } label: {
                        HStack {
                            if checking { ProgressView().tint(Theme.ink) } else { Image(systemName: "arrow.clockwise") }
                            Text(checking ? "Checking the register…" : "Check now").font(.body(15, .medium))
                        }
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(Capsule().fill(Color.white.opacity(0.12)))
                        .overlay(Capsule().stroke(Theme.cardBorder))
                    }
                    .buttonStyle(.plain)
                    .disabled(checking)

                    if let r = lastResult {
                        Text(summary(r)).font(.body(13)).foregroundStyle(Theme.muted)
                    }
                }

                ForEach(store.watches) { w in
                    NavigationLink(value: Route.record(w.serial)) {
                        GlassCard(tint: w.lastChange != nil ? Theme.pending : nil) {
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text(w.mark).font(.display(24)).lineLimit(2)
                                    Spacer()
                                    Image(systemName: "bell.fill").foregroundStyle(Theme.ink).accessibilityHidden(true)
                                }
                                if let b = w.baseline {
                                    Caps(text: b.statusLabel, color: Theme.label(b.bucket), size: 10)
                                }
                                if let change = w.lastChange, let at = w.lastChangeAt {
                                    Text("\(change) (\(at.formatted(.relative(presentation: .named))))")
                                        .font(.body(13)).foregroundStyle(Theme.ink)
                                }
                                Text(["serial \(w.serial)", w.lastChecked.map { "checked \($0.formatted(.relative(presentation: .named)))" }]
                                    .compactMap { $0 }.joined(separator: " · "))
                                    .font(.body(12)).foregroundStyle(Theme.faint)
                            }
                        }
                    }
                    .buttonStyle(.plain)
                    .contextMenu {
                        Button("Stop watching", role: .destructive) { store.unwatch(w.serial) }
                    }
                }
                PillClearance()
            }
            .padding(.horizontal, 16)
        }
        .background(MistBackground(tint: Color(red: 0.2, green: 0.24, blue: 0.33)))
        .toolbar(.hidden, for: .navigationBar)
        .task { await app.refreshNotificationState() }
    }

    private func summary(_ r: WatchMonitor.Result) -> String {
        var s = "Checked \(r.checked) \(r.checked == 1 ? "record" : "records")"
        s += r.changed == 0 ? " — nothing changed." : " — \(r.changed) changed."
        if r.unreachable > 0 { s += " \(r.unreachable) could not be reached and kept their last reading." }
        return s
    }
}

@ViewBuilder func libraryHeader(_ title: String, _ subtitle: String) -> some View {
    VStack(alignment: .leading, spacing: 8) {
        Text("Bird").font(.display(30)).frame(maxWidth: .infinity)
        Text(title).font(.display(44)).padding(.top, 18)
        Text(subtitle).font(.body(14)).foregroundStyle(Theme.muted)
    }
    .padding(.top, 8)
    .padding(.bottom, 8)
}

func emptyCard(_ title: String, _ body: String, icon: String) -> some View {
    GlassCard {
        HStack(alignment: .top, spacing: 12) {
            IconCircle(systemName: icon)
            VStack(alignment: .leading, spacing: 6) {
                Text(title).font(.body(16, .medium))
                Text(body).font(.body(14)).foregroundStyle(Theme.muted)
            }
        }
    }
}
