import { createFileRoute } from "@tanstack/react-router";
import { AssistantWorkspace } from "@/components/assistant/AssistantWorkspace";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Claims Assistant – LaneSure AI" },
      { name: "description", content: "Ask questions about motor claims, policy clauses and payable amounts, and verify every answer against its source evidence." },
      { property: "og:title", content: "Claims Assistant – LaneSure AI" },
      { property: "og:description", content: "Evidence-backed answers for motor insurance claims, with clause references and itemised calculations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AssistantWorkspace,
});
