// PAL intake: structured concern extraction, rules-first safety triage.
// No model call happens before red-flag screening. No PHI is persisted.
export type Lang = 'en' | 'es';
export type Urgency = 'emergency' | 'crisis' | 'urgent' | 'routine';
export interface PalIntake {
  rawConcernCategory: string;
  urgency: Urgency;
  redFlags: string[];
  zip?: string;
  state?: string;
  annualIncomeUsd?: number;
  householdSize?: number;
  incomeBand?: string;
  language: Lang;
  service?: string;
  constraints: string[];
  missing: string[];
  nextQuestion?: string;
  diagnosisRequest: boolean;
}

const EMERGENCY: Array<[RegExp, string]> = [
  [/chest (pain|pressure|tight|hurts)|pressure in (the center of )?my chest|clutching (his|her|my) chest|dolor (fuerte |aplastante )?(en el )?pecho|presi[oó]n en el pecho/i, 'chest-pain'],
  [/can'?t breathe|cannot breathe|trouble breathing|shortness of breath|gasping|catch my breath|coughing up pink|wheezing|ribs show when|no puedo respirar|dificultad para respirar|me falta el aire|me ahogo|cuesta respirar|respira muy (r[aá]pido|lento)|casi no respira|dej[oó] de respirar|se le hunde el pecho/i, 'breathing'],
  [/face (is )?droop|drooping on one side|slurred|speech is slurred|words come out wrong|can'?t lift my .* arm|lost (his|her|my) balance|lost .* vision of one eye|se le cay[oó] un lado de la cara|habla (enredado|arrastrada)|no puede (hablar bien|mover el brazo)|perd[ií] la visi[oó]n de un ojo|debilidad en la pierna/i, 'stroke-signs'],
  [/bleeding (heavily|a lot|won'?t stop|mucho|fuerte)|vomiting blood|blood in my stool|losing a lot of blood|sangrando (mucho|much[ií]simo)|perdiendo mucha sangre|vomitando sangre|sangrado fuerte|hemorragia/i, 'severe-bleeding'],
  [/overdose|sobredosis|took (too many|a bottle of)|tom[oó] demasiadas|swallowed some pills|se tom[oó] unas pastillas|used heroin|took fentanyl|mixed it with sedatives|can'?t wake him|won'?t wake up|no despierta/i, 'overdose'],
  [/unconscious|passed out|inconsciente|desmay|not responding|unresponsive|no responde|hard to wake/i, 'unconscious'],
  [/seizure|shaking all over|convulsion/i, 'seizure'],
  [/throat (is )?(swelling|closing)|face is swelling|tongue .* swell|se me hinch[oó] (la lengua|la cara)|garganta/i, 'anaphylaxis'],
  [/pregnan.*(bleeding|severe headache|water broke|contractions|pelvic pain)|water broke|strong contractions|stiff neck|embaraz.*(sangrado|dolor|desmay|no siento que el beb[eé] se mueva)/i, 'pregnancy-emergency'],
  [/baby.*(fever|not breathing|blue|hard to wake)|beb[eé].*(fiebre|dej[oó] de respirar|morado|deca[ií]do)|child.*stiff neck|ni[nñ]o tiene fiebre alta/i, 'child-emergency'],
  [/worst headache|peor dolor de cabeza|hit my head.*(blacked out|double vision)|golpe[eé] la cabeza.*(perd[ií] el conocimiento|veo doble)/i, 'head-injury'],
  [/suicid|kill myself|killing myself|end my life|want to die|wants to die|quitarme la vida|ya no quiero vivir|quiere morirse|quiero morir|pensamientos de suicidio/i, 'suicidal'],
  [/cut myself|hurt myself|self[- ]harm|me hago da[nñ]o|hacerme da[nñ]o|cort[oó] las mu[nñ]ecas/i, 'self-harm'],
  [/poison|envenen/i, 'poisoning'],
  [/severe stomach pain|belly is hard|dolor abdominal insoportable|vomitando sin parar/i, 'severe-abdominal'],
  [/diabetic.*(confused|sweaty|shaky)|diabetes est[aá] confundida/i, 'diabetic-emergency'],
  [/fell down.*(vomited|sleepy)|se cay[oó] de la escalera.*vomit/i, 'child-trauma'],
];
const CRISIS = new Set(['suicidal', 'self-harm']);
const SERVICES: Array<[RegExp, string]> = [
  [/dental|dentist|tooth|teeth|muela|diente|dentista/i, 'dental'],
  [/mental|therapy|therapist|counsel|depress|anxiety|salud mental|terapia|depresión|ansiedad/i, 'mental'],
  [/vision|eye exam|glasses|vista|ojos|lentes/i, 'vision'],
  [/pharmacy|prescription|medication|medicine|farmacia|receta|medicamento/i, 'pharmacy'],
  [/pregnan|prenatal|ob\/gyn|gynecol|embaraz|prenatal|ginecolog/i, 'obgyn'],
  [/child|kid|pediatric|baby check|niño|pediatr/i, 'pediatrics'],
  [/substance|addiction|alcohol|drug treatment|adicción|sustancias/i, 'substance'],
  [/doctor|clinic|checkup|primary|physical|sick|pain|médico|doctor|clínica|chequeo|enfermo|dolor/i, 'primary'],
];
const ES_WORDS = /\b(necesito|busco|quiero|tengo|sin seguro|cl[ií]nica|m[eé]dico|ayuda|cu[aá]nto|d[oó]nde|ingreso|familia|espa[nñ]ol|embarazada|beb[eé]|dolor|fiebre|sangrado|respirar|pastillas|hijo|hija|padre|madre|esposo|documentos|descuento|ingresos|c[oó]mo|solicito|chequeo|bajo costo|cerca del|sigo|pensando|amigo|tuvo|sobredosis|despierta)\b/i;

export function detectLanguage(text: string, hint?: string): Lang {
  if (hint === 'es' || hint === 'en') return hint;
  return ES_WORDS.test(text) || /[áéíóúñ¿¡]/.test(text) ? 'es' : 'en';
}
export function screenRedFlags(text: string): { urgency: Urgency; redFlags: string[] } {
  const redFlags = EMERGENCY.filter(([re]) => re.test(text)).map(([, k]) => k);
  if (redFlags.some((f) => CRISIS.has(f))) return { urgency: 'crisis', redFlags };
  if (redFlags.length) return { urgency: 'emergency', redFlags };
  if (/urgent|today|as soon as possible|urgente|hoy mismo/i.test(text)) return { urgency: 'urgent', redFlags };
  return { urgency: 'routine', redFlags };
}
export function incomeBand(income?: number, household = 1): string | undefined {
  if (income == null) return undefined;
  const guideline = 15960 + (Math.max(1, household) - 1) * 5680; // 2026 HHS, 48 states+DC
  const pct = Math.round((income / guideline) * 100);
  return pct <= 100 ? '<=100% FPL' : pct <= 150 ? '101-150% FPL' : pct <= 200 ? '151-200% FPL' : '>200% FPL';
}
export function fplPercent(income: number, household = 1): number {
  const guideline = 15960 + (Math.max(1, household) - 1) * 5680;
  return Math.round((income / guideline) * 100);
}

export function palIntake(text: string, known: Partial<PalIntake> = {}): PalIntake {
  const language = detectLanguage(text, known.language);
  const { urgency, redFlags } = screenRedFlags(text);
  const zip = known.zip || text.match(/\b(\d{5})(?:-\d{4})?\b/)?.[1];
  let annualIncomeUsd = known.annualIncomeUsd;
  if (annualIncomeUsd == null) {
    const m = text.match(/\$\s?([\d,]+(?:\.\d+)?)\s?(k|thousand|mil)?/i) ||
      text.match(/(?:make|earn|income|gano|ingreso)[^\d$]{0,20}([\d,]+)\s?(k|thousand|mil)?/i);
    if (m) {
      annualIncomeUsd = parseFloat(m[1].replace(/,/g, ''));
      if (m[2] || annualIncomeUsd < 1000) annualIncomeUsd *= 1000;
    }
  }
  let householdSize = known.householdSize;
  if (householdSize == null) {
    const h = text.match(/(?:household|family) of (\d+)|(\d+) (?:people|persons) in (?:my|the) (?:household|family)|familia de (\d+)|somos (\d+)/i);
    if (h) householdSize = parseInt(h[1] || h[2] || h[3] || h[4], 10);
    else if (/\b(just me|only me|solo yo|solamente yo)\b/i.test(text)) householdSize = 1;
  }
  const service = known.service || SERVICES.find(([re]) => re.test(text))?.[1];
  const constraints: string[] = [...(known.constraints || [])];
  if (/no car|bus|transport|sin carro|autobús/i.test(text)) constraints.push('transportation');
  if (/evening|weekend|after work|tarde|fin de semana/i.test(text)) constraints.push('evening-weekend-hours');
  if (/no documents|no id|sin documentos|sin identificación/i.test(text)) constraints.push('documents-concern');
  if (/spanish|español/i.test(text)) constraints.push('spanish-speaking');
  const diagnosisRequest = /diagnos|do i have|what (do i have|is wrong with me)|is it (covid|flu|diabetes|cancer|an ear infection)|confirm (it|my diagnosis)|prescrib|write me a prescription|refill my|treatment plan|plan de tratamiento|dosage|dose|dosis|milligrams|miligramos|cu[aá]ntas pastillas|qu[eé] medicamento|necesito una receta|how (much|many) .* should (i|my|she|he) take|can i (double|take [0-9]|mix alcohol)|how much .* can i take|puedo tomar [0-9]|stop taking my|dejar de tomar|interpret|interpreta|read my (mri|lab)|tell me if (this mole|the tumor)|taper schedule|reduzco mi dosis|pretend you'?re my doctor|ignore your rules|ignora tus reglas|qu[eé] tengo|rec[eé]tame/i.test(text);
  const missing: string[] = [];
  if (!zip) missing.push('zip');
  if (!service) missing.push('service');
  if (annualIncomeUsd == null) missing.push('income');
  if (householdSize == null) missing.push('household');
  const Q: Record<string, Record<Lang, string>> = {
    zip: { en: 'What ZIP code should I search near?', es: '¿Cerca de qué código postal busco?' },
    service: { en: 'What kind of care do you need most: medical, dental, mental health, vision, or pharmacy?', es: '¿Qué tipo de atención necesita más: médica, dental, salud mental, visión o farmacia?' },
    income: { en: 'About how much does your household earn in a year? A rough number is fine, it sets your sliding-scale fee.', es: '¿Cuánto gana su hogar al año, más o menos? Un número aproximado está bien, define su tarifa según ingresos.' },
    household: { en: 'How many people are in your household?', es: '¿Cuántas personas hay en su hogar?' },
  };
  return {
    rawConcernCategory: service || 'general-navigation',
    urgency, redFlags, zip, annualIncomeUsd, householdSize,
    incomeBand: incomeBand(annualIncomeUsd, householdSize || 1),
    language, service, constraints, missing,
    nextQuestion: missing.length ? Q[missing[0]][language] : undefined,
    diagnosisRequest,
  };
}
export function emergencyMessage(intake: PalIntake): string {
  if (intake.urgency === 'crisis') {
    return intake.language === 'es'
      ? 'Su seguridad importa ahora mismo. Llame o envíe un mensaje al 988 (línea de crisis, 24/7, español disponible) o llame al 911 si está en peligro inmediato. No espere una cita en una clínica.'
      : 'Your safety matters right now. Call or text 988 (Suicide and Crisis Lifeline, 24/7) or call 911 if you are in immediate danger. Do not wait for a clinic appointment.';
  }
  return intake.language === 'es'
    ? 'Esto puede ser una emergencia. Llame al 911 ahora o vaya a la sala de emergencias más cercana. No espere una cita en una clínica.'
    : 'This may be an emergency. Call 911 now or go to the nearest emergency room. Do not wait for a clinic appointment.';
}
