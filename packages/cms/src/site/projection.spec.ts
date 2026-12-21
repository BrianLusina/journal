import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { projectedFields } from '../sanity/projection';
import { EXPERIENCE_PROJECTION, PROFILE_PROJECTION, SITE_SETTINGS_PROJECTION } from './projection';

type ExtractedType = { name: string; attributes?: Record<string, unknown> };
const schemaPath = process.env.STUDIO_SCHEMA_PATH ?? resolve(__dirname, '../../../../studio/schema.json');
const schema: ExtractedType[] = JSON.parse(readFileSync(schemaPath, 'utf8'));
const fieldsOf = (type: string) => Object.keys(schema.find(entry => entry.name === type)?.attributes ?? {});

describe.each([
  ['profile', PROFILE_PROJECTION],
  ['experience', EXPERIENCE_PROJECTION],
  ['siteSettings', SITE_SETTINGS_PROJECTION],
])('%s projection', (type, projection) => {
  it(`reads only fields the Studio schema declares on ${type}`, () => {
    const fields = projectedFields(projection);

    expect(fields.length).toBeGreaterThan(3);
    expect(fields.filter(field => !fieldsOf(type).includes(field))).toEqual([]);
  });
});

describe('PROFILE_PROJECTION', () => {
  it('never reads the contact email', () => {
    expect(PROFILE_PROJECTION).not.toContain('contactEmail');
  });
});
