// 백업 파일 이름 (서버·화면 공용): 어느 기간인지 이름만 보고 알 수 있게
export const csvName = (from: string, to: string) => `가계부_${from}_${to}.csv`;
export const zipName = (from: string, to: string) => `가계부_백업_${from}_${to}.zip`;
// JSON 은 항상 모든 기간이라 저장한 날짜를 적음
export const jsonName = (day: string) => `가계부_전체기간_${day}저장.json`;
