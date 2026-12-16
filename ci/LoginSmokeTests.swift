import XCTest
import UIKit

final class LoginSmokeTests: XCTestCase {
    private let nonexistentLogin = "native-smoke-20261216-not-a-user@example.invalid"

    func testNativeHTTPSReachesLoginAPI() async throws {
        let url = URL(string: "https://nguyenron.com/fuehrerschein-backend/api/login.php")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "login": nonexistentLogin, "password": "deliberately-invalid-smoke-password",
            "device_id": "native-smoke-no-real-user", "device_label": "Non-mutating transport test"
        ])
        request.timeoutInterval = 25
        let (data, response) = try await URLSession.shared.data(for: request)
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 401)
        let json = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        XCTAssertEqual(json["success"] as? Bool, false)
    }

    func testCleanLaunchAndDedicatedReviewLogin() throws {
        continueAfterFailure = false
        let credentials = ProcessInfo.processInfo.environment
        let reviewLogin = try XCTUnwrap(credentials["REVIEW_LOGIN"])
        let reviewPassword = try XCTUnwrap(credentials["REVIEW_PASSWORD"])
        XCTAssertEqual(reviewLogin, "apple-review-20261216@nguyenron.com")
        XCTAssertGreaterThanOrEqual(reviewPassword.count, 20)
        let app = XCUIApplication()
        app.launch()
        let login = app.webViews.textFields.firstMatch
        XCTAssertTrue(login.waitForExistence(timeout: 30), "Bundled native app must show login")
        attach(app, "cold-launch-portrait")
        login.tap()
        login.typeText(reviewLogin)
        let password = app.webViews.secureTextFields.firstMatch
        XCTAssertTrue(password.exists)
        password.tap()
        password.typeText(reviewPassword)
        let submit = app.webViews.buttons["Einloggen"]
        XCTAssertTrue(submit.exists)
        submit.tap()
        let learn = app.webViews.buttons.containing(NSPredicate(format: "label CONTAINS[c] %@", "Lernen")).firstMatch
        let received = learn.waitForExistence(timeout: 65)
        attach(app, "dedicated-review-login-result")
        XCTAssertTrue(received, "The dedicated multi-device account must reach the real native app home screen")
        if UIDevice.current.userInterfaceIdiom == .pad {
            XCUIDevice.shared.orientation = .landscapeLeft
            XCTAssertTrue(learn.waitForExistence(timeout: 10))
            attach(app, "ipad-home-landscape")
            XCUIDevice.shared.orientation = .portrait
        }
        let ai = app.webViews.buttons.containing(NSPredicate(format: "label CONTAINS[c] %@", "KI-Lernassistent")).firstMatch
        XCTAssertTrue(ai.waitForExistence(timeout: 25))
        ai.tap()
        let free = app.webViews.staticTexts.containing(NSPredicate(format: "label CONTAINS[c] %@", "KI kostenlos")).firstMatch
        XCTAssertTrue(free.waitForExistence(timeout: 25), "AI quota screen must clearly describe free access")
        attach(app, "free-ai-quota")
    }

    private func attach(_ app: XCUIApplication, _ name: String) {
        let screenshot = XCTAttachment(screenshot: app.screenshot())
        screenshot.name = name
        screenshot.lifetime = .keepAlways
        add(screenshot)
    }
}
