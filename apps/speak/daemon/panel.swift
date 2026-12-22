// the floating pill while x-speak talks: a level meter, volume, speed, pause, stop, stick. never takes focus, floats on
// every space, drags anywhere and remembers where. the meter is the one moving part: the mixer's real level, drawn
// at the display's refresh rate while audio plays and still otherwise — cut `LevelMeter` and `Player.onLevels` to drop it.
import AppKit
import Combine
import SwiftUI

@MainActor
final class PanelModel: ObservableObject {
    @Published var state = PillState()
    // the sentence row's room in the body, set with the window's height: the row's text fades inside it, so the
    // control row never rides a height animation
    @Published var hasLineRoom = false
    @Published var isSticky = UserDefaults.standard.bool(forKey: "panelSticky") {
        didSet { UserDefaults.standard.set(isSticky, forKey: "panelSticky") }
    }
    // read by the meter every frame, never observed: a new reading costs no view update
    let meter: Meter
    // which button the pointer is over; lives here because a plain swiftc build has no SwiftUI @State macro
    @Published var hovered: String?
    // the reading engine's speed, as the player plays it, and that engine: the speed row saves to it
    @Published var speed: Double = 1
    var speedEngine: Engine?
    // the master volume, 0–100
    @Published var volume: Double = 100
    // the settings' waveform, read at each read's show
    @Published var waveform = Waveform.thin
    // where each control sits in the pill, by its name: the hint stands over it
    var frames: [String: ControlSpot] = [:] {
        didSet { if frames != oldValue { onSpots() } }
    }
    var onSpots: () -> Void = {}
    // the volume or speed row, open under the sentence row; its box's text while it is typed in
    @Published var openRow: PillModel.OpenRow.Control?
    @Published var draft = ""
    var onSet: (PillModel.OpenRow.Control, Double, Engine?) -> Void = { _, _, _ in }
    var onRelease: () -> Void = {}

    func value(of control: PillModel.OpenRow.Control) -> Double { control == .volume ? volume : speed }

    func toggle(_ control: PillModel.OpenRow.Control) {
        openRow = openRow == control ? nil : control
        draft = Self.shown(value(of: control), control)
        if openRow == nil { onRelease() }
    }

    func set(_ control: PillModel.OpenRow.Control, _ value: Double) {
        let value = control.clamped(value)
        if control == .volume { volume = value } else { speed = value }
        draft = Self.shown(value, control)
        onSet(control, value, speedEngine)
    }

    // a value saved elsewhere while the pill is up: the next step starts from it
    func saved(_ control: PillModel.OpenRow.Control, _ value: Double) {
        // its own save coming back would wipe a number being typed
        guard value != self.value(of: control) else { return }
        if control == .volume { volume = value } else { speed = value }
        if openRow == control { draft = Self.shown(value, control) }
    }

    static func shown(_ value: Double, _ control: PillModel.OpenRow.Control) -> String {
        control == .volume ? String(format: "%g", (value * 10).rounded() / 10) : String(format: "%.2f", value)
    }
    var speedLabel: String { String(format: "%g×", (speed * 100).rounded() / 100) }

    init(tuning: @escaping @MainActor () -> (glide: Double, flow: Double)) { meter = Meter(tuning: tuning) }

    var onPause: () -> Void = {}
    var onStop: () -> Void = {}
    var onUnstick: () -> Void = {}

    func toggleStick() {
        isSticky.toggle()
        if !isSticky { onUnstick() }
    }
    var onDrag: () -> Void = {}
    var onDragEnd: () -> Void = {}

    func push(_ levels: [Float], spacing: TimeInterval) {
        guard !state.playback.isPaused else { return }
        meter.enqueue(levels, spacing: spacing)
        if !state.hasSignal, levels.contains(where: { $0 > 0.04 }) { state.hasSignal = true }
    }
}

struct PanelView: View {
    // no ✕: the pill goes with its read, on F5, or unpinned (dima, 1 Dec 12:40, his pick d of the A/B sheet); the wave keeps
    // the 176.5 pt it had beside the ✕
    static let width: CGFloat = 328
    static let controlRow: CGFloat = 37
    static let sentenceRow: CGFloat = 27
    static let openRowHeight: CGFloat = 64
    static let chrome = Color(red: 0.15, green: 0.15, blue: 0.16)
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    static func size(hasSentenceRow: Bool, hasOpenRow: Bool = false) -> CGSize {
        CGSize(width: width, height: controlRow + (hasSentenceRow ? sentenceRow : 0) + (hasOpenRow ? openRowHeight : 0))
    }
    @ObservedObject var model: PanelModel

