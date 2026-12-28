import { Suspense } from "react";
import { navigation } from "next/cache";
import { redirect } from "next/navigation";
import PlansManager from "@/components/PlansManager";
import { getCurrentUser } from "@/lib/auth";

async function PlansContent() {
  await navigation();
  const user = await getCurrentUser();

  if (!user) {
    redirect("/");
  }

  return <PlansManager username={user.username} />;
}

export default function PlansPage() {
  return (
    <main>
      <Suspense
        fallback={
          <p role="status" className="loading">
            Loading plans...
          </p>
        }
      >
        <PlansContent />
      </Suspense>
    </main>
  );
}
