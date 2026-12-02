# v1.0.0.21

✨ New

- **House Layout** (new page, linked from the dashboard): draw how your network is physically built, from the dish on the roof down to each access point.
  - Drag routers, switches, access points, servers and more onto floors and rooms. Add floors one at a time and name them to match your home.
  - Connect them with typed, labelled cables: Ethernet, fiber, coax, Wi-Fi and more.
  - Link a component to a scanned device or VM agent. It then shows the live IP and an ONLINE/OFFLINE badge.
  - Right-click a linked component and choose **Details** to see an agent's CPU, RAM, disk and Docker containers.
  - Save several layouts, and export them as PNG or JSON. Importing a JSON export re-links devices by MAC address.

🐛 Fixed

- The machine running HomeLabInfo now appears in its own network scans, with its hostname and MAC address. Before, it could be missing, because a machine never answers its own ARP scan.
- Dropdown menus were unreadable (light text on a light background) in some browsers.
- With a light operating-system theme, the footer area of every page was white.

🔒 Security

- Updated Next.js to 16.5.0, which fixes several critical advisories in earlier 16.x versions.

💅 Improved

- Buttons now look the same across all pages.