    var body: some View {
        let look = model.state.look
        let hasSentenceRow = model.state.hasSentenceRow
        let hasLineRoom = model.hasLineRoom
        let shape = RoundedRectangle(cornerRadius: hasLineRoom || model.openRow != nil ? 18 : Self.controlRow / 2, style: .continuous)
        VStack(spacing: 0) {
            HStack(spacing: 2) {
                LevelMeter(meter: model.meter, isRunning: look.isMeterRunning, isPaused: model.state.playback.isPaused, style: model.waveform)
                    .frame(maxWidth: .infinity)
                PillButton(model: model, id: "volume", symbol: "speaker.wave.2.fill", label: "volume \(PanelModel.shown(model.volume, .volume))", isOn: model.openRow == .volume) { model.toggle(.volume) }
                PillButton(model: model, id: "speed", text: model.speedLabel, label: "speed \(model.speedLabel)", isOn: model.openRow == .speed) { model.toggle(.speed) }
                Divider().frame(height: 16).overlay(Color.white.opacity(0.14))
                PillButton(
                    model: model,
                    id: "pause",
                    symbol: look.symbol,
                    label: look.label,
                    isDisabled: look.isDisabled,
                    action: model.onPause,
                )
                PillButton(model: model, id: "stop", symbol: "stop.fill", label: "stop F5", action: model.onStop)
                Divider().frame(height: 16).overlay(Color.white.opacity(0.14))
                PillButton(model: model, id: "stick", symbol: "pin.fill", label: model.isSticky ? "let it go after the read" : "stay up after the read", isOn: model.isSticky, isOnFilled: false, action: model.toggleStick)
            }
            .padding(.horizontal, 6)
            .frame(height: Self.controlRow)
            if hasLineRoom {
                Rectangle().fill(Color.white.opacity(0.1)).frame(height: 1)
                // the line fades in and out, never slides, so Reduce Motion keeps it; only its own opacity animates
                SentenceRow(sentence: model.state.sentence, notice: model.state.notice, isPaused: model.state.playback.isPaused)
                    .padding(.horizontal, 12)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .opacity(hasSentenceRow ? 1 : 0)
                    .animation(.easeOut(duration: 0.2), value: hasSentenceRow)
                    .transition(.opacity.animation(.easeOut(duration: 0.2)))
                    .frame(height: Self.sentenceRow - 1)
            }
            if let control = model.openRow {
                Rectangle().fill(Color.white.opacity(0.1)).frame(height: 1)
                OpenRowView(model: model, control: control).frame(height: Self.openRowHeight - 1)
            }
        }
        .frame(width: Self.width, height: Self.size(hasSentenceRow: hasLineRoom, hasOpenRow: model.openRow != nil).height, alignment: .top)
        .coordinateSpace(name: "pill")
        .onPreferenceChange(ControlFrames.self) { frames in model.frames = frames }
        // the tint sits over the glass: a second .background would land behind it and vanish
        // Reduce Transparency: the solid chrome colour, no glass
        .background(ZStack { if reduceTransparency { Self.chrome } else { VisualEffect(); Color.black.opacity(0.55) } })
        .clipShape(shape)
        .overlay(shape.strokeBorder(Color.white.opacity(0.14), lineWidth: 1))
        // the whole pill drags; a button's own click wins over this gesture. isMovableByWindowBackground never
        // fired under SwiftUI (dima's hand test, take 2)
        .contentShape(shape)
        .gesture(DragGesture(minimumDistance: 2).onChanged { _ in model.onDrag() }.onEnded { _ in model.onDragEnd() })
        .onHover { isInside in model.state.pointer(isIn: isInside) }
        .environment(\.colorScheme, .dark)
    }
}

// the sentence in the heard tone, its spoken word on a pad, what is ahead dimmer; a notice in its place says what the
// read did instead, led by its glyph
struct SentenceRow: View {
    static let heard = Color.white.opacity(0.88)
    static let ahead = Color.white.opacity(0.5)
    let sentence: PillModel.Sentence?
    let notice: PillModel.Notice?
    // paused, the whole line takes the wave's grey and the word holds on a grey pad
    let isPaused: Bool

