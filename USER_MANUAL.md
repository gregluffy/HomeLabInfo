# HomeLabInfo User Manual

Welcome to **HomeLabInfo**, a premium monitoring and management suite for your home lab infrastructure. This guide covers everything from basic network scanning to advanced topology management.

---

## 1. Dashboard Overview
The main dashboard provides a high-level view of your entire infrastructure.
- **VM Cards**: Real-time monitoring of your virtual machines.
- **Resource Metrics**: Visual indicators for CPU, RAM, and Disk usage (requires Agent installation).
- **Status Indicators**: Quickly identify which systems are online or experiencing high load.

---

## 2. Network Scanner
The Network Scanner is the core discovery engine of the application.

### 2.1 Basic Scanning
Enter your network prefix (e.g., `192.168.1.`) and click **Scan**. The app will ping every IP in the range (`.1` to `.254`) and perform a port scan if **Deep Scan** is enabled.

### 2.2 Multi-Subnet Scanning
The scanner supports scanning multiple subnets simultaneously.
- **Format**: Enter comma-separated prefixes: `192.168.1., 192.168.20., 10.0.0.`
- **Persistence**: Your scan ranges are automatically saved to the database. The next time you open the app, your subnets will be pre-filled.

### 2.3 Device Status Logic
- **Online**: Devices that respond to ping or have open ports.
- **Offline**: If a device was previously found but fails to respond during a scan *within its subnet*, it is marked as Offline.
- **Selective Tracking**: Scanning one subnet (e.g., `192.168.1.`) will **not** mark devices in other subnets (e.g., `192.168.20.`) as offline.

### 2.4 Live Polling
The application allows you to monitor network changes in real-time without actively running a scan from the UI.
- **Toggle Live Polling**: Enable the "Live Polling" switch next to the Scan button.
- **Functionality**: When enabled, the dashboard will automatically fetch device updates from the database every 10 seconds.
- **Use Case**: This is particularly useful if you trigger network scans from external applications (like n8n, cron jobs, etc.) and want new devices to appear automatically while keeping the application open.

---

## 3. Instant DHCP Discovery
HomeLabInfo includes a specialized listener that monitors your network for DHCP requests (the signal sent by a device when it first connects).

### 3.1 Real-Time Discovery
When a new device joins your network:
1.  The app captures the DHCP broadcast.
2.  It immediately identifies the device's MAC address, hostname, and current IP.
3.  The manufacturer is looked up from the device's MAC address using the built-in IEEE OUI registry (e.g. "Raspberry Pi", "Espressif"). Phones and tablets using randomized/private MAC addresses are flagged as such instead.
4.  The device is added to your dashboard instantly, even before a full network scan is performed.

Devices that use randomized MAC addresses are recognized across reconnects by their hostname, so they don't pile up as duplicates.

### 3.2 Webhook Notifications
You can configure a Webhook URL in the settings to receive instant alerts (e.g., via Discord, Slack, or Gotify) whenever a new client is discovered via DHCP. This is perfect for monitoring for unauthorized devices or seeing exactly when your servers reboot. Alerts include the hostname, MAC address, manufacturer, IP, and the device's DHCP vendor class (e.g. `android-dhcp-14`) when available.

---

## 4. Network Topology
The Topology View provides a visual "map" of your home lab.

### 4.1 The Main Router
The top-most node represents your network's gateway.
- **Configuration**: By default, the app assumes `192.168.1.1`. To change this, **double-click** the Router node in the Topology View and enter your actual gateway IP.
- **Auto-Discovery**: When you set a Router IP, the app ensures that device is tracked in your database so it never disappears from the map.

### 4.2 Interacting with Nodes
- **Dragging**: You can move any node to organize your map. Positions are **saved automatically** to the database.
- **Double-Click**: 
    - **Devices/Agents**: Rename the device or change its display icon.
    - **Router**: Update the gateway IP address.
- **Visual Cues**: 
    - **Emerald Lines**: Online connections.
    - **Rose Lines/Dashed**: Offline or disconnected devices.
    - **Animations**: Active data flow (animated edges).

