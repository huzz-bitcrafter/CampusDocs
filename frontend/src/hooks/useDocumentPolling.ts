import { useEffect, useRef } from 'react';
import { apiClient } from '../api/client';
import type { DocumentItem } from '../types/api';

interface UseDocumentPollingOptions {
  workspaceId: string | null;
  documents: DocumentItem[];
  onDocumentsUpdated: (docs: DocumentItem[]) => void;
  onDocumentIndexed?: (doc: DocumentItem) => void;
}

export function useDocumentPolling({
  workspaceId,
  documents,
  onDocumentsUpdated,
  onDocumentIndexed,
}: UseDocumentPollingOptions) {
  const prevStatusesRef = useRef<Map<string, DocumentItem['status']>>(new Map());

  const hasInFlight = documents.some(
    (d) => d.status === 'pending' || d.status === 'extracting' || d.status === 'indexing'
  );

  useEffect(() => {
    const map = new Map<string, DocumentItem['status']>();
    for (const d of documents) {
      map.set(d.id, d.status);
    }
    prevStatusesRef.current = map;
  }, [documents]);

  useEffect(() => {
    if (!workspaceId || !hasInFlight) return;
    let active = true;

    const timer = window.setInterval(async () => {
      try {
        const latest = await apiClient.getDocuments(workspaceId);
        if (!active) return;

        for (const doc of latest) {
          const prev = prevStatusesRef.current.get(doc.id);
          if (
            prev &&
            prev !== 'ready' &&
            prev !== 'low_quality_warning' &&
            (doc.status === 'ready' || doc.status === 'low_quality_warning')
          ) {
            onDocumentIndexed?.(doc);
          }
        }
        onDocumentsUpdated(latest);
      } catch {
        // Ignore transient poll errors
      }
    }, 850);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [workspaceId, hasInFlight, onDocumentsUpdated, onDocumentIndexed]);
}