    var body: some View {
        Group {
            if let notice {
                HStack(spacing: 6) {
                    if notice == .codeBlock {
                        Image(systemName: "chevron.left.chevron.right").font(.system(size: 9, weight: .semibold))
                    }
                    Text(notice.line)
                }
                .foregroundStyle(Self.heard)
            } else if let sentence {
                GeometryReader { proxy in
                    let parts = sentence.parts
                    let widths = (heard: Self.width(parts.heard), lit: parts.lit.isEmpty ? 0 : Self.width(parts.lit, bold: true) + 6, ahead: Self.width(parts.ahead))
                    let whole = widths.heard + widths.lit + widths.ahead
                    let room = proxy.size.width
                    let fits = whole <= room
                    // too long: the lit word held in the middle; with no word lit, the line from its start
                    let x = fits ? (room - whole) / 2 : parts.lit.isEmpty ? 0 : room / 2 - widths.heard - widths.lit / 2
                    HStack(spacing: 0) {
                        Text(parts.heard).foregroundStyle(isPaused ? Self.ahead : Self.heard)
                        if !parts.lit.isEmpty {
                            Text(parts.lit)
                                .fontWeight(.semibold)
                                .foregroundStyle(isPaused ? Self.heard : .white)
                                .padding(.horizontal, 3)
                                .background(RoundedRectangle(cornerRadius: 4).fill(isPaused ? Color.white.opacity(0.14) : LevelMeter.accent.opacity(0.42)))
                        }
                        Text(parts.ahead).foregroundStyle(Self.ahead)
                    }
                    .fixedSize()
                    .offset(x: x)
                    .frame(width: room, height: proxy.size.height, alignment: .leading)
                    .clipped()
                    .mask(Self.fade(fits: fits, both: !parts.lit.isEmpty))
                }
            }
        }
        .font(.system(size: 13))
        .lineLimit(1)
    }

    private static func width(_ text: String, bold: Bool = false) -> CGFloat {
        NSAttributedString(string: text, attributes: [.font: NSFont.systemFont(ofSize: 13, weight: bold ? .semibold : .regular)]).size().width
    }

    // a line that fits shows whole; a long one fades at both ends, or at its far end alone while no word is lit
    private static func fade(fits: Bool, both: Bool) -> LinearGradient {
        let edge = fits ? Color.black : Color.clear
        return LinearGradient(stops: [
            .init(color: both ? edge : .black, location: 0), .init(color: .black, location: 0.1),
            .init(color: .black, location: 0.9), .init(color: edge, location: 1),
        ], startPoint: .leading, endPoint: .trailing)
    }
}

// newest level in the centre, older ones moving outward on both sides. a 60 fps timeline while speech with a signal
// plays — measured: +7 % of one core at 60, +11 % at 120, with the eased bars equally smooth to the eye; paused,
// stopped or idle it draws once and holds
struct LevelMeter: View {
    // the one accent (Linear's indigo), on live bars only; at rest the bars are dim dots
    static let accent = Color(red: 0.56, green: 0.58, blue: 1.0)
    let meter: Meter
    let isRunning: Bool
    // paused, the wave keeps its last shape in grey
    let isPaused: Bool
    var style = Waveform.thin

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60, paused: !isRunning)) { context in
            Canvas { canvas, size in
                // the picked style fills the slot from the pill's left side to the volume (dima, 30 Nov: «a wider waveform»)
                let marks = WaveBars.marks(style, meter.frame(at: context.date), width: size.width, height: size.height)
                for mark in marks {
                    let colour = mark.level <= 0.04 ? Color.white.opacity(0.22) : isPaused ? Color.white.opacity(0.45) : Self.accent
                    switch mark.shape {
                    case .rect(let x, let y, let width, let height):
                        canvas.fill(Path(CGRect(x: x, y: y, width: width, height: height)), with: .color(colour))
                    case .dot(let x, let y, let radius):
                        canvas.fill(Path(ellipseIn: CGRect(x: x - radius, y: y - radius, width: radius * 2, height: radius * 2)), with: .color(colour))
                    case .line(let ys):
                        var path = Path()
                        let step = size.width / Double(max(1, ys.count - 1))
                        for (index, y) in ys.enumerated() {
                            let point = CGPoint(x: Double(index) * step, y: y)
                            index == 0 ? path.move(to: point) : path.addLine(to: point)
                        }
                        canvas.stroke(path, with: .color(colour), lineWidth: 1.5)
                    }
                }
            }
        }
        .frame(height: 20)
        .accessibilityHidden(true)
    }
}

