import XCTest
@testable import Bird

/// Serves captured responses by URL, so every test runs offline against shapes
/// the live services really produce.
struct FixtureHTTP: HTTPClient {
    var routes: [String: (String?, Int)]   // URL substring -> (fixture name, status)
    var fail = false

    func send(_ request: URLRequest) async throws -> (Data, Int) {
        if fail { throw URLError(.notConnectedToInternet) }
        let url = request.url!.absoluteString
        guard let route = routes.first(where: { url.contains($0.key) })?.value else { return (Data("{}".utf8), 404) }
        guard let name = route.0 else { return (Data(), route.1) }
        let status = route.1
        return (try fixture(name), status)
    }
}

func fixture(_ name: String) throws -> Data {
    let bundle = Bundle(for: TermMatchTests.self)
    let url = try XCTUnwrap(bundle.url(forResource: name, withExtension: "json"))
    return try Data(contentsOf: url)
}

final class TermMatchTests: XCTestCase {
    func testPhraseRule() {
        XCTAssertEqual(TermMatcher.match("PIXATE", term: "pixate"), .exact)
        XCTAssertEqual(TermMatcher.match("PIXATE FREESTYLE", term: "pixate"), .contains)
        XCTAssertEqual(TermMatcher.match("PIXATEL", term: "pixate"), .prefix)
        XCTAssertNil(TermMatcher.match("PIRATE", term: "pixate"))
        XCTAssertNil(TermMatcher.match("PILATES", term: "pixate"))
    }

    func testPunctuationIsIgnoredButWordsAreRespected() {
        XCTAssertEqual(TermMatcher.match("BUC-EE'S", term: "buc ees"), .exact)
        XCTAssertNil(TermMatcher.match("HEY CAVIAR", term: "hey you never know"))
        XCTAssertEqual(TermMatcher.match("HEY, YOU NEVER KNOW", term: "Hey you never know"), .exact)
    }
}

final class StatusTests: XCTestCase {
    func testCodesResolveFromTheNumberNotTheWording() {
        XCTAssertEqual(StatusCodes.resolve("733").status, .pending)   // "Fourth Extension — Granted"
        XCTAssertEqual(StatusCodes.resolve("800").status, .registered)
        XCTAssertEqual(StatusCodes.resolve("602").label, "Abandoned — Failure to Respond")
        XCTAssertEqual(StatusCodes.resolve("605").status, .abandoned)
        XCTAssertTrue(StatusCodes.resolve("605").derived)
    }

    func testAnUnknownCodeIsUndeterminedNeverDead() {
        XCTAssertEqual(StatusBucket(StatusCodes.resolve("999").status), .undetermined)
        XCTAssertEqual(StatusBucket(StatusCodes.resolve(nil).status), .undetermined)
    }

    func testStatusPillAddsOnlyWhatIsNew() {
        XCTAssertNil(StatusPill.statusAdds("Registered", pill: "Registered"))
        XCTAssertEqual(StatusPill.statusAdds("Abandoned — Failure to Respond", pill: "Abandoned"), "Failure to Respond")
        XCTAssertEqual(StatusPill.statusAdds("Renewed Post Reg.", pill: "Registered"), "Renewed Post Reg.")
    }
}

final class LandscapeTests: XCTestCase {
    func testPixateMatchesTheWebAppsMeasuredAnswer() async throws {
        let http = FixtureHTTP(routes: ["page=1": ("search-pixate", 200), "page=2": ("search-pixate-p2", 200), "page=3": ("search-pixate-p3", 200)])
        let l = try await MarkIndex(http: http).landscape(for: "Pixate")
        // Four marks, all dead — and the walk stopped at the first page reading the term nowhere.
        XCTAssertEqual(l.marks.count, 4)
        XCTAssertEqual(l.live, 0)
        XCTAssertEqual(l.excluded, 16)
        XCTAssertEqual(l.verdict.count, "4 US marks have this name.")
        XCTAssertEqual(l.verdict.live, "None of them are live.")
        XCTAssertFalse(l.truncated)
    }

