import type { NexusSettings } from '@/types';

export type ToolPermission = 'read' | 'write' | 'command' | 'network' | 'external' | 'none';

export type PermissionDecision =
  | { action: 'allow' }
  | { action: 'approval'; reason: string }
  | { action: 'block'; reason: string };

/**
 * Resolves the effective permission for a tool. Commands and external-publish
 * actions are never auto-run: they always require a per-turn approval even when
 * the approval gate is off, because they cannot be undone from inside the app.
 */
export function decidePermission(
  tool: { permission: ToolPermission },
  settings: NexusSettings,
): PermissionDecision {
  const permissions = settings.permissions;
  switch (tool.permission) {
    case 'read':
      if (!permissions.readFiles) {
        return { action: 'block', reason: 'File reading is disabled in Permissions.' };
      }
      return { action: 'allow' };
    case 'write':
      if (!permissions.fileWrites) {
        return { action: 'block', reason: 'File writes are disabled in Permissions.' };
      }
      return settings.parameters.approvalGate
        ? { action: 'approval', reason: 'Approval gate is enabled for file writes.' }
        : { action: 'allow' };
    case 'command':
      if (!permissions.commands) {
        return { action: 'block', reason: 'Command execution is disabled in Permissions.' };
      }
      return { action: 'approval', reason: 'Commands always require approval.' };
    case 'network':
      if (!permissions.network) {
        return { action: 'block', reason: 'Network tool access is disabled in Permissions.' };
      }
      return settings.parameters.approvalGate
        ? { action: 'approval', reason: 'Approval gate is enabled for network requests.' }
        : { action: 'allow' };
    case 'external':
      // Publishing outside the device needs network access and can never be
      // rolled back by the app, so it always asks.
      if (!permissions.network) {
        return { action: 'block', reason: 'Network tool access is disabled in Permissions.' };
      }
      return {
        action: 'approval',
        reason: 'Publishing to an external service always requires approval.',
      };
    default:
      return { action: 'allow' };
  }
}
