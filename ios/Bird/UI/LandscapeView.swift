import SwiftUI

@MainActor
@Observable
final class LandscapeModel {
    enum State { case loading, loaded(Landscape), failed }
    var state: State = .loading

    func load(_ term: String, index: MarkIndex) async {
        state = .loading
        do { state = .loaded(try await index.landscape(for: term)) }
        // A walk that did not complete is NOT an empty register.
        catch { state = .failed }
    }
}

struct LandscapeView: View {
    let term: String
    @Environment(AppModel.self) private var app
    @Environment(Store.self) private var store
    @State private var model = LandscapeModel()
    @State private var showNotLive = false

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                switch model.state {
                case .loading:
                    loading
                case .failed:
                    failed
                case .loaded(let l):
                    content(l)
                }
                PillClearance()
            }
            .padding(.horizontal, 16)
        }
        .background(MistBackground(tint: Color(red: 0.24, green: 0.29, blue: 0.23)))
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(.hidden, for: .navigationBar)
        .toolbar {
            ToolbarItem(placement: .principal) { Text("Bird").font(.display(24)) }
            ToolbarItem(placement: .topBarTrailing) {
                ShareLink(item: URL(string: "https://ipapp.lovable.app/?q=\(term.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? term)")!) {
                    Image(systemName: "square.and.arrow.up")
                }
                .accessibilityLabel("Share this search")
            }
        }
        .task(id: term) {
            await model.load(term, index: app.index)
            if case .loaded(let l) = model.state { store.attach(l) }
        }
        .refreshable { await model.load(term, index: app.index) }
    }

    private var loading: some View {
        VStack(spacing: 16) {
            ProgressView().tint(Theme.ink)
            Text("Reading the register for “\(term)”…").font(.body(14)).foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 140)
    }

    private var failed: some View {
        GlassCard {
            VStack(alignment: .leading, spacing: 12) {
                Text("The trademark index could not be reached just now").font(.body(16, .medium))
                Text("Nothing was counted, so this is not a finding about “\(term)”. Try again in a moment.")
                    .font(.body(14)).foregroundStyle(Theme.muted)
                Button("Try again") { Task { await model.load(term, index: app.index) } }
                    .font(.body(15, .semibold))
                    .frame(minHeight: 44)
            }
        }
        .padding(.top, 40)
    }

    @ViewBuilder private func content(_ l: Landscape) -> some View {
        VStack(spacing: 0) {
            ArcGauge(value: l.live, total: l.marks.count)
                .frame(width: 300, height: 150)
                .padding(.top, 16)
            Caps(text: "Marks reading “\(term)”", color: Theme.ink.opacity(0.85))
                .padding(.top, -40)
                .multilineTextAlignment(.center)
            Text("\(l.marks.count)")
                .font(.body(72, .light)).monospacedDigit()
                .padding(.top, 8)
            Text(l.verdict.count + " " + l.verdict.live)
                .font(.display(32))
                .multilineTextAlignment(.center)
                .padding(.top, 14)
            Text(l.caveat)
                .font(.body(14)).foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
                .padding(.top, 12)
                .padding(.horizontal, 8)
        }
        .frame(maxWidth: .infinity)

        if !l.marks.isEmpty {
            GlassCard { StatusSplit(landscape: l) }.padding(.top, 28)
        }

        VStack(alignment: .leading, spacing: 12) {
            Caps(text: "Live \(l.live)").padding(.horizontal, 4)
            if l.liveMarks.isEmpty {
                Text("No mark reading this name is live.").font(.body(14)).foregroundStyle(Theme.muted).padding(.horizontal, 4)
            }
            ForEach(l.liveMarks) { m in MarkRowLink(record: m) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 28)

        if !l.notLiveMarks.isEmpty {
            GlassCard(padding: 0) {
                VStack(spacing: 0) {
                    Button { withAnimation(.spring(duration: 0.5)) { showNotLive.toggle() } } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 3) {
                                Text("Not live").font(.body(15, .medium))
                                Text(notLiveSummary(l)).font(.body(12)).foregroundStyle(Theme.muted)
                            }
                            Spacer()
                            Text(showNotLive ? "Hide" : "Show").font(.body(13)).foregroundStyle(Theme.muted)
                            Image(systemName: "chevron.down").rotationEffect(.degrees(showNotLive ? 180 : 0)).foregroundStyle(Theme.muted)
                        }
                        .padding(18)
                        .frame(minHeight: 56)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityHint(showNotLive ? "Hides the marks that are not live" : "Shows the marks that are not live")
                    if showNotLive {
                        Divider().overlay(Theme.hairline)
                        VStack(spacing: 10) { ForEach(l.notLiveMarks) { m in MarkRowLink(record: m) } }
                            .padding(12)
                    }
                }
            }
            .padding(.top, 16)
        }

        if !l.nearMisses.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                Caps(text: "Returned by the index, not counted")
                Text("The index's search is fuzzy. These came back for “\(term)” and do not read it.")
                    .font(.body(13)).foregroundStyle(Theme.muted)
                ForEach(l.nearMisses) { m in MarkRowLink(record: m, compact: true) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 28)
        }
    }

    private func notLiveSummary(_ l: Landscape) -> String {
        [StatusBucket.inactive, .undetermined]
            .compactMap { b in let n = l.count(b); return n > 0 ? "\(n) \(b.label.lowercased())" : nil }
            .joined(separator: " · ")
    }
}

/// One mark as a glass row. It opens the record by serial; a row with no
/// serial opens nothing, because the register takes no other handle.
struct MarkRowLink: View {
    let record: MarkRecord
    var compact = false

    var body: some View {
        if let serial = record.serialNumber {
            NavigationLink(value: Route.record(serial)) { row(chevron: true) }
                .buttonStyle(.plain)
        } else {
            row(chevron: false)
        }
    }

    private func row(chevron: Bool) -> some View {
        let b = record.bucket
        return GlassCard(tint: b == .active ? Theme.registered : b == .pending ? Theme.pending : nil, padding: compact ? 14 : 18) {
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(record.text ?? "Design mark").font(.display(compact ? 20 : 24)).lineLimit(2)
                    Spacer(minLength: 0)
                    if chevron {
                        Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(Theme.muted)
                            .accessibilityHidden(true)
                    }
                }
                Caps(text: record.resolved.status.word, color: Theme.label(b), size: 10)
                Text(subline).font(.body(13)).foregroundStyle(Theme.muted).lineLimit(2)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var subline: String {
        var parts: [String] = []
        if let o = record.ownerName, !o.isEmpty { parts.append(o) }
        if !record.classes.isEmpty { parts.append((record.classes.count == 1 ? "Class " : "Classes ") + record.classes.joined(separator: ", ")) }
        if let s = record.serialNumber { parts.append("serial \(s)") }
        return parts.joined(separator: " · ")
    }
}
