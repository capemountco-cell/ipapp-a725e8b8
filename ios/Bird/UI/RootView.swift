import SwiftUI

enum Route: Hashable {
    case landscape(String)
    case record(String)
}

enum Tab: Hashable {
    case search, saved, watching
}

/// The stock tab bar and one navigation stack per tab. Nothing floats over the
/// content, so the keyboard, the safe areas and scroll insets all behave.
struct RootView: View {
    @Environment(AppModel.self) private var app
    @State private var tab: Tab = .search
    @State private var searchPath = NavigationPath()
    @State private var savedPath = NavigationPath()
    @State private var watchingPath = NavigationPath()

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack(path: $searchPath) {
                SearchView(path: $searchPath).withRoutes()
            }
            .tabItem { Label("Search", systemImage: "magnifyingglass") }
            .tag(Tab.search)

            NavigationStack(path: $savedPath) {
                SavedView().withRoutes()
            }
            .tabItem { Label("Saved", systemImage: "bookmark") }
            .tag(Tab.saved)

            NavigationStack(path: $watchingPath) {
                WatchingView().withRoutes()
            }
            .tabItem { Label("Watching", systemImage: "bell") }
            .tag(Tab.watching)
        }
        .tint(Theme.accent)
        .toolbarBackground(Theme.ground, for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
        .onChange(of: app.openSerial) { _, serial in
            // A tapped notification opens the record it is about.
            guard let serial else { return }
            tab = .watching
            watchingPath.append(Route.record(serial))
            app.openSerial = nil
        }
    }
}

extension View {
    func withRoutes() -> some View {
        navigationDestination(for: Route.self) { route in
            switch route {
            case .landscape(let term): LandscapeView(term: term)
            case .record(let serial): RecordView(serial: serial)
            }
        }
    }
}
