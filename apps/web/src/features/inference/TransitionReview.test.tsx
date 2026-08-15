import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { TransitionReview } from "./TransitionReview";
it("requires explicit confirmation before a command becomes safe", async () => { const onReview = vi.fn(); render(<TransitionReview transition={{ id: "t1", fromState: "Idle", eventKey: "tx:01", toState: "Ready", evidenceEventIds: ["e1"], confidence: 0.9, status: "proposed", commandHex: "0102" }} onReview={onReview} />); await userEvent.click(screen.getByRole("button", { name: "Confirm behavior" })); expect(onReview).toHaveBeenCalledWith({ status: "confirmed" }); });
