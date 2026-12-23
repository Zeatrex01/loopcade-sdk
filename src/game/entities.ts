import {sprite} from './art';
import { Entity, Box, Velocity, Component } from '../engine';
import { CONFIG, laneX } from './config';

/** Cat: moves smoothly between lanes. */
export class CatMove extends Component {
  lane = 1;
  update(dt: number): void {
    const target = laneX(this.lane);
    this.entity.x += (target - this.entity.x) * Math.min(1, dt * 18);
    this.entity.rotation = (target - this.entity.x) * -0.004;
  }
  move(dir: number): void { this.lane = Math.max(0, Math.min(CONFIG.lanes - 1, this.lane + dir)); }
}

class Look extends Component {
  constructor(private id:string, private w:number, private h:number, private y=0){ super(); }
  draw(ctx:CanvasRenderingContext2D):void{
    sprite(ctx,this.id,-this.w/2,this.y-this.h/2,this.w,this.h);
  }
}

export function makeCat(): Entity {
  const cat = new Entity('Cat', laneX(1), CONFIG.catY);
  cat.z = 10;
  cat.add(new Look('cat',72,84,-8));
  cat.add(new CatMove());
  cat.add(new Box(60, 56));
  cat.tags.add('player');
  return cat;
}

export function makeFalling(kind: 'box' | 'fish', lane: number, speed: number): Entity {
  const e = new Entity(kind, laneX(lane), -60);
  e.add(kind==='box'?new Look(kind,90,70):new Look(kind,56,30));
  e.add(new Velocity(0, speed));
  e.add(new Box(kind === 'box' ? 84 : 56, kind === 'box' ? 64 : 30));
  e.tags.add(kind);
  return e;
}
