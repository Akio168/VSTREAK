import { readFileSync } from 'fs';
import { join } from 'path';
import { MUSCLE_GROUPS } from '@/ui/bodyGroups';
import { groupOfPart, isBackdropPart, MODEL_PARTS } from '@/ui/body/modelParts';

/** The node names in the model, read from the JSON chunk of the `.glb` file. */
function modelNodeNames(): string[] {
  const file = readFileSync(join(__dirname, '../../../assets/models/muscles.glb'));
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString('utf8'));
  return json.nodes.map((node: { name: string }) => node.name);
}

const names = modelNodeNames();
const mapped = MUSCLE_GROUPS.flatMap((group) => MODEL_PARTS[group]);

describe('muscle model parts', () => {
  it('maps only names that exist in the model', () => {
    expect(mapped.filter((name) => !names.includes(name))).toEqual([]);
  });

  it('gives every group at least one part, and no part two groups', () => {
    for (const group of MUSCLE_GROUPS) expect(MODEL_PARTS[group].length).toBeGreaterThan(0);
    expect(new Set(mapped).size).toBe(mapped.length);
  });

  it('finds the group of a part', () => {
    for (const group of MUSCLE_GROUPS) {
      for (const name of MODEL_PARTS[group]) expect(groupOfPart(name)).toBe(group);
    }
  });

  it('gives no group for the parts that stay neutral', () => {
    expect(names).toContain('adductors');
    expect(groupOfPart('adductors')).toBeNull();
    expect(groupOfPart('no_such_part')).toBeNull();
  });

  it('marks the bones, tendons, skin and body as backdrop', () => {
    const backdrop = names.filter(isBackdropPart).sort();
    expect(backdrop).toEqual(['body_context', 'context_bone', 'context_skin', 'context_tendon']);
    for (const name of backdrop) expect(groupOfPart(name)).toBeNull();
  });
});
