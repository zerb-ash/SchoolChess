'use client';
import React from 'react';
import { CLASS_META, MoveClass } from '../../lib/review/types';

export const ClassBadge: React.FC<{ cls: MoveClass; size?: number }> = ({ cls, size = 18 }) => (
  <img
    src={`/review-icons/${cls}.png`}
    alt={CLASS_META[cls].label}
    title={CLASS_META[cls].label}
    width={size}
    height={size}
    draggable={false}
    className="shrink-0 select-none"
    style={{ width: size, height: size }}
  />
);
