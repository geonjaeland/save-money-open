// 계획 분류 편집: 대분류(보험·생활비·저축·용돈·기타 …) → 세부항목, 세부항목은 다른 대분류로 옮길 수 있음
import { requireHousehold } from "@/lib/household";
import { loadPlans, loadPlanCategories } from "@/lib/plans";
import PageHeader from "@/components/page-header";
import TreeEditor, { AddMajorForm, type TreeMajor } from "@/components/tree-editor";
import { addPlanMajor, addPlanSub, updatePlanCategory, deletePlanCategory, movePlanCategory, reparentPlanCategory } from "../actions";

export default async function PlanCategoriesPage() {
  const { supabase, householdId } = await requireHousehold();
  const [tree, plans] = await Promise.all([loadPlanCategories(supabase, householdId), loadPlans(supabase, householdId)]);
  const count = (id: string) => plans.filter((p) => p.category_id === id).length;

  const majors: TreeMajor[] = tree.majors.map((m) => {
    const subs = tree.subsOf(m.id);
    const total = count(m.id) + subs.reduce((s, c) => s + count(c.id), 0);
    return {
      id: m.id,
      name: m.name,
      icon: m.icon,
      color: m.color,
      note: `세부항목 ${subs.length}개 · 계획 ${total}개`,
      confirm: `'${m.name}' 대분류를 삭제할까요?\n\n세부항목 ${subs.length}개도 함께 지워지고, 계획 ${total}개는 ‘미분류’가 돼요. (계획 자체는 지워지지 않아요)`,
      subs: subs.map((s) => ({
        id: s.id,
        name: s.name,
        note: `계획 ${count(s.id)}개`,
        confirm: `'${s.name}' 세부항목을 삭제할까요?\n\n계획 ${count(s.id)}개는 '${m.name}'(으)로 옮겨져요.`,
      })),
    };
  });

  return (
    <div className="narrow">
      <PageHeader title="계획 분류" back="/plan" backLabel="계획" refresh={false} />
      <p className="section-foot" style={{ padding: "0 4px 14px" }}>
        대분류마다 계획 탭 맨 위 막대에서 몇 %인지 보여요. 세부항목의 ‘편집’에서 어느 대분류에 속할지 바꿀 수 있어요.
      </p>
      <TreeEditor
        majors={majors}
        styled
        actions={{ addSub: addPlanSub, update: updatePlanCategory, remove: deletePlanCategory, move: movePlanCategory, reparent: reparentPlanCategory }}
      />
      <AddMajorForm add={addPlanMajor} styled placeholder="새 대분류 이름 (예: 교육비)" />
    </div>
  );
}
