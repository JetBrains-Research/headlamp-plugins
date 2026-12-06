import { Icon } from '@iconify/react';
import { Link } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Box } from '@mui/material';
import { CSSProperties, useEffect, useRef, useState } from 'react';
import { NodeContent } from './types';

/** Height of every node card: one caption row and one title row. */
export const NODE_HEIGHT = 58;
// Same delay as the nodes on Headlamp's resource map.
const EXPAND_DELAY_MS = 450;
// Wide enough for most `key: value` labels on one line.
const EXPANDED_MAX_WIDTH = 640;
// Prose wraps to the width the other rows give the card instead of widening it.
const PROSE_SX = {
  fontSize: 11,
  opacity: 0.7,
  contain: 'inline-size',
} as const;

function splitEntry(item: string): [key: string | null, value: string] {
  const separator = item.indexOf('=');
  return separator > 0 ? [item.slice(0, separator), item.slice(separator + 1)] : [null, item];
}

/**
 * Style for a React Flow node that holds a `NodeCard`.
 * The card draws the border and background.
 * React Flow turns off pointer events on nodes that can't be selected,
 * dragged or clicked, which would also stop the card from expanding on hover,
 * so the style turns them back on.
 */
export function cardNodeStyle(width: number): CSSProperties {
  return {
    width,
    padding: 0,
    border: 'none',
    background: 'none',
    borderRadius: 8,
    pointerEvents: 'all',
    cursor: 'default',
  };
}

/** Selector entries, one per line, as `key: value` with the key dimmed. */
function SelectorLines({ items }: { items: string[] }) {
  return (
    <Box sx={{ fontFamily: 'monospace', fontSize: 11.5, overflowWrap: 'anywhere' }}>
      {items.map((item, index) => {
        const [key, value] = splitEntry(item);
        return (
          <Box key={index}>
            {key !== null && (
              <Box component="span" sx={{ opacity: 0.65 }}>
                {`${key}: `}
              </Box>
            )}
            {value}
          </Box>
        );
      })}
    </Box>
  );
}

/** Single-line text that keeps its end visible: generated names differ only in their suffix. */
function MiddleEllipsis({ text }: { text: string }) {
  const tail = text.length > 20 ? text.slice(-10) : '';
  return (
    <Box component="span" sx={{ display: 'flex', minWidth: 0, whiteSpace: 'nowrap' }}>
      <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {text.slice(0, text.length - tail.length)}
      </Box>
      {tail && (
        <Box component="span" sx={{ flexShrink: 0 }}>
          {tail}
        </Box>
      )}
    </Box>
  );
}

function Title({ content, truncate }: { content: NodeContent; truncate?: boolean }) {
  const text = truncate ? <MiddleEllipsis text={content.title} /> : content.title;
  return (
    <Box
      sx={{ fontWeight: 600, fontSize: 13, minWidth: 0, overflowWrap: 'anywhere' }}
      title={truncate ? content.title : undefined}
    >
      {content.link ? (
        <Link
          {...content.link}
          className="nodrag nopan"
          underline="hover"
          sx={truncate ? { display: 'flex', minWidth: 0 } : undefined}
        >
          {text}
        </Link>
      ) : (
        text
      )}
    </Box>
  );
}

/**
 * Green checkmark or red exclamation mark on the card's corner,
 * like the status badges on Headlamp's resource map.
 */
function StatusBadge({ content }: { content: NodeContent }) {
  const problems = content.problems ?? [];
  if (!problems.length && !content.succeeded) return null;
  const failed = problems.length > 0;
  return (
    <Box
      role="img"
      aria-label={failed ? problems.join('; ') : 'succeeded'}
      sx={{
        position: 'absolute',
        top: -8,
        right: -8,
        width: 32,
        height: 32,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        boxShadow: '1px 1px 5px rgba(0,0,0,0.08)',
        color: failed ? 'error.main' : 'success.main',
      }}
    >
      <Icon icon={failed ? 'mdi:exclamation' : 'mdi:check'} width={22} height={22} />
    </Box>
  );
}

