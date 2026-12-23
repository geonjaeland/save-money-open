// 설정: 가계부 · 가족 · 분류/자산/반복/예산/내보내기 바로가기 · 로그아웃
import { soft, tintBg } from "@/lib/colors";
import Link from "next/link";
import { requireHousehold } from "@/lib/household";
import PageHeader from "@/components/page-header";
import { IconChevronRight } from "@/components/icons";
import { AllowedEmails, NameForm, CopyInviteCode, LogoutButton } from "./settings-forms";

const LINKS = [
  { href: "/settings/categories?type=expense", icon: "🧾", color: "#FF3B30", label: "지출 분류", sub: "대분류 · 소분류 편집" },
  { href: "/settings/categories?type=income", icon: "💰", color: "#34C759", label: "수입 분류", sub: "대분류 · 소분류 편집" },
  { href: "/assets/groups", icon: "🗂️", color: "#007AFF", label: "자산 분류", sub: "은행 · 카드 · 저축 · 투자 · 대출" },
  { href: "/assets", icon: "🏦", color: "#5856D6", label: "계좌 · 카드", sub: "추가 · 수정 · 삭제 · 이체" },
  { href: "/recurring", icon: "🔁", color: "#FF9500", label: "반복 내역", sub: "월 반복 지출 · 수입 · 자동 이체" },
  { href: "/stats#budget", icon: "🎯", color: "#AF52DE", label: "예산", sub: "전체 · 대분류별 월 예산" },
  { href: "/export", icon: "⬇️", color: "#30B0C7", label: "내역 내보내기", sub: "기간별 엑셀(CSV) 다운로드" },
];

export default async function SettingsPage() {
  const { supabase, user, householdName, inviteCode, myNickname, members } = await requireHousehold();
  const isOwner = members.find((m) => m.user_id === user.id)?.role === "owner";
  const { data: allowed } = isOwner ? await supabase.rpc("list_allowed_emails") : { data: null };

  return (
    <>
      <PageHeader title="설정" refresh={false} />
      <div className="grid grid-2">
        <div>
          <div className="section">
            <div className="section-title"><span>관리</span></div>
            <div className="list">
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} className="cell">
                  <span className="ico" style={{ background: tintBg(l.color) }}>{l.icon}</span>
                  <span className="cell-main"><div className="cell-title">{l.label}</div><div className="cell-sub">{l.sub}</div></span>
                  <IconChevronRight className="chev" />
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="section">
            <div className="section-title"><span>가계부</span></div>
            <div className="form-list">
              {isOwner ? (
                <NameForm key={householdName} id="hh-name" label="가계부 이름" initial={householdName} kind="household" />
              ) : (
                <div className="field"><span className="field-label">가계부 이름</span><span style={{ flex: 1, textAlign: "right" }}>{householdName}</span></div>
              )}
              <NameForm key={myNickname} id="my-name" label="내 이름" initial={myNickname} kind="nickname" />
            </div>
          </div>

          {isOwner && (
            <div className="section">
              <div className="section-title"><span>가입 허용 이메일</span></div>
              <AllowedEmails emails={(allowed ?? []) as string[]} me={user.email} />
              <p className="section-foot">여기 있는 이메일만 가입할 수 있어요. 먼저 등록한 뒤 아래 초대 코드를 알려 주세요.</p>
            </div>
          )}

          <div className="section">
            <div className="section-title"><span>가족 초대</span></div>
            <div className="list"><CopyInviteCode code={inviteCode} /></div>
            <p className="section-foot">가족이 이 주소에서 가입한 뒤 ‘가족 가계부에 참여하기’에 이 코드를 입력하면 함께 쓸 수 있어요.</p>
          </div>

          <div className="section">
            <div className="section-title"><span>구성원 {members.length}명</span></div>
            <div className="list">
              {members.map((m) => (
                <div key={m.user_id} className="cell">
                  <span className="ico" style={{ background: "var(--fill)" }}>👤</span>
                  <span className="cell-main"><div className="cell-title">{m.nickname}{m.user_id === user.id && <span className="muted"> (나)</span>}</div></span>
                  <span className="muted">{m.role === "owner" ? "만든 사람" : "구성원"}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="section">
            <div className="section-title"><span>계정</span></div>
            <div className="list">
              <div className="cell"><span className="cell-main"><div className="cell-title">{user.email}</div></span></div>
              <LogoutButton />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
