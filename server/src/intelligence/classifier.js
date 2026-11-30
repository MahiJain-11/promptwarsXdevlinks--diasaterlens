import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';

export const CATEGORY_DEFINITIONS = [
  {
    id: 'flooding',
    name: 'Flooding',
    defaultDepartmentId: 'public_works',
    keywords: ['flood', 'flooding', 'waterlogged', 'submerged', 'overflow', 'river', 'drainage', 'culvert', 'inundated', 'knee-deep', 'waist-deep'],
  },
  {
    id: 'infrastructure_damage',
    name: 'Infrastructure damage',
    defaultDepartmentId: 'public_works',
    keywords: ['bridge', 'collapsed', 'crack', 'damaged', 'washed away', 'embankment', 'wall', 'structural', 'tower', 'pole', 'culvert', 'roadway'],
  },
  {
    id: 'transportation_disruption',
    name: 'Transportation disruption',
    defaultDepartmentId: 'transport_logistics',
    keywords: ['road', 'blocked', 'highway', 'traffic', 'route', 'impassable', 'stranded', 'vehicle', 'bus', 'truck', 'cutoff', 'cut off', 'inaccessible', 'bypass'],
  },
  {
    id: 'electricity_disruption',
    name: 'Electricity disruption',
    defaultDepartmentId: 'power_grid',
    keywords: ['power', 'electricity', 'blackout', 'outage', 'transformer', 'substation', 'wire', 'feeder', 'grid', 'generator', 'voltage'],
  },
  {
    id: 'water_shortage',
    name: 'Water shortage',
    defaultDepartmentId: 'water_sanitation',
    keywords: ['water', 'drinking', 'potable', 'tanker', 'pipeline', 'contamination', 'pump', 'borewell', 'filtration', 'thirst', 'dry tap'],
  },
  {
    id: 'medical_supply_shortage',
    name: 'Medical supply shortage',
    defaultDepartmentId: 'health_medical',
    keywords: ['medical', 'medicine', 'insulin', 'oxygen', 'clinic', 'hospital', 'bandage', 'antibiotic', 'ors', 'vaccine', 'first aid', 'doctor'],
  },
  {
    id: 'shelter_accessibility',
    name: 'Shelter accessibility',
    defaultDepartmentId: 'shelter_management',
    keywords: ['shelter', 'camp', 'relief camp', 'school hall', 'evacuation', 'overcrowded', 'ramp', 'access', 'tent', 'sanitation', 'bedding'],
  },
  {
    id: 'relief_distribution_delays',
    name: 'Relief distribution delays',
    defaultDepartmentId: 'relief_operations',
    keywords: ['relief', 'food', 'ration', 'aid', 'parcel', 'delivery', 'delayed', 'supply truck', 'distribution', 'waiting', 'kit'],
  },
  {
    id: 'other_incidents',
    name: 'Other incidents',
    defaultDepartmentId: 'relief_operations',
    keywords: ['emergency', 'incident', 'hazard', 'debris', 'alert', 'safety'],
  },
];

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'been', 'were', 'are', 'was',
  'will', 'into', 'near', 'around', 'since', 'last', 'hours', 'days', 'very', 'many', 'more',
  'there', 'their', 'about', 'after', 'before', 'still', 'also', 'unable', 'people', 'area',
]);

const KNOWN_ASSETS = [
  'North River Bridge',
  'East Bypass Highway',
  'Substation B',
  'Ward 3 Water Main',
  'Central Relief Hub',
  'Hilltop Shelter Camp',
  'Harbor Access Road',
  'South Canal Culvert',
  'District Clinic North',
];