### 4.3 Exporting
Click **Export as PNG** in the top-right of the topology view to save a high-resolution snapshot of your network map.

### 4.4 Node Positioning & Auto-Layout

HomeLabInfo stores node positions so your map looks the same every time you open it. Here is exactly how it works:

| Node type | Where the position is stored |
|---|---|
| **Router** | Backend database (settings `RouterPosX` / `RouterPosY`) |
| **Device / Agent** | Backend database (`positionX` / `positionY` columns) |
| **Subnet group nodes** | Browser `localStorage` (`topology-subnet-positions`) |
| **Container nodes** | Browser `localStorage` (`topology-container-positions`) |
| **Viewport** (pan + zoom) | Browser `localStorage` (`topology-viewport`) |

#### Multi-Subnet Auto-Layout
When devices from **more than one subnet** are present (e.g. `192.168.1.x` and `192.168.2.x`), the topology automatically inserts a **Subnet node** (purple) between the router and each group of devices. The auto-layout engine calculates how wide each subnet's device fan needs to be — based on device count — and spaces the subnet nodes accordingly so nothing overlaps.

Devices are arranged in a **grid of up to 6 columns** beneath their subnet node, wrapping to additional rows as needed.

> [!IMPORTANT]
> **Stale positions after switching to multi-subnet** 
> If you previously had a single-subnet setup and devices already have saved positions in the database, those old coordinates will override the new auto-layout when you add a second subnet. You may see nodes clustered or misaligned.

#### How to fully reset all positions

1. Go to the **Network** page.
2. Click the **🗑 Clear All** (trash) button to delete every device record from the database.
3. Run a fresh scan with all your subnet prefixes (e.g. `192.168.1., 192.168.2.`).
4. The topology will re-render with a clean auto-layout — no stale positions remain.
5. *(Optional)* Open your browser DevTools → Application → Local Storage and delete the `topology-subnet-positions` and `topology-container-positions` keys if you also want to reset subnet and container positions.

> [!NOTE]
> Agent nodes are registered separately and are not deleted by "Clear All". If an agent node position is stale, open the **Edit Node** dialog (double-click the agent) and drag it to the desired location — the new position will be saved automatically.

---

## 4b. House Layout (Physical Topology)
The **House Layout** page (dashboard → **House Layout**) is a hand-drawn map of how your network is *physically* built: which floor each device sits on and which cable runs where, from the dish on the roof down to the last access point.

### 4b.1 Drawing
- **Components drawer (left):** drag a component (satellite dish, modem, router, switch, access point, server, NAS, TV, camera…) onto the canvas, or click it to drop it in the middle of the view. Hide or show the drawer with the panel icon.
- **Floors & rooms:** **Add floor** adds one floor on top of the existing ones (*Ground Floor*, then *Floor 1*, *Floor 2*…); rename it to Basement, Attic, Roof or whatever fits your home. **Room / Area** adds a free-form area. Rename and recolor them in the inspector, and resize them by their corners when selected. A component dropped inside a floor belongs to it and moves with it. Deleting a floor keeps its components.
- **Cables:** hover a component to show its four connection dots and drag from one to another. The cable takes the type picked under **New cable type** (Cat5e/6/6a, fiber, coax, dish cable, Wi-Fi, USB, power). Click a cable to change its type or add a label such as "15m through the wall".
- **Notes:** add sticky notes for anything else.
- **Editing:** click an item to edit it in the side panel, or double-click it for a quick-edit dialog with the same fields (`Enter` or `Esc` closes it).
- **Delete:** select an item and press `Delete`/`Backspace`, or use the delete button in the side panel or dialog.

### 4b.2 Linking to real devices
Select a component and choose a scanned device or VM agent under **Real device**. Type to search by name, IP or MAC address, then pick with the mouse or the arrow keys and `Enter`. The component then shows the live IP and a status badge: **ONLINE**, **OFFLINE** (the card also turns red and dashed) or **REMOVED** if the linked device no longer exists.

- Devices take their status from the network scanner.
- VM agents are checked directly every 30 seconds: an agent is online when it answers. Agent-linked components also show how many Docker containers they run.

