import { useQuery } from '@tanstack/react-query';
import {
  getWorkspaceInfo,
  listWorkspace,
  type WorkspaceEntry,
} from '@/lib/storage/workspace';
import { listSessionFiles, type SessionFileRecord } from '@/lib/storage/db';

export function useWorkspaceFiles(recursive = true, limit = 500) {
  return useQuery<WorkspaceEntry[]>({
    queryKey: ['workspace', 'files', recursive, limit],
    queryFn: () => listWorkspace('', recursive, limit),
  });
}

export function useWorkspaceInfo() {
  return useQuery({
    queryKey: ['workspace', 'info'],
    queryFn: getWorkspaceInfo,
  });
}

export function useSessionFiles(sessionId: string | null) {
  return useQuery<SessionFileRecord[]>({
    queryKey: ['workspace', 'session-files', sessionId],
    queryFn: () => (sessionId ? listSessionFiles(sessionId) : Promise.resolve([])),
    enabled: Boolean(sessionId),
  });
}
