"use client";
import { useId, useState, type FormEvent } from "react";
import { Plus, Tag, X } from "lucide-react";
import { chatTagLimit, chatTagMaxLength, normalizeChatTag, sameChatTag, validateChatTags } from "@/lib/chatdesk-tags";
import styles from "./ChatTagEditor.module.css";

type Props = {
  tags: readonly string[];
  /** Etiquetas já usadas na fila, sugeridas ao digitar. */
  suggestions: readonly string[];
  disabled: boolean;
  onSave: (tags: string[]) => Promise<void> | void;
};

/** Etiquetas da conversa: o atendente adiciona e remove; cada mudança fica no histórico. */
export function ChatTagEditor({ tags, suggestions, disabled, onSave }: Props) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const listId = useId();
  const inputId = useId();
  const available = suggestions.filter(item => !tags.some(tag => sameChatTag(tag, item)));

  async function save(next: string[]) {
    try {
      const valid = validateChatTags(next);
      setError("");
      await onSave(valid);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar as etiquetas.");
      return false;
    }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const tag = normalizeChatTag(draft);
    if (!tag) return;
    if (tags.some(item => sameChatTag(item, tag))) { setError(`A etiqueta "${tag}" já está nesta conversa.`); return; }
    if (await save([...tags, tag])) setDraft("");
  }

  return (
    <section className={styles.editor} aria-label="Etiquetas da conversa">
      <h3 className={styles.title}><Tag size={15} aria-hidden="true" /> Etiquetas</h3>
      {tags.length ? (
        <ul className={styles.chips}>
          {tags.map(tag => (
            <li key={tag} className={styles.chip}>
              <span>{tag}</span>
              <button type="button" disabled={disabled} aria-label={`Remover etiqueta ${tag}`} title="Remover" onClick={() => void save(tags.filter(item => item !== tag))}>
                <X size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : <p className={styles.empty}>Nenhuma etiqueta nesta conversa.</p>}
      <form className={styles.add} onSubmit={event => void add(event)}>
        <label className={styles.srOnly} htmlFor={inputId}>Nova etiqueta</label>
        <input id={inputId} list={listId} value={draft} maxLength={chatTagMaxLength} disabled={disabled || tags.length >= chatTagLimit}
          placeholder={tags.length >= chatTagLimit ? `Limite de ${chatTagLimit} etiquetas` : "Nova etiqueta"}
          onChange={event => { setDraft(event.target.value); setError(""); }} />
        <datalist id={listId}>{available.slice(0, 30).map(item => <option key={item} value={item} />)}</datalist>
        <button type="submit" disabled={disabled || !normalizeChatTag(draft) || tags.length >= chatTagLimit}><Plus size={14} aria-hidden="true" /> Adicionar</button>
      </form>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  );
}
