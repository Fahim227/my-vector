import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Banner, StepTracker, type BannerModel } from "@/ui";

const base: BannerModel = {
  tone: "danger",
  title: "T",
  text: "body",
  blocksPrimary: false,
};

describe("StepTracker", () => {
  it("marks the current step and shows the compact text", () => {
    render(
      <StepTracker steps={["Upload", "Choose sketch", "Vector"]} current={1} />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[1]?.getAttribute("aria-current")).toBe("step");
    expect(items[0]?.textContent).toBe("✓Upload");
    expect(items[1]?.textContent).toBe("2Choose sketch");
    expect(screen.getByText("Step 2 of 3")).toBeTruthy();
  });

  it("shows a check for done steps", () => {
    render(<StepTracker steps={["Upload", "Vector"]} current={1} allDone />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]?.textContent).toBe("✓Upload");
    expect(items[1]?.textContent).toBe("✓Vector");
    expect(items[1]?.getAttribute("aria-current")).toBeNull();
  });
});

describe("Banner", () => {
  it("uses role=alert for danger and role=status otherwise", () => {
    const { rerender } = render(<Banner model={base} onDismiss={() => {}} />);
    expect(screen.getByRole("alert")).toBeTruthy();
    rerender(<Banner model={{ ...base, tone: "warn" }} onDismiss={() => {}} />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the countdown and dismisses", async () => {
    const onDismiss = vi.fn();
    render(
      <Banner
        model={{ ...base, tone: "warn" }}
        countdownText="3 h 12 min"
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText("3 h 12 min")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalled();
  });
});
