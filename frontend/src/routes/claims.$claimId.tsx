import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Lock, SearchX } from "lucide-react";
import { ClaimDetail } from "@/components/claims/ClaimDetail";
import { useApp } from "@/context/AppContext";
import { lookupClaim } from "@/services/api";

export const Route = createFileRoute("/claims/$claimId")({
  head: ({ params }) => ({
    meta: [
      { title: `Claim ${params.claimId} – LaneSure AI` },
      { name: "description", content: `Policy, vehicle, accident, settlement and approval details for motor claim ${params.claimId}.` },
      { property: "og:title", content: `Claim ${params.claimId} – LaneSure AI` },
      { property: "og:description", content: `Policy, vehicle, accident, settlement and approval details for motor claim ${params.claimId}.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ClaimPage,
});

function ClaimPage() {
  const { claimId } = Route.useParams();
  const { user } = useApp();
  const result = lookupClaim(claimId, user);

  if (result.state === "found") return <ClaimDetail claim={result.claim} />;

  const forbidden = result.state === "forbidden";
  const Icon = forbidden ? Lock : SearchX;
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <Icon className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
      <h1 className="mt-4 text-lg font-semibold">{forbidden ? "You don't have access to this claim" : "Claim not found"}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {forbidden
          ? `Claim ${claimId} is not linked to your customer account. Customers can only view their own policies and claims. Switch role in the top bar to see how staff access differs.`
          : `There is no claim with the ID ${claimId} in the prototype data.`}
      </p>
      <Link to="/claims" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to claims
      </Link>
    </div>
  );
}
