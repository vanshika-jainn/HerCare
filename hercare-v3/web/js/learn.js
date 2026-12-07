"use strict";
/* Health library: what conditions are, how they're diagnosed, and a PCOS symptom check. */

const CONDITIONS = [
  {
    name: "PCOS (polycystic ovary syndrome)",
    what: "A common hormonal condition that affects how the ovaries work. It can cause irregular or missed ovulation, higher levels of androgens (hormones like testosterone), and many small follicles on the ovaries. It also affects insulin and long-term heart and metabolic health. It occurs at every body size.",
    signs: ["Periods far apart (more than 35 days), fewer than 8 a year, or unpredictable", "Extra hair on the face, chest or tummy", "Persistent acne or oily skin", "Thinning hair on the scalp", "Difficulty getting pregnant", "Darker, velvety skin in folds (acanthosis nigricans)"],
    diagnosis: ["Doctors usually use the Rotterdam criteria: PCOS is diagnosed when 2 of these 3 are present:", "1. Irregular or absent ovulation (irregular cycles)", "2. Signs of high androgens (hair, acne) or high androgens on a blood test", "3. Polycystic ovaries on ultrasound, or a high AMH blood test in adults", "Other causes must be ruled out first, such as thyroid problems, high prolactin and adrenal conditions.", "In teenagers within 8 years of their first period, ultrasound isn't used; both irregular cycles and high androgens are needed."],
    tests: ["Testosterone (total or free) and SHBG", "TSH (thyroid) and prolactin", "LH and FSH, sometimes AMH", "Fasting glucose or HbA1c, sometimes a glucose tolerance test", "Cholesterol (lipid profile)", "Pelvic ultrasound in adults"],
    care: ["Healthy eating, regular movement and sleep help every symptom, at any weight", "Doctors may prescribe hormonal pills to regulate cycles and reduce acne or hair growth", "Metformin is sometimes used for insulin resistance", "Treatments for hair growth, acne and fertility are available", "Regular check-ups for blood sugar, blood pressure, cholesterol and mood"],
    doctor: "See a gynaecologist if your cycles are irregular, you've noticed new hair growth or acne, or you're having trouble getting pregnant."
  },
  {
    name: "PCOD: is it different from PCOS?",
    what: "“PCOD” (polycystic ovarian disease) is a term used mostly in India, often for ovaries that look polycystic on an ultrasound. Internationally, doctors use “PCOS” as the diagnosis. Some people say PCOD is milder, but that isn't an official medical distinction.",
    signs: ["The same signs as PCOS can apply", "Some people only have polycystic-looking ovaries on a scan, with regular periods and no other symptoms. That alone doesn't mean PCOS."],
    diagnosis: ["Ask your doctor which findings you have: cycle pattern, hormone tests and scan results", "If you were told you have PCOD, ask whether you meet the criteria for PCOS, because that guides check-ups and treatment"],
    tests: ["Usually the same tests as PCOS"],
    care: ["Management depends on your symptoms, the same as PCOS"],
    doctor: "If you were told you have PCOD after a scan, a follow-up visit can clarify what it means for you."
  },
  {
    name: "Endometriosis",
    what: "Tissue similar to the lining of the womb grows outside it, for example on the ovaries or pelvic lining. It can cause significant pain and affect fertility. On average, it takes years to be diagnosed because period pain is often dismissed.",
    signs: ["Period pain that stops you from going to college or work, or doesn't improve with usual painkillers", "Pain during or after sex", "Pain with bowel movements or passing urine, especially during periods", "Long-term pelvic pain", "Difficulty getting pregnant"],
    diagnosis: ["Based on your symptoms and an examination", "Ultrasound or MRI can show some types", "Laparoscopy (keyhole surgery) can confirm it, though doctors often start treatment without it"],
    tests: ["Pelvic or transvaginal ultrasound", "MRI in some cases", "Laparoscopy"],
    care: ["Pain relief", "Hormonal treatments that reduce or stop periods", "Surgery to remove endometriosis tissue in some cases"],
    doctor: "See a gynaecologist if period pain is severe, getting worse, or stops your daily life. You deserve to have it checked."
  },
  {
    name: "Thyroid problems and periods",
    what: "The thyroid gland controls your energy use. An underactive thyroid (hypothyroidism) or an overactive one (hyperthyroidism) can change your periods, weight, energy and mood. Thyroid problems are common in women in India.",
    signs: ["Underactive: tiredness, feeling cold, weight gain, constipation, heavier or irregular periods", "Overactive: weight loss, racing heart, feeling hot, anxiety, lighter or missed periods"],
    diagnosis: ["A blood test for TSH, often with free T4", "Sometimes thyroid antibodies"],
    tests: ["TSH", "Free T4 (and sometimes T3)", "Anti-TPO antibodies"],
    care: ["Underactive thyroid is usually treated with a daily thyroid hormone tablet", "Overactive thyroid has several treatment options", "Regular blood tests to adjust treatment"],
    doctor: "Ask for a thyroid test if your cycles change along with tiredness, weight changes or feeling unusually hot or cold."
  },
  {
    name: "Anaemia (low haemoglobin)",
    what: "Not enough healthy red blood cells to carry oxygen. Heavy periods and low iron intake are common causes, and anaemia is very common among young women in India.",
    signs: ["Tiredness and weakness", "Breathlessness or a racing heart when climbing stairs", "Pale skin, inner eyelids or nails", "Dizziness, headaches", "Hair fall", "Craving ice or non-food items"],
    diagnosis: ["A complete blood count (CBC) shows haemoglobin", "Ferritin and iron studies show iron stores", "Sometimes vitamin B12 and folate"],
    tests: ["CBC (haemoglobin)", "Serum ferritin", "Vitamin B12 and folate"],
    care: ["Iron-rich foods with vitamin C", "Iron tablets or injections if your doctor prescribes them", "Treating heavy periods if they're the cause"],
    doctor: "See a doctor if you feel constantly tired or breathless, or your periods are heavy."
  },
  {
    name: "Period pain (dysmenorrhoea)",
    what: "Cramping pain in the lower tummy around periods. Primary period pain is common and not caused by another condition. Secondary period pain is caused by something like endometriosis, adenomyosis or fibroids.",
    signs: ["Cramps starting just before or at the start of a period", "Pain spreading to the back or thighs", "Nausea, loose stools or headache with periods"],
    diagnosis: ["Usually your history and an examination", "An ultrasound if pain is severe, getting worse, or started later in life"],
    tests: ["Pelvic ultrasound if needed"],
    care: ["Heat pads, gentle movement and rest", "Over-the-counter pain relief, taken as the label says, early in the period", "Hormonal treatments if pain is severe"],
    doctor: "See a doctor if pain stops your daily activities, is getting worse, or doesn't improve with usual pain relief."
  },
  {
    name: "PMS and PMDD",
    what: "PMS is physical and emotional symptoms in the week or two before a period that ease once it starts. PMDD is a severe form where mood symptoms seriously affect life and relationships.",
    signs: ["Bloating, tender breasts, headaches, cravings", "Irritability, low mood, anxiety, crying easily", "PMDD: severe depression, hopelessness, anger or anxiety before periods"],
    diagnosis: ["Tracking symptoms for at least 2 cycles to show they follow your cycle (HerCare logs help here)", "Ruling out other causes like depression or thyroid problems"],
    tests: ["Usually no specific test; your symptom diary matters most"],
    care: ["Regular sleep, movement and meals", "Talking therapies", "Medicines a doctor may prescribe for PMDD"],
    doctor: "See a doctor if symptoms affect your studies, work or relationships. If you ever think about harming yourself, call Tele-MANAS on 14416 or 112."
  },
  {
    name: "Irregular or missed periods",
    what: "Cycles that change a lot in length, or periods that stop. Common causes include stress, big weight changes, intense exercise, PCOS, thyroid problems, high prolactin and pregnancy. Cycles can be irregular for the first few years after periods start.",
    signs: ["Cycles shorter than 21 or longer than 35 days", "Cycle lengths varying by more than 7–9 days", "No period for 3 months or more"],
    diagnosis: ["Your cycle history (your HerCare report)", "A pregnancy test", "Blood tests based on your symptoms"],
    tests: ["Pregnancy test", "TSH and prolactin", "Hormone tests for PCOS", "Ultrasound if needed"],
    care: ["Treating the cause", "Doctors can help regulate cycles when needed"],
    doctor: "See a doctor if you've had no period for 3 months, cycles are often outside 21–35 days, or you bleed between periods."
  }
];

