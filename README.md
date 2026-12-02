# HomeLabInfo

[![GitHub Repository](https://img.shields.io/badge/GitHub-Repository-blue?logo=github)](https://github.com/gregluffy/HomeLabInfo)


HomeLabInfo is a self-hosted, cross-platform network scanner and visualization dashboard designed to help you manage and map your homelab infrastructure.

![Homepage View](assets/homepage-view.png)

It provides an intuitive interface to seamlessly discover devices on your local network, track their online/offline statuses, and persist a visual map of your network topology. Originally inspired by traditional Windows Forms network scanners, this modernized web-based solution brings homelab management into the browser.

### 🌟 Featured On
Featured on XDA Developers! Check out their coverage of HomeLabInfo:
* [This open-source dashboard gave me the unified view of my home lab I needed](https://www.xda-developers.com/open-source-dashboard-gave-me-unified-view-home-lab-needed/)

### Visualizing Your Network
Discovering and managing your devices is easier than ever with our interactive topology and container management views.

| Network Topology | Container Management |
| :---: | :---: |
| ![Network Topology](assets/network-topology-view.png) | ![Containers View](assets/containers-view.png) |

### House Layout
Draw how your network is physically built, from the dish on the roof down to every access point: floors, cable runs and hardware, linked to your real devices with live online/offline status. Right-click a server to see the Docker containers its agent reports.

| House Layout | Agent Details |
| :---: | :---: |
| ![House Layout](assets/house-layout-view.png) | ![Agent Details](assets/house-layout-details.png) |

### Key Features

*   **Instant DHCP Discovery**: Rapidly discover and identify devices the moment they connect and request an IP address, sending a webhook to inform you of new clients on your network — including the manufacturer resolved from the built-in IEEE OUI registry.
*   **Intelligent Network Mapping**: Continuously scan and track your homelab infrastructure online and offline statuses.
*   **Interactive Topology**: View and arrange a visual map of your network structure.
*   **House Layout**: Draw your physical network floor by floor (cables, switches, access points, servers), linked to your scanned devices and agents, with live status, Docker container details and PNG/JSON export.
*   **Container Management**: Manage and monitor your Docker containers across different agents from one central UI.
*   **Optional Authentication**: Protect your dashboard with a username/password login — disabled by default so existing setups are unaffected.
*   **Detailed Documentation**: For full setup and usage instructions, refer to our [User Manual](USER_MANUAL.md).

![Instant DHCP Discovery](assets/dhcp-discovery-settings.png)


## The Approach

As a developer primarily focused on **.NET**, this project is built from the ground up leveraging the power and cross-platform capabilities of **.NET 10**. Through containerization using Docker, HomeLabInfo can be easily deployed across various operating systems and architectures without worrying about environment-specific dependencies.

### Technologies Used

* **Built with:** .NET 10 (ASP.NET Core), Next.js, Docker.
* **Backend**: .NET 10 (ASP.NET Core / Worker Services)
* **Frontend**: Next.js (Modern Web Dashboard)
* **Agent System**: .NET 10 (For remote telemetry gathering)
* **Containerization**: Docker & Docker Compose
* **Database**: SQLite (For persistence)

## Why `network_mode: host` is Required

If you've looked at the `docker-compose.yml` file, you'll notice that the deployment relies on `network_mode: host` (or `network: host` depending on the syntax). 

This is a critical requirement for the network scanning functionality to operate correctly.

By default, Docker isolates containers inside their own virtual bridge network (e.g., `172.17.0.x`). If HomeLabInfo runs on this bridge network, any ARP requests, Ping sweeps, or broadcast packets will be limited to this virtual Docker network, returning no meaningful results about your actual physical (or primary virtual) network.

By setting `network_mode: host`, the Docker container skips the isolated bridge and directly uses the network interfaces of your host machine. This allows the .NET network scanner to:
1. Discover the true subnet range of your network.
2. Send ARP requests and receive replies from physical devices on your LAN.
3. Hear UDP broadcasts (like mDNS/Bonjour) properly.

Without host networking, the scanner simply won't see your homelab.

## Deployment

HomeLabInfo is designed to be deployed using Docker Compose. Depending on your setup, you can run everything on one machine or distribute agents across multiple servers.

### 1. Unified Deployment (Hub + Agent)
Use this if you want to run the dashboard and a local agent on the same machine.

1.  Download [docker-compose.yml](docker-compose.yml).
2.  Edit the environment variables:
    *   `API_URL`: Set this to `http://<your-server-ip>:9622/api`.
    *   `HUB_PUBLIC_KEY`: Keep this as `CHANGE_ME` initially, then update it with the key provided by the dashboard after the first run.
3.  Run the stack:
    ```bash
    docker compose up -d
    ```

### 2. Hub Only (Dashboard & Database)
Use this on your main server to manage multiple remote agents.

1.  Download [docker-compose.hub.yml](docker-compose.hub.yml).
2.  Update the `API_URL` variable.
3.  Run the hub:
    ```bash
    docker compose -f docker-compose.hub.yml up -d
    ```

### 3. Remote Agent Only
Use this on any machine or VM you want to monitor.

1.  Download [docker-compose.agent.yml](docker-compose.agent.yml).
2.  Go to your HomeLabInfo dashboard, add a new agent, and copy the **Public Key**.
3.  Paste the key into the `HUB_PUBLIC_KEY` environment variable.
4.  Run the agent:
    ```bash
    docker compose -f docker-compose.agent.yml up -d
    ```

## Authentication (Optional)

By default, the dashboard is open with no login required — existing deployments are unaffected.

To enable password protection, add two environment variables to your compose file:

```yaml
environment:
  - AUTH_ENABLED=true
  - JWT_SECRET=change-me-to-a-long-random-secret   # keep this private!
```

**First-time setup:** On the first visit after enabling auth, the dashboard will redirect you to a setup page where you create your username and password. Passwords are hashed with PBKDF2-SHA256 (100,000 iterations) and tokens are signed with HMAC-SHA256 (24-hour expiry).

> [!TIP]
> Generate a strong secret with: `openssl rand -base64 32`
>
> If `JWT_SECRET` is omitted while `AUTH_ENABLED=true`, a random secret is generated at startup — tokens will be invalidated on container restart.


## Contributing

Contributions are welcome! As this project is licensed under the GNU GPLv3, any modifications or improvements you contribute must also be released under the same license, ensuring the project remains free and open-source for everyone.

Project conventions for contributors and coding agents are in [AGENTS.md](AGENTS.md); maintainers publish releases as described in [RELEASING.md](RELEASING.md).

## Community & Feedback

HomeLabInfo is built for the community. If you have suggestions, feature requests, or find a bug, please:

- **Open an Issue**: Use the [GitHub Issues](https://github.com/gregluffy/HomeLabInfo/issues) to report problems.
- **Start a Discussion**: Share your setup or ideas in the [Discussions](https://github.com/gregluffy/HomeLabInfo/discussions) tab.
- **Contribute**: Pull requests are welcome! See the [Contributing](#contributing) section for more details.

---

## Security & Disclaimer

> [!CAUTION]
> **HomeLabInfo is designed for use on trusted local networks only.** 
>
> Because this application requires `network_mode: host` to perform network scanning, it has direct access to the host's networking stack. This significantly reduces the isolation typically provided by Docker.
> 
> *   **Do NOT expose this application directly to the internet.**
> *   If you need remote access, use a secure VPN (like WireGuard or Tailscale) **or** enable [authentication](#authentication-optional).
> *   The author provides this software "as is" without any warranties. Users assume all responsibility for any security risks or network issues that may arise from using this tool in their environment.

## License

This project is licensed under the **GNU General Public License v3.0**. See the [LICENSE](LICENSE) file for the full text.


