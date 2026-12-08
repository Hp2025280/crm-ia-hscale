import { redirect } from "next/navigation";
import { Suspense } from "react";

/** Old lead URL (alerts, bookmarks): the lead now opens as a drawer over the pipeline. */
export default function LeadPage({ params }: PageProps<"/leads/[id]">) {
  return (
    <Suspense fallback={null}>
      <Redirect params={params} />
    </Suspense>
  );
}

async function Redirect({ params }: { params: PageProps<"/leads/[id]">["params"] }) {
  const { id } = await params;
  redirect(`/leads?lead=${encodeURIComponent(id)}`);
  return null;
}
