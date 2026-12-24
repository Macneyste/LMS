import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import * as Router from "expo-router";
import type { ConversationSummary, Me, Message, UserSummary } from "@learnova/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ConversationScreen, ConversationsScreen } from "@/screens/messages";

jest.mock("expo-device", () => ({ deviceName: "Test phone" }));

// The first render loads the whole screen and icon set, which can take a while on a cold run.
jest.setTimeout(30_000);

const me = { id: "s1", email: "ananya.sharma@learnova.edu", firstName: "Ananya", lastName: "Sharma", fullName: "Ananya Sharma", role: "STUDENT", timezone: "Asia/Kolkata" } as Me;
const teacher: UserSummary = { id: "t1", firstName: "Arjun", lastName: "Mehta", fullName: "Arjun Mehta", displayName: "Prof. Arjun Mehta", avatarUrl: null, role: "TEACHER" };
const self: UserSummary = { id: "s1", firstName: "Ananya", lastName: "Sharma", fullName: "Ananya Sharma", displayName: "Ananya Sharma", avatarUrl: null, role: "STUDENT" };

const conversation: ConversationSummary = {
  id: "c1",
  type: "DIRECT",
  title: "Prof. Arjun Mehta",
  course: null,
  participants: [teacher],
  participantCount: 2,
  avatarUrl: null,
  lastMessage: { id: "m2", body: "See you in class", createdAt: "2026-12-24T05:00:00.000Z", senderId: "t1", senderName: "Prof. Arjun Mehta", mine: false },
  lastMessageAt: "2026-12-24T05:00:00.000Z",
  unreadCount: 2,
  muted: false,
};

const message = (id: string, body: string, sender: UserSummary, minutes: number): Message => ({
  id,
  conversationId: "c1",
  body,
  deleted: false,
  createdAt: new Date(Date.UTC(2026, 11, 24, 4, minutes)).toISOString(),
  editedAt: null,
  sender,
  mine: sender.id === me.id,
  attachments: [],
  readBy: [],
});

function wrapper({ children }: { children: ReactNode }) {
  // No retries, and no garbage-collection timers left running after a test.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const spies: jest.SpyInstance[] = [];
function stub<K extends keyof typeof api.messages>(name: K, impl: (typeof api.messages)[K]) {
  const spy = jest.spyOn(api.messages, name).mockImplementation(impl as never);
  spies.push(spy);
  return spy;
}

beforeEach(() => {
  useAuth.setState({ user: me, status: "authenticated" });
  (Router.useLocalSearchParams as unknown as jest.Mock | undefined)?.mockReset?.();
});

afterEach(() => {
  for (const s of spies.splice(0)) s.mockRestore();
  useAuth.setState({ user: null, status: "anonymous" });
});

describe("ConversationsScreen", () => {
  it("lists conversations with their unread count", async () => {
    stub("conversations", async () => [conversation]);
    await render(<ConversationsScreen />, { wrapper });

    expect(await screen.findByRole("button", { name: "Prof. Arjun Mehta, 2 unread" })).toBeOnTheScreen();
    expect(screen.getByText("See you in class")).toBeOnTheScreen();
  });

  it("explains an empty inbox", async () => {
    stub("conversations", async () => []);
    await render(<ConversationsScreen />, { wrapper });
    expect(await screen.findByText("No messages yet")).toBeOnTheScreen();
  });
});

describe("ConversationScreen", () => {
  beforeEach(() => {
    jest.spyOn(Router, "useLocalSearchParams").mockReturnValue({ id: "c1" });
  });

  it("shows the thread, marks it read and sends a message", async () => {
    stub("conversations", async () => [conversation]);
    stub("list", async () => ({ messages: [message("m1", "Is the lab due Friday?", self, 0), message("m2", "See you in class", teacher, 5)], hasMore: false, nextBefore: null }));
    const markRead = stub("markRead", async () => ({ read: 1 }));
    const send = stub("send", async (_id, body) => message("m3", body.body, self, 10));

    const user = userEvent.setup();
    await render(<ConversationScreen />, { wrapper });

    expect(await screen.findByText("Is the lab due Friday?")).toBeOnTheScreen();
    expect(screen.getByText("See you in class")).toBeOnTheScreen();
    await waitFor(() => expect(markRead).toHaveBeenCalledWith("c1"));

    const sendButton = screen.getByRole("button", { name: "Send" });
    expect(sendButton).toBeDisabled();
    await user.type(screen.getByLabelText("Message"), "  Thank you!  ");
    await user.press(sendButton);

    await waitFor(() => expect(send).toHaveBeenCalledWith("c1", expect.objectContaining({ body: "Thank you!" })));
    await waitFor(() => expect(screen.getByLabelText("Message")).toHaveDisplayValue(""));
  });

  it("keeps the draft and explains when sending fails", async () => {
    stub("conversations", async () => [conversation]);
    stub("list", async () => ({ messages: [], hasMore: false, nextBefore: null }));
    stub("markRead", async () => ({ read: 0 }));
    stub("send", async () => {
      throw new Error("offline");
    });

    const user = userEvent.setup();
    await render(<ConversationScreen />, { wrapper });
    await user.type(await screen.findByLabelText("Message"), "Hello");
    await user.press(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByRole("alert")).toBeOnTheScreen();
    expect(screen.getByLabelText("Message")).toHaveDisplayValue("Hello");
  });
});
