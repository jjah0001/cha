// Writes worker/catalogue.js: what the tea-house masters know about this site's own tea atlas.
//   CATALOGUE  a compact text block (cached with their tea knowledge): every atlas tea on one line with its
//              brewing numbers and tasting notes, then every register tea by name, grouped by type and province
//   TEAS       one record per tea, looked up when a guest names a tea, so the host gets its full entry for that turn
// The Worker is deployed on its own (wrangler), so the generated file is committed; `npm run build` refreshes it.
const fs = require("fs");
const teas = require("./teas.js").concat(require("./teas2.js"), require("./teas3.js"), require("./teas4.js"), require("./teas5.js"));
const TYPES = require("./teas.js").types;
const PAIRS = require("./pairs.js");
const IDX = JSON.parse(fs.readFileSync(__dirname + "/idx.json", "utf8"));
const research = require("./research.json");
const { enrich } = require("./profile-enrichment.js");

const ORDER = ["green", "white", "yellow", "oolong", "red", "dark"];
const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).replace(/[\s,;，。]+\S*$/, "") + "…" : s; };
const temp = (t) => (Array.isArray(t) ? (t[0] === t[1] ? t[0] : t[0] + "–" + t[1]) : t) + "°C";
const brew = (x) => `${temp(x.temp)} ${x.g}g ${x.time} ${x.inf}泡`;
/* the name a guest might use: Chinese, English, alternative name, and pinyin without tones */
const plain = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const names = (x) => [...new Set([x.en, x.alt, x.py].map(plain).filter((n) => n.length >= 5))];

const atlasZh = new Set(teas.map((t) => t.zh));
const register = IDX.teas.filter((x) => !atlasZh.has(x.zh));

/* ── the cached block ── */
const lines = [];
lines.push(`以下是本网站 Cha 的茶叶图鉴（tea atlas）。旅客在网站上能看到这些茶，所以你要熟悉它们：旅客问起、请你推荐、或者聊到某一类茶时，优先从图鉴里挑，泡法和风味以图鉴写的为准，再加上你自己的经验。不要背诵或罗列这张表，挑一两款自然地说。图鉴是介绍茶的，不卖茶，不报价。

【图鉴精选茶】共${teas.length}款，每行：中文名｜英文名｜产地｜盖碗泡法（水温、投茶量、每泡时间、可泡次数）｜风味｜茶汤厚薄（1–5）｜采摘时节`);
for (const ty of ORDER) {
  const list = teas.filter((t) => t.type === ty);
  if (!list.length) continue;
  lines.push(`\n${TYPES[ty].zh}（${TYPES[ty].en === "Red" ? "red tea, 英文常叫 black tea" : TYPES[ty].en + " tea"}，${list.length}款）`);
  for (const t of list) {
    const en = t.alt && t.alt !== t.en ? `${t.en} / ${t.alt}` : t.en;
    lines.push(`${t.zh}｜${en}｜${t.prov}, ${clip(t.region, 50)}｜${brew(t)}｜${clip(t.notes, 90)}｜${t.body}｜${clip(t.harvest, 40)}`);
  }
}
lines.push(`\n【图鉴登记茶】另有${register.length}个登记的茶名（地方名茶、普洱产区、武夷名丛、凤凰单丛、台湾品种等），只记了名字、产地和简短来历，大多没有单独的品鉴记录。旅客提到其中某一款时，旁注里会附上图鉴的记录；没有记录的部分，就照实说图鉴没写，按同类茶的一般泡法建议，不要编造它的风味或年代。`);
const GROUP = { dancong: "凤凰单丛", wuyi: "武夷名丛", wuyihist: "武夷历史名丛", puer: "普洱产区", ttes: "台湾茶树品种" };
for (const g of Object.keys(GROUP)) {
  const list = register.filter((x) => x.group === g);
  if (list.length) lines.push(`${GROUP[g]}：${list.map((x) => x.zh).join("、")}`);
}
for (const ty of ORDER) {
  const list = register.filter((x) => !GROUP[x.group] && x.type === ty);
  if (!list.length) continue;
  const byProv = {};
  for (const x of list) (byProv[x.prov] = byProv[x.prov] || []).push(x.zh);
  lines.push(`${TYPES[ty].zh}：` + Object.entries(byProv).map(([p, zs]) => `${p} ${zs.join("、")}`).join("；"));
}
const CATALOGUE = lines.join("\n");

/* ── per-tea records, for the tea a guest names ── */
/* Short names guests use for atlas teas (龙井 for 西湖龙井; "tieguanyin" for both Tieguanyins). English short
   names are the last word of the name when it is long enough to be unmistakable and at most two teas share it. */
