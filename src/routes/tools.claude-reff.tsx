import { createFileRoute } from "@tanstack/react-router";
import { ClaudeReff } from "@/components/claude-reff";

export const Route = createFileRoute("/tools/claude-reff")({
  head: () => ({
    meta: [
      { title: "Auto Hash Claude — Xensyisme" },
      { name: "description", content: "AI jalan secara real-time memantau link referral Claude Pro di Xensyisme." },
    ],
  }),
  component: ClaudeReff,
});
