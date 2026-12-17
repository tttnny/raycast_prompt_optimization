import AppKit
import WebKit

final class Composer: NSObject, WKScriptMessageHandler, NSWindowDelegate, WKNavigationDelegate {
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 720, height: 460),
                          styleMask: [.titled, .closable, .resizable], backing: .buffered, defer: false)
    let web = WKWebView()
    let sizeFile = CommandLine.arguments.dropFirst().first.flatMap {
        $0.hasPrefix("/") ? URL(fileURLWithPath: $0) : nil
    }
    var ready = false
    var output: String?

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
            guard let line = readLine(), let value = try? JSONDecoder().decode(String.self, from: Data(line.utf8))
            else { exit(1) }
            DispatchQueue.main.async {
                self.output = value
                self.populate()
            }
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

    func populate() {
        guard ready, let output else { return }
        web.callAsyncJavaScript("loadResult(text)", arguments: ["text": output], in: nil, in: .page) { result in
            if case .failure = result { exit(1) }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        populate()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { exit(1) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { exit(1) }
    func windowWillClose(_ notification: Notification) { exit(0) }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let text = message.body as? String else { return }
        if text.isEmpty { exit(0) }
        window.orderOut(nil)
        NSApp.hide(nil)
        FileHandle.standardOutput.write(try! JSONEncoder().encode(text))
        exit(0)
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
