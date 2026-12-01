import test from 'node:test';
import assert from 'node:assert/strict';

import { decidePermission } from '../src/lib/agent/permissions.ts';

function settings(overrides = {}) {
  return {
    permissions: {
      readFiles: true,
      fileWrites: true,
      commands: true,
      network: true,
      autoApproveReads: true,
      ...(overrides.permissions ?? {}),
    },
    parameters: {
      temperature: 0.2,
      maxTokens: 4096,
      topP: 1,
      reasoningBudget: 'medium',
      approvalGate: true,
      autoCompact: true,
      ...(overrides.parameters ?? {}),
    },
  };
}

test('reads are allowed when enabled and never require approval', () => {
  assert.deepEqual(decidePermission({ permission: 'read' }, settings()), { action: 'allow' });
  assert.deepEqual(decidePermission({ permission: 'read' }, settings({ parameters: { approvalGate: true } })), {
    action: 'allow',
  });
});

test('reads are blocked when disabled', () => {
  const decision = decidePermission({ permission: 'read' }, settings({ permissions: { readFiles: false } }));
  assert.equal(decision.action, 'block');
  assert.match(decision.reason, /disabled/);
});

test('writes follow the approval gate', () => {
  const gated = decidePermission({ permission: 'write' }, settings());
  assert.equal(gated.action, 'approval');
  assert.match(gated.reason, /Approval gate/);

  const ungated = decidePermission(
    { permission: 'write' },
    settings({ parameters: { approvalGate: false } }),
  );
  assert.deepEqual(ungated, { action: 'allow' });
});

test('disabled writes are blocked even if the approval gate is off', () => {
  const decision = decidePermission(
    { permission: 'write' },
    settings({ permissions: { fileWrites: false }, parameters: { approvalGate: false } }),
  );
  assert.equal(decision.action, 'block');
  assert.match(decision.reason, /writes are disabled/);
});

test('commands always require approval, even without the gate', () => {
  const gated = decidePermission({ permission: 'command' }, settings());
  assert.equal(gated.action, 'approval');
  assert.match(gated.reason, /always require approval/);

  const ungated = decidePermission(
    { permission: 'command' },
    settings({ parameters: { approvalGate: false } }),
  );
  assert.equal(ungated.action, 'approval');
});

test('disabled commands are blocked before approval is considered', () => {
  const decision = decidePermission({ permission: 'command' }, settings({ permissions: { commands: false } }));
  assert.equal(decision.action, 'block');
  assert.match(decision.reason, /Command execution/);
});

test('network tools follow the approval gate and can be blocked', () => {
  assert.equal(decidePermission({ permission: 'network' }, settings()).action, 'approval');
  assert.equal(
    decidePermission({ permission: 'network' }, settings({ parameters: { approvalGate: false } })).action,
    'allow',
  );
  assert.equal(
    decidePermission({ permission: 'network' }, settings({ permissions: { network: false } })).action,
    'block',
  );
});

test('unknown and none permissions are allowed', () => {
  assert.deepEqual(decidePermission({ permission: 'none' }, settings()), { action: 'allow' });
  assert.deepEqual(decidePermission({ permission: 'other' }, settings()), { action: 'allow' });
});

test('external publishes always require approval, even with the gate off', () => {
  assert.equal(
    decidePermission({ permission: 'external' }, settings({ parameters: { approvalGate: false } })).action,
    'approval',
  );
  assert.equal(
    decidePermission({ permission: 'external' }, settings({ permissions: { network: false } })).action,
    'block',
  );
});
