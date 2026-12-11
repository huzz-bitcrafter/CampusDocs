import { useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  FolderPlus,
  LayoutGrid,
  List,
  MessageSquare,
  Search,
  Square,
  Upload,
} from 'lucide-react';
import type { DocumentItem, Workspace } from '../types/api';
import { countActiveSelectedSources, countUsableSources, MAX_WORKSPACE_DOCS } from '../utils/ragLogic';
import { EmptyState } from '../components/common/EmptyState';
import { DocumentGrid } from '../components/documents/DocumentGrid';
import { DocumentTable } from '../components/documents/DocumentTable';
import { DocumentDetailsModal } from '../components/documents/DocumentDetailsModal';

interface DocumentsManagerPageProps {
  workspaces: Workspace[];
  activeWorkspace: Workspace;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: () => void;
  documents: DocumentItem[];
  onToggleSelect: (docId: string, selected: boolean) => void;
  onBulkSelect: (selected: boolean) => void;
  onOpenInChat: (docId: string) => void;
  onOpenUpload: () => void;
  onDeleteDocument: (doc: DocumentItem) => void;
  onCopyDocumentId: (doc: DocumentItem) => void;
  onBackToChat: () => void;
}

type StatusFilter = 'all' | 'ready' | 'indexing' | 'warning' | 'failed';

export function DocumentsManagerPage({
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  onCreateWorkspace,
  documents,
  onToggleSelect,
  onBulkSelect,
  onOpenInChat,
  onOpenUpload,
  onDeleteDocument,
  onCopyDocumentId,
  onBackToChat,
}: DocumentsManagerPageProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [detailsDoc, setDetailsDoc] = useState<DocumentItem | null>(null);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (q && !doc.original_filename.toLowerCase().includes(q)) return false;
      if (statusFilter === 'ready') return doc.status === 'ready';
      if (statusFilter === 'indexing') {
        return doc.status === 'pending' || doc.status === 'extracting' || doc.status === 'indexing';
      }
      if (statusFilter === 'warning') return doc.status === 'low_quality_warning';
      if (statusFilter === 'failed') return doc.status === 'failed';
      return true;
    });
  }, [documents, searchQuery, statusFilter]);

  const activeCount = countActiveSelectedSources(documents);
  const usableCount = countUsableSources(documents);
  const allSelected = usableCount > 0 && activeCount === usableCount;

  return (
    <div
      className="flex-1 flex flex-col h-full min-w-0 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Header (Matches Screenshots 2 & 3) */}
      <div className="px-6 sm:px-8 pt-6 pb-4 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
            Documents
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
            Manage PDFs in this subject workspace ({documents.length} / {MAX_WORKSPACE_DOCS} sources
            used · <span className="font-semibold text-[var(--accent-primary)]">{activeCount} active in chat</span>)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Workspace Switcher Dropdown */}
          <div className="relative">
            <select
              aria-label="Filter documents by subject workspace"
              value={activeWorkspace.id}
              onChange={(e) => onSelectWorkspace(e.target.value)}
              className="h-9 appearance-none pl-3.5 pr-8 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {workspaces.map((ws) => (
                <option
                  key={ws.id}
                  value={ws.id}
                  className="bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                >
                  {ws.name} ({ws.subject_code})
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={onCreateWorkspace}
            className="h-9 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-surface-muted)] text-[13px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <FolderPlus className="w-4 h-4 text-[var(--text-secondary)]" />
            <span className="hidden md:inline">New Workspace</span>
          </button>

          <button
            type="button"
            onClick={onBackToChat}
            className="h-9 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-surface-muted)] text-[13px] font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <MessageSquare className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>Open Chat</span>
          </button>

          {/* Dark Primary + Upload CTA (Matches Screenshots 2 & 3) */}
          <button
            type="button"
            onClick={onOpenUpload}
            className="h-9 px-4 rounded-xl bg-[#111827] dark:bg-[var(--accent-primary)] text-white hover:opacity-92 text-[13px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-opacity shadow-xs"
          >
            <Upload className="w-4 h-4" />
            <span>Upload</span>
          </button>
        </div>
      </div>

      {/* Filter & View Switcher Toolbar */}
      <div className="px-6 sm:px-8 py-3.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          {/* Search Input */}
          <div className="relative flex-1 max-w-xs min-w-[180px]">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search PDFs..."
              aria-label="Search PDFs in workspace"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/70 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:bg-[var(--bg-canvas)] focus:outline-none transition-colors"
            />
          </div>

          {/* Status Filter Dropdown */}
          <div className="relative">
            <select
              aria-label="Filter PDFs by ingestion status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="h-9 appearance-none pl-3 pr-7 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="all">Status: All</option>
              <option value="ready">Status: Ready</option>
              <option value="indexing">Status: Indexing</option>
              <option value="warning">Status: Warning</option>
              <option value="failed">Status: Failed</option>
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          {/* Select All Sources Toggle */}
          <button
            type="button"
            onClick={() => onBulkSelect(!allSelected)}
            disabled={usableCount === 0}
            className="h-9 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-surface-muted)] text-[13px] font-medium text-[var(--text-primary)] inline-flex items-center gap-2 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            {allSelected ? (
              <CheckSquare className="w-4 h-4 text-[var(--accent-primary)]" />
            ) : (
              <Square className="w-4 h-4 text-[var(--text-muted)]" />
            )}
            <span>Select All Sources</span>
          </button>
        </div>

        {/* Grid View / List View Toggle (Matches Screenshots 2 & 3) */}
        <div
          className="inline-flex items-center p-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]"
          role="group"
          aria-label="Toggle document view layout"
        >
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-pressed={viewMode === 'grid'}
            className={`h-8 px-3 rounded-lg text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'grid'
                ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-2xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Grid view</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-pressed={viewMode === 'list'}
            className={`h-8 px-3 rounded-lg text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewMode === 'list'
                ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-2xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>List view</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6">
        {documents.length === 0 ? (
          <EmptyState
            variant="workspace-no-docs"
            workspaceName={activeWorkspace.name}
            activeSourceCount={0}
            onUploadClick={onOpenUpload}
          />
        ) : filteredDocs.length === 0 ? (
          <div className="text-center py-14">
            <p className="text-[14px] font-semibold text-[var(--text-primary)]">
              No PDFs match your current filter
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="mt-3 text-[13px] font-semibold text-[var(--accent-primary)] hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <DocumentGrid
            documents={filteredDocs}
            onToggleSelect={onToggleSelect}
            onOpenInChat={onOpenInChat}
            onViewDetails={setDetailsDoc}
            onCopyId={onCopyDocumentId}
            onDelete={onDeleteDocument}
          />
        ) : (
          <DocumentTable
            documents={filteredDocs}
            allSelected={allSelected}
            onToggleAll={onBulkSelect}
            onToggleSelect={onToggleSelect}
            onOpenInChat={onOpenInChat}
            onViewDetails={setDetailsDoc}
            onCopyId={onCopyDocumentId}
            onDelete={onDeleteDocument}
          />
        )}
      </div>

      {/* Document Details Modal */}
      <DocumentDetailsModal
        document={detailsDoc}
        onClose={() => setDetailsDoc(null)}
        onCopyId={onCopyDocumentId}
        onDelete={onDeleteDocument}
      />
    </div>
  );
}