    func testBucketsSumToTheCount() async throws {
        let http = FixtureHTTP(routes: ["page=1": ("search-pixate", 200), "page=2": ("search-pixate-p2", 200)])
        let l = try await MarkIndex(http: http).landscape(for: "pixate")
        XCTAssertEqual(StatusBucket.allCases.map(l.count).reduce(0, +), l.marks.count)
    }

    func testNearMissesAreKeptLiveFirstAndUncounted() {
        let records = [
            MarkRecord(serialNumber: "1", wordMark: "PIRATE MIKE'S", statusCode: "700"),
            MarkRecord(serialNumber: "2", wordMark: "PILATES", statusCode: "602"),
            MarkRecord(serialNumber: "3", wordMark: "PIXATE", statusCode: "710"),
        ]
        let l = Landscape(term: "pixate", records: records)
        XCTAssertEqual(l.marks.map(\.serialNumber), ["3"])
        XCTAssertEqual(l.nearMisses.first?.serialNumber, "1")
        XCTAssertEqual(l.excluded, 2)
    }

    func testARepeatedSerialIsOneMark() {
        let r = MarkRecord(serialNumber: "9", wordMark: "PIXATE", statusCode: "700")
        XCTAssertEqual(Landscape(term: "pixate", records: [r, r]).marks.count, 1)
    }

    func testEmptyLandscapeSaysWhatHappened() {
        let l = Landscape(term: "zzqx", records: [MarkRecord(serialNumber: "1", wordMark: "OTHER", statusCode: "700")])
        XCTAssertEqual(l.verdict.count, "No US mark has this name.")
        XCTAssertEqual(l.verdict.live, "The index returned 1 near-miss, uncounted.")
    }

    func testAFailedWalkThrowsRatherThanReportingEmpty() async {
        let index = MarkIndex(http: FixtureHTTP(routes: [:], fail: true))
        do {
            _ = try await index.landscape(for: "pixate")
            XCTFail("expected an error")
        } catch {}
    }
}

final class LookupTests: XCTestCase {
    func testFoundRecordDecodes() async throws {
        let index = MarkIndex(http: FixtureHTTP(routes: ["trademark/88867949": ("mark-88867949", 200)]))
        guard case .found(let r) = await index.lookup("88867949") else { return XCTFail("not found") }
        XCTAssertEqual(r.text, "V")
        XCTAssertEqual(r.ownerName, "Resonant Cavity, LLC")
        XCTAssertNil(r.registration, "0000000 is not a registration number")
        XCTAssertEqual(r.bucket, .inactive)
        XCTAssertEqual(RegisterDate.display(r.filingDate), "10 April 2020")
    }

    func testAbsentIsNotUnavailable() async {
        let absent = MarkIndex(http: FixtureHTTP(routes: ["trademark/": (nil, 404)]))
        let down = MarkIndex(http: FixtureHTTP(routes: [:], fail: true))
        let flaky = MarkIndex(http: FixtureHTTP(routes: ["trademark/": (nil, 502)]))
        let a = await absent.lookup("12345678")
        let b = await down.lookup("12345678")
        let c = await flaky.lookup("12345678")
        XCTAssertEqual(a, .absent)
        XCTAssertEqual(b, .unavailable)
        XCTAssertEqual(c, .unavailable)
    }

    func testStoredCopyMapsTheWebAppsRecord() async throws {
        let cloud = BirdCloud(http: FixtureHTTP(routes: ["prop_mark_records": ("supabase-copy-87392677", 200)]))
        let fetched = await cloud.storedCopy(serial: "87392677")
        let copy = try XCTUnwrap(fetched)
        XCTAssertEqual(copy.record.text, "MANIA")
        XCTAssertEqual(copy.record.statusCode, "602")
        XCTAssertEqual(copy.record.filingDate, "20170330")
        XCTAssertEqual(copy.record.classes, ["009"])
        XCTAssertEqual(Calendar(identifier: .gregorian).component(.year, from: copy.retrievedAt), 2026)
    }
}