function renderConditions() {
  const box = $("conditionList");
  box.replaceChildren(...CONDITIONS.map(c => el("details", { class: "condition" },
    el("summary", { text: c.name }),
    el("p", { text: c.what }),
    el("h4", { text: "Common signs" }), el("ul", {}, c.signs.map(s => el("li", { text: s }))),
    el("h4", { text: "How doctors diagnose it" }), el("ul", {}, c.diagnosis.map(s => el("li", { text: s }))),
    el("h4", { text: "Tests you might be offered" }), el("ul", {}, c.tests.map(s => el("li", { text: s }))),
    el("h4", { text: "How it's usually managed" }), el("ul", {}, c.care.map(s => el("li", { text: s }))),
    el("div", { class: "notice", text: c.doctor }),
    el("div", { class: "row-btns", style: "margin-bottom:12px" },
      el("button", { type: "button", class: "secondary", text: "Ask MiniDoc about this", onclick: () => { showPage("assistant"); sendToMiniDoc(`Can you explain ${c.name.split(":")[0]} in simple words, and what I should ask my doctor?`); } })))));
}

/* ---------------- PCOS symptom check ---------------- */
const PCOS_QUESTIONS = [
  { id: "young", q: "Did your periods start less than 8 years ago?", options: ["Yes", "No"] },
  { id: "cycles", q: "Are your periods usually more than 35 days apart, fewer than 8 a year, or very unpredictable?", options: ["Yes", "No", "Not sure"] },
  { id: "hair", q: "Do you have noticeable extra hair on your face, chest or tummy?", options: ["Yes", "No"] },
  { id: "acne", q: "Do you have acne that's persistent or hard to treat?", options: ["Yes", "No"] },
  { id: "thin", q: "Is the hair on your scalp thinning?", options: ["Yes", "No"] },
  { id: "blood", q: "Has a blood test shown high testosterone or androgens?", options: ["Yes", "No", "Never tested"] },
  { id: "scan", q: "Has an ultrasound shown polycystic ovaries or many follicles?", options: ["Yes", "No", "Never had one"] }
];

