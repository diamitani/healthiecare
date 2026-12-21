import * as XLSX from 'xlsx';
import type { Clinic, InsuranceProgram, StateSeedStatus } from '../types/healthie.ts';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeSql(value: unknown): string {
  return `'${String(value ?? '').replace(/'/g, "''")}'`;
}

export function clinicToFlatRow(c: Clinic) {
  return {
    ID: c.id,
    Slug: c.slug,
    Clinic_Name: c.name,
    Clinic_Type: c.clinicType,
    Cost_Type: c.costType,
    Street_Address: c.address,
    Neighborhood: c.neighborhood || '',
    City: c.city,
    State: c.state,
    ZIP: c.zip,
    Latitude: c.lat,
    Longitude: c.lng,
    Phone: c.phone,
    Website: c.website,
    Max_FPL_Percent: c.slidingScaleMaxFpl,
    Fee_Summary: c.feeSummary,
    Accepts_Uninsured: c.acceptsUninsured ? 'Yes' : 'No',
    Walk_In_Available: c.walkIn ? 'Yes' : 'No',
    Services: c.services.join('; '),
    Languages: c.languages.join('; '),
    Documents_Required: c.docsRequired,
    Mon_Fri_Hours: c.hours.mon.closed ? 'Closed' : `${c.hours.mon.open}-${c.hours.mon.close}`,
    Saturday_Hours: c.hours.sat.closed ? 'Closed' : `${c.hours.sat.open}-${c.hours.sat.close}`,
    Source_Name: c.sourceName,
    Source_URL: c.sourceUrl || '',
    Last_Verified_At: c.lastVerifiedAt,
  };
}

export function buildMasterCsv(clinics: Clinic[]): string {
  const rows = clinics.map(clinicToFlatRow);
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]) as Array<keyof (typeof rows)[0]>;
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => headers.map((h) => escapeCsvCell(r[h])).join(',')),
  ];
  return lines.join('\n');
}

export function buildMasterWorkbookBuffer(
  clinics: Clinic[],
  states: StateSeedStatus[],
  insurancePrograms: InsuranceProgram[]
): ArrayBuffer {
  const wb = XLSX.utils.book_new();

  const clinicRows = clinics.map(clinicToFlatRow);
  const clinicSheet = XLSX.utils.json_to_sheet(clinicRows);
  XLSX.utils.book_append_sheet(wb, clinicSheet, 'Master Clinics');

  const stateRows = states.map((s) => ({
    State_Code: s.code,
    State_Name: s.name,
    Status: s.status,
    Indexed_Clinics: s.clinicsCount,
    Source_Engine: s.sourceEngine,
    Last_Seeded_At: s.lastSeededAt || '',
    Citation_Count: s.citations.length,
  }));
  const stateSheet = XLSX.utils.json_to_sheet(stateRows);
  XLSX.utils.book_append_sheet(wb, stateSheet, 'State Coverage A-Z');

  const insRows = insurancePrograms.map((p) => ({
    ID: p.id,
    Program_Name: p.name,
    Type: p.programType,
    State: p.state,
    Min_FPL: p.minFpl,
    Max_FPL: p.maxFpl,
    Medicaid_Expansion_Required: p.medicaidExpansionRequired ? 'Yes' : 'No',
    Cost_Summary: p.costSummary,
    Documents_Required: p.docsRequired,
    Apply_URL: p.applyUrl,
    Last_Verified_At: p.lastVerifiedAt,
  }));
  const insSheet = XLSX.utils.json_to_sheet(insRows);
  XLSX.utils.book_append_sheet(wb, insSheet, 'Insurance Programs');

  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

export function buildSupabaseUpsertSql(
  clinics: Clinic[],
  insurancePrograms: InsuranceProgram[]
): string {
  const lines: string[] = [
    '-- Healthie Master Indexed Clinics & Insurance Programs — Supabase SQL Export',
    `-- Generated ${new Date().toISOString()} (${clinics.length} clinics, ${insurancePrograms.length} programs)`,
    '',
    'BEGIN;',
    '',
  ];

  for (const c of clinics) {
    lines.push(
      `INSERT INTO public.clinics (id, slug, name, clinic_type, cost_type, address, neighborhood, city, state, zip, lat, lng, phone, website, sliding_scale_max_fpl, fee_summary, accepts_uninsured, walk_in, services, languages, docs_required, hours_json, source_name, source_url, last_verified_at) VALUES (${[
        escapeSql(c.id),
        escapeSql(c.slug),
        escapeSql(c.name),
        escapeSql(c.clinicType),
        escapeSql(c.costType),
        escapeSql(c.address),
        escapeSql(c.neighborhood || ''),
        escapeSql(c.city),
        escapeSql(c.state),
        escapeSql(c.zip),
        Number(c.lat) || 0,
        Number(c.lng) || 0,
        escapeSql(c.phone),
        escapeSql(c.website),
        Math.round(Number(c.slidingScaleMaxFpl) || 200),
        escapeSql(c.feeSummary),
        c.acceptsUninsured ? 'TRUE' : 'FALSE',
        c.walkIn ? 'TRUE' : 'FALSE',
        `${escapeSql(JSON.stringify(c.services))}::jsonb`,
        `${escapeSql(JSON.stringify(c.languages))}::jsonb`,
        escapeSql(c.docsRequired),
        `${escapeSql(JSON.stringify(c.hours))}::jsonb`,
        escapeSql(c.sourceName),
        escapeSql(c.sourceUrl || ''),
        escapeSql(c.lastVerifiedAt),
      ].join(', ')}) ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address, phone = EXCLUDED.phone, website = EXCLUDED.website, fee_summary = EXCLUDED.fee_summary, services = EXCLUDED.services, languages = EXCLUDED.languages, docs_required = EXCLUDED.docs_required, hours_json = EXCLUDED.hours_json, last_verified_at = EXCLUDED.last_verified_at, updated_at = NOW();`
    );
  }

  lines.push('');
  for (const p of insurancePrograms) {
    lines.push(
      `INSERT INTO public.insurance_programs (id, slug, name, program_type, state, medicaid_expansion_required, min_fpl, max_fpl, cost_summary, docs_required, apply_url, last_verified_at) VALUES (${[
        escapeSql(p.id),
        escapeSql(p.slug),
        escapeSql(p.name),
        escapeSql(p.programType),
        escapeSql(p.state),
        p.medicaidExpansionRequired ? 'TRUE' : 'FALSE',
        p.minFpl,
        p.maxFpl,
        escapeSql(p.costSummary),
        escapeSql(p.docsRequired),
        escapeSql(p.applyUrl),
        escapeSql(p.lastVerifiedAt),
      ].join(', ')}) ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, cost_summary = EXCLUDED.cost_summary, last_verified_at = EXCLUDED.last_verified_at;`
    );
  }

  lines.push('', 'COMMIT;', '');
  return lines.join('\n');
}