struct PillButton: View {
    @ObservedObject var model: PanelModel
    // which control it is, whatever its label says now: the hint follows a label that changes under the pointer
    let id: String
    var symbol = ""
    // a value drawn in place of an icon, the speed's «1.15×»
    var text: String?
    let label: String
    var isOn = false
    // an open row's control wears the accent's circle; the pin's on state is its glyph alone (dima, 30 Nov: «too loud»)
    var isOnFilled = true
    var isDisabled = false
    let action: () -> Void

    private var isHovered: Bool { model.hovered == id }

    var body: some View {
        Button(action: action) {
            Group {
                if let text {
                    Text(text).font(.system(size: 12, weight: .medium)).monospacedDigit().padding(.horizontal, 6)
                } else {
                    Image(systemName: symbol).font(.system(size: 10, weight: .semibold))
                }
            }
                .foregroundStyle(isOn ? LevelMeter.accent : Color.white.opacity(text == nil ? 0.72 : 0.88))
                .frame(minWidth: 24, minHeight: 24)
                .background(Capsule().fill(isOn && isOnFilled ? LevelMeter.accent.opacity(0.28) : Color.white.opacity(isHovered ? 0.12 : 0)))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .background(GeometryReader { proxy in Color.clear.preference(key: ControlFrames.self, value: [id: ControlSpot(frame: proxy.frame(in: .named("pill")), label: label)]) })
        .disabled(isDisabled)
        .opacity(isDisabled ? 0.35 : 1)
        .accessibilityLabel(label)
        .onHover { isHovered in
            model.hovered = isHovered ? id : nil
            if isHovered { NSCursor.pointingHand.push() } else { NSCursor.pop() }
        }
    }
}

// the open row's slider, drawn: AppKit's own greys its fill in a window that is not key, and the pill never is. a
// 4 pt track, the accent up to the value, a white knob; dragged anywhere on it, stepped by VoiceOver like the box's ↑↓
struct PillSlider: View {
    @ObservedObject var model: PanelModel
    let control: PillModel.OpenRow.Control

    var body: some View {
        GeometryReader { proxy in
            let range = control.range, knob: CGFloat = 14
            let share = CGFloat((model.value(of: control) - range.lowerBound) / (range.upperBound - range.lowerBound))
            let travel = proxy.size.width - knob
            ZStack(alignment: .leading) {
                Capsule().fill(Color.white.opacity(0.22)).frame(height: 4)
                Capsule().fill(LevelMeter.accent).frame(width: knob / 2 + travel * share, height: 4)
                Circle().fill(Color.white).frame(width: knob, height: knob).shadow(color: .black.opacity(0.35), radius: 1.5, y: 0.5)
                    .offset(x: travel * share)
            }
            .frame(maxHeight: .infinity)
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 0).onChanged { drag in
                let picked = min(max((drag.location.x - knob / 2) / max(travel, 1), 0), 1)
                model.set(control, range.lowerBound + Double(picked) * (range.upperBound - range.lowerBound))
            })
        }
        .frame(height: 18)
        .accessibilityElement()
        .accessibilityLabel(control.rawValue)
        .accessibilityValue(PanelModel.shown(model.value(of: control), control))
        .accessibilityAdjustableAction { direction in
            model.set(control, control.stepped(model.value(of: control), up: direction == .increment, shift: false, option: false))
        }
    }
}

// an icon, a slider, a number box, then the keys: ↑↓ steps, ⇧ four, ⌥ fine, ⏎ sets the typed value and gives the keyboard
// back to the app in front
struct OpenRowView: View {
    @ObservedObject var model: PanelModel
    let control: PillModel.OpenRow.Control

