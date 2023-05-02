import { createContext } from 'react';

/** 供包裹的子组件（如 IconButton）感知 tooltip 开合，用于移除原生 title 防双提示 */
export const TooltipOpenContext = createContext(false);
