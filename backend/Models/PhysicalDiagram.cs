namespace HomeLabInfo.Api.Models;

/// <summary>
/// A hand-drawn physical layout of the house network (floors, cable runs, hardware).
/// The diagram itself (nodes + edges) is stored as an opaque JSON document owned by the frontend.
/// </summary>
public class PhysicalDiagram
{
    public int Id { get; set; }
    public string Name { get; set; } = "My House";
    public string Data { get; set; } = "{\"nodes\":[],\"edges\":[]}";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