    var body: some View {
        VStack(spacing: 6) {
            HStack(spacing: 10) {
                Image(systemName: control == .volume ? "speaker.wave.2.fill" : "gauge.with.dots.needle.33percent")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(Color.white.opacity(0.72))
                PillSlider(model: model, control: control)
                TextField("", text: $model.draft)
                    .textFieldStyle(.plain)
                    .font(.system(size: 13, weight: .medium))
                    .monospacedDigit()
                    .multilineTextAlignment(.trailing)
                    .padding(.horizontal, 6)
                    .frame(width: 56, height: 24)
                    .background(RoundedRectangle(cornerRadius: 6).fill(Color.black.opacity(0.35)))
                    .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(LevelMeter.accent.opacity(0.8), lineWidth: 1.5))
                    .accessibilityLabel("\(control.rawValue), type a value and press return")
                    .onKeyPress(keys: [.upArrow, .downArrow]) { press in
                        model.set(control, control.stepped(model.value(of: control), up: press.key == .upArrow, shift: press.modifiers.contains(.shift), option: press.modifiers.contains(.option)))
                        return .handled
                    }
                    .onKeyPress(.escape) {
                        model.toggle(control)
                        return .handled
                    }
                    .onSubmit {
                        if let value = control.typed(model.draft) { model.set(control, value) } else { model.draft = PanelModel.shown(model.value(of: control), control) }
                        model.onRelease()
                    }
            }
            HStack(spacing: 12) {
                ForEach(control.keys, id: \.key) { key in
                    HStack(spacing: 4) {
                        Text(key.key)
                            .font(.system(size: 10, weight: .medium))
                            .padding(.horizontal, 4)
                            .padding(.vertical, 1)
                            .background(RoundedRectangle(cornerRadius: 3).fill(Color.white.opacity(0.12)))
                        Text(key.step).font(.system(size: 11))
                    }
                }
            }
            .foregroundStyle(Color.white.opacity(0.6))
            .accessibilityHidden(true)
        }
        .padding(.horizontal, 12)
    }
}

struct ControlSpot: Equatable {
    let frame: CGRect
    let label: String
}

struct ControlFrames: PreferenceKey {
    static let defaultValue: [String: ControlSpot] = [:]
    static func reduce(value: inout [String: ControlSpot], nextValue: () -> [String: ControlSpot]) { value.merge(nextValue()) { $1 } }
}

// a control's name over it, its key in a chip: «pause ⇧F4», «stop F5»; the same words VoiceOver reads
struct HintView: View {
    let label: String

    var body: some View {
        let words = label.split(separator: " ").map(String.init)
        let key = words.last.flatMap { $0.contains("F") && $0.count <= 3 ? $0 : nil }
        HStack(spacing: 6) {
            Text((key == nil ? words : words.dropLast()).joined(separator: " "))
            if let key {
                Text(key)
                    .font(.system(size: 10, weight: .medium))
                    .padding(.horizontal, 4)
                    .padding(.vertical, 1)
                    .overlay(RoundedRectangle(cornerRadius: 3).strokeBorder(Color.white.opacity(0.3), lineWidth: 1))
            }
        }
        .font(.system(size: 12))
        .foregroundStyle(Color.white.opacity(0.92))
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .background(RoundedRectangle(cornerRadius: 6, style: .continuous).fill(Color(white: 0.11)))
        .overlay(RoundedRectangle(cornerRadius: 6, style: .continuous).strokeBorder(Color.white.opacity(0.14), lineWidth: 1))
        .fixedSize()
        .environment(\.colorScheme, .dark)
    }
}

// the frosted material, following the system appearance
struct VisualEffect: NSViewRepresentable {
    func makeNSView(context: Context) -> NSVisualEffectView {
        let view = NSVisualEffectView()
        view.material = .hudWindow
        view.blendingMode = .behindWindow
        view.state = .active
        return view
    }

    func updateNSView(_ view: NSVisualEffectView, context: Context) {}
}

// a borderless panel takes keys only when it says it can: the number box needs them, and never takes the app in front
// (the FRM-290 spike: a .prohibited app's nonactivating panel keeps the front app and its menu bar)
final class KeyPanel: NSPanel {
    override var canBecomeKey: Bool { true }
}

