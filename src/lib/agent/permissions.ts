import type { NexusSettings } from '@/types';

export type ToolPermission = 'read' | 'write' | 'command' | 'network' | 'none';

export type PermissionDecision =
  | { action: 'allow' }
  | { action: 'approval'; reason: string }
  | { action: 'block'; reason: string };

/**
 * Resolves the effective permission for a tool. Commands are never auto-run;
 * they always require a per-turn approval even when the approval gate is off.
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
    default:
      return { action: 'allow' };
  }
}
