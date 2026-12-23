import { render, screen, userEvent } from "@testing-library/react-native";
import { Banner, Button, ProgressBar, Segments } from "./ui";

describe("Button", () => {
  it("calls onPress", async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<Button onPress={onPress}>Save</Button>);
    await user.press(screen.getByRole("button", { name: "Save" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is disabled while loading", async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(
      <Button onPress={onPress} loading>
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeDisabled();
    expect(button).toBeBusy();
    await user.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("ProgressBar", () => {
  it("reports a clamped value to assistive technology", async () => {
    await render(<ProgressBar value={130} />);
    expect(screen.getByRole("progressbar")).toHaveAccessibilityValue({ min: 0, max: 100, now: 100 });
  });
});

describe("Segments", () => {
  it("marks the selected tab and reports changes", async () => {
    const onChange = jest.fn();
    const user = userEvent.setup();
    await render(
      <Segments
        value="today"
        onChange={onChange}
        options={[
          { value: "today", label: "Today" },
          { value: "past", label: "Past", count: 4 },
        ]}
      />,
    );
    expect(screen.getByRole("tab", { name: /Today/ })).toBeSelected();
    expect(screen.getByRole("tab", { name: /Past/ })).not.toBeSelected();
    await user.press(screen.getByRole("tab", { name: /Past/ }));
    expect(onChange).toHaveBeenCalledWith("past");
  });
});

describe("Banner", () => {
  it("announces errors as alerts", async () => {
    await render(<Banner state={{ ok: false, message: "Invalid email or password." }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password.");
  });

  it("renders nothing without a message", async () => {
    await render(<Banner state={null} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