**Details:** right-click a linked component and choose **Details**. For a VM agent you get CPU, RAM and disk usage plus the list of Docker containers it runs (running first, with a filter for long lists and a **Refresh** button). For a scanned device you get its status, IP, MAC and last-seen time, plus the containers too if an agent runs on that device's IP. The right-click menu also has **Edit** and **Delete**. Components still carrying their generic name take the device's name when linked.

### 4b.3 Saving, exporting & importing
- **Save** (or `Ctrl+S`) stores the layout on the server. The button shows `*` when there are unsaved changes. You can keep several layouts: switch between them in the dropdown, and use **New** / the trash button to create or delete one.
- **PNG** downloads an image of the whole layout.
- **JSON** downloads the layout as data, including a `linkedDevices` list with the hostname, IP and MAC of every linked device.
- **Import** loads a JSON export. Device links are re-matched by MAC address, so an export from another HomeLabInfo instance links to the right devices. Click **Save** afterwards to keep it.

---

## 5. Agents & Containers
To get the most out of HomeLabInfo, you should install the **HomeLabInfo Agent** on your Linux VMs or Servers.

### 5.1 Agent Features
- **Host Metrics**: Detailed RAM and Disk usage reporting.
- **Docker Integration**: The agent automatically discovers running Docker containers and links them to the host VM in the Topology view.
- **Status Monitoring**: Real-time heartbeat to ensure your servers are healthy.

### 5.2 Topology Representation
When an agent is detected:
1. The VM appears as a specialized **Agent Node**.
2. All Docker containers are rendered as child nodes connected to the host VM.
3. Container states (Running/Stopped) are updated in real-time.

---

## 6. Authentication (Optional)

By default the dashboard is open with no login required. You can enable password protection via two environment variables in your Docker Compose file.

### 6.1 Enabling Authentication

Add the following to your `homelabinfo` service environment in your compose file:

```yaml
environment:
  - AUTH_ENABLED=true
  - JWT_SECRET=your-long-random-secret
```

Restart the container after making this change:
```bash
docker compose up -d --force-recreate
```

### 6.2 First-Time Account Setup

On the first visit after enabling auth, if no account exists yet, the dashboard redirects you to a **Create Your Account** page (`/setup`). Enter a username (minimum 3 characters) and a password (minimum 8 characters) to create the admin account.

> [!NOTE]
> Only one account is supported. The setup page is only shown once — after an account is created it is no longer accessible.

### 6.3 Logging In

Once an account exists, the dashboard redirects unauthenticated visitors to the **Sign In** page (`/login`). Enter your username and password to receive a session token valid for **24 hours**.

### 6.4 Signing Out

When auth is enabled, a small user chip is visible in the footer showing your username. Click **Sign out** to clear your session and return to the login page.

### 6.5 Configuration Reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `AUTH_ENABLED` | No | *(disabled)* | Set to `true` to enable the login screen. |
| `JWT_SECRET` | No | auto-generated | Secret used to sign session tokens. **Set this** to keep sessions valid across container restarts. |

Generate a strong secret with:
```bash
openssl rand -base64 32
```

> [!WARNING]
> If `JWT_SECRET` is omitted, a new random secret is generated on every container start — all active sessions are invalidated on restart.

### 6.6 Security Notes

- Passwords are stored as **PBKDF2-SHA256** hashes (100,000 iterations, random salt) — never in plain text.
- Sessions use **JWT tokens** signed with **HMAC-SHA256**.
- Even with auth disabled, HomeLabInfo should only be accessed on a trusted local network or through a VPN. See the [Security & Disclaimer](README.md#security--disclaimer) section in the README.

---

## 7. Technical Settings
- **API URL**: Ensure your frontend is pointed to the correct backend API in your `.env` file (`NEXT_PUBLIC_API_URL`).
- **Persistence**: Most settings (Scan ranges, Router IP, Node positions) are stored in the backend SQL database for cross-device consistency.

---

*Manual Version: 1.0.0.21*  
*Last Updated: October 2026*
