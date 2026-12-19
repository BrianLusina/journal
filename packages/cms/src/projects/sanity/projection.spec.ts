import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { projectedFields } from '../../sanity/projection';
import { PROJECT_PROJECTION } from './projection';

type ExtractedType = { name: string; attributes?: Record<string, unknown> };
const schemaPath = process.env.STUDIO_SCHEMA_PATH ?? resolve(__dirname, '../../../../../studio/schema.json');
const schema: ExtractedType[] = JSON.parse(readFileSync(schemaPath, 'utf8'));
const fieldsOf = (type: string) => Object.keys(schema.find(entry => entry.name === type)?.attributes ?? {});

describe('PROJECT_PROJECTION', () => {
  it('reads only fields the Studio schema declares on project', () => {
    const fields = projectedFields(PROJECT_PROJECTION);

    expect(fields.length).toBeGreaterThan(10);
    expect(fields.filter(field => !fieldsOf('project').includes(field))).toEqual([]);
  });
});
