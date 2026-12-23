import { clamp } from '../core/ballistics'
import type { Vec } from '../core/contracts'

type MapBounds = { width: number; height: number }
export const VIEW_WIDTH = 1280
const VIEW_HEIGHT = 720

// The 16:9 canvas is vertically cropped on wide phones. The deck also hides
// part of it. Use this same playable rectangle for tracking, drag and radar.
export function visibleField(width: number, height: number, deck: number) {
  const scale = VIEW_WIDTH / Math.max(1, width)
  const crop = (VIEW_HEIGHT - height * scale) / 2
  const top = Math.max(0, crop)
  const bottom = Math.min(VIEW_HEIGHT, VIEW_HEIGHT - crop - deck * scale)
  return { top, bottom, height: bottom - top, center: (top + bottom) / 2 }
}

type Field = ReturnType<typeof visibleField>

export function panBounds(pos: Vec, map: MapBounds, field: Field) {
  return {
    x: clamp(pos.x, 0, map.width - VIEW_WIDTH),
    y: clamp(pos.y, -field.top, map.height - field.bottom),
  }
}

export function frameBattle(actor: Vec, rival: Vec, point: Vec | undefined, map: MapBounds, field: Field) {
  const { top, bottom, height } = field
  // Prefer both players in frame. If their islands are far apart, follow
  // the active player instead of framing the empty gap between the two.
  const closeX = Math.abs(actor.x - rival.x) < VIEW_WIDTH - 220
  let x = (closeX ? (actor.x + rival.x) / 2 : actor.x) - VIEW_WIDTH / 2
  // Leave room for the skip button and the HP strip below the low player.
  // On a wide phone, reserve the full opening height difference as well.
  const low = bottom - 76
  const high = top + Math.min(244, height * 0.48, Math.max(height * 0.42, low - top - 180))
  const closeY = Math.abs(actor.y - rival.y) <= low - high
  const rest = -top * 0.56
  const target = actor.y < 300 || actor.y > 555 ? actor.y - (top + height * 0.68) : rest
  const minY = (closeY ? Math.max(actor.y, rival.y) : actor.y) - low
  const maxY = (closeY ? Math.min(actor.y, rival.y) : actor.y) - high
  let y = clamp(target, minY, maxY)
  if (point) {
    x = clamp(x, point.x - VIEW_WIDTH + 200, point.x - 200)
    y = clamp(y, point.y - bottom + 80, point.y - top - 165)
  }
  return { x: clamp(x, 0, map.width - VIEW_WIDTH), y: Math.min(y, map.height - bottom) }
}
