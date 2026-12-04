import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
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

// keeps the sheet sitting on top of the on-screen keyboard (swatches stay visible above it)
function useKeyboardInset(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return;

    const sync = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      el.style.setProperty('--vvh', `${vv.height}px`);
      el.style.setProperty('--kb', `${kb}px`);
      el.dataset.kb = String(kb > 80);
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
    };
  }, [ref]);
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
  const overlayRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const reduceMotion = useReducedMotion();
  useKeyboardInset(overlayRef);

  // focus once the expand has settled, so the keyboard doesn't pop up mid-animation
  useEffect(() => {
    const id = window.setTimeout(() => bodyRef.current?.focus(), reduceMotion ? 0 : 380);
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

  // title + date travel from the card, everything else fades in once the shell has mostly landed
  const fade = {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: { duration: 0.15, delay: reduceMotion ? 0 : 0.2 } },
    exit: { opacity: 0, transition: { duration: 0.08 } },
  };
  const travelId = (part: string) => (note ? `note-${note.id}-${part}` : undefined);
  const titleTravels = Boolean(note?.title);

  // desktop keeps the card's own corner shape so the expand reads as the same object
  const radii = isMobile
    ? { borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }
    : radiiFor(shapeFor(note?.id ?? draftId));

  return (
    <>
      {/* backdrop is a sibling so the morphing modal never sits inside a fading parent */}
      <motion.div
        className={styles.backdrop}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.36 }}
      />
      <div ref={overlayRef} className={styles.overlay} onClick={handleDone}>
        <motion.div
          className={styles.modal}
          layoutId={`note-${note?.id ?? draftId}`}
          style={radii}
          transition={reduceMotion ? { duration: 0 } : SPRING}
          onClick={(e) => e.stopPropagation()}
        >
          <motion.div layout className={styles.content}>
            <div className={styles.top}>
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
      </div>
    </>
  );
}
