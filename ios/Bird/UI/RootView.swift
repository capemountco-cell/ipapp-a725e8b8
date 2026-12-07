import SwiftUI

enum Route: Hashable {
    case landscape(String)
    case record(String)
}

enum Tab: String, CaseIterable {
    case search, saved, watching

    var title: String { rawValue.capitalized }
    var icon: String {
        switch self {
        case .search: return "magnifyingglass"
        case .saved: return "bookmark"
        case .watching: return "bell"
        }
    }
}

struct RootView: View {
    @Environment(AppModel.self) private var app
    @State private var tab: Tab = .search
    @State private var paths: [Tab: NavigationPath] = [.search: NavigationPath(), .saved: NavigationPath(), .watching: NavigationPath()]

    var body: some View {
        ZStack(alignment: .bottom) {
            ForEach(Tab.allCases, id: \.self) { t in
                NavigationStack(path: binding(t)) {
                    screen(t)
                        .navigationDestination(for: Route.self) { route in
                            switch route {
                            case .landscape(let term): LandscapeView(term: term)
                            case .record(let serial): RecordView(serial: serial)
                            }
                        }
                }
                .opacity(tab == t ? 1 : 0)
                .allowsHitTesting(tab == t)
            }
            TabPill(selection: $tab)
                .padding(.bottom, 8)
        }
        .tint(Theme.ink)
        .onChange(of: app.openSerial) { _, serial in
            // A tapped notification opens the record it is about.
            guard let serial else { return }
            tab = .watching
            paths[.watching]?.append(Route.record(serial))
            app.openSerial = nil
        }
    }

    @ViewBuilder private func screen(_ t: Tab) -> some View {
        switch t {
        case .search: SearchView()
        case .saved: SavedView()
        case .watching: WatchingView()
        }
    }

    private func binding(_ t: Tab) -> Binding<NavigationPath> {
        Binding(get: { paths[t] ?? NavigationPath() }, set: { paths[t] = $0 })
    }
}

/// The glass navigation pill, floating over the content like the reference.
struct TabPill: View {
    @Binding var selection: Tab
    var body: some View {
        HStack(spacing: 4) {
            ForEach(Tab.allCases, id: \.self) { t in
                Button {
                    selection = t
                } label: {
                    VStack(spacing: 3) {
                        Image(systemName: selection == t && t != .search ? "\(t.icon).fill" : t.icon)
                            .font(.system(size: 19))
                        Text(t.title).font(.body(11, selection == t ? .semibold : .regular))
                    }
                    .foregroundStyle(selection == t ? Theme.ink : Theme.ink.opacity(0.6))
                    .frame(width: 84, height: 56)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selection == t ? .isSelected : [])
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .background(Capsule().fill(.ultraThinMaterial))
        .background(Capsule().fill(Color(red: 0.12, green: 0.13, blue: 0.16).opacity(0.7)))
        .overlay(Capsule().stroke(Theme.cardBorder))
        .shadow(color: .black.opacity(0.35), radius: 18, y: 8)
    }
}

/// Space so the last row of a scroll view clears the floating pill.
struct PillClearance: View {
    var body: some View { Color.clear.frame(height: 96) }
}
