using HomeLabInfo.Api.Services;

namespace HomeLabInfo.Api.Tests.Services;

public class NetworkScannerServiceTests
{
    [Theory]
    [InlineData("192.168.1.", "192.168.1.")]
    [InlineData("192.168.1", "192.168.1.")]
    [InlineData("192.168.1.0/24", "192.168.1.")]
    [InlineData("192.168.1.42", "192.168.1.")]
    [InlineData(" 10.0.5. ", "10.0.5.")]
    public void NormalizePrefixes_ValidInput_ReturnsSlash24Prefix(string input, string expected)
    {
        Assert.Equal([expected], NetworkScannerService.NormalizePrefixes([input]));
    }

    [Theory]
    [InlineData("10.")]
    [InlineData("192.168.256.")]
    [InlineData("192.168.1 --outfile=/etc/x.")]
    [InlineData("-I eth0.1.2.")]
    [InlineData("a.b.c.")]
    [InlineData("")]
    public void NormalizePrefixes_InvalidInput_IsDropped(string input)
    {
        Assert.Empty(NetworkScannerService.NormalizePrefixes([input]));
    }

    [Fact]
    public void NormalizePrefixes_Duplicates_AreRemoved()
    {
        Assert.Equal(["192.168.1."], NetworkScannerService.NormalizePrefixes(["192.168.1.", "192.168.1.0/24"]));
    }

    // ── Self-detection: the scanning machine never answers its own ARP scan ──

    private static NetworkScannerService.LocalAddress Addr(
        string ip, string mac = "AA:BB:CC:DD:EE:01", bool up = true, bool loopback = false, string nic = "eth0") =>
        new(nic, ip, mac, up, loopback);

    private static readonly IReadOnlySet<string> NoneFound = new HashSet<string>();

    [Fact]
    public void SelectSelfAddresses_AddressInScannedSubnet_IsSelected()
    {
        var result = NetworkScannerService.SelectSelfAddresses([Addr("192.168.2.5")], ["192.168.2."], NoneFound);

        var self = Assert.Single(result);
        Assert.Equal("192.168.2.5", self.IPAddress);
        Assert.Equal("AA:BB:CC:DD:EE:01", self.MacAddress);
    }

    [Fact]
    public void SelectSelfAddresses_AddressOutsideScannedSubnets_IsIgnored()
    {
        // Docker bridges, other NICs and VPNs live in subnets the user did not ask to scan.
        var local = new[] { Addr("172.17.0.1", nic: "docker0"), Addr("10.8.0.2", nic: "tun0"), Addr("192.168.3.5", nic: "eth1") };

        Assert.Empty(NetworkScannerService.SelectSelfAddresses(local, ["192.168.2."], NoneFound));
    }

    [Fact]
    public void SelectSelfAddresses_PrefixMatchesWholeOctets()
    {
        // "192.168.1." must not match 192.168.10.x / 192.168.100.x.
        var local = new[] { Addr("192.168.10.5"), Addr("192.168.100.5"), Addr("192.168.1.5") };

        var self = Assert.Single(NetworkScannerService.SelectSelfAddresses(local, ["192.168.1."], NoneFound));
        Assert.Equal("192.168.1.5", self.IPAddress);
    }

    [Fact]
    public void SelectSelfAddresses_LoopbackAndDownInterfaces_AreIgnored()
    {
        var local = new[]
        {
            Addr("127.0.0.1", loopback: true, nic: "lo"),
            Addr("127.0.1.1", nic: "weird0"),           // loopback range on a non-loopback NIC
            Addr("192.168.2.9", up: false, nic: "eth1"), // interface is down
        };

        Assert.Empty(NetworkScannerService.SelectSelfAddresses(local, ["127.0.0.", "127.0.1.", "192.168.2."], NoneFound));
    }

    [Fact]
    public void SelectSelfAddresses_AlreadyFoundByScan_IsNotDuplicated()
    {
        // The ping sweep (or a Windows/macOS run) can already find this host.
        var found = new HashSet<string> { "192.168.2.5" };

        Assert.Empty(NetworkScannerService.SelectSelfAddresses([Addr("192.168.2.5")], ["192.168.2."], found));
    }

