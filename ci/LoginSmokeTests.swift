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

    func testCleanLaunchAndInvalidLogin() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let login = app.webViews.textFields.firstMatch
        XCTAssertTrue(login.waitForExistence(timeout: 30), "Bundled native app must show login")
        attach(app, "cold-launch-portrait")
        login.tap()
        login.typeText(nonexistentLogin)
        let password = app.webViews.secureTextFields.firstMatch
        XCTAssertTrue(password.exists)
        password.tap()
        password.typeText("deliberately-invalid-smoke-password")
        let submit = app.webViews.buttons["Einloggen"]
        XCTAssertTrue(submit.exists)
        submit.tap()
        let rejected = app.webViews.staticTexts.containing(NSPredicate(format: "label CONTAINS[c] %@", "Sai tài khoản")).firstMatch
        let received = rejected.waitForExistence(timeout: 65)
        attach(app, "login-response")
        XCTAssertTrue(received, "A nonexistent account must reach the server and show credential rejection; Load failed indicates transport failure")
        if UIDevice.current.userInterfaceIdiom == .pad {
            XCUIDevice.shared.orientation = .landscapeLeft
            XCTAssertTrue(submit.waitForExistence(timeout: 10))
            attach(app, "ipad-landscape")
            XCUIDevice.shared.orientation = .portrait
        }
    }

    private func attach(_ app: XCUIApplication, _ name: String) {
        let screenshot = XCTAttachment(screenshot: app.screenshot())
        screenshot.name = name
        screenshot.lifetime = .keepAlways
        add(screenshot)
    }
}
