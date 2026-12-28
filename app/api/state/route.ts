import { snapshot } from "@/lib/financial-store";
import { getDb } from "@/lib/db";
import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { hasValidOrigin } from "@/lib/csrf";
import {
  PlanOperationError,
  getActivePlanForSession,
  loadPlanState,
  savePlanState,
} from "@/lib/plans";
import { matchesPlan } from "@/lib/editor";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  try {
    const activePlan = getActivePlanForSession(
      session.user.id,
      session.sessionId,
      session.activePlanId,
    );
    const state = loadPlanState(activePlan.id);

    return NextResponse.json({
      state,
      financial: snapshot(getDb()),
      activePlan,
    });
  } catch (error) {
    if (error instanceof PlanOperationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to load plan state." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!hasValidOrigin(request)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  // Resolve the session after reading the body so a concurrent switch is visible.
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }
  try {
    const activePlan = getActivePlanForSession(
      session.user.id,
      session.sessionId,
      session.activePlanId,
    );
    if (!matchesPlan(payload, activePlan.id)) {
      return NextResponse.json({ error: "Plan changed. Reload before editing." }, { status: 409 });
    }
    if (
      !("state" in payload) ||
      !payload.state ||
      typeof payload.state !== "object" ||
      Array.isArray(payload.state)
    ) {
      return NextResponse.json({ error: "Missing budget state." }, { status: 400 });
    }
    const { state, updatedAt } = savePlanState(activePlan.id, payload.state);

    return NextResponse.json({ state, updatedAt, activePlan });
  } catch (error) {
    if (error instanceof PlanOperationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ error: "Unable to save plan state." }, { status: 500 });
  }
}
