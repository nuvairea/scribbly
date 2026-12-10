import { useState, useEffect } from 'react';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  useDragControls,
  useMotionValue,
  useTransform,
  type MotionStyle,
} from 'motion/react';
import { useNotes } from '../hooks/useNotes';
import { useScrollFade } from '../hooks/useScrollFade';
import { NOTE_COLORS, noteColorVar, toNoteColor } from '../lib/noteColors';
import { formatStamp } from '../lib/formatStamp';
import { radiiFor, shapeFor } from '../lib/noteShape';
import { markLanding } from '../lib/landing';
import type { Note } from '../types/note';
import styles from './NoteEditorModal.module.css';

const PLACEHOLDERS = [
  'Start scribbling...',
  "Today's multi-dollar idea?",
  "Nothing's too dumb to write down.",
  'Future you says thanks.',
  'Brain dump goes here...',
  'Draft one of many...',
];

const MOBILE_QUERY = '(max-width: 480px)';
const RADIUS = 32;
const SPRING = { type: 'spring', duration: 0.36, bounce: 0 } as const;

interface NoteEditorModalProps {
  open: boolean;
  note: Note | null;
  draftId: string;
  onCreated: () => void;
  onClose: () => void;
}

export function NoteEditorModal({ open, note, draftId, onCreated, onClose }: NoteEditorModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <NoteEditor key={note?.id ?? 'new'} note={note} draftId={draftId} onCreated={onCreated} onClose={onClose} />
      )}
    </AnimatePresence>
  );
}

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isMobile;
}

function NoteEditor({ note, draftId, onCreated, onClose }: Omit<NoteEditorModalProps, 'open'>) {
  const { addNote, updateNote } = useNotes();
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [color, setColor] = useState(toNoteColor(note?.color));
  const [placeholder] = useState(() => PLACEHOLDERS[Math.floor(Math.random() * PLACEHOLDERS.length)]);
  const [stamp] = useState(() => formatStamp(note?.timestamp ?? Date.now()));
  const titleRef = useScrollFade<HTMLInputElement>('x');
  const bodyRef = useScrollFade<HTMLTextAreaElement>('y');
  const isMobile = useIsMobile();
  // drag the sheet down by its top row to dismiss (mobile only)
  const dragControls = useDragControls();
  const dragY = useMotionValue(0);
  const dragProgress = useTransform(dragY, [0, 300], [0, 1]); // 0 at rest, 1 when pulled far
  const startDrag = isMobile ? (e: React.PointerEvent) => dragControls.start(e) : undefined;
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const root = document.documentElement;
    const prev = { overscroll: root.style.overscrollBehaviorY, overflow: root.style.overflow };
    root.style.overscrollBehaviorY = 'none';
    root.style.overflow = 'hidden';
    return () => {
      root.style.overscrollBehaviorY = prev.overscroll;
      root.style.overflow = prev.overflow;
    };
  }, []);

  useEffect(() => {
  const id = window.setTimeout(
    () => {
      const el = bodyRef.current;
      if (!el) return;
      el.focus();
      requestAnimationFrame(() => {
        const end = el.value.length;
        el.setSelectionRange(end, end);
        el.scrollTop = el.scrollHeight;
      });
    },
    reduceMotion ? 0 : 380,
  );
  return () => window.clearTimeout(id);
}, [bodyRef, reduceMotion]);

  const handleDone = () => {
    const isEmpty = title.trim() === '' && body.trim() === '';
    if (isEmpty) {
      onClose();
      return;
    }

    if (note) {
      const hasChanges = title !== note.title || body !== note.body || color !== toNoteColor(note.color);
      if (hasChanges) {
        updateNote(note.id, title, body, color);
      }
    } else {
      markLanding(draftId);
      addNote(title, body, color, draftId);
      onCreated();
    }

    onClose();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      handleDone();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // title + date travel from the card
  const fade = {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: { duration: 0.15, delay: reduceMotion ? 0 : 0.2 } },
    exit: { opacity: 0, transition: { duration: 0.08 } },
  };
  const travelId = (part: string) => (note ? `note-${note.id}-${part}` : undefined);
  const titleTravels = Boolean(note?.title);

  const radii = isMobile
    ? { borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
    : radiiFor(shapeFor(note?.id ?? draftId));

  return (
    <>
      <motion.div
        className={styles.backdrop}
        style={{ '--drag': dragProgress } as MotionStyle}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.36 }}
      />
      <div className={styles.overlay} onClick={handleDone}>
        <motion.div
          drag={isMobile ? 'y' : false}
          dragControls={dragControls}
          dragListener={false}
          dragConstraints={{ top: 0 }}
          dragElastic={{ top: 0 }}
          dragSnapToOrigin
          style={{ y: dragY, width: isMobile ? '100%' : undefined }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 120 || info.velocity.y > 600) handleDone();
          }}
        >
          <motion.div
            className={styles.modal}
            layoutId={`note-${note?.id ?? draftId}`}
            style={radii}
            transition={reduceMotion ? { duration: 0 } : SPRING}
            onClick={(e) => e.stopPropagation()}
          >
          <motion.div layout className={styles.content}>
              <div className={styles.grabber} style={{ touchAction: 'none' }} onPointerDown={startDrag} />
            <div
              className={styles.top}
              style={isMobile ? { touchAction: 'none' } : undefined}
              onPointerDown={startDrag}
            >
              <motion.span layoutId={travelId('date')} className={styles.stamp}>
                {stamp}
              </motion.span>
              <motion.button type='button' className={styles.done} onClick={handleDone} {...fade}>
                Done
              </motion.button>
            </div>

            <motion.input
              ref={titleRef}
              layoutId={titleTravels ? travelId('title') : undefined}
              className={styles.titleInput}
              placeholder='Give it a title'
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              {...(titleTravels ? {} : fade)}
            />

            <motion.textarea
              ref={bodyRef}
              className={styles.body}
              placeholder={placeholder}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              {...fade}
            />

            <motion.div className={styles.colors} {...fade}>
              {NOTE_COLORS.map((name) => (
                <button
                  key={name}
                  type='button'
                  className={styles.swatch}
                  style={{ backgroundColor: noteColorVar(name) }}
                  data-active={color === name}
                  onClick={() => setColor(name)}
                  aria-label={name}
                />
              ))}
            </motion.div>
          </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </>
  );
}
