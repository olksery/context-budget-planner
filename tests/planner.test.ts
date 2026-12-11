import test from 'node:test';
import assert from 'node:assert/strict';
import { allocate, formatCsv, parsePlan, PlanError } from '../src/planner.ts';

const SAMPLE = `; support prompt
[system]
weight=2
min=100
max=300

[history]
weight=1
min=50
max=200
`;

test('parses section bounds', () => {
  const specs = parsePlan(SAMPLE);
  assert.equal(specs.length, 2);
  assert.equal(specs[0].name, 'system');
  assert.equal(specs[0].weight, 2);
  assert.equal(specs[0].min, 100);
  assert.equal(specs[0].max, 300);
});

test('uses defaults for weight and min', () => {
  const [spec] = parsePlan('[answer]' + String.fromCharCode(10) + 'max=12');
  assert.equal(spec.weight, 1);
  assert.equal(spec.min, 0);
  assert.equal(spec.max, 12);
});

test('rejects duplicate sections', () => {
  assert.throws(() => parsePlan('[a]' + String.fromCharCode(10) + '[a]'), PlanError);
});

test('rejects keys outside sections', () => {
  assert.throws(() => parsePlan('weight=1'), /outside section/);
});

test('allocates the full window', () => {
  const plan = allocate(parsePlan(SAMPLE), 500);
  const total = plan.sections.reduce((sum, item) => sum + item.tokens, 0);
  assert.equal(total, 500);
});

test('honors minimum and maximum', () => {
  const plan = allocate(parsePlan(SAMPLE), 500);
  const system = plan.sections[0];
  const history = plan.sections[1];
  assert.ok(system.tokens >= 100 && system.tokens <= 300);
  assert.ok(history.tokens >= 50 && history.tokens <= 200);
});

test('rejects windows below the floor', () => {
  assert.throws(() => allocate(parsePlan(SAMPLE), 100), /minimum total/);
});

test('rejects windows above the ceiling', () => {
  const specs = parsePlan('[a]' + String.fromCharCode(10) + 'min=10' + String.fromCharCode(10) + 'max=20' + String.fromCharCode(10) + '[b]' + String.fromCharCode(10) + 'min=10' + String.fromCharCode(10) + 'max=20');
  assert.throws(() => allocate(specs, 100), /maximum total/);
});

test('formats csv rows', () => {
  const csv = formatCsv(allocate(parsePlan(SAMPLE), 500));
  const lines = csv.split(String.fromCharCode(10));
  assert.equal(lines[0], 'section,weight,min,max,tokens,share');
  assert.ok(lines[1].startsWith('system,2,100,300,'));
});

test('escapes csv section names', () => {
  const quote = String.fromCharCode(34);
  const plan = {
    window: 10,
    sections: [
      { name: 'a,' + quote + 'b', weight: 1, min: 0, max: 10, tokens: 10, share: 1 },
    ],
  };
  const csv = formatCsv(plan);
  assert.ok(csv.includes('a,' + quote + quote + 'b'));
});
