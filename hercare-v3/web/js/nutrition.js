"use strict";
/* Nutrition: BMI (Asian cut-offs), daily needs, lab values (typed or read from a report photo), meal ideas. */

const LABS = [
  { key: "hb", label: "Haemoglobin", unit: "g/dL", topic: "iron",
    check: v => v < 12 ? { text: "Below 12 g/dL, the usual cut-off for anaemia in non-pregnant women." } : null },
  { key: "vitd", label: "Vitamin D (25-OH)", unit: "ng/mL", topic: "vitd",
    check: v => v < 20 ? { text: "Below 20 ng/mL is commonly treated as deficient." } : v < 30 ? { text: "20–29 ng/mL is often called insufficient." } : null },
  { key: "b12", label: "Vitamin B12", unit: "pg/mL", topic: "b12",
    check: v => v < 200 ? { text: "Below 200 pg/mL is usually considered low." } : null },
  { key: "tsh", label: "TSH (thyroid)", unit: "mIU/L", topic: "thyroid",
    check: v => v > 4.5 ? { text: "Above the range many labs use (about 0.4–4.5)." } : v < 0.4 ? { text: "Below the range many labs use (about 0.4–4.5)." } : null },
  { key: "fbs", label: "Fasting glucose", unit: "mg/dL", topic: "glucose",
    check: v => v >= 126 ? { text: "126 or higher is in the diabetes range on a single test and needs confirming by a doctor." } : v >= 100 ? { text: "100–125 is in the prediabetes range." } : null },
  { key: "hba1c", label: "HbA1c", unit: "%", topic: "glucose",
    check: v => v >= 6.5 ? { text: "6.5% or higher is in the diabetes range and needs a doctor's review." } : v >= 5.7 ? { text: "5.7–6.4% is in the prediabetes range." } : null }
];

const FOOD_FOCUS = {
  iron: { title: "Iron", tip: "Eat iron-rich foods often: green leafy vegetables, dals, chana, rajma, and eggs, fish or meat if you eat them. Pair them with vitamin C (amla, lemon, guava, oranges) and keep tea or coffee away from meals. Low haemoglobin can need iron tablets, so see your doctor." },
  vitd: { title: "Vitamin D", tip: "Some safe sunlight, fortified milk, and eggs or fish if you eat them help a little. Low levels are usually treated with a supplement your doctor prescribes." },
  b12: { title: "Vitamin B12", tip: "B12 comes mainly from milk, curd, paneer, eggs, fish and meat. Vegetarians often need a doctor-advised supplement." },
  thyroid: { title: "Thyroid", tip: "Thyroid levels can affect your cycle, energy and weight. Food alone won't correct this, so follow up with your doctor." },
  glucose: { title: "Blood sugar", tip: "Build meals around fibre and protein: whole grains, dals, vegetables and curd. Pair fruit with nuts, and cut back on sugary drinks. Discuss these results with your doctor, as PCOS can affect blood sugar." }
};

function bmiInfo(p) {
  const h = p.height / 100, bmi = p.weight / (h * h);
  const category = bmi < 18.5 ? "Below healthy range" : bmi < 23 ? "Healthy range" : bmi < 25 ? "Above healthy range" : "Well above healthy range";
  return { bmi, category };
}

function needs(p) {
  const factor = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725 }[p.activity] || 1.2;
  const energy = (10 * p.weight + 6.25 * p.height - 5 * p.age - 161) * factor; // Mifflin-St Jeor (female)
  const r50 = n => Math.round(n / 50) * 50;
  return { energy: p.age >= 18 ? [r50(energy * 0.9), r50(energy * 1.1)] : null, protein: [Math.round(p.weight * 0.8), Math.round(p.weight * 1.0)] };
}

function labFlags() {
  if (!labReport || !labReport.values) return [];
  return LABS.map(l => {
    const v = labReport.values[l.key];
    if (v === undefined || v === null || v === "") return null;
    return { key: l.key, label: l.label, value: Number(v), unit: l.unit, flag: l.check(Number(v)) };
  }).filter(Boolean);
}

