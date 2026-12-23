// 지출/수입 분류 편집 (대분류-소분류 추가·수정·삭제·순서)
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import { loadCategories } from "@/lib/categories";
import { fetchAll } from "@/lib/data";
import PageHeader from "@/components/page-header";
import TreeEditor, { AddMajorForm, type TreeMajor } from "@/components/tree-editor";
import { addExpenseMajor, addIncomeMajor, addSubCategory, updateCategory, deleteCategory, moveCategory } from "../actions";

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type: t } = await searchParams;
  const type = t === "income" ? "income" : "expense";
  const { supabase, householdId } = await requireHousehold();

  const [tree, used] = await Promise.all([
    loadCategories(supabase, householdId),
    fetchAll<{ category_id: string | null }>((from, to) =>
      supabase.from("transactions").select("category_id").eq("household_id", householdId).eq("type", type)
        .not("category_id", "is", null).order("id").range(from, to) as never),
  ]);
  const count = new Map<string, number>();
  for (const u of used) if (u.category_id) count.set(u.category_id, (count.get(u.category_id) ?? 0) + 1);

  const majors: TreeMajor[] = tree.majors(type).map((m) => {
    const subs = tree.subsOf(m.id);
    const total = (count.get(m.id) ?? 0) + subs.reduce((s, c) => s + (count.get(c.id) ?? 0), 0);
    return {
      id: m.id,
      name: m.name,
      icon: m.icon,
      color: m.color,
      note: `소분류 ${subs.length}개 · 내역 ${total.toLocaleString("ko-KR")}건`,
      confirm: `'${m.name}' 대분류를 삭제할까요?\n\n소분류 ${subs.length}개도 함께 지워지고, 내역 ${total}건은 ‘미분류’가 돼요. 이 분류의 예산도 지워져요.`,
      subs: subs.map((s) => ({
        id: s.id,
        name: s.name,
        count: count.get(s.id) ?? 0,
        confirm: `'${s.name}' 소분류를 삭제할까요?\n\n내역 ${count.get(s.id) ?? 0}건은 '${m.name}'(으)로 옮겨져요.`,
      })),
    };
  });

  return (
    <div className="narrow">
      <PageHeader title={type === "expense" ? "지출 분류" : "수입 분류"} back="/settings" backLabel="설정" refresh={false} />
      <div className="segmented" style={{ marginBottom: 16 }}>
        <Link href="/settings/categories?type=expense" className={type === "expense" ? "active" : ""}>지출</Link>
        <Link href="/settings/categories?type=income" className={type === "income" ? "active" : ""}>수입</Link>
      </div>
      <TreeEditor
        key={type}
        majors={majors}
        styled
        actions={{ addSub: addSubCategory, update: updateCategory, remove: deleteCategory, move: moveCategory }}
      />
      <AddMajorForm key={`add-${type}`} add={type === "expense" ? addExpenseMajor : addIncomeMajor} styled />
    </div>
  );
}
