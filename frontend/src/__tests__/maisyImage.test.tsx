import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MaisyImage } from "../components/MaisyImage";

describe("MaisyImage", () => {
  it("shows the built-in Maisy when her picture cannot load (no signal)", () => {
    const { rerender } = render(<MaisyImage src="/assets/maisy/maisy-rain.png" alt="Maisy" />);
    const img = screen.getByAltText("Maisy");
    expect(img).toHaveAttribute("src", "/assets/maisy/maisy-rain.png");

    fireEvent.error(img);
    expect(img.getAttribute("src")).toMatch(/^data:image\/png;base64,/);

    // A new mood gets a fresh try instead of staying on the built-in picture.
    rerender(<MaisyImage src="/assets/maisy/maisy-happy.png" alt="Maisy" />);
    expect(screen.getByAltText("Maisy")).toHaveAttribute("src", "/assets/maisy/maisy-happy.png");
  });
});
