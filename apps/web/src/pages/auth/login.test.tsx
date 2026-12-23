import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { ApiClientError } from "@learnova/api-client";
import type { Me } from "@learnova/shared-types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "@/lib/auth-store";
import { LoginPage } from "./auth-pages";

const teacher = { id: "u1", email: "mehta@learnova.edu", fullName: "Prof. Arjun Mehta", role: "TEACHER" } as Me;

function renderLogin(path = "/login") {
  const router = createMemoryRouter(
    [
      { path: "/login", element: <LoginPage /> },
      { path: "/teacher/dashboard", element: <p>Teacher dashboard</p> },
      { path: "/teacher/grades", element: <p>Teacher grades</p> },
      { path: "/student/grades", element: <p>Student grades</p> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("LoginPage", () => {
  const initial = useAuth.getState();
  const signIn = vi.fn<(email: string, password: string) => Promise<Me>>();

  beforeEach(() => {
    signIn.mockReset();
    useAuth.setState({ user: null, status: "anonymous", signIn });
  });

  afterEach(() => {
    useAuth.setState(initial, true);
  });

  it("validates the form before calling the API", async () => {
    renderLogin();
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Email"), "not-an-email");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("signs in and opens the dashboard for the account's role", async () => {
    signIn.mockResolvedValue(teacher);
    renderLogin();

    await userEvent.type(screen.getByLabelText("Email"), "mehta@learnova.edu");
    await userEvent.type(screen.getByLabelText("Password"), "correct horse battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Teacher dashboard")).toBeInTheDocument();
    expect(signIn).toHaveBeenCalledWith("mehta@learnova.edu", "correct horse battery");
  });

  it("follows ?next only within the account's own role", async () => {
    signIn.mockResolvedValue(teacher);
    renderLogin("/login?next=/teacher/grades");
    await userEvent.type(screen.getByLabelText("Email"), "mehta@learnova.edu");
    await userEvent.type(screen.getByLabelText("Password"), "correct horse battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Teacher grades")).toBeInTheDocument();
  });

  it("ignores ?next pointing at another role's pages", async () => {
    signIn.mockResolvedValue(teacher);
    renderLogin("/login?next=/student/grades");
    await userEvent.type(screen.getByLabelText("Email"), "mehta@learnova.edu");
    await userEvent.type(screen.getByLabelText("Password"), "correct horse battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Teacher dashboard")).toBeInTheDocument();
  });

  it("shows the server's message when sign-in fails", async () => {
    signIn.mockRejectedValue(new ApiClientError("Invalid email or password.", 401, "INVALID_CREDENTIALS"));
    renderLogin();
    await userEvent.type(screen.getByLabelText("Email"), "mehta@learnova.edu");
    await userEvent.type(screen.getByLabelText("Password"), "wrong password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Invalid email or password.")).toBeInTheDocument();
    expect(screen.queryByText("Teacher dashboard")).not.toBeInTheDocument();
  });
});
