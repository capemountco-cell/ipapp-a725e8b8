import SwiftUI
import UIKit
import BackgroundTasks
import UserNotifications

@main
struct BirdApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @State private var app = AppModel.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(app)
                .environment(app.store)
                .preferredColorScheme(.dark)
        }
    }
}

/// Shared services. One index client, one cloud client, one store.
@MainActor
@Observable
final class AppModel {
    static let shared = AppModel()

    let store = Store()
    let index = MarkIndex(http: URLSessionHTTP())
    let cloud = BirdCloud(http: URLSessionHTTP())
    var notificationsAllowed: Bool?
    var openSerial: String?

    func refreshNotificationState() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: notificationsAllowed = true
        case .denied: notificationsAllowed = false
        default: notificationsAllowed = nil
        }
    }

    /// Asked when somebody first watches a record — the moment the permission
    /// has an obvious reason — rather than on launch.
    func requestNotifications() async {
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        notificationsAllowed = granted
        if granted {
            UIApplication.shared.registerForRemoteNotifications()
            BackgroundRefresh.schedule()
        }
    }

    func checkWatches() async -> WatchMonitor.Result {
        await WatchMonitor(index: index, notifier: SystemNotifier()).checkAll(store)
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        BackgroundRefresh.register()
        BackgroundRefresh.schedule()
        Task { @MainActor in
            await AppModel.shared.refreshNotificationState()
            if AppModel.shared.notificationsAllowed == true { application.registerForRemoteNotifications() }
        }
        return true
    }

    /// Remote push needs an APNs entitlement that only a paid developer
    /// signature carries. Registration is attempted so a properly signed build
    /// gets a token; on a sideloaded build it fails quietly and the background
    /// check below delivers the notifications instead.
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        UserDefaults.standard.set(token, forKey: "apnsToken")
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        UserDefaults.standard.removeObject(forKey: "apnsToken")
    }

    /// A remote wake carries no payload worth reading — it means "check".
    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any]) async -> UIBackgroundFetchResult {
        let result = await AppModel.shared.checkWatches()
        return result.changed > 0 ? .newData : .noData
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound, .list]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        if let serial = response.notification.request.content.userInfo["serial"] as? String {
            await MainActor.run { AppModel.shared.openSerial = serial }
        }
    }
}

/// iOS decides when a refresh actually runs (typically a few times a day for
/// an app in use); Bird asks for one every few hours and re-schedules each time.
enum BackgroundRefresh {
    static let identifier = "co.capemount.bird.refresh"

    static func register() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: nil) { task in
            guard let task = task as? BGAppRefreshTask else { return }
            schedule()
            let work = Task { @MainActor in
                let result = await AppModel.shared.checkWatches()
                task.setTaskCompleted(success: result.unreachable == 0)
            }
            task.expirationHandler = { work.cancel() }
        }
    }

    static func schedule() {
        let request = BGAppRefreshTaskRequest(identifier: identifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 3 * 60 * 60)
        try? BGTaskScheduler.shared.submit(request)
    }
}
