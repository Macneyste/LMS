import { render, screen, userEvent } from "@testing-library/react-native";
import { ApiClientError } from "@learnova/api-client";
import type { Me } from "@learnova/shared-types";
import LoginScreen from "../app/(auth)/login";
import { useAuth } from "@/lib/auth";

const student = { id: "u1", email: "ananya.sharma@learnova.edu", firstName: "Ananya", role: "STUDENT" } as Me;

describe("LoginScreen", () => {
  const initial = useAuth.getState();
  const signIn = jest.fn<Promise<Me>, [string, string]>();

  beforeEach(() => {
    signIn.mockReset();
    useAuth.setState({ user: null, status: "anonymous", signIn });
  });

  afterEach(() => {
    useAuth.setState(initial, true);
  });

  it("validates before calling the API", async () => {
    const user = userEvent.setup();
    await render(<LoginScreen />);
    await user.press(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Email is required")).toBeOnTheScreen();
    expect(screen.getByText("Password is required")).toBeOnTheScreen();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("signs in with the entered details", async () => {
    signIn.mockResolvedValue(student);
    const user = userEvent.setup();
    await render(<LoginScreen />);
    await user.type(screen.getByLabelText("Email"), "ananya.sharma@learnova.edu");
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.press(screen.getByRole("button", { name: "Sign in" }));

    expect(signIn).toHaveBeenCalledWith("ananya.sharma@learnova.edu", "correct horse battery");
  });

  it("shows the server's message when sign-in fails", async () => {
    signIn.mockRejectedValue(new ApiClientError("Invalid email or password.", 401, "INVALID_CREDENTIALS"));
    const user = userEvent.setup();
    await render(<LoginScreen />);
    await user.type(screen.getByLabelText("Email"), "ananya.sharma@learnova.edu");
    await user.type(screen.getByLabelText("Password"), "wrong password");
    await user.press(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
  });

  it("explains when the session has ended", async () => {
    useAuth.setState({ status: "expired" });
    await render(<LoginScreen />);
    expect(screen.getByRole("alert")).toHaveTextContent("Your session has ended. Please sign in again.");
  });
});
