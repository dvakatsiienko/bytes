import AppKit
import Carbon.HIToolbox

@MainActor
final class Grab: SelectionGrab {
    private let copyOnlyApps: () -> Set<String>
    // a ⌘C no copy came for, from an app that hung: it still waits there, so the next press waits for it and sends no other
    private var unheard: (pid: pid_t?, count: Int)?

    init(copyOnlyApps: @escaping () -> Set<String>) { self.copyOnlyApps = copyOnlyApps }

    var app: String? { NSWorkspace.shared.frontmostApplication?.bundleIdentifier }
    var isTrusted: Bool { AXIsProcessTrusted() }

    // the focused element's selected text through accessibility; ⌘C only where an app exposes none. an empty answer
    // from accessibility is trusted as «nothing selected»: the ⌘C fallback waits ~300 ms for a copy that never comes,
    // and that wait was the delay on every pause / resume (dima, 2026-09-29)
    func selection() async -> (text: String?, via: String, marker: String?) {
        let front = NSWorkspace.shared.frontmostApplication, asks = Asks()
        let app = front.map { AXUIElementCreateApplication($0.processIdentifier) }
        if let id = front?.bundleIdentifier, copyOnlyApps().contains(id) {
            // what it says of a selection is wrong; asked only whether it hangs
            if let app { _ = asks.value(of: app, kAXRoleAttribute) }
            return (await copy(isHung: asks.isHung), "⌘C", nil)
        }
        // electron and chromium build their accessibility tree only when asked; the flag is per app and idempotent
        if let app { asks.ask(app) { AXUIElementSetAttributeValue($0, "AXManualAccessibility" as CFString, kCFBooleanTrue) } }
        // the app's own focused element first: electron's system-wide focus query fails (-25204) where the app's answers
        let focused = app.flatMap { asks.value(of: $0, kAXFocusedUIElementAttribute) } ?? asks.value(of: AXUIElementCreateSystemWide(), kAXFocusedUIElementAttribute)
        if let focused, CFGetTypeID(focused) == AXUIElementGetTypeID() {
            let element = focused as! AXUIElement
            var selected: CFTypeRef?
            switch asks.ask(element, { AXUIElementCopyAttributeValue($0, kAXSelectedTextAttribute as CFString, &selected) }) {
            case .success:
                let text = (selected as? String).flatMap { $0.isEmpty ? nil : $0 }
                return (text, "ax", text.flatMap { _ in markerBeforeEnd(of: ElementPlaces(element: element, asks: asks)) })
            // the element keeps selected text and has none right now: nothing is selected, no ⌘C wait
            case .noValue: return (nil, "ax", nil)
            default: break
            }
        }
        return (await copy(isHung: asks.isHung), "⌘C", nil)
    }

    // the clipboard comes back whole, every type of every item, once the copy has been read
    func copy() async -> String? { await copy(isHung: false) }

    // an app that hung hears the ⌘C once it wakes: it is waited for longer, main free, or its copy would stay on the
    // clipboard. with another app in front the next copy may be his own
    private func copy(isHung: Bool) async -> String? {
        let front = NSWorkspace.shared.frontmostApplication?.processIdentifier
        let board = NSPasteboard.general
        let saved = board.pasteboardItems?.map { item in item.types.compactMap { type in item.data(forType: type).map { (type, $0) } } } ?? []
        let before = board.changeCount
        let isSent = isHung && unheard.map { $0 == (front, before) } == true
        unheard = nil
        let source = CGEventSource(stateID: .combinedSessionState)
        for isDown in isSent ? [] : [true, false] {
            let event = CGEvent(keyboardEventSource: source, virtualKey: CGKeyCode(kVK_ANSI_C), keyDown: isDown)
            event?.flags = .maskCommand
            event?.post(tap: .cghidEventTap)
        }
        let ends = ContinuousClock.now + (isHung ? .seconds(5) : .milliseconds(300))
        while board.changeCount == before, .now < ends, !isHung || NSWorkspace.shared.frontmostApplication?.processIdentifier == front { try? await Task.sleep(for: .milliseconds(5)) }
        guard board.changeCount != before else {
            if isHung { unheard = (front, before) }
            return nil
        }
        let text = board.string(forType: .string)
        board.clearContents()
        board.writeObjects(saved.map { pairs in
            let item = NSPasteboardItem()
            for (type, data) in pairs { item.setData(data, forType: type) }
            return item
        })
        return text
    }
}

// what one grab asks of other apps, on main: a second for all of it, where macos waits ~6 s a call for an app that hangs
private final class Asks {
    private let ends = ContinuousClock.now + .seconds(1)
    // an ask took all that was left and got no answer; an app that is only slow, or says no, does not hang
    private(set) var isHung = false

    @discardableResult
    func ask(_ element: AXUIElement, _ call: (AXUIElement) -> AXError) -> AXError {
        let left = (ends - .now) / .seconds(1)
        guard left > 0.01 else { return .cannotComplete }
        AXUIElementSetMessagingTimeout(element, Float(left))
        let answer = call(element)
        if answer == .cannotComplete, ends - .now < .milliseconds(50) { isHung = true }
        return answer
    }

    func value(of element: AXUIElement, _ name: String) -> CFTypeRef? {
        var value: CFTypeRef?
        return ask(element) { AXUIElementCopyAttributeValue($0, name as CFString, &value) } == .success ? value : nil
    }
}

// chromium and webkit alone answer a selection's places, as text markers
private struct ElementPlaces: SelectionPlaces {
    let element: AXUIElement
    let asks: Asks

    func ends() -> (CFTypeRef, CFTypeRef)? {
        guard let range = asks.value(of: element, "AXSelectedTextMarkerRange"), CFGetTypeID(range) == AXTextMarkerRangeGetTypeID() else { return nil }
        return (AXTextMarkerRangeCopyStartMarker(range as! AXTextMarkerRange), AXTextMarkerRangeCopyEndMarker(range as! AXTextMarkerRange))
    }

    func later(_ one: CFTypeRef, _ other: CFTypeRef) -> CFTypeRef? {
        guard let range = answer("AXTextMarkerRangeForUnorderedTextMarkers", [one, other] as CFArray), CFGetTypeID(range) == AXTextMarkerRangeGetTypeID() else { return nil }
        return AXTextMarkerRangeCopyEndMarker(range as! AXTextMarkerRange)
    }

    func before(_ place: CFTypeRef) -> CFTypeRef? { answer("AXPreviousTextMarkerForTextMarker", place) }

    func element(at place: CFTypeRef) -> (role: String?, value: String?)? {
        guard let found = answer("AXUIElementForTextMarker", place), CFGetTypeID(found) == AXUIElementGetTypeID() else { return nil }
        let touched = found as! AXUIElement
        return (asks.value(of: touched, kAXRoleAttribute) as? String, asks.value(of: touched, kAXValueAttribute) as? String)
    }

    private func answer(_ name: String, _ question: CFTypeRef) -> CFTypeRef? {
        var value: CFTypeRef?
        return asks.ask(element) { AXUIElementCopyParameterizedAttributeValue($0, name as CFString, question, &value) } == .success ? value : nil
    }
}
