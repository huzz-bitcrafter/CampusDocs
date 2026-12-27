import type { StudyNote } from '../types/api';
import type { SavedStudyNote } from '../components/notebook/NotebookStudioPanel';

export function savedStudyNote(note: StudyNote): SavedStudyNote {
  return {
    id: note.id, workspace_id: note.workspace_id,
    kind: note.note_kind === 'summary' ? 'study_guide' : note.note_kind,
    title: note.title, content: note.markdown_mirror,
    citations: note.citations_json, created_at: note.created_at,
  };
}
