import AppKit
import SwiftUI

// the idle pill's controls, offscreen and pinned, drawn once: no ✕, the wave's 176.5 pt kept (his pick d,
// 1 Dec), and the pinned pin calm, its glyph in the accent with no filled circle behind it (dima, 30 Nov: «too loud»)
@main
enum PillControls {
    @MainActor static func main() {
        NSApplication.shared.setActivationPolicy(.prohibited)
        UserDefaults.standard.setVolatileDomain(["panelSticky": true], forName: UserDefaults.argumentDomain)
        let model = PanelModel(tuning: { (40, 40) })
        let window = KeyPanel(contentRect: NSRect(x: -30000, y: -30000, width: PanelView.size(hasSentenceRow: false).width, height: 37), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        window.animationBehavior = .none
        window.backgroundColor = .clear
        window.isOpaque = false
        window.contentView = NSHostingView(rootView: PanelView(model: model).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top))
        window.orderFrontRegardless()
        Timer.scheduledTimer(withTimeInterval: 0.3, repeats: false) { _ in
            MainActor.assumeIsolated {
                let problems = layout(model.frames) + check(window, pin: model.frames["stick"]?.frame)
                print(problems.isEmpty ? "pill-controls: no ✕, the wave's 176.5 pt kept, the pinned pin calm" : "pill-controls: " + problems.joined(separator: "; "))
                exit(problems.isEmpty ? 0 : 1)
            }
        }
        NSApplication.shared.run()
    }

    // the row's 6 pt sides and 2 pt spacing: the wave runs from the left side to the volume
    static func layout(_ frames: [String: ControlSpot]) -> [String] {
        guard let volume = frames["volume"]?.frame else { return ["the volume was never laid out"] }
        var problems: [String] = []
        if frames["close"] != nil { problems.append("a ✕ sits on the pill") }
        if abs(volume.minX - 2 - 6 - 176.5) > 0.5 { problems.append(String(format: "the wave has %.1f pt, not 176.5", volume.minX - 8)) }
        return problems
    }

    @MainActor static func check(_ window: NSWindow, pin: CGRect?) -> [String] {
        guard let pin, let view = window.contentView, let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds) else { return ["the pin was never drawn"] }
        view.cacheDisplay(in: view.bounds, to: rep)
        let scale = CGFloat(rep.pixelsWide) / view.bounds.width
        func color(_ x: CGFloat, _ y: CGFloat) -> NSColor? { rep.colorAt(x: Int(x * scale), y: Int(y * scale))?.usingColorSpace(.sRGB) }
        func isAccent(_ c: NSColor?) -> Bool { guard let c else { return false }; return c.blueComponent - c.redComponent > 0.08 }
        var problems: [String] = []
        // inside the button's 24 pt circle, clear of the 10 pt glyph: the pill's own dark, never the accent's wash
        if isAccent(color(pin.minX + 3, pin.midY)) { problems.append("a filled circle sits behind the pinned pin") }
        let glyph = stride(from: pin.midX - 5, through: pin.midX + 5, by: 0.5).flatMap { x in stride(from: pin.midY - 5, through: pin.midY + 5, by: 0.5).map { (x, $0) } }
        if !glyph.contains(where: { isAccent(color($0.0, $0.1)) && (color($0.0, $0.1)?.brightnessComponent ?? 0) > 0.7 }) { problems.append("the pinned pin's glyph is not the accent") }
        return problems
    }
}
