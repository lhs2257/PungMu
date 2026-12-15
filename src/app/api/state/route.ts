import { authorize, json } from "@/lib/server";
import { withBudgetCategories } from "@/lib/monthly-budget";
import { stateSchema } from "@/lib/model";
import { archiveDiscontinuedCategories, emptyState } from "@/lib/seed";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const auth = await authorize(request);
    if (!auth) return json({ error: "접근 권한이 없습니다." }, 401);
    const { data, error } = await auth.db
      .from("ledger_state")
      .select("data,revision")
      .eq("id", 1)
      .single();
    if (error)
      return json(
        {
          error:
            "장부를 불러오지 못했습니다. 데이터베이스 설정을 확인해 주세요.",
        },
        503,
      );
    return json({
      state: withBudgetCategories(
        data.data ? archiveDiscontinuedCategories(data.data) : emptyState(),
      ),
      revision: data.revision,
      member: auth.member.name,
    });
  } catch {
    return json({ error: "실제 장부 연결 설정이 필요합니다." }, 503);
  }
}
export async function PUT(request: Request) {
  try {
    const auth = await authorize(request);
    if (!auth) return json({ error: "접근 권한이 없습니다." }, 401);
    const body = await request.text();
    if (new TextEncoder().encode(body).length > 2_000_000)
      return json({ error: "기록 용량을 초과했습니다." }, 413);
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return json({ error: "기록 형식을 확인해 주세요." }, 400);
    }
    const parsed = stateSchema.safeParse(payload?.state);
    if (!parsed.success)
      return json({ error: parsed.error.issues[0].message }, 400);
    if (
      Array.isArray(payload.state?.tasks) &&
      payload.state.tasks.some(
        (task: Record<string, unknown>) =>
          !Object.hasOwn(task, "type") || !Object.hasOwn(task, "parentId"),
      )
    )
      return json(
        {
          error:
            "업무 계층이 업데이트되었습니다. 페이지를 새로고침한 뒤 다시 기록해 주세요.",
        },
        409,
      );
    if (!Number.isSafeInteger(payload.revision) || payload.revision < 0)
      return json({ error: "장부 버전을 확인해 주세요." }, 400);
    const { data: current, error: readError } = await auth.db
      .from("ledger_state")
      .select("data")
      .eq("id", 1)
      .single();
    if (readError)
      return json({ error: "현재 장부를 확인하지 못했습니다." }, 503);
    const previous = stateSchema.safeParse(current.data ?? emptyState());
    if (!previous.success)
      return json({ error: "장부 형식 점검이 필요합니다." }, 503);
    const other = auth.member.name === "이호섭" ? "박서윤" : "이호섭";
    if (
      parsed.data.settings.reminderEnabled[other] !==
      previous.data.settings.reminderEnabled[other]
    )
      return json({ error: "알림 설정은 각자 변경할 수 있습니다." }, 403);
    const { data, error } = await auth.db.rpc("save_ledger", {
      p_data: withBudgetCategories(archiveDiscontinuedCategories(parsed.data)),
      p_revision: payload.revision,
      p_actor: auth.user.id,
    });
    if (error) {
      if (error.message.includes("revision_conflict"))
        return json(
          {
            error:
              "다른 기기에서 장부가 변경되었습니다. 최신 장부를 불러온 뒤 다시 기록해 주세요.",
          },
          409,
        );
      return json({ error: "기록을 저장하지 못했습니다." }, 500);
    }
    return json({ revision: data });
  } catch {
    return json({ error: "저장 연결을 확인해 주세요." }, 503);
  }
}
