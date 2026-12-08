import test from 'node:test';
import assert from 'node:assert/strict';
import { initialDraft, parseDraft, validateData } from './model';

test('a fresh draft for each creation inherits the project and keeps data separate', () => {
  const first = initialDraft('secrets', 'team-a');
  first.data!.sample = 'YQ==';
  assert.deepEqual(initialDraft('secrets', 'team-b').data, {});
  assert.equal(first.metadata.namespace, 'team-a');
  assert.equal(initialDraft('serviceaccounts', 'team-a').data, undefined);
});

test('YAML round trips preserve metadata and fields while enforcing the route scope and kind', () => {
  const document = {
    ...initialDraft('configmaps', 'team-a'),
    immutable: true,
    metadata: { name: 'example', labels: { sample: 'test' } },
    binaryData: { key: 'eA==' },
  };
  assert.deepEqual(parseDraft(JSON.stringify(document), 'configmaps', 'team-a'), {
    ...document,
    metadata: { ...document.metadata, namespace: 'team-a' },
  });
  for (const invalid of [
    { kind: 'Secret' },
    { apiVersion: 'v2' },
    { metadata: { name: 'example', namespace: 'team-b' } },
    { data: { key: 5 } },
  ])
    assert.throws(() =>
      parseDraft(JSON.stringify({ ...document, ...invalid }), 'configmaps', 'team-a'),
    );
});

test('required secret data is validated for the selected type and YAML stringData', () => {
  const draft = initialDraft('secrets', 'team');
  assert.ok(validateData(draft));
  assert.equal(validateData({ ...draft, data: { a: '' } }), undefined);
  assert.ok(validateData({ ...draft, type: 'kubernetes.io/tls', data: { 'tls.crt': 'YQ==' } }));
  assert.equal(
    validateData({
      ...draft,
      type: 'kubernetes.io/tls',
      stringData: { 'tls.key': 'test', 'tls.crt': 'test' },
    }),
    undefined,
  );
  assert.ok(
    validateData({ ...draft, type: 'kubernetes.io/basic-auth', data: { username: 'YQ==' } }),
  );
  assert.ok(validateData({ ...draft, type: 'kubernetes.io/dockerconfigjson' }));
});
