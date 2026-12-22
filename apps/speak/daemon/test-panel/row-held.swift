import AppKit
import SwiftUI

// the control row holds still while the line opens, folds and a read starts over a read: an offscreen pill, built and
// fitted as Panel does it, drawn every 16 ms; the ■'s top must stay where it sat before the line opened
@main
enum RowHeld {
    @MainActor static func main() {
        NSApplication.shared.setActivationPolicy(.prohibited)
        let model = PanelModel(tuning: { (40, 40) })
        model.state.follow(.reading(1, isPaused: false))
        let window = KeyPanel(contentRect: NSRect(x: -30000, y: -30000, width: PanelView.size(hasSentenceRow: false).width, height: 37), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        window.animationBehavior = .none
        window.backgroundColor = .clear
        window.isOpaque = false
        window.contentView = NSHostingView(rootView: PanelView(model: model).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top))
        window.orderFrontRegardless()
        let steps: [Int: () -> Void] = [
            5: { model.state.reads(.init(text: "The kettle clicks off and the room is quiet.")); Panel.fit(window, to: model) },
            // a read's end on a stuck pill: the line fades, its row closes 0.2 s later
            30: { model.state.leave(); model.state.follow(.reading(1, isPaused: false)) },
            43: { Panel.fit(window, to: model) },
            50: { model.state.reads(.init(text: "One more line.")); Panel.fit(window, to: model) },
            // a read started over this one: the row stays, empty, until its own sentence
            60: { model.state.follow(.reading(2, isPaused: false)); Panel.fit(window, to: model) },
            70: { model.state.reads(.init(text: "The next read.")); Panel.fit(window, to: model) },
        ]
        var tick = 0, waited = 0
        var rest: Double?
        var moved: [String] = []
        Timer.scheduledTimer(withTimeInterval: 0.016, repeats: true) { timer in
            MainActor.assumeIsolated {
                // the first layout may take longer than a tick on a busy mac
                if rest == nil, waited < 120, rowTop(window, at: model.frames["stop"]?.frame) == nil {
                    waited += 1
                    return
                }
                tick += 1
                steps[tick]?()
                guard tick <= 85, let top = rowTop(window, at: model.frames["stop"]?.frame) else {
                    timer.invalidate()
                    if rest == nil { moved.append("the ■ was never found") }
                    print(moved.isEmpty ? "row-held: the control row held still over \(tick - 1) frames" : "row-held: the control row moved\n" + moved.joined(separator: "\n"))
                    exit(moved.isEmpty ? 0 : 1)
                }
                if rest == nil { rest = top }
                if let rest, abs(top - rest) > 0.5 { moved.append(String(format: "frame %d: ■ top %.1f pt, at rest %.1f", tick, top, rest)) }
            }
        }
        NSApplication.shared.run()
    }

    // the ■'s topmost bright pixel, in points from the window's top
    @MainActor static func rowTop(_ window: NSWindow, at stop: CGRect?) -> Double? {
        guard let stop, let view = window.contentView, let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds) else { return nil }
        view.cacheDisplay(in: view.bounds, to: rep)
        let scale = CGFloat(rep.pixelsWide) / view.bounds.width
        for y in 0..<rep.pixelsHigh {
            for x in Int((stop.midX - 4) * scale)..<Int((stop.midX + 4) * scale) {
                if let c = rep.colorAt(x: x, y: y), c.alphaComponent > 0.5, (c.usingColorSpace(.sRGB)?.brightnessComponent ?? 0) > 0.6 { return Double(CGFloat(y) / scale) }
            }
        }
        return nil
    }
}
