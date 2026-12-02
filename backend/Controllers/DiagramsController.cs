using System.Text.Json;
using HomeLabInfo.Api.Data;
using HomeLabInfo.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HomeLabInfo.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class DiagramsController : ControllerBase
{
    private const int MaxDataLength = 5 * 1024 * 1024;
    private readonly AppDbContext _context;

    public DiagramsController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> GetDiagrams()
    {
        var diagrams = await _context.PhysicalDiagrams
            .OrderBy(d => d.Id)
            .Select(d => new { d.Id, d.Name, d.CreatedAt, d.UpdatedAt })
            .ToListAsync();
        return Ok(diagrams);
    }

    [HttpGet("{id}")]
    public async Task<IActionResult> GetDiagram(int id)
    {
        var diagram = await _context.PhysicalDiagrams.FindAsync(id);
        if (diagram == null) return NotFound();
        return Ok(ToDto(diagram));
    }

    [HttpPost]
    public async Task<IActionResult> CreateDiagram([FromBody] SaveDiagramDto dto)
    {
        var error = Validate(dto);
        if (error != null) return BadRequest(new { error });

        var diagram = new PhysicalDiagram
        {
            Name = dto.Name!.Trim(),
            Data = dto.Data?.GetRawText() ?? "{\"nodes\":[],\"edges\":[]}",
        };
        _context.PhysicalDiagrams.Add(diagram);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetDiagram), new { id = diagram.Id }, ToDto(diagram));
    }

    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateDiagram(int id, [FromBody] SaveDiagramDto dto)
    {
        var diagram = await _context.PhysicalDiagrams.FindAsync(id);
        if (diagram == null) return NotFound();

        var error = Validate(dto);
        if (error != null) return BadRequest(new { error });

        diagram.Name = dto.Name!.Trim();
        if (dto.Data != null) diagram.Data = dto.Data.Value.GetRawText();
        diagram.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return Ok(ToDto(diagram));
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteDiagram(int id)
    {
        var diagram = await _context.PhysicalDiagrams.FindAsync(id);
        if (diagram == null) return NotFound();
        _context.PhysicalDiagrams.Remove(diagram);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    private static string? Validate(SaveDiagramDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Name)) return "Name is required";
        if (dto.Name.Length > 200) return "Name is too long";
        if (dto.Data is { } data)
        {
            if (data.ValueKind != JsonValueKind.Object) return "Data must be a JSON object";
            if (data.GetRawText().Length > MaxDataLength) return "Diagram is too large";
        }
        return null;
    }

    private static object ToDto(PhysicalDiagram d)
    {
        using var doc = JsonDocument.Parse(d.Data);
        return new { d.Id, d.Name, d.CreatedAt, d.UpdatedAt, Data = doc.RootElement.Clone() };
    }
}

public record SaveDiagramDto(string? Name, JsonElement? Data);
