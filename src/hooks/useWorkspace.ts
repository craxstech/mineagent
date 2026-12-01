import { useQuery } from '@tanstack/react-query';
import {
  getWorkspaceInfo,
  listWorkspace,
  type WorkspaceEntry,
} from '@/lib/storage/workspace';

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