function renderPcosQuiz() {
  const form = $("pcosQuiz");
  form.replaceChildren();
  PCOS_QUESTIONS.forEach(item => {
    const group = el("div", { class: "chips", role: "radiogroup", "aria-label": item.q });
    item.options.forEach(o => group.append(el("label", { class: "chip" },
      el("input", { type: "radio", name: item.id, value: o, class: "sr-only" }), o)));
    group.addEventListener("change", () => group.querySelectorAll("label").forEach(l => l.setAttribute("aria-pressed", String(l.querySelector("input").checked))));
    form.append(el("div", { class: "quiz-q" }, el("p", { text: item.q }), group));
  });
  form.append(el("div", { class: "row-btns" }, el("button", { type: "submit", text: "See my result" })));
}

$("pcosQuiz").addEventListener("submit", e => {
  e.preventDefault();
  const picked = id => { const i = e.target.querySelector(`input[name="${id}"]:checked`); return i ? i.value : null; };
  const a = Object.fromEntries(PCOS_QUESTIONS.map(q => [q.id, picked(q.id)]));
  if (PCOS_QUESTIONS.some(q => !a[q.id])) { showToast("Answer every question to see your result."); return; }
  const teen = a.young === "Yes";
  const ovulation = a.cycles === "Yes";
  const androgens = a.hair === "Yes" || a.acne === "Yes" || a.thin === "Yes" || a.blood === "Yes";
  const ovaries = !teen && a.scan === "Yes";
  const count = [ovulation, androgens, ovaries].filter(Boolean).length;
  const areas = [ovulation && "irregular cycles", androgens && "signs of high androgens", ovaries && "polycystic ovaries on a scan"].filter(Boolean);

  let headline, text;
  if (teen ? ovulation && androgens : count >= 2) {
    headline = "Worth a doctor's visit";
    text = `Your answers include ${areas.join(" and ")}. These are areas doctors look at for PCOS. This is not a diagnosis: thyroid problems, high prolactin and other conditions can look similar and need ruling out with blood tests. Book a visit with a gynaecologist and take your HerCare report.`;
  } else if (count === 1 || ovulation || androgens) {
    headline = "Worth mentioning to a doctor";
    text = `Your answers include ${areas.join(" and ") || "one area"}. On its own this doesn't point to PCOS, but it's worth raising at your next check-up, especially if it continues.`;
  } else {
    headline = "No usual PCOS features in your answers";
    text = "Your answers don't match the usual features of PCOS. If something still worries you, a doctor can help.";
  }
  if (teen) text += " Because your periods started less than 8 years ago, doctors look for both irregular cycles and androgen signs, and don't use ultrasound for PCOS.";
  if (a.cycles === "Not sure") text += " Tracking a few cycles in HerCare will show whether yours are irregular.";

  $("pcosResult").replaceChildren(el("div", { class: "insight-card" },
    el("h3", { text: headline }), el("p", { text }),
    el("button", {
      type: "button", class: "secondary", text: "Discuss this with MiniDoc",
      onclick: () => { showPage("assistant"); sendToMiniDoc(`I did the PCOS symptom check. My answers: ${PCOS_QUESTIONS.map(q => `${q.q} ${a[q.id]}`).join(" ")} What do these mean, and which tests should I ask my doctor about?`); }
    })));
});