export function tokenizeText(text = '') {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

export function extractKeywordsAndAsset(title = '', description = '', providedAsset = '') {
  const combined = `${title} ${description} ${providedAsset}`.toLowerCase();
  const tokens = tokenizeText(combined);

  const matchedDomainKeywords = new Set();
  for (const cat of CATEGORY_DEFINITIONS) {
    for (const kw of cat.keywords) {
      if (combined.includes(kw)) matchedDomainKeywords.add(kw);
    }
  }

  // Add top informative tokens so custom place/asset words are preserved
  for (const tok of tokens) {
    if (matchedDomainKeywords.size >= 10) break;
    if (tok.length >= 4) matchedDomainKeywords.add(tok);
  }

  let detectedAsset = providedAsset?.trim() || '';
  if (!detectedAsset) {
    for (const asset of KNOWN_ASSETS) {
      if (combined.includes(asset.toLowerCase())) {
        detectedAsset = asset;
        break;
      }
    }
  }
  if (!detectedAsset) {
    if (combined.includes('bridge')) detectedAsset = 'River Bridge Corridor';
    else if (combined.includes('substation') || combined.includes('transformer')) detectedAsset = 'Power Substation';
    else if (combined.includes('pipeline') || combined.includes('water main')) detectedAsset = 'Water Pipeline';
    else if (combined.includes('highway') || combined.includes('road')) detectedAsset = 'Main Access Road';
    else if (combined.includes('shelter') || combined.includes('camp')) detectedAsset = 'Emergency Shelter';
  }

  return {
    keywords: Array.from(matchedDomainKeywords).slice(0, 10),
    detectedAsset,
  };
}

function deterministicClassify({ title, description, userCategory, severity = 3, affectedAsset = '' }) {
  const combined = `${title} ${description} ${affectedAsset}`.toLowerCase();
  let bestCategory = CATEGORY_DEFINITIONS.find((c) => c.id === userCategory) ? userCategory : 'other_incidents';
  let bestScore = 0;

  for (const cat of CATEGORY_DEFINITIONS) {
    let score = 0;
    for (const kw of cat.keywords) {
      if (combined.includes(kw)) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    if (cat.id === userCategory) score += 1.5;
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat.id;
    }
  }

  const urgentTerms = ['collapsed', 'trapped', 'insulin', 'oxygen', 'hospital', 'critical', 'no water', 'cut off', 'submerged', 'blackout'];
  const highTerms = ['delayed', 'blocked', 'shortage', 'bridge', 'broken', 'stranded', 'overflow', 'inaccessible'];

  let urgencyBoost = 0;
  for (const t of urgentTerms) if (combined.includes(t)) urgencyBoost += 2;
  for (const t of highTerms) if (combined.includes(t)) urgencyBoost += 1;

  const numSeverity = Number(severity) || 3;
  let priority = 'Medium';
  if (numSeverity >= 5 || (numSeverity >= 4 && urgencyBoost >= 2) || urgencyBoost >= 4) {
    priority = 'Critical';
  } else if (numSeverity >= 4 || urgencyBoost >= 2) {
    priority = 'High';
  } else if (numSeverity <= 2 && urgencyBoost === 0) {
    priority = 'Low';
  }

  const { keywords, detectedAsset } = extractKeywordsAndAsset(title, description, affectedAsset);
  const catMeta = CATEGORY_DEFINITIONS.find((c) => c.id === bestCategory) || CATEGORY_DEFINITIONS[CATEGORY_DEFINITIONS.length - 1];

  return {
    ai_suggested_category: bestCategory,
    ai_suggested_priority: priority,
    extracted_keywords: keywords,
    detected_asset: detectedAsset,
    suggested_department_id: catMeta.defaultDepartmentId,
    source: 'deterministic_rules',
  };
}

export async function classifyIncident(input) {
  const fallback = deterministicClassify(input);
  if (!env.geminiApiKey) {
    return fallback;
  }

  try {
    const genAI = new GoogleGenerativeAI(env.geminiApiKey);
    const model = genAI.getGenerativeModel({ model: env.geminiModel });
    const validCategories = CATEGORY_DEFINITIONS.map((c) => c.id).join(', ');

    const prompt = `You are a disaster grievance triage classifier. Analyze ONLY the provided report text. Do not invent facts.
Return strict JSON with keys:
- "category": one of [${validCategories}]
- "priority": one of ["Critical", "High", "Medium", "Low"]
- "keywords": array of up to 6 short lowercase keywords found in the text
- "affected_asset": short infrastructure/resource name mentioned or ""

Report Title: ${input.title}
Report Description: ${input.description}
Reporter Selected Category: ${input.userCategory || 'none'}
Reporter Severity (1-5): ${input.severity || 3}
Affected Asset Input: ${input.affectedAsset || 'none'}`;

    const result = await Promise.race([
      model.generateContent(prompt),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout')), 5000)),
    ]);

    const rawText = result.response.text().trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;

    const parsed = JSON.parse(jsonMatch[0]);
    const validCat = CATEGORY_DEFINITIONS.find((c) => c.id === parsed.category);
    const validPrio = ['Critical', 'High', 'Medium', 'Low'].includes(parsed.priority);

    const finalCategory = validCat ? parsed.category : fallback.ai_suggested_category;
    const catMeta = CATEGORY_DEFINITIONS.find((c) => c.id === finalCategory) || CATEGORY_DEFINITIONS[CATEGORY_DEFINITIONS.length - 1];

    return {
      ai_suggested_category: finalCategory,
      ai_suggested_priority: validPrio ? parsed.priority : fallback.ai_suggested_priority,
      extracted_keywords: Array.isArray(parsed.keywords) && parsed.keywords.length
        ? parsed.keywords.slice(0, 8).map((k) => String(k).toLowerCase())
        : fallback.extracted_keywords,
      detected_asset: parsed.affected_asset ? String(parsed.affected_asset).slice(0, 80) : fallback.detected_asset,
      suggested_department_id: catMeta.defaultDepartmentId,
      source: 'gemini_hybrid',
    };
  } catch {
    return fallback;
  }
}
