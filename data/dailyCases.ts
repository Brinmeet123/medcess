/**
 * Daily Case schedule. SERVER ONLY — do not import this module from a client component.
 * The homepage receives a public projection that omits the answer, later clues, and explanation.
 *
 * Adding a future date: append one object to `DAILY_PUZZLES`. Set `date` to the UTC
 * calendar day (`YYYY-MM-DD`). Use a new opaque `id`. Do not change game logic.
 * A day with no object shows the unscheduled state. The same date always maps to the
 * same puzzle across deploys because the assignment lives in this list, and an
 * attempt stores `puzzleId` so midnight cannot swap a case that is already underway.
 *
 * Clue 1 is public. Each later string stays on the server until an incorrect guess
 * unlocks it. `aliases` are extra accepted names for this puzzle only.
 */

export type DailyPuzzle = {
  id: string
  date: string
  diagnosisId: string
  aliases?: Record<string, string>
  clues: readonly [string, string, string, string, string]
  explanation: string
  relatedScenarioId?: string
}

export const DAILY_PUZZLES: readonly DailyPuzzle[] = [
  {
    id: 'daily-2026-12-08',
    date: '2026-12-08',
    diagnosisId: 'stemi',
    aliases: {
      'heart attack': 'stemi',
      mi: 'stemi',
      'myocardial infarction': 'stemi',
    },
    relatedScenarioId: 'chest-pain-er',
    clues: [
      'A 58-year-old warehouse supervisor stops work because of tightness in the center of the chest that started while climbing a mezzanine ladder.',
      'The tightness spreads into the left arm and jaw. They are sweaty and nauseated. It has lasted about 40 minutes and is not worse with a deep breath.',
      'Heart rate is 108 and blood pressure is 158/94. The lungs are clear. Pressing on the chest wall does not reproduce the pain.',
      'The tracing shows elevation of the ST segment in the inferior leads, with reciprocal changes. A first blood test for heart-muscle injury is already above the reference range.',
      'Rest has not cleared the pain. The tracing and the injury marker are both abnormal, and the pain began at peak exertion.',
    ],
    explanation:
      'Exertional pressure with arm and jaw spread, autonomic symptoms, ST-segment elevation, and an early injury marker fit acute coronary occlusion. Chest-wall tenderness and pleuritic pain are absent, which makes a muscle strain or a lung-lining cause less likely.',
  },
  {
    id: 'daily-2026-12-09',
    date: '2026-12-09',
    diagnosisId: 'subarachnoid_hemorrhage',
    aliases: {
      sah: 'subarachnoid_hemorrhage',
      'subarachnoid bleed': 'subarachnoid_hemorrhage',
    },
    relatedScenarioId: 'sudden-headache-er',
    clues: [
      'A 46-year-old editor is brought in after a headache that hit at full force while they were washing dishes. They describe it as the worst pain they have ever felt.',
      'The pain peaked in seconds. Light bothers them. They vomited once. There is no fever and no recent head injury.',
      'They prefer to keep the neck still. A brief exam shows no one-sided weakness. Blood pressure is 178/96.',
      'A head CT done within the hour shows bright blood outlining the brainstem cisterns.',
      'The headache was sudden and maximal at onset, and the scan shows blood in the space around the brain rather than a tumor or a sinus problem.',
    ],
    explanation:
      'A thunderclap headache with vomiting, neck stiffness, and CT blood in the basal cisterns is bleeding into the subarachnoid space. The sudden maximal onset argues against a typical migraine, and there is no fever to suggest meningitis.',
  },
  {
    id: 'daily-2026-12-10',
    date: '2026-12-10',
    diagnosisId: 'pe',
    aliases: {
      pe: 'pe',
      'pulmonary embolus': 'pe',
      'blood clot in the lung': 'pe',
    },
    relatedScenarioId: 'acute-sob-er',
    clues: [
      'A 34-year-old traveler becomes short of breath on the walk from the airport curb. The flight was overnight and they barely left the seat.',
      'They also notice a sharp catch on the right side of the chest when they inhale. The left calf has been swollen since yesterday.',
      'Heart rate is 118, respiratory rate is 24, and oxygen is 91% on room air. The lungs sound clear.',
      'A blood test for clot breakdown is markedly elevated. The chest radiograph does not show a focal pneumonia.',
      'CT of the chest arteries shows a filling defect in a right-sided pulmonary artery branch.',
    ],
    explanation:
      'Sudden dyspnea, pleuritic pain, a swollen calf after prolonged sitting, hypoxia with clear lungs, and a filling defect in a pulmonary artery fit a clot in the lung. A normal radiograph makes pneumonia a weaker explanation for this degree of hypoxia.',
  },
  {
    id: 'daily-2026-12-11',
    date: '2026-12-11',
    diagnosisId: 'appendicitis',
    aliases: {
      appy: 'appendicitis',
      'acute appendicitis': 'appendicitis',
    },
    relatedScenarioId: 'rlq-abdominal-pain',
    clues: [
      'A 19-year-old student comes in with a day of abdominal discomfort that began around the navel and is steadily worse. They can still walk, and they have not vomited.',
      'The discomfort has moved to the lower right abdomen. Coughing and walking make it sharper, and their appetite is gone.',
      'Temperature is 38.1°C. There is localized tenderness and guarding low on the right. Bowel sounds are present.',
      'The white blood cell count is 14,000 with a left shift. The urine dipstick is bland.',
      'Ultrasound shows a dilated blind-ending tubular structure in the right lower abdomen with inflamed fat around it.',
    ],
    explanation:
      'Pain that migrates to the right lower abdomen, fever, a raised white count, and a dilated blind-ending structure on ultrasound point to an inflamed appendix. Bland urine makes a urinary infection unlikely.',
  },
  {
    id: 'daily-2026-12-12',
    date: '2026-12-12',
    diagnosisId: 'sepsis',
    aliases: {
      'septic shock': 'sepsis',
      septicemia: 'sepsis',
    },
    relatedScenarioId: 'fever-confusion',
    clues: [
      'A 72-year-old retired teacher is confused compared with yesterday. The family says they were sharp at breakfast and drowsy by evening.',
      'They have been coughing for two days and feel cold and hot by turns. There is no rash and no new weakness on one side.',
      'Temperature is 39.2°C, heart rate 122, blood pressure 88/54, and respiratory rate 26. Oxygen is 93% on room air.',
      'Lactate is elevated. The white count is high, and a chest radiograph shows a dense lower-lobe opacity.',
      'Blood pressure stays low after an initial fluid bolus, and the confusion tracks with fever and the new lung opacity rather than a focal stroke exam.',
    ],
    explanation:
      'Fever, a lung opacity, low blood pressure, a fast heart rate, confusion, and a raised lactate are a dysregulated response to infection. The exam is not a one-sided stroke pattern, and the low pressure plus lactate mark this as more than an uncomplicated cough.',
  },
  {
    id: 'daily-2026-12-13',
    date: '2026-12-13',
    diagnosisId: 'migraine',
    aliases: {
      migraine: 'migraine',
      'migraine headache': 'migraine',
    },
    clues: [
      'A 24-year-old graduate student has a one-sided throbbing headache that built over an hour. They have had similar spells a few times this year.',
      'Before the pain, they saw a zigzag bright line that spread across the vision for about twenty minutes and then faded.',
      'Light and sound make it worse. They feel nauseated and want a dark room. The neck is supple and there is no fever.',
      'The neurologic exam after the visual symptom fades is normal. The headache is moderate, not sudden at peak, and matches their prior spells.',
      'They improve with rest in the dark. There is no thunderclap onset, no rash, and no persistent weakness.',
    ],
    explanation:
      'A reversible visual aura, then a one-sided throbbing headache with light sensitivity and nausea, and a normal exam, fits migraine with aura. The gradual build and prior similar spells argue against bleeding or meningitis.',
  },
  {
    id: 'daily-2026-12-14',
    date: '2026-12-14',
    diagnosisId: 'dka',
    aliases: {
      dka: 'dka',
      'diabetic ketoacidosis': 'dka',
    },
    clues: [
      'A 17-year-old who has type 1 diabetes is breathing deeply and feels thirsty. They ran out of insulin two days ago.',
      'They have been urinating often and vomiting since morning. A fruity odor is noticeable on the breath.',
      'Glucose on arrival is 486 mg/dL. Heart rate is 120 and the mucous membranes are dry.',
      'Venous blood gas shows a low pH, and serum bicarbonate is low. Urine ketones are strongly positive.',
      'The story is missed insulin plus high glucose, deep breathing, and ketoacids — not a simple stomach virus alone.',
    ],
    explanation:
      'Missed insulin, very high glucose, ketones, a low bicarbonate, and deep breathing are diabetic ketoacidosis. The fruity breath and acidosis separate this from hyperglycemia without ketoacidosis.',
  },
  {
    id: 'daily-2026-12-15',
    date: '2026-12-15',
    diagnosisId: 'pneumonia',
    aliases: {
      pneumonia: 'pneumonia',
      'community acquired pneumonia': 'pneumonia',
    },
    clues: [
      'A 45-year-old bus driver has had fever and a productive cough for three days. They feel short of breath on one flight of stairs.',
      'The cough brings up yellow sputum. There is no calf swelling and no sudden pleuritic pain at rest.',
      'Temperature is 38.6°C, heart rate 104, and oxygen 94% on room air. There are crackles at the right base.',
      'The white count is elevated. A chest radiograph shows a focal right-lower opacity.',
      'Symptoms built over days with fever, sputum, crackles, and a focal opacity, without a long-haul clot story.',
    ],
    explanation:
      'Several days of fever, productive cough, focal crackles, and a lobar opacity are pneumonia. The gradual course and focal findings fit a lung infection better than a sudden pulmonary clot.',
  },
  {
    id: 'daily-2026-12-16',
    date: '2026-12-16',
    diagnosisId: 'gerd',
    aliases: {
      gerd: 'gerd',
      reflux: 'gerd',
      'acid reflux': 'gerd',
      heartburn: 'gerd',
    },
    clues: [
      'A 39-year-old teacher notices burning behind the breastbone after large late dinners. It has been coming and going for a month.',
      'The burn is worse when they lie flat and better after an antacid. It does not travel to the arm and is not tied to climbing stairs.',
      'Exertion does not bring it on. The exam is comfortable. Heart rate and blood pressure are normal.',
      'An electrocardiogram is normal, and a heart-muscle injury marker is within range.',
      'The pattern is meal-related burning that improves with antacid, with a normal tracing and injury marker.',
    ],
    explanation:
      'Post-meal burning that worsens when lying flat and eases with antacid, without exertional pressure or an abnormal tracing, fits reflux. The normal injury marker argues against an acute coronary event.',
  },
  {
    id: 'daily-2026-12-17',
    date: '2026-12-17',
    diagnosisId: 'cellulitis',
    aliases: {
      cellulitis: 'cellulitis',
      'skin infection': 'cellulitis',
    },
    clues: [
      'A 60-year-old gardener has a warm red patch on the lower leg that has spread since yesterday. A small scratch from a rose bush is in the middle of it.',
      'The area is tender and slightly swollen. They have a low-grade fever and no chest pain.',
      'Temperature is 38.0°C. The redness is poorly demarcated and warm. Pulses in the foot are present.',
      'The white count is mildly high. There is no crepitus, no purple bullae, and no rapidly advancing pain out of proportion.',
      'A local skin break, spreading warmth and redness, and a mild fever without gas in the tissues fit a skin and soft-tissue infection.',
    ],
    explanation:
      'Spreading warm redness around a scratch with fever and a raised white count is cellulitis. The lack of crepitus or pain out of proportion makes a deeper gas-forming infection less likely on this visit.',
  },
  {
    id: 'daily-2026-12-18',
    date: '2026-12-18',
    diagnosisId: 'cholecystitis',
    aliases: {
      cholecystitis: 'cholecystitis',
      'gallbladder inflammation': 'cholecystitis',
      'acute cholecystitis': 'cholecystitis',
    },
    clues: [
      'A 52-year-old cook has steady pain under the right ribs that started an hour after a fried meal. It has lasted six hours.',
      'The pain reaches the right shoulder blade. They feel nauseated. It is not a migrating pain from the navel.',
      'Temperature is 38.3°C. There is tenderness under the right ribs, and they catch their breath when that spot is pressed during inspiration.',
      'Liver tests are only mildly abnormal. The white count is high. The urine is not dark with a biliary obstruction pattern.',
      'Ultrasound shows gallstones, a thickened gallbladder wall, and fluid around the gallbladder.',
    ],
    explanation:
      'Prolonged post-meal right-upper pain, fever, a halted breath on palpation, and ultrasound stones with wall thickening and pericholecystic fluid fit acute gallbladder inflammation. The pain did not migrate from the navel the way appendicitis often does.',
  },
] as const

const byDate = new Map(DAILY_PUZZLES.map((puzzle) => [puzzle.date, puzzle]))
const byId = new Map(DAILY_PUZZLES.map((puzzle) => [puzzle.id, puzzle]))

export function getPuzzleByDate(date: string): DailyPuzzle | null {
  return byDate.get(date) ?? null
}

export function getPuzzleById(id: string): DailyPuzzle | null {
  return byId.get(id) ?? null
}

export function listScheduledDates(): string[] {
  return DAILY_PUZZLES.map((puzzle) => puzzle.date)
}