const ALIAS = { 西湖龙井: ["龙井"], 洞庭碧螺春: ["碧螺春"], 黄山毛峰: ["毛峰"], 六安瓜片: ["瓜片"], 太平猴魁: ["猴魁"], 恩施玉露: ["玉露"],
  安溪铁观音: ["铁观音", "鐵觀音"], 大红袍: ["大紅袍"], 东方美人: ["白毫乌龙", "膨风茶"], 祁门红茶: ["祁红", "祁門"], 正山小种: ["小种", "小種"],
  普洱熟茶: ["熟普", "熟茶"], 普洱生茶: ["生普", "生茶"], 安化茯砖: ["茯砖"], 南京雨花茶: ["雨花茶"], 福州茉莉花茶: ["茉莉花茶", "茉莉绿茶"],
  平阳黄汤: ["黄汤"], 武夷肉桂: ["肉桂"], 老枞水仙: ["水仙"], 永春佛手: ["佛手"], 文山包种: ["包种", "包種"], 安化千两茶: ["千两茶"],
  雅安藏茶: ["藏茶"], 泾阳茯茶: ["茯茶"], 顾渚紫笋: ["紫笋"], 下关沱茶: ["沱茶"], 冻顶乌龙: ["冻顶", "凍頂"], 阿里山高山茶: ["阿里山"],
  日月潭红玉: ["红玉", "紅玉"], 金骏眉: ["金駿眉"], 老班章: ["班章"], 鸭屎香单丛: ["鸭屎香"], 蜜香红茶: ["蜜香紅茶"] };
const allZh = new Set([...teas, ...register].map((x) => x.zh));
for (const [zh, a] of Object.entries(ALIAS)) {
  if (!teas.some((t) => t.zh === zh)) throw new Error("alias for a tea not in the atlas: " + zh);
  for (const k of a) if (allZh.has(k)) throw new Error("alias is a tea of its own: " + k);
}
const enShort = (t) => [t.en, t.py].map(plain).map((n) => n.split(" ").pop()).filter((w) => w.length >= 8);
const ec = {}; for (const t of teas) for (const w of new Set(enShort(t))) ec[w] = (ec[w] || 0) + 1;
const TEAS = [];
for (const t of teas) {
  const a = ALIAS[t.zh];
  const n = [...new Set([...names(t), ...enShort(t).filter((w) => ec[w] <= 2)])];
  TEAS.push({ zh: t.zh, ...(a ? { a } : {}), n,
    d: `${t.zh}（${t.en}${t.alt && t.alt !== t.en ? " / " + t.alt : ""}，${t.py}），${TYPES[t.type].zh}，图鉴精选茶。产地：${t.prov}, ${t.region}。采摘：${t.harvest}。`
      + `盖碗：${brew(t)}；西式：${t.western}。风味：${t.notes}。茶汤厚薄 ${t.body}/5。配餐：${(PAIRS[t.id] || t.pair || []).join("; ")}。来历：${clip(t.history, 500)}` });
}
for (const x of register) {
  const e = enrich(x, IDX, research);
  const kind = GROUP[x.group] || "地方名茶";
  TEAS.push({ zh: x.zh, n: names(x), g: x.group || "", t: x.type,
    d: `${x.zh}（${x.en}，${x.py}），${TYPES[x.type].zh}${x.scented ? "（窨花茶）" : ""}，图鉴登记茶（${kind}）。产地：${x.prov} ${x.place || ""}。`
      + `${clip(x.line, 200)}${e.history && e.historyBasis === "Individual record" ? " 来历：" + clip(e.history, 400) : " 图鉴没有它单独的来历记录。"}`
      + `${e.flavourBasis && e.flavourBasis.startsWith("Source") ? " 风味（有出处）：" + clip(e.notes, 200) : " 图鉴没有它单独的品鉴记录，下面只是同类茶的参考。"}`
      + ` 建议起点（同类茶通用，按实际茶叶调整）：${brew(e)}。` });
}

const out = `// Generated by build_catalogue.js from the tea data (teas*.js, idx.json). Do not edit by hand: run \`npm run build\`.
export const CATALOGUE = ${JSON.stringify(CATALOGUE)};
export const TEAS = ${JSON.stringify(TEAS)};
`;
fs.writeFileSync(__dirname + "/worker/catalogue.js", out);
console.log(`catalogue: ${teas.length} atlas + ${register.length} register teas, block ${CATALOGUE.length} chars, file ${(out.length / 1024).toFixed(0)} KB`);