function renderNutrition() {
  const p = nutritionProfile;
  if (p) { $("nAge").value = p.age; $("nHeight").value = p.height; $("nWeight").value = p.weight; $("nActivity").value = p.activity; $("nDiet").value = p.diet; }
  if (labReport) {
    $("labDate").value = labReport.date || "";
    LABS.forEach(l => { $("lab_" + l.key).value = labReport.values[l.key] ?? ""; });
    renderOtherLabs(labReport.other || []);
  }
  $("needsCard").hidden = !p;
  const areas = [];
  if (p) {
    const b = bmiInfo(p), n = needs(p);
    $("needsMetrics").replaceChildren(
      metric(`BMI: ${b.category.toLowerCase()}`, b.bmi.toFixed(1)),
      n.energy ? metric("Energy to maintain weight", `${n.energy[0]}–${n.energy[1]} kcal`) : metric("Energy", "Ask your doctor"),
      metric("Protein", `${n.protein[0]}–${n.protein[1]} g`),
      metric("Fibre", "25–30 g"),
      metric("Water", "2–2.5 L, more in heat"));
    $("bmiNote").textContent = "BMI uses the Asian cut-offs (healthy 18.5–22.9) and is only a screening number: it doesn't measure health or tell you whether you have PCOS. " +
      (n.energy ? "Energy is a rough maintenance estimate, not a target." : "Needs for under-18s differ, so we don't estimate energy.");
    if (b.bmi < 18.5) areas.push({ title: "Getting enough energy", tip: "Your BMI is below the healthy range. Regular meals plus snacks with protein and healthy fats (nuts, curd, paneer, eggs if you eat them) help you meet your needs. Mention it to a doctor if you've been losing weight without trying." });
    else if (b.bmi >= 23) areas.push({ title: "Steady, filling meals", tip: "Your BMI is above the healthy range used for Asian adults. Fibre-rich, protein-containing meals and regular movement support PCOS care. Crash diets aren't recommended; a dietitian can set personal targets if you want them." });
  }
  const seen = new Set();
  const flags = labFlags();
  flags.filter(f => f.flag).forEach(f => {
    const lab = LABS.find(l => l.key === f.key);
    areas.push({ title: `${f.label}: ${f.value} ${f.unit}`, tip: f.flag.text, sub: true });
    if (!seen.has(lab.topic)) { seen.add(lab.topic); areas.push(FOOD_FOCUS[lab.topic]); }
  });
  if (flags.length && !flags.some(f => f.flag)) areas.push({ title: "Lab values", tip: "The values you entered are within the usual ranges. Keep going with varied, balanced meals." });
  $("focusAreas").replaceChildren(...areas.map(a => el("div", { class: a.sub ? "notice" : "article" }, el("strong", { text: a.title }), el("p", { text: a.tip }))));
  $("focusAreasCard").hidden = !areas.length;
  renderMeals();
}

function renderOtherLabs(other) {
  const box = $("labOther");
  box.replaceChildren();
  if (!other.length) return;
  box.append(el("h4", { text: "Other results on your report" }),
    el("ul", {}, other.slice(0, 30).map(o => el("li", { text: `${o.name}: ${o.value}${o.unit ? " " + o.unit : ""}${o.reference_range ? ` (range ${o.reference_range})` : ""}` }))));
}