const frameSx = (accent?: string) => ({
  position: 'relative',
  boxSizing: 'border-box',
  display: 'flex',
  gap: 1,
  textAlign: 'left',
  padding: '10px 12px',
  border: '1px solid',
  borderColor: accent ?? 'divider',
  borderRadius: '8px',
  backgroundColor: 'background.paper',
  color: 'text.primary',
});

function NodeIcon({ content }: { content: NodeContent }) {
  if (!content.icon) return null;
  return (
    <Icon
      icon={content.icon}
      width={18}
      height={18}
      color={content.accent}
      style={{ flexShrink: 0, marginTop: 2 }}
    />
  );
}

function ExpandedCard({ content }: { content: NodeContent }) {
  return (
    <Box sx={{ ...frameSx(content.accent), alignItems: 'flex-start' }}>
      <NodeIcon content={content} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        {content.caption && <Box sx={{ fontSize: 11, opacity: 0.7 }}>{content.caption}</Box>}
        <Title content={content} />
        {content.subtitle && <Box sx={PROSE_SX}>{content.subtitle}</Box>}
        {content.lines?.map((line, index) => (
          <Box
            key={index}
            sx={{ fontFamily: 'monospace', fontSize: 11.5, overflowWrap: 'anywhere' }}
          >
            {line}
          </Box>
        ))}
        {content.selectors?.map((group, index) => (
          <Box key={index}>
            {group.caption && (
              <Box
                sx={{
                  fontSize: 10,
                  textTransform: 'uppercase',
                  letterSpacing: 0.4,
                  opacity: 0.6,
                  mt: 0.75,
                }}
              >
                {group.caption}
              </Box>
            )}
            <SelectorLines items={group.items} />
          </Box>
        ))}
        {content.footer && (
          <Box sx={{ ...PROSE_SX, fontStyle: 'italic', mt: '2px' }}>{content.footer}</Box>
        )}
        {content.problems?.map((problem, index) => (
          <Box
            key={index}
            sx={{ fontSize: 11, color: 'error.main', mt: '3px', contain: 'inline-size' }}
          >
            {problem}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/**
 * Card drawn inside a graph node: the caption and title,
 * `NODE_HEIGHT` tall, plus a badge for problems or success.
 * It expands over its neighbors while hovered or focused to show the rest.
 * Give the node `cardNodeStyle`.
 */
export function NodeCard({ content }: { content: NodeContent }) {
  const [expanded, setExpanded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const expandSoon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setExpanded(true), EXPAND_DELAY_MS);
  };
  const collapse = () => {
    clearTimeout(timer.current);
    setExpanded(false);
  };

  return (
    <Box
      sx={{ position: 'relative' }}
      onPointerEnter={expandSoon}
      onPointerLeave={collapse}
      // Expanding mid-click would swap in the overlay, and the click would miss the link.
      onPointerDown={() => clearTimeout(timer.current)}
      onFocus={event => {
        if (!event.target.matches(':focus-visible')) return;
        clearTimeout(timer.current);
        setExpanded(true);
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) collapse();
      }}
    >
      <Box sx={{ ...frameSx(content.accent), alignItems: 'center', height: NODE_HEIGHT }}>
        <NodeIcon content={content} />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          {content.caption && (
            <Box
              sx={{
                fontSize: 11,
                opacity: 0.7,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {content.caption}
            </Box>
          )}
          <Title content={content} truncate />
        </Box>
        {!expanded && <StatusBadge content={content} />}
      </Box>
      {expanded && (
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            zIndex: 1,
            minWidth: '100%',
            width: 'max-content',
            maxWidth: EXPANDED_MAX_WIDTH,
            borderRadius: '8px',
            boxShadow: 6,
          }}
        >
          <ExpandedCard content={content} />
        </Box>
      )}
    </Box>
  );
}