final class SearchInputTests: XCTestCase {
    func testReadings() {
        XCTAssertEqual(SearchInput.read("  "), .empty)
        XCTAssertEqual(SearchInput.read("88867949"), .serial("88867949"))
        XCTAssertEqual(SearchInput.read("Instagram"), .term("Instagram", reading: nil))
        if case .term(let t, let r) = SearchInput.read("https://www.buc-ees.com/locations") {
            XCTAssertEqual(t, "buc ees"); XCTAssertNotNil(r)
        } else { XCTFail() }
        if case .term(let t, _) = SearchInput.read("example.co.uk") { XCTAssertEqual(t, "example") } else { XCTFail() }
    }
}

final class FingerprintTests: XCTestCase {
    func testOnlyRealFactsCountAsChange() {
        let before = MarkRecord(serialNumber: "1", wordMark: "X", ownerName: "Apple Inc.", statusCode: "686")
        var after = before
        after.ownerName = "APPLE INC"   // casing and punctuation are not a change
        XCTAssertEqual(Fingerprint(before).changes(to: Fingerprint(after)), [])
        after.statusCode = "700"
        XCTAssertEqual(Fingerprint(before).changes(to: Fingerprint(after)),
                       ["Status moved from Published for Opposition to Registered."])
        after.ownerName = "Someone Else LLC"
        XCTAssertTrue(Fingerprint(before).changes(to: Fingerprint(after)).contains("The recorded owner changed."))
    }
}

@MainActor
final class StoreAndMonitorTests: XCTestCase {
    private func tempStore() -> (Store, URL) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        return (Store(directory: dir), dir)
    }

    func testPersistenceRoundTrips() {
        let (store, dir) = tempStore()
        let r = MarkRecord(serialNumber: "88867949", wordMark: "V", ownerName: "Resonant Cavity, LLC", statusCode: "602")
        store.pushRecent("Pixate")
        store.pushRecent("pixate")
        store.toggleSaved(r)
        store.watch(r)
        let reopened = Store(directory: dir)
        XCTAssertEqual(reopened.recents.map(\.query), ["pixate"])
        XCTAssertEqual(reopened.saved.map(\.serial), ["88867949"])
        XCTAssertEqual(reopened.watches.first?.baseline?.statusCode, "602")
        reopened.toggleSaved(r)
        XCTAssertFalse(reopened.isSaved("88867949"))
    }

    func testLandscapeAttachesToTheRowItCameFrom() {
        let (store, _) = tempStore()
        store.pushRecent("buc-ees.com")
        store.attach(Landscape(term: "buc ees", records: [MarkRecord(serialNumber: "1", wordMark: "BUC-EE'S", statusCode: "700")]))
        XCTAssertEqual(store.recents.first?.marks, 1)
        XCTAssertEqual(store.recents.first?.live, 1)
    }

    actor Recorder: Notifier {
        var posts: [String] = []
        func post(title: String, body: String, serial: String) async { posts.append(body) }
        nonisolated func count() async -> Int { await posts.count }
    }

    func testMonitorNotifiesOnChangeAndStaysQuietWhenUnreachable() async {
        let (store, _) = tempStore()
        // Watched while pending; the register now says abandoned (the fixture).
        store.watch(MarkRecord(serialNumber: "88867949", wordMark: "V", ownerName: "Resonant Cavity, LLC", statusCode: "661"))
        let recorder = Recorder()

        let down = WatchMonitor(index: MarkIndex(http: FixtureHTTP(routes: [:], fail: true)), notifier: recorder)
        let quiet = await down.checkAll(store)
        XCTAssertEqual(quiet.unreachable, 1)
        let afterDown = await recorder.count()
        XCTAssertEqual(afterDown, 0, "a timeout is never news")
        XCTAssertEqual(store.watches.first?.baseline?.statusCode, "661", "the last baseline stands")

        let live = WatchMonitor(index: MarkIndex(http: FixtureHTTP(routes: ["trademark/88867949": ("mark-88867949", 200)])), notifier: recorder)
        let result = await live.checkAll(store)
        XCTAssertEqual(result.changed, 1)
        let afterLive = await recorder.count()
        XCTAssertEqual(afterLive, 1)
        XCTAssertEqual(store.watches.first?.baseline?.statusCode, "602")

        let again = await live.checkAll(store)
        XCTAssertEqual(again.changed, 0, "the same reading twice is one change")
    }
}
