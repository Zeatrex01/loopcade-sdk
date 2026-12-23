/** Loopcade Kit mini engine. Game code should import only from here. */
export { Game, type GameOptions } from './Game';
export { Scene } from './Scene';
export { Entity } from './Entity';
export { Component } from './Component';
export { FixedStep } from './FixedStep';
export { RunRecorder } from './RunRecorder';
export { Input, type Bindings } from './Input';
export { Assets } from './Assets';
export { Audio } from './Audio';
export { Rect, Sprite, Text, Velocity, Box } from './components';
export { sdk, type LoopcadeSDK, type LoopcadeManifest, type Vec2, type LoopcadeReplay } from './types';
export const KIT_VERSION = '1.5.0';
