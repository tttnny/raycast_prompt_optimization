import AppKit

extension AXUIElement {
    func attribute(_ name: String) -> CFTypeRef? {
        var value: CFTypeRef?
        guard AXUIElementCopyAttributeValue(self, name as CFString, &value) == .success else { return nil }
        return value
    }

    func element(_ name: String) -> AXUIElement? {
        guard let value = attribute(name), CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
        return (value as! AXUIElement)
    }

    // The menu title is localized. Identify standard Paste by its unmodified ⌘V.
    func pasteItem(depth: Int = 0) -> AXUIElement? {
        if depth == 3 {
            return attribute("AXMenuItemCmdChar") as? String == "V" &&
                attribute("AXEnabled") as? Bool == true &&
                attribute("AXMenuItemCmdModifiers") as? Int == 0 ? self : nil
        }
        for child in attribute("AXChildren") as? [AXUIElement] ?? [] {
            if let match = child.pasteItem(depth: depth + 1) { return match }
        }
        return nil
    }

    func selectedText(at range: CFRange?) -> String? {
        if let text = attribute("AXSelectedText") as? String, !text.isEmpty { return text }
        // Some editors only expose text through the range-based AX API.
        guard var range, range.location >= 0, range.length > 0,
              let parameter = AXValueCreate(.cfRange, &range) else { return nil }
        var text: CFTypeRef?
        guard AXUIElementCopyParameterizedAttributeValue(
            self, "AXStringForRange" as CFString, parameter, &text
        ) == .success else { return nil }
        return text as? String
    }

    var selectionRange: CFRange? {
        guard let value = attribute("AXSelectedTextRange"), CFGetTypeID(value) == AXValueGetTypeID() else { return nil }
        var range = CFRange()
        guard AXValueGetValue(value as! AXValue, .cfRange, &range) else { return nil }
        return range
    }
}

struct Editor {
    let app: AXUIElement
    let window: AXUIElement?
    let field: AXUIElement

    static func focused() -> Editor? {
        // Non-activating panels such as Notes can own keyboard focus while
        // NSWorkspace still identifies the app behind the panel.
        if let raycast = NSRunningApplication.runningApplications(withBundleIdentifier: "com.raycast.macos").first {
            let panel = AXUIElementCreateApplication(raycast.processIdentifier)
            if panel.attribute("AXFrontmost") as? Bool == true { return focused(in: panel) }
        }
        if let app = AXUIElementCreateSystemWide().element("AXFocusedApplication") {
            return focused(in: app)
        }
        guard let active = NSWorkspace.shared.frontmostApplication else { return nil }
        return focused(in: AXUIElementCreateApplication(active.processIdentifier))
    }

    static func focused(in app: AXUIElement) -> Editor? {
        guard app.attribute("AXFrontmost") as? Bool == true,
              let field = app.element("AXFocusedUIElement"),
              field.attribute("AXSubrole") as? String != "AXSecureTextField"
        else { return nil }
        return Editor(app: app, window: app.element("AXFocusedWindow"), field: field)
    }

    func stillSelected(_ text: String, at range: CFRange) -> Bool {
        guard let current = Editor.focused(), CFEqual(app, current.app),
              let window, let currentWindow = current.window, CFEqual(window, currentWindow),
              CFEqual(field, current.field), let now = field.selectionRange,
              now.location == range.location, now.length == range.length,
              let selected = field.selectedText(at: now)
        else { return false }
        return selected.utf8.elementsEqual(text.utf8)
    }
}

func reply(_ data: [String: String]) {
    FileHandle.standardOutput.write(try! JSONEncoder().encode(data) + Data([10]))
}

func run() {
    guard AXIsProcessTrusted() else { return reply(["status": "unavailable"]) }
    guard let editor = Editor.focused() else { return reply(["status": "empty"]) }
    let field = editor.field
    let range = field.selectionRange
    guard range?.length != 0, let text = field.selectedText(at: range),
          !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    else { return reply(["status": "empty"]) }

    // Keep the original AX handles alive across the model request.
    reply(["status": "selected", "text": text])
    guard let line = readLine(), let output = try? JSONDecoder().decode(String.self, from: Data(line.utf8)),
          !output.isEmpty else { return }

    // macOS restores focus asynchronously after the composer exits.
    if CommandLine.arguments.contains("--editor") {
        for _ in 0..<25 {
            if let current = Editor.focused(), CFEqual(current.app, editor.app) { break }
            usleep(20000)
        }
    }

    // Some apps expose selected text without a range. Allow copying only.
    guard let range, range.location >= 0, range.length > 0, editor.window != nil,
          let paste = editor.app.element("AXMenuBar")?.pasteItem()
    else { return reply(["status": "unsupported"]) }
    guard editor.stillSelected(text, at: range) else { return reply(["status": "changed"]) }

    // AXSelectedText writes may silently fail in WebKit. Use the app's own Paste.
    guard NSPasteboard.general.string(forType: .string) == output,
          AXUIElementPerformAction(paste, "AXPress" as CFString) == .success
    else { return reply(["status": "failed"]) }
    for _ in 0..<20 {
        usleep(20000)
        if field.selectionRange?.length == 0 { return reply(["status": "replaced"]) }
    }
    reply(["status": "failed"])
}
run()
