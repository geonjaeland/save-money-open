# 🐷 Save money

혼자 또는 가족과 함께 쓰는 가계부입니다. 버튼을 누르면 **내 GitHub · 내 Vercel · 내 Supabase** 에 나만의 가계부가 만들어집니다.

- 내역 입력·검색, 통계, 계좌·카드·저축·대출, 반복 내역, 매달 낼 돈 계획
- 카드 앱에서 복사한 이용내역을 붙여넣어 한 번에 저장, 메모 자동완성
- 계좌별 내역마다 그때 잔액 표시, 기간을 정해 백업(CSV·JSON)
- 가족이 입력하면 내 화면에도 바로 반영
- 휴대폰 홈 화면에 추가하면 앱처럼 사용

👉 **[설치 없이 체험해 보기](https://geonjaeland.github.io/save-money-open/demo/)** · **[기능 소개와 설치](https://geonjaeland.github.io/save-money-open/)**

## 설치 (컴퓨터 권장)

준비물: [GitHub](https://github.com/signup) 계정. Vercel 은 진행 중에 GitHub 으로 로그인하면 됩니다.

### 1. 버튼 누르기

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fgeonjaeland%2Fsave-money-open&project-name=save-money&repository-name=save-money&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%7D%5D)

1. GitHub 을 연결하고 저장소를 만듭니다. (내 계정에 코드가 복사됩니다. **Private** 을 권합니다.)
2. Supabase 추가 화면이 나오면 지역은 **Seoul**, 요금제는 **Free** 를 고릅니다.
3. **Deploy** 를 누르고 기다립니다. 데이터베이스 표는 자동으로 만들어집니다.

### 2. 바로 가입하고 가계부 만들기

배포된 주소를 열어 이메일로 가입한 뒤 **새 가계부 만들기** 를 누릅니다. 확인 메일은 필요 없습니다.

> 가계부를 만들기 전까지는 주소를 아는 누구나 가입할 수 있으니 **설치 직후 바로** 만드세요.
> 가계부가 만들어지면 그때부터 허용한 이메일만 가입할 수 있습니다.

### 3. 가족 초대 (선택)

**설정 → 가입 허용 이메일** 에 가족 이메일을 추가하고, 배포 주소와 **초대 코드**를 알려 주세요.

## 내 데이터는 어디에 있나요?

- 가계부 내역은 **설치한 사람의 Supabase** 에만 저장됩니다. 이 저장소를 만든 사람이나 다른 설치자는 볼 수 없습니다.
- 이 저장소에는 비밀값이나 가계부 데이터가 없습니다. 접속 정보는 각자의 Vercel 환경변수에만 있습니다.
- 같은 가계부 구성원만 데이터를 읽고 쓸 수 있도록 데이터베이스(RLS)에서 막습니다.
- Vercel 환경변수에 있는 `POSTGRES_…`, `SUPABASE_SECRET_KEY` 는 관리자 비밀번호와 같습니다. 남에게 보여 주거나 코드에 적지 마세요.

## 알아 둘 점

- Supabase 무료 프로젝트는 7일 정도 거의 쓰지 않으면 일시 정지됩니다. Supabase 화면에서 **Resume project** 를 누르면 데이터 그대로 다시 켜집니다.
- 요금과 무료 한도는 각자의 Vercel · Supabase 계정에 적용됩니다.
- 설치하면 코드가 복사되므로 이 저장소가 바뀌어도 내 가계부는 자동으로 바뀌지 않습니다.
- 비밀번호 찾기 화면은 없습니다. 잊었다면 Supabase → **Authentication → Users** 에서 처리해야 합니다.

## 구글 로그인 켜기 (선택)

1. Google Cloud Console 에서 **OAuth 클라이언트 ID**(웹 애플리케이션)를 만들고, 리디렉션 URI 에 `https://<프로젝트ID>.supabase.co/auth/v1/callback` 을 넣습니다.
2. Supabase → **Authentication → Sign In / Providers → Google** 을 켜고 클라이언트 ID 와 보안 비밀을 넣습니다.
3. Supabase → **Authentication → URL Configuration** 에서 Site URL 을 배포 주소로, Redirect URLs 에 `https://<배포 주소>/auth/callback` 을 넣습니다.

## 직접 설치 / 개발

1. 새 Supabase 프로젝트의 **SQL Editor** 에 `supabase/migrations/` 의 파일을 번호 순서대로 붙여넣고 한 번씩 실행합니다.
2. `.env.example` 을 `.env.local` 로 복사해 Project URL 과 publishable key 를 채웁니다. `SUPABASE_SECRET_KEY` 까지 넣으면 확인 메일 없이 가입됩니다. (넣지 않으면 Supabase 의 **Authentication → Sign In / Providers → Email** 에서 **Confirm email** 을 끄세요.)
3. `npm install` → `npm run dev` → http://localhost:3000

DB 구조를 바꿀 때는 `supabase/migrations/003_이름.sql` 처럼 파일을 추가하고, 마지막 줄에
`insert into app_migrations (name) values ('003_이름');` 을 넣으세요. 다음 배포 때 한 번 실행됩니다.

## 체험판 고치기 (개발자용)

`docs/demo` 는 실제 앱 화면을 브라우저 안의 예시 데이터로 돌리는 체험판입니다. 앱 화면을 고친 뒤 아래 명령으로 다시 만드세요.

```bash
npm install --no-save esbuild@0.25 buffer@6 fflate@0.8 && node demo/build.mjs
```