    [Theory]
    [InlineData("192.168.2.0")]
    [InlineData("192.168.2.255")]
    public void SelectSelfAddresses_NetworkOrBroadcastAddress_IsIgnored(string ip)
    {
        Assert.Empty(NetworkScannerService.SelectSelfAddresses([Addr(ip)], ["192.168.2."], NoneFound));
    }

    [Fact]
    public void SelectSelfAddresses_NonIpv4OrGarbage_IsIgnored()
    {
        var local = new[] { Addr("fe80::1"), Addr("not-an-ip"), Addr("") };

        Assert.Empty(NetworkScannerService.SelectSelfAddresses(local, ["192.168.2."], NoneFound));
    }

    [Fact]
    public void SelectSelfAddresses_SameIpOnSeveralInterfaces_ReturnedOnceWithRealMac()
    {
        // e.g. a Proxmox bridge and a macvlan/VIP reporting the same address, one without a MAC.
        var local = new[] { Addr("192.168.2.5", mac: "", nic: "tun-ish"), Addr("192.168.2.5", mac: "BC:24:11:00:00:01", nic: "vmbr0") };

        var self = Assert.Single(NetworkScannerService.SelectSelfAddresses(local, ["192.168.2."], NoneFound));
        Assert.Equal("BC:24:11:00:00:01", self.MacAddress);
        Assert.Equal("vmbr0", self.InterfaceName);
    }

    [Fact]
    public void SelectSelfAddresses_SeveralScannedSubnets_ReturnsOnePerSubnetSortedByIp()
    {
        // A multi-homed server (e.g. LAN + IoT VLAN) shows up in each subnet it is part of.
        var local = new[] { Addr("192.168.20.2", nic: "vlan20"), Addr("192.168.2.5", nic: "eth0"), Addr("172.17.0.1", nic: "docker0") };

        var result = NetworkScannerService.SelectSelfAddresses(local, ["192.168.2.", "192.168.20."], NoneFound);

        Assert.Equal(["192.168.2.5", "192.168.20.2"], result.Select(a => a.IPAddress));
    }

    [Fact]
    public void SelectSelfAddresses_NoPrefixes_SelectsNothing()
    {
        Assert.Empty(NetworkScannerService.SelectSelfAddresses([Addr("192.168.2.5")], [], NoneFound));
    }

    [Fact]
    public void FormatMac_SixBytes_IsUppercaseColonSeparated()
    {
        Assert.Equal("BC:24:11:0A:FF:01", NetworkScannerService.FormatMac([0xBC, 0x24, 0x11, 0x0A, 0xFF, 0x01]));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(new byte[0])]
    [InlineData(new byte[] { 0, 0, 0, 0, 0, 0 })]
    [InlineData(new byte[] { 1, 2, 3, 4 })]
    public void FormatMac_MissingOrInvalid_IsEmpty(byte[]? bytes)
    {
        Assert.Equal(string.Empty, NetworkScannerService.FormatMac(bytes));
    }

    [Fact]
    public void SelectSelfAddresses_RealInterfacesOfThisMachine_NeverIncludeLoopback()
    {
        // Sanity check against the real OS: scanning 127.0.0.x must never report this machine.
        var real = System.Net.NetworkInformation.NetworkInterface.GetAllNetworkInterfaces()
            .SelectMany(n => n.GetIPProperties().UnicastAddresses
                .Where(a => a.Address.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork)
                .Select(a => new NetworkScannerService.LocalAddress(
                    n.Name, a.Address.ToString(), NetworkScannerService.FormatMac(n.GetPhysicalAddress().GetAddressBytes()),
                    n.OperationalStatus != System.Net.NetworkInformation.OperationalStatus.Down,
                    n.NetworkInterfaceType == System.Net.NetworkInformation.NetworkInterfaceType.Loopback)))
            .ToList();

        Assert.Empty(NetworkScannerService.SelectSelfAddresses(real, ["127.0.0."], NoneFound));
    }
}
