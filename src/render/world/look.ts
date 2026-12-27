import * as THREE from 'three';
import type { Level } from '../../sim/types.ts';

/** What makes one gorge look different from another. Colours are plain sRGB hex. */
export interface Look {
  id: 'potters' | 'narrows' | 'ledge' | 'icehouse' | 'shelf' | 'drop';
  grass: string;
  /** cliff layers from the top down */
  left: string[]; right: string[];
  skyTop: string; skyLow: string; fog: string; hill: string; rock: string;
  waterDeep: string; waterFar: string;
  sun: string; sunPower: number; fill: string; ground: string; fillPower: number;
  /** snow that never melts */
  minFrost: number;
  /** lean of the trees in still air */
  bend: number;
}
const GREEN = ['#98da98', '#4aa996', '#8bd0b9', '#50ab99', '#80c9b2', '#429d8b', '#4bad8c'];
const base: Look = {
  id: 'potters', grass: '#a3e09a', left: GREEN, right: GREEN,
  skyTop: '#3fa9bd', skyLow: '#d3f0e6', fog: '#cfebe2', hill: '#b4dfcb', rock: '#8fcfb4',
  waterDeep: '#0d3cae', waterFar: '#4a86c4',
  sun: '#fff0d6', sunPower: 2.9, fill: '#eaf6ff', ground: '#8fb8a2', fillPower: 1.95,
  minFrost: 0, bend: 0,
};
export const lookFor = (level: Level): Look => {
  switch (level.look) {
    case 'narrows': return {
      ...base, id: 'narrows', grass: '#b4dc83', bend: 0.75,
      left: ['#a2cf7c', '#2f8a80', '#69b59c', '#2f8577', '#5da88e', '#267468', '#2d8370'],
      right: ['#a2cf7c', '#2f8a80', '#69b59c', '#2f8577', '#5da88e', '#267468', '#2d8370'],
      skyTop: '#2f98c4', skyLow: '#e3f0df', fog: '#c9e6df', hill: '#b0d9cb', rock: '#7cc0a8',
    };
    case 'ledge': return {
      ...base, id: 'ledge', grass: '#a9dd8c',
      right: ['#a3d187', '#62a88a', '#8fcaa6', '#58a088', '#7dbf9f', '#40907a', '#3b9a80'],
      skyTop: '#2f98cc', skyLow: '#dcf1ea', fog: '#d9ecdf',
    };
    case 'icehouse': return {
      ...base, id: 'icehouse', minFrost: 0.8, grass: '#bfe5dc',
      left: ['#b3dfd8', '#5aa8ad', '#93ccca', '#5fa9b0', '#8ac6c6', '#4795a0', '#58a3a6'],
      right: ['#b3dfd8', '#5aa8ad', '#93ccca', '#5fa9b0', '#8ac6c6', '#4795a0', '#58a3a6'],
      skyTop: '#4fb2cc', skyLow: '#eaf6f5', fog: '#dcf0f1', hill: '#d9eef0', rock: '#a9d8dc',
      waterDeep: '#1f6fb8', waterFar: '#8ec6d8', sun: '#fff4e6', fill: '#e4f4ff', ground: '#8cbcc4',
    };
    case 'shelf': return {
      ...base, id: 'shelf', grass: '#b5d983',
      right: ['#b9cf7a', '#d59a4a', '#ecc677', '#c98540', '#e6b765', '#b06f3a', '#8f7a4a'],
      skyTop: '#35a6bd', skyLow: '#e8f2dc', fog: '#e4ecd6', hill: '#cfe2c0',
    };
    case 'drop': return {
      ...base, id: 'drop', grass: '#b9d8cf',
      left: ['#a6cdc6', '#6b9fae', '#97c0c6', '#6c9db0', '#8db6c4', '#5f8fa8', '#7ca7ba'],
      right: ['#a6cdc6', '#6b9fae', '#97c0c6', '#6c9db0', '#8db6c4', '#5f8fa8', '#7ca7ba'],
      skyTop: '#5c86cf', skyLow: '#ecebf6', fog: '#dde4ee', hill: '#cbd8e6', rock: '#a9c0d3',
      sun: '#f6f1ff', sunPower: 2.4, fill: '#e6ecff', ground: '#8ba3bb', fillPower: 1.9,
    };
    default: return base;
  }
};
export const DUSK = {
  skyTop: new THREE.Color('#1c1684'), skyMid: new THREE.Color('#a04f9c'), skyLow: new THREE.Color('#ff9a72'),
  fog: new THREE.Color('#8558ab'), sun: new THREE.Color('#ffb68c'), fill: new THREE.Color('#9a8ce6'),
  ground: new THREE.Color('#5a4a94'), waterDeep: new THREE.Color('#141c8a'), waterFar: new THREE.Color('#6a55ad'),
};
