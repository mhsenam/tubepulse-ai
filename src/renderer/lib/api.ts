import type { TubePulseApi } from '../../preload/index';

declare global {
  interface Window {
    tubepulse: TubePulseApi;
  }
}

export const api = window.tubepulse;
