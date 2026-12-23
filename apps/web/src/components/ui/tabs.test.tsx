import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { TabLinks } from "./tabs";

describe("TabLinks", () => {
  it("marks the active tab and shows counts", () => {
    render(
      <MemoryRouter>
        <TabLinks
          tabs={[
            { label: "Upcoming", href: "?tab=upcoming", active: true, count: 3 },
            { label: "Submitted", href: "?tab=submitted", active: false, count: 0 },
            { label: "Graded", href: "?tab=graded", active: false },
          ]}
        />
      </MemoryRouter>,
    );

    const upcoming = screen.getByRole("link", { name: /Upcoming/ });
    expect(upcoming).toHaveAttribute("aria-current", "page");
    expect(upcoming).toHaveTextContent("3");
    expect(screen.getByRole("link", { name: /Submitted/ })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: /Submitted/ })).toHaveTextContent("0");
    expect(screen.getByRole("link", { name: "Graded" })).toHaveAttribute("href", "/?tab=graded");
  });

  it("scrolls instead of overflowing on narrow screens", () => {
    render(
      <MemoryRouter>
        <TabLinks tabs={[{ label: "All", href: "?", active: true }]} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("navigation", { name: "Tabs" })).toHaveClass("max-w-full", "overflow-x-auto");
  });
});
