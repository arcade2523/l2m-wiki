// 무기 옵션 수집(티어표 근거 데이터).
// 무기 item_id 규칙: 100 + 종류(1자리) + 등급(1 신화, 2 전설, 3 영웅, 4 희귀) + 순번(4자리)
// 종류·등급마다 순번을 올리며 아이템 정보 API를 호출하고, 연속 5번 없으면 다음으로 넘어간다.
// 실행: L2M_API_KEY=키 node tools/fetch-weapons.js  → data/weapons.json
const fs = require("fs");
const path = require("path");

const API = "https://dev-api.plaync.com/l2m/v1.0";
const KEY = process.env.L2M_API_KEY;
if (!KEY) {
  console.error("L2M_API_KEY 환경변수가 없습니다.");
  process.exit(1);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function item(id) {
  for (let a = 1; a <= 3; a++) {
    const r = await fetch(`${API}/market/items/${id}`, { headers: { Authorization: `Bearer ${KEY}` } });
    if (r.ok) return r.json();
    if (r.status === 401 || r.status === 429 || a === 3) throw new Error(`${r.status} ${id}`);
    await sleep(1000 * a);
  }
}

(async () => {
  const out = [];
  for (let type = 1; type <= 9; type++) {
    for (let grade = 1; grade <= 4; grade++) {
      let miss = 0;
      for (let seq = 1; seq <= 200 && miss < 5; seq++) {
        const id = Number(`100${type}${grade}${String(seq).padStart(4, "0")}`);
        const it = await item(id);
        await sleep(80);
        if (!it.item_id) {
          miss++;
          continue;
        }
        miss = 0;
        out.push({
          item_id: it.item_id,
          name: it.item_name,
          grade: it.grade,
          grade_name: it.grade_name,
          category: it.trade_category_name,
          image: it.image,
          tradeable: it.attribute?.tradeable,
          safe_enchant: it.attribute?.safe_enchant_level,
          options: (it.options || []).map((o) => ({
            name: o.option_name,
            value: o.display,
            ...(o.description ? { desc: o.description } : {}),
          })),
        });
      }
      process.stdout.write(`종류${type} 등급${grade}: 누적 ${out.length}\n`);
    }
  }
  const file = path.join(__dirname, "../data/weapons.json");
  fs.writeFileSync(
    file,
    JSON.stringify({ source: "Powered by PLAYNC Developers", fetched: new Date().toISOString(), items: out }, null, 1) + "\n"
  );
  console.log(`${out.length}개 저장`);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
