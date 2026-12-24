import { createFileRoute } from "@tanstack/react-router";
import { ClaudeReff } from "@/components/claude-reff";

export const Route = createFileRoute("/tools/claude-reff")({
  head: () => ({
    meta: [
      { title: "Claude AI (Live Reff) — Xensyisme" },
      { name: "description", content: "Pantau link referral Claude Pro publik secara real-time di Xensyisme." },
    ],
  }),
  component: ClaudeReff,
});