@MainActor
final class Panel: SpeechPill {
    let model: PanelModel
    private let settings: @MainActor () -> Config
    // the infinite waveform's unsaved glide and flow, in force only while it runs
    private final class Wave { var tuning: (glide: Double, flow: Double)? }
    private let unsaved = Wave()
    private lazy var window: NSPanel = {
        let panel = KeyPanel(
            contentRect: NSRect(origin: .zero, size: PanelView.size(hasSentenceRow: false)),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: true,
        )
        panel.level = .floating
        // shown and hidden as it is: the system's pop on order-front read as a bounce at every F5 (dima, 30 Nov)
        panel.animationBehavior = .none
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        // a click on a button leaves the keyboard where it was; only the row's number box takes it
        panel.becomesKeyOnlyIfNeeded = true
        panel.hidesOnDeactivate = false
        panel.backgroundColor = .clear
        // dark glass in both system themes, the Whispr feel
        panel.appearance = NSAppearance(named: .darkAqua)
        panel.isOpaque = false
        panel.hasShadow = true
        // held to the window's top: in the one frame where the window and the body differ in height, the control row
        // stays put instead of being centred
        panel.contentView = NSHostingView(rootView: PanelView(model: model).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top))
        return panel
    }()
    private var dragStart: (mouse: NSPoint, origin: NSPoint)?
    // how far into the read's sound the listener is, in seconds at 1×: brings up each queued sentence
    var position: () -> Double = { 0 }
    private var sentenceTimer: Timer?
    // the hint over the control under the pointer: its own window above the pill, so it can stand outside the body
    private lazy var hintWindow: NSPanel = {
        let hint = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
        hint.level = .floating
        hint.animationBehavior = .none
        hint.backgroundColor = .clear
        hint.isOpaque = false
        hint.hasShadow = true
        hint.ignoresMouseEvents = true
        return hint
    }()
    private var hovering: AnyCancellable?
    private var opening: AnyCancellable?

    // the keyboard goes back to the app in front: ⏎, esc, the row closed, the pill gone
    private func releaseKeys() {
        guard window.isKeyWindow else { return }
        window.makeFirstResponder(nil)
        window.resignKey()
        NSApp.deactivate()
    }

    init(settings: @escaping @MainActor () -> Config) {
        self.settings = settings
        model = PanelModel(tuning: { [unsaved] in unsaved.tuning ?? (settings().meterGlideMs, settings().meterFlowMs) })
        model.onDrag = { [weak self] in self?.drag() }
        model.onDragEnd = { [weak self] in self?.dragEnded() }
        hovering = model.$hovered.removeDuplicates().receive(on: RunLoop.main).sink { [weak self] id in
            MainActor.assumeIsolated { self?.hover(id) }
        }
        model.onSpots = { [weak self] in
            guard let self, self.hintWindow.isVisible else { return }
            self.showHint(self.model.hovered)
        }
        opening = model.$openRow.removeDuplicates().receive(on: RunLoop.main).sink { [weak self] _ in
            MainActor.assumeIsolated { self?.fitWindow() }
        }
        model.onRelease = { [weak self] in self?.releaseKeys() }
        // with no ✕, unpinning a pill with nothing playing is how it goes away; a read keeps it until its end
        model.onUnstick = { [weak self] in
            if self?.model.state.playback == .idle { self?.leave() }
        }
    }

    // the hint waits the system's tooltip delay, as a tooltip does; leaving the control takes it at once
    private var hintDelay: Timer?
    private func hover(_ id: String?) {
        hintDelay?.invalidate()
        guard id != nil else { return showHint(nil) }
        let delay = UserDefaults.standard.object(forKey: "NSInitialToolTipDelay") as? Double ?? 1000
        hintDelay = Timer.scheduledTimer(withTimeInterval: delay / 1000, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated { self?.showHint(self?.model.hovered) }
        }
    }

    // over the control, inside the pill's width, a few points above its top edge
    private func showHint(_ id: String?) {
        guard let id, window.isVisible, let spot = model.frames[id] else {
            if hintWindow.isVisible { window.removeChildWindow(hintWindow); hintWindow.orderOut(nil) }
            return
        }
        let control = spot.frame
        let view = NSHostingView(rootView: HintView(label: spot.label))
        let size = view.fittingSize
        hintWindow.contentView = view
        let pill = window.frame
        let x = min(max(pill.minX, pill.minX + control.midX - size.width / 2), pill.maxX - size.width)
        hintWindow.setFrame(NSRect(x: x, y: pill.maxY + 6, width: size.width, height: size.height), display: true)
        if !hintWindow.isVisible { window.addChildWindow(hintWindow, ordered: .above) }
    }

    private func drag() {
        let mouse = NSEvent.mouseLocation
        let start = dragStart ?? (mouse, window.frame.origin)
        dragStart = start
        window.setFrameOrigin(NSPoint(x: start.origin.x + mouse.x - start.mouse.x, y: start.origin.y + mouse.y - start.mouse.y))
    }

    // where the pill sits is remembered per display, as an offset inside that display's visible frame
    private func dragEnded() {
        dragStart = nil
        let centre = NSPoint(x: window.frame.midX, y: window.frame.midY)
        guard let screen = NSScreen.screens.first(where: { $0.frame.contains(centre) }) ?? window.screen else { return }
        let top = Self.clampedTop(window.frame.maxY - screen.visibleFrame.minY, in: screen.visibleFrame)
        window.setFrameOrigin(NSPoint(x: Self.clampedLeft(window.frame.minX, width: window.frame.width, top: screen.visibleFrame.minY + top), y: screen.visibleFrame.minY + top - window.frame.height))
        // by its top edge, where the control row sits: a taller or shorter body on the next read leaves the row in place
        var positions = UserDefaults.standard.dictionary(forKey: "panelTops") as? [String: [Double]] ?? [:]
        positions[Self.key(screen)] = [window.frame.minX - screen.visibleFrame.minX, window.frame.maxY - screen.visibleFrame.minY]
        UserDefaults.standard.set(positions, forKey: "panelTops")
    }

    // the screen under the pointer, at its remembered spot or bottom centre above the dock
    private func placeOnPointerScreen() {
        let mouse = NSEvent.mouseLocation
        guard let screen = NSScreen.screens.first(where: { $0.frame.contains(mouse) }) ?? NSScreen.main else { return }
        let area = screen.visibleFrame
        let saved = (UserDefaults.standard.dictionary(forKey: "panelTops") as? [String: [Double]])?[Self.key(screen)]
        let size = window.frame.size
        let spot = saved.map { NSPoint(x: $0[0], y: $0[1]) } ?? NSPoint(x: (area.width - size.width) / 2, y: 24 + PanelView.size(hasSentenceRow: true).height)
        window.setFrameOrigin(NSPoint(
            x: Self.clampedLeft(area.minX + spot.x, width: size.width, top: area.minY + Self.clampedTop(spot.y, in: area)),
            y: area.minY + Self.clampedTop(spot.y, in: area) - size.height,
        ))
    }

    private static func clampedTop(_ top: CGFloat, in area: NSRect) -> CGFloat {
        pillTop(top, visibleHeight: area.height, readingHeight: PanelView.size(hasSentenceRow: true).height)
    }

    // its top edge, where the control row sits, chooses the displays beside it
    private static func clampedLeft(_ left: CGFloat, width: CGFloat, top: CGFloat) -> CGFloat {
        pillLeft(left, width: width, top: top, displays: NSScreen.screens.map { PillDisplay(x: $0.visibleFrame.minX...$0.visibleFrame.maxX, y: $0.visibleFrame.minY...$0.visibleFrame.maxY) })
    }

    private static func key(_ screen: NSScreen) -> String {
        let number = screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID ?? 0
        return CGDisplayCreateUUIDFromDisplayID(number).map { CFUUIDCreateString(nil, $0.takeRetainedValue()) as String } ?? "\(number)"
    }

    func follow(_ playback: Playback) {
        let isNew = playback.read != model.state.playback.read
        model.state.follow(playback)
        if playback == .idle { return leave() }
        guard isNew else { return }
        model.meter.reset()
        endWave()
        model.speedEngine = settings().chain[.en]?.first
        if let lead = model.speedEngine { model.speed = settings()[lead].speed }
        model.volume = settings().volume
        show()
    }

    func settingsChanged(from before: Config) {
        for (control, value) in pillChanges(from: before, to: settings(), engine: model.speedEngine) { model.saved(control, value) }
    }

    func queues(_ text: String, from start: Double) {
        model.state.queue(text, from: start)
        guard sentenceTimer == nil else { return }
        sentenceTimer = Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self else { return }
                let before = self.model.state.sentence
                self.model.state.advance(to: self.position())
                if self.model.state.sentence != before { self.fitWindow() }
            }
        }
    }

    func lights(_ word: PillModel.Word, at start: Double) { model.state.light(word, at: start) }

    func heard(_ engine: Engine) {
        guard model.speedEngine != engine else { return }
        model.speedEngine = engine
        model.speed = settings()[engine].speed
        if model.openRow == .speed { model.draft = PanelModel.shown(model.speed, .speed) }
    }

    func noticed(_ notice: PillModel.Notice) {
        model.state.noticed(notice)
        fitWindow()
    }

    // the body grows and shrinks from its top edge, so the control row stays put; the place is clamped so the line
    // always fits, and only an open slider row past the bottom edge still lifts the whole pill
    private func fitWindow() { Self.fit(window, to: model) }

    static func fit(_ window: NSWindow, to model: PanelModel) {
        let size = PanelView.size(hasSentenceRow: model.state.hasSentenceRow, hasOpenRow: model.openRow != nil)
        if model.hasLineRoom != model.state.hasSentenceRow { model.hasLineRoom = model.state.hasSentenceRow }
        var frame = window.frame
        guard frame.size != size else { return }
        frame.origin.y = frame.maxY - size.height
        frame.size = size
        if let area = window.screen?.visibleFrame, frame.minY < area.minY { frame.origin.y = area.minY }
        // at once: an animated frame lags the rows SwiftUI already drew at the new height, a visible shift; the line's
        // own fade is the motion
        window.setFrame(frame, display: true, animate: false)
        window.invalidateShadow()
    }

    func leave() {
        sentenceTimer?.invalidate()
        sentenceTimer = nil
        endWave()
        model.state.leave()
        model.meter.reset()
        guard model.isSticky else {
            // hidden at its resting size, so the next show draws no row that then closes
            hide()
            return fitWindow()
        }
        // the sentence fades first, then its row closes
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in self?.fitWindow() }
    }

    // every way the pill appears reads the saved waveform: a read, and the infinite waveform with none
    private func show() {
        model.waveform = settings().waveform
        if !window.isVisible { placeOnPointerScreen() }
        window.orderFrontRegardless()
    }

    func hide() {
        showHint(nil)
        model.openRow = nil
        releaseKeys()
        window.orderOut(nil)
        model.meter.reset()
        model.state.hasSignal = false
    }

    // the admin's infinite waveform: speech-shaped levels with no audio, so glide and flow can be tuned by eye with
    // their unsaved values. every call re-arms a 5-minute deadline; an admin tab that vanished cannot leave it running
    private var waveTimer: Timer?
    private var waveDeadline = Date.distantPast

    func wave(on: Bool, glide: Double?, flow: Double?) -> String? {
        guard on else {
            stopWave()
            return nil
        }
        if let refusal = model.state.startWave(isRenewal: glide == nil && flow == nil) { return refusal }
        let now = unsaved.tuning ?? (settings().meterGlideMs, settings().meterFlowMs)
        unsaved.tuning = (glide ?? now.glide, flow ?? now.flow)
        waveDeadline = Date().addingTimeInterval(300)
        guard waveTimer == nil else { return nil }
        show()
        let start = Date()
        waveTimer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self else { return }
                if Date() > self.waveDeadline { return self.stopWave() }
                let t0 = Date().timeIntervalSince(start)
                self.model.push((0..<10).map { Float(speechLevel(at: t0 + Double($0) * 0.01)) }, spacing: 0.01)
            }
        }
        return nil
    }

    private func stopWave() {
        guard waveTimer != nil else { return }
        endWave()
        if model.state.stopWave() { leave() }
    }

    private func endWave() {
        waveTimer?.invalidate()
        waveTimer = nil
        unsaved.tuning = nil
    }

    // what today's pill has of a model: its buttons, its stick, its wave at a standstill
    func show(_ fixture: PillModel) {
        if fixture.isReading {
            showSampleLevels()
            model.state.follow(.reading(1, isPaused: fixture.isPaused))
        }
        model.state.reads(fixture.sentence)
        if let notice = fixture.notice { model.state.noticed(notice) }
        if fixture.openRow?.control == .speed, let speed = fixture.openRow?.value { model.speed = speed }
        if fixture.openRow?.control == .volume, let volume = fixture.openRow?.value { model.volume = volume }
        if let control = fixture.openRow?.control { model.toggle(control) }
        fitWindow()
        show()
        // the hint finds its control once the pill has laid out
        if fixture.hint?.control == .stop { DispatchQueue.main.async { self.model.hovered = "stop"; self.showHint("stop") } }
    }

    private func showSampleLevels() {
        model.meter.show((0..<Meter.reach).map { index in Float(0.85 - Double(index) * 0.055 + 0.12 * sin(Double(index) * 1.9)) })
    }

    func demo() {
        showSampleLevels()
        model.state.showSample()
        show()
    }
}
