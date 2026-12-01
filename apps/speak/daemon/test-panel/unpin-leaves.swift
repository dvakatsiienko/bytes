import AppKit

// with no ✕, unpinning is how a pinned pill goes away: idle it leaves at once, over a read it stays until the read ends
@main
enum UnpinLeaves {
    @MainActor static func main() {
        NSApplication.shared.setActivationPolicy(.prohibited)
        UserDefaults.standard.setVolatileDomain(["panelSticky": true], forName: UserDefaults.argumentDomain)
        let isShowing = { NSApplication.shared.windows.contains { $0 is NSPanel && $0.isVisible } }
        var problems: [String] = []
        let idle = Panel(settings: { .fallback })
        idle.show(PillFixture.idleStuck.model)
        if !isShowing() { problems.append("the pinned idle pill never showed") }
        idle.model.toggleStick()
        if isShowing() { problems.append("an idle pill unpinned stays up") }
        let reading = Panel(settings: { .fallback })
        reading.model.isSticky = true
        reading.show(PillFixture.reading.model)
        reading.model.toggleStick()
        if !isShowing() { problems.append("a pill unpinned over a read left before the read ended") }
        print(problems.isEmpty ? "unpin-leaves: idle, an unpinned pill goes; over a read it stays" : "unpin-leaves: " + problems.joined(separator: "; "))
        withExtendedLifetime((idle, reading)) { exit(problems.isEmpty ? 0 : 1) }
    }
}
