import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MoreHorizontal, Undo2, Trash } from 'lucide-react';
import type { Note } from '../types/note';
import { noteColorVar } from '../lib/noteColors';
import { formatStamp } from '../lib/formatStamp';
import { radiiFor, shapeFor } from '../lib/noteShape';
import styles from './NoteCard.module.css';

interface NoteCardProps {
  note: Note;
  view: 'notes' | 'trash';
  onOpen: () => void;
  onToggleDelete: (id: string) => void;
  hiding?: boolean;
}

export function NoteCard({ note, view, onOpen, onToggleDelete, hiding = false }: NoteCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isTrash = view === 'trash';

  return (
    <motion.div
      className={`${styles.card} ${hiding ? styles.hiding : ''}`}
      layoutId={isTrash ? undefined : `note-${note.id}`}
      style={{ backgroundColor: noteColorVar(note.color), ...radiiFor(shapeFor(note.id)) }}
      onClick={() => {
        if (!isTrash && !note.deleted) {
          onOpen();
        }
      }}
    >
      <motion.div layout className={styles.inner}>
        <div className={styles.topRow}>
          <motion.span layoutId={isTrash ? undefined : `note-${note.id}-date`} className={styles.date}>
            {formatStamp(note.timestamp)}
          </motion.span>

          <div className={styles.menuWrapper} tabIndex={0} onBlur={() => setMenuOpen(false)}>
            <button
              type='button'
              className={styles.kebabButton}
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((open) => !open);
              }}
            >
              <MoreHorizontal size={21} />
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  className={styles.menu}
                  initial={{ opacity: 0, scale: 0.92, y: -8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: -8 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                >
                  <button
                    type='button'
                    className={styles.menuItem}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(false);
                      onToggleDelete(note.id);
                    }}
                  >
                    {isTrash ? <Undo2 size={14} /> : <Trash size={14} />}
                    <span>{isTrash ? 'Restore' : 'Delete'}</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {note.title && (
          <motion.p
            layoutId={isTrash ? undefined : `note-${note.id}-title`}
            className={styles.title}
            title={note.title}
          >
            {note.title}
          </motion.p>
        )}

        <p className={styles.body}>{note.body}</p>
      </motion.div>
    </motion.div>
  );
}
