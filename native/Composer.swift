import AppKit
import WebKit

final class Composer: NSObject, WKScriptMessageHandler, NSWindowDelegate, WKNavigationDelegate {
    struct Incoming: Decodable {
        let type: String
        let text: String?
        let replace: Bool?
        let message: String?
    }

    struct Outgoing: Encodable {
        let type: String
        let text: String?
    }

    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 720, height: 460),
                          styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
    let web = WKWebView()
    let sizeFile = CommandLine.arguments.dropFirst().first.flatMap {
        $0.hasPrefix("/") ? URL(fileURLWithPath: $0) : nil
    }
    var ready = false
    var pendingInitial: (text: String, replace: Bool)?

    func show() {
        web.configuration.userContentController.add(self, name: "composer")
        web.navigationDelegate = self
        let file = Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("editor.html")
        web.loadFileURL(file, allowingReadAccessTo: file.deletingLastPathComponent())
        window.title = "优化选中文字"
        window.level = CommandLine.arguments.contains("--normal-window") ? .normal : .floating
        window.minSize = NSSize(width: 420, height: 260)
        window.contentView = web
        if let sizeFile, let data = try? Data(contentsOf: sizeFile),
           let saved = try? JSONDecoder().decode(NSSize.self, from: data),
           let available = NSScreen.main?.visibleFrame.size {
            var frame = window.frame
            frame.size.width = min(available.width, max(window.minSize.width, saved.width))
            frame.size.height = min(available.height, max(window.minSize.height, saved.height))
            window.setFrame(frame, display: false)
        }
        window.center()
        window.delegate = self
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        window.makeFirstResponder(web)
        DispatchQueue.global().async {
            while let line = readLine() {
                guard let message = try? JSONDecoder().decode(Incoming.self, from: Data(line.utf8)) else { continue }
                DispatchQueue.main.async { self.receive(message) }
            }
            DispatchQueue.main.async { exit(0) }
        }
    }

    func receive(_ message: Incoming) {
        switch message.type {
        case "init":
            guard let text = message.text else { return }
            let replace = message.replace ?? false
            if ready {
                loadInitial(text, replace)
            } else {
                pendingInitial = (text, replace)
            }
        case "enhanced":
            guard let text = message.text, ready else { return }
            applyEnhanced(text)
        case "error":
            guard ready else { return }
            showError(message.message ?? "增强失败，请稍后再试。")
        default:
            break
        }
    }

    func windowDidEndLiveResize(_ notification: Notification) {
        saveSize()
    }

    func windowDidResize(_ notification: Notification) {
        if window.isVisible && !window.inLiveResize { saveSize() }
    }

    private func saveSize() {
        guard let sizeFile, let data = try? JSONEncoder().encode(window.frame.size) else { return }
        try? FileManager.default.createDirectory(at: sizeFile.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? data.write(to: sizeFile, options: .atomic)
    }

    private func loadInitial(_ text: String, _ replace: Bool) {
        web.callAsyncJavaScript("loadInitial(text, replace)", arguments: ["text": text, "replace": replace], in: nil, in: .page) { result in
            if case .failure = result { exit(1) }
        }
    }

    private func applyEnhanced(_ text: String) {
        web.callAsyncJavaScript("applyEnhanced(text)", arguments: ["text": text], in: nil, in: .page) { result in
            if case .failure = result { exit(1) }
        }
    }

    private func showError(_ message: String) {
        web.callAsyncJavaScript("showEnhanceError(message)", arguments: ["message": message], in: nil, in: .page)
    }

    private func send(_ message: Outgoing) {
        guard let data = try? JSONEncoder().encode(message) else { return }
        FileHandle.standardOutput.write(data + Data([10]))
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        if let initial = pendingInitial {
            pendingInitial = nil
            loadInitial(initial.text, initial.replace)
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { exit(1) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { exit(1) }
    func windowWillClose(_ notification: Notification) { exit(0) }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }
        switch type {
        case "cancel":
            exit(0)
        case "enhance":
            guard let text = body["text"] as? String,
                  !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
            send(Outgoing(type: "enhance", text: text))
        case "submit":
            guard let text = body["text"] as? String else { return }
            if text.isEmpty { exit(0) }
            window.orderOut(nil)
            NSApp.hide(nil)
            send(Outgoing(type: "result", text: text))
            exit(0)
        default:
            break
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let menu = NSMenu()
menu.addItem(withTitle: "表达优化", action: nil, keyEquivalent: "").submenu = NSMenu()
let edit = NSMenu(title: "编辑")
for (title, action, key) in [("撤销","undo:","z"), ("重做","redo:","Z"), ("剪切","cut:","x"),
                             ("复制","copy:","c"), ("粘贴","paste:","v"), ("全选","selectAll:","a")] {
    edit.addItem(withTitle: title, action: NSSelectorFromString(action), keyEquivalent: key)
}
menu.addItem(withTitle: "编辑", action: nil, keyEquivalent: "").submenu = edit
app.mainMenu = menu
let composer = Composer()
composer.show()
app.run()
