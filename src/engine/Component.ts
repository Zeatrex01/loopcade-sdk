import type { Entity } from './Entity';

/**
 * Component: adds behaviour or looks to an entity.
 * Godot: script attached to a node · Unity: MonoBehaviour
 */
export abstract class Component {
  entity!: Entity;
  enabled = true;
  /** Once, when added to an entity. */
  onAdd(): void {}
  /** Logic update on the fixed step (GameOptions.hz, default 60 per second). dt is in seconds. */
  update(_dt: number): void {}
  /** Drawing. The canvas is already transformed to the entity's position, rotation and scale. */
  draw(_ctx: CanvasRenderingContext2D): void {}
  /** Called once when the entity, an ancestor, or its scene is removed. */
  onRemove(): void {}
}
