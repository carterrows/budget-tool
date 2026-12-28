import { Suspense } from "react";
import { navigation } from "next/cache";
import { redirect } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import { getCurrentUser, isDevLoginEnabled } from "@/lib/auth";

async function LoginContent() {
  await navigation();
  const user = await getCurrentUser();

  if (user) {
    redirect("/budget");
  }

  return (
    <LoginForm
      allowSignup={process.env.ALLOW_SIGNUP === "true"}
      allowDevLogin={isDevLoginEnabled()}
    />
  );
}

export default function HomePage() {
  return (
    <main>
      <Suspense
        fallback={
          <p role="status" className="loading">
            Loading sign in...
          </p>
        }
      >
        <LoginContent />
      </Suspense>
    </main>
  );
}