function renderMeals() {
  const preference = nutritionProfile ? nutritionProfile.diet : "veg";
  const meals = {
    balanced: ["Breakfast: oats or dalia with milk or a fortified alternative, and fruit.", "Lunch: roti or rice, dal or another protein, vegetables, and curd if it suits you.", "Snack: fruit with nuts, roasted chana, or sprouts chaat.", "Dinner: a grain, a protein-rich food and vegetables."],
    energy: ["Breakfast: poha or upma with peanuts, plus milk or another protein.", "Lunch: rice or roti with dal, vegetables and a little ghee or oil.", "Snack: banana with nuts, or curd with fruit.", "Dinner: vegetable khichdi with a protein-rich side."],
    simple: ["Breakfast: vegetable sandwich, poha or overnight oats.", "Lunchbox: roti with dal or chole and cooked vegetables.", "College snack: fruit, nuts, roasted chana or a paneer roll.", "Dinner: a familiar home meal with carbohydrates, protein and vegetables."]
  };
  const extras = {
    veg: "Protein options: dal, chickpeas, rajma, soya, tofu, paneer, curd, nuts and seeds.",
    egg: "Protein options: eggs, dal, beans, curd, tofu, paneer, nuts and seeds.",
    both: "Protein options: eggs, fish, chicken, dal, beans, dairy or tofu."
  };
  const topics = new Set(labFlags().filter(f => f.flag).map(f => LABS.find(l => l.key === f.key).topic));
  const tips = [];
  if (topics.has("iron")) tips.push("Add a vitamin C food (lemon, amla, guava) to your dal or greens to help absorb iron.");
  if (topics.has("glucose")) tips.push("Start meals with salad or vegetables and include dal or curd to keep blood sugar steadier.");
  $("mealIdeas").replaceChildren(
    el("ul", {}, meals[$("mealStyle").value].map(m => el("li", { text: m }))),
    el("p", { text: extras[preference] || extras.veg }),
    tips.length ? el("p", { class: "muted", text: "For your results: " + tips.join(" ") }) : null);
}

LABS.forEach(l => $("labFields").append(el("div", {},
  el("label", { for: "lab_" + l.key, text: `${l.label} (${l.unit})` }),
  el("input", { id: "lab_" + l.key, type: "number", step: "any", min: "0", inputmode: "decimal" }))));

$("profileForm").addEventListener("submit", e => {
  e.preventDefault();
  nutritionProfile = { age: Number($("nAge").value), height: Number($("nHeight").value), weight: Number($("nWeight").value), activity: $("nActivity").value, diet: $("nDiet").value };
  save("nutritionProfile", nutritionProfile);
  renderNutrition();
  showToast("Details saved.");
});

$("labForm").addEventListener("submit", e => {
  e.preventDefault();
  const values = {};
  LABS.forEach(l => { const v = $("lab_" + l.key).value; if (v !== "") values[l.key] = Number(v); });
  labReport = { date: $("labDate").value || null, values, other: (labReport && labReport.pendingOther) || (labReport && labReport.other) || [] };
  delete labReport.pendingOther;
  save("labReport", labReport);
  renderNutrition();
  showToast("Report values saved.");
});

async function extractReportFile(file) {
  if (file.size > 8 * 1024 * 1024) { showToast("That file is over 8 MB. Try a smaller photo."); return; }
  $("reportStatus").textContent = "Reading your report… this takes a few seconds.";
  const form = new FormData();
  form.append("file", file);
  try {
    const { values } = await api("/api/reports/extract", { method: "POST", form });
    if (!values.readable) { $("reportStatus").textContent = "That doesn't look like a readable lab report. Try a clearer, well-lit photo."; return; }
    let found = 0;
    LABS.forEach(l => { if (values[l.key] !== null && values[l.key] !== undefined) { $("lab_" + l.key).value = values[l.key]; found++; } });
    if (values.report_date) $("labDate").value = values.report_date;
    labReport = { ...(labReport || { values: {} }), pendingOther: values.other || [] };
    renderOtherLabs(values.other || []);
    $("reportStatus").textContent = found
      ? `Found ${plural(found, "value")}. Check them against your report, then tap Save report values.`
      : "None of the main tests were found, but other results are listed below. You can type values in yourself.";
  } catch (err) {
    $("reportStatus").textContent = err.message;
  }
}

$("reportFile").addEventListener("change", e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (file) extractReportFile(file);
});

$("mealStyle").addEventListener("change", renderMeals);

$("askNutritionBtn").addEventListener("click", () => {
  showPage("assistant");
  if (!settings.shareWithMiniDoc) {
    addMsg("To explain your results I need to see them. Switch on **Let MiniDoc use my logs** below the chat, then tap the button again.");
    return;
  }
  sendToMiniDoc("Can you explain my BMI, daily needs and lab results in simple words, and what I should focus on?");
});
