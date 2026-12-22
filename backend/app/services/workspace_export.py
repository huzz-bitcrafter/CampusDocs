"""Export an owned page's summary, source list, and cited study conversation history."""

from html import escape

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Conversation, Document, Message, Workspace


def _text(value: str) -> str:
    # Export Markdown as a download without embedding raw HTML elements.
    return escape(value, quote=False)


def export_page_markdown(db: Session, page: Workspace) -> str:
    blocks = [f"# {_text(page.name)}", _text(page.subject_code)]
    if page.description:
        blocks.append(_text(page.description))
    if page.use_custom_summary and page.custom_summary:
        blocks.extend(["## Summary", _text(page.custom_summary)])
    files = db.execute(
        select(Document.display_name, Document.original_filename)
        .where(Document.workspace_id == page.id)
        .order_by(Document.created_at, Document.id)
    ).all()
    if files:
        blocks.extend(["## Sources", "\n".join(f"- {_text(name or path)}" for name, path in files)])

    messages = db.execute(
        select(Conversation.id, Conversation.title, Message.role, Message.content, Message.citations_json)
        .join(Message, Conversation.id == Message.conversation_id)
        .where(Conversation.workspace_id == page.id, Conversation.user_id == page.user_id)
        .order_by(Conversation.created_at, Conversation.id, Message.created_at, Message.role.desc(), Message.id)
    )
    previous_id = None
    for conversation_id, title, role, content, citations in messages:
        if conversation_id != previous_id:
            blocks.append(f"## {_text(title)}")
            previous_id = conversation_id
        blocks.append("### CampusDocs" if role == "assistant" else "### You")
        blocks.append(_text(content))
        for index, citation in enumerate(citations or [], start=1):
            reference = f"[{citation.get('index', index)}] {citation.get('file_name', 'Source')}"
            if citation.get("page_number") is not None:
                reference += f", p. {citation['page_number']}"
            blocks.append(_text(reference))
    return "\n\n".join(blocks) + "\n"
