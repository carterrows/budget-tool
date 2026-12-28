import { Suspense } from "react";
import { navigation } from "next/cache";
import { redirect } from "next/navigation";
import BudgetApp from "@/components/BudgetApp";
import { getCurrentUser } from "@/lib/auth";

async function BudgetContent() {
  await navigation();
  const user = await getCurrentUser();

  if (!user) {
    redirect("/");
  }

  return <BudgetApp username={user.username} />;
}

export default function BudgetPage() {
  return (
    <main>
      <Suspense
        fallback={
          <p role="status" className="loading">
            Loading budget...
          </p>
        }
      >
        <BudgetContent />
      </Suspense>
    </main>
  );
}
