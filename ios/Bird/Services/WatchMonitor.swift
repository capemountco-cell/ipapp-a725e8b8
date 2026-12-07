import Foundation
import UserNotifications

/// Posts a notification. A protocol so the monitor is tested without a device.
protocol Notifier: Sendable {
    func post(title: String, body: String, serial: String) async
}

struct SystemNotifier: Notifier {
    func post(title: String, body: String, serial: String) async {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.userInfo = ["serial": serial]
        let request = UNNotificationRequest(identifier: "watch-\(serial)-\(Int(Date().timeIntervalSince1970))",
                                            content: content, trigger: nil)
        try? await UNUserNotificationCenter.current().add(request)
    }
}

/// One pass over every watched record: re-ask the register by serial, compare
/// against the stored baseline, notify on a change.
///
/// Two rules carried over from the web app's sweep. No previous state is not a
/// change — the first good reading becomes the baseline silently. And an
/// unreachable register is not a change either: the last baseline stands and
/// nobody is told their mark moved because a request timed out.
@MainActor
struct WatchMonitor {
    var index: MarkIndex
    var notifier: Notifier

    struct Result: Equatable {
        var checked = 0
        var changed = 0
        var unreachable = 0
    }

    @discardableResult
    func checkAll(_ store: Store, now: Date = Date()) async -> Result {
        var result = Result()
        for watch in store.watches {
            let outcome = await index.lookup(watch.serial)
            var next = watch
            next.lastChecked = now
            switch outcome {
            case .found(let record):
                result.checked += 1
                let fingerprint = Fingerprint(record)
                if let baseline = watch.baseline {
                    let changes = baseline.changes(to: fingerprint)
                    if !changes.isEmpty {
                        result.changed += 1
                        next.lastChange = changes.joined(separator: " ")
                        next.lastChangeAt = now
                        await notifier.post(title: watch.mark, body: changes.joined(separator: " "), serial: watch.serial)
                    }
                }
                next.baseline = fingerprint
                if let text = record.text { next.mark = text }
            case .absent, .unavailable:
                result.unreachable += 1
            }
            store.updateWatch(next)
        }
        return result
    }
}
