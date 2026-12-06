import { Icon } from '@iconify/react';
import { Box, Button, ButtonGroup } from '@mui/material';
import { ReactNode } from 'react';
import { GraphControlButtonsProps } from './types';

/** Bordered container sized to the graph's content, between 320 and 640 pixels tall. */
export function GraphFrame({
  contentHeight,
  children,
}: {
  contentHeight: number;
  children?: ReactNode;
}) {
  return (
    <Box
      sx={{
        height: Math.max(320, Math.min(640, contentHeight + 100)),
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        // The nodes are informational. Hide the connection handles.
        '& .react-flow__handle': {
          opacity: 0,
          pointerEvents: 'none',
        },
        // An expanded card draws over the surrounding nodes.
        '& .react-flow__node:hover, & .react-flow__node:focus-within': {
          zIndex: '1000 !important',
        },
        // Match the resource map: bare buttons instead of the default panel.
        '& .react-flow__controls': {
          background: 'transparent',
          border: 'none',
          boxShadow: 'none',
        },
      }}
    >
      {children}
    </Box>
  );
}

/** Same look as the buttons on Headlamp's resource map (GraphControls). */
function ControlButton({
  children,
  onClick,
  title,
  disabled,
}: {
  children?: ReactNode;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      disabled={disabled}
      sx={{
        width: '32px',
        height: '32px',
        padding: 0,
        minWidth: '32px',
        borderRadius: '50%',
        '> svg': {
          width: '14px',
          height: '14px',
        },
        fontSize: 'x-small',
      }}
      color="primary"
      variant="contained"
      title={title}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

/** Zoom buttons. Plugins wire them to their own `@xyflow/react` instance. */
export function GraphControlButtons(props: GraphControlButtonsProps) {
  return (
    <Box display="flex" gap={1} flexDirection="column">
      <ButtonGroup
        sx={{ borderRadius: '40px', '> .MuiButtonGroup-grouped': { minWidth: '32px' } }}
        orientation="vertical"
        aria-label="Zoom buttons"
        variant="contained"
      >
        <ControlButton disabled={props.zoomInDisabled} title="Zoom in" onClick={props.onZoomIn}>
          <Icon icon="mdi:plus" />
        </ControlButton>
        <ControlButton disabled={props.zoomOutDisabled} title="Zoom out" onClick={props.onZoomOut}>
          <Icon icon="mdi:minus" />
        </ControlButton>
      </ButtonGroup>
      <ControlButton title="Fit to screen" onClick={props.onFitView}>
        <Icon icon="mdi:fit-to-screen" />
      </ControlButton>
      <ControlButton title="Zoom to 100%" onClick={props.onZoomReset}>
        100%
      </ControlButton>
    </Box>
  );
}
